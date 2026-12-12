// Mini-lecteur : petite fenêtre toujours au premier plan. Il n'a pas de lecteur
// à lui : il affiche l'état envoyé par la fenêtre principale et lui renvoie les
// commandes.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniPlayer } from './components/MiniPlayer';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MiniPlayer />
  </StrictMode>,
);
