// Fase 2B (H5): /descadastrar?t=... — o link de um clique no rodapé de cada e-mail. Funciona sem
// entrar: o token (só o hash fica no banco) diz a pessoa e o tipo de aviso, que passa a "só no app".
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Aviso, Carregando, Logo, Pagina } from '../../components';
import { db } from '../../lib/db';
import { ROTULO_TIPO, type TipoNotificacao } from './notificacoesApi';

type Estado = { tipo: 'carregando' } | { tipo: 'ok'; kind: string } | { tipo: 'erro' };

export function DescadastrarPage() {
  const [busca] = useSearchParams();
  const token = busca.get('t') ?? '';
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
    void db()
      .rpc('email_unsubscribe', { p_token: token })
      .then(({ data, error }) => {
        const r = data as { ok: boolean; tipo?: string } | null;
        setEstado(!error && r?.ok ? { tipo: 'ok', kind: r.tipo ?? '' } : { tipo: 'erro' });
      });
  }, [token]);

  return (
    <>
      <div className="flex h-14 items-center bg-faixa-escura px-4 text-sobre-petroleo lg:px-8">
        <Link to="/" aria-label="lab-manager, ir para o início" className="rounded-controle">
          <Logo />
        </Link>
      </div>
      <Pagina titulo="Avisos por e-mail" largura="estreita">
        <div aria-live="polite">
          {estado.tipo === 'carregando' ? (
            <Carregando rotulo="Descadastrando…" />
          ) : estado.tipo === 'ok' ? (
            <Aviso
              tom="sucesso"
              titulo="Pronto, você não recebe mais este tipo de aviso por e-mail."
            >
              {ROTULO_TIPO[estado.kind as TipoNotificacao] ?? 'Este tipo de aviso'} continua
              aparecendo no app. Para mudar de novo, entre e abra{' '}
              <Link to="/perfil#notificacoes-email" className="font-medium underline">
                Meu perfil → Notificações por e-mail
              </Link>
              .
            </Aviso>
          ) : (
            <Aviso tom="erro" titulo="Este link de descadastro não vale.">
              Ele pode estar incompleto. Entre no app e ajuste em{' '}
              <Link to="/perfil#notificacoes-email" className="font-medium underline">
                Meu perfil → Notificações por e-mail
              </Link>
              .
            </Aviso>
          )}
        </div>
      </Pagina>
    </>
  );
}
