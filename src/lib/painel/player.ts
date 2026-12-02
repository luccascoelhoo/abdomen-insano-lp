import { downsell, upsell } from '@/content/desafio';
import { desde, ErroDoPainel } from './dados';

/**
 * Leitura das métricas do Player Insano para a aba "Player" do painel.
 * Só servidor, pelo serviço de métricas (Worker + D1 na Cloudflare, à parte
 * do Supabase do app — ver `SI-Treinamentos/flameer-player`), com o mesmo
 * segredo que `src/app/api/player/route.ts` usa para repassar os eventos.
 *
 * Enquanto `METRICS_WORKER_URL`/`METRICS_WORKER_SECRET` não estiverem
 * configurados, a leitura volta como `pendente` (e não como erro): a aba
 * explica o que falta ligar.
 */

export type ResumoDoVideo = {
  video: string;
  sessoes: number;
  sessoesSom: number;
  sessoesFim: number;
  /** Média do maior segundo assistido com som; `null` se ninguém ligou o som. */
  mediaSegundos: number | null;
  ultimo: string | null;
};

export type PontoDeRetencao = { segundo: number; sessoes: number; pctDosComSom: number };

export type VarianteDoVideo = {
  variante: string;
  sessoes: number;
  pctSom: number;
  pctMarco: number;
  pctFim: number;
  mediaSegundos: number | null;
};

export type DetalheDoVideo = { curva: PontoDeRetencao[]; variantes: VarianteDoVideo[] };

export type Leitura<T> = { estado: 'pendente'; motivo: string } | { estado: 'ok'; dados: T };

/** O que o painel sabe de cada vídeo do funil (nome e minutos que importam), pelo id do player. */
export type VideoConhecido = { nome: string; pitch: number | null; recusa: number | null; duracao: number | null };

export function videosConhecidos(): Map<string, VideoConhecido> {
  const m = new Map<string, VideoConhecido>();
  for (const [nome, pagina] of [
    ['Upsell (Shape Insano 360)', upsell],
    ['Downsell (Shape Insano 360)', downsell],
  ] as const) {
    const vsl = pagina.vsl;
    if (!vsl?.playerId) continue;
    m.set(vsl.playerId, {
      nome,
      pitch: vsl.delaySegundos > 0 ? vsl.delaySegundos : null,
      recusa: vsl.recusaSegundos ?? null,
      duracao: vsl.proprio?.duracao ?? null,
    });
  }
  return m;
}

/* ------------------------------------------------------------------ leitura */

const PENDENTE = 'O serviço de métricas do player (METRICS_WORKER_URL/METRICS_WORKER_SECRET) ainda não está configurado.';
/** Mesmo valor que `src/app/api/player/route.ts` manda ao repassar: identifica este site no Worker. */
const PROJETO = process.env.METRICS_PROJETO ?? 'abdomen-insano';

function metricsConfigurado(): boolean {
  return Boolean(process.env.METRICS_WORKER_URL && process.env.METRICS_WORKER_SECRET);
}

/** Chama um endpoint de leitura do Worker de métricas. `null` = ainda não configurado. */
async function lerDoWorker(caminho: string, params: Record<string, string>): Promise<unknown[] | Record<string, unknown> | null> {
  if (!metricsConfigurado()) return null;
  const url = new URL(`${process.env.METRICS_WORKER_URL!.replace(/\/+$/, '')}/api/${caminho}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const resposta = await fetch(url, {
    headers: { authorization: `Bearer ${process.env.METRICS_WORKER_SECRET}` },
    cache: 'no-store',
  });
  if (!resposta.ok) throw new ErroDoPainel(`serviço de métricas: HTTP ${resposta.status}`);
  return resposta.json();
}

/** Número obrigatório: fora do formato vira erro na tela, nunca "NaN" com cara de número. */
function n(linha: Record<string, unknown>, campo: string, rotulo: string): number {
  const v = Number(linha[campo]);
  if (linha[campo] === null || linha[campo] === undefined || !Number.isFinite(v)) {
    throw new ErroDoPainel(`${rotulo}: campo ${campo} ausente ou inválido`);
  }
  return v;
}

function nOuNulo(linha: Record<string, unknown>, campo: string): number | null {
  const v = Number(linha[campo]);
  return linha[campo] === null || linha[campo] === undefined || !Number.isFinite(v) ? null : v;
}

export async function lerResumoDoPlayer(dias: number): Promise<Leitura<ResumoDoVideo[]>> {
  const data = await lerDoWorker('resumo', { projeto: PROJETO, desde: desde(dias).toISOString() });
  if (data === null) return { estado: 'pendente', motivo: PENDENTE };
  const linhas = (data ?? []) as Record<string, unknown>[];
  return {
    estado: 'ok',
    dados: linhas.map((l) => ({
      video: String(l.video),
      sessoes: n(l, 'sessoes', 'resumo do player'),
      sessoesSom: n(l, 'sessoes_som', 'resumo do player'),
      sessoesFim: n(l, 'sessoes_fim', 'resumo do player'),
      mediaSegundos: nOuNulo(l, 'media_segundos'),
      ultimo: typeof l.ultimo === 'string' ? l.ultimo : null,
    })),
  };
}

export async function lerDetalheDoVideo(video: string, dias: number): Promise<Leitura<DetalheDoVideo>> {
  const p = { projeto: PROJETO, video, desde: desde(dias).toISOString() };
  if (!metricsConfigurado()) return { estado: 'pendente', motivo: PENDENTE };
  const [r, v] = await Promise.all([
    lerDoWorker('retencao', p) as Promise<Record<string, unknown>>,
    lerDoWorker('variantes', p) as Promise<Record<string, unknown>[]>,
  ]);

  const curva = ((r.curva ?? []) as Record<string, unknown>[]).map((l) => ({
    segundo: n(l, 'segundo', 'retenção'),
    sessoes: n(l, 'sessoes_com_som', 'retenção'),
    pctDosComSom: nOuNulo(l, 'pct_dos_com_som') ?? 0,
  }));
  const variantes = ((v ?? []) as Record<string, unknown>[]).map((l) => ({
    variante: String(l.variante),
    sessoes: n(l, 'sessoes', 'variantes'),
    pctSom: nOuNulo(l, 'pct_som') ?? 0,
    pctMarco: nOuNulo(l, 'pct_marco') ?? 0,
    pctFim: nOuNulo(l, 'pct_fim') ?? 0,
    mediaSegundos: nOuNulo(l, 'media_segundos'),
  }));
  return { estado: 'ok', dados: { curva, variantes } };
}

/** % dos que ligaram o som que chegaram ao segundo `s` (o bloco de 5 s que contém `s`). */
export function pctNoSegundo(curva: PontoDeRetencao[], s: number): number | null {
  if (!curva.length) return null;
  const alvo = Math.floor(s / 5) * 5;
  const ponto = curva.find((p) => p.segundo === alvo);
  return ponto ? ponto.pctDosComSom : 0;
}

/** `m:ss` de um tempo de conteúdo. */
export function relogio(s: number | null): string {
  if (s === null || !Number.isFinite(s)) return '—';
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
