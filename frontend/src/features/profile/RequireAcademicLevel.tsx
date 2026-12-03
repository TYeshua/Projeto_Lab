import { useState, type ReactNode } from 'react';
import { Alert, Button, Card, Loading, SelectField } from '../../components/ui';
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
  if (perfil.isLoading) return <Loading label="Carregando seu perfil…" />;
  if (perfil.error || !perfil.data) return <>{children}</>;

  if (!perfil.data.academic_level) {
    return (
      <main className="mx-auto w-full max-w-lg px-4 py-10">
        <Card>
          <h1 className="text-titulo-secao font-bold">Antes de continuar</h1>
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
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
            {atualizar.error ? <Alert tone="error">{atualizar.error.message}</Alert> : null}
            <Button type="submit" disabled={!nivel || atualizar.isPending}>
              {atualizar.isPending ? 'Salvando…' : 'Salvar e continuar'}
            </Button>
          </form>
        </Card>
      </main>
    );
  }

  return <>{children}</>;
}
