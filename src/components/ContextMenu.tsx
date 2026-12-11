import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useUi } from '../store/ui';

export type MenuEntry =
  | { label: string; icon?: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }
  | { separator: true };

/** Menu contextuel global (clic droit ou bouton « … »). */
export function ContextMenu() {
  const menu = useUi((s) => s.menu);
  const close = useUi((s) => s.closeMenu);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - r.width - 8),
      y: Math.min(menu.y, window.innerHeight - r.height - 8),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
    };
  }, [menu, close]);

  if (!menu) return null;
  return (
    <div
      ref={ref}
      role="menu"
      data-testid="context-menu"
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 min-w-56 rounded-lg border border-line bg-raised p-1 shadow-2xl shadow-black/60"
    >
      {menu.entries.map((e, i) =>
        'separator' in e ? (
          <div key={i} className="my-1 h-px bg-line" />
        ) : (
          <button
            key={i}
            role="menuitem"
            disabled={e.disabled}
            onClick={() => {
              close();
              e.onClick();
            }}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-hover disabled:opacity-40 ${
              e.danger ? 'text-red-400' : ''
            }`}
          >
            <span className="w-4 text-muted [&>svg]:size-4">{e.icon}</span>
            {e.label}
          </button>
        ),
      )}
    </div>
  );
}
