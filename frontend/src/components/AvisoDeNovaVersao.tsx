import { useEffect, useState } from 'react';
import { Button } from './Button';
import { useClasseDeTela } from './useClasseDeTela';

const INTERVALO_MS = 60_000;

/** Pergunta ao servidor qual é a versão publicada (o /version.json do último deploy). */
async function versaoPublicada(): Promise<string | null> {
  try {
    const resposta = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resposta.ok) return null;
    const corpo = (await resposta.json()) as { versao?: unknown };
    return typeof corpo.versao === 'string' ? corpo.versao : null;
  } catch {
    return null;
  }
}

/**
 * "Nova versão disponível": aparece quando um novo commit foi publicado (o /version.json mudou)
 * ou quando um pedaço do app desta versão já não existe no servidor. "Atualizar" recarrega a
 * página com a versão nova. Não roda em desenvolvimento.
 */
export function AvisoDeNovaVersao() {
  const [nova, setNova] = useState(false);
  const [dispensado, setDispensado] = useState(false);
  const classe = useClasseDeTela();

  useEffect(() => {
    if (import.meta.env.DEV || import.meta.env.MODE === 'test') return;
    let ativo = true;
    const conferir = async () => {
      const publicada = await versaoPublicada();
      if (ativo && publicada && publicada !== __VERSAO_DO_APP__) setNova(true);
    };
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void conferir();
    };
    // Depois de um deploy, os arquivos da versão antiga somem: o import da rota falha.
    const aoFalharImport = (e: Event) => {
      e.preventDefault();
      setNova(true);
      setDispensado(false);
    };
    void conferir();
    const intervalo = window.setInterval(() => void conferir(), INTERVALO_MS);
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('vite:preloadError', aoFalharImport);
    return () => {
      ativo = false;
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('vite:preloadError', aoFalharImport);
    };
  }, []);

  if (!nova || dispensado) return null;

  return (
    <div
      role="status"
      className={`fixed z-[60] flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-painel border border-linha bg-gelo-superficie py-2 pr-2 pl-4 text-texto-pequeno text-tinta shadow-flutuante ${
        classe === 'compacta'
          ? 'bottom-[calc(4.5rem+var(--sa-base))] left-1/2 -translate-x-1/2'
          : 'bottom-[calc(1.5rem+var(--sa-base))] left-[calc(1.5rem+var(--sa-esquerda))]'
      }`}
    >
      <span>Nova versão do app disponível.</span>
      <div className="flex gap-1">
        <Button variante="discreto" onClick={() => setDispensado(true)}>
          Depois
        </Button>
        <Button onClick={() => window.location.reload()}>Atualizar</Button>
      </div>
    </div>
  );
}
