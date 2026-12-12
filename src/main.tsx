import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);

// Accès aux stores pour les tests automatiques et le débogage.
import { useLibrary } from './store/library';
import { usePlayer } from './store/player';
import { runMediaAction } from './lib/mediaSession';
(window as unknown as { __opensound: unknown }).__opensound = { player: usePlayer, library: useLibrary, mediaAction: runMediaAction };
