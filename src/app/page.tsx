import type { Metadata } from 'next';
import { LpV2 } from '@/components/v2/LpV2';
import { DadosEstruturados } from '@/components/seo/DadosEstruturados';

/** Só a página de vendas declara o canonical (e os dados estruturados). */
export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

/**
 * Home = LP V.2, a oficial desde 29/10/2026. A anterior está em `/antiga`
 * (`app/antiga/page.tsx`) e na etiqueta `lp-v1-antiga` do Git.
 */
export default function Home() {
  return (
    <>
      <LpV2 />
      <DadosEstruturados />
    </>
  );
}
