import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { aplicarPaletaGuardada } from './lib/paletaNaTela';
import { aplicarTema } from './lib/tema';

// Aplica a paleta e o tema escolhidos antes da primeira renderização (sem piscar).
aplicarPaletaGuardada();
aplicarTema();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado em index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
