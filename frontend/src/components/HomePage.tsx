import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-14">
      <section className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs sm:p-10">
        <p className="font-mono text-xs font-semibold tracking-widest text-blue-800 uppercase">
          Ambiente Acadêmico · Fase 0
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Em construção
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-700">
          A fundação arquitetural do <strong>lab-manager</strong> está operacional: banco de dados
          com isolamento por Row Level Security no Supabase e motor Python puro executando no
          navegador via Web Worker (Pyodide).
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-4">
          <Link
            to="/diagnostico"
            className="inline-flex items-center justify-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Abrir painel de diagnóstico
          </Link>
        </div>
      </section>
    </main>
  );
}
