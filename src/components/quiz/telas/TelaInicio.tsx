'use client';

import Image from 'next/image';
import { Rico } from '@/components/v2/Rico';
import { texto } from '../motor';
import type { PropsTela, TelaInicio as TelaInicioT } from '../tipos';
import { useEscolhaUnica } from './comum';

/**
 * Capa do quiz. Com `pergunta`, a promessa vem em cima e a primeira pergunta
 * já aparece em cartões com foto: o toque de começar é a resposta (como a capa
 * do quiz do Cariani). Sem `pergunta`, é a capa antiga: foto e UM botão.
 * A capa com botão perdia 51% de quem chegava (03 a 05/12/2026).
 */
export function TelaInicio({ tela, respostas, avancar, responder }: PropsTela<TelaInicioT>) {
  const nota = texto(tela.nota, respostas);
  const credito = texto(tela.credito, respostas);
  return (
    <section className={`q-inicio${tela.pergunta ? ' q-inicio--pergunta' : ''}`}>
      <h1 className="q-inicio__titulo">
        <Rico texto={texto(tela.titulo, respostas)} />
      </h1>

      {tela.pergunta ? (
        <>
          <p className="q-inicio__sub">
            <Rico texto={texto(tela.sub, respostas)} />
          </p>
          <PerguntaDaCapa pergunta={tela.pergunta} respostas={respostas} responder={responder} />
        </>
      ) : (
        <>
          {tela.img && (
            <div className="q-inicio__foto">
              <Image src={tela.img} alt="" fill priority sizes="(max-width: 560px) 100vw, 520px" />
            </div>
          )}
          <p className="q-inicio__sub">
            <Rico texto={texto(tela.sub, respostas)} />
          </p>
          <button type="button" className="q-inicio__cta" onClick={avancar}>
            <span className="q-inicio__base" aria-hidden="true" />
            <span className="q-inicio__face">{tela.botao}</span>
          </button>
        </>
      )}

      {nota && <p className="q-inicio__nota">{nota}</p>}
      {credito && (
        <p className="q-inicio__credito">
          <Rico texto={credito} />
        </p>
      )}
    </section>
  );
}

function PerguntaDaCapa({
  pergunta,
  respostas,
  responder,
}: {
  pergunta: NonNullable<TelaInicioT['pergunta']>;
  respostas: PropsTela['respostas'];
  responder: PropsTela['responder'];
}) {
  const { atual, escolher } = useEscolhaUnica(pergunta.chave, respostas, responder);
  return (
    <>
      <p className="q-inicio__chamada">{pergunta.chamada}</p>
      <div className="q-cards q-inicio__cards">
        {pergunta.opcoes.map((o, i) => (
          <button
            key={o.v}
            type="button"
            className="q-card"
            aria-pressed={atual === o.v}
            onClick={() => escolher(o.v)}
          >
            <span className="q-card__foto">
              {o.img && (
                <Image src={o.img} alt="" width={420} height={449} priority={i < 2} sizes="(max-width: 560px) 45vw, 250px" />
              )}
              <span className="q-card__marca" aria-hidden="true" />
            </span>
            <span className="q-card__rotulo">{o.rotulo}</span>
          </button>
        ))}
      </div>
    </>
  );
}
