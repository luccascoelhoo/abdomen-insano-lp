'use client';

import { useEffect, useRef } from 'react';
import { VslPlayer } from '@/components/funil/VslPlayer';
import { CtaButton } from '@/components/ui/CtaButton';
import type { Vsl } from '@/content/desafio';
import type { PropsTela, TelaVideo as TelaVideoT } from '../tipos';
import { BotaoTresD, Cabecalho, ProvaSocial, SetaDoBotao } from './comum';
import { enviarEventoQuiz } from '@/lib/quiz-evento';

/** De quantos em quantos segundos a VSL manda "cheguei aqui" ao painel, e até onde. */
const MARCO_S = 5;
const ATE_S = 900;

type PlayerComTempo = HTMLElement & { onTime?: (segundos: number, fn: () => void, opcoes?: { once?: boolean }) => void };

/**
 * Onde a pessoa sai da VSL: a cada 5 s de vídeo assistido, um evento `video`
 * (tela = id do vídeo, índice = segundo). O painel monta a retenção do vídeo
 * com a sessão de cada um. Usa o `onTime` do Flameer Player (o mesmo do botão
 * com atraso), então pausar ou voltar não manda marco de novo.
 */
function useMarcosDoVideo(caixa: React.RefObject<HTMLElement | null>, idDoVideo: string, ligado: boolean) {
  useEffect(() => {
    const raiz = caixa.current;
    if (!ligado || !raiz) return;
    let ligou = false;
    const registrar = () => {
      const player = raiz.querySelector<PlayerComTempo>('flameer-player');
      if (ligou || !player?.onTime) return;
      ligou = true;
      for (let s = MARCO_S; s <= ATE_S; s += MARCO_S) {
        player.onTime(s, () => enviarEventoQuiz({ evento: 'video', indice: s, tela: idDoVideo }), { once: true });
      }
    };
    raiz.addEventListener('player:ready', registrar, true);
    // Player que já estava pronto antes do efeito (volta à tela).
    registrar();
    return () => raiz.removeEventListener('player:ready', registrar, true);
  }, [caixa, idDoVideo, ligado]);
}

/**
 * Mini VSL dentro do quiz, no Flameer Player (o mesmo componente do upsell).
 * O botão nasce com a classe `esconder` e o player revela quando o vídeo chega
 * em `delaySegundos`; se o player não responder, o `VslPlayer` revela sozinho
 * depois de alguns segundos (ninguém fica preso no vídeo). Sem vídeo ainda, o
 * espaço reservado aparece e o botão já vem visível.
 */
export function TelaVideo({ tela, respostas, avancar }: PropsTela<TelaVideoT>) {
  const comVideo = Boolean(tela.flameer);
  const vsl: Vsl = { playerId: '', scriptUrl: '', delaySegundos: tela.delaySegundos, flameer: tela.flameer || undefined };
  const escondido = comVideo && tela.delaySegundos > 0;
  const caixa = useRef<HTMLElement>(null);
  useMarcosDoVideo(caixa, tela.id, comVideo);

  return (
    <section className="q-video" ref={caixa}>
      {tela.titulo && <Cabecalho titulo={tela.titulo} sub={tela.sub} respostas={respostas} />}
      <div className="q-video__player">
        <VslPlayer vsl={vsl} />
        {!comVideo && <p className="q-video__aviso">Vídeo em produção</p>}
      </div>
      <div className={`q-rodape q-video__rodape${escondido ? ' esconder' : ''}`}>
        {tela.checkout ? (
          <CtaButton className="q-botao q-video__cta" origem={tela.checkout}>
            <span className="q-botao__base" aria-hidden="true" />
            <span className="q-botao__face">
              {tela.botao}
              <SetaDoBotao />
            </span>
          </CtaButton>
        ) : (
          <BotaoTresD onClick={avancar}>{tela.botao}</BotaoTresD>
        )}
        <ProvaSocial />
      </div>
    </section>
  );
}
