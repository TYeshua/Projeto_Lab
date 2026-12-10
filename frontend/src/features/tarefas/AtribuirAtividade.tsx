// Fase 2B (H3): botão único "Atribuir atividade", no quadro do laboratório e na ficha da pessoa.
// Escolhe entre TAREFA (organização do trabalho, no quadro "Atividades do laboratório") e
// DEMANDA (pedido com prazo), mantendo os dois tipos separados como decidido na 2A. Concluir
// qualquer um dos dois não é entrega: o avanço do plano só vem de relatório validado.
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  Aviso,
  Button,
  Dialog,
  RadioGroup,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
} from '../../components';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import { usePapeis } from '../../shell/navegacao';
import { usePessoasDoLaboratorio } from './tarefasApi';

type Tipo = 'tarefa' | 'demanda';

export function AtribuirAtividade({
  labId,
  pessoa,
  sobreFaixa = false,
}: {
  /** Laboratório já escolhido (no quadro); sem ele, a pessoa escolhe entre os dela. */
  labId?: string;
  /** Pessoa já escolhida (na ficha). */
  pessoa?: { id: string; nome: string };
  /** No cabeçalho escuro da página. */
  sobreFaixa?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button variante="secundario" sobreFaixa={sobreFaixa} onClick={() => setAberto(true)}>
        Atribuir atividade
      </Button>
      {aberto ? (
        <Formulario labId={labId} pessoa={pessoa} onFechar={() => setAberto(false)} />
      ) : null}
    </>
  );
}

function Formulario({
  labId,
  pessoa,
  onFechar,
}: {
  labId?: string;
  pessoa?: { id: string; nome: string };
  onFechar: () => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const papeis = usePapeis();
  const [lab, setLab] = useState(labId ?? papeis.meusLabs[0]?.id ?? '');
  const pessoas = usePessoasDoLaboratorio(lab || undefined);
  const [tipo, setTipo] = useState<Tipo>('tarefa');
  const [quem, setQuem] = useState(pessoa?.id ?? '');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [prazo, setPrazo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const podeAtribuirAPessoa =
    !pessoa || (pessoas.data ?? []).some((p) => p.id === pessoa.id) || pessoas.isLoading;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!lab) return setErro('Escolha o laboratório.');
    if (!quem) return setErro('Escolha a pessoa.');
    if (titulo.trim().length < 3) return setErro('Dê um título com pelo menos 3 caracteres.');
    setErro(null);
    setEnviando(true);
    try {
      if (tipo === 'tarefa') {
        const colunas = unwrap(await db().rpc('ensure_lab_task_board', { p_lab: lab })) as
          { id: string }[] | null;
        const coluna = colunas?.[0]?.id;
        if (!coluna) {
          setErro(
            'O quadro "Atividades do laboratório" ainda não tem colunas. A coordenação cria as colunas ao abrir o quadro pela primeira vez.',
          );
          return;
        }
        const criada = unwrap(
          await db()
            .from('tasks')
            .insert({
              lab_id: lab,
              project_id: null,
              plan_id: null,
              bucket_id: coluna,
              title: titulo.trim(),
              notes: descricao.trim() || null,
              due_date: prazo || null,
            })
            .select('id')
            .single(),
        ) as { id: string };
        unwrap(await db().from('task_assignees').insert({ task_id: criada.id, profile_id: quem }));
        void qc.invalidateQueries({ queryKey: ['tarefas'] });
      } else {
        unwrap(
          await db().rpc('create_lab_demand', {
            p_lab: lab,
            p_title: titulo.trim(),
            p_description: descricao.trim() || null,
            p_due_date: prazo || null,
            p_assignee_ids: [quem],
          }),
        );
        void qc.invalidateQueries({ queryKey: ['demandas'] });
      }
      toast.mostrar(
        tipo === 'tarefa'
          ? 'Tarefa atribuída. Ela aparece em "Atividades do laboratório".'
          : 'Demanda atribuída.',
      );
      onFechar();
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível atribuir a atividade.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo={pessoa ? `Atribuir atividade a ${pessoa.nome}` : 'Atribuir atividade'}
      descricao="Concluir uma tarefa ou demanda organiza o trabalho, mas não é entrega: o plano só avança com relatório validado."
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void enviar(e)}>
        <RadioGroup<Tipo>
          nome="tipo-atividade"
          legenda="Tipo"
          valor={tipo}
          onChange={setTipo}
          opcoes={[
            {
              valor: 'tarefa',
              rotulo: 'Tarefa',
              dica: 'Organização do trabalho, no quadro "Atividades do laboratório".',
            },
            { valor: 'demanda', rotulo: 'Demanda', dica: 'Um pedido com prazo, na Agenda.' },
          ]}
        />
        {labId ? null : (
          <SelectField
            id="atividade-lab"
            label="Laboratório"
            value={lab}
            onChange={(e) => setLab(e.target.value)}
          >
            {papeis.meusLabs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </SelectField>
        )}
        {pessoa ? (
          podeAtribuirAPessoa ? null : (
            <Aviso tom="atencao">
              Neste laboratório, você não atribui atividades a {pessoa.nome}. A coordenação atribui
              a qualquer membro; o orientador, só aos orientandos.
            </Aviso>
          )
        ) : (
          <SelectField
            id="atividade-pessoa"
            label="Para quem"
            value={quem}
            onChange={(e) => setQuem(e.target.value)}
          >
            <option value="">Escolha…</option>
            {(pessoas.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name} · {p.papel}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          id="atividade-titulo"
          label="Título"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
        <TextAreaField
          id="atividade-descricao"
          label="Descrição (opcional)"
          rows={3}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
        <TextField
          id="atividade-prazo"
          label="Prazo (opcional)"
          type="date"
          value={prazo}
          onChange={(e) => setPrazo(e.target.value)}
        />
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={enviando} disabled={!podeAtribuirAPessoa}>
            Atribuir
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
