// Fase 2B (H1.3): a coordenação edita o perfil acadêmico de quem tem vínculo ativo no
// laboratório (nome, nível, matrícula, órgão, foto). Nunca dados de acesso: e-mail, senha e 2FA
// ficam só com a pessoa. Motivo obrigatório; a pessoa recebe aviso.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Aviso,
  Button,
  Checkbox,
  Dialog,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
} from '../../components';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import type { AcademicLevel } from '../../types/domain';
import {
  useEditarPerfilComoCoordenacao,
  type PerfilPelaCoordenacao,
} from '../plans/coordenacaoApi';

function useCoordenaPessoa(userId: string) {
  return useQuery({
    queryKey: ['coordena-pessoa', userId],
    queryFn: async () => unwrap(await db().rpc('coordinates_person', { p_user: userId })) === true,
  });
}

export function EditarPerfilPelaCoordenacao({
  userId,
  nome,
  nivel,
  temFoto,
}: {
  userId: string;
  nome: string;
  nivel: AcademicLevel | null;
  temFoto: boolean;
}) {
  const coordena = useCoordenaPessoa(userId);
  const [aberto, setAberto] = useState(false);
  if (!coordena.data) return null;
  return (
    <>
      <Button variante="secundario" onClick={() => setAberto(true)}>
        Editar perfil (coordenação)
      </Button>
      {aberto ? (
        <Formulario
          userId={userId}
          nome={nome}
          nivel={nivel}
          temFoto={temFoto}
          onFechar={() => setAberto(false)}
        />
      ) : null}
    </>
  );
}

function Formulario({
  userId,
  nome,
  nivel,
  temFoto,
  onFechar,
}: {
  userId: string;
  nome: string;
  nivel: AcademicLevel | null;
  temFoto: boolean;
  onFechar: () => void;
}) {
  const toast = useToast();
  const editar = useEditarPerfilComoCoordenacao(userId);
  const [novoNome, setNovoNome] = useState(nome);
  const [novoNivel, setNovoNivel] = useState<string>(nivel ?? '');
  const [matricula, setMatricula] = useState('');
  const [orgao, setOrgao] = useState('');
  const [tirarFoto, setTirarFoto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const salvar = () => {
    if (motivo.trim().length < 10) {
      setErro('Explique a mudança em pelo menos 10 caracteres.');
      return;
    }
    const patch: PerfilPelaCoordenacao = {};
    if (novoNome.trim() && novoNome.trim() !== nome) patch.full_name = novoNome.trim();
    if (novoNivel && novoNivel !== nivel) patch.academic_level = novoNivel;
    if (matricula.trim()) patch.matricula = matricula.trim();
    if (orgao.trim()) patch.matricula_orgao = orgao.trim();
    if (tirarFoto) patch.remove_avatar = true;
    if (Object.keys(patch).length === 0) {
      setErro('Nada mudou.');
      return;
    }
    setErro(null);
    editar.mutate(
      { patch, motivo: motivo.trim() },
      {
        onSuccess: () => {
          toast.mostrar('Perfil atualizado. A pessoa foi avisada.');
          onFechar();
        },
      },
    );
  };

  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo="Editar perfil como coordenação"
      descricao="E-mail de login, senha e verificação em duas etapas ficam só com a pessoa."
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
      >
        <TextField
          id="coord-perfil-nome"
          label="Nome exibido"
          value={novoNome}
          onChange={(e) => setNovoNome(e.target.value)}
        />
        <SelectField
          id="coord-perfil-nivel"
          label="Nível acadêmico"
          value={novoNivel}
          onChange={(e) => setNovoNivel(e.target.value)}
        >
          <option value="">Não informado</option>
          {ACADEMIC_LEVELS.map((n) => (
            <option key={n} value={n}>
              {ACADEMIC_LEVEL_LABEL[n]}
            </option>
          ))}
        </SelectField>
        <TextField
          id="coord-perfil-matricula"
          label="Matrícula (deixe em branco para não mudar)"
          value={matricula}
          onChange={(e) => setMatricula(e.target.value)}
        />
        <TextField
          id="coord-perfil-orgao"
          label="Universidade ou órgão de vínculo (deixe em branco para não mudar)"
          value={orgao}
          onChange={(e) => setOrgao(e.target.value)}
        />
        {temFoto ? (
          <Checkbox
            id="coord-perfil-foto"
            label="Retirar a foto do perfil"
            checked={tirarFoto}
            onChange={(e) => setTirarFoto(e.target.checked)}
          />
        ) : null}
        <TextAreaField
          id="coord-perfil-motivo"
          label="Motivo"
          rows={2}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={erro ?? undefined}
        />
        {editar.error ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(editar.error, 'Não foi possível salvar o perfil.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={editar.isPending}>
            Salvar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
