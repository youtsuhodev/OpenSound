// Branche le lecteur : position, raccourcis clavier, touches multimédia, contrôles média du système.
import { useEffect } from 'react';
import { startMediaSession } from './mediaSession';
import { usePlayer } from '../store/player';
import { useUi } from '../store/ui';

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement;
  return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable;
};

export function useEngine() {
  useEffect(() => {
    const id = setInterval(() => usePlayer.getState().tick(), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => startMediaSession(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const p = usePlayer.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        p.toggle();
      } else if (e.ctrlKey && e.key === 'ArrowRight') {
        e.preventDefault();
        p.next(false);
      } else if (e.ctrlKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        p.prev();
      } else if (e.ctrlKey && e.key === 'ArrowUp') {
        e.preventDefault();
        p.setVolume(p.volume + 0.05);
      } else if (e.ctrlKey && e.key === 'ArrowDown') {
        e.preventDefault();
        p.setVolume(p.volume - 0.05);
      } else if (!e.ctrlKey && e.key === 'ArrowRight') {
        p.seek(p.position + 10);
      } else if (!e.ctrlKey && e.key === 'ArrowLeft') {
        p.seek(p.position - 10);
      } else if (e.key === 'Escape') {
        useUi.getState().setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
