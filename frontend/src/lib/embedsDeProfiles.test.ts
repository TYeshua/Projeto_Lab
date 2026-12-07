import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Toda consulta que embute `profiles` nomeia a chave estrangeira (`profiles!<chave>(...)`).
// Sem isso, uma tabela nova que ligue outra tabela a profiles (como work_plan_members, que
// liga work_plans a profiles) torna o embed ambíguo, e o PostgREST responde 300 só no banco
// real (o modo de demonstração não percebe). Foi o que quebrou o início na fusão do PR #5.
function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe('embeds de profiles', () => {
  it('nomeiam a chave estrangeira', () => {
    const sem = arquivos(join(process.cwd(), 'src')).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((linha, i) => ({ f, i: i + 1, linha }))
        .filter(({ linha }) => /:\s*profiles\(/.test(linha)),
    );
    expect(sem.map(({ f, i }) => `${f}:${i}`)).toEqual([]);
  });
});
