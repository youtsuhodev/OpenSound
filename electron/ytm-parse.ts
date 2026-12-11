// Parseurs des réponses brutes de l'API interne de YouTube Music (client WEB_REMIX).
// Fonctions pures, sans dépendance à Electron : testées sur des réponses enregistrées.

import type {
  AlbumPage,
  ArtistPage,
  ArtistRef,
  ItemKind,
  MediaItem,
  PlaylistPage,
  SearchResults,
  Shelf,
  Track,
} from '../shared/types';

type J = any; // JSON brut, la structure est vérifiée à la volée

// ---------- utilitaires ----------

export function runsText(t: J): string {
  if (!t) return '';
  if (typeof t.simpleText === 'string') return t.simpleText;
  return (t.runs || []).map((r: J) => r.text).join('');
}

/** Trouve toutes les valeurs pour une clé donnée, en profondeur. */
export function findAll(o: J, key: string, acc: J[] = []): J[] {
  if (!o || typeof o !== 'object') return acc;
  if (Array.isArray(o)) {
    for (const x of o) findAll(x, key, acc);
    return acc;
  }
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (k === key) acc.push(v);
    if (v && typeof v === 'object') findAll(v, key, acc);
  }
  return acc;
}

export function findFirst(o: J, key: string): J {
  if (!o || typeof o !== 'object') return undefined;
  if (Array.isArray(o)) {
    for (const x of o) {
      const r = findFirst(x, key);
      if (r !== undefined) return r;
    }
    return undefined;
  }
  if (key in o) return o[key];
  for (const k of Object.keys(o)) {
    const r = findFirst(o[k], key);
    if (r !== undefined) return r;
  }
  return undefined;
}

/** Choisit la meilleure miniature et demande une taille carrée correcte. */
export function bestThumb(t: J, size = 544): string | undefined {
  const list: J[] = findFirst(t, 'thumbnails') || [];
  if (!list.length) return undefined;
  const best = list.reduce((a: J, b: J) => ((b.width || 0) > (a.width || 0) ? b : a));
  let url: string = best.url;
  if (!url) return undefined;
  if (url.startsWith('//')) url = 'https:' + url;
  // googleusercontent / ggpht : la taille est encodée dans l'URL
  if (/googleusercontent|ggpht/.test(url)) {
    url = url.replace(/=w\d+-h\d+/, `=w${size}-h${size}`).replace(/=s\d+/, `=s${size}`);
  }
  return url;
}

export function pageTypeOf(endpoint: J): string | undefined {
  return endpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
}

