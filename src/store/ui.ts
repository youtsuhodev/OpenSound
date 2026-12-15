import { create } from 'zustand';
import type { Track } from '../../shared/types';
import type { MenuEntry } from '../components/ContextMenu';

export interface Toast {
  id: number;
  text: string;
  tone?: 'info' | 'error';
}

interface UiState {
  toasts: Toast[];
  toast(text: string, tone?: Toast['tone']): void;
  dismiss(id: number): void;

  menu: { x: number; y: number; entries: MenuEntry[] } | null;
  openMenu(x: number, y: number, entries: MenuEntry[]): void;
  closeMenu(): void;

  addToPlaylist: Track[] | null;
  openAddToPlaylist(tracks: Track[]): void;
  closeAddToPlaylist(): void;

  panel: 'queue' | 'lyrics';
  setPanel(p: 'queue' | 'lyrics'): void;

  fullscreen: boolean;
  setFullscreen(v: boolean): void;

  importOpen: boolean;
  setImportOpen(v: boolean): void;
}

let toastId = 0;

export const useUi = create<UiState>((set, get) => ({
  toasts: [],
  toast(text, tone = 'info') {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => get().dismiss(id), tone === 'error' ? 6000 : 3200);
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  menu: null,
  openMenu: (x, y, entries) => set({ menu: { x, y, entries } }),
  closeMenu: () => set({ menu: null }),

  addToPlaylist: null,
  openAddToPlaylist: (tracks) => set({ addToPlaylist: tracks, menu: null }),
  closeAddToPlaylist: () => set({ addToPlaylist: null }),

  panel: 'queue',
  setPanel: (panel) => set({ panel }),

  fullscreen: false,
  setFullscreen: (fullscreen) => set({ fullscreen }),

  importOpen: false,
  setImportOpen: (importOpen) => set({ importOpen, menu: null }),
}));

export const toast = (text: string, tone?: Toast['tone']) => useUi.getState().toast(text, tone);
