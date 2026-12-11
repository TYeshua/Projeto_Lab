// Ficha da pessoa (/pessoas/:id), só de leitura: foto, nome, nível, currículos (Lattes, ORCID,
// PDF) e os planos dela que quem vê já pode ver. Nenhuma regra nova: o banco decide
// (profiles: quem divide projeto; currículos e foto: can_view_profile_media; planos: RLS).
import { useQuery } from '@tanstack/react-query';
import { AtribuirAtividade } from '../tarefas/AtribuirAtividade';
import { EditarPerfilPelaCoordenacao } from './EditarPerfilPelaCoordenacao';
import { MandarMensagem } from '../mensagens/MandarMensagem';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  EmptyState,
  ErrorState,
  LevelTag,
  Pagina,
  Section,
  StatusTag,
} from '../../components';
import { FileText } from '../../components/icones';
import { CURRICULUM_KIND_LABEL } from '../../lib/curriculos';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import type { AcademicLevel, PlanStatus } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { AvatarDaPessoa } from '../profile/AvatarDaPessoa';
import { abrirPdfDoCurriculo, useCurriculos } from '../profile/profileApi';
import { Ajuda } from '../ajuda/Ajuda';

interface Pessoa {
  id: string;
  full_name: string;
  academic_level: AcademicLevel | null;
  avatar_updated_at: string | null;
}

interface PlanoDaPessoa {
  id: string;
  title: string;
  status: PlanStatus;
  project: { code: string; title: string } | null;
}

function usePessoa(id: string) {
  return useQuery({
    queryKey: ['pessoa', id],
    enabled: Boolean(id),
    queryFn: async () =>
      unwrap(
        await db()
          .from('profiles')
          .select('id, full_name, academic_level, avatar_updated_at')
          .eq('id', id)
          .maybeSingle(),
      ) as Pessoa | null,
  });
}

function usePlanosDaPessoa(id: string) {
  return useQuery({
    queryKey: ['planos-da-pessoa', id],
    enabled: Boolean(id),
    queryFn: async () =>
      (unwrap(
        await db()
          .from('work_plans')
          .select('id, title, status, project:umbrella_projects(code, title)')
          .eq('researcher_id', id)
          .order('created_at', { ascending: false }),
      ) as unknown as PlanoDaPessoa[] | null) ?? [],
  });
}

function Curriculos({ pessoaId }: { pessoaId: string }) {
  const curriculos = useCurriculos(pessoaId);
  const [erroPdf, setErroPdf] = useState<string | null>(null);
  if (curriculos.isLoading) return <Carregando rotulo="Carregando currículos…" linhas={1} />;
  const lista = curriculos.data ?? [];
  if (lista.length === 0) {
    return <p className="text-texto-pequeno text-tinta-suave">Nenhum currículo no perfil.</p>;
  }
  return (
    <>
      <ul className="flex flex-col gap-3">
        {lista.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-texto">
            <span className="font-medium text-tinta">{CURRICULUM_KIND_LABEL[c.kind]}</span>
            {c.label ? <span className="text-tinta-suave">{c.label}</span> : null}
            {c.url ? (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-petroleo-link underline underline-offset-2"
                translate="no"
              >
                {c.url.replace(/^https?:\/\//, '')}
                <span className="sr-only"> (abre em nova aba)</span>
              </a>
            ) : null}
            {c.file_path ? (
              <Button
                variante="discreto"
                icone={<FileText size={16} />}
                onClick={() => {
                  setErroPdf(null);
                  void abrirPdfDoCurriculo(c.file_path!).catch((err: unknown) =>
                    setErroPdf(mensagemParaUsuario(err, 'Não foi possível abrir o PDF.')),
                  );
                }}
              >
                Abrir PDF
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {erroPdf ? (
        <div className="mt-3">
          <Aviso tom="erro">{erroPdf}</Aviso>
        </div>
      ) : null}
    </>
  );
}

export function PessoaPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const pessoa = usePessoa(id);
  const planos = usePlanosDaPessoa(id);

  if (pessoa.isLoading) return <Carregando forma="pagina" rotulo="Carregando a ficha…" />;
  if (pessoa.error) {
    return (
      <Pagina titulo="Pessoa">
        <ErrorState
          titulo="Não foi possível abrir esta ficha."
          erro={pessoa.error}
          onRetry={() => void pessoa.refetch()}
        />
      </Pagina>
    );
  }
  if (!pessoa.data) {
    return (
      <Pagina titulo="Pessoa">
        <EmptyState
          titulo="Ficha não encontrada."
          descricao="A pessoa não existe ou não participa de nenhum projeto com você."
        />
      </Pagina>
    );
  }
  const p = pessoa.data;

  return (
    <Pagina
      titulo={p.full_name}
      aoLado={<Ajuda chave="pessoas" nome="Ficha da pessoa" sobreFaixa />}
      largura="estreita"
      trilha={[{ rotulo: 'Início', para: '/' }, { rotulo: 'Pessoa' }]}
    >
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <AvatarDaPessoa
          userId={p.id}
          fotoEm={p.avatar_updated_at}
          nome={p.full_name}
          tamanho="grande"
        />
        <div className="flex flex-col gap-1">
          <span className="text-texto-destaque font-semibold text-tinta">{p.full_name}</span>
          <LevelTag level={p.academic_level} />
        </div>
        {user?.id === p.id ? (
          <Link
            to="/perfil"
            className="ml-auto text-texto-pequeno font-medium text-petroleo-link underline underline-offset-2"
          >
            Editar meu perfil
          </Link>
        ) : (
          <div className="ml-auto flex flex-wrap gap-2">
            <MandarMensagem pessoaId={p.id} />
            <AtribuirAtividade pessoa={{ id: p.id, nome: p.full_name }} />
            <EditarPerfilPelaCoordenacao
              userId={p.id}
              nome={p.full_name}
              nivel={p.academic_level}
              temFoto={Boolean(p.avatar_updated_at)}
            />
          </div>
        )}
      </div>

      <Section
        primeira
        titulo="Currículos"
        descricao="Lattes, ORCID e outros, como a pessoa cadastrou."
      >
        <Curriculos pessoaId={p.id} />
      </Section>

      <Section titulo="Planos de trabalho" descricao="Só os planos que você já pode ver.">
        {planos.isLoading ? (
          <Carregando rotulo="Carregando planos…" linhas={2} />
        ) : (planos.data ?? []).length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">Nenhum plano que você possa ver.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(planos.data ?? []).map((pl) => (
              <li key={pl.id} className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/planos/${pl.id}`}
                  className="font-medium text-petroleo-link underline-offset-2 hover:underline"
                >
                  {pl.title.trim() || 'Plano sem título'}
                </Link>
                {pl.project ? (
                  <span className="dado text-texto-meta text-tinta-suave" translate="no">
                    {pl.project.code}
                  </span>
                ) : null}
                <StatusTag plano={pl.status} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Pagina>
  );
}
