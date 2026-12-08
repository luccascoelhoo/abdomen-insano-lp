'use client';

import { VslPlayer } from '@/components/funil/VslPlayer';
import { CtaButton } from '@/components/ui/CtaButton';
import type { Vsl } from '@/content/desafio';
import type { PropsTela, TelaVideo as TelaVideoT } from '../tipos';
import { BotaoTresD, Cabecalho, ProvaSocial, SetaDoBotao } from './comum';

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

  return (
    <section className="q-video">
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
