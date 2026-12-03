import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Aviso, Button, SelectField, TextField } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { useCreatePlan, type LoadedPlan } from '../plans/planApi';

export function NewPlanForm({
  projetos,
  planosAnteriores,
}: {
  projetos: { id: string; label: string }[];
  planosAnteriores: LoadedPlan[];
}) {
  const navigate = useNavigate();
  const criar = useCreatePlan();
  const [projeto, setProjeto] = useState(projetos[0]?.id ?? '');
  const [modo, setModo] = useState<'zero' | 'copia'>('zero');
  const [titulo, setTitulo] = useState('');
  const [origem, setOrigem] = useState(planosAnteriores[0]?.meta.id ?? '');

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        criar.mutate(
          {
            projectId: projeto,
            title: titulo.trim() || 'Novo plano de trabalho',
            copyFrom: modo === 'copia' ? origem : null,
          },
          { onSuccess: (id) => navigate(`/planos/${id}/editar`) },
        );
      }}
    >
      <SelectField
        id="novo-plano-projeto"
        label="Projeto guarda-chuva"
        value={projeto}
        onChange={(e) => setProjeto(e.target.value)}
      >
        {projetos.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </SelectField>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-texto-pequeno font-semibold">Como começar</legend>
        <label className="flex min-h-11 items-center gap-2 text-texto-pequeno">
          <input
            type="radio"
            name="modo"
            checked={modo === 'zero'}
            onChange={() => setModo('zero')}
          />{' '}
          Começar do zero
        </label>
        <label className="flex min-h-11 items-center gap-2 text-texto-pequeno">
          <input
            type="radio"
            name="modo"
            checked={modo === 'copia'}
            onChange={() => setModo('copia')}
            disabled={planosAnteriores.length === 0}
          />{' '}
          Copiar de um plano anterior{' '}
          {planosAnteriores.length === 0
            ? '(você ainda não tem planos)'
            : '(útil na renovação da bolsa)'}
        </label>
      </fieldset>
      {modo === 'zero' ? (
        <TextField
          id="novo-plano-titulo"
          label="Título provisório"
          hint="Você pode mudar depois."
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
      ) : (
        <SelectField
          id="novo-plano-origem"
          label="Plano a copiar"
          value={origem}
          onChange={(e) => setOrigem(e.target.value)}
        >
          {planosAnteriores.map((p) => (
            <option key={p.meta.id} value={p.meta.id}>
              {p.draft.title || 'Plano sem título'}
            </option>
          ))}
        </SelectField>
      )}
      {criar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(criar.error, 'Não foi possível criar o plano. Tente de novo.')}
        </Aviso>
      ) : null}
      <Button type="submit" disabled={criar.isPending || !projeto}>
        {criar.isPending ? 'Criando…' : 'Criar plano'}
      </Button>
    </form>
  );
}
