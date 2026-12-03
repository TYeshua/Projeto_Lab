import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './shell/AppShell';
import { NaoEncontradaPage } from './features/erros/NaoEncontradaPage';
import { Loading, PodeVerDetalhesTecnicos, ToastProvider } from './components';
import { useIsPlatformAdmin } from './features/admin/adminApi';
import { useAuth } from './features/auth/AuthContext';
import { AuthProvider } from './features/auth/AuthProvider';
import { LoginPage } from './features/auth/LoginPage';
import { NewPasswordPage } from './features/auth/NewPasswordPage';
import { RecoverPasswordPage } from './features/auth/RecoverPasswordPage';
import { RequireAuth } from './features/auth/RequireAuth';
import { SignupPage } from './features/auth/SignupPage';
import { installGlobalErrorHandlers } from './features/feedback/clientErrorLogger';
import { ErrorBoundary } from './features/feedback/ErrorBoundary';
import { HomePage } from './features/home/HomePage';
import { InvitePage } from './features/invites/InvitePage';
import { RequireTermsAcceptance } from './features/legal/RequireTermsAcceptance';
import { StartPage } from './features/onboarding/StartPage';
import { RequireAcademicLevel } from './features/profile/RequireAcademicLevel';
import { engineClient } from './lib/engineClient';
import { queryClient } from './lib/queryClient';

// Páginas carregadas sob demanda: a primeira tela (entrar/início) fica leve no celular.
const DiagnosticoPage = lazy(() =>
  import('./features/diagnostico/DiagnosticoPage').then((m) => ({ default: m.DiagnosticoPage })),
);
const TermsPage = lazy(() =>
  import('./features/legal/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const PrivacyPage = lazy(() =>
  import('./features/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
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

// Página de componentes: só em desenvolvimento (fica fora do build de produção).
const DesignPage = import.meta.env.DEV
  ? lazy(() => import('./features/design/DesignPage').then((m) => ({ default: m.DesignPage })))
  : null;

/** Só administradores da plataforma veem detalhes técnicos de erros. */
function ProvedorDetalhesTecnicos({ children }: { children: ReactNode }) {
  const admin = useIsPlatformAdmin();
  return (
    <PodeVerDetalhesTecnicos.Provider value={admin.data === true}>
      {children}
    </PodeVerDetalhesTecnicos.Provider>
  );
}

/** A tela de erro some quando a pessoa navega para outra rota. */
function LimiteDeErroDaRota({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary chaveDeReinicio={pathname}>{children}</ErrorBoundary>;
}

/** Começa a carregar o motor Python em segundo plano logo depois do login. */
function EngineWarmup() {
  const { user } = useAuth();
  useEffect(() => {
    installGlobalErrorHandlers();
  }, []);
  useEffect(() => {
    if (user && engineClient.status === 'idle') {
      void engineClient.call('versao').catch(() => undefined);
    }
  }, [user]);
  return null;
}

const protegida = (el: ReactNode) => (
  <RequireAuth>
    <RequireTermsAcceptance>
      <RequireAcademicLevel>{el}</RequireAcademicLevel>
    </RequireTermsAcceptance>
  </RequireAuth>
);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <ProvedorDetalhesTecnicos>
            <ToastProvider>
              <EngineWarmup />
              <div className="min-h-dvh bg-gelo text-tinta">
                <a
                  href="#conteudo"
                  className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-controle focus:bg-pessego focus:px-4 focus:py-3 focus:font-semibold focus:text-sobre-pessego"
                >
                  Pular para o conteúdo
                </a>
                <AppShell>
                  <LimiteDeErroDaRota>
                    <Suspense fallback={<Loading />}>
                      <Routes>
                        <Route path="/entrar" element={<LoginPage />} />
                        <Route path="/cadastro" element={<SignupPage />} />
                        <Route path="/recuperar-senha" element={<RecoverPasswordPage />} />
                        <Route path="/nova-senha" element={<NewPasswordPage />} />
                        <Route path="/convite/:codigo" element={<InvitePage />} />
                        <Route path="/diagnostico" element={<DiagnosticoPage />} />
                        <Route path="/termos" element={<TermsPage />} />
                        <Route path="/privacidade" element={<PrivacyPage />} />
                        <Route path="/" element={protegida(<HomePage />)} />
                        <Route path="/comecar" element={protegida(<StartPage />)} />
                        <Route path="/perfil" element={protegida(<ProfilePage />)} />
                        <Route path="/admin" element={protegida(<AdminPage />)} />
                        <Route path="/lab" element={protegida(<LabPage />)} />
                        <Route path="/lab/:labId" element={protegida(<LabDetailPage />)} />
                        <Route
                          path="/lab/:labId/piloto"
                          element={protegida(<PilotMetricsPage />)}
                        />
                        <Route
                          path="/lab/:labId/projetos/:id"
                          element={protegida(<ProjectPage />)}
                        />
                        <Route
                          path="/lab/projetos/:id"
                          element={protegida(<LegacyProjectRedirect />)}
                        />
                        <Route path="/planos/:id" element={protegida(<PlanViewPage />)} />
                        <Route path="/planos/:id/editar" element={protegida(<PlanEditorPage />)} />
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
                        <Route
                          path="/revisoes/:reportId"
                          element={protegida(<ReportReviewPage />)}
                        />
                        {DesignPage ? <Route path="/_design" element={<DesignPage />} /> : null}
                        <Route path="/planos" element={protegida(<MeusPlanosPage />)} />
                        <Route
                          path="/relatorio-da-vez"
                          element={protegida(<RelatorioDaVezRedirect />)}
                        />
                        <Route path="/orientandos" element={protegida(<OrientandosPage />)} />
                        <Route
                          path="/lab/:labId/projetos"
                          element={protegida(<LabProjectsPage />)}
                        />
                        <Route path="*" element={<NaoEncontradaPage />} />
                      </Routes>
                    </Suspense>
                  </LimiteDeErroDaRota>
                </AppShell>
              </div>
            </ToastProvider>
          </ProvedorDetalhesTecnicos>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
