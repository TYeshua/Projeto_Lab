import { useRef, useState, type FormEvent } from 'react';
import {
  Aviso,
  Button,
  Carregando,
  Confirmacao,
  ErrorState,
  RadioGroup,
  Section,
  SelectField,
  TextField,
  type PedidoDeConfirmacao,
} from '../../components';
import { FileText, Plus } from '../../components/icones';
import {
  CURRICULUM_KIND_LABEL,
  CURRICULUM_KINDS,
  ehPdf,
  MAX_CURRICULOS,
  MAX_PDF_BYTES,
  validarLinkCurriculo,
  type CurriculumKind,
} from '../../lib/curriculos';
import { mensagemParaUsuario } from '../../lib/db';
import type { ProfileCurriculum } from '../../types/domain';
import {
  abrirPdfDoCurriculo,
  useAdicionarCurriculo,
  useCurriculos,
  useRemoverCurriculo,
} from './profileApi';
import { Ajuda } from '../ajuda/Ajuda';

const DICA_LINK: Record<CurriculumKind, string> = {
  LATTES: 'Comece com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.',
  ORCID: 'O número (0000-0000-0000-000X) ou o link https://orcid.org/….',
  VITAE: 'Link que comece com https://.',
  GOOGLE_SCHOLAR: 'Link do seu perfil no Google Acadêmico (https://scholar.google.com/…).',
  RESEARCHGATE: 'Link do seu perfil no ResearchGate (https://www.researchgate.net/…).',
  OTHER: 'Link que comece com https://.',
};

/** Currículos do perfil (Fase 2A, A3): links validados por tipo e PDF de até 5 MB. */
export function CurriculosSection({ userId }: { userId: string }) {
  const lista = useCurriculos(userId);
  const remover = useRemoverCurriculo();
  const [pedido, setPedido] = useState<PedidoDeConfirmacao | null>(null);
  const itens = lista.data ?? [];

  return (
    <Section
      id="curriculos"
      titulo="Currículos"
      ajuda={<Ajuda chave="perfil-curriculos" nome="Currículos" />}
      descricao="Lattes, ORCID e outros. Vistos por colegas do laboratório, orientação e coordenação."
    >
      {lista.isLoading ? (
        <Carregando rotulo="Carregando currículos…" linhas={2} />
      ) : lista.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar seus currículos."
          erro={lista.error}
          onRetry={() => void lista.refetch()}
        />
      ) : itens.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhum currículo no perfil ainda.</p>
      ) : (
        <ul className="divide-y divide-linha border-y border-linha">
          {itens.map((c) => (
            <ItemCurriculo
              key={c.id}
              curriculo={c}
              onRemover={() =>
                setPedido({
                  titulo: 'Remover currículo?',
                  texto: `${CURRICULUM_KIND_LABEL[c.kind]}${c.label ? ` · ${c.label}` : ''} sai do seu perfil.${c.file_path ? ' O PDF é apagado.' : ''}`,
                  rotulo: 'Remover currículo',
                  picotar: `[data-picotavel="curriculo-${c.id}"]`,
                  acao: () => remover.mutateAsync(c),
                })
              }
            />
          ))}
        </ul>
      )}

      {itens.length < MAX_CURRICULOS ? (
        <NovoCurriculo />
      ) : (
        <p className="mt-4 text-texto-pequeno text-tinta-suave">
          Você chegou ao limite de {MAX_CURRICULOS} currículos. Remova um para adicionar outro.
        </p>
      )}

      <Confirmacao
        pedido={pedido}
        onFechar={() => {
          setPedido(null);
          remover.reset();
        }}
        carregando={remover.isPending}
        erro={
          remover.error
            ? mensagemParaUsuario(remover.error, 'Não foi possível remover. Tente de novo.')
            : null
        }
      />
    </Section>
  );
}

