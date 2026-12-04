'use client';

import { useEffect, useRef } from 'react';
import { FLAMEER_EMBED_URL, PLAYER_DA_VSL, type Vsl } from '@/content/desafio';

type SmartPlayer = HTMLElement & {
  displayHiddenElements?: (segundos: number, seletores: string[], opcoes?: { persist?: boolean }) => void;
  /** Dispara quando o vídeo passa de `segundos` (tempo do vídeo, já na velocidade do player). */
  onTime?: (segundos: number, fn: () => void, opcoes?: { once?: boolean }) => void;
};

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'vturb-smartplayer': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
      'flameer-player': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement> & { video?: string }, HTMLElement>;
    }
  }
}

/** Seletor dos elementos que só aparecem no minuto do pitch. */
export const SELETOR_ESCONDIDO = '.esconder';

/**
 * Quanto esperar o player dar sinal de vida antes de assumir que ele morreu.
 * Generoso de propósito: 3G ruim carrega o `player.js` em alguns segundos, e
 * revelar cedo demais entrega o botão antes do argumento.
 */
const ESPERA_PELO_PLAYER_MS = 12000;

/** Elementos que esperam o fim do vídeo (o "não quero" do upsell). */
const CLASSE_FIM = 'esconder-fim';

/** Quanto o "não quero" espera depois de o vídeo chegar ao fim. */
const RECUSA_ESPERA_MS = 4000;

function revelarEscondidos() {
  document.querySelectorAll<HTMLElement>(SELETOR_ESCONDIDO).forEach((el) => {
    el.classList.remove('esconder');
  });
  revelarFim();
}

function revelarFim() {
  document.querySelectorAll<HTMLElement>(`.${CLASSE_FIM}`).forEach((el) => {
    el.classList.remove(CLASSE_FIM);
  });
}

/**
 * VSL vertical da VTurb (ConverteAI).
 *
 * Aceita os dois embeds que o painel da VTurb gera:
 *  - atual (`.../v4/player.js`): elemento `<vturb-smartplayer id="vid-ID">`,
 *    e os botões são revelados pela API oficial `displayHiddenElements`;
 *  - antigo (`.../player.js`): `<div id="vid_ID">` + script com id `scr_ID`,
 *    e o delay é contado aqui mesmo pelo `timeupdate` do vídeo.
 * Nos dois casos quem já passou do pitch vê os botões de novo ao recarregar.
 *
 * Sem `playerId`, mostra o espaço reservado no mesmo formato 9:16 — a página
 * continua com o desenho certo enquanto o vídeo não chega.
 */
