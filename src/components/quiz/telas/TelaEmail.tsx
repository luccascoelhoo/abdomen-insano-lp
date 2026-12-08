'use client';

import { useId, useState } from 'react';
import type { FormEvent } from 'react';
// Mesma regra da API (`validar.ts` não tem imports, roda no navegador):
// o que passa aqui não pode ser recusado lá, senão o contato some calado.
import { emailValido } from '@/app/api/quiz/validar';
import { Rico } from '@/components/v2/Rico';
import { rodape } from '@/content/desafio';
import { rastrear } from '@/lib/pixel';
import { lerUtm } from '@/lib/utm';
import { jornadaDeTeste, sessaoDoQuiz } from '@/lib/quiz-evento';
import { enviarQuiz } from '../envio';
import { montarPayload, texto } from '../motor';
import type { PropsTela, TelaEmail as TelaEmailT } from '../tipos';
import { BotaoContinuar } from './comum';
import { varianteSalva } from '@/lib/quiz-variante';

const PRIVACIDADE = rodape.navegacao.find((l) => /privacidade/i.test(l.rotulo))?.href;
const TERMOS = rodape.navegacao.find((l) => /termos/i.test(l.rotulo))?.href;

/**
 * Versão do texto de aceite dos termos mostrado abaixo do botão. Vai nas
 * respostas (`extras.termos`) para o servidor gravar o aceite quando criar a
 * conta do comprador: esse caminho pula o fim do onboarding do app, que é onde
 * o aceite é gravado hoje. Mudou o texto, sobe a versão.
 */
const TERMOS_VERSAO = 'quiz-termos-v1';

/** UTMs guardadas, só as que têm valor (o payload pede Record<string, string>). */
function utmDoNavegador(): Record<string, string> {
  const utm: Record<string, string> = {};
  for (const [k, v] of Object.entries(lerUtm())) if (typeof v === 'string' && v) utm[k] = v;
  return utm;
}

/** E-mail + aceite. Dispara o Lead, manda o cadastro e segue sem esperar a rede. */
export function TelaEmail({ tela, respostas, responder }: PropsTela<TelaEmailT>) {
  const [email, setEmail] = useState(typeof respostas.email === 'string' ? respostas.email : '');
  const [erros, setErros] = useState<{ email?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const id = useId();
  const sub = texto(tela.sub, respostas);

  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    const m = email.trim();
    const novos: typeof erros = {};
    if (!emailValido(m.toLowerCase())) novos.email = 'Digite um e-mail válido.';
    setErros(novos);
    if (novos.email) {
      document.getElementById(`${id}-email`)?.focus();
      return;
    }

    setEnviando(true);
    const site = String(new FormData(e.currentTarget).get('site') ?? '');
    // O nome já veio da tela anterior (respostas.nome).
    // Sem caixa de marcar: o aviso abaixo do botão é o aceite, e todo e-mail leva o link para sair.
    const valores = { email: m, aceiteEmail: true, termos: TERMOS_VERSAO };
    rastrear('Lead');
    // Sem `await`: a pessoa segue para o diagnóstico enquanto o cadastro viaja.
    const payload = montarPayload({ ...respostas, ...valores }, utmDoNavegador(), site);
    // Qual roteiro gerou o lead; no quiz antigo, qual começo do teste A/B a pessoa viu.
    const inicio = tela.roteiro ? undefined : varianteSalva();
    const marca: Record<string, string> = tela.roteiro ? { roteiro: tela.roteiro } : inicio ? { inicio } : {};
    enviarQuiz({
      ...payload,
      extras: { ...payload.extras, ...marca },
      sessao: sessaoDoQuiz(),
      teste: jornadaDeTeste(),
    }).catch(() => {});
    responder(valores);
  };

  return (
    <form className="q-email" onSubmit={enviar} noValidate>
      <header className="q-cab">
        <h1 className="q-titulo">
          <Rico texto={texto(tela.titulo, respostas)} />
        </h1>
        {sub && (
          <p className="q-sub">
            <Rico texto={sub} />
          </p>
        )}
      </header>

      <div className="q-campo">
        <label htmlFor={`${id}-email`}>Seu melhor e-mail</label>
        <input
          id={`${id}-email`}
          className="q-input"
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!erros.email}
          aria-describedby={erros.email ? `${id}-email-erro` : `${id}-avisos`}
        />
        {erros.email && (
          <p className="q-erro" id={`${id}-email-erro`}>
            {erros.email}
          </p>
        )}
      </div>

      {/* Isca anti-robô: gente não vê nem alcança; robô preenche. */}
      <div className="q-isca" aria-hidden="true">
        <label htmlFor={`${id}-site`}>Site</label>
        <input id={`${id}-site`} type="text" name="site" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {/* Só acende com um e-mail válido digitado (antes ficava laranja com o campo vazio). */}
      <BotaoContinuar type="submit" disabled={enviando || !emailValido(email.trim().toLowerCase())}>
        {tela.botao ?? 'Ver o meu plano'}
      </BotaoContinuar>

      {/* UM aviso só, em cinza, embaixo do botão: o que fazer com o e-mail, o aceite dos
          termos e o consentimento para os lembretes (não há caixa de marcar). */}
      <p className="q-privacidade" id={`${id}-avisos`}>
        {tela.aviso}{' '}
        {TERMOS && PRIVACIDADE && (
          <>
            Ao continuar, você aceita os{' '}
            <a href={TERMOS} target="_blank" rel="noopener noreferrer">
              Termos de Uso
            </a>{' '}
            e a{' '}
            <a href={PRIVACIDADE} target="_blank" rel="noopener noreferrer">
              Política de Privacidade
            </a>{' '}
            e concorda em receber lembretes do desafio por e-mail, podendo sair quando quiser.
          </>
        )}
      </p>
    </form>
  );
}
