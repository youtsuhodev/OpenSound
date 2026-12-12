// Barre de titre de l'app (la barre de Windows/Linux/macOS est masquée).
// Les boutons de la fenêtre restent ceux du système, dessinés par-dessus : à
// droite sur Windows et Linux, à gauche sur macOS. On leur laisse la place.
import { bridge } from '../lib/api';
import { usePlayer } from '../store/player';
import { artistNames } from '../lib/format';

const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties;
const mac = bridge()?.platform === 'darwin';

export function TitleBar() {
  const track = usePlayer((s) => s.queue[s.index]);
  const want = usePlayer((s) => s.want);
  return (
    <header
      data-testid="title-bar"
      style={{
        ...drag,
        paddingLeft: mac ? 84 : 12,
        paddingRight: mac ? 12 : 150,
      }}
      className="relative flex h-9 shrink-0 items-center gap-2 bg-bg"
    >
      <img src="./icon.svg" alt="" className="size-[18px]" draggable={false} />
      <span className="font-display text-[13px] font-bold tracking-tight">OpenSound</span>
      {track && (
        <span className="pointer-events-none absolute inset-x-0 mx-auto flex max-w-[40%] items-center justify-center gap-2 text-xs text-muted">
          <span className={`size-1.5 shrink-0 rounded-full ${want ? 'bg-accent' : 'bg-faint'}`} />
          <span className="truncate">
            {track.title} · {artistNames(track.artists)}
          </span>
        </span>
      )}
    </header>
  );
}
