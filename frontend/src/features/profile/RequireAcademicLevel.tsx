import { useState, type ReactNode } from 'react';
import { Button, Carregando, ErrorState, Pagina, SelectField } from '../../components';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import type { AcademicLevel } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { useMyProfile, useUpdateMyProfile } from './profileApi';

/**
 * A1: quem já tem conta sem academic_level vê um passo único obrigatório antes de seguir.
 * Não pode pular; o botão "Sair" no cabeçalho continua acessível.
 */
export function RequireAcademicLevel({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const perfil = useMyProfile();
  const atualizar = useUpdateMyProfile();
  const [nivel, setNivel] = useState<AcademicLevel | ''>('');

  if (!user) return <>{children}</>;
  if (perfil.isLoading) {
    return (
      <div className="px-4 py-8 lg:px-8">
        <Carregando rotulo="Carregando seu perfil…" forma="painel" />
      </div>
    );
  }
  if (perfil.error || !perfil.data) return <>{children}</>;

  if (!perfil.data.academic_level) {
    return (
      <Pagina titulo="Antes de continuar" largura="estreita">
        `n{' '}
        <p className="medida text-texto text-tinta">
          Informe seu nível acadêmico atual. Ele aparece ao lado do seu nome nas listas do
          laboratório e pode ser atualizado depois em &ldquo;Meu perfil&rdquo;.
        </p>
        <form
          className="mt-5 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nivel) return;
            atualizar.mutate({ academic_level: nivel });
          }}
        >
          <SelectField
            id="nivel-obrigatorio"
            label="Seu nível atual"
            value={nivel}
            onChange={(e) => setNivel(e.target.value as AcademicLevel | '')}
            required
          >
            <option value="">Escolha seu nível</option>
            {ACADEMIC_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACADEMIC_LEVEL_LABEL[lvl]}
              </option>
            ))}
          </SelectField>
          {atualizar.error ? (
            <ErrorState compacto titulo="Não foi possível salvar o nível." erro={atualizar.error} />
          ) : null}
          <Button type="submit" disabled={!nivel} carregando={atualizar.isPending}>
            Salvar e continuar
          </Button>
        </form>
      </Pagina>
    );
  }

  return <>{children}</>;
}
