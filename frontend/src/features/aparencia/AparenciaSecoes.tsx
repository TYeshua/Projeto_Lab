// Fase 2B (H7): "Meu perfil → Aparência" (tema e paleta pessoal) e a paleta do laboratório.
// A escolha vale na hora como pré-visualização; "Salvar" guarda; sair sem salvar desfaz.
import { useEffect, useState } from 'react';
import { Button, RadioGroup, Section, useToast } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import type { EscolhaDePaleta } from '../../lib/paletas';
import { ROTULO_TEMA, useTema, type PreferenciaTema } from '../../lib/tema';
import { useAuth } from '../auth/AuthContext';
import { useIdentidadeDoLab } from '../lab/identidade/identidadeApi';
import { useMyProfile } from '../profile/profileApi';
import {
  baixarImagem,
  definirPrevia,
  useMinhaAparencia,
  usePaletasDosLabs,
  useSalvarAparencia,
  useSalvarPaletaDoLab,
} from './aparenciaApi';
import { EscolherPaleta } from './EscolherPaleta';
import { Ajuda } from '../ajuda/Ajuda';

const mesma = (a: EscolhaDePaleta | null, b: EscolhaDePaleta | null) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Pré-visualização enquanto a seção está aberta; ao sair, volta ao que está salvo. */
function usePreviaDaSecao(escolha: EscolhaDePaleta | null, salva: EscolhaDePaleta | null) {
  useEffect(() => {
    definirPrevia(mesma(escolha, salva) ? undefined : escolha);
  }, [escolha, salva]);
  useEffect(() => () => definirPrevia(undefined), []);
}

export function AparenciaSection() {
  const toast = useToast();
  const { user } = useAuth();
  const [tema, setTema] = useTema();
  const minha = useMinhaAparencia();
  const labs = usePaletasDosLabs();
  const perfil = useMyProfile();
  const salvar = useSalvarAparencia();
  const salva = minha.data?.palette ?? null;
  const [escolha, setEscolha] = useState<EscolhaDePaleta | null>(salva);
  const [carregada, setCarregada] = useState(false);
  if (minha.isSuccess && !carregada) {
    setCarregada(true);
    setEscolha(salva);
  }
  usePreviaDaSecao(escolha, salva);

  const paletaDoLab = (labs.data ?? []).find((l) => l.palette)?.palette ?? null;
  const fotoEm = perfil.data?.avatar_updated_at;

  const guardar = (palette: EscolhaDePaleta | null, theme: PreferenciaTema) =>
    salvar.mutate(
      { palette, theme },
      {
        onSuccess: () => toast.mostrar('Aparência salva.'),
        onError: (e) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível salvar.')),
      },
    );

  return (
    <Section
      titulo="Aparência"
      ajuda={<Ajuda chave="perfil-aparencia" nome="Aparência" />}
      descricao="Vale em todos os seus aparelhos. A paleta muda na hora, para você ver antes de salvar."
    >
      <div className="flex flex-col gap-6">
        <RadioGroup<PreferenciaTema>
          nome="perfil-tema"
          legenda="Tema"
          horizontal
          valor={tema}
          onChange={(t) => {
            setTema(t);
            // O tema já vale na hora; fica guardado no perfil com a paleta salva.
            salvar.mutate({ palette: salva, theme: t });
          }}
          opcoes={(['sistema', 'claro', 'escuro'] as const).map((t) => ({
            valor: t,
            rotulo: ROTULO_TEMA[t],
          }))}
        />
        <EscolherPaleta
          nome="perfil-paleta"
          valor={escolha}
          onMudar={setEscolha}
          paletaDoLaboratorio={paletaDoLab}
          rotuloSugerir="Sugerir paleta a partir da foto"
          imagemParaSugerir={
            fotoEm && user ? () => baixarImagem('avatares', `${user.id}/avatar.webp`) : null
          }
        />
        <div className="flex flex-wrap gap-2">
          <Button
            carregando={salvar.isPending}
            disabled={mesma(escolha, salva)}
            onClick={() => guardar(escolha, tema)}
          >
            Salvar paleta
          </Button>
          <Button
            variante="secundario"
            disabled={escolha === null}
            onClick={() => setEscolha(null)}
          >
            Voltar ao padrão
          </Button>
        </div>
      </div>
    </Section>
  );
}

export function PaletaDoLaboratorioSection({ labId }: { labId: string }) {
  const toast = useToast();
  const labs = usePaletasDosLabs();
  const identidade = useIdentidadeDoLab(labId);
  const salvar = useSalvarPaletaDoLab(labId);
  const salva = (labs.data ?? []).find((l) => l.id === labId)?.palette ?? null;
  const [escolha, setEscolha] = useState<EscolhaDePaleta | null>(salva);
  const [carregada, setCarregada] = useState(false);
  if (labs.isSuccess && !carregada) {
    setCarregada(true);
    setEscolha(salva);
  }
  usePreviaDaSecao(escolha, salva);
  const logo = identidade.data?.logo_path;

  return (
    <Section
      titulo="Paleta do laboratório"
      descricao="Vale nas páginas do laboratório para quem não escolheu uma paleta pessoal, e aparece como opção para os membros."
    >
      <div className="flex flex-col gap-4">
        <EscolherPaleta
          nome="lab-paleta"
          valor={escolha}
          onMudar={setEscolha}
          rotuloSugerir="Sugerir paleta a partir do logo"
          imagemParaSugerir={logo ? () => baixarImagem('laboratorios', logo) : null}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            carregando={salvar.isPending}
            disabled={mesma(escolha, salva)}
            onClick={() =>
              salvar.mutate(escolha, {
                onSuccess: () => toast.mostrar('Paleta do laboratório salva.'),
                onError: (e) =>
                  toast.mostrar(
                    mensagemParaUsuario(
                      e,
                      'Não foi possível salvar. Confirme a verificação em duas etapas.',
                    ),
                  ),
              })
            }
          >
            Salvar paleta do laboratório
          </Button>
          <Button
            variante="secundario"
            disabled={escolha === null}
            onClick={() => setEscolha(null)}
          >
            Voltar ao padrão
          </Button>
        </div>
      </div>
    </Section>
  );
}
