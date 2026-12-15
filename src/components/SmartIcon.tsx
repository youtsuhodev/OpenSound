import { CalendarClock, Flame, Sparkles } from 'lucide-react';
import type { SmartId } from '../lib/smart';

const ICONS = { 'most-played': Flame, recent: Sparkles, forgotten: CalendarClock } as const;

/** Icône d'une playlist intelligente ; avec `tile`, posée sur une vignette carrée. */
export function SmartIcon({ id, size, tile }: { id: SmartId; size: number; tile?: string }) {
  const Icon = ICONS[id];
  if (!tile) return <Icon size={size} />;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-md border border-line bg-raised text-accent ${tile}`}>
      <Icon size={size} />
    </span>
  );
}
