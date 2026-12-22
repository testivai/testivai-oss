/**
 * An `auto` margin in the style digest.
 *
 * getComputedStyle returns an auto margin's USED value: the free space it
 * absorbs. In a flex row (Bootstrap's `.me-auto` navbar list) that space is
 * whatever the siblings leave, so a brand text drawn 3 px wider by another
 * machine's font hinting moved the list's margin-right by 3 px, and the
 * style check called the list restyled, "a real change, not noise", although
 * no CSS touched it (agent-visual-benchmark, study 2).
 *
 * The collector now also writes `autoMarginStyleHash` for an element with an
 * auto margin: the same digest with each auto side recorded as `auto` (CSS
 * Typed OM's computedStyleMap() keeps the computed keyword). `styleHash` is
 * unchanged, so baselines captured before still compare as they did; the
 * compare uses the new digest only when both sides carry it.
 *
 * The real-browser counterpart is e2e/src/auto-margin.test.ts.
 */

import { buildElementMapExpression, collectElementMap, type CollectedElement, type ElementLike } from '../capture/element-map';
import { el, tree, type FakeEl } from './helpers/element-map-page';

/** A CSS Typed OM value as Chromium returns it: a keyword or a unit value, read through toString(). */
const typed = (text: string) => ({ toString: () => text });

/** Give an element a computedStyleMap() that answers the given computed values (anything else: 0px). */
function withTypedOm(e: FakeEl, computed: Record<string, string>): FakeEl {
  (e as FakeEl & { computedStyleMap(): unknown }).computedStyleMap = () => ({
    get: (prop: string) => typed(computed[prop] ?? '0px'),
  });
  return e;
}

const win = {
  devicePixelRatio: 1,
  scrollX: 0,
  scrollY: 0,
  getComputedStyle(target: ElementLike) {
    const e = target as FakeEl;
    if (e.throwsStyle) throw new Error('getComputedStyle failed');
    return { getPropertyValue: (prop: string) => e.styles[prop] ?? '' };
  },
};

/**
 * The benchmark's navbar: brand, a `.me-auto` list, a button. The list's
 * margin-right is auto; its used value is the row's free space.
 */
function navbar(opts: { usedMarginRight: string; listColor?: string; autoSides?: string[]; typedOm?: boolean; listThrows?: boolean }) {
  const body = el('body', [0, 0, 800, 600]);
  const nav = el('nav', [0, 0, 800, 56], { cls: ['navbar'], styles: { display: 'flex' } });
  const brand = el('a', [16, 8, 120, 40], { cls: ['navbar-brand'], styles: { 'font-size': '20px', 'margin-right': '16px' } });
  const list = el('ul', [152, 8, 160, 40], {
    cls: ['navbar-nav', 'me-auto'],
    styles: { display: 'flex', color: opts.listColor ?? 'rgb(0, 0, 0)', 'margin-right': opts.usedMarginRight, 'margin-left': '0px' },
    throwsStyle: opts.listThrows,
  });
  const button = el('button', [680, 8, 104, 40], { cls: ['btn'], styles: { 'margin-left': '0px' } });
  if (opts.typedOm !== false) {
    const sides = opts.autoSides ?? ['margin-right'];
    withTypedOm(list, Object.fromEntries(sides.map((s) => [s, 'auto'])));
    withTypedOm(brand, { 'margin-right': '16px' });
    withTypedOm(button, {});
  }
  tree(body, tree(nav, brand, list, button));
  return body;
}

const collect = (body: FakeEl): CollectedElement[] => collectElementMap({ body }, win, 3000);
const entry = (map: CollectedElement[], suffix: string) => {
  const found = map.find((e) => e.path.endsWith(suffix));
  if (!found) throw new Error(`no entry ending with ${suffix}`);
  return found;
};
const LIST = 'ul.navbar-nav';

