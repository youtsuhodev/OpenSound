import { useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AddToPlaylistDialog } from './components/AddToPlaylist';
import { ContextMenu } from './components/ContextMenu';
import { ImportDialog } from './components/ImportDialog';
import { NowPlaying } from './components/NowPlaying';
import { PlayerBar } from './components/PlayerBar';
import { RightPanel } from './components/RightPanel';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { Spinner } from './components/States';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { VideoHost } from './components/VideoHost';
import { useT } from './i18n';
import { startReleaseWatch } from './lib/releaseCheck';
import { useEngine } from './lib/useEngine';
import AlbumPage from './pages/Album';
import ArtistPage from './pages/Artist';
import HomePage from './pages/Home';
import LibraryPage from './pages/Library';
import LikedPage from './pages/Liked';
import MyPlaylistPage from './pages/MyPlaylist';
import PlaylistPage from './pages/Playlist';
import SearchPage from './pages/Search';
import SettingsPage from './pages/Settings';
import SmartPlaylistPage from './pages/SmartPlaylist';
import ShelfPage from './pages/ShelfPage';
import { useLibrary } from './store/library';
import { startUpdateListener } from './store/update';
import { useUi } from './store/ui';

function Main() {
  const location = useLocation();
  const scroller = useRef<HTMLDivElement>(null);
  // Remonter en haut à chaque changement de page
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <div ref={scroller} data-testid="main-scroll" className="min-h-0 flex-1 overflow-y-auto">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/liked" element={<LikedPage />} />
        <Route path="/my/:id" element={<MyPlaylistPage />} />
        <Route path="/smart/:id" element={<SmartPlaylistPage />} />
        <Route path="/album/:id" element={<AlbumPage />} />
        <Route path="/artist/:id" element={<ArtistPage />} />
        <Route path="/playlist/:id" element={<PlaylistPage />} />
        <Route path="/shelf/:id" element={<ShelfPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<HomePage />} />
      </Routes>
    </div>
  );
}

export default function App() {
  const loaded = useLibrary((s) => s.loaded);
  const load = useLibrary((s) => s.load);
  const fullscreen = useUi((s) => s.fullscreen);
  const t = useT();
  useEngine();

  useEffect(() => {
    load();
    startUpdateListener();
  }, [load]);
  // Nouvelles sorties des artistes suivis (une fois la bibliothèque chargée)
  useEffect(() => (loaded ? startReleaseWatch() : undefined), [loaded]);

  if (!loaded) return <Spinner label={t.app.opening} />;

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative m-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-panel">
          <TopBar />
          <Main />
          {fullscreen && <NowPlaying />}
        </main>
        <RightPanel />
      </div>
      <PlayerBar />
      <VideoHost />
      <ContextMenu />
      <AddToPlaylistDialog />
      <ImportDialog />
      <Toasts />
    </div>
  );
}
