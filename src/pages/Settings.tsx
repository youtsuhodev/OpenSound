import { useEffect, useState } from 'react';
import type { UiLanguage, UpdateStatus } from '../../shared/types';
import { useT, type Messages } from '../i18n';
import { bridge } from '../lib/api';
import { saveNow, useLibrary } from '../store/library';
import { toast } from '../store/ui';
import { checkForUpdates, installUpdate, openReleasePage, useUpdate } from '../store/update';

/** Code renvoyé par le processus principal quand l'utilisateur ferme la boîte de dialogue. */
const CANCELLED = 'cancelled';

function Toggle({ label, desc, checked, onChange, testId }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-3">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {desc && <span className="block text-sm text-muted">{desc}</span>}
      </span>
      <button
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-hover'}`}
      >
        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-1 font-display text-lg font-bold">{title}</h2>
      <div className="divide-y divide-line rounded-lg bg-raised/50 px-4">{children}</div>
    </section>
  );
}

function updateText(t: Messages['update'], u: UpdateStatus | null, checking: boolean): string {
  if (checking || u?.state === 'checking') return t.checking;
  if (!u) return '';
  switch (u.state) {
    case 'none':
      return t.none;
    case 'available':
      return t.available(u.version || '');
    case 'downloading':
      return t.downloading(u.version || '', u.percent ?? 0);
    case 'ready':
      return t.ready(u.version || '');
    case 'error':
      return t.error(u.error || '');
    default:
      return '';
  }
}

const LOCALES = [
  { hl: 'fr', gl: 'FR', label: 'Français (France)' },
  { hl: 'fr', gl: 'BE', label: 'Français (Belgique)' },
  { hl: 'fr', gl: 'CA', label: 'Français (Canada)' },
  { hl: 'en', gl: 'US', label: 'English (US)' },
  { hl: 'en', gl: 'GB', label: 'English (UK)' },
];

export default function SettingsPage() {
  const settings = useLibrary((s) => s.settings);
  const update = useLibrary((s) => s.updateSettings);
  const replace = useLibrary((s) => s.replace);
  const t = useT();
  const s = t.settings;
  const upd = useUpdate((x) => x.status);
  const [checking, setChecking] = useState(false);
  const [info, setInfo] = useState<{ version: string; dataPath: string; electron: string }>();
  useEffect(() => {
    bridge().app.info().then(setInfo);
  }, []);

  return (
    <div className="max-w-3xl px-6 pb-12">
      <h1 className="mb-6 font-display text-3xl font-bold">{s.title}</h1>

      <Section title={s.playback}>
        <Toggle
          testId="toggle-autoplay"
          label={s.autoplay}
          desc={s.autoplayDesc}
          checked={settings.autoplay}
          onChange={(v) => update({ autoplay: v })}
        />
      </Section>

      <Section title={s.language}>
        <label className="flex items-center justify-between gap-6 py-3">
          <span>
            <span className="block text-sm font-semibold">{s.uiLanguage}</span>
            <span className="block text-sm text-muted">{s.uiLanguageDesc}</span>
          </span>
          <select
            data-testid="ui-language"
            aria-label={s.uiLanguage}
            value={settings.uiLanguage}
            onChange={(e) => update({ uiLanguage: e.target.value as UiLanguage })}
            className="rounded-md border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="auto">{s.uiLanguageAuto}</option>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-6 py-3">
          <span>
            <span className="block text-sm font-semibold">{s.contentLocale}</span>
            <span className="block text-sm text-muted">{s.contentLocaleDesc}</span>
          </span>
          <select
            aria-label={s.contentLocaleLabel}
            value={`${settings.language}-${settings.region}`}
            onChange={(e) => {
              const l = LOCALES.find((x) => `${x.hl}-${x.gl}` === e.target.value)!;
              update({ language: l.hl, region: l.gl });
            }}
            className="rounded-md border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-accent"
          >
            {LOCALES.map((l) => (
              <option key={`${l.hl}-${l.gl}`} value={`${l.hl}-${l.gl}`}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </Section>

      <Section title={s.integrations}>
        <Toggle
          testId="toggle-discord"
          label={s.discord}
          desc={s.discordDesc}
          checked={settings.discordRpc}
          onChange={(v) => update({ discordRpc: v })}
        />
      </Section>

      <Section title={t.update.title}>
        <Toggle
          testId="toggle-updates"
          label={t.update.auto}
          desc={t.update.autoDesc}
          checked={settings.checkUpdates}
          onChange={(v) => update({ checkUpdates: v })}
        />
        <div className="flex items-center justify-between gap-6 py-3">
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{t.update.current(info?.version || upd?.currentVersion || '…')}</span>
            <span data-testid="update-status" className="block text-sm text-muted">
              {updateText(t.update, upd, checking)}
            </span>
          </span>
          {upd?.state === 'ready' && upd.version ? (
            <button onClick={() => installUpdate()} className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-black hover:bg-accent-strong">
              {t.update.restart}
            </button>
          ) : upd?.state === 'available' && upd.version ? (
            <button onClick={() => openReleasePage(upd)} className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-black hover:bg-accent-strong">
              {t.update.download(upd.version)}
            </button>
          ) : (
            <button
              data-testid="check-updates"
              disabled={checking || upd?.state === 'checking' || upd?.state === 'downloading'}
              onClick={async () => {
                setChecking(true);
                try {
                  await checkForUpdates();
                } finally {
                  setChecking(false);
                }
              }}
              className="shrink-0 rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg disabled:opacity-40"
            >
              {t.update.checkNow}
            </button>
          )}
        </div>
      </Section>

      <Section title={s.data}>
        <div className="flex flex-wrap gap-2 py-3">
          <button
            onClick={async () => {
              await saveNow();
              const r = await bridge().library.export();
              if (r.ok) toast(s.exported(r.data));
              else if (r.error !== CANCELLED) toast(r.error, 'error');
            }}
            className="rounded-full bg-fg px-4 py-1.5 text-sm font-semibold text-bg"
          >
            {s.export}
          </button>
          <button
            onClick={async () => {
              const r = await bridge().library.import();
              if (r.ok) {
                replace(r.data);
                toast(s.imported);
              } else if (r.error !== CANCELLED) toast(r.error, 'error');
            }}
            className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg"
          >
            {s.import}
          </button>
          <button onClick={() => bridge().app.openDataFolder()} className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg">
            {s.openFolder}
          </button>
        </div>
        <p className="py-3 text-xs text-muted">{s.storedLocally(info?.dataPath)}</p>
      </Section>

      <Section title={s.shortcuts}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 py-3 text-sm">
          {s.shortcutList.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded bg-hover px-1.5 py-0.5 text-xs">{k}</kbd>
              </dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title={s.about}>
        <div className="space-y-2 py-3 text-sm text-muted">
          <p>
            OpenSound {info?.version} · Electron {info?.electron}
          </p>
          <p>{s.aboutUsage}</p>
          <p>{s.aboutRedistribute}</p>
        </div>
      </Section>
    </div>
  );
}
