// Gera src/components/icones.ts a partir de @phosphor-icons/react (versão exata no package.json),
// levando só o peso "regular" de cada ícone (e "bold" quando pedido). Cada ícone do pacote traz
// os seis pesos; levar só um corta o JavaScript inicial dentro do orçamento da seção 9.
// Uso: node scripts/extrair-icones.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFS = join(RAIZ, 'node_modules', '@phosphor-icons', 'react', 'dist', 'defs');
const VERSAO = JSON.parse(
  readFileSync(join(RAIZ, 'node_modules', '@phosphor-icons', 'react', 'package.json'), 'utf8'),
).version;

/** Ícones usados no app; `bold` quando o desenho precisa do traço mais forte. */
const ICONES = {
  ArrowClockwise: [],
  ArrowDown: [],
  ArrowLeft: [],
  ArrowRight: [],
  ArrowSquareOut: [],
  ArrowUp: [],
  Bell: [],
  CalendarBlank: [],
  Camera: [],
  CaretDoubleLeft: [],
  CaretDoubleRight: [],
  CaretDown: [],
  CaretLeft: [],
  CaretRight: [],
  ChartBar: [],
  ChatCircleText: [],
  ChatsCircle: [],
  Check: ['bold'],
  CheckCircle: [],
  CheckSquare: [],
  Circle: [],
  CircleDashed: [],
  Clock: [],
  ClockCounterClockwise: [],
  Copy: [],
  Desktop: [],
  DotsThree: [],
  DownloadSimple: [],
  FileText: [],
  FlagBanner: [],
  Flask: [],
  FolderSimple: [],
  FunnelSimple: [],
  Gauge: [],
  HourglassMedium: [],
  House: [],
  Image: [],
  Info: [],
  Link: [],
  MagnifyingGlass: [],
  MapPin: [],
  Megaphone: [],
  Microphone: [],
  Moon: [],
  Notebook: [],
  Paperclip: [],
  PauseCircle: [],
  PencilSimpleLine: [],
  Plus: [],
  Prohibit: [],
  Pulse: [],
  QrCode: [],
  Scales: [],
  SignOut: [],
  Sparkle: [],
  Sun: [],
  Trash: [],
  Tray: [],
  UserCircle: [],
  Users: [],
  UsersThree: [],
  VideoCamera: [],
  Warning: [],
  WarningCircle: [],
  X: [],
  XCircle: [],
};

function pesos(nome, lista) {
  const fonte = readFileSync(join(DEFS, `${nome}.es.js`), 'utf8');
  const saida = {};
  for (const peso of ['regular', ...lista]) {
    const ini = fonte.indexOf(`"${peso}",`);
    if (ini < 0) throw new Error(`${nome}: peso ${peso} não encontrado`);
    const fim = fonte.indexOf('\n  ]', ini);
    const trecho = fonte.slice(ini, fim);
    const elementos = [...trecho.matchAll(/\b\w+\.createElement\("(\w+)", (\{[^}]*\})\)/g)].map(
      (m) => [
        m[1],
        // Objeto literal simples (chaves sem aspas) do próprio pacote, avaliado no build.
        new Function(`return ${m[2]}`)(),
      ],
    );
    if (elementos.length === 0) throw new Error(`${nome}: nenhum elemento em ${peso}`);
    saida[peso] = elementos;
  }
  return saida;
}

const dados = Object.fromEntries(Object.entries(ICONES).map(([n, l]) => [n, pesos(n, l)]));

const linhas = [
  '// Arquivo gerado por scripts/extrair-icones.mjs a partir de @phosphor-icons/react ' +
    VERSAO +
    '.',
  '// Não edite à mão: acrescente o ícone na lista do script e rode `node scripts/extrair-icones.mjs`.',
  '// Ícones Phosphor (MIT), peso regular, tamanhos 16 e 20. Ícone decorativo: aria-hidden;',
  '// ícone sozinho num botão: use IconButton, que exige aria-label.',
  '',
  "import { createElement, forwardRef, type SVGProps } from 'react';",
  '',
  'type Elemento = [string, Record<string, string>];',
  "type Peso = 'regular' | 'bold';",
  '',
  'export interface IconeProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {',
  '  size?: number | string;',
  '  weight?: Peso;',
  '}',
  '',
  'function criar(nome: string, desenhos: Partial<Record<Peso, Elemento[]>>) {',
  '  const Icone = forwardRef<SVGSVGElement, IconeProps>(function Icone(',
  "    { size = '1em', weight = 'regular', ...resto },",
  '    ref,',
  '  ) {',
  '    const elementos = desenhos[weight] ?? desenhos.regular ?? [];',
  '    return createElement(',
  "      'svg',",
  "      { ref, xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: '0 0 256 256', fill: 'currentColor', ...resto },",
  '      ...elementos.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs })),',
  '    );',
  '  });',
  '  Icone.displayName = nome;',
  '  return Icone;',
  '}',
  '',
];
for (const [nome, desenho] of Object.entries(dados)) {
  linhas.push(`export const ${nome} = criar('${nome}', ${JSON.stringify(desenho)});`);
}
linhas.push('', 'export const TAMANHO_ICONE = { pequeno: 16, medio: 20 } as const;', '');
writeFileSync(join(RAIZ, 'src', 'components', 'icones.ts'), linhas.join('\n'));
console.log(`${Object.keys(dados).length} ícones em src/components/icones.ts`);
