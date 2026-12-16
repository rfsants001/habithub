import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';

import './styles/global.css';
import './styles/pulse.css';
import './styles/motion.css';

if (import.meta.env.PROD && location.protocol !== 'habithub:' && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Modo offline indisponível'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
