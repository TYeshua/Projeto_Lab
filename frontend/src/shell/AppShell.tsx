import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link, matchPath, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button, CountBadge, Logo, Menu, Sheet, type ItemMenu } from '../components';
import {
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretDown,
  ChatCircleText,
  Desktop,
  DotsThree,
  Moon,
  Scales,
  SignOut,
  Sun,
  UserCircle,
} from '../components/icones';
import { dica } from '../components/dica';
import { useClasseDeTela } from '../components/useClasseDeTela';
import { useIndicador } from '../components/useIndicador';
import { animar, EASE_SAIDA } from '../lib/movimento';
import { rotuloDoPerfil, sairDaDemonstracao, type PerfilDemo } from '../demo/modoDemo';
import { perfilDaDemonstracao } from '../lib/supabase';
import { useTecladoAberto } from '../components/useTecladoAberto';
import { displayName, useAuth } from '../features/auth/AuthContext';
import { PerguntarAIA } from '../features/assistente/PerguntarAIA';
import { FeedbackDialog } from '../features/feedback/FeedbackDialog';
import { useMyMemberships } from '../features/lab/labApi';
import { AvatarDaPessoa } from '../features/profile/AvatarDaPessoa';
import { useIdentidadeDoLab } from '../features/lab/identidade/identidadeApi';
import { useMinhaAparencia, useSalvarAparencia } from '../features/aparencia/aparenciaApi';
import { PaletaAplicada } from '../features/aparencia/PaletaAplicada';
import { BarraDoModoTeste } from '../features/modoTeste/VerComo';
import { LogoDoLab } from '../features/lab/identidade/MarcaDoLab';
import { useMyProfile } from '../features/profile/profileApi';
import { academicLevelLabel } from '../lib/academicLevel';
import { ROTULO_TEMA, useTema, type PreferenciaTema } from '../lib/tema';
import type { Laboratory } from '../types/domain';
import { escolherEscopo, TODOS, useEscopoDeLab, type LabDaPessoa } from './escopoDeLab';
import { IconeNav } from './IconeNav';
import {
  destinosDaBarraInferior,
  guardarLabEmFoco,
  montarSecoes,
  useLabEmFoco,
  usePapeis,
  type ItemNav,
  type SecaoNav,
} from './navegacao';

// ------------------------------------------------------------ barra recolhida

const CHAVE_RECOLHIDA = 'lab-manager:barra-recolhida';
const ouvintes = new Set<() => void>();
function lerRecolhida(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_RECOLHIDA) === '1';
  } catch {
    return false;
  }
}
function definirRecolhida(v: boolean) {
  try {
    window.localStorage.setItem(CHAVE_RECOLHIDA, v ? '1' : '0');
  } catch {
    // Sem armazenamento: vale até recarregar.
  }
  ouvintes.forEach((f) => f());
}
function useRecolhida(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    lerRecolhida,
    () => false,
  );
  return [v, definirRecolhida];
}

// ------------------------------------------------------------ conta

function useConta() {
  const { user, signOut } = useAuth();
  const perfil = useMyProfile();
  const navegar = useNavigate();
  const [tema, setTema] = useTema();
  // Fase 2B (H7): o tema escolhido no menu também fica no perfil (vale nos outros aparelhos).
  const aparencia = useMinhaAparencia();
  const salvarAparencia = useSalvarAparencia();
  const nome = perfil.data?.full_name?.trim() || displayName(user);
  const nivel = perfil.data?.academic_level ? academicLevelLabel(perfil.data.academic_level) : null;
  const sair = () => {
    void signOut().then(() => navegar('/entrar', { replace: true, state: null }));
  };
  const itensTema: ItemMenu[] = (['claro', 'escuro', 'sistema'] as PreferenciaTema[]).map((t) => ({
    tipo: 'radio' as const,
    rotulo: ROTULO_TEMA[t],
    marcado: tema === t,
    aoEscolher: () => {
      setTema(t);
      if (aparencia.data) salvarAparencia.mutate({ palette: aparencia.data.palette, theme: t });
    },
  }));
  const itens: ItemMenu[] = [
    { rotulo: 'Meu perfil', para: '/perfil', icone: <UserCircle size={18} /> },
    { tipo: 'grupo', rotulo: 'Tema' },
    ...itensTema,
    { tipo: 'separador' },
    { rotulo: 'Termos e privacidade', para: '/termos', icone: <Scales size={18} /> },
    { rotulo: 'Sair', aoEscolher: sair, icone: <SignOut size={18} /> },
  ];
  return {
    nome,
    nivel,
    itens,
    tema,
    setTema,
    sair,
    userId: user?.id ?? null,
    fotoEm: perfil.data?.avatar_updated_at ?? null,
  };
}

// ------------------------------------------------------------ itens

