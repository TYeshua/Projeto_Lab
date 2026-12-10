// Fase 2B (H6): logo (redondo) e banner (4:1) do laboratório. Sem imagem, o logo mostra as
// iniciais e o banner vira uma faixa curta na cor de destaque da paleta: um bloco 4:1 inteiro
// em destaque passaria do teto de 10% da regra 60/30/10 (T-UI-12).
import { iniciais } from '../../../components/estilos';
import { useImagemDoLab, type IdentidadeDoLab } from './identidadeApi';

const TAMANHO = {
  mini: 'size-6 text-texto-meta',
  pequeno: 'size-10 text-texto-pequeno',
  grande: 'size-20 text-titulo-secao',
} as const;

export function LogoDoLab({
  lab,
  tamanho = 'pequeno',
  className = '',
}: {
  lab: Pick<IdentidadeDoLab, 'name' | 'logo_path'>;
  tamanho?: keyof typeof TAMANHO;
  className?: string;
}) {
  const imagem = useImagemDoLab(lab.logo_path);
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pilula bg-petroleo-tint font-semibold text-petroleo-link ${TAMANHO[tamanho]} ${className}`}
    >
      {iniciais(lab.name ?? '')}
      {imagem.data ? (
        <img
          src={imagem.data}
          alt=""
          decoding="async"
          className="absolute inset-0 size-full bg-gelo-superficie object-cover"
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      ) : null}
    </span>
  );
}

/** Banner 4:1 com o logo sobreposto no canto inferior esquerdo. */
export function BannerDoLab({ lab }: { lab: IdentidadeDoLab }) {
  const imagem = useImagemDoLab(lab.banner_path);
  return (
    <div className="relative mb-12" data-testid="banner-do-lab">
      <div
        className={`relative w-full overflow-hidden rounded-controle bg-pessego ${
          lab.banner_path ? 'aspect-[4/1]' : 'h-16'
        }`}
      >
        {imagem.data ? (
          <img
            src={imagem.data}
            alt={`Banner do ${lab.name}`}
            decoding="async"
            className="absolute inset-0 size-full object-cover"
            onError={(e) => (e.currentTarget.hidden = true)}
          />
        ) : null}
      </div>
      <span className="absolute -bottom-10 left-4 inline-flex sm:left-6">
        <LogoDoLab lab={lab} tamanho="grande" className="ring-4 ring-gelo" />
      </span>
    </div>
  );
}

/** Topo do relatório geral: logo pequeno e nome do laboratório. */
export function MarcaNoRelatorio({ lab }: { lab: IdentidadeDoLab }) {
  return (
    <p className="mb-4 flex items-center gap-3 text-texto-pequeno font-medium text-tinta">
      <LogoDoLab lab={lab} tamanho="pequeno" />
      {lab.name}
    </p>
  );
}
