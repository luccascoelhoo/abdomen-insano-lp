/**
 * Teste A/B do começo do quiz (05/12/2026): metade vê a capa que já pergunta
 * ("novo"), metade vê a capa antiga com o botão "Iniciar o desafio" ("antigo").
 * O fim do quiz é o mesmo nas duas.
 *
 * A variante é sorteada uma vez por navegador e fica guardada, para a pessoa
 * que volta ver sempre a mesma. `?inicio=novo` ou `?inicio=antigo` na URL força
 * uma delas (útil para conferir as duas). Vai nos eventos do funil (no campo
 * `origem`, como `quiz-subdominio|inicio-antigo`) e no lead (`extras.inicio`).
 */
export type VarianteInicio = 'novo' | 'antigo';

const CHAVE = 'ai_quiz_inicio';
const VALIDAS: readonly VarianteInicio[] = ['novo', 'antigo'];
const valida = (v: unknown): v is VarianteInicio => VALIDAS.includes(v as VarianteInicio);

/** Lê (ou sorteia e guarda) a variante. Só no navegador. */
export function varianteDoInicio(): VarianteInicio {
  try {
    const pedida = new URLSearchParams(window.location.search).get('inicio');
    if (valida(pedida)) {
      localStorage.setItem(CHAVE, pedida);
      return pedida;
    }
    const salva = localStorage.getItem(CHAVE);
    if (valida(salva)) return salva;
    const sorteada: VarianteInicio = Math.random() < 0.5 ? 'novo' : 'antigo';
    localStorage.setItem(CHAVE, sorteada);
    return sorteada;
  } catch {
    // Sem localStorage (modo privado antigo): fica na versão nova.
    return 'novo';
  }
}

/** A variante já guardada, sem sortear (para quem só precisa ler). */
export function varianteSalva(): VarianteInicio | undefined {
  try {
    const salva = localStorage.getItem(CHAVE);
    return valida(salva) ? salva : undefined;
  } catch {
    return undefined;
  }
}
