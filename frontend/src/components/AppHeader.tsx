import { useState } from 'react';
import { matchPath, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useIsPlatformAdmin } from '../features/admin/adminApi';
import { displayName, useAuth } from '../features/auth/AuthContext';
import { FeedbackDialog } from '../features/feedback/FeedbackDialog';
import { useLab, useMyLabs } from '../features/lab/labApi';
import { useSupervisedPlanIds } from '../features/plans/planApi';
import { useReviewQueuePage } from '../features/reports/reportApi';

const linkClasses = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${
    isActive ? 'bg-ink text-white' : 'text-ink hover:bg-paper'
  }`;

export function AppHeader() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const labs = useMyLabs();
  const supervisionados = useSupervisedPlanIds();
  const fila = useReviewQueuePage({ limit: 1, offset: 0 });
  const isAdmin = useIsPlatformAdmin();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const coordena = (labs.data ?? []).length > 0;
  const supervisiona = (supervisionados.data ?? []).length > 0;
  const pendentesRevisao = fila.data?.total ?? 0;

  // A2: identifica o laboratório em foco quando a rota é /lab/:labId...
  const matchLab =
    matchPath('/lab/:labId/*', location.pathname) ?? matchPath('/lab/:labId', location.pathname);
  const focusedLabId =
    matchLab?.params.labId && matchLab.params.labId !== 'projetos'
      ? matchLab.params.labId
      : undefined;
  const focusedLab = useLab(focusedLabId);

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <NavLink to="/" className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-ink font-display text-sm font-bold text-white"
            >
              LM
            </span>
            <span className="font-display text-lg font-bold">lab-manager</span>
          </NavLink>
          {focusedLab.data ? (
            <span className="inline-flex items-center rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink">
              {focusedLab.data.name}
            </span>
          ) : null}
        </div>
        <nav aria-label="Navegação principal" className="flex flex-wrap items-center gap-1">
          {user ? (
            <>
              <NavLink to="/" end className={linkClasses}>
                Início
              </NavLink>
              {coordena ? (
                <NavLink to="/lab" className={linkClasses}>
                  Laboratório
                </NavLink>
              ) : null}
              {supervisiona ? (
                <NavLink to="/revisoes" className={linkClasses}>
                  Fila de revisão
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-xs font-bold text-white">
                    {pendentesRevisao}
                  </span>
                </NavLink>
              ) : null}
              {isAdmin.data === true ? (
                <NavLink to="/admin" className={linkClasses}>
                  Admin
                </NavLink>
              ) : null}
              <NavLink to="/perfil" className={linkClasses}>
                Meu perfil
              </NavLink>
              <NavLink to="/diagnostico" className={linkClasses}>
                Diagnóstico
              </NavLink>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-paper"
                onClick={() => setFeedbackOpen(true)}
              >
                Dar opinião
              </button>
              <span className="hidden px-2 text-sm text-muted md:inline">{displayName(user)}</span>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-paper"
                onClick={() => {
                  void signOut().then(() => {
                    navigate('/entrar', { replace: true, state: null });
                  });
                }}
              >
                Sair
              </button>
            </>
          ) : (
            <>
              <NavLink to="/entrar" className={linkClasses}>
                Entrar
              </NavLink>
              <NavLink to="/cadastro" className={linkClasses}>
                Criar conta
              </NavLink>
            </>
          )}
        </nav>
      </div>
      {user ? (
        <FeedbackDialog
          open={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          page={location.pathname}
          labId={focusedLabId ?? null}
        />
      ) : null}
    </header>
  );
}
