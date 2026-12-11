import { RefreshCw, WifiOff } from 'lucide-react';

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted" role="status">
      <span className="size-5 rounded-full border-2 border-line border-t-accent animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <WifiOff className="text-faint" size={32} />
      <p className="text-muted max-w-sm text-sm">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-1 inline-flex items-center gap-2 rounded-full bg-raised hover:bg-hover px-4 py-2 text-sm">
          <RefreshCw size={14} /> Réessayer
        </button>
      )}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
      <div className="text-faint mb-2">{icon}</div>
      <p className="font-semibold">{title}</p>
      {children && <div className="text-muted text-sm max-w-sm">{children}</div>}
    </div>
  );
}

/** Lignes fantômes pendant le chargement d'une liste. */
export function RowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-2 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-1.5">
          <div className="skeleton size-10" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-3 w-1/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
