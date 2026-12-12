// Branche le lecteur : position, raccourcis clavier, touches multimédia, contrôles média du système.
import { useEffect } from 'react';
import { bridge } from './api';
import { startMediaSession } from './mediaSession';
import { useLibrary } from '../store/library';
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

  // Commandes venues de la zone de notification, de la barre des tâches ou du mini-lecteur.
  useEffect(() => {
    const offCommand = bridge()?.player.onCommand((c) => {
      const p = usePlayer.getState();
      if (c.type === 'toggle') p.toggle();
      else if (c.type === 'next') p.next(false);
      else if (c.type === 'prev') p.prev();
      else if (c.type === 'seek') p.seek(c.to);
    });
    const offPatch = bridge()?.onSettingsPatch((patch) => useLibrary.getState().updateSettings(patch));
    return () => {
      offCommand?.();
      offPatch?.();
    };
  }, []);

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
