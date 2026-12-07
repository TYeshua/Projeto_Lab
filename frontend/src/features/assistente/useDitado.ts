// Ditado pela voz com o reconhecimento de fala do navegador (Chrome, Edge e Safari). O áudio é
// processado pelo navegador (no Chrome, pelos servidores do Google); o lab-manager não recebe
// nem guarda o áudio. Onde não há suporte (Firefox), o botão não aparece.
import { useCallback, useEffect, useRef, useState } from 'react';

interface ResultadoDeFala {
  isFinal: boolean;
  0: { transcript: string };
}
interface EventoDeFala {
  resultIndex: number;
  results: ArrayLike<ResultadoDeFala>;
}
interface Reconhecedor {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: EventoDeFala) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}
type ConstrutorDeReconhecedor = new () => Reconhecedor;

function construtor(): ConstrutorDeReconhecedor | null {
  const w = window as unknown as {
    SpeechRecognition?: ConstrutorDeReconhecedor;
    webkitSpeechRecognition?: ConstrutorDeReconhecedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useDitado(onTexto: (texto: string) => void) {
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef<Reconhecedor | null>(null);
  const suportado = typeof window !== 'undefined' && construtor() !== null;

  const parar = useCallback(() => {
    ref.current?.stop();
  }, []);

  const comecar = useCallback(() => {
    const C = construtor();
    if (!C) return;
    setErro(null);
    const r = new C();
    r.lang = 'pt-BR';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      let texto = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res?.isFinal) texto += res[0].transcript;
      }
      if (texto.trim()) onTexto(texto.trim());
    };
    r.onerror = (e) =>
      setErro(
        e.error === 'not-allowed'
          ? 'O navegador não liberou o microfone. Permita o acesso e tente de novo.'
          : 'Não entendi o áudio. Tente de novo, falando mais perto do microfone.',
      );
    r.onend = () => setOuvindo(false);
    ref.current = r;
    setOuvindo(true);
    r.start();
  }, [onTexto]);

  useEffect(() => () => ref.current?.stop(), []);

  return { suportado, ouvindo, erro, comecar, parar };
}
