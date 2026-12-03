import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, matchPath, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, CountBadge, Logo, Menu, Sheet, type ItemMenu } from '../components';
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
import { displayName, useAuth } from '../features/auth/AuthContext';
import { FeedbackDialog } from '../features/feedback/FeedbackDialog';
import { useMyMemberships } from '../features/lab/labApi';
import { useMyProfile } from '../features/profile/profileApi';
import { academicLevelLabel } from '../lib/academicLevel';
import { ROTULO_TEMA, useTema, type PreferenciaTema } from '../lib/tema';
import type { Laboratory } from '../types/domain';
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
  const nome = perfil.data?.full_name?.trim() || displayName(user);
  const nivel = perfil.data?.academic_level ? academicLevelLabel(perfil.data.academic_level) : null;
  const sair = () => {
    void signOut().then(() => navegar('/entrar', { replace: true, state: null }));
  };
  const itensTema: ItemMenu[] = (['claro', 'escuro', 'sistema'] as PreferenciaTema[]).map((t) => ({
    tipo: 'radio' as const,
    rotulo: ROTULO_TEMA[t],
    marcado: tema === t,
    aoEscolher: () => setTema(t),
  }));
  const itens: ItemMenu[] = [
    { rotulo: 'Meu perfil', para: '/perfil', icone: <UserCircle size={18} /> },
    { tipo: 'grupo', rotulo: 'Tema' },
    ...itensTema,
    { tipo: 'separador' },
    { rotulo: 'Termos e privacidade', para: '/termos', icone: <Scales size={18} /> },
    { rotulo: 'Sair', aoEscolher: sair, icone: <SignOut size={18} /> },
  ];
  return { nome, nivel, itens, tema, setTema, sair };
}

// ------------------------------------------------------------ itens

