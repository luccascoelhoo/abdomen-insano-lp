'use client';

import Image from 'next/image';
import { Rico } from '@/components/v2/Rico';
import { NIVEIS_GORDURA, casoDoQuiz } from '@/content/quiz-2027';
import type { PropsTela, TelaCaso as TelaCasoT } from '../tipos';
import { BotaoContinuar } from './comum';

/**
 * Diagnóstico do quiz novo, visual (pedido de 08/12/2026: "não só texto", como
 * o do Cariani): o medidor da camada de gordura com o ponteiro, o corpo de hoje
 * e o objetivo lado a lado, as barras do que a pessoa respondeu e, embaixo, o
 * texto do PDF (reflexo, causa por tipo de corpo, objeções e a ponte).
 */
export function TelaCaso({ tela, respostas, avancar }: PropsTela<TelaCasoT>) {
  const caso = casoDoQuiz(respostas);
  return (
    <section className="q-caso">
      <p className="q-caso__selo">Diagnóstico concluído</p>
      <h1 className="q-titulo">
        <Rico texto={caso.titulo} />
      </h1>
      {caso.perfil && <p className="q-caso__perfil">{caso.perfil}</p>}

      <div className="q-caso__painel">
        <div className="q-caso__painel-topo">
          <p className="q-caso__rotulo">Camada de gordura na barriga</p>
          <span className={`q-caso__nivel q-caso__nivel--${caso.nivel}`}>{NIVEIS_GORDURA[caso.nivel]}</span>
        </div>
        <Medidor nivel={caso.nivel} />
        <p className="q-caso__estimativa">Estimativa pelas suas respostas e pelo seu IMC.</p>
      </div>

      {caso.fotoHoje && caso.fotoObjetivo && (
        <div className="q-caso__fotos">
          <figure>
            <Image src={caso.fotoHoje} alt="" width={420} height={449} sizes="40vw" />
            <figcaption>Hoje</figcaption>
          </figure>
          <span className="q-caso__seta" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          <figure className="q-caso__foto-meta">
            <Image src={caso.fotoObjetivo} alt="" width={420} height={449} sizes="40vw" />
            <figcaption>Seu objetivo</figcaption>
          </figure>
        </div>
      )}

      <ul className="q-caso__metricas">
        {caso.metricas.map((m) => (
          <li key={m.rotulo}>
            <span className="q-caso__metrica-nome">{m.rotulo}</span>
            <span className="q-caso__metrica-barra" aria-hidden="true">
              <span style={{ width: `${m.pct}%` }} />
            </span>
            <span className="q-caso__metrica-valor">{m.valor}</span>
          </li>
        ))}
      </ul>

      <div className="q-caso__bloco">
        <p className="q-caso__rotulo">O que você me contou</p>
        <p>
          <Rico texto={caso.reflexo} />
        </p>
      </div>

      <div className="q-caso__bloco q-caso__bloco--causa">
        <p className="q-caso__rotulo">O que está escondendo o seu abdômen</p>
        <ul className="q-caso__itens q-caso__itens--alerta">
          {caso.causa.map((t, i) => (
            <li key={i}>
              <Rico texto={t} />
            </li>
          ))}
        </ul>
      </div>

      {caso.objecoes.length > 0 && (
        <div className="q-caso__bloco">
          <p className="q-caso__rotulo">E sobre o que te preocupa</p>
          <ul className="q-caso__itens q-caso__itens--ok">
            {caso.objecoes.map((t, i) => (
              <li key={i}>
                <Rico texto={t} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="q-caso__ponte">
        <Rico texto={caso.ponte} />
      </p>
      <BotaoContinuar onClick={avancar}>{tela.botao}</BotaoContinuar>
    </section>
  );
}

/** Ângulo do ponteiro (graus a partir do vertical) no meio de cada faixa. */
const ANGULOS = [-67.5, -22.5, 22.5, 67.5];
const CORES = ['#22a35a', '#f2b705', '#ff7a00', '#e5341d'];
const ROTULOS_CURTOS = ['Baixa', 'Moderada', 'Alta', 'Muito alta'];

/** Medidor em semicírculo, 4 faixas, ponteiro que gira com repique até o nível. */
function Medidor({ nivel }: { nivel: number }) {
  const cx = 120;
  const cy = 120;
  const raio = 92;
  const ponto = (graus: number) => {
    const rad = ((graus - 90) * Math.PI) / 180;
    return [cx + raio * Math.cos(rad), cy + raio * Math.sin(rad)];
  };
  const arco = (de: number, ate: number) => {
    const [x1, y1] = ponto(de);
    const [x2, y2] = ponto(ate);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${raio} ${raio} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };
  return (
    <svg className="q-medidor2" viewBox="0 0 240 150" role="img" aria-label={`Camada de gordura: ${ROTULOS_CURTOS[nivel]}`}>
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={arco(-90 + i * 45 + 1.5, -90 + (i + 1) * 45 - 1.5)}
          stroke={CORES[i]}
          strokeWidth={i === nivel ? 22 : 16}
          fill="none"
          strokeLinecap="butt"
        />
      ))}
      <g className="q-medidor2__ponteiro" style={{ ['--q-angulo' as string]: `${ANGULOS[nivel]}deg` }}>
        <line x1={cx} y1={cy} x2={cx} y2={cy - 74} stroke="#141110" strokeWidth="6" strokeLinecap="round" />
      </g>
      <circle cx={cx} cy={cy} r="11" fill="#141110" />
      <circle cx={cx} cy={cy} r="4.5" fill="#fff" />
    </svg>
  );
}
