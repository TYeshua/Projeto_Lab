import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Aviso, Button, Carregando, Checkbox, ErrorState, Pagina } from '../../components';
import { ArrowSquareOut } from '../../components/icones';
import { db, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { useMyProfile } from '../profile/profileApi';
import { CURRENT_TERMS_VERSION } from './termsConfig';

/**
 * B4: bloqueia o acesso às telas protegidas enquanto o usuário não tiver aceito
 * a versão vigente dos termos de uso e privacidade. "Sair" continua no menu da conta.
 */
export function RequireTermsAcceptance({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const perfil = useMyProfile();
  const [concordou, setConcordou] = useState(false);

  const aceitar = useMutation({
    mutationFn: async () => {
      unwrap(await db().rpc('accept_terms', { p_version: CURRENT_TERMS_VERSION }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
    },
  });

  if (!user) return <>{children}</>;
  if (perfil.isLoading) {
    return (
      <div className="px-pagina py-8">
        <Carregando rotulo="Verificando seus termos…" forma="painel" />
      </div>
    );
  }
  if (perfil.data && perfil.data.terms_version === CURRENT_TERMS_VERSION) {
    return <>{children}</>;
  }
  if (!perfil.data) return <>{children}</>;

  const linkExterno =
    'inline-flex items-center gap-1 font-medium text-petroleo-link underline underline-offset-2';

  return (
    <Pagina
      titulo="Aceite os Termos de uso e a Privacidade"
      largura="estreita"
      contexto={
        <>
          Versão <span className="dado text-sobre-petroleo">{CURRENT_TERMS_VERSION}</span>, em vigor
          para continuar usando o lab-manager.
        </>
      }
    >
      {perfil.data.terms_version ? (
        <Aviso tom="info" titulo="O que mudou desde a versão que você aceitou">
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
            <li>
              A coordenação e a vice-coordenação do laboratório podem criar, editar e homologar
              planos, corrigir relatórios (mesmo validados) e atualizar o perfil acadêmico de
              membros. Toda mudança guarda a versão anterior, pede um motivo e avisa você. Nunca
              mexem em senha, e-mail de login, verificação em duas etapas nem mensagens.
            </li>
            <li>
              Modo teste: um laboratório de teste com duas contas prontas, apagado no prazo
              escolhido; os e-mails das contas de teste vão para quem ligou o teste.
            </li>
            <li>
              Mensagens diretas entre as pessoas do laboratório: só as duas pessoas da conversa
              leem, e o assistente de IA não tem acesso.
            </li>
            <li>
              Avisos por e-mail, pelo Brevo: você escolhe por tipo (na hora, resumo diário ou só no
              app) em Meu perfil. O e-mail nunca leva valor de bolsa nem texto de relatório.
            </li>
            <li>
              Aparelho confiável: você pode dispensar o código da verificação em duas etapas por 30
              dias num aparelho, e removê-lo em Meu perfil → Segurança.
            </li>
            <li>
              Dados opcionais no perfil: matrícula e órgão de vínculo (só você e a coordenação
              veem), foto e currículos (vistos pelo laboratório).
            </li>
            <li>
              Verificação em duas etapas: obrigatória para coordenação e vice-coordenação, opcional
              para as demais pessoas.
            </li>
            <li>
              Bolsas: a coordenação registra agência, modalidade, prazo e valor; o valor é visto só
              pela coordenação.
            </li>
            <li>
              Banco de egressos: data e motivo da saída de um projeto ficam registrados para a
              coordenação; o e-mail só aparece se você autorizar no perfil.
            </li>
          </ul>
        </Aviso>
      ) : null}
      <ul className={`flex flex-col gap-2 text-texto ${perfil.data.terms_version ? 'mt-6' : ''}`}>
        <li>
          <Link to="/termos" target="_blank" rel="noopener noreferrer" className={linkExterno}>
            Ler os Termos de uso
            <ArrowSquareOut size={16} aria-hidden="true" />
            <span className="sr-only">(abre em nova aba)</span>
          </Link>
        </li>
        <li>
          <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className={linkExterno}>
            Ler a Política de privacidade
            <ArrowSquareOut size={16} aria-hidden="true" />
            <span className="sr-only">(abre em nova aba)</span>
          </Link>
        </li>
      </ul>

      <form
        className="mt-6 flex flex-col gap-4 border-t border-linha pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!concordou) return;
          aceitar.mutate();
        }}
      >
        <Checkbox
          id="aceite-termos"
          checked={concordou}
          onChange={(e) => setConcordou(e.target.checked)}
          label={`Li e aceito os Termos de uso e a Política de privacidade (${CURRENT_TERMS_VERSION}).`}
        />

        {aceitar.error ? (
          <ErrorState compacto titulo="Não foi possível registrar o aceite." erro={aceitar.error} />
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!concordou} carregando={aceitar.isPending}>
            Aceitar e continuar
          </Button>
          <Button
            variante="secundario"
            onClick={() => {
              void signOut().then(() => navigate('/entrar', { replace: true }));
            }}
          >
            Encerrar sessão
          </Button>
        </div>
        {!concordou ? (
          <p className="text-texto-meta text-tinta-suave">Marque a caixa acima para continuar.</p>
        ) : null}
      </form>
    </Pagina>
  );
}
