import { supabaseAdmin, supabaseConfigured } from '@/lib/supabase';
import { downsell, upsell } from '@/content/desafio';
import { desde, ErroDoPainel } from './dados';

/**
 * Leitura das métricas do Player Insano para a aba "Player" do painel.
 * Só servidor, pela service role, pelas funções de `supabase/player_eventos.sql`
 * (`player_resumo`, `player_retencao`, `player_variantes`).
 *
 * Enquanto o SQL não estiver aplicado no Supabase, a leitura volta como
 * `pendente` (e não como erro): a aba explica o que falta ligar.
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

type ErroPg = { message: string; code?: string };

/** Tabela ou função ainda não criada: o SQL do player não foi aplicado. */
const faltaOSql = (e: ErroPg) =>
  e.code === '42P01' || e.code === '42883' || e.code === 'PGRST202' || /does not exist|could not find the function/i.test(e.message);

const PENDENTE = 'O SQL do player (supabase/player_eventos.sql) ainda não foi aplicado no Supabase.';

function banco() {
  if (!supabaseConfigured()) throw new ErroDoPainel('Supabase não configurado neste ambiente.');
  return supabaseAdmin();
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
  const { data, error } = await banco().rpc('player_resumo', { desde: desde(dias).toISOString() });
  if (error) {
    if (faltaOSql(error)) return { estado: 'pendente', motivo: PENDENTE };
    throw new ErroDoPainel(`resumo do player: ${error.message}`);
  }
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
  const db = banco();
  const p = { video, desde: desde(dias).toISOString() };
  const [r, v] = await Promise.all([db.rpc('player_retencao', p), db.rpc('player_variantes', p)]);
  for (const res of [r, v]) {
    if (res.error && faltaOSql(res.error)) return { estado: 'pendente', motivo: PENDENTE };
  }
  if (r.error) throw new ErroDoPainel(`retenção: ${r.error.message}`);
  if (v.error) throw new ErroDoPainel(`variantes: ${v.error.message}`);

  const curva = ((r.data ?? []) as Record<string, unknown>[]).map((l) => ({
    segundo: n(l, 'segundo', 'retenção'),
    sessoes: n(l, 'sessoes_com_som', 'retenção'),
    pctDosComSom: nOuNulo(l, 'pct_dos_com_som') ?? 0,
  }));
  const variantes = ((v.data ?? []) as Record<string, unknown>[]).map((l) => ({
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