describe('collectElementMap: an auto margin', () => {
  it('drift moves the used value: styleHash differs as before, autoMarginStyleHash does not', () => {
    const before = entry(collect(navbar({ usedMarginRight: '504.719px' })), LIST);
    const drifted = entry(collect(navbar({ usedMarginRight: '485.453px' })), LIST);
    expect(before.styleHash).not.toBe(drifted.styleHash);
    expect(before.autoMarginStyleHash).toMatch(/^[0-9a-f]{8}$/);
    expect(drifted.autoMarginStyleHash).toBe(before.autoMarginStyleHash);
  });

  it('styleHash is the used-value digest it always was, whatever Typed OM says', () => {
    const withOm = entry(collect(navbar({ usedMarginRight: '504.719px' })), LIST);
    const withoutOm = entry(collect(navbar({ usedMarginRight: '504.719px', typedOm: false })), LIST);
    expect(withOm.styleHash).toBe(withoutOm.styleHash);
  });

  it('an element without an auto margin gets no new key: its entry is byte-identical', () => {
    const map = collect(navbar({ usedMarginRight: '504.719px' }));
    const plain = collect(navbar({ usedMarginRight: '504.719px', typedOm: false }));
    for (const suffix of ['nav.navbar', 'a.navbar-brand', 'button.btn']) {
      expect(JSON.stringify(entry(map, suffix))).toBe(JSON.stringify(entry(plain, suffix)));
    }
    expect(Object.keys(entry(map, LIST))).toEqual(['path', 'x', 'y', 'width', 'height', 'styleHash', 'autoMarginStyleHash']);
  });

  it('which sides are auto is part of the digest', () => {
    const right = entry(collect(navbar({ usedMarginRight: '0px', autoSides: ['margin-right'] })), LIST);
    const both = entry(collect(navbar({ usedMarginRight: '0px', autoSides: ['margin-left', 'margin-right'] })), LIST);
    expect(both.autoMarginStyleHash).not.toBe(right.autoMarginStyleHash);
  });

  it('every other property still counts: a restyled list changes autoMarginStyleHash', () => {
    const before = entry(collect(navbar({ usedMarginRight: '504.719px' })), LIST);
    const restyled = entry(collect(navbar({ usedMarginRight: '485.453px', listColor: 'rgb(255, 0, 0)' })), LIST);
    expect(restyled.autoMarginStyleHash).not.toBe(before.autoMarginStyleHash);
  });

  it('without Typed OM (no computedStyleMap) nothing is added', () => {
    expect(entry(collect(navbar({ usedMarginRight: '504.719px', typedOm: false })), LIST)).not.toHaveProperty('autoMarginStyleHash');
  });

  it('a computedStyleMap() that throws adds nothing and leaves styleHash as it was', () => {
    const body = navbar({ usedMarginRight: '504.719px' });
    const list = body.children[0].children[1] as FakeEl & { computedStyleMap(): unknown };
    list.computedStyleMap = () => {
      throw new Error('not supported here');
    };
    const got = entry(collect(body), LIST);
    expect(got).not.toHaveProperty('autoMarginStyleHash');
    expect(got.styleHash).toBe(entry(collect(navbar({ usedMarginRight: '504.719px', typedOm: false })), LIST).styleHash);
  });

  it('when the computed styles could not be read, nothing is added', () => {
    expect(entry(collect(navbar({ usedMarginRight: '504.719px', listThrows: true })), LIST)).not.toHaveProperty('autoMarginStyleHash');
  });

  it('the serialized collector (what the page runs) records it too', () => {
    const run = (body: FakeEl) =>
      new Function('document', 'window', `return ${buildElementMapExpression(3000)};`)({ body }, win) as CollectedElement[];
    const before = entry(run(navbar({ usedMarginRight: '504.719px' })), LIST);
    const drifted = entry(run(navbar({ usedMarginRight: '485.453px' })), LIST);
    expect(before).toEqual(entry(collect(navbar({ usedMarginRight: '504.719px' })), LIST));
    expect(before.autoMarginStyleHash).toMatch(/^[0-9a-f]{8}$/);
    expect(drifted.autoMarginStyleHash).toBe(before.autoMarginStyleHash);
  });
});
