import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { GLOSSARY, type GlossaryKey } from './glossary';

/** Space kept between the definition and the viewport edges, in px. */
const EDGE = 8;

/**
 * Contextual definition of a glossary term (objective.md AT-9): a small "?" button with the
 * accessible name "Explain <term>" and a `role="tooltip"` holding the definition from
 * `components/glossary.ts`.
 *
 * - The definition is always in the DOM (hidden while closed) and referenced by `aria-describedby`,
 *   so a screen reader announces it with the button. It holds text only — no controls.
 * - It shows on mouse hover and on keyboard focus, and the button toggles it: a tap opens it, a
 *   later tap or Enter/Space closes it. Not `title`: that fails keyboard and touch users.
 * - Escape closes it from anywhere without moving the focus; so does losing the focus or the mouse
 *   leaving both the button and the definition (the pointer can move onto the text, WCAG 1.4.13).
 * - While open, its horizontal position is clamped to the viewport, so at 360 px it is never clipped
 *   and never makes the page scroll sideways; it opens above the button when there is no room below.
 */
export function Term({ k }: { k: GlossaryKey }) {
  const entry = GLOSSARY[k];
  const id = useId();
  const tipId = `term-${k}-${id.replace(/:/g, '')}`;
  const [hover, setHover] = useState(false);
  const [active, setActive] = useState(false);
  const [shift, setShift] = useState(0);
  const [above, setAbove] = useState(false);
  const open = hover || active;
  // Whether it was open when a pointer press began: on touch, focus (which opens) fires between the
  // press and the click, so the click must toggle from the state before the press.
  const openAtPress = useRef<boolean | null>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLSpanElement>(null);

  const close = () => {
    setHover(false);
    setActive(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    // A tap or click elsewhere closes it, also where tapping does not move the focus (iOS Safari).
    const onPress = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setShift(0);
      setAbove(false);
      return;
    }
    const el = tipRef.current;
    if (!el) return;
    // Measured unshifted: the shift is reset to 0 whenever it closes.
    const r = el.getBoundingClientRect();
    if (r.width === 0) return; // not laid out (e.g. jsdom)
    const vw = document.documentElement.clientWidth || window.innerWidth;
    let next = 0;
    if (r.right > vw - EDGE) next = vw - EDGE - r.right;
    if (r.left + next < EDGE) next = EDGE - r.left;
    setShift(next);
    // Opens above the button when it would run past the bottom of the window and fits above.
    const vh = window.innerHeight;
    const top = rootRef.current?.getBoundingClientRect().top ?? 0;
    setAbove(r.bottom > vh - EDGE && top - r.height - EDGE >= EDGE);
  }, [open]);

  const onMouse = (inside: boolean) => (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setHover(inside);
  };

  return (
    <span ref={rootRef} className="term" onPointerEnter={onMouse(true)} onPointerLeave={onMouse(false)}>
      <button
        type="button"
        className="term-trigger"
        aria-label={`Explain ${entry.term}`}
        aria-describedby={tipId}
        aria-expanded={open}
        onPointerDown={() => {
          openAtPress.current = open;
        }}
        onFocus={() => setActive(true)}
        onBlur={() => {
          openAtPress.current = null;
          setActive(false);
        }}
        onClick={() => {
          const was = openAtPress.current ?? open;
          openAtPress.current = null;
          if (was) close();
          else setActive(true);
        }}
      >
        <span aria-hidden="true">?</span>
      </button>
      <span
        ref={tipRef}
        id={tipId}
        role="tooltip"
        className={above ? 'term-tip term-tip-above' : 'term-tip'}
        hidden={!open}
        style={shift ? { left: `${shift}px` } : undefined}
      >
        {entry.definition}
      </span>
    </span>
  );
}
