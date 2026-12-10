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

/** The "label: value" rows of a components/Provenance detail, without its copy button and status. */
export function provenanceRows(details: Element): string[] {
  return [...details.querySelectorAll('.provenance-row')].map((row) => {
    const dd = row.querySelector('dd')!.cloneNode(true) as Element;
    dd.querySelectorAll('button, [role="status"]').forEach((n) => n.remove());
    return `${row.querySelector('dt')!.textContent}: ${dd.textContent!.trim()}`;
  });
}
