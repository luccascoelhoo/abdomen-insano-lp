'use client';

import Image from 'next/image';
import { AntesDepois } from '@/components/ui/AntesDepois';
import { Rico } from '@/components/v2/Rico';
import { texto } from '../motor';
import type { PropsTela, TelaInfo as TelaInfoT } from '../tipos';
import { BotaoContinuar } from './comum';

/** Tela de conteúdo entre as perguntas: destaque opcional, texto e botão. */
export function TelaInfo({ tela, respostas, avancar }: PropsTela<TelaInfoT>) {
  const destaque = texto(tela.destaque, respostas);
  const img = texto(tela.img, respostas);
  // Com as colunas (tela de autoridade), a prova vem antes do texto, como no roteiro.
  const prova = (
    <>
      {/* Antes e depois embaixo do texto (referência: tela de autoridade do Cariani). */}
      {tela.comparador && (
        <div className="q-info__comparador">
          <AntesDepois {...tela.comparador} />
        </div>
      )}
      {tela.colunas && (
        <div className="q-info__colunas">
          {[tela.colunas.antes, tela.colunas.depois].map((c, i) => (
            <div key={i} className={`q-info__coluna${i ? ' q-info__coluna--depois' : ''}`}>
              <p className="q-info__coluna-titulo">{c.titulo}</p>
              <ul>
                {c.itens.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  );
  return (
    <section className="q-info">
      {destaque && <p className="q-info__destaque">{destaque}</p>}
      <h1 className={`q-titulo${destaque ? ' q-titulo--apoio' : ''}`}>
        <Rico texto={texto(tela.titulo, respostas)} />
      </h1>
      {img && !tela.comparador && (
        <div className="q-info__img">
          <Image
            src={img}
            alt=""
            fill
            sizes="(max-width: 560px) 100vw, 520px"
            style={tela.imgPosicao ? { objectPosition: tela.imgPosicao } : undefined}
          />
        </div>
      )}
      {tela.colunas && prova}
      <div className="q-info__texto">
        {tela.linhas
          .map((l) => texto(l, respostas))
          .filter(Boolean)
          .map((l, i) => (
            <p key={i}>
              <Rico texto={l} />
            </p>
          ))}
      </div>
      {!tela.colunas && prova}
      <BotaoContinuar onClick={avancar}>{tela.botao ?? 'Continuar'}</BotaoContinuar>
    </section>
  );
}