/**
 * O link ativo dentro de `caixa`. Com links aninhados ativos ao mesmo tempo (/lab/x e
 * /lab/x/projetos), vale o mais específico.
 */
function linkAtivo(caixa: RefObject<HTMLElement | null>): HTMLElement | null {
  const ativos = [
    ...(caixa.current?.querySelectorAll<HTMLElement>('a[aria-current="page"]') ?? []),
  ];
  return (
    ativos.sort(
      (a, b) => (b.getAttribute('href')?.length ?? 0) - (a.getAttribute('href')?.length ?? 0),
    )[0] ?? null
  );
}

/**
 * Fundo e traço pêssego do item ativo, um só para a navegação inteira: ao trocar de página
 * ele desliza do item antigo para o novo (o trilho de destaque do BranchedMenu).
 */
function DestaqueDaNavegacao({
  caixa,
  deps,
  recuo = 'before:top-2 before:bottom-2',
}: {
  caixa: RefObject<HTMLElement | null>;
  deps: unknown[];
  recuo?: string;
}) {
  const destaque = useIndicador<HTMLSpanElement>(caixa, () => linkAtivo(caixa), 'bloco', deps);
  return (
    <span
      ref={destaque}
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 left-0 rounded-controle bg-sobre-petroleo/10 opacity-0 transition-[transform,width,height] duration-[var(--duracao-lenta)] ease-movimento before:absolute before:left-0 before:w-[3px] before:rounded-pilula before:bg-pessego ${recuo}`}
    />
  );
}

function ItemDaBarra({ item, recolhida }: { item: ItemNav; recolhida: boolean }) {
  return (
    <li>
      <NavLink
        to={item.para}
        end={item.exato}
        aria-label={recolhida ? item.rotulo : undefined}
        {...(recolhida ? dica(item.rotulo) : {})}
        className={({ isActive }) =>
          `relative flex min-h-11 items-center gap-3 rounded-controle text-texto-pequeno transition-[color,background-color,scale] duration-[var(--duracao-rapida)] ease-saida active:scale-[0.98] focus-visible:outline-pessego ${
            recolhida ? 'justify-center px-0' : 'px-3'
          } ${
            isActive
              ? 'font-semibold text-sobre-petroleo'
              : 'font-medium text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo'
          }`
        }
      >
        <IconeNav nome={item.icone} />
        {recolhida ? null : <span className="flex-1 truncate">{item.rotulo}</span>}
        {item.contador ? (
          recolhida ? (
            <span className="absolute top-1.5 right-2 size-2 rounded-pilula bg-pessego">
              <span className="sr-only">{item.rotuloContador}</span>
            </span>
          ) : (
            <CountBadge valor={item.contador} tom="navegacao" rotulo={item.rotuloContador} />
          )
        ) : null}
      </NavLink>
    </li>
  );
}

function SeletorDeLab({ labs, atual }: { labs: Laboratory[]; atual: Laboratory }) {
  const navegar = useNavigate();
  return (
    <div className="relative mb-1 px-1">
      <label htmlFor="lab-em-foco" className="sr-only">
        Laboratório em foco
      </label>
      <select
        id="lab-em-foco"
        value={atual.id}
        onChange={(e) => {
          guardarLabEmFoco(e.target.value);
          navegar(`/lab/${e.target.value}`);
        }}
        className="min-h-11 w-full cursor-pointer appearance-none truncate rounded-controle border border-sobre-petroleo-suave/40 bg-faixa-escura py-2 pr-8 pl-3 text-texto-pequeno text-sobre-petroleo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pessego"
      >
        {labs.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <CaretDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sobre-petroleo-suave"
      />
    </div>
  );
}

/**
 * Fase 2B (H2): escopo no topo da navegação: "Todos os laboratórios" ou um deles, com o papel da
 * pessoa em cada um. O Início mostra só o escopo escolhido. Lembrado no aparelho.
 */
function SeletorDeEscopo({
  meusLabs,
  claro = false,
}: {
  meusLabs: LabDaPessoa[];
  claro?: boolean;
}) {
  const escopo = useEscopoDeLab(meusLabs);
  const coordenados = usePapeis().labs;
  // Fase 2B (H6): o logo do laboratório escolhido, ao lado do nome.
  const identidade = useIdentidadeDoLab(escopo !== TODOS ? escopo : null);
  const logo = escopo !== TODOS && identidade.data ? identidade.data : null;
  if (meusLabs.length < 2) return null;
  return (
    <div className="relative">
      <label
        htmlFor={claro ? 'escopo-de-lab-folha' : 'escopo-de-lab'}
        className={claro ? 'mb-1 block text-texto-meta text-tinta-suave' : 'sr-only'}
      >
        Laboratório
      </label>
      <select
        id={claro ? 'escopo-de-lab-folha' : 'escopo-de-lab'}
        value={escopo}
        onChange={(e) => {
          escolherEscopo(e.target.value);
          if (coordenados.some((l) => l.id === e.target.value)) guardarLabEmFoco(e.target.value);
        }}
        className={`${
          claro
            ? 'min-h-12 w-full cursor-pointer appearance-none truncate rounded-controle border border-linha bg-gelo-superficie py-2 pr-8 text-texto text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'
            : 'min-h-11 w-full cursor-pointer appearance-none truncate rounded-controle border border-sobre-petroleo-suave/40 bg-faixa-escura py-2 pr-8 text-texto-pequeno text-sobre-petroleo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pessego'
        } ${logo ? 'pl-10' : 'pl-3'}`}
      >
        <option value={TODOS}>Todos os laboratórios</option>
        {meusLabs.map((l) => (
          <option key={l.id} value={l.id}>
            {l.nome} · {l.papeis.join(', ')}
          </option>
        ))}
      </select>
      {logo ? (
        <span
          className={`pointer-events-none absolute left-2 inline-flex ${claro ? 'bottom-3' : 'top-1/2 -translate-y-1/2'}`}
        >
          <LogoDoLab lab={logo} tamanho="mini" />
        </span>
      ) : null}
      <CaretDown
        size={14}
        aria-hidden="true"
        className={`pointer-events-none absolute right-3 ${claro ? 'bottom-4 text-tinta-suave' : 'top-1/2 -translate-y-1/2 text-sobre-petroleo-suave'}`}
      />
    </div>
  );
}

function ListaDeSecoes({
  secoes,
  recolhida,
  labs,
  labEmFoco,
}: {
  secoes: SecaoNav[];
  recolhida: boolean;
  labs: Laboratory[];
  labEmFoco: Laboratory | null;
}) {
  return (
    <div className="flex flex-col gap-5">
      {secoes.map((s) => (
        <div key={s.id}>
          {s.titulo ? (
            <h2
              className={
                recolhida
                  ? 'sr-only'
                  : 'mb-1 px-3 text-texto-meta font-medium text-sobre-petroleo-suave/80'
              }
            >
              {s.titulo}
            </h2>
          ) : null}
          {s.id === 'laboratorio' && labs.length > 1 && labEmFoco && !recolhida ? (
            <SeletorDeLab labs={labs} atual={labEmFoco} />
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {s.itens.map((i) => (
              <ItemDaBarra key={i.id} item={i} recolhida={recolhida} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------ barra lateral (desktop)

function BarraLateral({ onOpiniao }: { onOpiniao: () => void }) {
  const papeis = usePapeis();
  const labEmFoco = useLabEmFoco(papeis.labs);
  const secoes = montarSecoes(papeis, labEmFoco);
  const [recolhida, setRecolhida] = useRecolhida();
  const conta = useConta();
  const { pathname } = useLocation();
  const navegacao = useRef<HTMLElement>(null);

  return (
    <aside
      aria-label="Barra lateral"
      className={`sticky top-0 flex h-dvh shrink-0 flex-col border-r border-faixa-borda bg-faixa-escura pl-[var(--sa-esquerda)] text-sobre-petroleo ${
        recolhida ? 'w-16' : 'w-62'
      }`}
    >
      <div
        className={`flex h-16 items-center ${recolhida ? 'justify-center' : 'justify-between pr-2 pl-4'}`}
      >
        <Link
          to="/"
          aria-label="lab-manager, ir para o início"
          className="rounded-controle p-1 focus-visible:outline-pessego"
        >
          <Logo soIcone={recolhida} />
        </Link>
        {recolhida ? null : (
          <button
            type="button"
            onClick={() => setRecolhida(true)}
            aria-label="Recolher a barra lateral"
            {...dica('Recolher a barra lateral', 'baixo')}
            className="inline-flex size-11 items-center justify-center rounded-controle text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego"
          >
            <CaretDoubleLeft size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {recolhida ? (
        <div className="flex justify-center pb-2">
          <button
            type="button"
            onClick={() => setRecolhida(false)}
            aria-label="Expandir a barra lateral"
            {...dica('Expandir a barra lateral')}
            className="inline-flex size-11 items-center justify-center rounded-controle text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego"
          >
            <CaretDoubleRight size={18} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {/* Só com dois ou mais laboratórios: sem o seletor, nada ocupa espaço no topo. */}
      {recolhida || papeis.meusLabs.length < 2 ? null : (
        <div className="px-3 pb-2">
          <SeletorDeEscopo meusLabs={papeis.meusLabs} />
        </div>
      )}
      <nav
        ref={navegacao}
        aria-label="Navegação principal"
        className={`relative min-h-0 flex-1 overflow-y-auto py-2 ${recolhida ? 'px-2' : 'px-3'}`}
      >
        <DestaqueDaNavegacao caixa={navegacao} deps={[pathname, recolhida, secoes.length]} />
        <ListaDeSecoes
          secoes={secoes}
          recolhida={recolhida}
          labs={papeis.labs}
          labEmFoco={labEmFoco}
        />
      </nav>
      <div
        className={`flex flex-col gap-1 border-t border-faixa-borda py-3 ${recolhida ? 'items-center px-2' : 'px-3'}`}
      >
        <button
          type="button"
          onClick={onOpiniao}
          aria-label={recolhida ? 'Dar opinião' : undefined}
          {...(recolhida ? dica('Dar opinião') : {})}
          className={`flex min-h-11 items-center gap-3 rounded-controle text-texto-pequeno font-medium text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego ${
            recolhida ? 'w-11 justify-center' : 'px-3'
          }`}
        >
          <ChatCircleText size={20} aria-hidden="true" />
          {recolhida ? null : 'Dar opinião'}
        </button>
        <Menu
          rotulo="Menu da conta"
          nomeNoConteudo
          posicao="acima-inicio"
          itens={conta.itens}
          classeBotao={`flex min-h-12 w-full items-center gap-3 rounded-controle text-left hover:bg-sobre-petroleo/5 focus-visible:outline-pessego ${
            recolhida ? 'justify-center px-0' : 'px-2'
          }`}
          conteudoDoBotao={
            <>
              <span className="sr-only">Menu da conta</span>
              <AvatarDaPessoa
                userId={conta.userId}
                fotoEm={conta.fotoEm}
                nome={conta.nome}
                tom="petroleo"
              />
              {recolhida ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-texto-pequeno font-medium text-sobre-petroleo">
                    {conta.nome}
                  </span>
                  {conta.nivel ? (
                    <span className="block truncate text-texto-meta text-sobre-petroleo-suave">
                      {conta.nivel}
                    </span>
                  ) : null}
                </span>
              )}
            </>
          }
        />
      </div>
    </aside>
  );
}

// ------------------------------------------------------------ folhas (celular e trilho)

function OpcaoDeTema({
  tema,
  atual,
  onEscolher,
}: {
  tema: PreferenciaTema;
  atual: PreferenciaTema;
  onEscolher: () => void;
}) {
  const Icone = tema === 'claro' ? Sun : tema === 'escuro' ? Moon : Desktop;
  return (
    <button
      type="button"
      aria-pressed={atual === tema}
      onClick={onEscolher}
      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-controle border text-texto-pequeno ${
        atual === tema
          ? 'border-petroleo bg-petroleo-tint font-semibold text-tinta'
          : 'border-linha-forte text-tinta'
      }`}
    >
      <Icone size={16} aria-hidden="true" />
      {ROTULO_TEMA[tema]}
    </button>
  );
}

