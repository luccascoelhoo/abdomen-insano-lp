'use client';

import Image from 'next/image';
import { Rico } from '@/components/v2/Rico';
import { texto } from '../motor';
import type { PropsTela, TelaInicio as TelaInicioT } from '../tipos';

/**
 * Capa do quiz: a promessa, a foto e UM botão (as perguntas começam na tela
 * seguinte). Referência de estrutura: a capa de uma tela só do quiz do Time
 * Híbrido (título, foto, linha de apoio, botão grande, crédito do responsável).
 */
export function TelaInicio({ tela, respostas, avancar }: PropsTela<TelaInicioT>) {
  const nota = texto(tela.nota, respostas);
  const credito = texto(tela.credito, respostas);
  return (
    <section className="q-inicio">
      <h1 className="q-inicio__titulo">
        <Rico texto={texto(tela.titulo, respostas)} />
      </h1>

      <div className="q-inicio__foto">
        <Image src={tela.img} alt="" fill priority sizes="(max-width: 560px) 100vw, 520px" />
      </div>

      <p className="q-inicio__sub">
        <Rico texto={texto(tela.sub, respostas)} />
      </p>

      <button type="button" className="q-inicio__cta" onClick={avancar}>
        <span className="q-inicio__base" aria-hidden="true" />
        <span className="q-inicio__face">{tela.botao}</span>
      </button>

      {nota && <p className="q-inicio__nota">{nota}</p>}
      {credito && (
        <p className="q-inicio__credito">
          <Rico texto={credito} />
        </p>
      )}
    </section>
  );
}
