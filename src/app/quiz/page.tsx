import type { Metadata } from 'next';
import { Quiz } from '@/components/quiz/Quiz';
import { BlocoOfertaQuiz } from '@/components/quiz/BlocoOfertaQuiz';
import { ofertaV2 } from '@/content/lp-v2';
import { parcelamentoDaOferta } from '@/lib/parcelamento';
import { ID_FRONT, produtoPorId } from '@/lib/produtos';
import '@/app/v2/v2.css';
import './quiz.css';
import './resultado.css';
import './oferta.css';
import './controles.css';

export const metadata: Metadata = {
  title: 'Descubra o que está escondendo o seu abdômen | Desafio Abdômen Insano',
  description: 'Responda em 2 minutos e receba o seu diagnóstico: o que esconde o seu abdômen e como trincar em 42 dias.',
  // Página de anúncio: fora do Google para não competir com a home.
  robots: { index: false, follow: true },
  // Quem manda o link do quiz no WhatsApp vê o quiz, não a home.
  openGraph: {
    type: 'website',
    url: 'https://quiz.abdomeninsano.com.br',
    locale: 'pt_BR',
    siteName: 'Desafio Abdômen Insano',
    title: 'Descubra o que está escondendo o seu abdômen',
    description: 'Responda em 2 minutos e receba o seu diagnóstico de graça.',
    images: [{ url: '/img/og-card.jpg', width: 1200, height: 630, alt: 'Desafio Abdômen Insano' }],
  },
};

/**
 * Quiz sem VSL (formato 1 de 4). As telas são dados (`content/quiz.ts`); a
 * oferta final é renderizada aqui no servidor (preço vivo da Cakto) e entra no
 * quiz como `oferta`.
 */
export default async function PaginaQuiz() {
  const slug = produtoPorId(ID_FRONT)?.oferta;
  const parcelamento = (slug ? await parcelamentoDaOferta(slug) : null) ?? ofertaV2.card.reserva;
  return <Quiz oferta={<BlocoOfertaQuiz parcelamento={parcelamento} />} />;
}
