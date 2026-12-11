import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { MediaItem, Shelf } from '../../shared/types';
import { openMenuAt, trackMenu } from '../lib/menus';
import { itemRoute, playItem } from '../lib/play';
import { Cover } from './Cover';

const KIND_LABEL: Record<string, string> = { album: 'Album', single: 'Single', artist: 'Artiste', playlist: 'Playlist', song: 'Titre', video: 'Clip' };

export function MediaCard({ item }: { item: MediaItem }) {
  const navigate = useNavigate();
  const route = itemRoute(item);
  const round = item.kind === 'artist';
  const open = () => (route ? navigate(route) : playItem(item));
  return (
    <div
      data-testid="media-card"
      data-kind={item.kind}
      onClick={open}
      onContextMenu={(e) => item.track && openMenuAt(e, trackMenu(item.track, navigate))}
      className="group relative w-44 shrink-0 cursor-pointer rounded-lg p-3 hover:bg-raised transition-colors"
    >
      <div className="relative">
        <Cover src={item.thumbnail} size={160} round={round} className="aspect-square w-full shadow-lg shadow-black/40" />
        <button
          aria-label={`Lire ${item.title}`}
          onClick={(e) => {
            e.stopPropagation();
            playItem(item);
          }}
          className="absolute bottom-2 right-2 flex size-11 translate-y-2 items-center justify-center rounded-full bg-accent text-black opacity-0 shadow-xl transition group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 hover:bg-accent-strong focus:opacity-100"
        >
          <Play size={20} fill="currentColor" />
        </button>
      </div>
      <div className={`mt-3 truncate font-semibold text-[15px] ${round ? 'text-center' : ''}`} title={item.title}>
        {item.title}
      </div>
      <div className={`mt-0.5 line-clamp-2 text-[13px] text-muted ${round ? 'text-center' : ''}`}>{item.subtitle || KIND_LABEL[item.kind]}</div>
    </div>
  );
}

/** Rayon horizontal défilant avec flèches. */
export function ShelfRow({ shelf }: { shelf: Shelf }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth - 120), behavior: 'smooth' });
  return (
    <section className="mb-8" data-testid="shelf">
      <div className="mb-1 flex items-end justify-between gap-4 px-3">
        <h2 className="font-display text-xl font-bold tracking-tight">{shelf.title}</h2>
        <div className="flex items-center gap-1">
          {shelf.browseId && (
            <Link
              to={
                shelf.browseId.startsWith('VL')
                  ? `/playlist/${shelf.browseId}`
                  : `/shelf/${shelf.browseId}?title=${encodeURIComponent(shelf.title)}${shelf.params ? `&params=${encodeURIComponent(shelf.params)}` : ''}`
              }
              className="mr-2 text-sm font-semibold text-muted hover:text-fg hover:underline"
            >
              Tout afficher
            </Link>
          )}
          <button aria-label="Défiler vers la gauche" onClick={() => scroll(-1)} className="rounded-full p-1.5 text-muted hover:bg-raised hover:text-fg">
            <ChevronLeft size={18} />
          </button>
          <button aria-label="Défiler vers la droite" onClick={() => scroll(1)} className="rounded-full p-1.5 text-muted hover:bg-raised hover:text-fg">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div ref={ref} className="no-scrollbar flex overflow-x-auto scroll-smooth">
        {shelf.items.map((it, i) => (
          <MediaCard key={`${it.kind}-${it.id}-${i}`} item={it} />
        ))}
      </div>
    </section>
  );
}

/** Grille de cartes (pages « Tout afficher », bibliothèque). */
export function CardGrid({ items }: { items: MediaItem[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
      {items.map((it, i) => (
        <div key={`${it.kind}-${it.id}-${i}`} className="[&>div]:w-full">
          <MediaCard item={it} />
        </div>
      ))}
    </div>
  );
}
