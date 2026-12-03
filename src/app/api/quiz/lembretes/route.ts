import { NextResponse } from 'next/server';
import { buscarCompraAprovadaPorEmail } from '@/lib/compra';
import { supabaseAdmin, supabaseConfigured } from '@/lib/supabase';
import { emailConfigurado, enviarEmail } from '@/lib/email/brevo';
import { BASE, emailLembrete, respostasDaLinha } from '@/lib/email/quiz-emails';
import { assinar } from '@/lib/email/token';

/**
 * Lembretes do quiz, chamados 1x por dia pelo cron da Vercel (vercel.json).
 *
 * Só para quem fez o quiz, não saiu da lista (`aceite_email`) e não comprou:
 * não há mais confirmação por e-mail, o aviso da tela é o aceite. A Cakto não
 * manda nada a quem desiste do checkout, então estes lembretes são o único
 * contato. Etapa 1: de 20 h a 3 dias depois do quiz. Etapa 2: 2 dias depois da 1.
 * Quem comprou sai da fila (lembrete_etapa = 9), olhando `compras` e `pending_provisions`. Lote limitado por execução
 * para caber no limite diário da Brevo.
 */
export const runtime = 'nodejs';
export const maxDuration = 60;

const LOTE = 120;
const H = 3_600_000;

type Linha = {
  email: string;
  nome: string | null;
  app: Record<string, unknown> | null;
  extras: Record<string, unknown> | null;
  lembrete_etapa: number;
};

/**
 * Comprou? Olha as duas pontas: a tabela `compras` (aviso de venda do site) e
 * `pending_provisions` (aviso de venda do app, que é o que libera o acesso).
 * Só a do site não basta: em 22/10 ela estava vazia, e quem comprou continuaria
 * recebendo lembrete de venda. A do app guarda o e-mail como veio da Cakto,
 * então a busca ignora maiúsculas (com `%` e `_` escapados).
 */
async function comprou(email: string): Promise<boolean> {
  if (await buscarCompraAprovadaPorEmail(email).catch(() => null)) return true;
  const padrao = email.replace(/[\\%_]/g, (c) => '\\' + c);
  const { data, error } = await supabaseAdmin().from('pending_provisions').select('email').ilike('email', padrao).limit(1);
  if (error) {
    console.error('[lembretes] consulta de venda do app falhou', { code: error.code });
    return false;
  }
  return (data ?? []).length > 0;
}

export async function GET(request: Request) {
  // A Vercel manda `Authorization: Bearer <CRON_SECRET>` nas chamadas do cron.
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  // Desligado por padrão (decisão de 03/12/2026) até o domínio de envio ser autenticado na Brevo.
  // Para religar: QUIZ_LEMBRETES=ligado na Vercel (e redeploy).
  if (process.env.QUIZ_LEMBRETES !== 'ligado') {
    return NextResponse.json({ ok: true, motivo: 'desligado' });
  }
  if (!supabaseConfigured() || !emailConfigurado()) {
    return NextResponse.json({ ok: true, motivo: 'nao_configurado' });
  }

  const agora = Date.now();
  const db = supabaseAdmin();
  const campos = 'email, nome, app, extras, lembrete_etapa';
  const [e1, e2] = await Promise.all([
    db
      .from('quiz_respostas')
      .select(campos)
      .eq('aceite_email', true)
      .eq('lembrete_etapa', 0)
      // Pela ÚLTIMA vez que fez o quiz (`atualizado_em`), entre 20 h e 3 dias: lead antigo
      // não recebe lembrete de um quiz de semanas atrás (e quem refaz o quiz volta à fila).
      .lte('atualizado_em', new Date(agora - 20 * H).toISOString())
      .gte('atualizado_em', new Date(agora - 72 * H).toISOString())
      .limit(LOTE),
    db
      .from('quiz_respostas')
      .select(campos)
      .eq('aceite_email', true)
      .eq('lembrete_etapa', 1)
      .lte('lembrete_em', new Date(agora - 44 * H).toISOString())
      .limit(LOTE),
  ]);
  if (e1.error || e2.error) {
    console.error('[lembretes] consulta falhou', { e1: e1.error?.code, e2: e2.error?.code });
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const fila = [...((e1.data ?? []) as Linha[]), ...((e2.data ?? []) as Linha[])].slice(0, LOTE);
  const conta = { enviados: 0, compraram: 0, falhas: 0 };
  for (const l of fila) {
    if (await comprou(l.email)) {
      await db.from('quiz_respostas').update({ lembrete_etapa: 9 }).eq('email', l.email);
      conta.compraram++;
      continue;
    }
    const etapa = (l.lembrete_etapa + 1) as 1 | 2;
    const t = assinar(l.email, 'sair');
    if (!t) return NextResponse.json({ ok: false, motivo: 'sem_segredo' }, { status: 500 });
    const m = emailLembrete(etapa, respostasDaLinha(l), `${BASE}/api/quiz/email?acao=sair&t=${t}`);
    const r = await enviarEmail({
      para: l.email,
      nome: l.nome ?? undefined,
      assunto: m.assunto,
      html: m.html,
      texto: m.texto,
      tags: [`quiz-lembrete-${etapa}`],
      descadastro: `${BASE}/api/quiz/email?acao=sair&t=${t}`,
    });
    if (!r.ok) {
      conta.falhas++;
      console.error('[lembretes] envio falhou', { etapa, motivo: r.motivo });
      continue;
    }
    await db
      .from('quiz_respostas')
      .update({ lembrete_etapa: etapa, lembrete_em: new Date().toISOString() })
      .eq('email', l.email);
    conta.enviados++;
  }
  return NextResponse.json({ ok: true, ...conta, fila: fila.length });
}