function ItemDaBarra({ item, recolhida }: { item: ItemNav; recolhida: boolean }) {
  return (
    <li>
      <NavLink
        to={item.para}
        end={item.exato}
        aria-label={recolhida ? item.rotulo : undefined}
        title={recolhida ? item.rotulo : undefined}
        className={({ isActive }) =>
          `relative flex min-h-11 items-center gap-3 rounded-controle text-texto-pequeno transition-colors duration-[var(--duracao-rapida)] focus-visible:outline-pessego ${
            recolhida ? 'justify-center px-0' : 'px-3'
          } ${
            isActive
              ? 'bg-sobre-petroleo/10 font-semibold text-sobre-petroleo before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-pilula before:bg-pessego'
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

  return (
    <aside
      aria-label="Barra lateral"
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-faixa-borda bg-faixa-escura text-sobre-petroleo transition-[width] duration-[var(--duracao-media)] ease-[var(--ease-padrao)] lg:flex ${
        recolhida ? 'w-16' : 'w-62'
      }`}
    >
      <div
        className={`flex h-16 items-center ${recolhida ? 'justify-center' : 'justify-between pr-2 pl-4'}`}
      >
        <Link
          to="/"
          aria-label="Início"
          className="rounded-controle p-1 focus-visible:outline-pessego"
        >
          <Logo soIcone={recolhida} />
        </Link>
        {recolhida ? null : (
          <button
            type="button"
            onClick={() => setRecolhida(true)}
            aria-label="Recolher a barra lateral"
            title="Recolher a barra lateral"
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
            title="Expandir a barra lateral"
            className="inline-flex size-11 items-center justify-center rounded-controle text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego"
          >
            <CaretDoubleRight size={18} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <nav
        aria-label="Navegação principal"
        className={`min-h-0 flex-1 overflow-y-auto py-2 ${recolhida ? 'px-2' : 'px-3'}`}
      >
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
          title={recolhida ? 'Dar opinião' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-controle text-texto-pequeno font-medium text-sobre-petroleo-suave hover:bg-sobre-petroleo/5 hover:text-sobre-petroleo focus-visible:outline-pessego ${
            recolhida ? 'w-11 justify-center' : 'px-3'
          }`}
        >
          <ChatCircleText size={20} aria-hidden="true" />
          {recolhida ? null : 'Dar opinião'}
        </button>
        <Menu
          rotulo="Menu da conta"
          posicao="acima-inicio"
          itens={conta.itens}
          classeBotao={`flex min-h-12 w-full items-center gap-3 rounded-controle text-left hover:bg-sobre-petroleo/5 focus-visible:outline-pessego ${
            recolhida ? 'justify-center px-0' : 'px-2'
          }`}
          conteudoDoBotao={
            <>
              <Avatar nome={conta.nome} tom="petroleo" />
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

// ------------------------------------------------------------ celular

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

function BarrasDoCelular({ onOpiniao }: { onOpiniao: () => void }) {
  const papeis = usePapeis();
  const labEmFoco = useLabEmFoco(papeis.labs);
  const conta = useConta();
  const navegar = useNavigate();
  const [folha, setFolha] = useState<'mais' | 'conta' | 'labs' | null>(null);
  const vinculos = useMyMemberships();
  const labDoVinculo = vinculos.data?.find((v) => v.status === 'ACTIVE')?.lab_name ?? null;
  const destinos = destinosDaBarraInferior(papeis, labEmFoco);
  const naBarra = new Set(destinos.map((d) => d.para));
  const secoes = montarSecoes(papeis, labEmFoco)
    .map((s) => ({ ...s, itens: s.itens.filter((i) => !naBarra.has(i.para)) }))
    .filter((s) => s.itens.length > 0);
  const fechar = () => setFolha(null);

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 bg-faixa px-2 text-sobre-petroleo lg:hidden">
        <Link
          to="/"
          aria-label="Início"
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
        <button
          type="button"
          onClick={() => setFolha('conta')}
          aria-label="Menu da conta"
          aria-haspopup="dialog"
          className="inline-flex size-11 items-center justify-center rounded-pilula focus-visible:outline-pessego"
        >
          <Avatar nome={conta.nome} tom="petroleo" />
        </button>
      </header>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-faixa-borda bg-faixa-escura pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="flex h-16">
          {destinos.map((d) => (
            <li key={d.id} className="flex-1">
              <NavLink
                to={d.para}
                end={d.exato}
                className={({ isActive }) =>
                  `relative flex h-full flex-col items-center justify-center gap-0.5 text-texto-meta focus-visible:-outline-offset-4 focus-visible:outline-pessego ${
                    isActive
                      ? 'font-semibold text-sobre-petroleo before:absolute before:top-0 before:h-0.5 before:w-10 before:rounded-pilula before:bg-pessego'
                      : 'text-sobre-petroleo-suave'
                  }`
                }
              >
                <span className="relative">
                  <IconeNav nome={d.icone} size={22} />
                  {d.contador ? (
                    <span className="dado absolute -top-1.5 -right-3 inline-flex min-w-5 items-center justify-center rounded-pilula bg-pessego px-1 text-texto-meta leading-4 text-sobre-pessego">
                      <span aria-hidden="true">{d.contador}</span>
                      <span className="sr-only">{d.rotuloContador}</span>
                    </span>
                  ) : null}
                </span>
                {d.rotulo}
              </NavLink>
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setFolha('mais')}
              aria-haspopup="dialog"
              className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-texto-meta text-sobre-petroleo-suave focus-visible:-outline-offset-4 focus-visible:outline-pessego"
            >
              <DotsThree size={22} aria-hidden="true" />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      <Sheet aberto={folha === 'mais'} onFechar={fechar} titulo="Mais">
        <nav aria-label="Mais destinos" className="flex flex-col gap-4">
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

// ------------------------------------------------------------ shell

/** Rotas sem o shell: entrada, cadastro, senha e convite (tela própria). */
const ROTAS_SEM_SHELL = /^\/(entrar|cadastro|recuperar-senha|nova-senha|convite)(\/|$)/;

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [opiniao, setOpiniao] = useState(false);

  if (!user || ROTAS_SEM_SHELL.test(pathname)) {
    return (
      <div id="conteudo" tabIndex={-1} className="flex min-h-dvh flex-col outline-none">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh">
      <BarraLateral onOpiniao={() => setOpiniao(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarrasDoCelular onOpiniao={() => setOpiniao(true)} />
        <div
          id="conteudo"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] outline-none lg:pb-0"
        >
          {children}
        </div>
      </div>
      <FeedbackDialog
        open={opiniao}
        onClose={() => setOpiniao(false)}
        page={pathname}
        labId={matchPath('/lab/:labId/*', pathname)?.params.labId ?? null}
      />
    </div>
  );
}
