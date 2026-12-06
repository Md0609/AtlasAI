import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem<K extends string> {
  key: K;
  label: string;
}

/**
 * Accessible tabs (objective.md AT-8), following the WAI-ARIA Authoring Practices "Tabs with
 * automatic activation" pattern:
 *
 * - `tablist` with an accessible name; each `tab` has `aria-selected` and `aria-controls`;
 *   each `tabpanel` has `aria-labelledby`. Ids are stable (`<idPrefix>-tab-<key>` / `-panel-<key>`).
 * - Roving tabindex: only the selected tab is in the Tab order. ArrowLeft/ArrowRight move to the
 *   previous/next tab with wrap-around, Home/End jump to the first/last; the selection follows the
 *   focus, so the panel always matches the focused tab.
 * - Every panel element exists so each `aria-controls` points at a real id, but only the selected
 *   one is visible and rendered: inactive views keep the previous behaviour of not mounting (and so
 *   not fetching) until they are opened.
 */
export function Tabs<K extends string>({
  label,
  idPrefix,
  tabs,
  selected,
  onSelect,
  children,
}: {
  label: string;
  idPrefix: string;
  tabs: ReadonlyArray<TabItem<K>>;
  selected: K;
  onSelect: (key: K) => void;
  /** Content of the selected panel. */
  children: ReactNode;
}) {
  const refs = useRef(new Map<K, HTMLButtonElement>());

  const go = (key: K) => {
    onSelect(key);
    refs.current.get(key)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = tabs.findIndex((t) => t.key === selected);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    go(tabs[next].key);
  };

  return (
    <>
      <div role="tablist" aria-label={label} className="tabs">
        {tabs.map((t) => {
          const isSelected = t.key === selected;
          return (
            <button
              key={t.key}
              ref={(el) => {
                if (el) refs.current.set(t.key, el);
                else refs.current.delete(t.key);
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${t.key}`}
              aria-selected={isSelected}
              aria-controls={`${idPrefix}-panel-${t.key}`}
              tabIndex={isSelected ? 0 : -1}
              className={isSelected ? 'tab active' : 'tab'}
              onClick={() => onSelect(t.key)}
              onKeyDown={onKeyDown}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.key}
          role="tabpanel"
          id={`${idPrefix}-panel-${t.key}`}
          aria-labelledby={`${idPrefix}-tab-${t.key}`}
          hidden={t.key !== selected}
          tabIndex={t.key === selected ? 0 : undefined}
          className="tabpanel"
        >
          {t.key === selected ? children : null}
        </div>
      ))}
    </>
  );
}

/** Focuses a tab rendered by `Tabs` (e.g. after a view switches tabs on its own). */
export function focusTab(idPrefix: string, key: string) {
  document.getElementById(`${idPrefix}-tab-${key}`)?.focus();
}
