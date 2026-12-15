import { FileUp, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ImportEntry } from '../../shared/types';
import { useT, type Messages } from '../i18n';
import { fetchSpotify, ytm } from '../lib/api';
import { matchEntries } from '../lib/importer';
import { entriesFromFile, parseImportLink } from '../lib/importParse';
import { useLibrary } from '../store/library';
import { toast, useUi } from '../store/ui';

type Step =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'matching'; done: number; total: number }
  | { kind: 'done'; playlistId: string; name: string; found: number; total: number; missing: ImportEntry[]; truncated?: boolean }
  | { kind: 'error'; message: string };

function errorText(t: Messages['importer'], e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const known = (t.errors as Record<string, unknown>)[msg];
  return typeof known === 'string' ? known : t.errors.failed(msg);
}

/** Fenêtre « Importer une playlist » (lien Spotify ou YouTube, fichier CSV ou texte). */
export function ImportDialog() {
  const open = useUi((s) => s.importOpen);
  const setOpen = useUi((s) => s.setImportOpen);
  const navigate = useNavigate();
  const t = useT();
  const ti = t.importer;
  const [link, setLink] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = step.kind === 'reading' || step.kind === 'matching';

  const close = () => {
    abort.current?.abort();
    abort.current = null;
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    setLink('');
    setStep({ kind: 'idle' });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Cherche chaque ligne sur YouTube Music puis crée la playlist. */
  const importEntries = async (signal: AbortSignal, name: string, entries: ImportEntry[], truncated?: boolean) => {
    if (!entries.length) throw new Error('noEntries');
    setStep({ kind: 'matching', done: 0, total: entries.length });
    const r = await matchEntries(entries, (done) => !signal.aborted && setStep({ kind: 'matching', done, total: entries.length }), signal);
    if (signal.aborted) return;
    if (!r.tracks.length) throw new Error('nothingMatched');
    const playlistId = useLibrary.getState().createPlaylist(name, r.tracks);
    toast(ti.created(name));
    setStep({ kind: 'done', playlistId, name, found: entries.length - r.missing.length, total: entries.length, missing: r.missing, truncated });
  };

  /** Lance un import ; fermer la fenêtre l'arrête (aucune playlist n'est alors créée). */
  const run = async (fn: (signal: AbortSignal) => Promise<void>) => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      await fn(ctrl.signal);
    } catch (e) {
      if (!ctrl.signal.aborted) setStep({ kind: 'error', message: errorText(ti, e) });
    } finally {
      if (abort.current === ctrl) abort.current = null;
    }
  };

  const fromLink = () =>
    run(async (signal) => {
      const l = parseImportLink(link);
      if (!l) throw new Error('invalidLink');
      setStep({ kind: 'reading' });
      if (l.kind === 'youtube') {
        // Playlist YouTube : les titres viennent déjà du catalogue, rien à chercher.
        const p = await ytm.playlist(l.playlistId);
        if (signal.aborted) return;
        if (!p.tracks.length) throw new Error('noEntries');
        // Les playlists d'album (OLAK5uy_…) arrivent parfois sans titre : on prend celui de l'album.
        const name = p.title || p.tracks[0]?.album?.name || ti.title;
        const playlistId = useLibrary.getState().createPlaylist(name, p.tracks);
        toast(ti.created(name));
        setStep({ kind: 'done', playlistId, name, found: p.tracks.length, total: p.tracks.length, missing: [] });
        return;
      }
      const src = await fetchSpotify(l.type, l.id);
      if (signal.aborted) return;
      await importEntries(signal, src.name, src.entries, src.truncated);
    });

  const fromFile = (file: File) =>
    run(async (signal) => {
      setStep({ kind: 'reading' });
      const entries = entriesFromFile(file.name, await file.text());
      await importEntries(signal, file.name.replace(/\.[^.]+$/, '') || ti.title, entries);
    });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onMouseDown={() => !busy && close()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ti.title}
        data-testid="import-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-[520px] max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-raised p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 className="font-display text-lg font-bold">{ti.title}</h2>
          <button aria-label={t.common.close} onClick={close} className="rounded-full p-1 text-muted hover:text-fg">
            <X size={18} />
          </button>
        </div>

        {(step.kind === 'idle' || step.kind === 'error') && (
          <>
            <p className="mb-4 text-sm text-muted">{ti.intro}</p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (link.trim()) fromLink();
              }}
            >
              <input
                autoFocus
                data-testid="import-link"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder={ti.linkPlaceholder}
                aria-label={ti.linkLabel}
                className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-accent"
              />
              <button type="submit" disabled={!link.trim()} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-black hover:bg-accent-strong disabled:opacity-40">
                {ti.importLink}
              </button>
            </form>
            <p className="mt-2 text-xs text-muted">{ti.spotifyLimit}</p>
            <div className="my-4 flex items-center gap-3 text-xs text-faint">
              <span className="h-px flex-1 bg-line" />
              {ti.or}
              <span className="h-px flex-1 bg-line" />
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              data-testid="import-file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) fromFile(f);
              }}
            />
            <button
              onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg"
            >
              <FileUp size={16} /> {ti.chooseFile}
            </button>
            <p className="mt-2 text-xs text-muted">{ti.fileHint}</p>
            {step.kind === 'error' && (
              <p role="alert" className="mt-4 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {step.message}
              </p>
            )}
          </>
        )}

        {busy && (
          <div className="py-4" data-testid="import-progress">
            <div className="mb-3 flex items-center gap-2 text-sm">
              <Loader2 size={16} className="animate-spin text-accent" />
              {step.kind === 'matching' ? ti.matching(step.done, step.total) : ti.reading}
            </div>
            {step.kind === 'matching' && (
              <div className="h-1.5 overflow-hidden rounded-full bg-hover">
                <div className="h-full bg-accent transition-[width]" style={{ width: `${(step.done / step.total) * 100}%` }} />
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button onClick={close} className="rounded-full px-4 py-1.5 text-sm font-semibold text-muted hover:text-fg">
                {ti.cancel}
              </button>
            </div>
          </div>
        )}

        {step.kind === 'done' && (
          <div data-testid="import-done">
            <p className="text-sm">{ti.done(step.found, step.total)}</p>
            {step.truncated && <p className="mt-1 text-sm text-muted">{ti.truncated}</p>}
            {step.missing.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-fg">{ti.missingTitle(step.missing.length)}</summary>
                <ul className="mt-2 max-h-48 overflow-y-auto text-sm text-muted">
                  {step.missing.map((m, i) => (
                    <li key={i} className="truncate py-0.5">
                      {m.artist ? `${m.artist} - ${m.title}` : m.title}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={close} className="rounded-full px-4 py-1.5 text-sm font-semibold text-muted hover:text-fg">
                {t.common.close}
              </button>
              <button
                data-testid="import-open"
                onClick={() => {
                  close();
                  navigate(`/my/${step.playlistId}`);
                }}
                className="rounded-full bg-fg px-4 py-1.5 text-sm font-semibold text-bg"
              >
                {ti.open}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
