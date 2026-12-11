import { useParams, useSearchParams } from 'react-router-dom';
import { CardGrid } from '../components/MediaCard';
import { ErrorState, Spinner } from '../components/States';
import { TrackList } from '../components/TrackList';
import { useT } from '../i18n';
import { ytm } from '../lib/api';
import { useAsync } from '../lib/useAsync';

/** Page « Tout afficher » d'un rayon. */
export default function ShelfPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const t = useT();
  const title = params.get('title') || '';
  const { data, error, loading, retry } = useAsync(() => ytm.shelf(id, params.get('params') || undefined), [id, params.get('params')]);
  if (loading) return <Spinner />;
  if (error || !data) return <ErrorState message={t.shelf.loadFailed(error || '')} onRetry={retry} />;
  const items = data.flatMap((s) => s.items);
  const tracks = items.filter((i) => i.track).map((i) => i.track!);
  const others = items.filter((i) => !i.track);
  return (
    <div className="px-6 pb-10">
      <h1 data-testid="page-title" className="mb-4 font-display text-3xl font-bold">{title}</h1>
      {tracks.length > 0 && <TrackList tracks={tracks} context={{ label: title }} />}
      {others.length > 0 && (
        <div className="-mx-3">
          <CardGrid items={others} />
        </div>
      )}
    </div>
  );
}
