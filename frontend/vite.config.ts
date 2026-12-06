import { execSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Pré-carrega só a Plex Sans latin (a fonte do texto da primeira tela). */
function preloadFontePrincipal(): Plugin {
  return {
    name: 'preload-fonte-principal',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const arquivo = Object.keys(ctx.bundle ?? {}).find((nome) =>
          /ibm-plex-sans-latin-wght-normal-.*\.woff2$/.test(nome),
        );
        if (!arquivo) return [];
        return [
          {
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: `/${arquivo}`,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

/**
 * Versão do build: o commit no Vercel (VERCEL_GIT_COMMIT_SHA), o commit local quando há git,
 * ou a hora do build. Vai para o app (__VERSAO_DO_APP__) e para /version.json, que o app
 * consulta para mostrar "Nova versão disponível" depois de um deploy.
 */
function versaoDoBuild(): string {
  const vercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (vercel) return vercel.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return `build-${Date.now()}`;
  }
}
const VERSAO = versaoDoBuild();

function arquivoDeVersao(): Plugin {
  return {
    name: 'arquivo-de-versao',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ versao: VERSAO, geradoEm: new Date().toISOString() }),
      });
    },
  };
}

const PREVIEW_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.supabase.co http://127.0.0.1:54321 http://localhost:54321",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net http://127.0.0.1:54321 ws://127.0.0.1:54321 http://localhost:54321 ws://localhost:54321",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFontePrincipal(), arquivoDeVersao()],
  define: {
    __VERSAO_DO_APP__: JSON.stringify(VERSAO),
  },
  worker: {
    format: 'es',
  },
  preview: {
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
      'Content-Security-Policy': PREVIEW_CSP,
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-supabase',
              test: /node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|@tanstack)[\\/]/,
            },
            {
              // Fase 2A: só o que a tela de entrada importa de verdade. Sem este grupo, os
              // componentes compartilhados pelas páginas da área logada (menus, tabelas,
              // diálogos) iam num pedaço só, baixado já em /entrar.
              name: 'entrada',
              test: /[\\/]src[\\/]/,
              tags: ['$initial'],
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/testSetup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
