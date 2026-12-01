import type { NextConfig } from "next";

// quiz.abdomeninsano.com.br é o mesmo projeto: a raiz do subdomínio abre o quiz.
// Só a raiz é reescrita; /quiz/email, /api e os arquivos estáticos seguem pelo caminho normal,
// e a query (UTM, fbclid) passa adiante sem mudança.
const HOST_DO_QUIZ = "quiz.abdomeninsano.com.br";

// O painel da equipe (/quiz/painel) mora no próprio subdomínio, longe do site de vendas e do quiz
// que o público vê. Segue o mesmo projeto: nada de segundo deploy.
//  - painel.…/ redireciona para /quiz/painel (e não reescreve): o cookie da sessão vale só para
//    esse caminho, e uma raiz reescrita não o enviaria, mostrando o login a quem já entrou;
//  - nos endereços públicos, /quiz/painel/* redireciona para cá (os favoritos antigos seguem valendo).
// Previews da Vercel e localhost não entram na lista: o painel continua abrindo neles para testar.
const HOST_DO_PAINEL = "painel.abdomeninsano.com.br";
const HOSTS_PUBLICOS = ["www.abdomeninsano.com.br", "abdomeninsano.com.br", HOST_DO_QUIZ];

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: HOST_DO_QUIZ }],
          destination: "/quiz",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: HOST_DO_PAINEL }],
        destination: "/quiz/painel",
        permanent: false,
      },
      ...HOSTS_PUBLICOS.map((host) => ({
        source: "/quiz/painel/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `https://${HOST_DO_PAINEL}/quiz/painel/:path*`,
        permanent: false,
      })),
    ];
  },
  // O subdomínio do quiz e o do painel não entram no Google: a página de vendas (www) é a que
  // ranqueia, e o mesmo site respondendo em outros endereços viraria conteúdo duplicado.
  async headers() {
    return [HOST_DO_QUIZ, HOST_DO_PAINEL].map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
};

export default nextConfig;
