'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { reais } from '@/lib/parcelamento';

/** De onde a contagem parte, em centavos (R$ 200). */
const PARTIDA = 20000;
const DURACAO_MS = 1000;

/**
 * O preço à vista em destaque, com ancoragem: quando o card aparece na tela,
 * o número desce de R$ 200 até o preço real.
 *
 * O servidor já entrega o preço certo — sem JavaScript, ou com "reduzir
 * movimento" ligado, ele fica parado no valor final.
 */
export function PrecoAncora({ centavos }: { centavos: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [valor, setValor] = useState(centavos);
  const [chegou, setChegou] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let quadro = 0;
    let contando = false;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (contando) return;
        if (entrada.intersectionRatio < 0.9) {
          // Ainda fora da tela (ou entrando): já deixa o número no ponto de partida.
          setValor(PARTIDA);
          return;
        }
        contando = true;
        observador.disconnect();
        const inicio = performance.now();
        const passo = (agora: number) => {
          const t = Math.min(1, (agora - inicio) / DURACAO_MS);
          const freio = 1 - (1 - t) ** 2;
          // Reais inteiros no caminho; no fim, o valor exato (com centavos, se houver).
          setValor(t < 1 ? Math.round((PARTIDA + (centavos - PARTIDA) * freio) / 100) * 100 : centavos);
          if (t < 1) quadro = requestAnimationFrame(passo);
          else setChegou(true);
        };
        quadro = requestAnimationFrame(passo);
      },
      { threshold: [0, 0.9] },
    );
    observador.observe(el);

    return () => {
      observador.disconnect();
      cancelAnimationFrame(quadro);
    };
  }, [centavos]);

  // 0 em R$ 200, 1 no preço real: é o que leva a cor do vermelho ao verde.
  const andamento = Math.min(1, Math.max(0, (PARTIDA - valor) / (PARTIDA - centavos)));
  const classe = ['v2-preco__valor', valor !== centavos && 'is-descendo', chegou && 'is-chegou']
    .filter(Boolean)
    .join(' ');

  return (
    <span ref={ref} className={classe} style={{ '--matiz': Math.round(142 * andamento) } as CSSProperties}>
      <span className="v2-preco__numero" aria-hidden="true">
        R$ {reais(valor)}
      </span>
      <span className="sr-only">R$ {reais(centavos)}</span>
    </span>
  );
}
