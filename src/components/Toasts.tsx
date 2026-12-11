import { X } from 'lucide-react';
import { useT } from '../i18n';
import { useUi } from '../store/ui';

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  const t = useT();
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      {toasts.map((toastItem) => (
        <div
          key={toastItem.id}
          data-testid="toast"
          className={`toast-in pointer-events-auto flex max-w-lg items-center gap-3 rounded-lg px-4 py-2.5 text-sm shadow-2xl shadow-black/50 ${
            toastItem.tone === 'error' ? 'bg-[#4a1d1d] text-red-100' : 'bg-fg text-bg'
          }`}
        >
          <span>{toastItem.text}</span>
          <button aria-label={t.common.close} onClick={() => dismiss(toastItem.id)} className="opacity-60 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
