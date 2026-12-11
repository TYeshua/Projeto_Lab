// Modo teste: o guia detalhado (guia.md), aberto pelo botão "Como funciona" em Meu perfil.
import { useMemo, useState } from 'react';
import { Button, Dialog } from '../../components';
import { lerManual } from '../ajuda/markdown';
import textoDoGuia from './guia.md?raw';

export function GuiaDoModoTeste() {
  const [aberto, setAberto] = useState(false);
  const { blocos } = useMemo(() => lerManual(textoDoGuia), []);
  return (
    <>
      <Button variante="secundario" onClick={() => setAberto(true)}>
        Como funciona o Modo teste
      </Button>
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Como funciona o Modo teste"
        descricao="O guia completo: o que vem pronto, como trocar de conta, prazos, e-mails e o que é apagado."
        largura="larga"
        folha
      >
        <article className="flex flex-col gap-4 text-texto leading-relaxed text-tinta">
          {blocos}
        </article>
      </Dialog>
    </>
  );
}
