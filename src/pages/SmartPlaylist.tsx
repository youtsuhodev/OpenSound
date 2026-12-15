import { ListPlus } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CollectionHeader, IconAction, PlayButton, ShuffleAction } from '../components/Header';
import { Empty } from '../components/States';
import { SmartIcon } from '../components/SmartIcon';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
import { formatTotal } from '../lib/format';
import { isSmartId, smartTracks } from '../lib/smart';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { toast } from '../store/ui';

export default function SmartPlaylistPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const liked = useLibrary((s) => s.liked);
  const playlists = useLibrary((s) => s.playlists);
  const stats = useLibrary((s) => s.stats);
  const t = useT();
  const smart = isSmartId(id) ? id : null;
  const tracks = useMemo(() => (smart ? smartTracks(smart, { liked, playlists, stats }) : []), [smart, liked, playlists, stats]);

  if (!smart)
    return (
      <Empty icon={<SmartIcon id="recent" size={36} />} title={t.myPlaylist.notFound}>
        <Link to="/library" className="underline">{t.myPlaylist.backToLibrary}</Link>
      </Empty>
    );

  const name = t.smart.names[smart];
  const link = `/smart/${smart}`;
  const ctx = { label: t.context.playlist(name), link };
  const player = usePlayer.getState();

  return (
    <div className="pb-10">
      <CollectionHeader
        coverNode={<SmartIcon id={smart} size={72} tile="size-52 shadow-2xl shadow-black/60" />}
        eyebrow={t.smart.eyebrow}
        title={name}
        description={t.smart.descriptions[smart]}
        meta={
          <>
            {t.smart.autoUpdated} • {formatTotal(tracks)}
          </>
        }
      />
      <div className="flex items-center gap-3 px-6 pb-4">
        <PlayButton tracks={tracks} link={link} onPlay={() => player.playTracks(tracks, 0, { context: ctx })} />
        <ShuffleAction onClick={() => player.playTracks(tracks, 0, { context: ctx, shuffle: true })} />
        <IconAction
          testId="smart-save"
          label={t.smart.saveAsPlaylist}
          onClick={() => {
            if (!tracks.length) return;
            const pid = useLibrary.getState().createPlaylist(name, tracks);
            toast(t.smart.savedAs(name));
            navigate(`/my/${pid}`);
          }}
        >
          <ListPlus size={24} />
        </IconAction>
      </div>
      <div className="px-4">
        {tracks.length ? (
          <TrackList tracks={tracks} context={ctx} />
        ) : (
          <Empty icon={<SmartIcon id={smart} size={36} />} title={name}>
            {t.smart.empty[smart]}
          </Empty>
        )}
      </div>
    </div>
  );
}
