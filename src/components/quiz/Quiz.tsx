'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ROTEIRO_2027, telasQuiz2027 } from '@/content/quiz-2027';
import type { Respostas, Tela } from './tipos';
import { progressoPersuasivo } from './calculos';
import { useQuiz } from './motor';
import { TELAS } from './telas';
import { enviarEventoQuiz, jornadaDeTeste } from '@/lib/quiz-evento';

/**
 * Casca do quiz: voltar redondo + barra de progresso em cápsula (como o
 * onboarding do app Flameer) e a tela da vez. Quem desenha cada
 * tipo de tela está em `telas/` (registro em `telas/index.tsx`).
 */
export function Quiz({ oferta }: { oferta: ReactNode }) {
  // Quiz novo (dez/2026): um roteiro só, sem o teste A/B da capa. O roteiro
  // anterior, com as duas capas, continua em `content/quiz.ts` (o painel lê).
  return <QuizDoRoteiro telas={telasQuiz2027} roteiro={ROTEIRO_2027} oferta={oferta} />;
}

function QuizDoRoteiro({ roteiro, telas, oferta }: { roteiro: string; telas: Tela[]; oferta: ReactNode }) {
  const q = useQuiz(telas);

  // Funil: uma tela vista = um evento anônimo, com o tempo gasto na anterior.
  const ultima = useRef<{ i: number; t: number } | null>(null);
  // `?teste=1` só existe na chegada: marca a sessão antes de qualquer evento.
  useEffect(() => {
    jornadaDeTeste();
  }, []);
  useEffect(() => {
    if (!q.pronto) return;
    const agora = Date.now();
    const ant = ultima.current;
    if (ant && ant.i === q.i) return;
    const t = telas[q.i];
    // Tela sem pergunta leva a posição no nome (`info-12`): sem isso as várias
    // telas `info` viravam uma só no funil. Os vídeos têm id próprio.
    const id =
      'chave' in t && t.chave ? String(t.chave) : t.k === 'video' ? t.id : t.k === 'info' ? `info-${q.i}` : t.k;
    enviarEventoQuiz({
      evento: ant && q.i < ant.i ? 'voltar' : 'view',
      indice: q.i,
      tela: id,
      indiceAnterior: ant?.i,
      msAnterior: ant ? agora - ant.t : undefined,
      origem: `${window.location.hostname.startsWith('quiz.') ? 'quiz-subdominio' : 'www'}|roteiro-${roteiro}`,
    });
    ultima.current = { i: q.i, t: agora };
  }, [q.i, q.pronto, telas, roteiro]);

  // Tela nova começa do topo (no celular a anterior pode ter rolado) e o foco
  // vai para o título dela: o botão tocado some, e o leitor de tela se perdia.
  useEffect(() => {
    window.scrollTo(0, 0);
    const titulo = document.querySelector<HTMLElement>('.quiz__tela h1, .quiz__tela h2');
    if (titulo && q.i > 0) {
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
    }
  }, [q.i]);

  // Para que lado a tela nova entra: da direita ao avançar, da esquerda ao
  // voltar (como o onboarding do app). Guardado no render, sem efeito extra.
  const [anterior, setAnterior] = useState(q.i);
  const [voltando, setVoltando] = useState(false);
  if (q.i !== anterior) {
    setAnterior(q.i);
    setVoltando(q.i < anterior);
  }

  if (!q.pronto) return <main className="quiz" aria-busy="true" />;
  const Componente = TELAS[q.tela.k];
  const semBarra =
    ['diagnostico', 'projecao', 'plano', 'desconto', 'oferta', 'caso'].includes(q.tela.k) ||
    // As VSLs rodam sem o topo (voltar, barra e logo): o vídeo é o foco da tela.
    q.tela.k === 'video' ||
    // A capa tem o próprio topo (logo e prova social), sem barra.
    q.tela.k === 'inicio';
  return (
    <main className={`quiz quiz--${q.tela.k}${semBarra && q.tela.k !== 'inicio' ? '' : ' quiz--pergunta'}`}>
      {!semBarra && (
        <header className="quiz__topo">
          <div className="quiz__topo-dentro">
            {q.i > 0 ? (
              <button type="button" className="quiz__voltar" onClick={q.voltar} aria-label="Voltar">
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
                  <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor" />
                </svg>
              </button>
            ) : (
              <span className="quiz__voltar" aria-hidden="true" />
            )}
            <BarraDeProgresso telas={telas} respostas={q.respostas} i={q.i} />
            <span className="quiz__logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/flameer-logo.webp" alt="Flameer" width={22} height={24} />
            </span>
          </div>
        </header>
      )}
      <div className={`quiz__tela${voltando ? ' quiz__tela--volta' : ''}`} key={q.i}>
        <Componente
          tela={q.tela}
          respostas={q.respostas}
          responder={q.responder}
          avancar={q.avancar}
          irPara={q.irPara}
          recomecar={q.recomecar}
          oferta={oferta}
        />
      </div>
    </main>
  );
}

/** As 3 etapas da barra (como o quiz da Trilha.IA), pelos blocos do roteiro. */
const ETAPAS = ['Perfil', 'Diagnóstico', 'Plano'] as const;
function etapaDa(t: Tela): number {
  return t.bloco <= 1 ? 0 : t.bloco <= 4 ? 1 : 2;
}

/**
 * Barra de progresso no jeito do Duolingo, separada nas 3 etapas: cada trilho
 * é grosso, com o brilho em cima; o da etapa atual enche com uma mola e dá um
 * lampejo a cada avanço. Cada etapa tem a sua cor (Perfil laranja, Diagnóstico
 * azul, Plano verde: pedido de 08/12/2026). Dentro da etapa, o avanço segue
 * a curva persuasiva (começa rápido e desacelera). Conta só as telas visíveis.
 */
function BarraDeProgresso({ telas, respostas, i }: { telas: Tela[]; respostas: Respostas; i: number }) {
  const visiveis = telas.map((t, idx) => ({ t, idx })).filter(({ t }) => !t.quando || t.quando(respostas));
  const atual = etapaDa(telas[i]);
  const daEtapa = visiveis.filter(({ t }) => etapaDa(t) === atual);
  const pos = Math.max(0, daEtapa.findIndex(({ idx }) => idx === i));
  const dentro = progressoPersuasivo(daEtapa.length > 0 ? (pos + 1) / daEtapa.length : 0);
  const total = (atual + dentro) / ETAPAS.length;
  const pct = Math.round(total * 100);
  return (
    <div
      className="quiz__etapas"
      role="progressbar"
      aria-label="Progresso do quiz"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${ETAPAS[atual]}: ${Math.round(dentro * 100)}%`}
    >
      {ETAPAS.map((nome, e) => {
        const cheio = e < atual ? 100 : e > atual ? 0 : Math.max(10, dentro * 100);
        return (
          <div
            key={nome}
            className={`quiz__etapa quiz__etapa--cor${e}${e === atual ? ' quiz__etapa--atual' : ''}${e < atual ? ' quiz__etapa--feita' : ''}`}
          >
            <div className="quiz__barra">
              {cheio > 0 && (
                <span style={{ width: `${cheio}%` }}>
                  {/* A chave refaz o lampejo a cada avanço. */}
                  {e === atual && <i className="quiz__barra-lampejo" aria-hidden="true" key={pct} />}
                </span>
              )}
            </div>
            <span className="quiz__etapa-nome">{nome}</span>
          </div>
        );
      })}
    </div>
  );
}
