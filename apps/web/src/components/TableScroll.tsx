import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Horizontal scroll container for a table (objective.md AT-8). A table wider than the screen scrolls
 * inside this named region instead of making the whole page scroll at 360 px.
 *
 * The region only joins the Tab order — and only shows its border cue — while its content actually
 * overflows, so tables that fit do not add an extra, useless tab stop. Keyboard users can then scroll
 * it with the arrow keys once focused.
 */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={overflows ? 'table-scroll overflowing' : 'table-scroll'}
      role="region"
      aria-label={label}
      tabIndex={overflows ? 0 : undefined}
    >
      {children}
    </div>
  );
}
