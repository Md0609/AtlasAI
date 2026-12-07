import { expect } from 'vitest';
import { GLOSSARY, type GlossaryKey } from '../components/glossary';

/**
 * AT-9 integration check: inside `scope`, each listed glossary term has an "Explain <term>" button
 * whose `aria-describedby` points at a tooltip holding exactly that term's central definition.
 * Returns the buttons found, keyed by term.
 */
export function expectTerms(scope: HTMLElement, keys: GlossaryKey[]) {
  const ids = new Set<string>();
  for (const k of keys) {
    const buttons = [...scope.querySelectorAll<HTMLButtonElement>('button.term-trigger')].filter(
      (b) => b.getAttribute('aria-label') === `Explain ${GLOSSARY[k].term}`,
    );
    expect(buttons.length, `Explain ${GLOSSARY[k].term}`).toBeGreaterThan(0);
    for (const b of buttons) {
      const id = b.getAttribute('aria-describedby')!;
      expect(ids.has(id), `duplicate id ${id}`).toBe(false);
      ids.add(id);
      const tip = document.getElementById(id)!;
      expect(tip.getAttribute('role')).toBe('tooltip');
      expect(tip.textContent).toBe(GLOSSARY[k].definition);
      expect(tip.hidden).toBe(true);
    }
  }
}
