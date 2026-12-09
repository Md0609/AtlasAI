// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import { Term } from './Term';

/**
 * AT-9: the contextual definition. jsdom has no PointerEvent; a minimal one carries `pointerType`
 * so mouse hover and touch can be told apart exactly as in a browser. Keyboard activation of a
 * button (Enter/Space) is a `click` without a preceding pointer press; the browser check
 * (`npm run a11y -w apps/web`) presses the real keys.
 */
beforeAll(() => {
  if (!('PointerEvent' in window)) {
    class PointerEventPolyfill extends MouseEvent {
      pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerType = init.pointerType ?? '';
      }
    }
    (window as unknown as { PointerEvent: unknown }).PointerEvent = PointerEventPolyfill;
  }
});

afterEach(cleanup);

const trigger = (name = 'Explain HHI') => screen.getByRole('button', { name });
const tipOf = (b: HTMLElement) => document.getElementById(b.getAttribute('aria-describedby')!)!;
const isOpen = (b: HTMLElement) => !tipOf(b).hidden;

describe('Term', () => {
  it('is a named button described by a tooltip holding the central definition, closed at first', () => {
    render(<Term k="hhi" />);
    const b = trigger();
    expect(b.tagName).toBe('BUTTON');
    expect(b.getAttribute('type')).toBe('button');
    expect(b.hasAttribute('title')).toBe(false);
    const tip = tipOf(b);
    expect(tip.getAttribute('role')).toBe('tooltip');
    expect(tip.textContent).toBe(GLOSSARY.hhi.definition);
    expect(tip.querySelector('a, button, input, select, textarea, [tabindex]')).toBeNull();
    expect(isOpen(b)).toBe(false);
    expect(b.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens on keyboard focus; Escape closes it and leaves the focus on the button; blur closes it', () => {
    render(<Term k="hhi" />);
    const b = trigger();
    act(() => b.focus());
    expect(isOpen(b)).toBe(true);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(b, { key: 'Escape' });
    expect(isOpen(b)).toBe(false);
    expect(document.activeElement).toBe(b);
    fireEvent.click(b); // Enter/Space
    expect(isOpen(b)).toBe(true);
    act(() => b.blur());
    expect(isOpen(b)).toBe(false);
  });

  it('Enter/Space toggle it while focused: a later activation closes it', () => {
    render(<Term k="twr" />);
    const b = trigger('Explain TWR');
    act(() => b.focus());
    fireEvent.click(b);
    expect(isOpen(b)).toBe(false);
    expect(document.activeElement).toBe(b);
    fireEvent.click(b);
    expect(isOpen(b)).toBe(true);
  });

  it('opens on mouse hover, stays open over the definition, closes on leave and on Escape', () => {
    render(<Term k="mwr" />);
    const b = trigger('Explain MWR');
    fireEvent.pointerOver(b, { pointerType: 'mouse' });
    expect(isOpen(b)).toBe(true);
    // Moving from the button onto the definition stays inside the same wrapper.
    fireEvent.pointerOut(b, { pointerType: 'mouse', relatedTarget: tipOf(b) });
    fireEvent.pointerOver(tipOf(b), { pointerType: 'mouse', relatedTarget: b });
    expect(isOpen(b)).toBe(true);
    fireEvent.pointerOut(tipOf(b), { pointerType: 'mouse', relatedTarget: document.body });
    expect(isOpen(b)).toBe(false);
    fireEvent.pointerOver(b, { pointerType: 'mouse' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(isOpen(b)).toBe(false);
  });

  it('a mouse click on an open (hovered) definition closes it', () => {
    render(<Term k="mwr" />);
    const b = trigger('Explain MWR');
    fireEvent.pointerOver(b, { pointerType: 'mouse' });
    fireEvent.pointerDown(b, { pointerType: 'mouse' });
    act(() => b.focus());
    fireEvent.click(b);
    expect(isOpen(b)).toBe(false);
  });

  it('touch: a tap opens it (focus between press and click does not cancel it), a second tap or a tap elsewhere closes it', () => {
    render(
      <div>
        <Term k="unknown" />
        <p>elsewhere</p>
      </div>,
    );
    const b = trigger('Explain unknown');
    fireEvent.pointerOver(b, { pointerType: 'touch' });
    expect(isOpen(b)).toBe(false); // touch is not hover
    fireEvent.pointerDown(b, { pointerType: 'touch' });
    act(() => b.focus());
    fireEvent.click(b);
    expect(isOpen(b)).toBe(true);
    fireEvent.pointerDown(b, { pointerType: 'touch' });
    fireEvent.click(b);
    expect(isOpen(b)).toBe(false);
    // Without focus (iOS Safari does not focus on tap): open, then tap elsewhere.
    act(() => b.blur());
    fireEvent.pointerDown(b, { pointerType: 'touch' });
    fireEvent.click(b);
    expect(isOpen(b)).toBe(true);
    fireEvent.pointerDown(screen.getByText('elsewhere'), { pointerType: 'touch' });
    expect(isOpen(b)).toBe(false);
  });

  it('several instances, even of the same term, have unique ids and each describes its own button', () => {
    render(
      <p>
        <Term k="provenance" />
        <Term k="provenance" />
        <Term k="lookThrough" />
      </p>,
    );
    const buttons = screen.getAllByRole('button');
    const ids = buttons.map((b) => b.getAttribute('aria-describedby'));
    expect(new Set(ids).size).toBe(3);
    expect(buttons.map((b) => tipOf(b).textContent)).toEqual([
      GLOSSARY.provenance.definition,
      GLOSSARY.provenance.definition,
      GLOSSARY.lookThrough.definition,
    ]);
    act(() => buttons[0].focus());
    expect(buttons.map(isOpen)).toEqual([true, false, false]);
    act(() => buttons[1].focus());
    expect(buttons.map(isOpen)).toEqual([false, true, false]);
  });
});
