/**
 * Every reading of a snapshot card's page-side verdict (baseVerdict in
 * report/template.ts), pinned whole: one case per branch, in the order the
 * function tries them, so a split of the function cannot change what a card
 * says. The snapshots carry no environment and no capture health, so the
 * card shows baseVerdict's text as it is.
 */
import type { ReportData, SnapshotResult } from '../report/results';
import { renderHtml } from '../report/template';

type Dom = NonNullable<SnapshotResult['dom']>;

const snap = (extra: Partial<SnapshotResult> = {}): SnapshotResult => ({
  name: 'page',
  status: 'changed',
  diffPercent: 0.4,
  diffCount: 400,
  totalPixels: 100000,
  baselinePath: 'images/page/baseline.png',
  currentPath: 'images/page/current.png',
  diffPath: 'images/page/diff.png',
  ...extra,
});

/** The card's verdict, or null when it has none. Fails on more than one. */
const verdictOf = (snapshot: SnapshotResult): string | null => {
  const data: ReportData = {
    version: '2.9.0',
    timestamp: '2026-12-22T00:00:00.000Z',
    summary: {
      total: 1,
      passed: snapshot.status === 'passed' ? 1 : 0,
      changed: snapshot.status === 'changed' ? 1 : 0,
      newSnapshots: snapshot.status === 'new' ? 1 : 0,
    },
    snapshots: [snapshot],
  };
  const html = renderHtml(data);
  // The sidebar explains every case: keep to the snapshot cards.
  const main = html.slice(html.indexOf('<main'));
  const verdicts = main.match(/<div class="verdict [^"]*"><span>[\s\S]*?<\/span><\/div>/g) ?? [];
  expect(verdicts.length).toBeLessThanOrEqual(1);
  return verdicts[0] ?? null;
};

const DOM_CHANGED: Dom = { changed: true, noiseHint: false, summary: { added: 4, removed: 1, attributeChanges: 2, textChanges: 3 } };
const SAME_DOM: Dom = { changed: false, noiseHint: true, summary: null, styleCheck: 'match' };
const COVER = 'size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets';
const TALLER = { baseline: { width: 1280, height: 871 }, candidate: { width: 1280, height: 876 } };
const SHORTER = { baseline: { width: 1280, height: 876 }, candidate: { width: 1280, height: 871 } };

