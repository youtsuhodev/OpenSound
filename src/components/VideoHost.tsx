// Le lecteur YouTube est monté une seule fois, dans un conteneur fixe qui se
// superpose à « l'emplacement » actif (panneau de droite ou plein écran).
// Ainsi il ne se recharge jamais quand on change de vue, et reste visible
// comme l'exigent les conditions du lecteur intégré YouTube.
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { bridge } from '../lib/api';
import { yt } from '../lib/ytplayer';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';

const useSlots = create<{ slots: { id: string; el: HTMLElement; priority: number }[] }>(() => ({ slots: [] }));

export function VideoSlot({ id, priority = 0, className = '' }: { id: string; priority?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    useSlots.setState((s) => ({ slots: [...s.slots.filter((x) => x.id !== id), { id, el, priority }] }));
    return () => useSlots.setState((s) => ({ slots: s.slots.filter((x) => x.id !== id) }));
  }, [id, priority]);
  return <div ref={ref} data-testid={`video-slot-${id}`} className={className} />;
}

export function VideoHost() {
  const host = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = usePlayer.getState();
    yt.mount(mount.current!, {
      onReady: () => p.restore(),
      onState: (s) => usePlayer.getState().handleState(s),
      onError: (c) => usePlayer.getState().handleError(c),
    }).catch((e: Error) => toast(e.message, 'error'));
    return bridge().youtube.onAccount(() => {
      usePlayer.getState().accountChanged().catch((e: Error) => toast(e.message, 'error'));
    });
  }, []);

  // Suit la position de l'emplacement actif.
  useEffect(() => {
    let raf = 0;
    let last = '';
    const loop = () => {
      const slots = useSlots.getState().slots;
      const slot = slots.length ? slots.reduce((a, b) => (b.priority > a.priority ? b : a)) : null;
      const el = host.current!;
      let key = 'hidden';
      if (slot) {
        const r = slot.el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) key = `${r.left},${r.top},${r.width},${r.height}`;
      }
      if (key !== last) {
        last = key;
        if (key === 'hidden') {
          el.style.visibility = 'hidden';
        } else {
          const [l, t, w, h] = key.split(',').map(Number);
          Object.assign(el.style, { visibility: 'visible', left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px` });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={host} data-testid="video-host" className="fixed z-20 overflow-hidden rounded-lg bg-black" style={{ visibility: 'hidden' }}>
      <div ref={mount} className="size-full [&>iframe]:size-full" />
    </div>
  );
}
