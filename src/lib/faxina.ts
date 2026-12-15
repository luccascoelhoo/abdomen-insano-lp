/**
 * Prazo de guarda dos dados do quiz: 12 meses (Política de Privacidade, seção 13).
 * A rotina `/api/quiz/faxina` apaga o que passou disso. Fica num arquivo próprio
 * para a data de corte ser testada sem banco.
 */
export const MESES_DE_GUARDA = 12;

/**
 * Tudo que foi atualizado ANTES desta data passa do prazo. Conta em meses de
 * calendário, em UTC, para o corte não depender do fuso do servidor.
 */
export function limiteDaFaxina(agora: Date = new Date()): Date {
  const limite = new Date(agora.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - MESES_DE_GUARDA);
  return limite;
}

/**
 * Trava de segurança: um corte mais novo que 360 dias nunca vale. Se um dia a
 * conta acima for mexida e passar a apagar dado recente, a rotina recusa em vez
 * de apagar.
 */
export function corteSeguro(limite: Date, agora: Date = new Date()): boolean {
  const DIA = 86_400_000;
  return Number.isFinite(limite.getTime()) && agora.getTime() - limite.getTime() >= 360 * DIA;
}