function VslVturb({ vsl }: { vsl: Vsl }) {
  const caixa = useRef<HTMLDivElement>(null);
  /*
   * O Flameer Player fala a mesma API do player novo da VTurb (`player:ready`,
   * `displayHiddenElements`, `onTime`), então segue o mesmo caminho do v4.
   */
  const flameer = PLAYER_DA_VSL === 'flameer' ? vsl.flameer : undefined;
  const idDoPlayer = flameer ?? vsl.playerId;
  const urlDoScript = flameer ? FLAMEER_EMBED_URL : vsl.scriptUrl;
  const configurado = Boolean(idDoPlayer && urlDoScript);
  const v4 = Boolean(flameer) || vsl.scriptUrl.includes('/v4/');

  useEffect(() => {
    const wrapper = caixa.current;
    if (!configurado || !wrapper) return;

    const chaveVisto = `ai_vsl_pitch_${idDoPlayer}`;
    const limpar: (() => void)[] = [];

    if (v4) {
      const player = wrapper.querySelector<SmartPlayer>(flameer ? 'flameer-player' : 'vturb-smartplayer');
      let playerRespondeu = false;
      const aoFicarPronto = () => {
        playerRespondeu = true;
        if (vsl.delaySegundos > 0) {
          player?.displayHiddenElements?.(vsl.delaySegundos, [SELETOR_ESCONDIDO], { persist: true });
        }
        if (vsl.recusaSegundos) agendarRecusa(player);
      };
      /*
       * O "não quero" entra uns segundos depois do fim do vídeo. Quem já
       * chegou ao fim numa visita anterior não espera de novo — sem isso,
       * recarregar a página deixaria o comprador sem saída até o fim do vídeo.
       */
      const chaveFim = `ai_vsl_fim_${idDoPlayer}`;
      function agendarRecusa(alvo: SmartPlayer | null) {
        try {
          if (localStorage.getItem(chaveFim)) return revelarFim();
        } catch {}
        alvo?.onTime?.(
          vsl.recusaSegundos ?? 0,
          () => {
            const t = window.setTimeout(() => {
              revelarFim();
              try {
                localStorage.setItem(chaveFim, '1');
              } catch {}
            }, RECUSA_ESPERA_MS);
            limpar.push(() => window.clearTimeout(t));
          },
          { once: true },
        );
      }
      player?.addEventListener('player:ready', aoFicarPronto);
      limpar.push(() => player?.removeEventListener('player:ready', aoFicarPronto));

      /*
       * Rede de segurança: com delay, os DOIS botões ficam escondidos — o de
       * compra e o de recusa. Se o player não subir (bloqueador, rede ruim,
       * VTurb fora do ar), quem JÁ PAGOU fica numa página sem nenhuma saída,
       * nem para o /obrigado. Perder o upsell é caro; prender o comprador é
       * pior.
       *
       * A rede só dispara se o player NUNCA respondeu. Player vivo manda
       * sozinho — é por isso que pausar o vídeo não antecipa o botão.
       */
      if (vsl.delaySegundos > 0) {
        const prazo = window.setTimeout(() => {
          if (playerRespondeu) return;
          console.error('[vsl] player não respondeu; revelando os botões', { playerId: idDoPlayer });
          revelarEscondidos();
        }, ESPERA_PELO_PLAYER_MS);
        limpar.push(() => window.clearTimeout(prazo));
      }
    } else if (vsl.delaySegundos > 0) {
      try {
        if (localStorage.getItem(chaveVisto)) revelarEscondidos();
      } catch {
        /* storage bloqueado — conta o delay normalmente */
      }
      // `timeupdate` não borbulha, mas passa pela captura no ancestral.
      const aoAvancar = (evento: Event) => {
        const video = evento.target as HTMLVideoElement;
        if (video.currentTime < vsl.delaySegundos) return;
        revelarEscondidos();
        try {
          localStorage.setItem(chaveVisto, '1');
        } catch {}
        wrapper.removeEventListener('timeupdate', aoAvancar, true);
      };
      wrapper.addEventListener('timeupdate', aoAvancar, true);
      limpar.push(() => wrapper.removeEventListener('timeupdate', aoAvancar, true));
    }

    if (!document.querySelector(`script[src="${urlDoScript}"]`)) {
      const s = document.createElement('script');
      s.src = urlDoScript;
      s.async = true;
      // Falha de carga é resposta definitiva: não adianta esperar o prazo.
      s.addEventListener('error', () => {
        console.error('[vsl] player.js não carregou; revelando os botões', { src: urlDoScript });
        revelarEscondidos();
      });
      if (v4) {
        document.head.appendChild(s);
      } else {
        // O player antigo procura o próprio <script> pelo id e monta ao lado dele.
        s.id = `scr_${idDoPlayer}`;
        wrapper.appendChild(s);
      }
    }

    return () => limpar.forEach((fn) => fn());
  }, [configurado, v4, flameer, idDoPlayer, urlDoScript, vsl.delaySegundos, vsl.recusaSegundos]);

  if (!configurado) {
    return (
      <div className="funil__vsl funil__vsl--vazio" role="img" aria-label="Vídeo em breve">
        <span className="funil__vsl-play" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
          </svg>
        </span>
        <span className="funil__vsl-nota">VSL</span>
      </div>
    );
  }

  return (
    <div className="funil__vsl" ref={caixa}>
      {flameer ? (
        <flameer-player video={flameer} style={{ display: 'block', margin: '0 auto', width: '100%' }} />
      ) : v4 ? (
        <vturb-smartplayer id={`vid-${vsl.playerId}`} style={{ display: 'block', margin: '0 auto', width: '100%' }} />
      ) : (
        <div id={`vid_${vsl.playerId}`} style={{ position: 'relative', width: '100%', padding: '177.78% 0 0' }} />
      )}
    </div>
  );
}

/**
 * VSL do funil: sempre a VTurb. O player próprio (Player Insano) saiu deste
 * repositório em 02/12/2026 — mora agora em
 * SI-Treinamentos/flameer-player, como projeto à parte.
 */
export function VslPlayer({ vsl }: { vsl: Vsl }) {
  return <VslVturb vsl={vsl} />;
}
