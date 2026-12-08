'use client';

import Image from 'next/image';
import type { PropsTela, TelaLista as TelaListaT } from '../tipos';
import { Cabecalho, IconeCheck, useEscolhaUnica } from './comum';

/** Escolha única em lista (cartões da PremiumOptionsList do app): avança ao tocar. */
export function TelaLista({ tela, respostas, responder }: PropsTela<TelaListaT>) {
  const { atual, escolher } = useEscolhaUnica(tela.chave, respostas, responder);
  return (
    <section>
      <Cabecalho titulo={tela.titulo} sub={tela.sub} respostas={respostas} />
      {tela.img && (
        <div className="q-lista__img">
          <Image src={tela.img} alt="" fill sizes="(max-width: 560px) 100vw, 520px" />
        </div>
      )}
      <div className="q-lista">
        {tela.opcoes.map((o) => (
          <button
            key={o.v}
            type="button"
            className="q-opcao"
            aria-pressed={atual === o.v}
            onClick={() => escolher(o.v)}
          >
            {o.icone && (
              <span className="q-opcao__icone" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.icone} alt="" width={30} height={30} loading="eager" />
              </span>
            )}
            <span className="q-opcao__texto">{o.rotulo}</span>
            <span className="q-opcao__radio" aria-hidden="true">
              <IconeCheck />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
