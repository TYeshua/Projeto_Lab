import { useState } from 'react';
import { Button } from '../../components/Button';

/**
 * Erro devolvido pelo Supabase Auth na volta do Google (?error_description= ou #error_description=).
 * Fica neste arquivo pequeno porque a tela de entrada precisa dele ao abrir.
 */
export function erroNaVoltaDoGoogle(local: Location = window.location): string | null {
  const bruto = `${local.search}&${local.hash.replace(/^#/, '')}`;
  if (!/error_description=|error=access_denied/.test(bruto)) return null;
  if (/access_denied/.test(bruto)) return 'Entrada com o Google cancelada.';
  return 'Não foi possível entrar com o Google. Tente de novo ou entre com e-mail e senha.';
}

/** "Entrar com Google" (H0.3): marca oficial em SVG estático; o código de OAuth vem no clique. */
export function BotaoGoogle({
  rotulo = 'Entrar com Google',
  onErro,
}: {
  rotulo?: string;
  onErro: (mensagem: string) => void;
}) {
  const [indo, setIndo] = useState(false);
  return (
    <Button
      type="button"
      variante="secundario"
      largo
      carregando={indo}
      onClick={() => {
        setIndo(true);
        void import('./entrarComGoogle')
          .then((m) => m.entrarComGoogle())
          .catch(() => 'Sem conexão com o servidor. Confira a internet e tente de novo.')
          .then((erro) => {
            if (!erro) return;
            onErro(erro);
            setIndo(false);
          });
      }}
    >
      <img src="/marcas/google.svg" alt="" width={18} height={18} />
      {rotulo}
    </Button>
  );
}
