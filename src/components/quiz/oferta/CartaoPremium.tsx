'use client';

import { textosCapa } from '@/content/quiz';
import { cupomDaPessoa, descontoPercentual } from '@/lib/desconto';
import type { Parcelamento } from '@/lib/parcelamento';
import { nivelDaCapa, primeiroNome } from '../calculos';
import { BlocoPreco } from './BlocoPreco';
import { useDadosOferta } from './contexto';
import { IconeCheckRedondo, IconeEnvelope } from './icones';
import { bonusDoPlano, itensDoPlano, type ItemPlano } from './itens';

function Linha({ item, bonus = false }: { item: ItemPlano; bonus?: boolean }) {
  return (
    <li className={`qo-item${bonus ? ' qo-item--bonus' : ''}`}>
      <span className="qo-item__check" aria-hidden="true">
        <IconeCheckRedondo />
      </span>
      <span className="qo-item__texto">
        <span className="qo-item__titulo">{item.titulo}</span>
        {item.detalhe && <span className="qo-item__detalhe">{item.detalhe}</span>}
      </span>
      {bonus && <span className="qo-item__tag">Grátis</span>}
    </li>
  );
}

/**
 * A oferta do quiz: o desconto em destaque, título com o nome, "O que você
 * recebe" (ajustado às respostas), o preço com o único botão e, embaixo dele,
 * uma linha lembrando o e-mail da compra.
 * Cliente porque lê as respostas pelo contexto aberto em `TelaOferta`; o
 * parcelamento vivo da Cakto chega por props do servidor.
 */
export function CartaoPremium({ parcelamento }: { parcelamento: Parcelamento }) {
  const { respostas: r, irPara } = useDadosOferta();
  const pct = descontoPercentual(parcelamento.avistaCentavos);
  const nome = primeiroNome(r);
  const capa = textosCapa.niveis[nivelDaCapa(r)].rotulo.toLowerCase();
  const email = typeof r.email === 'string' ? r.email.trim() : '';

  return (
    <section className="qo" aria-labelledby="qo-titulo">
      <div className="qo-col">
        {/* O desconto em destaque grande (05/12/2026): antes era uma pílula pequena. */}
        {pct > 0 && (
          <div className="qo-selo" role="note">
            <IconeCheckRedondo className="qo-selo__icone" />
            <p className="qo-selo__pct">{pct}% OFF</p>
            <p className="qo-selo__linha">
              Desconto aplicado · cupom <b>{cupomDaPessoa(nome, pct)}</b>
            </p>
          </div>
        )}

        <h1 id="qo-titulo" className="v2-h2 qo-titulo">
          {nome ? `${nome}, o seu ` : 'O seu '}
          <span className="v2-acento">Plano Capa Zero</span> de 42 dias está pronto
        </h1>
        <p className="qo-sub">Calibrado para a sua capa {capa} e a sua rotina</p>

        <div className="qo-stack">
          <h2 className="qo-stack__titulo">O que você recebe</h2>
          <ul className="qo-lista">
            {itensDoPlano(r).map((i) => (
              <Linha key={i.titulo} item={i} />
            ))}
          </ul>
          <p className="qo-stack__sub">Bônus incluídos</p>
          <ul className="qo-lista qo-lista--bonus">
            {bonusDoPlano(r).map((i) => (
              <Linha key={i.titulo} item={i} bonus />
            ))}
          </ul>
        </div>

        {/* UM botão de compra, no fim (05/12/2026): com dois, a página repetia o
            preço. Quem clica precisa ter lido o que recebe e o desconto. */}
        <BlocoPreco parcelamento={parcelamento} origem="quiz-oferta" />

        {/* Lembrete do e-mail: só uma linha em amarelo embaixo do botão. */}
        {email && (
          <p className="qo-aviso-email" role="note">
            <IconeEnvelope className="qo-aviso-email__icone" />
            <span>
              Use o mesmo e-mail na compra: <b>{email}</b>.{' '}
              {irPara && (
                <button type="button" className="qo-aviso-email__corrigir" onClick={() => irPara('email')}>
                  Corrigir
                </button>
              )}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
