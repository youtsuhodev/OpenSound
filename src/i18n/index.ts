// Traductions de l'interface : français et anglais.
// `useT()` dans les composants, `getT()` ailleurs (stores, menus, toasts).
import { create } from 'zustand';
import type { UiLanguage } from '../../shared/types';
import { en } from './en';
import { fr, type Messages } from './fr';

export type Lang = 'fr' | 'en';
export type { Messages };

const dictionaries: Record<Lang, Messages> = { fr, en };

/** Langue effective : le choix de l'utilisateur, sinon celle du système. */
export function resolveLang(pref: UiLanguage | undefined): Lang {
  if (pref === 'fr' || pref === 'en') return pref;
  const sys = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return sys.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

const useLang = create<{ lang: Lang }>(() => ({ lang: resolveLang('auto') }));

export function setUiLanguage(pref: UiLanguage | undefined) {
  const lang = resolveLang(pref);
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (useLang.getState().lang !== lang) useLang.setState({ lang });
}

export const getLang = () => useLang.getState().lang;
export const getT = (): Messages => dictionaries[useLang.getState().lang];
export const useT = (): Messages => dictionaries[useLang((s) => s.lang)];
