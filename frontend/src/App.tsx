import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppHeader } from './components/AppHeader';
import { HomePage } from './components/HomePage';
import { DiagnosticoPage } from './features/diagnostico/DiagnosticoPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#f6f8fb] text-slate-950">
        <AppHeader />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/diagnostico" element={<DiagnosticoPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
