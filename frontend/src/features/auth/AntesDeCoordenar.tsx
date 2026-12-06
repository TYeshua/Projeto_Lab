import { useState, type ReactNode } from 'react';
import { CadastroDuasEtapas } from './CadastroDuasEtapas';
import { useSituacaoDuasEtapas } from './duasEtapasApi';

/**
 * Fase 2A (A4): criar laboratório dá o papel de coordenação, que só age com a verificação em
 * duas etapas. Ela vem antes do formulário, para que o laboratório e o primeiro projeto sejam
 * criados já com a sessão confirmada. Sem resposta do banco (demonstração), mostra o formulário.
 */
export function AntesDeCoordenar({ children }: { children: ReactNode }) {
  const situacao = useSituacaoDuasEtapas();
  const [emCadastro, setEmCadastro] = useState(false);
  if (!emCadastro && (!situacao.data || situacao.data.has_verified_factor)) {
    return <>{children}</>;
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="medida text-texto text-tinta">
        Antes, ative a verificação em duas etapas: a coordenação entra com a senha e um código do
        celular. Leva cerca de 2 minutos.
      </p>
      <CadastroDuasEtapas
        rotuloIniciar="Ativar a verificação para continuar"
        onIniciar={() => setEmCadastro(true)}
        onConcluir={() => {
          setEmCadastro(false);
          void situacao.refetch();
        }}
      />
    </div>
  );
}