function ItemCurriculo({
  curriculo: c,
  onRemover,
}: {
  curriculo: ProfileCurriculum;
  onRemover: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <li
      data-picotavel={`curriculo-${c.id}`}
      className="flex flex-wrap items-center justify-between gap-3 py-3"
    >
      <div className="min-w-0">
        <p className="font-medium text-tinta">
          {CURRICULUM_KIND_LABEL[c.kind]}
          {c.label ? <span className="font-normal text-tinta-suave"> · {c.label}</span> : null}
        </p>
        {c.url ? (
          <a
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-texto-pequeno break-all text-petroleo-link underline-offset-2 hover:underline"
            translate="no"
          >
            {c.url.replace(/^https?:\/\//, '')}
          </a>
        ) : null}
        {erro ? (
          <p className="mt-1 text-texto-pequeno text-atrasado-texto" role="alert">
            {erro}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {c.file_path ? (
          <Button
            variante="secundario"
            icone={<FileText size={16} />}
            onClick={() => {
              setErro(null);
              void abrirPdfDoCurriculo(c.file_path!).catch((err: unknown) =>
                setErro(mensagemParaUsuario(err, 'Não foi possível abrir o PDF.')),
              );
            }}
          >
            Abrir PDF
          </Button>
        ) : null}
        <Button variante="discreto" onClick={onRemover}>
          Remover
        </Button>
      </div>
    </li>
  );
}

function NovoCurriculo() {
  const adicionar = useAdicionarCurriculo();
  const [kind, setKind] = useState<CurriculumKind>('LATTES');
  const [forma, setForma] = useState<'link' | 'pdf'>('link');
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [adicionado, setAdicionado] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAdicionado(false);
    const dados = new FormData(e.currentTarget);
    const label = String(dados.get('rotulo') ?? '');
    if (forma === 'link') {
      const r = validarLinkCurriculo(kind, String(dados.get('link') ?? ''));
      if (!r.ok) {
        setErroCampo(r.erro);
        document.getElementById('curriculo-link')?.focus();
        return;
      }
      setErroCampo(null);
      adicionar.mutate(
        { kind, label, url: r.url },
        {
          onSuccess: () => {
            formRef.current?.reset();
            setAdicionado(true);
          },
        },
      );
      return;
    }
    const arquivo = dados.get('arquivo');
    if (!(arquivo instanceof File) || arquivo.size === 0) {
      setErroCampo('Escolha o arquivo PDF.');
      document.getElementById('curriculo-arquivo')?.focus();
      return;
    }
    if (!ehPdf(arquivo)) {
      setErroCampo('Envie o currículo em PDF.');
      return;
    }
    if (arquivo.size > MAX_PDF_BYTES) {
      setErroCampo('O PDF pode ter no máximo 5 MB.');
      return;
    }
    setErroCampo(null);
    adicionar.mutate(
      { kind, label, arquivo },
      {
        onSuccess: () => {
          formRef.current?.reset();
          setAdicionado(true);
        },
      },
    );
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      className="mt-6 flex flex-col gap-4 rounded-controle border border-linha bg-gelo-superficie p-4"
      aria-labelledby="titulo-novo-curriculo"
    >
      <h3 id="titulo-novo-curriculo" className="text-texto-destaque font-semibold text-tinta">
        Adicionar currículo
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="curriculo-tipo"
          label="Tipo"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as CurriculumKind);
            setErroCampo(null);
          }}
        >
          {CURRICULUM_KINDS.map((k) => (
            <option key={k} value={k}>
              {CURRICULUM_KIND_LABEL[k]}
            </option>
          ))}
        </SelectField>
        <TextField
          id="curriculo-rotulo"
          name="rotulo"
          label="Descrição (opcional)"
          maxLength={80}
          placeholder="Ex.: versão em inglês"
        />
      </div>
      <RadioGroup<'link' | 'pdf'>
        nome="curriculo-forma"
        legenda="Como adicionar"
        horizontal
        valor={forma}
        onChange={(v) => {
          setForma(v);
          setErroCampo(null);
        }}
        opcoes={[
          { valor: 'link', rotulo: 'Por link' },
          { valor: 'pdf', rotulo: 'Por arquivo PDF' },
        ]}
      />
      {forma === 'link' ? (
        <TextField
          id="curriculo-link"
          name="link"
          label="Link"
          type="url"
          inputMode="url"
          spellCheck={false}
          hint={DICA_LINK[kind]}
          error={erroCampo ?? undefined}
        />
      ) : (
        <TextField
          id="curriculo-arquivo"
          name="arquivo"
          label="Arquivo PDF"
          type="file"
          accept="application/pdf,.pdf"
          hint="Até 5 MB."
          error={erroCampo ?? undefined}
        />
      )}
      {adicionar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(adicionar.error, 'Não foi possível adicionar. Tente de novo.')}
        </Aviso>
      ) : null}
      {adicionado ? <Aviso tom="sucesso">Currículo adicionado ao perfil.</Aviso> : null}
      <div>
        <Button
          type="submit"
          variante="secundario"
          icone={<Plus size={16} />}
          carregando={adicionar.isPending}
        >
          Adicionar currículo
        </Button>
      </div>
    </form>
  );
}
