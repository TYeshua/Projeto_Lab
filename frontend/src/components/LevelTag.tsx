import { ACADEMIC_LEVEL_LABEL } from '../lib/academicLevel';
import type { AcademicLevel } from '../types/domain';

/** Nível acadêmico: texto discreto com borda fina. Nível não é status. */
export function LevelTag({ level }: { level: AcademicLevel | null | undefined }) {
  if (!level) return null;
  return (
    <span className="inline-flex items-center rounded-selo border border-linha px-1.5 text-texto-meta whitespace-nowrap text-tinta-suave">
      {ACADEMIC_LEVEL_LABEL[level]}
    </span>
  );
}
