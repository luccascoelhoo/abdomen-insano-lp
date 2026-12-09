import { downsell, upsell } from '@/content/desafio';

/**
 * As VSLs do upsell e do downsell tocam no Flameer Player, e as métricas
 * delas ficam no banco do player (Cloudflare D1), não no Supabase. O painel lê
 * pela rota só de leitura do player (`/api/leitura/*`), com a chave
 * `FLAMEER_LEITURA_TOKEN` (a mesma do segredo `LEITURA_TOKEN` do Worker).
 */
const BASE = (process.env.FLAMEER_URL ?? 'https://flameer-player.atlas-web.workers.dev').replace(/\/$/, '');
const PROJETO = 'abdomen-insano';

export type VslDoFunil = {
  id: string;
  rotulo: string;
  /** Sessões que abriram a página com o player. */
  visitas: number;
  ligaramSom: number;
  /** Chegaram ao segundo em que o botão de compra aparece. */
  chegaramAoBotao: number;
  foramAteOFim: number;
  clicaram: number;
  venderam: number;
  receitaCentavos: number;
  mediaSegundos: number | null;
  /** % de quem ligou o som ainda assistindo, a cada 5 s. */
  curva: { segundo: number; pct: number }[];
  marcas: { segundo: number; rotulo: string }[];
};

export type LeituraDasVsls = { configurado: false } | { configurado: true; vsls: VslDoFunil[] } | { configurado: true; erro: string };

const VSLS = [
  { id: upsell.vsl.flameer ?? 'upsell', rotulo: 'Upsell: Shape Insano 360', vsl: upsell.vsl },
  { id: downsell.vsl.flameer ?? 'downsell', rotulo: 'Downsell: Shape Insano 360 com desconto', vsl: downsell.vsl },
];

type LinhaResumo = {
  video: string;
  sessoes: number;
  sessoes_som: number | null;
  sessoes_fim: number | null;
  sessoes_marco: number | null;
  sessoes_clique: number | null;
  sessoes_venda: number | null;
  receita_centavos: number | null;
  media_segundos: number | null;
};
type Retencao = { curva: { segundo: number; pct_dos_com_som: number }[] };

async function ler<T>(caminho: string, token: string): Promise<T> {
  const r = await fetch(`${BASE}${caminho}`, {
    headers: { authorization: `Bearer ${token}` },
    next: { revalidate: 60 },
  });
  if (!r.ok) throw new Error(`player respondeu ${r.status}`);
  return (await r.json()) as T;
}

export async function lerVslsDoFunil(desde: Date): Promise<LeituraDasVsls> {
  const token = process.env.FLAMEER_LEITURA_TOKEN;
  if (!token) return { configurado: false };
  const quando = encodeURIComponent(desde.toISOString());
  try {
    const [resumo, ...retencoes] = await Promise.all([
      ler<LinhaResumo[]>(`/api/leitura/resumo?projeto=${PROJETO}&desde=${quando}`, token),
      ...VSLS.map((v) => ler<Retencao>(`/api/leitura/retencao?video=${encodeURIComponent(v.id)}&desde=${quando}`, token)),
    ]);
    const vsls = VSLS.map((v, i): VslDoFunil => {
      const r = resumo.find((l) => l.video === v.id);
      const marcas = [{ segundo: v.vsl.delaySegundos, rotulo: 'botão' }];
      if (v.vsl.recusaSegundos) marcas.push({ segundo: v.vsl.recusaSegundos, rotulo: '"não quero"' });
      return {
        id: v.id,
        rotulo: v.rotulo,
        visitas: r?.sessoes ?? 0,
        ligaramSom: r?.sessoes_som ?? 0,
        chegaramAoBotao: r?.sessoes_marco ?? 0,
        foramAteOFim: r?.sessoes_fim ?? 0,
        clicaram: r?.sessoes_clique ?? 0,
        venderam: r?.sessoes_venda ?? 0,
        receitaCentavos: r?.receita_centavos ?? 0,
        mediaSegundos: r?.media_segundos === null || r?.media_segundos === undefined ? null : Math.round(r.media_segundos),
        curva: retencoes[i].curva.map((c) => ({ segundo: c.segundo, pct: c.pct_dos_com_som })),
        marcas,
      };
    });
    return { configurado: true, vsls };
  } catch (e) {
    console.error('[painel] métricas do Flameer Player', e);
    return { configurado: true, erro: e instanceof Error ? e.message : 'erro inesperado' };
  }
}
