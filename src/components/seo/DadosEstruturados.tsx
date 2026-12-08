import { marca, oferta } from '@/content/desafio';
import { faqV2 } from '@/content/lp-v2';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.abdomeninsano.com.br';

/**
 * Dados estruturados da home (rich result das perguntas, site, empresa e o
 * produto). Ficavam no layout raiz e saíam em todas as páginas, até no quiz e
 * no upsell; agora só na página de vendas, que é a que vai para o Google.
 */
export const dadosEstruturados = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'FAQPage',
      mainEntity: faqV2.itens.map((item) => ({
        '@type': 'Question',
        name: item.pergunta,
        acceptedAnswer: { '@type': 'Answer', text: item.resposta },
      })),
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#site`,
      url: siteUrl,
      name: marca.nome,
      inLanguage: 'pt-BR',
      publisher: { '@id': `${siteUrl}/#org` },
    },
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#org`,
      name: marca.nome,
      legalName: 'SI TREINAMENTOS LTDA',
      url: siteUrl,
      logo: `${siteUrl}${marca.logo}`,
      email: 'contatoshapeinsano@gmail.com',
    },
    {
      '@type': 'Product',
      name: marca.nome,
      description: marca.descricao,
      // Imagem de verdade (o Google não aceita SVG em produto): o card de compartilhamento.
      image: `${siteUrl}/img/og-card.jpg`,
      brand: { '@type': 'Brand', name: 'Flameer' },
      offers: {
        '@type': 'Offer',
        price: oferta.precoNumero,
        priceCurrency: oferta.precoMoeda,
        availability: 'https://schema.org/InStock',
        url: siteUrl,
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy',
          applicableCountry: 'BR',
          returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
          merchantReturnDays: 15,
          returnMethod: 'https://schema.org/ReturnByMail',
          returnFees: 'https://schema.org/FreeReturn',
        },
        // Produto digital: sem frete e acesso imediato.
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: oferta.precoMoeda },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BR' },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
            transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
          },
        },
      },
    },
  ],
};

/** O `<script type="application/ld+json">` da home. */
export function DadosEstruturados() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dadosEstruturados) }} />;
}
