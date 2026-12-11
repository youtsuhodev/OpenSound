import { Heart } from 'lucide-react';
import { CollectionHeader, PlayButton, ShuffleAction } from '../components/Header';
import { Empty } from '../components/States';
import { TrackList } from '../components/TrackList';
import { formatTotal } from '../lib/format';
import { removeEntry } from '../lib/menus';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';

export default function LikedPage() {
  const liked = useLibrary((s) => s.liked);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const player = usePlayer.getState();
  const ctx = { label: 'Titres likés', link: '/liked' };
  return (
    <div className="pb-10">
      <CollectionHeader
        coverNode={
          <div className="flex size-52 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-accent to-[#b8326b] text-white shadow-2xl shadow-black/60">
            <Heart size={72} fill="currentColor" />
          </div>
        }
        eyebrow="Playlist"
        title="Titres likés"
        meta={formatTotal(liked)}
      />
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={liked} link="/liked" onPlay={() => player.playTracks(liked, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(liked, 0, { context: ctx, shuffle: true })} />
      </div>
      <div className="px-4">
        {liked.length ? (
          <TrackList tracks={liked} context={ctx} extraMenu={(t) => [removeEntry('Retirer des titres likés', () => toggleLike(t))]} />
        ) : (
          <Empty icon={<Heart size={36} />} title="Aucun titre liké pour l'instant">
            Cliquez sur le cœur à côté d'un titre pour le retrouver ici.
          </Empty>
        )}
      </div>
    </div>
  );
}
