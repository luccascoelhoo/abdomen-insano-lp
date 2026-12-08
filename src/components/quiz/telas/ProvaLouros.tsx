/**
 * Prova social da capa, entre dois ramos de louro dourados (molde do quiz da
 * Trilha.IA): o número grande, a frase e as estrelas. Só número nosso e real
 * (+5.500 alunos, o mesmo da página de vendas). Sem nota numérica: não temos
 * uma média de avaliação publicada para mostrar.
 */
export function ProvaLouros() {
  return (
    <div className="q-louros">
      <Ramo />
      <div className="q-louros__centro">
        <p className="q-louros__numero">+5.500</p>
        <p className="q-louros__texto">alunos já entraram no desafio</p>
        <p className="q-louros__estrelas" aria-hidden="true">
          {'★★★★★'}
        </p>
      </div>
      <Ramo espelhado />
    </div>
  );
}

/** Ramo de louro: folhas em arco, do pé (embaixo) até a ponta (em cima). */
function Ramo({ espelhado = false }: { espelhado?: boolean }) {
  return (
    <svg
      className="q-louros__ramo"
      viewBox="0 0 60 110"
      aria-hidden="true"
      style={espelhado ? { transform: 'scaleX(-1)' } : undefined}
    >
      <defs>
        <linearGradient id="q-ouro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7d774" />
          <stop offset="0.5" stopColor="#d9a23a" />
          <stop offset="1" stopColor="#b8801f" />
        </linearGradient>
      </defs>
      <path d="M44 104 C 12 86, 6 52, 22 14" stroke="url(#q-ouro)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const t = i / 6;
        // Pontos ao longo da mesma curva do talo (Bézier cúbica).
        const u = 1 - t;
        const x = u ** 3 * 44 + 3 * u * u * t * 12 + 3 * u * t * t * 6 + t ** 3 * 22;
        const y = u ** 3 * 104 + 3 * u * u * t * 86 + 3 * u * t * t * 52 + t ** 3 * 14;
        const escala = 1 - t * 0.3;
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${escala.toFixed(2)})`}>
            <ellipse cx="-9" cy="-3" rx="10" ry="4.6" transform="rotate(-35)" fill="url(#q-ouro)" />
            <ellipse cx="9" cy="-3" rx="10" ry="4.6" transform="rotate(-145) scale(1 -1)" fill="url(#q-ouro)" />
          </g>
        );
      })}
      <ellipse cx="22" cy="9" rx="4.6" ry="9" fill="url(#q-ouro)" />
    </svg>
  );
}
