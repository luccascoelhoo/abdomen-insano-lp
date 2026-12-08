'use client';

import { useId, useState } from 'react';
import { Rico } from '@/components/v2/Rico';
import { texto } from '../motor';
import type { PropsTela, TelaConfirmacao as TelaConfirmacaoT } from '../tipos';
import { BotaoContinuar, Cabecalho, IconeCheck, useEscolhaUnica } from './comum';

/** Cabe nos extras do lead (`MAX_EXTRAS_TEXTO` em `api/quiz/validar.ts`). */
const MAX_TEXTO = 200;

/**
 * "Pelo que entendi, hoje seus principais desafios são…": as respostas de
 * volta em tópicos. "Isso mesmo" avança na hora; "Falta alguma coisa" abre um
 * campo curto e opcional (quem escreve fica mais engajado) e avança no botão.
 */
export function TelaConfirmacao({ tela, respostas, responder }: PropsTela<TelaConfirmacaoT>) {
  const id = useId();
  const salvoTexto = typeof respostas[tela.chaveTexto] === 'string' ? String(respostas[tela.chaveTexto]) : '';
  const [abriu, setAbriu] = useState(respostas[tela.chave] === 'falta');
  const [escrito, setEscrito] = useState(salvoTexto);
  const { atual, escolher } = useEscolhaUnica(tela.chave, respostas, responder);
  const itens = tela.itens.map((t) => texto(t, respostas)).filter(Boolean);

  const continuarComTexto = () => {
    const t = escrito.trim().slice(0, MAX_TEXTO);
    responder({ [tela.chave]: 'falta', [tela.chaveTexto]: t || undefined });
  };

  return (
    <section className={`q-confirma${abriu ? ' q-confirma--aberta' : ''}`}>
      <Cabecalho titulo={tela.titulo} respostas={respostas} />
      <ul className="q-confirma__itens">
        {itens.map((t, i) => (
          <li key={i}>
            <Rico texto={t} />
          </li>
        ))}
      </ul>
      <p className="q-confirma__pergunta">{tela.pergunta}</p>
      <div className="q-lista">
        <button
          type="button"
          className="q-opcao"
          aria-pressed={!abriu && atual === 'sim'}
          onClick={() => {
            setAbriu(false);
            escolher('sim');
          }}
        >
          <span className="q-opcao__texto">{tela.sim}</span>
          <span className="q-opcao__radio" aria-hidden="true">
              <IconeCheck />
            </span>
        </button>
        <button type="button" className="q-opcao" aria-pressed={abriu} onClick={() => setAbriu(true)}>
          <span className="q-opcao__texto">{tela.falta}</span>
          <span className="q-opcao__radio" aria-hidden="true">
              <IconeCheck />
            </span>
        </button>
      </div>
      {abriu && (
        <>
          <div className="q-campo q-confirma__campo">
            <label htmlFor={`${id}-texto`}>{tela.campo}</label>
            <textarea
              id={`${id}-texto`}
              className="q-input q-confirma__texto"
              rows={3}
              maxLength={MAX_TEXTO}
              value={escrito}
              onChange={(e) => setEscrito(e.target.value)}
              placeholder="Opcional"
              // Abre já com o teclado e rola até o campo (o botão fixo cobriria).
              ref={(el) => {
                if (el && document.activeElement !== el) {
                  el.focus({ preventScroll: true });
                  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
              }}
            />
          </div>
          <BotaoContinuar onClick={continuarComTexto} />
        </>
      )}
    </section>
  );
}
