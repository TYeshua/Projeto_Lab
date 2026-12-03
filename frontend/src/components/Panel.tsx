import type { ElementType, ReactNode } from 'react';

/**
 * Painel com fronteira real (formulário do relatório, métrica, decisão de revisão):
 * borda `linha`, raio 10 px, sem sombra. `tom="vez"` é o fundo pêssego claro do que é
 * "sua vez"; `superficie` é o fundo elevado de áreas de interação.
 */
export function Panel({
  children,
  as: Tag = 'section',
  tom = 'neutro',
  className = '',
  ...rest
}: {
  children: ReactNode;
  as?: ElementType;
  tom?: 'neutro' | 'superficie' | 'vez' | 'ajuste';
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}) {
  const fundo = {
    neutro: 'border-linha',
    superficie: 'border-linha bg-gelo-superficie',
    vez: 'border-transparent bg-pessego-tint',
    ajuste: 'border-ajuste-texto/40 bg-ajuste-tint',
  }[tom];
  return (
    <Tag className={`rounded-painel border p-4 sm:p-5 ${fundo} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/** @deprecated "Card" da Fase 1C; use Panel ou Section. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <Panel tom="superficie" className={className}>
      {children}
    </Panel>
  );
}
