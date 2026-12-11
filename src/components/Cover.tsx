import { Music } from 'lucide-react';
import { useEffect, useState } from 'react';
import { thumb } from '../lib/format';

/**
 * Pochette avec repli. Le serveur d'images de Google limite parfois le débit
 * (erreur 429) : on réessaie une fois, avec l'URL d'origine, avant d'abandonner.
 */
export function Cover({ src, size, className = '', round = false, alt = '' }: { src?: string; size: number; className?: string; round?: boolean; alt?: string }) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setAttempt(0);
  }, [src]);
  const shape = round ? 'rounded-full' : 'rounded-md';
  if (!src || attempt > 2) {
    return (
      <div className={`${shape} bg-raised flex items-center justify-center text-faint shrink-0 ${className}`}>
        <Music size={Math.max(14, Math.min(48, size / 3))} />
      </div>
    );
  }
  const url = attempt === 0 ? thumb(src, Math.min(1200, size * 2)) : src;
  return (
    <img
      key={attempt}
      src={url}
      alt={alt}
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setTimeout(() => setAttempt((a) => a + 1), 600 + attempt * 1200)}
      className={`${shape} object-cover bg-raised shrink-0 ${className}`}
    />
  );
}
