// Página de componentes (/_design): só existe em desenvolvimento (import.meta.env.DEV).
// Mostra tokens com o contraste de cada par, a escala tipográfica, todos os componentes em
// todos os estados e a GradeDePrazos com todas as situações.

import { parse, wcagContrast } from 'culori';
import { useState, type ReactNode } from 'react';
import {
  Avatar,
  Aviso,
  BarraProgresso,
  Button,
  Carregando,
  Checkbox,
  CountBadge,
  DataTable,
  Data,
  Dialog,
  EmptyState,
  ErrorState,
  ErrorSummary,
  FilterBar,
  GradeDePrazos,
  IconButton,
  LevelTag,
  LiveStatus,
  Logo,
  Menu,
  MetricTile,
  PageHeader,
  Pagination,
  Panel,
  RadioGroup,
  ResourceList,
  ResourceRow,
  Section,
  SelectField,
  Sheet,
  StatusTag,
  Switch,
  Tabs,
  TextAreaField,
  TextField,
  useToast,
} from '../../components';
import { ArrowRight, PencilSimpleLine, X } from '../../components/icones';
import type { PrazoGrade } from '../../components/logicaDaGrade';
import { ErroDoApp } from '../../lib/db';

const CORES = [
  'gelo',
  'gelo-superficie',
  'gelo-2',
  'gelo-3',
  'linha',
  'linha-forte',
  'petroleo',
  'petroleo-escuro',
  'petroleo-hover',
  'tinta',
  'tinta-suave',
  'petroleo-link',
  'petroleo-tint',
  'sobre-petroleo',
  'sobre-petroleo-suave',
  'pessego',
  'pessego-tint',
  'aguardando-tint',
  'aguardando-texto',
  'aguardando-solido',
  'ajuste-tint',
  'ajuste-texto',
  'ajuste-solido',
  'atrasado-tint',
  'atrasado-texto',
  'atrasado-solido',
  'desvio-tint',
  'desvio-texto',
  'desvio-solido',
];

const PARES: [string, string, number][] = [
  ['tinta', 'gelo', 4.5],
  ['tinta-suave', 'gelo', 4.5],
  ['petroleo-link', 'gelo', 4.5],
  ['sobre-petroleo', 'faixa', 4.5],
  ['sobre-petroleo-suave', 'faixa', 4.5],
  ['sobre-petroleo-suave', 'faixa-escura', 4.5],
  ['sobre-acao', 'petroleo', 4.5],
  ['sobre-pessego', 'pessego', 4.5],
  ['tinta', 'pessego-tint', 4.5],
  ['petroleo-link', 'petroleo-tint', 4.5],
  ['aguardando-texto', 'aguardando-tint', 4.5],
  ['ajuste-texto', 'ajuste-tint', 4.5],
  ['atrasado-texto', 'atrasado-tint', 4.5],
  ['desvio-texto', 'desvio-tint', 4.5],
  ['linha-forte', 'gelo', 3],
  ['foco', 'gelo', 3],
  ['pessego', 'faixa-escura', 3],
];

function valorDoToken(nome: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim();
}

function contraste(a: string, b: string): number | null {
  const ca = parse(valorDoToken(a));
  const cb = parse(valorDoToken(b));
  return ca && cb ? wcagContrast(ca, cb) : null;
}

