// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs, type TabItem } from './Tabs';
import { TableScroll } from './TableScroll';

afterEach(cleanup);

type K = 'a' | 'b' | 'c';
const ITEMS: TabItem<K>[] = [
  { key: 'a', label: 'Alpha' },
  { key: 'b', label: 'Beta' },
  { key: 'c', label: 'Gamma' },
];

function Harness({ onMount }: { onMount?: (k: K) => void }) {
  const [sel, setSel] = useState<K>('a');
  return (
    <>
      <button type="button">before</button>
      <Tabs label="Views" idPrefix="t" tabs={ITEMS} selected={sel} onSelect={setSel}>
        <Panel k={sel} onMount={onMount} />
      </Tabs>
    </>
  );
}

function Panel({ k, onMount }: { k: K; onMount?: (k: K) => void }) {
  onMount?.(k);
  return <p>content {k}</p>;
}

const tab = (name: string) => screen.getByRole('tab', { name });
const selected = () => screen.getAllByRole('tab').filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent);

describe('Tabs (AT-8, WAI-ARIA tabs pattern)', () => {
  it('exposes a named tablist, tabs with selection and panels linked by id', () => {
    render(<Harness />);
    const list = screen.getByRole('tablist', { name: 'Views' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(tabs.every((t) => list.contains(t))).toBe(true);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);

    // Every aria-controls points at an existing tabpanel, which points back with aria-labelledby.
    for (const t of tabs) {
      const panel = document.getElementById(t.getAttribute('aria-controls')!)!;
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(t.id);
    }
    expect(tab('Alpha').id).toBe('t-tab-a');
    expect(tab('Alpha').getAttribute('aria-controls')).toBe('t-panel-a');

    // Only the selected panel is visible and has content; the accessible name comes from its tab.
    const visible = screen.getByRole('tabpanel');
    expect(visible.id).toBe('t-panel-a');
    expect(screen.getByRole('tabpanel', { name: 'Alpha' }).textContent).toBe('content a');
    expect((document.getElementById('t-panel-b') as HTMLElement).hidden).toBe(true);
    expect(document.getElementById('t-panel-b')!.textContent).toBe('');
  });

  it('uses a roving tabindex: only the selected tab is in the Tab order', () => {
    render(<Harness />);
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    fireEvent.click(tab('Gamma'));
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, -1, 0]);
    // The visible panel is reachable after the tab; hidden panels are not focusable.
    expect(screen.getByRole('tabpanel').tabIndex).toBe(0);
    expect(document.getElementById('t-panel-a')!.hasAttribute('tabindex')).toBe(false);
  });

  it('ArrowRight/ArrowLeft move with wrap-around and focus follows the selection', () => {
    render(<Harness />);
    tab('Alpha').focus();

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(selected()).toEqual(['Beta']);
    expect(document.activeElement).toBe(tab('Beta'));
    expect(screen.getByRole('tabpanel').textContent).toBe('content b');

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(selected()).toEqual(['Alpha']); // wrapped from the last to the first
    expect(document.activeElement).toBe(tab('Alpha'));

    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(selected()).toEqual(['Gamma']); // wrapped from the first to the last
    expect(document.activeElement).toBe(tab('Gamma'));
  });

  it('Home and End jump to the first and last tab', () => {
    render(<Harness />);
    tab('Alpha').focus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(selected()).toEqual(['Gamma']);
    expect(document.activeElement).toBe(tab('Gamma'));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(selected()).toEqual(['Alpha']);
    expect(document.activeElement).toBe(tab('Alpha'));
  });

  it('ignores other keys and keeps their default behaviour', () => {
    render(<Harness />);
    tab('Alpha').focus();
    for (const key of ['ArrowDown', 'ArrowUp', 'a', 'Tab']) {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(selected()).toEqual(['Alpha']);
  });

  it('prevents page scrolling for the keys it handles', () => {
    render(<Harness />);
    tab('Alpha').focus();
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    }
  });

  it('mounts only the selected view, as before (inactive views do not load)', () => {
    const onMount = vi.fn();
    render(<Harness onMount={onMount} />);
    expect(new Set(onMount.mock.calls.map((c) => c[0]))).toEqual(new Set(['a']));
    fireEvent.click(tab('Beta'));
    expect(onMount).toHaveBeenLastCalledWith('b');
    expect(screen.queryByText('content a')).toBeNull();
  });
});

describe('TableScroll (AT-8)', () => {
  it('is a named region and stays out of the Tab order while the table fits', () => {
    render(
      <TableScroll label="Positions table">
        <table><tbody><tr><td>x</td></tr></tbody></table>
      </TableScroll>,
    );
    const region = screen.getByRole('region', { name: 'Positions table' });
    expect(region.className).toBe('table-scroll');
    expect(region.hasAttribute('tabindex')).toBe(false);
  });

  it('becomes focusable and shows its cue when the table overflows', () => {
    const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(800);
    const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    try {
      render(
        <TableScroll label="Wide table">
          <table><tbody><tr><td>x</td></tr></tbody></table>
        </TableScroll>,
      );
      const region = screen.getByRole('region', { name: 'Wide table' });
      expect(region.tabIndex).toBe(0);
      expect(region.className).toBe('table-scroll overflowing');
    } finally {
      sw.mockRestore();
      cw.mockRestore();
    }
  });
});
