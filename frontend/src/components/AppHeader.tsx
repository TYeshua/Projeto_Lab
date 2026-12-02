import { Link, useLocation } from 'react-router-dom';

export function AppHeader() {
  const location = useLocation();
  const onDiagnostico = location.pathname === '/diagnostico';

  return (
    <header className="lab-grid-header border-b border-slate-200">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-900 bg-slate-900 font-mono text-xs font-bold tracking-wider text-white"
          >
            LM
          </span>
          <div>
            <Link
              to="/"
              className="text-base font-semibold tracking-tight text-slate-950 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              lab-manager
            </Link>
            <p className="font-mono text-xs text-slate-600">FASE 0 · INFRAESTRUTURA BASE</p>
          </div>
        </div>

        <nav aria-label="Navegação principal" className="flex items-center gap-2">
          <Link
            to="/"
            aria-current={!onDiagnostico ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              !onDiagnostico
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
            }`}
          >
            Início
          </Link>
          <Link
            to="/diagnostico"
            aria-current={onDiagnostico ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              onDiagnostico
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
            }`}
          >
            Diagnóstico
          </Link>
        </nav>
      </div>
    </header>
  );
}
