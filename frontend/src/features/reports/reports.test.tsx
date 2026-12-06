import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityDraft } from '../plans/planTypes';
import { compressReportImage } from './imageCompression';
import { ReportForm } from './ReportForm';
import { atividadesDoPeriodo, situacaoDoPrazo } from './reportUtils';

describe('Fase 1B — Testes de unidade do Frontend (T-FE-1B-01 a T-FE-1B-05)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('T-FE-1B-01: situacaoDoPrazo cobre os 7 casos e a fronteira due_date == hoje', () => {
    const hoje = '2026-10-10';

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-15', due_date: '2026-10-20', report_status: null },
        hoje,
      ),
    ).toBe('futuro');

    // Fronteira: due_date == hoje continua "aberto"
    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-10', report_status: null },
        hoje,
      ),
    ).toBe('aberto');

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-09', report_status: null },
        hoje,
      ),
    ).toBe('atrasado');

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-09', report_status: 'SUBMITTED' },
        hoje,
      ),
    ).toBe('enviado');

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-09', report_status: 'NEEDS_ADJUSTMENT' },
        hoje,
      ),
    ).toBe('ajuste');

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-09', report_status: 'SCOPE_ALERT' },
        hoje,
      ),
    ).toBe('desvio');

    expect(
      situacaoDoPrazo(
        { period_start: '2026-10-01', due_date: '2026-10-09', report_status: 'VALIDATED' },
        hoje,
      ),
    ).toBe('validado');
  });

  it('T-FE-1B-02: atividadesDoPeriodo cobre mês único, virada de mês e atividade de 1 mês', () => {
    const atividades = [
      { id: 'a1', start_month: 1, end_month: 1 },
      { id: 'a2', start_month: 1, end_month: 3 },
      { id: 'a3', start_month: 2, end_month: 2 },
      { id: 'a4', start_month: 4, end_month: 6 },
    ];

    // Período dentro do mês 1 (setembro/2026)
    expect(
      atividadesDoPeriodo(atividades, '2026-09-01', '2026-09-07', '2026-09-13').map((a) => a.id),
    ).toEqual(['a1', 'a2']);

    // Período que cruza a virada do mês 1 para o mês 2 (setembro → outubro/2026)
    expect(
      atividadesDoPeriodo(atividades, '2026-09-01', '2026-09-28', '2026-10-04').map((a) => a.id),
    ).toEqual(['a1', 'a2', 'a3']);

    // Período dentro do mês 2 (outubro/2026): inclui atividade de 1 mês só (a3) e exclui a1
    expect(
      atividadesDoPeriodo(atividades, '2026-09-01', '2026-10-05', '2026-10-11').map((a) => a.id),
    ).toEqual(['a2', 'a3']);
  });

  it('T-FE-1B-03: compressReportImage envia maxWidthOrHeight=1280, quality=0.75 e image/webp, converte HEIC e recusa não-imagem', async () => {
    const mockCompress = vi.fn(async () => new Blob(['webp-bytes'], { type: 'image/webp' }));
    const mockHeic = vi.fn(async () => new Blob(['jpeg-bytes'], { type: 'image/jpeg' }));

    const fotoJpg = new File(['raw-jpg'], 'bancada.jpg', { type: 'image/jpeg' });
    const resultadoJpg = await compressReportImage(fotoJpg, {
      compress: mockCompress,
      convertHeic: mockHeic,
    });

    expect(mockHeic).not.toHaveBeenCalled();
    expect(mockCompress).toHaveBeenCalledTimes(1);
    expect(mockCompress).toHaveBeenCalledWith(
      fotoJpg,
      expect.objectContaining({
        maxWidthOrHeight: 1280,
        fileType: 'image/webp',
        initialQuality: 0.75,
        maxSizeMB: 0.15,
      }),
    );
    expect(resultadoJpg.type).toBe('image/webp');
    expect(resultadoJpg.name).toBe('bancada.webp');

    // T-FE-1C-C1: quando a 1ª tentativa passa de 150 KB, refaz uma única vez com qualidade 0,6
    mockCompress.mockReset();
    mockCompress
      .mockResolvedValueOnce(new Blob([new Uint8Array(180 * 1024)], { type: 'image/webp' }))
      .mockResolvedValueOnce(new Blob([new Uint8Array(120 * 1024)], { type: 'image/webp' }));

    const fotoGrande = new File(['raw-big'], 'microscopio.jpg', { type: 'image/jpeg' });
    const resultadoRetry = await compressReportImage(fotoGrande, {
      compress: mockCompress,
      convertHeic: mockHeic,
    });
    expect(mockCompress).toHaveBeenCalledTimes(2);
    expect(mockCompress).toHaveBeenNthCalledWith(
      1,
      fotoGrande,
      expect.objectContaining({ maxWidthOrHeight: 1280, initialQuality: 0.75, maxSizeMB: 0.15 }),
    );
    expect(mockCompress).toHaveBeenNthCalledWith(
      2,
      fotoGrande,
      expect.objectContaining({ maxWidthOrHeight: 1280, initialQuality: 0.6, maxSizeMB: 0.15 }),
    );
    expect(resultadoRetry.size).toBe(120 * 1024);

    // Arquivo HEIC passa por heic2any antes da compressão WebP
    mockCompress.mockReset();
    mockCompress.mockResolvedValue(new Blob(['webp-bytes'], { type: 'image/webp' }));
    const fotoHeic = new File(['raw-heic'], 'IMG_0042.HEIC', { type: 'image/heic' });
    const resultadoHeic = await compressReportImage(fotoHeic, {
      compress: mockCompress,
      convertHeic: mockHeic,
    });

    expect(mockHeic).toHaveBeenCalledTimes(1);
    expect(mockCompress).toHaveBeenCalledTimes(1);
    expect(resultadoHeic.type).toBe('image/webp');

    // Arquivo não-imagem é recusado com mensagem clara
    const arquivoPdf = new File(['%PDF-1.4'], 'artigo.pdf', { type: 'application/pdf' });
    await expect(
      compressReportImage(arquivoPdf, { compress: mockCompress, convertHeic: mockHeic }),
    ).rejects.toThrow(/apenas arquivos de imagem/i);
  });

  it('T-FE-1B-04: colar imagem (paste) adiciona miniatura e a 7ª imagem é recusada com mensagem', async () => {
    const atividades: ActivityDraft[] = [
      {
        id: 'act-1',
        step_id: null,
        title: 'Leitura dirigida',
        category: 'METHODOLOGY',
        start_month: 1,
        end_month: 6,
        position: 1,
        parent_id: null,
        level: 'MACRO',
        start_date: null,
        end_date: null,
        is_milestone: false,
        responsible_id: null,
      },
    ];

    let seq = 0;
    const uploadMock = vi.fn(async () => {
      seq += 1;
      return {
        storage_path: `plan-1/slot-1/img-${seq}.webp`,
        sizeBytes: 42_000,
        previewUrl: `data:image/webp;base64,img${seq}`,
      };
    });

    render(
      <ReportForm
        planId="plan-1"
        slotId="slot-1"
        planStartDate="2026-09-01"
        periodStart="2026-09-01"
        periodEnd="2026-09-06"
        dueDate="2026-09-04"
        requireImage={false}
        scheduleActivities={atividades}
        onSubmitReport={async () => undefined}
        uploadImageFn={uploadMock}
        removeImageFn={async () => undefined}
      />,
    );

    const dropZone = screen.getByLabelText(/Área para soltar ou colar imagens/i);

    // Cola 1 imagem via clipboardData.files -> miniatura aparece
    const primeira = new File(['a'], 'print-1.png', { type: 'image/png' });
    fireEvent.paste(dropZone, { clipboardData: { files: [primeira] } });

    expect(await screen.findByAltText('Miniatura da imagem 1')).toBeInTheDocument();

    // Cola mais 6 imagens (totalizando 7 tentativas): 5 entram (total 6) e a 7ª é recusada
    const lote = Array.from(
      { length: 6 },
      (_, idx) => new File(['x'], `print-${idx + 2}.png`, { type: 'image/png' }),
    );
    fireEvent.paste(dropZone, { clipboardData: { files: lote } });

    expect(await screen.findByText(/no máximo 6 imagens/i)).toBeInTheDocument();
    await waitFor(() => expect(uploadMock).toHaveBeenCalledTimes(6));
    expect(screen.getByText('Imagens (6/6)')).toBeInTheDocument();
  });

  it('T-FE-1B-05: com require_image, botão de enviar fica desativado sem imagem e libera após upload', async () => {
    const user = userEvent.setup();
    const atividades: ActivityDraft[] = [
      {
        id: 'act-1',
        step_id: null,
        title: 'Experimento 1',
        category: 'METHODOLOGY',
        start_month: 1,
        end_month: 6,
        position: 1,
        parent_id: null,
        level: 'MACRO',
        start_date: null,
        end_date: null,
        is_milestone: false,
        responsible_id: null,
      },
    ];

    const uploadMock = vi.fn(async () => ({
      storage_path: 'plan-1/slot-1/foto.webp',
      sizeBytes: 31_000,
      previewUrl: 'data:image/webp;base64,ok',
    }));

    render(
      <ReportForm
        planId="plan-1"
        slotId="slot-1"
        planStartDate="2026-09-01"
        periodStart="2026-09-01"
        periodEnd="2026-09-06"
        dueDate="2026-09-04"
        requireImage={true}
        scheduleActivities={atividades}
        onSubmitReport={async () => undefined}
        uploadImageFn={uploadMock}
        removeImageFn={async () => undefined}
      />,
    );

    const submitButton = screen.getByRole('button', { name: 'Enviar relatório' });
    expect(submitButton).toBeDisabled();
    expect(screen.getByText(/exige ao menos uma imagem/i)).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Tirar foto ou escolher imagem');
    const foto = new File(['jpg'], 'evidencia.jpg', { type: 'image/jpeg' });
    await user.upload(fileInput, foto);

    await waitFor(() => expect(submitButton).toBeEnabled());
  });
});
