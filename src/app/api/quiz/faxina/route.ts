import { NextResponse } from 'next/server';
import { supabaseAdmin, supabaseConfigured } from '@/lib/supabase';
import { corteSeguro, limiteDaFaxina, MESES_DE_GUARDA } from '@/lib/faxina';

/**
 * Faxina do quiz, chamada 1x por dia pelo cron da Vercel (vercel.json).
 *
 * Cumpre o que a Política de Privacidade promete na seção 13: quem não compra
 * nem cria conta tem o e-mail, o WhatsApp e as respostas apagados em até 12 meses
 * depois da última atividade no quiz, e as telas vistas também em 12 meses.
 * Apaga de `quiz_respostas` (por `atualizado_em`) e de `quiz_eventos` (por
 * `criado_em`). Os registros de compra ficam em `compras` e seguem a regra dos
 * 5 anos, fora daqui.
 *
 * Só guarda contagens no log, nunca e-mail ou nome. Desligar sem deploy:
 * QUIZ_FAXINA=desligada na Vercel.
 */
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (process.env.QUIZ_FAXINA === 'desligada') {
    return NextResponse.json({ ok: true, motivo: 'desligada' });
  }
  if (!supabaseConfigured()) {
    return NextResponse.json({ ok: true, motivo: 'nao_configurado' });
  }

  const agora = new Date();
  const limite = limiteDaFaxina(agora);
  if (!corteSeguro(limite, agora)) {
    console.error('[faxina] corte recusado: mais novo que 360 dias', { limite: limite.toISOString() });
    return NextResponse.json({ ok: false, motivo: 'corte_inseguro' }, { status: 500 });
  }
  const corte = limite.toISOString();

  const db = supabaseAdmin();
  const [respostas, eventos] = await Promise.all([
    db.from('quiz_respostas').delete({ count: 'exact' }).lt('atualizado_em', corte),
    db.from('quiz_eventos').delete({ count: 'exact' }).lt('criado_em', corte),
  ]);
  if (respostas.error || eventos.error) {
    console.error('[faxina] falhou', { respostas: respostas.error?.code, eventos: eventos.error?.code });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const conta = { respostas: respostas.count ?? 0, eventos: eventos.count ?? 0 };
  console.log('[faxina] apagados', { ...conta, meses: MESES_DE_GUARDA, corte });
  return NextResponse.json({ ok: true, ...conta, corte });
}
