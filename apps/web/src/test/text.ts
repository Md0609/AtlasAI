/**
 * Text of an element as a sighted reader sees it with every glossary definition closed: the
 * `components/Term` buttons and their (hidden) definitions are left out. Used to check that adding
 * the glossary (AT-9) leaves figures, labels and provenance exactly as they were.
 */
export function textOf(el: Element | null | undefined): string | undefined {
  if (!el) return undefined;
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('.term').forEach((t) => t.remove());
  return copy.textContent?.trim();
}