function LinkDaFolha({ item, onIr }: { item: ItemNav; onIr: () => void }) {
  return (
    <li>
      <NavLink
        to={item.para}
        end={item.exato}
        onClick={onIr}
        className={({ isActive }) =>
          `flex min-h-12 items-center gap-3 rounded-controle px-3 text-texto ${
            isActive ? 'bg-pessego-tint font-semibold text-tinta' : 'text-tinta hover:bg-gelo-2'
          }`
        }
      >
        <span className="text-tinta-suave">
          <IconeNav nome={item.icone} />
        </span>
        <span className="flex-1">{item.rotulo}</span>
        {item.contador ? (
          <CountBadge valor={item.contador} tom="navegacao" rotulo={item.rotuloContador} />
        ) : null}
      </NavLink>
    </li>
  );
}

type Folha = 'mais' | 'conta' | 'labs' | null;

/** Destinos fixos (barra inferior ou trilho) e o resto, que vai para a folha "Mais". */
function useNavegacaoCompacta() {
  const papeis = usePapeis();
  const labEmFoco = useLabEmFoco(papeis.labs);
  const destinos = destinosDaBarraInferior(papeis, labEmFoco);
  const naBarra = new Set(destinos.map((d) => d.para));
  const secoes = montarSecoes(papeis, labEmFoco)
    .map((s) => ({ ...s, itens: s.itens.filter((i) => !naBarra.has(i.para)) }))
    .filter((s) => s.itens.length > 0);
  return { papeis, labEmFoco, destinos, secoes };
}

