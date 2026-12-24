import Script from 'next/script';
import { FLAMEER_EMBED_URL } from '@/content/desafio';

/**
 * Depoimentos em vídeo dentro da seção de depoimentos. O `embed.js` do
 * Flameer Player pode ser carregado mais de uma vez na página (ele não
 * registra o elemento de novo), e cada `<flameer-player>` busca a própria
 * configuração no painel.
 *
 * `lazyOnload`: os vídeos ficam no meio da página, e o player não pode disputar
 * a rede do celular com a primeira tela nem com o pixel.
 */
export function DepoimentosVideoV2({ titulo, videos }: { titulo: string; videos: readonly string[] }) {
  if (!videos.length) return null;
  return (
    <>
      <p className="v2-mais-resultados">{titulo}</p>
      <div className="v2-depo-videos">
        {videos.map((id) => (
          <div key={id} className="v2-depo-video">
            <flameer-player video={id} />
          </div>
        ))}
      </div>
      <Script src={FLAMEER_EMBED_URL} strategy="lazyOnload" />
    </>
  );
}
