// Itens da navegação por papel (seção 6 da Fase 1D). Só aparecem as seções que fazem sentido
// para a pessoa: Pesquisa, Supervisão, Laboratório e Plataforma.

import { useSyncExternalStore } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { useIsPlatformAdmin } from '../features/admin/adminApi';
import { useMyLabs, useMyMemberships, useMyMentees } from '../features/lab/labApi';
import { useSupervisedPlanIds } from '../features/plans/planApi';
import { useReviewQueuePage } from '../features/reports/reportApi';
import { useContagemNaoLidas } from '../features/notificacoes/notificacoesApi';
import { useMensagensNaoLidas } from '../features/mensagens/mensagensApi';
import { useAuth } from '../features/auth/AuthContext';
import type { Laboratory } from '../types/domain';
import { laboratoriosDaPessoa, type LabDaPessoa } from './escopoDeLab';

export type NomeIconeNav =
  | 'House'
  | 'CalendarBlank'
  | 'Bell'
  | 'ChatCircleText'
  | 'Notebook'
  | 'FileText'
  | 'Tray'
  | 'UsersThree'
  | 'Flask'
  | 'FolderSimple'
  | 'ChartBar'
  | 'Gauge'
  | 'Pulse'
  | 'UserCircle'
  | 'CheckCircle'
  | 'Info';

export interface ItemNav {
  id: string;
  rotulo: string;
  para: string;
  icone: NomeIconeNav;
  /** Rota ativa só quando é exatamente esta. */
  exato?: boolean;
  contador?: number;
  rotuloContador?: string;
}

export interface SecaoNav {
  id: string;
  titulo: string | null;
  itens: ItemNav[];
}

// ------------------------------------------------------------ laboratório em foco

const CHAVE_LAB = 'lab-manager:lab-em-foco';
const ouvintesLab = new Set<() => void>();
function lerLabSalvo(): string | null {
  try {
    return window.localStorage.getItem(CHAVE_LAB);
  } catch {
    return null;
  }
}
export function guardarLabEmFoco(labId: string) {
  try {
    window.localStorage.setItem(CHAVE_LAB, labId);
  } catch {
    // Sem armazenamento: o foco vale só pela rota.
  }
  ouvintesLab.forEach((f) => f());
}

/** Laboratório em foco: o da rota /lab/:labId; senão o último escolhido; senão o primeiro. */
export function useLabEmFoco(labs: readonly Laboratory[]): Laboratory | null {
  const { pathname } = useLocation();
  const salvo = useSyncExternalStore(
    (cb) => {
      ouvintesLab.add(cb);
      return () => ouvintesLab.delete(cb);
    },
    lerLabSalvo,
    () => null,
  );
  const daRota = matchPath('/lab/:labId/*', pathname)?.params.labId;
  const id = daRota && daRota !== 'projetos' ? daRota : salvo;
  return labs.find((l) => l.id === id) ?? labs[0] ?? null;
}

// ------------------------------------------------------------ papéis

export interface Papeis {
  carregando: boolean;
  pesquisador: boolean;
  supervisiona: boolean;
  orienta: boolean;
  coordena: boolean;
  admin: boolean;
  labs: Laboratory[];
  /** Fase 2B (H2): todos os laboratórios da pessoa, com o papel em cada um. */
  meusLabs: LabDaPessoa[];
  pendentesNaFila: number;
  /** Fase 2A (G2): notificações não lidas. */
  notificacoes: number;
  /** Fase 2B (H4): mensagens diretas não lidas. */
  mensagens: number;
}

export function usePapeis(): Papeis {
  const { user } = useAuth();
  const labs = useMyLabs();
  const vinculos = useMyMemberships();
  const supervisionados = useSupervisedPlanIds();
  const orientandos = useMyMentees();
  const admin = useIsPlatformAdmin();
  const supervisiona = (supervisionados.data ?? []).length > 0;
  const fila = useReviewQueuePage({ limit: 1, offset: 0 });
  const naoLidas = useContagemNaoLidas();
  const mensagens = useMensagensNaoLidas();
  return {
    carregando: labs.isLoading || vinculos.isLoading || supervisionados.isLoading,
    pesquisador: (vinculos.data ?? []).some(
      (v) => v.role === 'RESEARCHER' && v.status === 'ACTIVE',
    ),
    supervisiona,
    orienta: (orientandos.data ?? []).length > 0,
    coordena: (labs.data ?? []).length > 0,
    admin: admin.data === true,
    labs: labs.data ?? [],
    meusLabs: laboratoriosDaPessoa(user?.id ?? '', labs.data ?? [], vinculos.data ?? []),
    pendentesNaFila: supervisiona ? (fila.data?.total ?? 0) : 0,
    notificacoes: naoLidas.data ?? 0,
    mensagens: mensagens.data ?? 0,
  };
}

export function rotuloFila(n: number): string {
  return n === 1 ? '1 relatório aguardando revisão' : `${n} relatórios aguardando revisão`;
}