/** Folhas "Mais", conta e laboratório em foco, iguais no celular e no trilho. */
function FolhasDaNavegacao({
  folha,
  setFolha,
  onOpiniao,
}: {
  folha: Folha;
  setFolha: (f: Folha) => void;
  onOpiniao: () => void;
}) {
  const { papeis, labEmFoco, secoes } = useNavegacaoCompacta();
  const conta = useConta();
  const navegar = useNavigate();
  const fechar = () => setFolha(null);

  return (
    <>
      <Sheet aberto={folha === 'mais'} onFechar={fechar} titulo="Mais">
        <nav aria-label="Mais destinos" className="flex flex-col gap-4">
          <SeletorDeEscopo meusLabs={papeis.meusLabs} claro />
          {papeis.labs.length > 1 && labEmFoco ? (
            <button
              type="button"
              onClick={() => setFolha('labs')}
              className="flex min-h-12 items-center gap-3 rounded-controle border border-linha px-3 text-left text-texto text-tinta hover:bg-gelo-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-texto-meta text-tinta-suave">Laboratório em foco</span>
                <span className="block truncate font-medium">{labEmFoco.name}</span>
              </span>
              <CaretDown size={16} aria-hidden="true" className="shrink-0 text-tinta-suave" />
            </button>
          ) : null}
          {secoes.map((s) => (
            <div key={s.id}>
              {s.titulo ? (
                <h3 className="mb-1 px-3 text-texto-meta font-medium text-tinta-suave">
                  {s.titulo}
                </h3>
              ) : null}
              <ul className="flex flex-col">
                {s.itens.map((i) => (
                  <LinkDaFolha key={i.id} item={i} onIr={fechar} />
                ))}
              </ul>
            </div>
          ))}
          <Button
            variante="secundario"
            icone={<ChatCircleText size={18} />}
            onClick={() => {
              fechar();
              onOpiniao();
            }}
          >
            Dar opinião
          </Button>
        </nav>
      </Sheet>

      <Sheet
        aberto={folha === 'conta'}
        onFechar={fechar}
        titulo={conta.nome}
        descricao={conta.nivel ?? undefined}
      >
        <div className="flex flex-col gap-5">
          <ul className="flex flex-col">
            <LinkDaFolha
              item={{ id: 'perfil', rotulo: 'Meu perfil', para: '/perfil', icone: 'UserCircle' }}
              onIr={fechar}
            />
          </ul>
          <fieldset>
            <legend className="mb-2 text-texto-pequeno font-medium text-tinta">Tema</legend>
            <div className="flex gap-2">
              {(['claro', 'escuro', 'sistema'] as PreferenciaTema[]).map((t) => (
                <OpcaoDeTema
                  key={t}
                  tema={t}
                  atual={conta.tema}
                  onEscolher={() => conta.setTema(t)}
                />
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <Button
              variante="secundario"
              icone={<Scales size={18} />}
              onClick={() => {
                fechar();
                navegar('/termos');
              }}
            >
              Termos e privacidade
            </Button>
            <Button variante="secundario" icone={<SignOut size={18} />} onClick={conta.sair}>
              Sair
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet aberto={folha === 'labs'} onFechar={fechar} titulo="Laboratório em foco">
        <ul className="flex flex-col">
          {papeis.labs.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                aria-current={l.id === labEmFoco?.id ? 'true' : undefined}
                onClick={() => {
                  guardarLabEmFoco(l.id);
                  fechar();
                  navegar(`/lab/${l.id}`);
                }}
                className={`flex min-h-12 w-full items-center rounded-controle px-3 text-left text-texto ${
                  l.id === labEmFoco?.id ? 'bg-pessego-tint font-semibold' : 'hover:bg-gelo-2'
                }`}
              >
                {l.name}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/** Contador pêssego sobre o ícone (barra inferior e trilho). */
function ContadorNoIcone({ item }: { item: ItemNav }) {
  const selo = useRef<HTMLSpanElement>(null);
  const anterior = useRef(item.contador ?? 0);
  useEffect(() => {
    const valor = item.contador ?? 0;
    if (valor > anterior.current) {
      animar(
        selo.current,
        [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }],
        { duration: 360, easing: EASE_SAIDA },
      );
    }
    anterior.current = valor;
  }, [item.contador]);
  if (!item.contador) return null;
  return (
    <span
      ref={selo}
      className="dado absolute -top-1.5 -right-3 inline-flex min-w-5 items-center justify-center rounded-pilula bg-pessego px-1 text-texto-meta leading-4 text-sobre-pessego"
    >
      <span aria-hidden="true">{item.contador}</span>
      <span className="sr-only">{item.rotuloContador}</span>
    </span>
  );
}

// ------------------------------------------------------------ celular em pé (compacta)

/** O ícone dá um pulinho quando o destino é tocado (o "abrir app" do Dock). */
function pular(e: MouseEvent<HTMLElement>) {
  animar(
    e.currentTarget.querySelector('[data-icone]'),
    [
      { transform: 'translateY(0)' },
      { transform: 'translateY(-5px)', offset: 0.4, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
      { transform: 'translateY(0)' },
    ],
    { duration: 380, easing: EASE_SAIDA },
  );
}

function BarrasDoCelular({ onOpiniao, teclado }: { onOpiniao: () => void; teclado: boolean }) {
  const { labEmFoco, destinos, secoes } = useNavegacaoCompacta();
  // Notificações ficam à vista no topo (os robôs no celular só as achavam pela folha "Mais").
  const sino = secoes.flatMap((s) => s.itens).find((i) => i.id === 'notificacoes');
  const { pathname } = useLocation();
  const barra = useRef<HTMLUListElement>(null);
  // O traço pêssego do destino ativo desliza de um destino para o outro.
  const traco = useIndicador<HTMLLIElement>(barra, () => linkAtivo(barra), 'bloco', [
    pathname,
    destinos.length,
    teclado,
  ]);
  const conta = useConta();
  const [folha, setFolha] = useState<Folha>(null);
  const vinculos = useMyMemberships();
  const labDoVinculo = vinculos.data?.find((v) => v.status === 'ACTIVE')?.lab_name ?? null;

  return (
    <>
      {/* No app instalado (standalone) a barra soma a área segura do topo. */}
      <header className="sticky top-0 z-40 flex h-[calc(3rem+var(--sa-topo))] items-center gap-2 bg-faixa pt-[var(--sa-topo)] pr-[max(0.5rem,var(--sa-direita))] pl-[max(0.5rem,var(--sa-esquerda))] text-sobre-petroleo">
        <Link
          to="/"
          aria-label="lab-manager, ir para o início"
          className="rounded-controle p-2 focus-visible:outline-pessego"
        >
          <Logo soIcone />
        </Link>
        {labEmFoco ? (
          <button
            type="button"
            onClick={() => setFolha('labs')}
            aria-haspopup="dialog"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-controle px-2 text-left text-texto-pequeno font-medium focus-visible:outline-pessego"
          >
            <span className="sr-only">Laboratório em foco: </span>
            <span className="truncate">{labEmFoco.name}</span>
            <CaretDown
              size={14}
              aria-hidden="true"
              className="shrink-0 text-sobre-petroleo-suave"
            />
          </button>
        ) : labDoVinculo ? (
          <span className="min-w-0 flex-1 truncate px-2 text-texto-pequeno font-medium">
            {labDoVinculo}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {sino ? (
          <NavLink
            to={sino.para}
            aria-label={sino.contador ? `Notificações, ${sino.rotuloContador}` : 'Notificações'}
            className={({ isActive }) =>
              `relative inline-flex size-11 shrink-0 items-center justify-center rounded-pilula transition-[scale] duration-[var(--duracao-rapida)] ease-saida active:scale-90 focus-visible:outline-pessego ${
                isActive ? 'bg-sobre-petroleo/10' : ''
              }`
            }
          >
            <span className="relative" aria-hidden="true">
              <IconeNav nome={sino.icone} size={22} />
              <ContadorNoIcone item={sino} />
            </span>
          </NavLink>
        ) : null}
        <button
          type="button"
          onClick={() => setFolha('conta')}
          aria-haspopup="dialog"
          className="inline-flex size-11 items-center justify-center rounded-pilula focus-visible:outline-pessego"
        >
          <span className="sr-only">Menu da conta</span>
          <AvatarDaPessoa
            userId={conta.userId}
            fotoEm={conta.fotoEm}
            nome={conta.nome}
            tom="petroleo"
          />
        </button>
      </header>

      {/* Com o teclado virtual aberto a barra inferior some (seção 5.4 da Fase 1E). */}
      {teclado ? null : (
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-faixa-borda bg-faixa-escura pr-[var(--sa-direita)] pb-[var(--sa-base)] pl-[var(--sa-esquerda)]"
        >
          <ul ref={barra} className="relative flex h-14">
            <li
              ref={traco}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 opacity-0 transition-[transform,width] duration-[var(--duracao-lenta)] ease-movimento before:absolute before:top-0 before:left-1/2 before:h-0.5 before:w-10 before:-translate-x-1/2 before:rounded-pilula before:bg-pessego"
            />
            {destinos.map((d) => (
              <li key={d.id} className="flex-1">
                <NavLink
                  to={d.para}
                  end={d.exato}
                  onClick={pular}
                  className={({ isActive }) =>
                    `group relative flex h-full flex-col items-center justify-center gap-0.5 text-texto-meta focus-visible:-outline-offset-4 focus-visible:outline-pessego ${
                      isActive ? 'font-semibold text-sobre-petroleo' : 'text-sobre-petroleo-suave'
                    }`
                  }
                >
                  <span
                    data-icone=""
                    className="relative transition-[scale] duration-[var(--duracao-rapida)] ease-saida group-active:scale-90"
                  >
                    <IconeNav nome={d.icone} size={22} />
                    <ContadorNoIcone item={d} />
                  </span>
                  {d.rotulo}
                </NavLink>
              </li>
            ))}
            <li className="flex-1">
              <button
                type="button"
                onClick={(e) => {
                  pular(e);
                  setFolha('mais');
                }}
                aria-haspopup="dialog"
                className="group flex h-full w-full flex-col items-center justify-center gap-0.5 text-texto-meta text-sobre-petroleo-suave focus-visible:-outline-offset-4 focus-visible:outline-pessego"
              >
                <span
                  data-icone=""
                  className="transition-[scale] duration-[var(--duracao-rapida)] ease-saida group-active:scale-90"
                >
                  <DotsThree size={22} aria-hidden="true" />
                </span>
                Mais
              </button>
            </li>
          </ul>
        </nav>
      )}

      <FolhasDaNavegacao folha={folha} setFolha={setFolha} onOpiniao={onOpiniao} />
    </>
  );
}

// ------------------------------------------------------------ trilho (média e altura baixa)

/**
 * Trilho lateral (seção 5.2 da Fase 1E): os destinos da barra inferior com ícone de 24 px e
 * rótulo curto, "Mais" com o resto, e no pé "Dar opinião" e a conta. 80 px na classe média e
 * 72 px na altura baixa, mais a área segura do lado esquerdo. Setas para cima e para baixo
 * percorrem os itens; o Tab entra e sai do trilho num único ponto.
 */
/** Rótulos longos quebram em duas linhas no trilho, com hífen marcado onde cabe. */
const QUEBRAS_NO_TRILHO: Record<string, string> = {
  Laboratório: 'Labora­tório',
  Orientandos: 'Orien­tandos',
};
function rotuloNoTrilho(rotulo: string): string {
  return QUEBRAS_NO_TRILHO[rotulo] ?? rotulo;
}

function Trilho({ baixa, onOpiniao }: { baixa: boolean; onOpiniao: () => void }) {
  const { destinos } = useNavegacaoCompacta();
  const conta = useConta();
  const { pathname } = useLocation();
  const [folha, setFolha] = useState<Folha>(null);
  const ativo = destinos.findIndex((d) =>
    d.exato ? pathname === d.para : pathname === d.para || pathname.startsWith(`${d.para}/`),
  );
  const [foco, setFoco] = useState<number | null>(null);
  const indiceTab = foco ?? Math.max(0, ativo);
  const navegacao = useRef<HTMLElement>(null);

  const teclas = (e: KeyboardEvent<HTMLUListElement>) => {
    const itens = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-trilho-item]')];
    const atual = itens.indexOf(document.activeElement as HTMLElement);
    if (atual < 0) return;
    const alvo =
      e.key === 'ArrowDown'
        ? (atual + 1) % itens.length
        : e.key === 'ArrowUp'
          ? (atual - 1 + itens.length) % itens.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? itens.length - 1
              : null;
    if (alvo === null) return;
    e.preventDefault();
    setFoco(alvo);
    itens[alvo]?.focus();
  };
  const altura = baixa ? 'min-h-12' : 'min-h-16';
  const item =
    'relative flex w-full flex-col items-center justify-center gap-1 rounded-controle text-[0.75rem] leading-4 transition-[color,background-color,scale] duration-[var(--duracao-rapida)] ease-saida active:scale-95 focus-visible:-outline-offset-2 focus-visible:outline-pessego';

  return (
    <aside
      aria-label="Trilho de navegação"
      className={`sticky top-0 flex h-dvh shrink-0 flex-col border-r border-faixa-borda bg-faixa-escura pt-[var(--sa-topo)] pb-[var(--sa-base)] pl-[var(--sa-esquerda)] text-sobre-petroleo ${
        baixa ? 'w-[calc(4.5rem+var(--sa-esquerda))]' : 'w-[calc(5rem+var(--sa-esquerda))]'
      }`}
    >
      <div className={`flex justify-center ${baixa ? 'py-1' : 'py-3'}`}>
        <Link
          to="/"
          aria-label="lab-manager, ir para o início"
          className="rounded-controle p-2 focus-visible:outline-pessego"
        >
          <Logo soIcone />
        </Link>
      </div>
      <nav
        ref={navegacao}
        aria-label="Navegação principal"
        className="relative min-h-0 flex-1 overflow-y-auto px-1.5"
      >
        <DestaqueDaNavegacao
          caixa={navegacao}
          deps={[pathname, baixa, destinos.length]}
          recuo="before:top-3 before:bottom-3"
        />
        <ul className="flex flex-col gap-1" onKeyDown={teclas}>
          {destinos.map((d, i) => (
            <li key={d.id}>
              <NavLink
                data-trilho-item=""
                to={d.para}
                end={d.exato}
                tabIndex={i === indiceTab ? 0 : -1}
                onFocus={() => setFoco(i)}
                className={({ isActive }) =>
                  `${item} ${altura} ${
                    isActive
                      ? 'font-semibold text-sobre-petroleo'
                      : 'font-medium text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo'
                  }`
                }
              >
                <span className="relative">
                  <IconeNav nome={d.icone} size={24} />
                  <ContadorNoIcone item={d} />
                </span>
                <span className="line-clamp-2 max-w-full px-0.5 text-center wrap-break-word hyphens-manual">
                  {rotuloNoTrilho(d.rotulo)}
                </span>
              </NavLink>
            </li>
          ))}
          <li>
            <button
              data-trilho-item=""
              type="button"
              tabIndex={destinos.length === indiceTab ? 0 : -1}
              onFocus={() => setFoco(destinos.length)}
              onClick={() => setFolha('mais')}
              aria-haspopup="dialog"
              className={`${item} ${altura} font-medium text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo`}
            >
              <DotsThree size={24} aria-hidden="true" />
              Mais
            </button>
          </li>
        </ul>
      </nav>
      <div className="flex flex-col items-center gap-1 border-t border-faixa-borda px-1.5 py-2">
        {/* Na altura baixa "Dar opinião" fica só na folha "Mais", para caber tudo. */}
        {baixa ? null : (
          <button
            type="button"
            onClick={onOpiniao}
            aria-label="Dar opinião"
            {...dica('Dar opinião')}
            className="inline-flex size-11 items-center justify-center rounded-controle text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego"
          >
            <ChatCircleText size={22} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setFolha('conta')}
          aria-haspopup="dialog"
          className="inline-flex size-11 items-center justify-center rounded-pilula focus-visible:outline-pessego"
        >
          <span className="sr-only">Menu da conta</span>
          <AvatarDaPessoa
            userId={conta.userId}
            fotoEm={conta.fotoEm}
            nome={conta.nome}
            tom="petroleo"
          />
        </button>
      </div>
      <FolhasDaNavegacao folha={folha} setFolha={setFolha} onOpiniao={onOpiniao} />
    </aside>
  );
}

// ------------------------------------------------------------ demonstração

/** Lembra que os dados são sintéticos e leva de volta ao modo normal. */
function FaixaDaDemonstracao({ perfil }: { perfil: PerfilDemo }) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linha bg-aguardando-tint px-pagina py-1.5 text-texto-meta text-aguardando-texto"
    >
      <p>
        <span className="font-semibold">Demonstração</span> · {rotuloDoPerfil(perfil)} · dados
        sintéticos, nada é salvo.
      </p>
      <button
        type="button"
        onClick={sairDaDemonstracao}
        className="min-h-11 font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-foco"
      >
        Sair da demonstração
      </button>
    </div>
  );
}

// ------------------------------------------------------------ shell

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [opiniao, setOpiniao] = useState(false);
  const classe = useClasseDeTela();
  const teclado = useTecladoAberto();

  // A classe também fica no <html>, para o CSS das barras de ação e dos avisos.
  useEffect(() => {
    document.documentElement.dataset.classe = classe;
  }, [classe]);

  const abrirOpiniao = () => setOpiniao(true);
  const compacta = classe === 'compacta';
  // Recuos laterais do conteúdo: a área segura do lado que não tem barra nem trilho.
  const recuos = {
    '--recuo-esq': compacta ? 'var(--sa-esquerda)' : '0px',
    '--recuo-dir': 'var(--sa-direita)',
  } as CSSProperties;

  return (
    <div className="flex min-h-dvh">
      <PaletaAplicada />
      {classe === 'expandida' ? <BarraLateral onOpiniao={abrirOpiniao} /> : null}
      {classe === 'media' || classe === 'baixa' ? (
        <Trilho baixa={classe === 'baixa'} onOpiniao={abrirOpiniao} />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        {compacta ? <BarrasDoCelular onOpiniao={abrirOpiniao} teclado={teclado} /> : null}
        <div
          id="conteudo"
          tabIndex={-1}
          style={recuos}
          className={`flex min-w-0 flex-1 flex-col outline-none ${
            compacta && !teclado ? 'pb-[calc(3.5rem+var(--sa-base))]' : 'pb-[var(--sa-base)]'
          }`}
        >
          {perfilDaDemonstracao ? <FaixaDaDemonstracao perfil={perfilDaDemonstracao} /> : null}
          {perfilDaDemonstracao ? null : <BarraDoModoTeste />}
          {children}
        </div>
        {/* Faixa opaca sobre a área segura de baixo (indicador da tela inicial): o conteúdo
            rola por trás dela, como sob as barras do sistema. Sem área segura, tem 0 px. */}
        {compacta ? null : (
          <div aria-hidden="true" className="sticky bottom-0 z-20 h-[var(--sa-base)] bg-gelo" />
        )}
      </div>
      {teclado ? null : <PerguntarAIA compacta={compacta} />}
      <FeedbackDialog
        open={opiniao}
        onClose={() => setOpiniao(false)}
        page={pathname}
        labId={matchPath('/lab/:labId/*', pathname)?.params.labId ?? null}
      />
    </div>
  );
}
