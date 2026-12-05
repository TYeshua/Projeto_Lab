import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Aviso, Button, Pagina, Panel, TextField } from '../../components';
import { Flask, Link as IconeLink } from '../../components/icones';
import { APP_NAME } from '../../lib/marca';
import { mensagemParaUsuario } from '../../lib/db';
import { AntesDeCoordenar } from '../auth/AntesDeCoordenar';
import { useCreateLab } from '../lab/labApi';

interface ErrosDoLab {
  name?: string;
  projectCode?: string;
  projectTitle?: string;
}

function validar(v: { name: string; projectCode: string; projectTitle: string }): ErrosDoLab {
  const erros: ErrosDoLab = {};
  const name = v.name.trim();
  const code = v.projectCode.trim();
  const title = v.projectTitle.trim();
  if (name.length < 3) erros.name = 'Digite o nome do laboratório.';
  if (code.length > 40) erros.projectCode = 'Use no máximo 40 caracteres.';
  if (title.length > 200) erros.projectTitle = 'Use no máximo 200 caracteres.';
  else if ((code === '') !== (title === ''))
    erros.projectTitle = 'Preencha o código e o título do projeto, ou deixe os dois em branco.';
  return erros;
}

export function StartPage() {
  return (
    <Pagina titulo={`Como você vai usar o ${APP_NAME}?`} contexto="Escolha uma das opções abaixo.">
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <CriarLaboratorio />
        <UsarConvite />
      </div>
    </Pagina>
  );
}

function CriarLaboratorio() {
  const navigate = useNavigate();
  const createLab = useCreateLab();
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [erros, setErros] = useState<ErrosDoLab>({});

  return (
    <Panel tom="superficie" aria-labelledby="comecar-lab" className="flex flex-col">
      <Flask size={28} aria-hidden="true" className="text-petroleo-link" />
      <h2 id="comecar-lab" className="mt-3 text-titulo-secao font-semibold text-tinta">
        Sou coordenador(a): criar laboratório
      </h2>
      <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
        Você cadastra o laboratório e os projetos guarda-chuva e depois convida os bolsistas.
      </p>
      <div className="mt-5">
        <AntesDeCoordenar>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const encontrados = validar({ name, projectCode, projectTitle });
              setErros(encontrados);
              const primeiro = (['name', 'projectCode', 'projectTitle'] as const).find(
                (k) => encontrados[k],
              );
              if (primeiro) {
                document
                  .getElementById(
                    {
                      name: 'lab-nome',
                      projectCode: 'projeto-codigo',
                      projectTitle: 'projeto-titulo',
                    }[primeiro],
                  )
                  ?.focus();
                return;
              }
              const ok = await createLab
                .mutateAsync({
                  name: name.trim(),
                  institution: institution.trim(),
                  projectCode: projectCode.trim(),
                  projectTitle: projectTitle.trim(),
                })
                .then(() => true)
                .catch(() => false);
              if (ok) navigate('/lab');
            }}
          >
            <TextField
              id="lab-nome"
              label="Nome do laboratório"
              autoComplete="organization"
              value={name}
              error={erros.name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              id="lab-instituicao"
              label="Instituição (opcional)"
              hint="Exemplo: UFPA"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
            />
            <TextField
              id="projeto-codigo"
              label="Código do primeiro projeto (opcional)"
              hint="Exemplo: PRO1234-2026"
              spellCheck={false}
              autoComplete="off"
              value={projectCode}
              error={erros.projectCode}
              onChange={(e) => setProjectCode(e.target.value)}
            />
            <TextField
              id="projeto-titulo"
              label="Título do primeiro projeto (opcional)"
              autoComplete="off"
              value={projectTitle}
              error={erros.projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
            />
            {createLab.error ? (
              <Aviso tom="erro">
                {mensagemParaUsuario(
                  createLab.error,
                  'Não foi possível criar o laboratório. Tente de novo.',
                )}
              </Aviso>
            ) : null}
            <div>
              <Button type="submit" carregando={createLab.isPending}>
                Criar laboratório
              </Button>
            </div>
          </form>
        </AntesDeCoordenar>
      </div>
    </Panel>
  );
}

function UsarConvite() {
  const navigate = useNavigate();
  const [codigo, setCodigo] = useState('');
  return (
    <Panel aria-labelledby="comecar-convite" className="flex flex-col self-start">
      <IconeLink size={28} aria-hidden="true" className="text-petroleo-link" />
      <h2 id="comecar-convite" className="mt-3 text-titulo-secao font-semibold text-tinta">
        Tenho um código de convite
      </h2>
      <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
        A coordenação do seu laboratório envia um link ou um código. Depois que você entrar, ela
        aprova seu pedido.
      </p>
      <form
        className="mt-5 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (codigo.trim()) navigate(`/convite/${encodeURIComponent(codigo.trim())}`);
        }}
      >
        <TextField
          id="codigo-convite"
          label="Código do convite"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="dado"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        <div>
          <Button type="submit" variante="secundario" disabled={!codigo.trim()}>
            Usar convite
          </Button>
        </div>
      </form>
    </Panel>
  );
}
