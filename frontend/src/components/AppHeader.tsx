import { NavLink, useNavigate } from 'react-router-dom';
import { displayName, useAuth } from '../features/auth/AuthContext';
import { useMyLabs } from '../features/lab/labApi';
import { useSupervisedPlanIds } from '../features/plans/planApi';
import { useReviewQueue } from '../features/reports/reportApi';

const linkClasses = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${
    isActive ? 'bg-ink text-white' : 'text-ink hover:bg-paper'
  }`;

export function AppHeader() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const labs = useMyLabs();
  const supervisionados = useSupervisedPlanIds();
  const fila = useReviewQueue();
  const coordena = (labs.data ?? []).length > 0;
  const supervisiona = (supervisionados.data ?? []).length > 0;
  const pendentesRevisao = (fila.data ?? []).length;

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <NavLink to="/" className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-ink font-display text-sm font-bold text-white"
          >
            LM
          </span>
          <span className="font-display text-lg font-bold">lab-manager</span>
        </NavLink>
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
              <NavLink to="/diagnostico" className={linkClasses}>
                Diagnóstico
              </NavLink>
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
    </header>
  );
}
