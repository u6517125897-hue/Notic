import { useEffect, useRef, type ReactNode } from 'react';
import { IconClose } from './Icons';

/** Close handlers of the open sheets, newest last (for the Android back button). */
const openSheets: (() => void)[] = [];

/** Close the topmost open sheet. Returns false when no sheet is open. */
export function closeTopSheet(): boolean {
  const close = openSheets[openSheets.length - 1];
  if (!close) return false;
  close();
  return true;
}

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, input, select')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    openSheets.push(onClose);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = openSheets.lastIndexOf(onClose);
      if (i >= 0) openSheets.splice(i, 1);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet-head">
          <h2 className="h-section">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
