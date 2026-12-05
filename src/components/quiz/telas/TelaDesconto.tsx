'use client';

import { useEffect, useState } from 'react';
import { usePrecoCentavos } from '@/components/ui/Precos';
import { ID_FRONT } from '@/lib/produtos';
import { cupomDaPessoa, descontoPercentual } from '@/lib/desconto';
import { primeiroNome } from '../motor';
import type { PropsTela } from '../tipos';

/**
 * Tela 'desconto' (05/12/2026): um cartão que vira com UM toque e mostra o
 * percentual e o cupom. Sem preço aqui: o valor só aparece na oferta, para a
 * pessoa não fazer a conta do à vista antes de ver o parcelamento. O percentual
 * sai dos dois preços que a página de vendas já mostra (riscado × à vista).
 */
export function TelaDesconto({ respostas: r, avancar }: PropsTela) {
  const avista = usePrecoCentavos(ID_FRONT);
  const alvo = avista ? descontoPercentual(avista) : 0;
  const cupom = cupomDaPessoa(primeiroNome(r), alvo);
  const [virado, setVirado] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="v2 qr qr--uma-tela">
      <section className="v2-sec v2-sec--claro qr-sec">
        <div className="qr-col qr-desconto">
          <h1 className="v2-h2 qr-titulo">{virado ? 'Desconto liberado!' : 'Você ganhou um desconto'}</h1>
          <p className="qr-desconto__sub">
            {virado ? 'Aplicado automaticamente na sua oferta' : 'Toque no cartão para descobrir'}
          </p>

          <button
            type="button"
            className={`qr-vira${virado ? ' is-virado' : ''}`}
            onClick={() => setVirado(true)}
            aria-label={virado ? `${alvo}% de desconto, cupom ${cupom}` : 'Virar o cartão e ver o desconto'}
            aria-live="polite"
          >
            <span className="qr-vira__miolo">
              <span className="qr-vira__frente" aria-hidden={virado}>
                <span className="qr-vira__presente" aria-hidden="true">🎁</span>
                <span className="qr-vira__toque">Toque para revelar</span>
              </span>
              <span className="qr-vira__verso qr-desconto__cartao" aria-hidden={!virado}>
                <span className="qr-desconto__numero">
                  {alvo}
                  <span>%</span>
                </span>
                <span className="qr-desconto__de">de desconto</span>
                <span className="qr-desconto__produto">no Desafio Abdômen Insano de 42 dias</span>
                <span className="qr-desconto__cupom">
                  <span>Código promocional</span>
                  <b>{cupom}</b>
                </span>
              </span>
            </span>
          </button>

          <p className="qr-desconto__nota">
            {virado ? 'O código já está aplicado: você não precisa digitar nada.' : ' '}
          </p>
        </div>
      </section>
      <div className="qr-fixo">
        <button type="button" className="qr-botao" onClick={virado ? avancar : () => setVirado(true)}>
          {virado ? 'Ver minha oferta' : 'Revelar meu desconto'}
        </button>
      </div>
    </div>
  );
}
