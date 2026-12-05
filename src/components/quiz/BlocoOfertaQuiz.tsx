import type { Parcelamento } from '@/lib/parcelamento';
import { CartaoPremium } from './oferta/CartaoPremium';

/**
 * A página final do quiz (componente de servidor: o preço vem vivo da Cakto
 * pela página). Só o cartão premium: o desconto, o que recebe, o preço com UM
 * botão de compra (o `CtaButton` de sempre: UTMs + InitiateCheckout) e o
 * lembrete do e-mail.
 *
 * Oferta curta, como a do Cariani (05/12/2026). Saíram "Como funciona", a seção
 * de garantia, o FAQ e o fechamento com o segundo botão: a página tinha 8.789 px
 * no celular e 49 de 70 pessoas saíam sem clicar. A garantia continua numa linha
 * embaixo do botão.
 */
export function BlocoOfertaQuiz({ parcelamento }: { parcelamento: Parcelamento }) {
  return (
    <div className="v2 qo-blocos">
      <CartaoPremium parcelamento={parcelamento} />
    </div>
  );
}