export function parseDuration(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const m = s.trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (!m) return undefined;
  const parts = s.trim().split(':').map(Number);
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

const SEP = ' • ';
const TYPE_LABELS = new Set(
  [
    'song', 'songs', 'video', 'videos', 'album', 'albums', 'single', 'ep', 'artist', 'artists',
    'playlist', 'playlists', 'episode', 'profile', 'podcast',
    'titre', 'titres', 'vidéo', 'vidéos', 'artiste', 'artistes', 'épisode', 'profil',
  ].map((s) => s.toLowerCase()),
);
const STAT_RE = /(views|plays|vues|écoutes|lectures|subscribers|abonnés|monthly|mensuel|audience|auditeurs|listeners|songs$|titres$|morceaux)/i;
const YEAR_RE = /^\d{4}$/;

/** Découpe des runs en segments séparés par « • ». */
function segments(runs: J[]): J[][] {
  const out: J[][] = [[]];
  for (const r of runs || []) {
    if (r.text === SEP || r.text?.trim() === '•') out.push([]);
    else out[out.length - 1].push(r);
  }
  return out.filter((s) => s.length);
}

const segText = (seg: J[]) => seg.map((r) => r.text).join('');

/** Extrait artistes / album / durée / année d'une liste de runs de sous-titre. */
export function parseSubtitleRuns(runs: J[]): {
  artists: ArtistRef[];
  album?: { name: string; id?: string };
  duration?: number;
  year?: string;
  label?: string;
  stat?: string;
} {
  const artists: ArtistRef[] = [];
  let album: { name: string; id?: string } | undefined;
  let duration: number | undefined;
  let year: string | undefined;
  let label: string | undefined;
  let stat: string | undefined;

  for (const r of runs || []) {
    const pt = pageTypeOf(r.navigationEndpoint);
    if (pt === 'MUSIC_PAGE_TYPE_ARTIST' || pt === 'MUSIC_PAGE_TYPE_USER_CHANNEL') {
      artists.push({ name: r.text, id: r.navigationEndpoint.browseEndpoint.browseId });
    } else if (pt === 'MUSIC_PAGE_TYPE_ALBUM') {
      album = { name: r.text, id: r.navigationEndpoint.browseEndpoint.browseId };
    }
  }

  const segs = segments(runs);
  segs.forEach((seg, i) => {
    const text = segText(seg).trim();
    const linked = seg.some((r) => r.navigationEndpoint);
    if (i === 0 && TYPE_LABELS.has(text.toLowerCase())) {
      label = text;
      return;
    }
    const d = parseDuration(text);
    if (d !== undefined) {
      duration = d;
      return;
    }
    if (YEAR_RE.test(text)) {
      year = text;
      return;
    }
    if (STAT_RE.test(text)) {
      stat = text;
      return;
    }
    // Segment d'artistes non liés (ex. « Daft Punk & Pharrell Williams »)
    if (!artists.length && !linked && text) {
      for (const name of text.split(/,\s*|\s+&\s+|\s+et\s+/)) if (name.trim()) artists.push({ name: name.trim() });
    }
  });

  return { artists, album, duration, year, label, stat };
}

function watchEndpointOf(r: J): J {
  return (
    findFirst(r.flexColumns?.[0], 'watchEndpoint') ||
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint ||
    r.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint ||
    r.navigationEndpoint?.watchEndpoint
  );
}

function musicVideoType(we: J): string | undefined {
  return we?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType;
}

function playlistIdOf(r: J): string | undefined {
  const ep =
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint ||
    r.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;
  return ep?.watchPlaylistEndpoint?.playlistId || ep?.watchEndpoint?.playlistId;
}

function kindFromPageType(pt: string | undefined, label?: string): ItemKind | null {
  switch (pt) {
    case 'MUSIC_PAGE_TYPE_ALBUM':
      return label && /^(single|ep)$/i.test(label) ? 'single' : 'album';
    case 'MUSIC_PAGE_TYPE_ARTIST':
      return 'artist';
    case 'MUSIC_PAGE_TYPE_PLAYLIST':
      return 'playlist';
    default:
      return null;
  }
}

export interface ItemContext {
  album?: { name: string; id?: string };
  thumbnail?: string;
  artists?: ArtistRef[];
  /** dans un album, les clips officiels sont quand même des titres */
  forceSong?: boolean;
}

// ---------- éléments ----------

/** musicResponsiveListItemRenderer → MediaItem (titre, album, artiste, playlist…). */
export function parseListItem(r: J, ctx: ItemContext = {}): MediaItem | null {
  if (!r || !r.flexColumns) return null;
  const cols: J[] = r.flexColumns.map((c: J) => c.musicResponsiveListItemFlexColumnRenderer?.text);
  const title = runsText(cols[0]);
  if (!title) return null;
  const restRuns: J[] = [];
  cols.slice(1).forEach((c, i) => {
    if (!c?.runs?.length) return;
    if (i > 0 && restRuns.length) restRuns.push({ text: SEP });
    restRuns.push(...c.runs);
  });
  const sub = parseSubtitleRuns(restRuns);
  const fixed = runsText(r.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text);
  const thumb = bestThumb(r.thumbnail) || ctx.thumbnail;
  const pt = pageTypeOf(r.navigationEndpoint);

  const we = watchEndpointOf(r);
  const videoId: string | undefined = r.playlistItemData?.videoId || we?.videoId;

  if (videoId && !pt) {
    const mvt = musicVideoType(we);
    const isVideo = !ctx.forceSong && !!mvt && mvt !== 'MUSIC_VIDEO_TYPE_ATV';
    if (mvt === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') return null;
    const artists = sub.artists.length ? sub.artists : ctx.artists || [];
    const track: Track = {
      videoId,
      title,
      artists,
      album: sub.album || ctx.album,
      duration: parseDuration(fixed) ?? sub.duration,
      thumbnail: thumb,
      isVideo,
    };
    return {
      kind: isVideo ? 'video' : 'song',
      id: videoId,
      title,
      subtitle: artists.map((a) => a.name).join(', '),
      thumbnail: thumb,
      track,
    };
  }

  const kind = kindFromPageType(pt, sub.label);
  if (!kind) return null;
  const id: string = r.navigationEndpoint.browseEndpoint.browseId;
  const subtitleParts = segments(restRuns)
    .map(segText)
    .filter((t, i) => !(i === 0 && TYPE_LABELS.has(t.trim().toLowerCase())));
  return {
    kind,
    id,
    title,
    subtitle: kind === 'artist' ? sub.stat : subtitleParts.join(SEP),
    thumbnail: thumb,
    playlistId: playlistIdOf(r),
    year: sub.year,
  };
}

/** musicTwoRowItemRenderer (cartes des carrousels) → MediaItem. */
export function parseTwoRowItem(r: J): MediaItem | null {
  if (!r) return null;
  const title = runsText(r.title);
  if (!title) return null;
  const subRuns: J[] = r.subtitle?.runs || [];
  const sub = parseSubtitleRuns(subRuns);
  const thumb = bestThumb(r.thumbnailRenderer);
  const nav = r.navigationEndpoint || {};
  const pt = pageTypeOf(nav);

  if (nav.watchEndpoint?.videoId && !pt) {
    const mvt = musicVideoType(nav.watchEndpoint);
    if (mvt === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') return null;
    const isVideo = !!mvt && mvt !== 'MUSIC_VIDEO_TYPE_ATV';
    const track: Track = {
      videoId: nav.watchEndpoint.videoId,
      title,
      artists: sub.artists,
      album: sub.album,
      duration: sub.duration,
      thumbnail: thumb,
      isVideo,
    };
    return {
      kind: isVideo ? 'video' : 'song',
      id: track.videoId,
      title,
      subtitle: sub.artists.map((a) => a.name).join(', ') || runsText(r.subtitle),
      thumbnail: thumb,
      track,
    };
  }

  const kind = kindFromPageType(pt, sub.label);
  if (!kind) return null;
  const subtitle = segments(subRuns)
    .map(segText)
    .filter((t, i) => !(i === 0 && TYPE_LABELS.has(t.trim().toLowerCase())))
    .join(SEP);
  return {
    kind,
    id: nav.browseEndpoint.browseId,
    title,
    subtitle,
    thumbnail: thumb,
    playlistId: playlistIdOf(r),
    year: sub.year,
  };
}

/** playlistPanelVideoRenderer (file « À suivre » / radio) → Track. */
export function parsePanelVideo(r: J): Track | null {
  if (!r) return null;
  if (r.primaryRenderer) r = r.primaryRenderer.playlistPanelVideoRenderer;
  if (!r?.videoId) return null;
  const sub = parseSubtitleRuns(r.longBylineText?.runs || []);
  const mvt = musicVideoType(r.navigationEndpoint?.watchEndpoint);
  return {
    videoId: r.videoId,
    title: runsText(r.title),
    artists: sub.artists.length ? sub.artists : [{ name: runsText(r.shortBylineText) }].filter((a) => a.name),
    album: sub.album,
    duration: parseDuration(runsText(r.lengthText)),
    thumbnail: bestThumb(r.thumbnail),
    isVideo: !!mvt && mvt !== 'MUSIC_VIDEO_TYPE_ATV',
  };
}

function parseItems(contents: J[], ctx?: ItemContext): MediaItem[] {
  const out: MediaItem[] = [];
  for (const c of contents || []) {
    const item = c.musicResponsiveListItemRenderer
      ? parseListItem(c.musicResponsiveListItemRenderer, ctx)
      : c.musicTwoRowItemRenderer
        ? parseTwoRowItem(c.musicTwoRowItemRenderer)
        : null;
    if (item) out.push(item);
  }
  return out;
}

/** Tous les rayons (carrousels et listes) d'une page. */
export function parseShelves(root: J): Shelf[] {
  const shelves: Shelf[] = [];
  const visit = (o: J) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(visit);
    for (const [k, v] of Object.entries<J>(o)) {
      if (k === 'musicCarouselShelfRenderer' || k === 'musicShelfRenderer') {
        const header = v.header?.musicCarouselShelfBasicHeaderRenderer;
        const title = runsText(header?.title || v.title);
        const more = header?.moreContentButton?.buttonRenderer?.navigationEndpoint?.browseEndpoint || v.bottomEndpoint?.browseEndpoint;
        const items = parseItems(v.contents);
        if (items.length) shelves.push({ title, items, browseId: more?.browseId, params: more?.params });
      } else if (v && typeof v === 'object') visit(v);
    }
  };
  visit(root);
  return shelves;
}

export function continuationToken(root: J): string | undefined {
  const next = findAll(root, 'nextContinuationData')[0]?.continuation;
  if (next) return next;
  return findAll(root, 'continuationCommand')[0]?.token;
}

// ---------- pages ----------

export function parseSearch(root: J): SearchResults {
  const res: SearchResults = { songs: [], videos: [], albums: [], artists: [], playlists: [] };
  const card = findFirst(root, 'musicCardShelfRenderer');
  if (card) {
    const nav = card.title?.runs?.[0]?.navigationEndpoint || card.onTap;
    const fake = { title: card.title, subtitle: card.subtitle, thumbnailRenderer: card.thumbnail, navigationEndpoint: nav };
    const top = parseTwoRowItem(fake);
    if (top) res.top = top;
  }
  const cardArtists = res.top?.kind === 'artist' ? [{ name: res.top.title, id: res.top.id }] : undefined;
  const cardItems = new Set(findAll(card, 'musicResponsiveListItemRenderer'));
  const items = findAll(root, 'musicResponsiveListItemRenderer')
    .map((r) => parseListItem(r, cardItems.has(r) ? { artists: cardArtists } : {}))
    .filter((x): x is MediaItem => !!x);
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.kind + it.id)) continue;
    seen.add(it.kind + it.id);
    if (it.kind === 'song') res.songs.push(it);
    else if (it.kind === 'video') res.videos.push(it);
    else if (it.kind === 'album' || it.kind === 'single') res.albums.push(it);
    else if (it.kind === 'artist') res.artists.push(it);
    else if (it.kind === 'playlist') res.playlists.push(it);
  }
  return res;
}

