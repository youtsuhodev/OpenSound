import { useEffect, useState } from 'react';
import { bridge } from '../lib/api';
import { saveNow, useLibrary } from '../store/library';
import { toast } from '../store/ui';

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
  const [info, setInfo] = useState<{ version: string; dataPath: string; electron: string }>();
  useEffect(() => {
    bridge().app.info().then(setInfo);
  }, []);

  return (
    <div className="max-w-3xl px-6 pb-12">
      <h1 className="mb-6 font-display text-3xl font-bold">Réglages</h1>

      <Section title="Lecture">
        <Toggle
          testId="toggle-autoplay"
          label="Lecture automatique"
          desc="Quand la file est terminée, continuer avec des titres similaires."
          checked={settings.autoplay}
          onChange={(v) => update({ autoplay: v })}
        />
      </Section>

      <Section title="Contenu">
        <label className="flex items-center justify-between gap-6 py-3">
          <span>
            <span className="block text-sm font-semibold">Langue et pays des recommandations</span>
            <span className="block text-sm text-muted">Change les sélections de l'accueil et la langue des résultats.</span>
          </span>
          <select
            aria-label="Langue et pays"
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

      <Section title="Intégrations">
        <Toggle
          testId="toggle-discord"
          label="Statut Discord"
          desc="Afficher le titre en cours sur votre profil Discord (Discord doit être ouvert)."
          checked={settings.discordRpc}
          onChange={(v) => update({ discordRpc: v })}
        />
      </Section>

      <Section title="Mes données">
        <div className="flex flex-wrap gap-2 py-3">
          <button
            onClick={async () => {
              await saveNow();
              const r = await bridge().library.export();
              if (r.ok) toast(`Sauvegarde enregistrée : ${r.data}`);
              else if (r.error !== 'annulé') toast(r.error, 'error');
            }}
            className="rounded-full bg-fg px-4 py-1.5 text-sm font-semibold text-bg"
          >
            Exporter ma bibliothèque
          </button>
          <button
            onClick={async () => {
              const r = await bridge().library.import();
              if (r.ok) {
                replace(r.data);
                toast('Bibliothèque importée');
              } else if (r.error !== 'annulé') toast(r.error, 'error');
            }}
            className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg"
          >
            Importer une sauvegarde
          </button>
          <button onClick={() => bridge().app.openDataFolder()} className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-fg">
            Ouvrir le dossier des données
          </button>
        </div>
        <p className="py-3 text-xs text-muted">Tout est enregistré sur cet ordinateur{info ? ` : ${info.dataPath}` : ''}. Aucun compte, aucune donnée envoyée ailleurs.</p>
      </Section>

      <Section title="Raccourcis clavier">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 py-3 text-sm">
          {[
            ['Espace', 'Lecture / pause'],
            ['Ctrl + → / ←', 'Titre suivant / précédent'],
            ['→ / ←', 'Avancer / reculer de 10 s'],
            ['Ctrl + ↑ / ↓', 'Volume'],
            ['Ctrl + K', 'Rechercher'],
            ['Touches multimédia', 'Lecture, suivant, précédent'],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded bg-hover px-1.5 py-0.5 text-xs">{k}</kbd>
              </dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="À propos">
        <div className="space-y-2 py-3 text-sm text-muted">
          <p>
            OpenSound {info?.version} · Electron {info?.electron}
          </p>
          <p>
            Usage personnel uniquement. La musique est lue avec le lecteur officiel de YouTube, qui doit rester visible ; les publicités éventuelles sont
            celles de YouTube. Les catalogues et métadonnées viennent de YouTube Music, les paroles de LRCLIB.
          </p>
          <p>Ne pas revendre ni redistribuer cette application.</p>
        </div>
      </Section>
    </div>
  );
}
