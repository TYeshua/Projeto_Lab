import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { NaoEncontradaPage } from './features/erros/NaoEncontradaPage';
import { Carregando } from './components/Skeleton';
import { ToastProvider } from './components/Toast';
import { AvisoDeNovaVersao } from './components/AvisoDeNovaVersao';
import { useAuth } from './features/auth/AuthContext';
import { AuthProvider } from './features/auth/AuthProvider';
import { LoginPage } from './features/auth/LoginPage';
import { installGlobalErrorHandlers } from './features/feedback/clientErrorLogger';
import { ErrorBoundary } from './features/feedback/ErrorBoundary';
import { queryClient } from './lib/queryClient';

// Só a tela de entrada fica no pacote inicial (orçamento de 180 kB gzip em /entrar);
// as demais páginas carregam sob demanda.
const SignupPage = lazy(() =>
  import('./features/auth/SignupPage').then((m) => ({ default: m.SignupPage })),
);
const RecoverPasswordPage = lazy(() =>
  import('./features/auth/RecoverPasswordPage').then((m) => ({ default: m.RecoverPasswordPage })),
);
const NewPasswordPage = lazy(() =>
  import('./features/auth/NewPasswordPage').then((m) => ({ default: m.NewPasswordPage })),
);
const VerificacaoPage = lazy(() =>
  import('./features/auth/VerificacaoPage').then((m) => ({ default: m.VerificacaoPage })),
);
const HomePage = lazy(() =>
  import('./features/home/HomePage').then((m) => ({ default: m.HomePage })),
);
const InvitePage = lazy(() =>
  import('./features/invites/InvitePage').then((m) => ({ default: m.InvitePage })),
);
const StartPage = lazy(() =>
  import('./features/onboarding/StartPage').then((m) => ({ default: m.StartPage })),
);
const DiagnosticoPage = lazy(() =>
  import('./features/diagnostico/DiagnosticoPage').then((m) => ({ default: m.DiagnosticoPage })),
);
const TermsPage = lazy(() =>
  import('./features/legal/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const DescadastrarPage = lazy(() =>
  import('./features/notificacoes/DescadastrarPage').then((m) => ({ default: m.DescadastrarPage })),
);
const AjudaPage = lazy(() =>
  import('./features/ajuda/AjudaPage').then((m) => ({ default: m.AjudaPage })),
);
const PrivacyPage = lazy(() =>
  import('./features/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const MensagensPage = lazy(() =>
  import('./features/mensagens/MensagensPage').then((m) => ({ default: m.MensagensPage })),
);
const LabPage = lazy(() => import('./features/lab/LabPage').then((m) => ({ default: m.LabPage })));
const LabDetailPage = lazy(() =>
  import('./features/lab/LabDetailPage').then((m) => ({ default: m.LabDetailPage })),
);
const PilotMetricsPage = lazy(() =>
  import('./features/pilot/PilotMetricsPage').then((m) => ({ default: m.PilotMetricsPage })),
);
const AdminPage = lazy(() =>
  import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const EgressosPage = lazy(() =>
  import('./features/egressos/EgressosPage').then((m) => ({ default: m.EgressosPage })),
);
const ProjectPage = lazy(() =>
  import('./features/lab/ProjectPage').then((m) => ({ default: m.ProjectPage })),
);
const LegacyProjectRedirect = lazy(() =>
  import('./features/lab/ProjectPage').then((m) => ({ default: m.LegacyProjectRedirect })),
);
const ProfilePage = lazy(() =>
  import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const PlanEditorPage = lazy(() =>
  import('./features/plans/PlanEditorPage').then((m) => ({ default: m.PlanEditorPage })),
);
const PlanReviewPage = lazy(() =>
  import('./features/plans/PlanReviewPage').then((m) => ({ default: m.PlanReviewPage })),
);
const PlanViewPage = lazy(() =>
  import('./features/plans/PlanViewPage').then((m) => ({ default: m.PlanViewPage })),
);
const PlanReportsPage = lazy(() =>
  import('./features/reports/PlanReportsPage').then((m) => ({ default: m.PlanReportsPage })),
);
const ReportSlotPage = lazy(() =>
  import('./features/reports/ReportSlotPage').then((m) => ({ default: m.ReportSlotPage })),
);
const MeusPlanosPage = lazy(() =>
  import('./features/plans/MeusPlanosPage').then((m) => ({ default: m.MeusPlanosPage })),
);
const RelatorioDaVezRedirect = lazy(() =>
  import('./features/reports/RelatorioDaVezRedirect').then((m) => ({
    default: m.RelatorioDaVezRedirect,
  })),
);
const RelatorioGeralPage = lazy(() =>
  import('./features/relatorioGeral/RelatorioGeralPage').then((m) => ({
    default: m.RelatorioGeralPage,
  })),
);
const RelatorioDoProjetoPage = lazy(() =>
  import('./features/relatorioGeral/RelatorioDoProjetoPage').then((m) => ({
    default: m.RelatorioDoProjetoPage,
  })),
);
const TarefasDoPlanoPage = lazy(() =>
  import('./features/tarefas/TarefasPages').then((m) => ({ default: m.TarefasDoPlanoPage })),
);
const TarefasDoProjetoPage = lazy(() =>
  import('./features/tarefas/TarefasPages').then((m) => ({ default: m.TarefasDoProjetoPage })),
);
const AtividadesDoLaboratorioPage = lazy(() =>
  import('./features/tarefas/TarefasPages').then((m) => ({
    default: m.AtividadesDoLaboratorioPage,
  })),
);
const MinhasTarefasPage = lazy(() =>
  import('./features/tarefas/TarefasPages').then((m) => ({ default: m.MinhasTarefasPage })),
);
const NotificacoesPage = lazy(() =>
  import('./features/notificacoes/NotificacoesPage').then((m) => ({
    default: m.NotificacoesPage,
  })),
);
const PessoaPage = lazy(() =>
  import('./features/pessoas/PessoaPage').then((m) => ({ default: m.PessoaPage })),
);
const OrientandosPage = lazy(() =>
  import('./features/home/OrientandosPage').then((m) => ({ default: m.OrientandosPage })),
);
const LabProjectsPage = lazy(() =>
  import('./features/lab/LabProjectsPage').then((m) => ({ default: m.LabProjectsPage })),
);
const ReviewQueuePage = lazy(() =>
  import('./features/reports/ReviewQueuePage').then((m) => ({ default: m.ReviewQueuePage })),
);
const ReportReviewPage = lazy(() =>
  import('./features/reports/ReportReviewPage').then((m) => ({ default: m.ReportReviewPage })),
);
const ConsentimentoPage = lazy(() =>
  import('./features/assistente/ConsentimentoPage').then((m) => ({ default: m.ConsentimentoPage })),
);
const AgendaPage = lazy(() =>
  import('./features/agenda/AgendaPage').then((m) => ({ default: m.AgendaPage })),
);

// Página de componentes: só em desenvolvimento (fica fora do build de produção).
const DesignPage = import.meta.env.DEV
  ? lazy(() => import('./features/design/DesignPage').then((m) => ({ default: m.DesignPage })))
  : null;

/** A tela de erro some quando a pessoa navega para outra rota. */
function LimiteDeErroDaRota({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary chaveDeReinicio={pathname}>{children}</ErrorBoundary>;
}

const AreaLogada = lazy(() =>
  import('./shell/AreaLogada').then((m) => ({ default: m.AreaLogada })),
);
const GuardasDaRota = lazy(() =>
  import('./shell/AreaLogada').then((m) => ({ default: m.Protegida })),
);

/**
 * Rotas sem o shell: entrada, cadastro e senha (tela dividida própria), o consentimento OAuth dos
 * assistentes de IA (IA-2) e os relatórios gerais,
 * que são documentos para imprimir (Fase 2A, Bloco D).
 */
const ROTAS_SEM_SHELL =
  /^\/(entrar|cadastro|recuperar-senha|nova-senha|oauth)(\/|$)|\/relatorio-geral\/?$/;

/** Instala o registro de erros e, com sessão aberta, carrega a área logada (shell). */
function Moldura({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    installGlobalErrorHandlers();
  }, []);
  if (!user || ROTAS_SEM_SHELL.test(pathname)) {
    return (
      <div id="conteudo" tabIndex={-1} className="flex min-h-dvh flex-col outline-none">
        {children}
      </div>
    );
  }
  return (
    <Suspense fallback={<Carregando forma="pagina" />}>
      <AreaLogada>{children}</AreaLogada>
    </Suspense>
  );
}

const protegida = (el: ReactNode) => <GuardasDaRota>{el}</GuardasDaRota>;

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <ToastProvider>
            <div className="min-h-dvh bg-gelo text-tinta">
              <a
                href="#conteudo"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-controle focus:bg-pessego focus:px-4 focus:py-3 focus:font-semibold focus:text-sobre-pessego"
              >
                Pular para o conteúdo
              </a>
              <Moldura>
                <LimiteDeErroDaRota>
                  <Suspense fallback={<Carregando forma="pagina" />}>
                    <Routes>
                      <Route path="/entrar" element={<LoginPage />} />
                      <Route path="/entrar/verificacao" element={<VerificacaoPage />} />
                      <Route path="/cadastro" element={<SignupPage />} />
                      <Route path="/recuperar-senha" element={<RecoverPasswordPage />} />
                      <Route path="/nova-senha" element={<NewPasswordPage />} />
                      <Route path="/convite/:codigo" element={<InvitePage />} />
                      <Route path="/diagnostico" element={<DiagnosticoPage />} />
                      <Route path="/termos" element={<TermsPage />} />
                      <Route path="/privacidade" element={<PrivacyPage />} />
                      <Route path="/ajuda" element={<AjudaPage />} />
                      <Route path="/descadastrar" element={<DescadastrarPage />} />
                      <Route path="/" element={protegida(<HomePage />)} />
                      <Route path="/agenda" element={protegida(<AgendaPage />)} />
                      <Route path="/oauth/consentir" element={protegida(<ConsentimentoPage />)} />
                      <Route path="/comecar" element={protegida(<StartPage />)} />
                      <Route path="/perfil" element={protegida(<ProfilePage />)} />
                      <Route path="/admin" element={protegida(<AdminPage />)} />
                      <Route path="/lab" element={protegida(<LabPage />)} />
                      <Route path="/lab/:labId" element={protegida(<LabDetailPage />)} />
                      <Route path="/lab/:labId/piloto" element={protegida(<PilotMetricsPage />)} />
                      <Route path="/lab/:labId/egressos" element={protegida(<EgressosPage />)} />
                      <Route
                        path="/lab/:labId/atividades"
                        element={protegida(<AtividadesDoLaboratorioPage />)}
                      />
                      <Route path="/lab/:labId/projetos/:id" element={protegida(<ProjectPage />)} />
                      <Route
                        path="/lab/:labId/projetos/:id/tarefas"
                        element={protegida(<TarefasDoProjetoPage />)}
                      />
                      <Route
                        path="/lab/:labId/projetos/:id/relatorio-geral"
                        element={protegida(<RelatorioDoProjetoPage />)}
                      />
                      <Route
                        path="/lab/projetos/:id"
                        element={protegida(<LegacyProjectRedirect />)}
                      />
                      <Route path="/planos/:id" element={protegida(<PlanViewPage />)} />
                      <Route path="/planos/:id/editar" element={protegida(<PlanEditorPage />)} />
                      <Route
                        path="/planos/:id/tarefas"
                        element={protegida(<TarefasDoPlanoPage />)}
                      />
                      <Route
                        path="/planos/:id/relatorio-geral"
                        element={protegida(<RelatorioGeralPage />)}
                      />
                      <Route path="/planos/:id/revisar" element={protegida(<PlanReviewPage />)} />
                      <Route
                        path="/planos/:id/relatorios"
                        element={protegida(<PlanReportsPage />)}
                      />
                      <Route
                        path="/planos/:id/relatorios/:slotId"
                        element={protegida(<ReportSlotPage />)}
                      />
                      <Route path="/revisoes" element={protegida(<ReviewQueuePage />)} />
                      <Route path="/revisoes/:reportId" element={protegida(<ReportReviewPage />)} />
                      {DesignPage ? <Route path="/_design" element={<DesignPage />} /> : null}
                      <Route path="/planos" element={protegida(<MeusPlanosPage />)} />
                      <Route
                        path="/relatorio-da-vez"
                        element={protegida(<RelatorioDaVezRedirect />)}
                      />
                      <Route path="/orientandos" element={protegida(<OrientandosPage />)} />
                      <Route path="/pessoas/:id" element={protegida(<PessoaPage />)} />
                      <Route path="/tarefas" element={protegida(<MinhasTarefasPage />)} />
                      <Route path="/notificacoes" element={protegida(<NotificacoesPage />)} />
                      <Route path="/mensagens" element={protegida(<MensagensPage />)} />
                      <Route path="/mensagens/:conversaId" element={protegida(<MensagensPage />)} />
                      <Route path="/lab/:labId/projetos" element={protegida(<LabProjectsPage />)} />
                      <Route path="*" element={<NaoEncontradaPage />} />
                    </Routes>
                  </Suspense>
                </LimiteDeErroDaRota>
              </Moldura>
              <AvisoDeNovaVersao />
            </div>
          </ToastProvider>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
