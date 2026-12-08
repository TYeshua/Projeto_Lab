// Fase 2A (IA-4c): enviar o convite do projeto por e-mail, pelo Gmail de quem convida.
// O lab-manager não tem serviço de e-mail próprio: a mensagem sai da conta Google da própria
// coordenação (escopo gmail.send, pedido só aqui). O banco confere a permissão e o limite.
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Aviso, Button, Dialog, TextAreaField } from '../../components';
import { db, mensagemParaUsuario } from '../../lib/db';
import { useConectarGoogle, useGmailAtivo, useMinhasConexoes } from '../conexoes/conexoesApi';
import { inviteLink } from '../lab/labApi';
import { lerEmails } from './emails';

interface Resultado {
  enviados: string[];
  falhas: string[];
  recusados: string[];
}

async function erroDaFuncao(error: unknown): Promise<string> {
  const contexto = (error as { context?: Response } | null)?.context;
  if (contexto && typeof contexto.json === 'function') {
    const corpo = (await contexto.json().catch(() => null)) as { erro?: string } | null;
    if (corpo?.erro) return corpo.erro;
  }
  return 'Não foi possível enviar agora. Tente de novo.';
}

export function EnviarConvitePorEmail({
  code,
  aberto,
  onFechar,
}: {
  code: string;
  aberto: boolean;
  onFechar: () => void;
}) {
  const location = useLocation();
  const conexoes = useMinhasConexoes();
  const gmailAtivo = useGmailAtivo();
  const conectar = useConectarGoogle();
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const emails = lerEmails(texto);
  const googleConectado = (conexoes.data ?? []).some((c) => c.provider === 'GOOGLE');

  const permitir = () =>
    conectar.mutate({ gmail: true, volta: `${location.pathname}${location.search}` });

  const enviar = async () => {
    setErro(null);
    setResultado(null);
    setEnviando(true);
    const { data, error } = await db().functions.invoke<Resultado>(
      'conexoes-oauth/enviar-convite',
      {
        method: 'POST',
        body: { code, emails },
      },
    );
    setEnviando(false);
    if (error || !data) {
      setErro(await erroDaFuncao(error));
      return;
    }
    setResultado(data);
    if (data.enviados.length > 0 && data.falhas.length === 0 && data.recusados.length === 0) {
      setTexto('');
    }
  };

  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      titulo="Enviar convite por e-mail"
      descricao="O convite sai do seu Gmail, como uma mensagem sua, com o link para entrar no projeto."
      folha
    >
      <div className="flex flex-col gap-4">
        {!gmailAtivo ? (
          <Aviso tom="info" titulo="Permita o envio pelo seu Gmail (uma vez)">
            {googleConectado
              ? 'Sua agenda Google já está conectada; falta permitir o envio de e-mails.'
              : 'Você vai conectar a sua conta Google.'}{' '}
            O lab-manager só envia, pelo seu Gmail, os convites que você mandar daqui. Não lemos
            seus e-mails.
            <div className="mt-3">
              <Button variante="principal" carregando={conectar.isPending} onClick={permitir}>
                Permitir envio pelo Gmail
              </Button>
            </div>
          </Aviso>
        ) : null}

        <TextAreaField
          id={`convite-emails-${code}`}
          label="E-mails de quem você quer convidar"
          hint="Um por linha, ou separados por vírgula. Até 20 de cada vez."
          rows={4}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={!gmailAtivo}
        />

        <p className="medida text-texto-meta text-tinta-suave">
          A mensagem traz o nome do projeto e do laboratório, o papel, a validade do convite e o
          link: <span className="dado break-all">{inviteLink(code)}</span>
        </p>

        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        {conectar.isError ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(conectar.error, 'Não foi possível abrir o Google.')}
          </Aviso>
        ) : null}
        {resultado ? (
          <Aviso
            tom={resultado.falhas.length || resultado.recusados.length ? 'atencao' : 'sucesso'}
            titulo={
              resultado.enviados.length === 1
                ? 'Convite enviado para 1 pessoa.'
                : `Convite enviado para ${resultado.enviados.length} pessoas.`
            }
          >
            {resultado.falhas.length > 0 ? (
              <p>O Gmail não aceitou: {resultado.falhas.join(', ')}. Tente de novo.</p>
            ) : null}
            {resultado.recusados.length > 0 ? (
              <p>Não parecem e-mails: {resultado.recusados.join(', ')}.</p>
            ) : null}
          </Aviso>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={onFechar}>
            Fechar
          </Button>
          <Button
            variante="principal"
            carregando={enviando}
            disabled={!gmailAtivo || emails.length === 0 || emails.length > 20}
            onClick={() => void enviar()}
          >
            {emails.length > 1 ? `Enviar para ${emails.length} pessoas` : 'Enviar convite'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
