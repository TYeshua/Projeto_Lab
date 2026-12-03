import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { entrarNaDemonstracao, PERFIS_DEMO, type PerfilDemo } from '../../demo/modoDemo';

/**
 * Demonstração com dados sintéticos: abre o app num destes perfis, sem conta e sem salvar
 * nada. Para dados reais, a pessoa cria a própria conta.
 */
export function ConhecerSemConta() {
  const [abrindo, setAbrindo] = useState<PerfilDemo | null>(null);
  const [falhou, setFalhou] = useState(false);

  return (
    <section aria-labelledby="titulo-demonstracao" className="mt-8 border-t border-linha pt-6">
      <h2 id="titulo-demonstracao" className="text-texto font-semibold text-tinta">
        Conhecer sem conta
      </h2>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        Veja como o app mostra a informação para cada papel, com dados sintéticos. Nada é salvo.
      </p>
      {falhou ? (
        <div className="mt-3">
          <Aviso tom="erro">Não foi possível abrir a demonstração. Tente de novo.</Aviso>
        </div>
      ) : null}
      <ul className="mt-3 flex flex-col gap-2">
        {PERFIS_DEMO.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              disabled={abrindo !== null}
              aria-busy={abrindo === p.id || undefined}
              onClick={() => {
                setFalhou(false);
                setAbrindo(p.id);
                entrarNaDemonstracao(p.id).catch(() => {
                  setAbrindo(null);
                  setFalhou(true);
                });
              }}
              className="flex min-h-11 w-full flex-col items-start rounded-controle border border-linha-forte bg-gelo-superficie px-3 py-2 text-left transition-colors duration-[var(--duracao-rapida)] hover:bg-gelo-2 disabled:cursor-wait disabled:opacity-70"
            >
              <span className="text-texto-pequeno font-medium text-tinta">
                {p.rotulo}
                {abrindo === p.id ? ' · abrindo…' : ''}
              </span>
              <span className="text-texto-meta text-tinta-suave">{p.descricao}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
