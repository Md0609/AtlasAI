import { useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'manual';

/**
 * Copy a verbatim value shown in an element (AT-7 trace id, AT-10 input hash). Uses the Clipboard
 * API when there is one; otherwise selects the element's text and tries the legacy copy command;
 * if that is unavailable too, the text stays selected and the state is `manual`, so the caller can
 * honestly tell the user to copy it by hand. Never claims a copy that did not happen.
 */
export function useCopy<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  const [state, setState] = useState<CopyState>('idle');

  const select = (): boolean => {
    const el = ref.current;
    const sel = typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (!el || !sel || typeof document.createRange !== 'function') return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  };

  const legacyCopy = (): boolean => {
    if (!select()) return false;
    try {
      return typeof document.execCommand === 'function' && document.execCommand('copy');
    } catch {
      return false;
    }
  };

  const copy = async () => {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        await clipboard.writeText(text);
        setState('copied');
        return;
      } catch {
        // Permission denied or insecure context: fall through to the legacy path.
      }
    }
    setState(legacyCopy() ? 'copied' : 'manual');
  };

  return { ref, state, copy };
}
