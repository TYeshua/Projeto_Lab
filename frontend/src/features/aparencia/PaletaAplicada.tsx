// Fase 2B (H7): decide a paleta que vale agora e a aplica na página.
//  1. Pré-visualização (alguém escolhendo em "Aparência" ou na paleta do laboratório).
//  2. A escolha pessoal (pronta, própria ou "Paleta do laboratório").
//  3. Sem escolha pessoal: nas páginas de um laboratório (/lab/:id), a paleta dele.
//  4. Senão, a padrão do app (index.css).
// Também traz o tema guardado no perfil para este aparelho, uma vez por sessão.
import { useEffect, useMemo, useRef } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { aplicarPaleta } from '../../lib/paletaNaTela';
import { coresDaEscolha, cssDaPaleta, type EscolhaDePaleta } from '../../lib/paletas';
import { aplicarTema, useTema } from '../../lib/tema';
import { useMinhaAparencia, usePaletasDosLabs, usePrevia } from './aparenciaApi';

export function usePaletaEmVigor(): EscolhaDePaleta | null | 'carregando' {
  const { pathname } = useLocation();
  const previa = usePrevia();
  const minha = useMinhaAparencia();
  const labs = usePaletasDosLabs();
  if (minha.isLoading || labs.isLoading) return 'carregando';
  const lista = labs.data ?? [];
  const daRota = matchPath('/lab/:labId/*', pathname)?.params.labId;
  const labDaRota = daRota && daRota !== 'projetos' ? daRota : null;
  const paletaDoLab = (id: string | null) =>
    id ? (lista.find((l) => l.id === id)?.palette ?? null) : null;
  // "Paleta do laboratório": a da página aberta; fora dela, a do primeiro laboratório que tem.
  const doLab = labDaRota
    ? paletaDoLab(labDaRota)
    : (lista.find((l) => l.palette)?.palette ?? null);
  const escolha =
    previa !== undefined ? previa : (minha.data?.palette ?? paletaDoLab(labDaRota) ?? null);
  if (escolha?.tipo === 'laboratorio') return doLab;
  return escolha;
}

export function PaletaAplicada() {
  const emVigor = usePaletaEmVigor();
  const previa = usePrevia();
  const minha = useMinhaAparencia();
  const [tema, setTema] = useTema();
  const temaTrazido = useRef(false);

  const chave = emVigor === 'carregando' ? null : JSON.stringify(coresDaEscolha(emVigor));
  const gerado = useMemo(() => {
    if (chave === null) return undefined;
    const cores = JSON.parse(chave) as ReturnType<typeof coresDaEscolha>;
    return cores ? cssDaPaleta(cores) : null;
  }, [chave]);

  useEffect(() => {
    // Enquanto o perfil carrega, fica a paleta guardada neste aparelho (sem piscar).
    if (gerado === undefined) return;
    aplicarPaleta(
      gerado ? { css: gerado.css, faixa: gerado.faixa } : { css: null },
      previa === undefined,
    );
    aplicarTema();
  }, [gerado, previa]);

  useEffect(() => {
    const t = minha.data?.theme;
    if (temaTrazido.current || !minha.data) return;
    temaTrazido.current = true;
    if (t && t !== tema) setTema(t);
  }, [minha.data, tema, setTema]);

  return null;
}
