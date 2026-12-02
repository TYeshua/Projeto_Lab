/**
 * Único ponto de configuração da versão e URL da CDN (jsDelivr) do Pyodide.
 */
export const PYODIDE_VERSION = '0.27.5';

export const PYODIDE_CDN_BASE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

export const PYODIDE_MODULE_URL = `${PYODIDE_CDN_BASE_URL}pyodide.mjs`;