export function parseSuggestions(root: J): string[] {
  return findAll(root, 'searchSuggestionRenderer')
    .map((s) => s.navigationEndpoint?.searchEndpoint?.query || runsText(s.suggestion))
    .filter(Boolean);
}

function headerOf(root: J): J {
  return findFirst(root, 'musicResponsiveHeaderRenderer') || findFirst(root, 'musicDetailHeaderRenderer');
}

function headerPlaylistId(header: J): string | undefined {
  const play = findFirst(header?.buttons, 'musicPlayButtonRenderer');
  return play?.playNavigationEndpoint?.watchPlaylistEndpoint?.playlistId || play?.playNavigationEndpoint?.watchEndpoint?.playlistId;
}

function descriptionOf(header: J): string | undefined {
  const d = header?.description;
  if (!d) return undefined;
  return runsText(d.musicDescriptionShelfRenderer?.description || d) || undefined;
}

export function parseAlbum(root: J, id: string): AlbumPage {
  const h = headerOf(root) || {};
  const title = runsText(h.title);
  const subRuns = h.subtitle?.runs || [];
  const sub = parseSubtitleRuns(subRuns);
  const strap = parseSubtitleRuns(h.straplineTextOne?.runs || []);
  const artists = strap.artists.length ? strap.artists : sub.artists;
  const thumbnail = bestThumb(h.thumbnail);
  const albumRef = { name: title, id };

  const shelfNode = findAll(root, 'musicShelfRenderer')[0];
  const tracks = parseItems(shelfNode?.contents || [], { album: albumRef, thumbnail, artists, forceSong: true })
    .map((i) => i.track!)
    .filter(Boolean);
  const related = parseShelves(findAll(root, 'musicCarouselShelfRenderer').map((v) => ({ musicCarouselShelfRenderer: v })));

  return {
    id,
    title,
    artists,
    year: sub.year,
    kindLabel: sub.label,
    thumbnail,
    description: descriptionOf(h),
    playlistId: headerPlaylistId(h),
    tracks,
    related,
  };
}

