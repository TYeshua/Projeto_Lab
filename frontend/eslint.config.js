import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import tokensDeDesign from './eslint-regras/tokens-de-design.js';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-telas',
      'public/engine',
      'playwright-report',
      'test-results',
      'node_modules',
      'tests/visual/saida',
      'tests/visual/linha-de-base',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.worker,
        ...globals.node,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // T-UI-02: só tokens de design nos componentes (Fase 1D, seção 11).
    files: ['src/**/*.tsx'],
    plugins: { design: tokensDeDesign },
    rules: { 'design/sem-cor-solta': 'error' },
  },
);
