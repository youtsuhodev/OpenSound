import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useT } from '../i18n';
import { ytm } from '../lib/api';

export function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const urlQuery = location.pathname === '/search' ? params.get('q') || '' : '';
  const [value, setValue] = useState(urlQuery);
  const [sugg, setSugg] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const t = useT();

  useEffect(() => {
    setValue(urlQuery);
  }, [urlQuery]);

  // Raccourci Ctrl+K / Ctrl+F : aller à la recherche
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'f')) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open || !value.trim() || value === urlQuery) {
      setSugg([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      ytm.suggestions(value).then((s) => alive && setSugg(s), () => {});
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [value, open, urlQuery]);

  const go = (q: string) => {
    const query = q.trim();
    setOpen(false);
    setHi(-1);
    if (!query) return;
    setValue(query);
    const f = params.get('f');
    navigate(`/search?q=${encodeURIComponent(query)}${f && location.pathname === '/search' ? `&f=${f}` : ''}`);
    input.current?.blur();
  };

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-6">
      <div className="flex gap-2">
        <button aria-label={t.topbar.back} onClick={() => navigate(-1)} className="rounded-full bg-black/40 p-1.5 text-muted hover:text-fg">
          <ChevronLeft size={20} />
        </button>
        <button aria-label={t.topbar.forward} onClick={() => navigate(1)} className="rounded-full bg-black/40 p-1.5 text-muted hover:text-fg">
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="relative w-full max-w-md">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            go(hi >= 0 && sugg[hi] ? sugg[hi] : value);
          }}
        >
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            data-testid="search-input"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(true);
              setHi(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHi((h) => Math.min(h + 1, sugg.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHi((h) => Math.max(h - 1, -1));
              } else if (e.key === 'Escape') {
                setOpen(false);
                input.current?.blur();
              }
            }}
            placeholder={t.topbar.placeholder}
            aria-label={t.topbar.search}
            className="w-full rounded-full border border-transparent bg-raised py-2.5 pl-10 pr-9 text-sm outline-none placeholder:text-faint hover:bg-hover focus:border-line focus:bg-hover"
          />
          {value && (
            <button type="button" aria-label={t.topbar.clear} onClick={() => (setValue(''), input.current?.focus())} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-fg">
              <X size={16} />
            </button>
          )}
        </form>
        {open && sugg.length > 0 && (
          <ul role="listbox" data-testid="suggestions" className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-lg border border-line bg-raised py-1 shadow-2xl">
            {sugg.map((s, i) => (
              <li key={s}>
                <button
                  role="option"
                  aria-selected={i === hi}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(s)}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm ${i === hi ? 'bg-hover' : 'hover:bg-hover'}`}
                >
                  <Search size={14} className="text-faint" /> {s}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}
