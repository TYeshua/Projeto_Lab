// Fase 2B (H1.1): a coordenação cria um plano para um membro do projeto ou para quem ainda não
// tem conta (convite pessoal ligado ao plano). Depois, escreve o plano no editor.
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Aviso,
  Button,
  Dialog,
  RadioGroup,
  SelectField,
  TextField,
  useToast,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { useCriarPlanoPelaCoordenacao, usePesquisadoresDoProjeto } from './coordenacaoApi';

type Para = 'membro' | 'convite';
const EMAIL = /^[^\s@]+@[^\s@]+$/;

export function CriarPlanoDialog({
  projectId,
  aberto,
  onFechar,
}: {
  projectId: string;
  aberto: boolean;
  onFechar: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const pessoas = usePesquisadoresDoProjeto(aberto ? projectId : undefined);
  const criar = useCriarPlanoPelaCoordenacao(projectId);
  const [titulo, setTitulo] = useState('');
  const [para, setPara] = useState<Para>('membro');
  const [pessoa, setPessoa] = useState('');
  const [email, setEmail] = useState('');
  const [erros, setErros] = useState<{ titulo?: string; pessoa?: string; email?: string }>({});

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const novos = {
      titulo: titulo.trim().length >= 3 ? undefined : 'Dê um título ao plano.',
      pessoa: para === 'membro' && !pessoa ? 'Escolha a pessoa.' : undefined,
      email:
        para === 'convite' && email.trim() && !EMAIL.test(email.trim())
          ? 'Digite um e-mail válido ou deixe em branco.'
          : undefined,
    };
    setErros(novos);
    if (novos.titulo || novos.pessoa || novos.email) return;
    criar.mutate(
      {
        titulo: titulo.trim(),
        pesquisador: para === 'membro' ? pessoa : null,
        email: para === 'convite' ? email.trim() || null : null,
      },
      {
        onSuccess: (r) => {
          toast.mostrar(
            r.invite_code
              ? 'Plano criado. O link do convite fica na página do plano.'
              : 'Plano criado. A pessoa já foi avisada.',
          );
          onFechar();
          navigate(`/planos/${r.plan_id}/editar`);
        },
      },
    );
  };

  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      titulo="Criar plano para alguém"
      descricao="Você escreve o plano como coordenação e pode homologar direto, sem esperar o envio."
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={enviar}>
        <TextField
          id="novo-plano-titulo"
          label="Título do plano"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          error={erros.titulo}
        />
        <RadioGroup<Para>
          nome="novo-plano-para"
          legenda="Para quem"
          valor={para}
          onChange={setPara}
          opcoes={[
            { valor: 'membro', rotulo: 'Um pesquisador deste projeto' },
            {
              valor: 'convite',
              rotulo: 'Alguém que ainda não tem conta',
              dica: 'Gera um convite pessoal, de uso único, que já liga a pessoa a este plano.',
            },
          ]}
        />
        {para === 'membro' ? (
          <SelectField
            id="novo-plano-pessoa"
            label="Pesquisador"
            value={pessoa}
            onChange={(e) => setPessoa(e.target.value)}
            error={erros.pessoa}
          >
            <option value="">Escolha…</option>
            {(pessoas.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </SelectField>
        ) : (
          <TextField
            id="novo-plano-email"
            label="E-mail da pessoa (opcional)"
            type="email"
            inputMode="email"
            autoComplete="off"
            hint="Só para lembrar para quem é o convite. O link você envia como preferir."
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={erros.email}
          />
        )}
        {criar.error ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(criar.error, 'Não foi possível criar o plano.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={criar.isPending}>
            Criar e escrever o plano
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
