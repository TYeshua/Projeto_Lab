import type { ComponentProps, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { classesDeBotao, type BotaoProps } from './estilos';

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-4 animate-spin rounded-pilula border-2 border-current border-r-transparent"
    />
  );
}

function Conteudo({
  icone,
  carregando,
  children,
}: {
  icone?: ReactNode;
  carregando?: boolean;
  children: ReactNode;
}) {
  // O texto fica no lugar (invisível) durante o carregamento: o botão não muda de largura.
  return (
    <>
      <span className={`inline-flex items-center gap-2 ${carregando ? 'invisible' : ''}`}>
        {icone ? (
          <span aria-hidden="true" className="inline-flex shrink-0">
            {icone}
          </span>
        ) : null}
        {children}
      </span>
      {carregando ? (
        <span className="absolute inset-0 inline-flex items-center justify-center">
          <Spinner />
        </span>
      ) : null}
    </>
  );
}

export function Button({
  variante,
  icone,
  carregando = false,
  sobreFaixa,
  largo,
  className = '',
  type = 'button',
  disabled,
  children,
  ...props
}: ComponentProps<'button'> & BotaoProps) {
  return (
    <button
      type={type}
      className={classesDeBotao({ variante, sobreFaixa, largo, className })}
      disabled={disabled}
      aria-busy={carregando || undefined}
      {...props}
      onClick={(e) => {
        // Enquanto carrega, um segundo clique (ou envio do formulário) não repete a ação.
        if (carregando) {
          e.preventDefault();
          return;
        }
        props.onClick?.(e);
      }}
    >
      <Conteudo icone={icone} carregando={carregando}>
        {children}
      </Conteudo>
    </button>
  );
}

export function LinkButton({
  variante,
  icone,
  sobreFaixa,
  largo,
  className = '',
  children,
  ...props
}: LinkProps & BotaoProps) {
  return (
    <Link className={classesDeBotao({ variante, sobreFaixa, largo, className })} {...props}>
      <Conteudo icone={icone}>{children}</Conteudo>
    </Link>
  );
}

/** Botão só com ícone: 44 × 44 px e rótulo acessível obrigatório pelo tipo. */
export function IconButton({
  rotulo,
  icone,
  className = '',
  type = 'button',
  ...props
}: Omit<ComponentProps<'button'>, 'aria-label' | 'children'> & {
  rotulo: string;
  icone: ReactNode;
}) {
  return (
    <button
      type={type}
      aria-label={rotulo}
      title={rotulo}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-controle text-tinta-suave transition-[color,background-color,scale] duration-[var(--duracao-rapida)] ease-saida hover:bg-gelo-2 hover:text-tinta active:scale-90 disabled:cursor-not-allowed disabled:text-tinta-suave/60 disabled:active:scale-100 ${className}`}
      {...props}
    >
      <span aria-hidden="true" className="inline-flex">
        {icone}
      </span>
    </button>
  );
}
