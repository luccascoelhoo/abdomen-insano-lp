import { after, NextResponse } from 'next/server';
import { validarLotePlayer, type LoteValido } from './validar';

/**
 * Recebe as métricas de retenção do Player Insano (o nosso player de VSL) e
 * repassa para o serviço de métricas — um Worker + D1 na Cloudflare, à parte
 * de qualquer banco de aplicativo (decisão de 01/12/2026: o player não deve
 * ter nenhum caminho para dado de aluno). Código do serviço e o porquê em
 * `SI-Treinamentos/flameer-player` (`infra/video-worker`, `ROADMAP.md`).
 *
 * Isto troca o caminho antigo, que gravaria em `public.player_eventos` no
 * Supabase do app: aquele SQL nunca foi aplicado e `PLAYER_GRAVAR` nunca foi
 * ligado, então essa rota nunca gravou nada em produção.
 *
 * O player junta eventos (`LotePlayer`, em `src/components/player/tipos.ts`) e
 * manda por `navigator.sendBeacon` — por isso o corpo pode chegar como
 * `text/plain` ou `application/json`: a rota lê o texto cru e faz o parse.
 *
 * Regras:
 *  - só repassa com `METRICS_WORKER_URL` e `METRICS_WORKER_SECRET`
 *    configurados. Sem isso, valida e responde igual (em dev, loga);
 *  - NÃO guarda IP nem user agent. A sessão é um id aleatório do player, que
 *    não identifica a pessoa;
 *  - a resposta é sempre vazia (204). O beacon nem lê a resposta;
 *  - limite de requisições por IP, em memória.
 *
 * `GET` devolve só o país da visita (filtro de tráfego do player).
 */
export const runtime = 'nodejs';

/** 200 eventos + UTMs cabem folgado. O `sendBeacon` aceita até ~64 KB. */
const MAX_BYTES = 32 * 1024;

/* --------------------------------------------------------------- rate limit */

/**
 * 60 lotes por minuto por IP. Mais folgado que o quiz: em rede móvel muita
 * gente sai pelo mesmo IP (CGNAT) e cada pessoa manda vários lotes por vídeo.
 * **Por instância**: cada função do Vercel tem o seu Map, então o limite real
 * é 60 × instâncias quentes, e zera num cold start. É freio para robô burro e
 * laço no cliente, não proteção forte — essa, se um dia for preciso, mora no
 * firewall do Vercel.
 */
const JANELA_MS = 60_000;
const LIMITE_POR_JANELA = 60;
const MAX_IPS = 5_000;
const acessos = new Map<string, { inicio: number; n: number }>();

function excedeuLimite(ip: string, agora = Date.now()): boolean {
  if (acessos.size > MAX_IPS) {
    for (const [k, v] of acessos) if (agora - v.inicio > JANELA_MS) acessos.delete(k);
    if (acessos.size > MAX_IPS) acessos.clear();
  }
  const a = acessos.get(ip);
  if (!a || agora - a.inicio > JANELA_MS) {
    acessos.set(ip, { inicio: agora, n: 1 });
    return false;
  }
  a.n += 1;
  return a.n > LIMITE_POR_JANELA;
}

/** IP só como chave do limite em memória. Nunca é gravado nem logado. */
function ipDe(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] ?? request.headers.get('x-real-ip') ?? 'desconhecido').trim();
}

/** Mesma regra de `api/evento` e `api/quiz`: só páginas deste site. */
function daCasa(request: Request): boolean {
  const permitido = (valor: string | null) => {
    if (!valor) return false;
    try {
      const host = new URL(valor).host;
      return (
        host === 'abdomeninsano.com.br' ||
        host === 'www.abdomeninsano.com.br' ||
        host.endsWith('.abdomeninsano.com.br') ||
        host === 'localhost' ||
        host.startsWith('localhost:')
      );
    } catch {
      return false;
    }
  };
  return permitido(request.headers.get('origin')) || permitido(request.headers.get('referer'));
}

/* ------------------------------------------------------------------ repasse */

const metricsConfigurado = () => Boolean(process.env.METRICS_WORKER_URL && process.env.METRICS_WORKER_SECRET);
const emDev = process.env.NODE_ENV !== 'production';

/** Identifica este site nas métricas (o Worker atende mais de um projeto). */
const PROJETO = process.env.METRICS_PROJETO ?? 'abdomen-insano';

async function repassar(d: LoteValido): Promise<void> {
  const url = process.env.METRICS_WORKER_URL!;
  const resposta = await fetch(`${url.replace(/\/+$/, '')}/api/eventos`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.METRICS_WORKER_SECRET}`,
    },
    body: JSON.stringify({ ...d, projeto: PROJETO }),
  });
  if (!resposta.ok) {
    console.error('[api/player] serviço de métricas recusou o lote', { status: resposta.status, video: d.video });
  }
}

/* ------------------------------------------------------------------- handler */

const vazio = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  if (!daCasa(request)) {
    return NextResponse.json({ ok: false, motivo: 'origem_invalida' }, { status: 403 });
  }
  if (excedeuLimite(ipDe(request))) {
    return NextResponse.json({ ok: false, motivo: 'muitas_requisicoes' }, { status: 429 });
  }

  // `sendBeacon` manda string como text/plain e Blob com o tipo do Blob: lê cru.
  let corpo: unknown;
  try {
    const texto = await request.text();
    if (texto.length > MAX_BYTES) {
      return NextResponse.json({ ok: false, motivo: 'corpo_grande' }, { status: 413 });
    }
    corpo = JSON.parse(texto);
  } catch {
    return NextResponse.json({ ok: false, motivo: 'json_invalido' }, { status: 400 });
  }

  const r = validarLotePlayer(corpo);
  if (!r.ok) return NextResponse.json({ ok: false, motivo: r.motivo }, { status: 400 });

  if (emDev && r.descartados > 0) console.warn('[api/player] eventos descartados', r.descartados);

  if (metricsConfigurado()) {
    // Responde já; o repasse termina depois da resposta (`after`).
    after(() => repassar(r.dados).catch((e) => console.error('[api/player] erro ao repassar', e)));
  } else if (emDev) {
    console.info('[api/player] válido, não repassado (serviço de métricas ainda não configurado)', {
      video: r.dados.video,
      pagina: r.dados.pagina,
      variante: r.dados.variante,
      eventos: r.dados.eventos.map((e) => `${e.tipo}@${e.segundo}`).join(' '),
    });
  }
  return vazio();
}

/**
 * País da visita para o filtro de tráfego do player (`filtro.paises`). A
 * Vercel põe o cabeçalho na borda; fora dela (dev), `null` e o filtro deixa
 * passar. Não lê nem guarda IP.
 */
export function GET(request: Request) {
  const pais = request.headers.get('x-vercel-ip-country');
  return NextResponse.json(
    { pais: pais && /^[A-Z]{2}$/.test(pais) ? pais : null },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