/** Seções da barra lateral (desktop) e da folha "Mais" (celular). */
export function montarSecoes(p: Papeis, labEmFoco: Laboratory | null): SecaoNav[] {
  const secoes: SecaoNav[] = [
    {
      id: 'inicio',
      titulo: null,
      itens: [
        { id: 'inicio', rotulo: 'Início', para: '/', icone: 'House', exato: true },
        {
          id: 'notificacoes',
          rotulo: 'Notificações',
          para: '/notificacoes',
          icone: 'Bell',
          contador: p.notificacoes,
          rotuloContador:
            p.notificacoes === 1
              ? '1 notificação não lida'
              : `${p.notificacoes} notificações não lidas`,
        },
        // Fase 2B (H4): mensagens diretas, com o contador das não lidas.
        {
          id: 'mensagens',
          rotulo: 'Mensagens',
          para: '/mensagens',
          icone: 'ChatCircleText',
          contador: p.mensagens,
          rotuloContador:
            p.mensagens === 1 ? '1 mensagem não lida' : `${p.mensagens} mensagens não lidas`,
        },
        { id: 'agenda', rotulo: 'Agenda', para: '/agenda', icone: 'CalendarBlank' },
        // Fase 2A (Bloco C): tudo o que está atribuído à pessoa, de todos os projetos.
        ...(p.pesquisador || p.supervisiona || p.coordena
          ? [
              {
                id: 'tarefas',
                rotulo: 'Minhas tarefas',
                para: '/tarefas',
                icone: 'CheckCircle' as const,
              },
            ]
          : []),
        // Os manuais do bolsista e da coordenação, para ler ou baixar em PDF.
        { id: 'ajuda', rotulo: 'Ajuda', para: '/ajuda', icone: 'Info' },
      ],
    },
  ];
  if (p.pesquisador) {
    secoes.push({
      id: 'pesquisa',
      titulo: 'Pesquisa',
      itens: [
        { id: 'planos', rotulo: 'Meus planos', para: '/planos', icone: 'Notebook', exato: true },
        { id: 'relatorio', rotulo: 'Relatórios', para: '/relatorio-da-vez', icone: 'FileText' },
      ],
    });
  }
  if (p.supervisiona) {
    const itens: ItemNav[] = [
      {
        id: 'fila',
        rotulo: 'Fila de revisão',
        para: '/revisoes',
        icone: 'Tray',
        contador: p.pendentesNaFila,
        rotuloContador: rotuloFila(p.pendentesNaFila),
      },
    ];
    if (p.orienta) {
      itens.push({
        id: 'orientandos',
        rotulo: 'Meus orientandos',
        para: '/orientandos',
        icone: 'UsersThree',
      });
    }
    secoes.push({ id: 'supervisao', titulo: 'Supervisão', itens });
  }
  if (p.coordena && labEmFoco) {
    secoes.push({
      id: 'laboratorio',
      titulo: 'Laboratório',
      itens: [
        {
          id: 'lab',
          rotulo: 'Visão geral',
          para: `/lab/${labEmFoco.id}`,
          icone: 'Flask',
          exato: true,
        },
        {
          id: 'projetos',
          rotulo: 'Projetos e membros',
          para: `/lab/${labEmFoco.id}/projetos`,
          icone: 'FolderSimple',
        },
        {
          id: 'atividades',
          rotulo: 'Atividades do laboratório',
          para: `/lab/${labEmFoco.id}/atividades`,
          icone: 'CheckCircle',
        },
        {
          id: 'egressos',
          rotulo: 'Egressos',
          para: `/lab/${labEmFoco.id}/egressos`,
          icone: 'UserCircle',
        },
        {
          id: 'piloto',
          rotulo: 'Métricas do piloto',
          para: `/lab/${labEmFoco.id}/piloto`,
          icone: 'ChartBar',
        },
      ],
    });
  }
  if (p.admin) {
    secoes.push({
      id: 'plataforma',
      titulo: 'Plataforma',
      itens: [
        { id: 'admin', rotulo: 'Painel', para: '/admin', icone: 'Gauge' },
        { id: 'diagnostico', rotulo: 'Diagnóstico', para: '/diagnostico', icone: 'Pulse' },
      ],
    });
  }
  return secoes;
}

/** Até 4 destinos na barra inferior do celular, pelo papel principal; o resto vai em "Mais". */
export function destinosDaBarraInferior(p: Papeis, labEmFoco: Laboratory | null): ItemNav[] {
  const inicio: ItemNav = {
    id: 'inicio',
    rotulo: 'Início',
    para: '/',
    icone: 'House',
    exato: true,
  };
  const fila: ItemNav = {
    id: 'fila',
    rotulo: 'Fila',
    para: '/revisoes',
    icone: 'Tray',
    contador: p.pendentesNaFila,
    rotuloContador: rotuloFila(p.pendentesNaFila),
  };
  if (p.coordena && labEmFoco) {
    return [
      inicio,
      fila,
      { id: 'lab', rotulo: 'Laboratório', para: `/lab/${labEmFoco.id}`, icone: 'Flask' },
    ];
  }
  if (p.supervisiona) {
    const itens = [inicio, fila];
    if (p.orienta)
      itens.push({
        id: 'orientandos',
        rotulo: 'Orientandos',
        para: '/orientandos',
        icone: 'UsersThree',
      });
    else if (p.pesquisador)
      itens.push({
        id: 'relatorio',
        rotulo: 'Relatório',
        para: '/relatorio-da-vez',
        icone: 'FileText',
      });
    return itens;
  }
  if (p.pesquisador) {
    return [
      inicio,
      { id: 'relatorio', rotulo: 'Relatório', para: '/relatorio-da-vez', icone: 'FileText' },
      { id: 'planos', rotulo: 'Meus planos', para: '/planos', icone: 'Notebook', exato: true },
    ];
  }
  return [inicio];
}
