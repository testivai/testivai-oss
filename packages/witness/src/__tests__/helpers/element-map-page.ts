/**
 * A duck-typed page for the element-map collector: one page that walks every
 * branch of collectElementMap (see element-map-pin.test.ts).
 */

import type { ElementLike } from '../../capture/element-map';

export interface FakeEl extends ElementLike {
  rect: { x: number; y: number; width: number; height: number };
  attrs: Record<string, string>;
  styles: Record<string, string>;
  throwsStyle: boolean;
  children: FakeEl[];
  parentElement: FakeEl | null;
  getAttribute(name: string): string | null;
  matches(selector: string): boolean;
}

export function el(
  tag: string,
  rect: [number, number, number, number],
  opts: { cls?: string[]; attrs?: Record<string, string>; styles?: Record<string, string>; throwsStyle?: boolean } = {},
): FakeEl {
  return {
    tagName: tag.toUpperCase(),
    classList: opts.cls ?? [],
    attrs: opts.attrs ?? {},
    styles: opts.styles ?? {},
    throwsStyle: opts.throwsStyle ?? false,
    children: [],
    parentElement: null,
    rect: { x: rect[0], y: rect[1], width: rect[2], height: rect[3] },
    getBoundingClientRect() {
      return this.rect;
    },
    getAttribute(name: string) {
      return Object.keys(this.attrs).includes(name) ? this.attrs[name] : null;
    },
    matches(selector: string) {
      if (/^\.[\w-]+$/.test(selector)) return (this.classList as string[]).includes(selector.slice(1));
      throw new Error(`SyntaxError: '${selector}' is not a valid selector`);
    },
  };
}

export function tree(parent: FakeEl, ...children: FakeEl[]): FakeEl {
  for (const c of children) {
    c.parentElement = parent;
    parent.children.push(c);
  }
  return parent;
}

export const fakeWindow = (dpr: number, scrollX: number, scrollY: number) => ({
  devicePixelRatio: dpr,
  scrollX,
  scrollY,
  getComputedStyle(target: ElementLike) {
    const e = target as FakeEl;
    if (e.throwsStyle) throw new Error('getComputedStyle failed');
    return { getPropertyValue: (prop: string) => e.styles[prop] ?? '' };
  },
});

/** Every branch of the walk on one page. */
export function page(): FakeEl {
  const body = el('body', [0, 0, 800, 1200], { styles: { color: 'rgb(0, 0, 0)', display: 'block' } });
  const header = el('header', [0, 0, 800, 80], { cls: ['site', 'sticky'], attrs: { 'data-testid': 'hdr' } });
  const title = el('h1', [16, 16, 300, 40.4], { styles: { color: 'rgb(255, 0, 0)', 'font-size': '32px', 'margin-left': '16px' } });
  const main = el('main', [0, 80.5, 800, 900]);
  const cards = [0, 1, 2].map((i) => el('div', [16 + i * 260, 100, 240, 120], { cls: ['card'], styles: { 'padding-top': `${i * 4}px` } }));
  const tiny = el('span', [0, 0, 3, 3]);
  const hidden = el('div', [0, 300, 400, 100], { cls: ['ghost'], styles: { visibility: 'hidden' } });
  const shown = el('p', [0, 300, 200, 20], { styles: { visibility: 'visible' } });
  const ads = el('section', [0, 420, 800, 90], { cls: ['ads'] });
  const adChild = el('div', [0, 420, 800, 90], { cls: ['banner'] });
  const boom = el('div', [0, 520, 100, 50], { cls: ['boom'], throwsStyle: true });
  const dup1 = el('div', [0, 580, 100, 40], { attrs: { 'data-testid': 'dup' } });
  const dup2 = el('div', [0, 630, 100, 40], { attrs: { 'data-testid': 'dup' } });
  const escaped = el('div', [0, 680, 100, 40], { attrs: { 'data-testid': 'a>b"c\\d\u0001' } });
  const inEscaped = el('i', [0, 680, 50, 20]);
  const empty = el('div', [0, 730, 100, 40], { attrs: { 'data-testid': '' }, cls: ['empty-id'] });
  const footer = el('footer', [0, 1100, 800, 100], { styles: { 'background-color': 'rgb(1, 2, 3)' } });
  tree(body, tree(header, title), main, footer);
  tree(main, ...cards, tiny, tree(hidden, shown), tree(ads, adChild), boom, dup1, dup2, tree(escaped, inEscaped), empty);
  return body;
}
