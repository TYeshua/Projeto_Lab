import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppHeader } from './components/AppHeader';
import { Loading } from './components/ui';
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
const ReviewQueuePage = lazy(() =>
  import('./features/reports/ReviewQueuePage').then((m) => ({ default: m.ReviewQueuePage })),
);
const ReportReviewPage = lazy(() =>
  import('./features/reports/ReportReviewPage').then((m) => ({ default: m.ReportReviewPage })),
);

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
          <EngineWarmup />
          <div className="min-h-screen bg-gelo text-tinta">
            <a
              href="#conteudo"
              className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:rounded-selo focus:bg-gelo-superficie focus:p-2"
            >
              Pular para o conteúdo
            </a>
            <AppHeader />
            <div id="conteudo">
              <ErrorBoundary>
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
                    <Route path="/lab/:labId/piloto" element={protegida(<PilotMetricsPage />)} />
                    <Route path="/lab/:labId/projetos/:id" element={protegida(<ProjectPage />)} />
                    <Route
                      path="/lab/projetos/:id"
                      element={protegida(<LegacyProjectRedirect />)}
                    />
                    <Route path="/planos/:id" element={protegida(<PlanViewPage />)} />
                    <Route path="/planos/:id/editar" element={protegida(<PlanEditorPage />)} />
                    <Route path="/planos/:id/revisar" element={protegida(<PlanReviewPage />)} />
                    <Route path="/planos/:id/relatorios" element={protegida(<PlanReportsPage />)} />
                    <Route
                      path="/planos/:id/relatorios/:slotId"
                      element={protegida(<ReportSlotPage />)}
                    />
                    <Route path="/revisoes" element={protegida(<ReviewQueuePage />)} />
                    <Route path="/revisoes/:reportId" element={protegida(<ReportReviewPage />)} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </div>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