function hojeMenos(dias: number) {
  const d = new Date('2026-12-02T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Um plano de 26 semanas com todas as situações. */
const PRAZOS_EXEMPLO: PrazoGrade[] = Array.from({ length: 26 }, (_, i) => {
  const inicio = hojeMenos(7 * (18 - i) + 2);
  const d = new Date(`${inicio}T12:00:00Z`);
  const mais = (n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const status =
    i < 12
      ? 'VALIDATED'
      : i === 12
        ? 'SCOPE_ALERT'
        : i === 13
          ? 'NEEDS_ADJUSTMENT'
          : i === 14
            ? 'VALIDATED'
            : i === 15
              ? 'SUBMITTED'
              : null;
  return {
    slot_id: `d${i}`,
    period_start: inicio,
    period_end: mais(6),
    due_date: mais(4),
    report_status: status,
  };
});

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Section titulo={titulo}>
      <div className="flex flex-col gap-4">{children}</div>
    </Section>
  );
}

function Linha({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

export function DesignPage() {
  const [tema, setTema] = useState<'claro' | 'escuro'>(() =>
    document.documentElement.getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro',
  );
  const [dialogo, setDialogo] = useState(false);
  const [folha, setFolha] = useState(false);
  const [aba, setAba] = useState('membros');
  const [switchLigado, setSwitch] = useState(true);
  const [radio, setRadio] = useState<'semanal' | 'quinzenal'>('semanal');
  const [busca, setBusca] = useState('');
  const [nivel, setNivel] = useState('MESTRADO');
  const [desloc, setDesloc] = useState(0);
  const toast = useToast();

  const alternarTema = () => {
    const novo = tema === 'escuro' ? 'claro' : 'escuro';
    document.documentElement.setAttribute('data-tema', novo);
    setTema(novo);
  };

  return (
    <main id="conteudo" className="flex-1">
      <PageHeader
        titulo="Sistema de design"
        contexto="Tokens, tipografia e componentes da Fase 1D. Página só de desenvolvimento."
        trilha={[{ rotulo: 'Início', para: '/' }, { rotulo: 'Sistema de design' }]}
        acoes={
          <>
            <Button variante="vez">Ação “sua vez”</Button>
            <Button variante="secundario" sobreFaixa onClick={alternarTema}>
              Alternar tema
            </Button>
          </>
        }
      />
      <div className="mx-auto max-w-[1200px] px-4 pb-24 lg:px-8">
        <Bloco titulo="Cores">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {CORES.map((c) => (
              <div key={c} className="flex flex-col gap-1">
                <span
                  className="h-12 rounded-selo border border-linha"
                  style={{ background: `var(--${c})` }}
                />
                <span className="text-texto-meta font-medium">{c}</span>
                <span className="dado text-texto-meta text-tinta-suave">{valorDoToken(c)}</span>
              </div>
            ))}
          </div>
        </Bloco>

        <Bloco titulo="Pares de contraste">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PARES.map(([f, b, min]) => {
              const r = contraste(f, b);
              return (
                <div
                  key={`${f}-${b}`}
                  className="flex items-center justify-between rounded-selo border border-linha px-3 py-2"
                  style={{ background: `var(--${b})`, color: `var(--${f})` }}
                >
                  <span className="text-texto-pequeno">
                    {f} / {b}
                  </span>
                  <span className="dado text-texto-meta">
                    {r ? r.toFixed(2).replace('.', ',') : '—'}:1 {r && r >= min ? '≥' : '<'}{' '}
                    {String(min).replace('.', ',')}
                  </span>
                </div>
              );
            })}
          </div>
        </Bloco>

        <Bloco titulo="Tipografia">
          <p className="titulo-pagina">Título de página em Plex Serif</p>
          <p className="text-titulo-secao font-semibold">Título de seção (20/28, Sans 600)</p>
          <p className="text-texto-destaque">Texto destaque (18/26)</p>
          <p className="medida text-texto">
            Texto corrido (16/24) com no máximo 68 caracteres por linha: o bolsista escreve o
            relatório no celular e a coordenação revisa no computador.
          </p>
          <p className="text-texto-pequeno text-tinta-suave">Texto pequeno (14/20)</p>
          <p className="text-texto-meta text-tinta-suave">Texto meta (13/18)</p>
          <p className="dado text-numero-grande font-medium">87,5%</p>
          <p className="text-texto-pequeno">
            Dados em Mono tabular: <Data valor="2026-11-12" /> ·{' '}
            <span className="dado">PERF-02</span> · <span className="dado">2 min 20 s</span>
          </p>
        </Bloco>

        <Bloco titulo="Botões">
          <Linha>
            <Button variante="vez">Escrever relatório</Button>
            <Button>Validar relatório</Button>
            <Button variante="secundario">Pedir ajuste</Button>
            <Button variante="discreto">Ver plano</Button>
            <Button variante="perigo">Pedir exclusão da conta</Button>
          </Linha>
          <Linha>
            <Button icone={<PencilSimpleLine size={16} />}>Com ícone</Button>
            <Button carregando>Enviando relatório</Button>
            <Button disabled>Desativado</Button>
            <span className="text-texto-meta text-tinta-suave">Escreva o que fez para enviar.</span>
            <Button className="outline-2 outline-offset-2 outline-foco">Foco (simulado)</Button>
            <IconButton rotulo="Fechar" icone={<X size={20} />} />
          </Linha>
        </Bloco>

        <Bloco titulo="Campos">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="d-nome"
              label="Nome completo"
              autoComplete="name"
              hint="Como aparece no Lattes."
            />
            <TextField
              id="d-erro"
              label="E-mail"
              error="Informe um e-mail válido, como nome@universidade.example."
              defaultValue="ana@"
            />
            <SelectField id="d-sel" label="Nível acadêmico" defaultValue="IC">
              <option value="IC">Iniciação científica</option>
              <option value="MESTRADO">Mestrado</option>
            </SelectField>
            <TextField
              id="d-des"
              label="Projeto"
              disabled
              defaultValue="PERF-02 · Perfuração direcional"
            />
            <TextAreaField id="d-texto" label="O que fiz" hint="0/2000 caracteres" />
            <div className="flex flex-col">
              <Checkbox id="d-check" label="Li e aceito os Termos de uso" defaultChecked />
              <Checkbox
                id="d-check2"
                label="Exigir imagem em todo relatório"
                error="Marque para continuar."
              />
              <Switch
                id="d-switch"
                label="Aprovação automática"
                hint="Quem entrar pelo convite já fica ativo."
                ligado={switchLigado}
                onChange={setSwitch}
              />
              <RadioGroup
                nome="d-freq"
                legenda="Frequência"
                horizontal
                valor={radio}
                onChange={setRadio}
                opcoes={[
                  { valor: 'semanal', rotulo: 'Semanal' },
                  { valor: 'quinzenal', rotulo: 'Quinzenal' },
                ]}
              />
            </div>
          </div>
          <ErrorSummary erros={[{ campoId: 'd-erro', mensagem: 'Informe um e-mail válido.' }]} />
        </Bloco>

        <Bloco titulo="Status, nível e contadores">
          <Linha>
            <StatusTag prazo="validado" />
            <StatusTag prazo="enviado" />
            <StatusTag prazo="ajuste" />
            <StatusTag prazo="atrasado" />
            <StatusTag prazo="desvio" />
            <StatusTag prazo="aberto" />
            <StatusTag prazo="futuro" />
          </Linha>
          <Linha>
            <StatusTag plano="DRAFT" />
            <StatusTag plano="SUBMITTED" />
            <StatusTag plano="NEEDS_REVISION" />
            <StatusTag plano="APPROVED" />
            <StatusTag plano="SUSPENDED" />
            <StatusTag plano="CANCELLED" />
            <LevelTag level="MESTRADO" />
            <CountBadge valor={21} tom="navegacao" rotulo="21 relatórios aguardando" />
            <CountBadge valor={4} />
            <Avatar nome="Helena Duarte Vasconcelos" />
            <Avatar nome="Ana Clara Ribeiro Lobato" tom="petroleo" tamanho="pequeno" />
          </Linha>
        </Bloco>

        <Bloco titulo="Grade de prazos">
          <GradeDePrazos
            prazos={PRAZOS_EXEMPLO}
            hoje="2026-12-02"
            linkPara={(p) => `/_design#${p.slot_id}`}
          />
          <div className="flex flex-wrap gap-10">
            <GradeDePrazos prazos={PRAZOS_EXEMPLO} hoje="2026-12-02" variante="compacta" />
            <div className="rounded-painel bg-faixa-escura p-4">
              <GradeDePrazos prazos={PRAZOS_EXEMPLO} hoje="2026-12-02" variante="decorativa" />
            </div>
          </div>
          <Linha>
            <span className="rounded-painel bg-faixa p-3">
              <Logo />
            </span>
            <Logo sobre="gelo" />
            <Logo sobre="gelo" soIcone tamanho={32} />
          </Linha>
        </Bloco>

        <Bloco titulo="Avisos e estados">
          <Aviso tom="info">O convite vale por 14 dias.</Aviso>
          <Aviso tom="sucesso">Relatório enviado com sucesso.</Aviso>
          <Aviso tom="atencao" titulo="Ajuste pedido">
            Inclua o gráfico de sensibilidade.
          </Aviso>
          <ErrorState
            titulo="Não foi possível carregar a fila."
            erro={new TypeError('Failed to fetch')}
            onRetry={() => undefined}
          />
          <ErrorState
            compacto
            titulo="Não foi possível gerar o convite."
            erro={new ErroDoApp('Só a coordenação pode gerar convites.', { paraUsuario: true })}
          />
          <EmptyState
            titulo="Nenhum relatório na fila."
            descricao="Quando alguém enviar um relatório dos planos que você acompanha, ele aparece aqui."
            acao={<Button variante="secundario">Ver planos acompanhados</Button>}
          />
          <Carregando />
          <Linha>
            <LiveStatus estado="salvando" />
            <LiveStatus estado="salvo" salvoEm={new Date('2026-12-02T14:32:00-03:00')} />
            <LiveStatus estado="local" />
            <LiveStatus estado="erro" />
          </Linha>
          <BarraProgresso valor={64} label="Implementação do modelo" mostrarValor />
        </Bloco>

        <Bloco titulo="Listas e tabelas">
          <FilterBar
            busca={{
              id: 'd-busca',
              rotulo: 'Buscar pessoa',
              placeholder: 'Nome',
              valor: busca,
              onChange: setBusca,
            }}
            filtros={[
              {
                id: 'd-nivel',
                rotulo: 'Nível',
                todos: 'Todos os níveis',
                valor: nivel,
                onChange: setNivel,
                opcoes: [
                  { valor: 'IC', rotulo: 'Iniciação científica' },
                  { valor: 'MESTRADO', rotulo: 'Mestrado' },
                ],
              },
            ]}
          />
          <ResourceList rotulo="Relatórios aguardando revisão">
            <ResourceRow
              para="/_design"
              destaque
              titulo="Tiago Henrique Corrêa"
              aoLadoDoTitulo={<LevelTag level="MESTRADO" />}
              contexto="PERF-02 · Modelagem do torque e arraste em poços de longo afastamento"
              meta={<span className="dado">16–22 nov.</span>}
              status={<StatusTag prazo="enviado" />}
            />
            <ResourceRow
              para="/_design"
              titulo="Yasmin Rocha Brandão"
              aoLadoDoTitulo={<LevelTag level="IC" />}
              contexto="HIDRA-04 · Janela operacional de peso de lama"
              meta={<span className="dado">16–22 nov.</span>}
              status={<StatusTag prazo="atrasado" />}
            />
          </ResourceList>
          <Pagination total={132} limite={50} deslocamento={desloc} onMudar={setDesloc} />
          <DataTable
            legenda="Entregas por nível"
            chave={(l) => l.nivel}
            linhas={[
              { nivel: 'Iniciação científica', esperados: 92, pct: '87,0%' },
              { nivel: 'Mestrado', esperados: 32, pct: '81,3%' },
            ]}
            colunas={[
              { chave: 'n', titulo: 'Nível', principal: true, render: (l) => l.nivel },
              { chave: 'e', titulo: 'Esperados', numerico: true, render: (l) => l.esperados },
              { chave: 'p', titulo: 'No prazo', numerico: true, render: (l) => l.pct },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricTile
              rotulo="Entregues no prazo"
              valor="87,5%"
              meta="meta ≥ 80%"
              atingiu
              n={132}
            />
            <MetricTile
              rotulo="Tempo de preenchimento"
              valor="3 min 41 s"
              meta="meta ≤ 180 s"
              atingiu={false}
              n={118}
            />
          </div>
        </Bloco>

        <Bloco titulo="Navegação e camadas">
          <Tabs
            rotulo="Projeto"
            idBase="d-tabs"
            ativa={aba}
            onMudar={setAba}
            abas={[
              { id: 'membros', rotulo: 'Membros' },
              { id: 'orientacoes', rotulo: 'Orientações' },
              { id: 'convites', rotulo: 'Convites' },
            ]}
          >
            <p className="text-texto-pequeno text-tinta-suave">Conteúdo da aba {aba}.</p>
          </Tabs>
          <Linha>
            <Button variante="secundario" onClick={() => setDialogo(true)}>
              Abrir diálogo
            </Button>
            <Button variante="secundario" onClick={() => setFolha(true)}>
              Abrir folha
            </Button>
            <Button variante="secundario" onClick={() => toast.mostrar('Link copiado.')}>
              Mostrar aviso
            </Button>
            <Menu
              rotulo="Ações do membro"
              conteudoDoBotao={<span className="px-2">Ações</span>}
              classeBotao="inline-flex min-h-11 items-center rounded-controle border border-linha-forte px-2"
              posicao="abaixo-inicio"
              itens={[
                { rotulo: 'Tornar supervisor', icone: <ArrowRight size={16} /> },
                { tipo: 'separador' },
                { rotulo: 'Remover do projeto', perigo: true },
              ]}
            />
          </Linha>
          <Panel tom="vez">Painel "sua vez" (pessego-tint)</Panel>
        </Bloco>
      </div>
      <Dialog
        aberto={dialogo}
        onFechar={() => setDialogo(false)}
        titulo="Adicionar projeto"
        rodape={
          <>
            <Button variante="secundario" onClick={() => setDialogo(false)}>
              Cancelar
            </Button>
            <Button>Adicionar projeto</Button>
          </>
        }
      >
        <TextField id="d-codigo" label="Código" />
      </Dialog>
      <Sheet aberto={folha} onFechar={() => setFolha(false)} titulo="Mais">
        <p className="text-texto-pequeno">Conteúdo da folha.</p>
      </Sheet>
    </main>
  );
}