export function parsePlaylistTracks(root: J): Track[] {
  const items = findAll(root, 'musicResponsiveListItemRenderer')
    .map((r) => parseListItem(r))
    .filter((x): x is MediaItem => !!x && !!x.track);
  return items.map((i) => i.track!);
}

export function parsePlaylist(root: J, browseId: string): PlaylistPage {
  const h = headerOf(root) || {};
  const shelf = findFirst(root, 'musicPlaylistShelfRenderer') || findFirst(root, 'musicShelfRenderer');
  const tracks = parsePlaylistTracks(shelf || {});
  const strap = runsText(h.straplineTextOne) || runsText(h.facepile?.avatarStackViewModel?.text?.content ? { simpleText: h.facepile.avatarStackViewModel.text.content } : undefined);
  return {
    id: browseId,
    playlistId: shelf?.playlistId || headerPlaylistId(h) || browseId.replace(/^VL/, ''),
    title: runsText(h.title),
    author: strap || undefined,
    thumbnail: bestThumb(h.thumbnail),
    description: descriptionOf(h),
    subtitle: [runsText(h.subtitle), runsText(h.secondSubtitle)].filter(Boolean).join(SEP),
    tracks,
  };
}

export function parseArtist(root: J, id: string): ArtistPage {
  const h = findFirst(root, 'musicImmersiveHeaderRenderer') || findFirst(root, 'musicVisualHeaderRenderer') || headerOf(root) || {};
  const ep = (b: J) => {
    const n = b?.buttonRenderer?.navigationEndpoint;
    return { playlistId: n?.watchPlaylistEndpoint?.playlistId || n?.watchEndpoint?.playlistId, videoId: n?.watchEndpoint?.videoId };
  };
  const radio = ep(h.startRadioButton);
  const shuffle = ep(h.playButton);
  const name = runsText(h.title);
  const shelves = parseShelves(root);
  const topIdx = shelves.findIndex((s) => s.items.some((i) => i.track));
  const topSongs = topIdx >= 0 ? shelves[topIdx].items.filter((i) => i.track).map((i) => i.track!) : [];
  // Les titres populaires n'ont souvent que l'artiste de la page : on complète.
  for (const t of topSongs) if (!t.artists.length) t.artists = [{ name, id }];
  return {
    id,
    name,
    thumbnail: bestThumb(h.thumbnail, 1200),
    description: runsText(h.description) || undefined,
    audience: runsText(h.monthlyListenerCount) || runsText(h.subscriptionButton?.subscribeButtonRenderer?.longSubscriberCountText) || undefined,
    radioPlaylistId: radio.playlistId,
    radioVideoId: radio.videoId,
    shufflePlaylistId: shuffle.playlistId,
    shuffleVideoId: shuffle.videoId,
    topSongs,
    shelves: shelves.filter((_, i) => i !== topIdx),
  };
}

export function parseNext(root: J): { tracks: Track[]; continuation?: string } {
  const panel = findFirst(root, 'playlistPanelRenderer') || findFirst(root, 'playlistPanelContinuation') || root;
  const tracks: Track[] = [];
  for (const c of panel.contents || []) {
    const t = parsePanelVideo(c.playlistPanelVideoRenderer || c.playlistPanelVideoWrapperRenderer);
    if (t) tracks.push(t);
  }
  const cont = findAll(panel, 'nextRadioContinuationData')[0]?.continuation || findAll(panel, 'nextContinuationData')[0]?.continuation;
  return { tracks, continuation: cont };
}

/** Accueil : rayons + jeton pour la suite. */
export function parseHome(root: J): { shelves: Shelf[]; continuation?: string } {
  const sl = findFirst(root, 'sectionListRenderer') || findFirst(root, 'sectionListContinuation') || root;
  return { shelves: parseShelves(sl.contents || sl), continuation: findAll(sl.continuations, 'nextContinuationData')[0]?.continuation };
}
