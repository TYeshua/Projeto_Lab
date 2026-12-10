// Fase 2B (H1.3): a coordenação corrige o relatório de outra pessoa em qualquer estado
// (inclusive validado) e retira evidências. A versão anterior fica guardada e o autor é avisado.
import { useState } from 'react';
import { Aviso, Button, Data, Panel, TextAreaField, TextField, useToast } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import type { PeriodicReportDetail } from '../../types/domain';
import { removeEvidenceObject, uploadCompressedEvidence } from './reportApi';
import { isSupportedImageFile } from './imageCompression';
import {
  useCorrigirRelatorio,
  useIncluirEvidencia,
  useRetirarEvidencia,
  useVersoesDoRelatorio,
} from '../plans/coordenacaoApi';

export function CorrecaoPelaCoordenacao({ report }: { report: PeriodicReportDetail }) {
  const toast = useToast();
  const corrigir = useCorrigirRelatorio(report.id);
  const retirar = useRetirarEvidencia();
  const incluir = useIncluirEvidencia(report.id);
  const [enviandoImagem, setEnviandoImagem] = useState(false);
  const [erroImagem, setErroImagem] = useState<string | null>(null);
  const versoes = useVersoesDoRelatorio(report.id);
  const [aberto, setAberto] = useState(false);
  const [feito, setFeito] = useState(report.did_text);
  const [travas, setTravas] = useState(report.blocked_text ?? '');
  const [proximo, setProximo] = useState(report.next_text ?? '');
  const [avancos, setAvancos] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (report.activities ?? []).map((a) => [a.id, String(a.reported_progress ?? 0)]),
    ),
  );
  const [motivo, setMotivo] = useState('');
  const [motivoEvidencia, setMotivoEvidencia] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const motivoOk = motivo.trim().length >= 10;

  const salvar = () => {
    if (!motivoOk) {
      setErro('Explique a correção em pelo menos 10 caracteres.');
      return;
    }
    if (!feito.trim()) {
      setErro('O que foi feito não pode ficar vazio.');
      return;
    }
    setErro(null);
    corrigir.mutate(
      {
        patch: {
          did_text: feito.trim(),
          blocked_text: travas.trim(),
          next_text: proximo.trim(),
          activities: Object.entries(avancos).map(([id, v]) => ({
            id,
            reported_progress: Math.max(0, Math.min(100, Number(v) || 0)),
          })),
        },
        motivo: motivo.trim(),
      },
      {
        onSuccess: () => {
          setAberto(false);
          setMotivo('');
          toast.mostrar('Relatório corrigido. O autor foi avisado.');
        },
      },
    );
  };

  return (
    <div className="mt-10">
      <Panel tom="superficie" aria-labelledby="correcao-coordenacao">
        <h2 id="correcao-coordenacao" className="text-texto font-semibold text-tinta">
          Correção pela coordenação
        </h2>
        <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
          Você pode corrigir este relatório mesmo validado. O texto anterior fica guardado como
          versão e o autor recebe um aviso com o motivo.
        </p>

        {aberto ? (
          <form
            className="mt-4 flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              salvar();
            }}
          >
            <TextAreaField
              id="corr-feito"
              label="O que foi feito"
              rows={4}
              value={feito}
              onChange={(e) => setFeito(e.target.value)}
            />
            <TextAreaField
              id="corr-travas"
              label="O que travou"
              rows={2}
              value={travas}
              onChange={(e) => setTravas(e.target.value)}
            />
            <TextAreaField
              id="corr-proximo"
              label="Próximos passos"
              rows={2}
              value={proximo}
              onChange={(e) => setProximo(e.target.value)}
            />
            {(report.activities ?? []).length > 0 ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-texto-pequeno font-semibold text-tinta">
                  Avanço informado (%)
                </legend>
                {(report.activities ?? []).map((a) => (
                  <TextField
                    key={a.id}
                    id={`corr-avanco-${a.id}`}
                    label={a.activity?.title ?? a.out_of_scope_title ?? 'Atividade'}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={avancos[a.id] ?? ''}
                    onChange={(e) => setAvancos((s) => ({ ...s, [a.id]: e.target.value }))}
                  />
                ))}
              </fieldset>
            ) : null}
            <TextAreaField
              id="corr-motivo"
              label="Motivo da correção"
              rows={2}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              error={erro ?? undefined}
            />
            {corrigir.error ? (
              <Aviso tom="erro">
                {mensagemParaUsuario(corrigir.error, 'Não foi possível corrigir o relatório.')}
              </Aviso>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" carregando={corrigir.isPending}>
                Salvar correção
              </Button>
              <Button variante="discreto" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-4">
            <Button variante="secundario" onClick={() => setAberto(true)}>
              Corrigir como coordenação
            </Button>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 border-t border-linha pt-5">
          <h3 className="text-texto font-semibold text-tinta">Imagens do relatório</h3>
          <TextField
            id="corr-motivo-evidencia"
            label="Motivo para incluir ou retirar imagens"
            hint="Pelo menos 10 caracteres. Fica na versão guardada e no aviso ao autor."
            value={motivoEvidencia}
            onChange={(e) => setMotivoEvidencia(e.target.value)}
          />
          <input
            id="corr-incluir-imagem"
            type="file"
            accept="image/*"
            aria-label="Escolher imagem para incluir no relatório"
            disabled={enviandoImagem || motivoEvidencia.trim().length < 10}
            className="text-texto-pequeno"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = '';
              if (!arquivo) return;
              if (!isSupportedImageFile(arquivo)) {
                setErroImagem('Escolha uma imagem (JPG, PNG, WebP ou HEIC).');
                return;
              }
              setErroImagem(null);
              setEnviandoImagem(true);
              void uploadCompressedEvidence(report.plan_id, report.slot_id, arquivo)
                .then((up) =>
                  incluir
                    .mutateAsync({
                      caminho: up.storage_path,
                      legenda: '',
                      motivo: motivoEvidencia.trim(),
                    })
                    .catch((err: unknown) => {
                      void removeEvidenceObject(up.storage_path).catch(() => undefined);
                      throw err;
                    }),
                )
                .then(() => toast.mostrar('Imagem incluída. O autor foi avisado.'))
                .catch((err: unknown) =>
                  setErroImagem(mensagemParaUsuario(err, 'Não foi possível incluir a imagem.')),
                )
                .finally(() => setEnviandoImagem(false));
            }}
          />
          {erroImagem ? <Aviso tom="erro">{erroImagem}</Aviso> : null}
        </div>

        {(report.evidences ?? []).length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-texto-pequeno text-tinta-suave">
              Evidências atuais. Retirar uma (por exemplo, com dado pessoal de terceiros) guarda a
              versão anterior.
            </p>
            <ul className="divide-y divide-linha rounded-painel border border-linha">
              {(report.evidences ?? []).map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <span className="min-w-0 break-all text-texto-pequeno text-tinta">
                    {ev.caption || ev.url || ev.storage_path?.split('/').pop() || 'Evidência'}
                  </span>
                  <Button
                    variante="discreto"
                    disabled={motivoEvidencia.trim().length < 10}
                    carregando={retirar.isPending && retirar.variables?.evidenciaId === ev.id}
                    onClick={() =>
                      retirar.mutate(
                        {
                          evidenciaId: ev.id,
                          caminho: ev.storage_path,
                          motivo: motivoEvidencia.trim(),
                        },
                        { onSuccess: () => toast.mostrar('Evidência retirada.') },
                      )
                    }
                  >
                    Retirar
                  </Button>
                </li>
              ))}
            </ul>
            {retirar.error ? (
              <Aviso tom="erro">
                {mensagemParaUsuario(retirar.error, 'Não foi possível retirar a evidência.')}
              </Aviso>
            ) : null}
          </div>
        ) : null}

        {(versoes.data ?? []).length > 0 ? (
          <details className="mt-6 border-t border-linha pt-5">
            <summary className="cursor-pointer text-texto-pequeno font-semibold text-tinta">
              Versões anteriores ({versoes.data?.length})
            </summary>
            <ol className="mt-3 flex flex-col gap-4">
              {(versoes.data ?? []).map((v) => (
                <li key={v.version_number} className="text-texto-pequeno text-tinta">
                  <p className="font-medium">
                    Versão {v.version_number} · <Data valor={v.created_at} formato="dataHora" />
                  </p>
                  <p className="text-tinta-suave">Motivo: {v.reason}</p>
                  <p className="medida mt-1 whitespace-pre-wrap">{v.snapshot.did_text}</p>
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </Panel>
    </div>
  );
}
