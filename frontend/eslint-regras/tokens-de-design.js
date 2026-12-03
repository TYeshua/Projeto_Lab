// T-UI-02 · Nada de cor, raio, sombra ou emoji fora dos tokens da Fase 1D nos .tsx.
// Verifica literais de string, templates e texto JSX.

const PROIBIDOS = [
  { re: /\b(?:slate|gray|zinc|neutral|stone|blue|indigo|purple|violet)-\d{2,3}\b/, msg: 'paleta padrão do Tailwind' },
  { re: /(?<![\w&])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/, msg: 'cor hexadecimal solta' },
  { re: /\brounded-(?:2xl|3xl)\b/, msg: 'raio fora dos tokens (rounded-2xl/3xl)' },
  { re: /\bbg-(?:gradient|linear|radial|conic)-/, msg: 'gradiente' },
  { re: /\bshadow-(?!flutuante\b)[\w[\]-]+/, msg: 'sombra fora do token shadow-flutuante' },
  { re: /\p{Emoji_Presentation}/u, msg: 'emoji na interface' },
];

function verificar(context, node, texto) {
  for (const { re, msg } of PROIBIDOS) {
    const m = re.exec(texto);
    if (m) {
      context.report({ node, message: `Fora dos tokens de design: ${msg} ("${m[0]}").` });
      return;
    }
  }
}

export default {
  rules: {
    'sem-cor-solta': {
      meta: {
        type: 'problem',
        docs: { description: 'Proíbe paletas, hex, raios, gradientes, sombras e emoji fora dos tokens.' },
        schema: [],
      },
      create(context) {
        return {
          Literal(node) {
            if (typeof node.value === 'string') verificar(context, node, node.value);
          },
          TemplateElement(node) {
            verificar(context, node, node.value.raw);
          },
          JSXText(node) {
            verificar(context, node, node.value);
          },
        };
      },
    },
  },
};
