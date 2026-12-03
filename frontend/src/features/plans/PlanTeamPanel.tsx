import { useState } from 'react';
import { Aviso, Button, LevelTag, Panel, SelectField, StatusTag, useToast } from '../../components';
import { Plus, Trash, Users } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import {
  equipeDoPlano,
  useAddPlanMember,
  useProjectResearchers,
  useRemovePlanMember,
} from './planApi';
import type { PlanMeta } from './planTypes';

/**
 * Painel de equipe do plano de trabalho: permite adicionar co-encarregados do mesmo projeto
 * (cenário comum em pesquisas financiadas pela indústria onde 2 ou mais bolsistas dividem tarefas).
 */
export function PlanTeamPanel({ meta, podeGerenciar }: { meta: PlanMeta; podeGerenciar: boolean }) {
  const equipe = equipeDoPlano(meta);
  const pesquisadores = useProjectResearchers(podeGerenciar ? meta.project_id : undefined);
  const adicionar = useAddPlanMember(meta.id);
  const remover = useRemovePlanMember(meta.id);
  const { mostrar: avisar } = useToast();
  const [selecionado, setSelecionado] = useState('');

  const idsNaEquipe = new Set(equipe.map((m) => m.user_id));
  const disponiveis = (pesquisadores.data ?? []).filter((p) => !idsNaEquipe.has(p.user_id));

  if (equipe.length <= 1 && !podeGerenciar) return null;

  const erro = adicionar.error ?? remover.error;

  return (
    <Panel tom="superficie" as="section" aria-labelledby={`equipe-plano-${meta.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id={`equipe-plano-${meta.id}`}
            className="inline-flex items-center gap-2 text-texto font-semibold text-tinta"
          >
            <Users size={18} aria-hidden="true" />
            Equipe encarregada ({equipe.length})
          </h3>
          <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
            {equipe.length > 1
              ? 'Todos os encarregados abaixo compartilham este plano, dividem atividades no cronograma e podem enviar os relatórios periódicos da equipe.'
              : 'Este trabalho tem dois ou mais pesquisadores dividindo tarefas? Adicione co-encarregados do mesmo projeto abaixo.'}
          </p>
        </div>
        {equipe.length > 1 ? (
          <StatusTag situacao="aguardando" rotulo="Plano compartilhado" />
        ) : null}
      </div>

      <ul className="mt-4 divide-y divide-linha border-y border-linha">
        {equipe.map((m) => (
          <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-tinta">{m.full_name}</span>
              <LevelTag level={m.academic_level} />
              <span className="text-texto-meta text-tinta-suave">
                {m.is_primary ? 'Responsável principal' : 'Co-encarregado(a)'}
              </span>
            </div>
            {podeGerenciar && !m.is_primary ? (
              <Button
                variante="discreto"
                icone={<Trash size={15} />}
                disabled={remover.isPending}
                onClick={() =>
                  remover.mutate(m.user_id, {
                    onSuccess: () => avisar(`${m.full_name} removido(a) da equipe do plano.`),
                  })
                }
              >
                Remover
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {podeGerenciar ? (
        <div className="mt-4 flex flex-col gap-3">
          {disponiveis.length > 0 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <SelectField
                  id={`add-membro-plano-${meta.id}`}
                  label="Adicionar co-encarregado(a) do projeto"
                  value={selecionado}
                  onChange={(e) => setSelecionado(e.target.value)}
                >
                  <option value="">Escolha um pesquisador ativo do projeto…</option>
                  {disponiveis.map((p) => (
                    <option key={p.user_id} value={p.user_id}>
                      {p.full_name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button
                variante="secundario"
                icone={<Plus size={16} />}
                disabled={!selecionado}
                carregando={adicionar.isPending}
                onClick={() => {
                  if (!selecionado) return;
                  adicionar.mutate(selecionado, {
                    onSuccess: () => {
                      setSelecionado('');
                      avisar('Co-encarregado adicionado à equipe do plano.');
                    },
                  });
                }}
              >
                Adicionar à equipe
              </Button>
            </div>
          ) : pesquisadores.isLoading ? (
            <p className="text-texto-meta text-tinta-suave">
              Verificando outros pesquisadores do projeto…
            </p>
          ) : (
            <p className="text-texto-meta text-tinta-suave">
              Todos os pesquisadores ativos deste projeto já estão na equipe deste plano.
            </p>
          )}
          {erro ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(erro, 'Não foi possível atualizar a equipe do plano.')}
            </Aviso>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