describe('report verdict, page-side readings (baseVerdict)', () => {
  describe('passed without a tolerance', () => {
    it('a DOM change is information, with nothing to approve', () => {
      expect(verdictOf(snap({ status: 'passed', diffPercent: 0, dom: DOM_CHANGED }))).toBe(
        '<div class="verdict v-pass"><span>Passed — nothing visible changed, but the DOM differs (4 added, 1 removed, 2 attribute, 3 text): hidden or off-screen content, or markup with no painted effect. Nothing to approve; worth knowing if the change was meant to be visible.</span></div>',
      );
    });

    it('no verdict without a DOM change, or with a DOM change that has no summary', () => {
      expect(verdictOf(snap({ status: 'passed', diffPercent: 0, dom: SAME_DOM }))).toBeNull();
      expect(verdictOf(snap({ status: 'passed', diffPercent: 0 }))).toBeNull();
      expect(verdictOf(snap({ status: 'passed', diffPercent: 0, dom: { ...DOM_CHANGED, summary: null } }))).toBeNull();
    });
  });

  it('a new snapshot is a first capture', () => {
    expect(verdictOf(snap({ status: 'new', diffPercent: 0, diffPath: undefined }))).toBe(
      '<div class="verdict v-new"><span>First capture — no baseline yet. Review the image, then approve to make it the baseline.</span></div>',
    );
  });

  describe('size changed', () => {
    it('a width change is the viewport or device scale, not the page, whatever the DOM says', () => {
      const wider = { baseline: { width: 1280, height: 800 }, candidate: { width: 1440, height: 800 } };
      expect(verdictOf(snap({ sizeMismatch: wider, dom: DOM_CHANGED }))).toBe(
        "<div class=\"verdict v-size\"><span>Size changed — width changed 1280 → 1440: viewport or device scale differs (baseline 1280×800 → current 1440×800) between the two captures, so this is not a page change. Re-capture at the baseline's viewport and device scale, or re-baseline if the new size is intended.</span></div>",
      );
      const both = { baseline: { width: 1280, height: 800 }, candidate: { width: 1440, height: 900 } };
      expect(verdictOf(snap({ sizeMismatch: both }))).toBe(
        "<div class=\"verdict v-size\"><span>Size changed — width changed 1280 → 1440 (and height 800 → 900): viewport or device scale differs (baseline 1280×800 → current 1440×900) between the two captures, so this is not a page change. Re-capture at the baseline's viewport and device scale, or re-baseline if the new size is intended.</span></div>",
      );
    });

    it('a height change with a DOM change names the summary and asks to confirm the change', () => {
      expect(verdictOf(snap({ sizeMismatch: TALLER, dom: DOM_CHANGED }))).toBe(
        '<div class="verdict v-size"><span>Size changed — page grew 5 px (baseline 1280×871 → current 1280×876); DOM 4 added, 1 removed, 2 attribute, 3 text: the DOM summary says what changed; every pixel of the added band at the bottom counts as changed, but the change itself can be anywhere on the page. Compare the images and confirm the change is intended before approving.</span></div>',
      );
    });

    it('a height change with a page shift places the change above the line', () => {
      expect(verdictOf(snap({ sizeMismatch: TALLER, dom: DOM_CHANGED, pageShift: { dy: 73, belowY: 203, count: 6 } }))).toBe(
        '<div class="verdict v-size"><span>Size changed — page grew 5 px (baseline 1280×871 → current 1280×876); DOM 4 added, 1 removed, 2 attribute, 3 text: everything below y=203 moved down 73 px, so look above that line; every pixel of the added band at the bottom counts as changed. Compare the images and confirm the change is intended before approving.</span></div>',
      );
    });

    it('a height change with an identical DOM asks only to compare the images', () => {
      expect(verdictOf(snap({ sizeMismatch: TALLER, dom: SAME_DOM }))).toBe(
        '<div class="verdict v-size"><span>Size changed — page grew 5 px (baseline 1280×871 → current 1280×876); DOM identical: no elements were added or removed, so the same content is laid out taller (a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content, or fonts or rendering that differ between machines); every pixel of the added band at the bottom counts as changed. Compare the images before approving.</span></div>',
      );
    });

    it('a height change without DOM data does not guess where', () => {
      expect(verdictOf(snap({ sizeMismatch: SHORTER }))).toBe(
        '<div class="verdict v-size"><span>Size changed — page shrank 5 px (baseline 1280×876 → current 1280×871): every pixel of the missing band at the bottom counts as changed, but the change itself can be anywhere on the page. Compare the images and confirm the change is intended before approving.</span></div>',
      );
    });

    it('a height change whose DOM changed without a summary names no DOM part', () => {
      expect(verdictOf(snap({ sizeMismatch: TALLER, dom: { ...DOM_CHANGED, summary: null } }))).toBe(
        '<div class="verdict v-size"><span>Size changed — page grew 5 px (baseline 1280×871 → current 1280×876): the DOM summary says what changed; every pixel of the added band at the bottom counts as changed, but the change itself can be anywhere on the page. Compare the images and confirm the change is intended before approving.</span></div>',
      );
    });
  });

  it('auto-passed with a DOM change: within the tolerance, but say the DOM differs', () => {
    expect(verdictOf(snap({ status: 'passed', autoPassed: 'threshold', dom: DOM_CHANGED }))).toBe(
      '<div class="verdict v-pass"><span>Auto-passed via the <code>threshold</code> criterion — within the configured tolerance, but the DOM differs (4 added, 1 removed, 2 attribute, 3 text). Nothing to approve; check the tolerance is meant to cover a markup change.</span></div>',
    );
  });

  describe('style-only change', () => {
    const restyled = (count: number, elements: string[], extra: Partial<Dom> = {}): Dom => ({
      changed: false,
      noiseHint: false,
      summary: null,
      styleCheck: 'mismatch',
      styleChanges: { count, elements },
      ...extra,
    });

    it('one element: named by its last selector step', () => {
      expect(verdictOf(snap({ dom: restyled(1, ['body > button.cta']) }))).toBe(
        "<div class=\"verdict v-style\"><span>Style-only change — a real change, not noise: 1 element restyled with identical DOM (<code>button.cta</code>). Confirm it's intended before approving.</span></div>",
      );
    });

    it('several elements: the first, then an ellipsis', () => {
      expect(verdictOf(snap({ dom: restyled(3, ['main > h1', 'nav > a', 'footer']) }))).toBe(
        "<div class=\"verdict v-style\"><span>Style-only change — a real change, not noise: 3 elements restyled with identical DOM (<code>h1</code>, …). Confirm it's intended before approving.</span></div>",
      );
    });

    it('no element listed: the count alone', () => {
      expect(verdictOf(snap({ dom: restyled(2, []) }))).toBe(
        "<div class=\"verdict v-style\"><span>Style-only change — a real change, not noise: 2 elements restyled with identical DOM. Confirm it's intended before approving.</span></div>",
      );
    });

    it('restyled with a DOM change is a structural change', () => {
      expect(verdictOf(snap({ dom: { ...DOM_CHANGED, styleCheck: 'mismatch', styleChanges: { count: 1, elements: ['h1'] } } }))).toBe(
        '<div class="verdict v-structural"><span>Structural change — the DOM differs (4 added, 1 removed, 2 attribute, 3 text). Review the diff and confirm the change is intended before approving.</span></div>',
      );
    });

    it('a mismatch without the restyled elements gives no verdict', () => {
      expect(verdictOf(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch' } }))).toBeNull();
    });
  });

  describe('layout shift', () => {
    it('down: look above the line', () => {
      expect(verdictOf(snap({ pageShift: { dy: 24, belowY: 300, count: 5 } }))).toBe(
        '<div class="verdict v-shift"><span>Layout shift — everything below y=300 moved down 24px (5 elements together). Look <em>above</em> that line for inserted or removed content; the moved elements themselves are unchanged.</span></div>',
      );
    });

    it('up, and ahead of a DOM change', () => {
      expect(verdictOf(snap({ dom: DOM_CHANGED, pageShift: { dy: -24, belowY: 300, count: 5 } }))).toBe(
        '<div class="verdict v-shift"><span>Layout shift — everything below y=300 moved up 24px (5 elements together). Look <em>above</em> that line for inserted or removed content; the moved elements themselves are unchanged.</span></div>',
      );
    });
  });

  describe('structural change', () => {
    it('names the non-zero buckets', () => {
      expect(verdictOf(snap({ dom: { changed: true, noiseHint: false, summary: { added: 0, removed: 2, attributeChanges: 0 } } }))).toBe(
        '<div class="verdict v-structural"><span>Structural change — the DOM differs (2 removed). Review the diff and confirm the change is intended before approving.</span></div>',
      );
    });

    it('all buckets zero: a structural difference', () => {
      expect(verdictOf(snap({ dom: { changed: true, noiseHint: false, summary: { added: 0, removed: 0, attributeChanges: 0, textChanges: 0 } } }))).toBe(
        '<div class="verdict v-structural"><span>Structural change — the DOM differs (structural difference). Review the diff and confirm the change is intended before approving.</span></div>',
      );
    });

    it('a DOM change without a summary gives no verdict', () => {
      expect(verdictOf(snap({ dom: { ...DOM_CHANGED, summary: null } }))).toBeNull();
    });
  });

  describe('identical DOM, matching styles', () => {
    const concentrated = { regions: [{ x: 10, y: 20, width: 100, height: 40, diffPixels: 400, diffPercent: 0.4 }] };

    it('concentrated in one area: a bad capture or a change the style check does not cover', () => {
      expect(verdictOf(snap({ dom: SAME_DOM, ...concentrated }))).toBe(
        `<div class="verdict v-unexplained"><span>Diff concentrated in one area — the DOM and computed styles are identical, but 1 region within 100×40 px, 4.0% of the page, changed. Render noise is small and scattered, so this is a bad capture, or a change the style check does not cover (${COVER}). Compare the images before approving.</span></div>`,
      );
    });

    it('concentrated and auto-passed: nothing to approve, so check before relying on the auto-pass', () => {
      expect(verdictOf(snap({ status: 'passed', autoPassed: 'noise', dom: SAME_DOM, ...concentrated }))).toBe(
        `<div class="verdict v-unexplained"><span>Diff concentrated in one area — the DOM and computed styles are identical, but 1 region within 100×40 px, 4.0% of the page, changed. Render noise is small and scattered, so this is a bad capture, or a change the style check does not cover (${COVER}). Compare the images before relying on the auto-pass.</span></div>`,
      );
    });

    it('large and spread out', () => {
      expect(verdictOf(snap({ diffPercent: 1.5, dom: SAME_DOM }))).toBe(
        `<div class="verdict v-unexplained"><span>Large diff — the DOM and computed styles are identical, but 1.50% of pixels differ, spread across the page: more than render noise usually changes. Often fonts or rendering that differ between the machines that captured the baseline and the current image; it can also be a bad capture or a change the style check does not cover (${COVER}). Compare the images before approving.</span></div>`,
      );
    });

    it('large and auto-passed', () => {
      expect(verdictOf(snap({ status: 'passed', autoPassed: 'threshold', diffPercent: 1.5, dom: SAME_DOM }))).toBe(
        `<div class="verdict v-unexplained"><span>Large diff — the DOM and computed styles are identical, but 1.50% of pixels differ, spread across the page: more than render noise usually changes. Often fonts or rendering that differ between the machines that captured the baseline and the current image; it can also be a bad capture or a change the style check does not cover (${COVER}). Compare the images before relying on the auto-pass.</span></div>`,
      );
    });

    it('small and scattered: likely render noise', () => {
      expect(verdictOf(snap({ dom: SAME_DOM }))).toBe(
        '<div class="verdict v-noise"><span>Likely render noise — pixels differ but the DOM and computed styles are identical and the diff is small and scattered (anti-aliasing, font hinting). Worth a glance, not a block.</span></div>',
      );
    });
  });

  it.each([
    ['unavailable', 'unavailable' as const],
    ['missing (older results)', undefined],
  ])('identical DOM, styles %s: not compared, so a stylesheet-only change is not ruled out', (_label, styleCheck) => {
    const dom: Dom = { changed: false, noiseHint: true, summary: null };
    if (styleCheck) dom.styleCheck = styleCheck;
    expect(verdictOf(snap({ dom }))).toBe(
      '<div class="verdict v-unverified"><span>Styles not compared — could be render noise or a stylesheet-only change: pixels differ and the DOM is identical, but computed styles were not compared (no comparable style digests on both sides), so a stylesheet-only change is not ruled out. Compare the images before approving.</span></div>',
    );
  });

  it('auto-passed with nothing else to say: reported for transparency', () => {
    expect(verdictOf(snap({ status: 'passed', autoPassed: 'shift', dom: { ...SAME_DOM, noiseHint: false } }))).toBe(
      '<div class="verdict v-pass"><span>Auto-passed via the <code>shift</code> criterion — reported for transparency, no action needed.</span></div>',
    );
  });

  it('changed with no reading: no verdict', () => {
    expect(verdictOf(snap({ dom: { ...SAME_DOM, noiseHint: false } }))).toBeNull();
    expect(verdictOf(snap())).toBeNull();
  });
});
