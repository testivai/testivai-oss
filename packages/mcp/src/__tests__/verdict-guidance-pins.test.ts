/**
 * Every page-side verdict (pageVerdict, read through verdictFor with no
 * environment) and every line of explain_snapshot's guidance, pinned whole,
 * with the layers it returns. pageVerdict and explainSnapshot are split
 * below complexity 10 (CLAUDE.md), so each branch has a case here and a split
 * cannot change a word.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { type CaptureHealth, snapshotCaptureHealth } from '@testivai/witness/report';
import { explainSnapshot, type ResultsFile, type SnapshotExplanation, type SnapshotResult, verdictFor } from '../lib';

const HEALTHY: CaptureHealth = {
  fonts: { status: 'loaded', failed: [] },
  stylesheets: { failed: 0, urls: [] },
  images: { broken: 0, urls: [] },
  resources: { status: 'checked', failed: {} },
};
const FONT_FAILED: CaptureHealth = { ...HEALTHY, fonts: { status: 'loaded', failed: [{ family: 'Fancy', weight: 'normal', style: 'normal' }] } };
const IMAGE_BROKEN: CaptureHealth = { ...HEALTHY, images: { broken: 1, urls: ['example.com/img/hero.png'] } };

const ENV_130 = {
  os: { platform: 'linux', release: '6.8.0', arch: 'x64', distro: 'ubuntu 24.04' },
  browser: { name: 'chromium', version: '130.0.6723.58', headless: true },
  framework: { name: 'playwright', version: '1.48.2', language: 'typescript' },
  adapter: { name: '@testivai/witness-playwright', version: '2.0.5', captureMethod: 'full-page:cdp' },
};
const ENV_141 = { ...ENV_130, browser: { ...ENV_130.browser, version: '141.0.7390.37' }, framework: { ...ENV_130.framework, version: '1.64.1' } };
/** A browser upgrade: rendering changes, and a framework bump for context. */
const BUMP = { delta: ['browser.version', 'framework.version'], renderingDelta: ['browser.version'], baseline: ENV_130, candidate: ENV_141 };

type Dom = NonNullable<SnapshotResult['dom']>;
const SAME_DOM: Dom = { changed: false, noiseHint: true, summary: null, styleCheck: 'match' };
const DOM_CHANGED: Dom = { changed: true, noiseHint: false, summary: { added: 4, removed: 1, attributeChanges: 2, textChanges: 3 } };
const TALLER = { baseline: { width: 1280, height: 871 }, candidate: { width: 1280, height: 876 } };
const SHORTER = { baseline: { width: 1280, height: 876 }, candidate: { width: 1280, height: 871 } };
const WIDER = { baseline: { width: 1280, height: 800 }, candidate: { width: 1440, height: 800 } };
/** One region of 100×40 px on a 100 000 px page: 4% of it, concentrated. */
const ONE_AREA = [{ x: 10, y: 20, width: 100, height: 40, elements: [{ selector: 'main > .card', role: 'changed' as const }] }];

const snap = (extra: Partial<SnapshotResult> = {}): SnapshotResult => ({
  name: 'page',
  status: 'changed',
  diffPercent: 0.4,
  totalPixels: 100000,
  ...extra,
});

describe('pageVerdict, read through verdictFor', () => {
  it('passed, nothing changed', () => {
    expect(verdictFor(snap({ status: 'passed', diffPercent: 0, dom: SAME_DOM }))).toBe('passed — no visual change');
  });

  it('passed, the DOM changed: information, nothing to approve', () => {
    expect(verdictFor(snap({ status: 'passed', diffPercent: 0, dom: DOM_CHANGED }))).toBe('passed — nothing visible changed, but the DOM differs (4 added, 1 removed, 2 attribute changes, 3 text changes): hidden or off-screen content, or markup with no painted effect; nothing to approve');
  });

  it('passed, the DOM changed without a summary', () => {
    expect(verdictFor(snap({ status: 'passed', diffPercent: 0, dom: { ...DOM_CHANGED, summary: null } }))).toBe('passed — no visual change');
  });

  it('auto-passed', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'threshold', dom: { ...SAME_DOM, noiseHint: false } }))).toBe("passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance");
  });

  it('auto-passed without a diff percentage', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'threshold', diffPercent: undefined }))).toBe("passed — auto-passed by the configured 'threshold' criterion: pixels differ, within its tolerance");
  });

  it('auto-passed with a DOM change', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'threshold', dom: DOM_CHANGED }))).toBe("passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance; the DOM also changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — nothing to approve, but check the tolerance is meant to cover a markup change");
  });

  it('noise auto-pass, styles unavailable', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'noise', dom: { ...SAME_DOM, styleCheck: 'unavailable' } }))).toBe("passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance; styles were not compared (style check unavailable), so a stylesheet-only change is not ruled out — look at the diff");
  });

  it('noise auto-pass, no style check in the results', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'noise', dom: { changed: false, noiseHint: true, summary: null } }))).toBe("passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance; styles were not compared (no style check in these results), so a stylesheet-only change is not ruled out — look at the diff");
  });

  it('noise auto-pass, concentrated in one area', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'noise', dom: SAME_DOM, regions: ONE_AREA }))).toBe("passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance; but the diff is concentrated in one area (1 region within 100×40 px, 4.0% of the page), which render noise is not — look at the diff");
  });

  it('noise auto-pass, small and scattered', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'noise', dom: SAME_DOM }))).toBe("passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance");
  });

  it('threshold auto-pass, concentrated: no noise caveat', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'threshold', dom: SAME_DOM, regions: ONE_AREA }))).toBe("passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance");
  });

  it('threshold auto-pass, styles not compared: no noise caveat', () => {
    expect(verdictFor(snap({ status: 'passed', autoPassed: 'threshold', dom: { changed: false, noiseHint: true, summary: null } }))).toBe("passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance");
  });

  it('new snapshot', () => {
    expect(verdictFor(snap({ status: 'new', diffPercent: 0 }))).toBe('new snapshot — no baseline yet; a human should review and approve it');
  });

  it('width changed', () => {
    expect(verdictFor(snap({ diffPercent: 12.5, sizeMismatch: WIDER, dom: DOM_CHANGED }))).toBe("changed (12.50% pixels differ) — width changed 1280 → 1440: viewport or device scale differs (baseline 1280×800 → current 1440×800), so this is not a page change and the diff is on a padded canvas that does not describe the page; re-capture at the baseline's viewport and device scale, or re-baseline if the new size is intended");
  });

  it('height changed, DOM identical', () => {
    expect(verdictFor(snap({ diffPercent: 3.2, sizeMismatch: TALLER, dom: SAME_DOM }))).toBe('changed (3.20% pixels differ) — page grew 5 px (baseline 1280×871 → current 1280×876) with an identical DOM: no elements were added or removed, so the same content is laid out taller (a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content; fonts or rendering that differ between machines; or a bad capture); every pixel of the added band at the bottom counts as changed; compare the images (get_diff) before approving');
  });

  it('height changed, DOM changed', () => {
    expect(verdictFor(snap({ diffPercent: 3.2, sizeMismatch: SHORTER, dom: DOM_CHANGED }))).toBe('changed (3.20% pixels differ) — page shrank 5 px (baseline 1280×876 → current 1280×871) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes): the DOM summary says what changed; every pixel of the missing band at the bottom counts as changed, but the change itself can be anywhere on the page; confirm it is intended before approving');
  });

  it('height changed, DOM changed without a summary', () => {
    expect(verdictFor(snap({ diffPercent: 3.2, sizeMismatch: TALLER, dom: { ...DOM_CHANGED, summary: null } }))).toBe('changed (3.20% pixels differ) — page grew 5 px (baseline 1280×871 → current 1280×876) and the DOM changed: the DOM summary says what changed; every pixel of the added band at the bottom counts as changed, but the change itself can be anywhere on the page; confirm it is intended before approving');
  });

  it('height changed, no DOM data', () => {
    expect(verdictFor(snap({ diffPercent: 3.2, sizeMismatch: TALLER }))).toBe('changed (3.20% pixels differ) — page grew 5 px (baseline 1280×871 → current 1280×876): every pixel of the added band at the bottom counts as changed, but the change itself can be anywhere on the page; confirm it is intended before approving');
  });

  it('identical DOM, styles unavailable', () => {
    expect(verdictFor(snap({ dom: { ...SAME_DOM, styleCheck: 'unavailable' } }))).toBe('changed (0.40% pixels differ) but the DOM is structurally identical and styles were not compared (style check unavailable) — could be render noise or a stylesheet-only change; look at the diff before approving');
  });

  it('identical DOM, no style check in the results', () => {
    expect(verdictFor(snap({ dom: { changed: false, noiseHint: true, summary: null } }))).toBe('changed (0.40% pixels differ) but the DOM is structurally identical and styles were not compared (no style check in these results) — could be render noise or a stylesheet-only change; look at the diff before approving');
  });

  it('identical DOM, matching styles, concentrated in one area', () => {
    expect(verdictFor(snap({ dom: SAME_DOM, regions: ONE_AREA }))).toBe('changed (0.40% pixels differ) — the DOM and computed styles both match, but the diff is concentrated in one area (1 region within 100×40 px, 4.0% of the page): a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving');
  });

  it('identical DOM, matching styles, large', () => {
    expect(verdictFor(snap({ diffPercent: 1.5, dom: SAME_DOM }))).toBe('changed (1.50% pixels differ) — the DOM and computed styles both match, but the diff is large (over 1% of pixels, spread across the page), more than render noise usually changes: it can be fonts or rendering that differ between machines, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving');
  });

  it('identical DOM, matching styles, large, no diff percentage', () => {
    expect(verdictFor(snap({ diffPercent: undefined, dom: SAME_DOM }))).toBe('changed (pixels differ) — the DOM and computed styles both match, but the diff is large (over 1% of pixels, spread across the page), more than render noise usually changes: it can be fonts or rendering that differ between machines, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving');
  });

  it('identical DOM, matching styles, small and scattered', () => {
    expect(verdictFor(snap({ dom: SAME_DOM }))).toBe("changed (0.40% pixels differ) but the DOM and computed styles both match and the diff is small and scattered — likely render noise (font hinting, anti-aliasing); mention it, don't block");
  });

  it('DOM changed', () => {
    expect(verdictFor(snap({ dom: DOM_CHANGED }))).toBe('changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving');
  });

  it('DOM changed without a summary', () => {
    expect(verdictFor(snap({ dom: { ...DOM_CHANGED, summary: null } }))).toBe('changed (0.40% pixels differ) and the DOM changed — a real structural change; confirm it is intended before approving');
  });

  it('DOM changed and restyled: a DOM change', () => {
    expect(verdictFor(snap({ dom: { ...DOM_CHANGED, styleCheck: 'mismatch', styleChanges: { count: 1, elements: ['h1'] } } }))).toBe('changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving');
  });

  it('style-only, one element', () => {
    expect(verdictFor(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch', styleChanges: { count: 1, elements: ['body > button.cta'] } } }))).toBe('changed (0.40% pixels differ) — style-only change: 1 element restyled with identical DOM (body > button.cta); a real change, not noise — confirm it is intended before approving');
  });

  it('style-only, four elements', () => {
    expect(verdictFor(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch', styleChanges: { count: 4, elements: ['h1', 'h2', 'p', 'a'] } } }))).toBe('changed (0.40% pixels differ) — style-only change: 4 elements restyled with identical DOM (h1, h2, p, …); a real change, not noise — confirm it is intended before approving');
  });

  it('style-only, without the restyled elements', () => {
    expect(verdictFor(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch' } }))).toBe('changed (0.40% pixels differ) — style-only change: 0 elements restyled with identical DOM; a real change, not noise — confirm it is intended before approving');
  });

  it('identical DOM without the noise hint, style check unavailable', () => {
    expect(verdictFor(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'unavailable' } }))).toBe('changed (0.40% pixels differ) but the DOM is identical and no element map was captured on both sides, so the style check could not run — treat as needing human review');
  });

  it('identical DOM without the noise hint, styles matching', () => {
    expect(verdictFor(snap({ dom: { ...SAME_DOM, noiseHint: false } }))).toBe('changed (0.40% pixels differ) but the DOM is identical — treat as needing human review');
  });

  it('no DOM data', () => {
    expect(verdictFor(snap())).toBe('changed (0.40% pixels differ) — no DOM data; treat as needing human review');
  });

  it('no DOM data, no diff percentage', () => {
    expect(verdictFor(snap({ diffPercent: undefined }))).toBe('changed (pixels differ) — no DOM data; treat as needing human review');
  });
});

describe('explainSnapshot', () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'testivai-mcp-pins-'));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** explain_snapshot for a results.json holding this one snapshot, with the given run-level fields. */
  const explain = (snapshot: SnapshotResult, run: Partial<ResultsFile> = {}): SnapshotExplanation => {
    const results: ResultsFile = {
      version: '2.9.0',
      timestamp: '2026-12-22T00:00:00.000Z',
      summary: { total: 1, passed: 0, changed: 1, newSnapshots: 0 },
      snapshots: [snapshot],
      ...run,
    };
    fs.mkdirSync(path.join(root, 'visual-report'), { recursive: true });
    fs.writeFileSync(path.join(root, 'visual-report', 'results.json'), JSON.stringify(results));
    return explainSnapshot(root, snapshot.name) as SnapshotExplanation;
  };
  const reading = (e: SnapshotExplanation) => ({ verdict: e.verdict, guidance: e.guidance });

  it('no results: null; a name that is neither a snapshot nor a missing baseline: null', () => {
    expect(explainSnapshot(root, 'page')).toBeNull();
    explain(snap());
    expect(explainSnapshot(root, 'other')).toBeNull();
  });

  it('a missing baseline gets its own explanation (pinned in lib.test.ts)', () => {
    explain(snap(), { missingBaselines: ['pricing'] });
    expect(explainSnapshot(root, 'pricing')).toMatchObject({ name: 'pricing', status: 'missing' });
  });

  it('unhealthy capture', () => {
    expect(reading(explain(snap({ dom: { ...SAME_DOM, noiseHint: false }, captureHealth: snapshotCaptureHealth(HEALTHY, FONT_FAILED) })))).toEqual({
      verdict: "changed (0.40% pixels differ) — unhealthy capture: web font 'Fancy' failed to load, so the page rendered with a fallback font; an unhealthy capture is a glitch of the capture or a broken asset, not render noise: fix the page, the server or the test and re-run; never approve it as a baseline",
      guidance: [
        "Unhealthy capture: web font 'Fancy' failed to load, so the page rendered with a fallback font. The capture does not show the page as built, so this diff is not render noise and says nothing reliable about the page: an unhealthy capture is a glitch of the capture or a broken asset, not render noise: fix the page, the server or the test and re-run; never approve it as a baseline. If the change under test touched the asset that failed (moved, renamed or removed a font or stylesheet, or changed its path), it is a bug in that change.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('unhealthy, the same on both sides, auto-passed', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'threshold', dom: { ...SAME_DOM, noiseHint: false }, captureHealth: snapshotCaptureHealth(FONT_FAILED, FONT_FAILED) })))).toEqual({
      verdict: "passed — auto-passed by the 'threshold' criterion (0.40% pixels differ), but neither image shows the page as built (unhealthy capture: web font 'Fancy' failed to load, so the page rendered with a fallback font; the baseline was captured with the same failures); the same assets failed in both captures, so the pass tolerances (maxDiffPercent, maxDiffPixels, shiftTolerance) still apply, but this is never render noise and noise auto-pass never applies: fix the broken asset, then re-baseline from a healthy run",
      guidance: [
        "Unhealthy capture, the same on both sides: web font 'Fancy' failed to load, so the page rendered with a fallback font; the baseline was captured with the same failures. Neither image shows the page as built, but both are missing the same assets, so the diff compares like with like: the same assets failed in both captures, so the pass tolerances (maxDiffPercent, maxDiffPixels, shiftTolerance) still apply, but this is never render noise and noise auto-pass never applies: fix the broken asset, then re-baseline from a healthy run.",
        "This diff auto-passed via the 'threshold' criterion — reported for transparency, no action needed.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('new snapshot', () => {
    expect(explain(snap({ status: 'new', diffPercent: 0 }))).toEqual({
      name: 'page',
      status: 'new',
      verdict: 'new snapshot — no baseline yet; a human should review and approve it',
      layers: {
        pixel: {
          diffPercent: 0,
          regionCount: 0,
          regions: [],
          shape: null,
          sizeMismatch: null,
        },
        environment: null,
        element: {
          pageShift: null,
          shiftedSelectors: [],
          changedSelectors: [],
        },
        dom: null,
        health: null,
      },
      guidance: [
        'No baseline exists yet — this is a first capture, not a regression. A human should review and approve it.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('new snapshot with missing baselines', () => {
    expect(reading(explain(snap({ name: 'pricing-v2', status: 'new', diffPercent: 0 }), { missingBaselines: ['pricing'] }))).toEqual({
      verdict: 'new snapshot — no baseline yet; a human should review and approve it',
      guidance: [
        'No baseline exists yet — this is a first capture, not a regression. A human should review and approve it.',
        'Missing baselines this run (no capture): pricing. If this new snapshot is one of them under another name, it is a rename: judge the two together before approving it.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('new snapshot with more than ten missing baselines', () => {
    expect(reading(explain(snap({ name: 'fresh', status: 'new', diffPercent: 0 }), { missingBaselines: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11'] }))).toEqual({
      verdict: 'new snapshot — no baseline yet; a human should review and approve it',
      guidance: [
        'No baseline exists yet — this is a first capture, not a regression. A human should review and approve it.',
        'Missing baselines this run (no capture): m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, …. If this new snapshot is one of them under another name, it is a rename: judge the two together before approving it.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('strict policy, environment changed', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, environment: { ...BUMP, policy: 'strict' } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — environment changed (strict policy): chromium 130.0.6723.58 → 141.0.7390.37 since the baseline; environmentPolicy "strict" makes it changed whatever its pixels say, and approving re-baselines it in this environment',
      guidance: [
        'environmentPolicy is "strict" and the environment changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37), so this snapshot is changed whatever its pixels say. Approving re-baselines it in this environment; otherwise capture it in the baseline\'s environment.',
        'The environment also changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37), which can add rendering differences of its own: weigh it, but it does not explain a DOM or style change.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('rendering drift: replaces the noise reading', () => {
    expect(explain(snap({ dom: SAME_DOM, environment: BUMP }))).toEqual({
      name: 'page',
      status: 'changed',
      verdict: 'changed (0.40% pixels differ) — rendering drift: chromium 130.0.6723.58 → 141.0.7390.37 since the baseline, and the DOM and computed styles both match, so the environment changed, not the page; re-baseline once the images are confirmed to match apart from rendering (get_diff)',
      layers: {
        pixel: {
          diffPercent: 0.4,
          regionCount: 0,
          regions: [],
          shape: {
            kind: 'scattered',
            regionCount: 0,
            box: null,
            pagePercent: null,
          },
          sizeMismatch: null,
        },
        environment: {
          delta: [
            'browser.version',
            'framework.version',
          ],
          renderingDelta: [
            'browser.version',
          ],
          change: 'chromium 130.0.6723.58 → 141.0.7390.37',
          context: 'playwright 1.48.2 → 1.64.1',
          drift: true,
          policy: null,
          baseline: {
            os: {
              platform: 'linux',
              release: '6.8.0',
              arch: 'x64',
              distro: 'ubuntu 24.04',
            },
            browser: {
              name: 'chromium',
              version: '130.0.6723.58',
              headless: true,
            },
            framework: {
              name: 'playwright',
              version: '1.48.2',
              language: 'typescript',
            },
            adapter: {
              name: '@testivai/witness-playwright',
              version: '2.0.5',
              captureMethod: 'full-page:cdp',
            },
          },
          candidate: {
            os: {
              platform: 'linux',
              release: '6.8.0',
              arch: 'x64',
              distro: 'ubuntu 24.04',
            },
            browser: {
              name: 'chromium',
              version: '141.0.7390.37',
              headless: true,
            },
            framework: {
              name: 'playwright',
              version: '1.64.1',
              language: 'typescript',
            },
            adapter: {
              name: '@testivai/witness-playwright',
              version: '2.0.5',
              captureMethod: 'full-page:cdp',
            },
          },
        },
        element: {
          pageShift: null,
          shiftedSelectors: [],
          changedSelectors: [],
        },
        dom: {
          changed: false,
          noiseHint: true,
          summary: null,
          styleCheck: 'match',
        },
        health: null,
      },
      guidance: [
        'Rendering drift: the environment changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37) and the DOM and computed styles match, so the machine changed, not the page. Compare the images (get_diff): if they match apart from rendering (glyph edges, font weight, subpixel layout), the baseline needs re-approving in this environment once the human agrees; if something else differs, it is not drift alone. Do not call it render noise.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('environment changed with a DOM change', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, environment: BUMP })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving; the environment also changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37), which can add rendering differences of its own',
      guidance: [
        'The environment also changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37), which can add rendering differences of its own: weigh it, but it does not explain a DOM or style change.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('environment changed, auto-passed', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'threshold', dom: DOM_CHANGED, environment: BUMP })))).toEqual({
      verdict: "passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance; the DOM also changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — nothing to approve, but check the tolerance is meant to cover a markup change; the environment also changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37)",
      guidance: [
        'The environment also changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37), which can add rendering differences of its own: weigh it, but it does not explain a DOM or style change.',
        "This diff auto-passed via the 'threshold' criterion — reported for transparency, no action needed.",
        'The DOM also changed (4 added, 1 removed, 2 attribute changes, 3 text changes) within that tolerance. Nothing to approve, but check the tolerance is meant to cover a markup change.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('environment changed, passed without a diff', () => {
    expect(reading(explain(snap({ status: 'passed', diffPercent: 0, dom: SAME_DOM, environment: BUMP })))).toEqual({
      verdict: 'passed — no visual change, although the environment changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37)',
      guidance: [
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('width changed', () => {
    expect(reading(explain(snap({ diffPercent: 12.5, sizeMismatch: WIDER, dom: SAME_DOM })))).toEqual({
      verdict: "changed (12.50% pixels differ) — width changed 1280 → 1440: viewport or device scale differs (baseline 1280×800 → current 1440×800), so this is not a page change and the diff is on a padded canvas that does not describe the page; re-capture at the baseline's viewport and device scale, or re-baseline if the new size is intended",
      guidance: [
        "The current capture is 1440×800, the baseline 1280×800: width changed 1280 → 1440: viewport or device scale differs. The two were padded to the larger size and every padded pixel counts as changed, so diffPercent, the regions and the diff image describe the padding, not the page. This is not a page change: re-capture at the baseline's viewport and device scale, or re-baseline if the new size is intended.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('height grew, DOM identical: replaces the noise reading', () => {
    expect(reading(explain(snap({ diffPercent: 3.2, sizeMismatch: TALLER, dom: SAME_DOM })))).toEqual({
      verdict: 'changed (3.20% pixels differ) — page grew 5 px (baseline 1280×871 → current 1280×876) with an identical DOM: no elements were added or removed, so the same content is laid out taller (a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content; fonts or rendering that differ between machines; or a bad capture); every pixel of the added band at the bottom counts as changed; compare the images (get_diff) before approving',
      guidance: [
        'The current capture is 1280×876, the baseline 1280×871: page grew 5 px. The two were padded to the larger size, so diffPercent, the regions and the diff image describe the added band before anything else. No elements were added or removed, so the same content is laid out taller (a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content; fonts or rendering that differ between machines; or a bad capture); every pixel of the added band at the bottom counts as changed.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('height shrank, DOM changed', () => {
    expect(reading(explain(snap({ diffPercent: 3.2, sizeMismatch: SHORTER, dom: DOM_CHANGED })))).toEqual({
      verdict: 'changed (3.20% pixels differ) — page shrank 5 px (baseline 1280×876 → current 1280×871) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes): the DOM summary says what changed; every pixel of the missing band at the bottom counts as changed, but the change itself can be anywhere on the page; confirm it is intended before approving',
      guidance: [
        'The current capture is 1280×871, the baseline 1280×876: page shrank 5 px. The two were padded to the larger size, so diffPercent, the regions and the diff image describe the missing band before anything else. The DOM summary says what changed; every pixel of the missing band at the bottom counts as changed, but the change itself can be anywhere on the page.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('styles unavailable', () => {
    expect(reading(explain(snap({ dom: { ...SAME_DOM, styleCheck: 'unavailable' } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) but the DOM is structurally identical and styles were not compared (style check unavailable) — could be render noise or a stylesheet-only change; look at the diff before approving',
      guidance: [
        'Styles not compared — could be render noise or a stylesheet-only change: pixels differ and the DOM is structurally identical, but computed styles were not compared (no comparable style digests on both sides), so a stylesheet-only change is not ruled out. Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('no style check in the results', () => {
    expect(reading(explain(snap({ dom: { changed: false, noiseHint: true, summary: null } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) but the DOM is structurally identical and styles were not compared (no style check in these results) — could be render noise or a stylesheet-only change; look at the diff before approving',
      guidance: [
        'Styles not compared — could be render noise or a stylesheet-only change: pixels differ and the DOM is structurally identical, but computed styles were not compared (these results have no style check), so a stylesheet-only change is not ruled out. Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('concentrated in one area, one region mapped to an element', () => {
    expect(reading(explain(snap({ dom: SAME_DOM, regions: ONE_AREA })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — the DOM and computed styles both match, but the diff is concentrated in one area (1 region within 100×40 px, 4.0% of the page): a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving',
      guidance: [
        'Diff concentrated in one area, which render noise does not do: pixels differ and the DOM is structurally identical with matching style digests, but 1 region within 100×40 px, 4.0% of the page, changed (box at x=10, y=20), and the region maps to `main > .card`. Render noise is small and scattered (anti-aliasing and font hinting at glyph edges), so this is a bad capture (a torn or partly blank render, a shifted band, a bad baseline) or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets). Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('concentrated in one area, every region mapped to one element', () => {
    expect(reading(explain(snap({ dom: SAME_DOM, regions: [{ x: 10, y: 20, width: 40, height: 40, elements: [{ selector: 'h1', role: 'changed' }, { selector: 'header', role: 'changed' }] }, { x: 60, y: 20, width: 40, height: 40, elements: [{ selector: 'h2', role: 'changed' }, { selector: 'header', role: 'changed' }] }] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — the DOM and computed styles both match, but the diff is concentrated in one area (2 regions within 90×40 px, 3.6% of the page): a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving',
      guidance: [
        'Diff concentrated in one area, which render noise does not do: pixels differ and the DOM is structurally identical with matching style digests, but 2 regions within 90×40 px, 3.6% of the page, changed (box at x=10, y=20), and every region maps to `header`. Render noise is small and scattered (anti-aliasing and font hinting at glyph edges), so this is a bad capture (a torn or partly blank render, a shifted band, a bad baseline) or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets). Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('concentrated in one area, no shared element', () => {
    expect(reading(explain(snap({ dom: SAME_DOM, regions: [{ x: 10, y: 20, width: 40, height: 40 }, { x: 60, y: 20, width: 40, height: 40 }] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — the DOM and computed styles both match, but the diff is concentrated in one area (2 regions within 90×40 px, 3.6% of the page): a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving',
      guidance: [
        'Diff concentrated in one area, which render noise does not do: pixels differ and the DOM is structurally identical with matching style digests, but 2 regions within 90×40 px, 3.6% of the page, changed (box at x=10, y=20). Render noise is small and scattered (anti-aliasing and font hinting at glyph edges), so this is a bad capture (a torn or partly blank render, a shifted band, a bad baseline) or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets). Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('large and spread out', () => {
    expect(reading(explain(snap({ diffPercent: 1.19, dom: SAME_DOM })))).toEqual({
      verdict: 'changed (1.19% pixels differ) — the DOM and computed styles both match, but the diff is large (over 1% of pixels, spread across the page), more than render noise usually changes: it can be fonts or rendering that differ between machines, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving',
      guidance: [
        'Large diff, more than render noise usually changes: pixels differ and the DOM is structurally identical with matching style digests, but 1.19% of pixels differ (over 1%), spread across the page. It can be fonts or rendering that differ between the machines that captured the baseline and the current image, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets). Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('large, no diff percentage', () => {
    expect(reading(explain(snap({ diffPercent: undefined, dom: SAME_DOM })))).toEqual({
      verdict: 'changed (pixels differ) — the DOM and computed styles both match, but the diff is large (over 1% of pixels, spread across the page), more than render noise usually changes: it can be fonts or rendering that differ between machines, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets); compare the images (get_diff) before approving',
      guidance: [
        'Large diff, more than render noise usually changes: pixels differ and the DOM is structurally identical with matching style digests, but the share of pixels that differ is unknown, spread across the page. It can be fonts or rendering that differ between the machines that captured the baseline and the current image, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets). Do not treat it as noise: compare the images (get_diff) before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('small and scattered: likely render noise', () => {
    expect(reading(explain(snap({ dom: SAME_DOM })))).toEqual({
      verdict: "changed (0.40% pixels differ) but the DOM and computed styles both match and the diff is small and scattered — likely render noise (font hinting, anti-aliasing); mention it, don't block",
      guidance: [
        'Pixels differ but the DOM is structurally identical, style digests match, and the diff is small and scattered — likely render noise (anti-aliasing, font hinting). Mention it; do not block on it.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('matching styles, passed: nothing pending', () => {
    expect(explain(snap({ status: 'passed', diffPercent: 0, dom: SAME_DOM }))).toEqual({
      name: 'page',
      status: 'passed',
      verdict: 'passed — no visual change',
      layers: {
        pixel: {
          diffPercent: 0,
          regionCount: 0,
          regions: [],
          shape: null,
          sizeMismatch: null,
        },
        environment: null,
        element: {
          pageShift: null,
          shiftedSelectors: [],
          changedSelectors: [],
        },
        dom: {
          changed: false,
          noiseHint: true,
          summary: null,
          styleCheck: 'match',
        },
        health: null,
      },
      guidance: [
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('restyled with a DOM change', () => {
    expect(reading(explain(snap({ dom: { ...DOM_CHANGED, styleCheck: 'mismatch', styleChanges: { count: 6, elements: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] } } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'Computed styles also changed on 6 element(s) (h1, h2, h3, h4, h5) along with the DOM change.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('restyled with a DOM change, without the restyled elements', () => {
    expect(reading(explain(snap({ dom: { ...DOM_CHANGED, styleCheck: 'mismatch' } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'Computed styles also changed on some element(s) along with the DOM change.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('restyled, DOM identical', () => {
    expect(reading(explain(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch', styleChanges: { count: 1, elements: ['body > button.cta'] } } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — style-only change: 1 element restyled with identical DOM (body > button.cta); a real change, not noise — confirm it is intended before approving',
      guidance: [
        'Computed styles changed on 1 element(s) (body > button.cta) while the DOM stayed identical — a stylesheet-only change. This is REAL, not noise.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('restyled, without the restyled elements', () => {
    expect(reading(explain(snap({ dom: { changed: false, noiseHint: false, summary: null, styleCheck: 'mismatch' } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) — style-only change: 0 elements restyled with identical DOM; a real change, not noise — confirm it is intended before approving',
      guidance: [
        'Computed styles changed on some element(s) while the DOM stayed identical — a stylesheet-only change. This is REAL, not noise.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('page shift down', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, pageShift: { dy: 24, belowY: 300, count: 5 } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'Everything at or below y=300 moved down by 24px (5 elements together) — the signature of content inserted or removed above that line. Look there for the root cause, not at the moved elements.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('page shift up, with shifted regions', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, pageShift: { dy: -24, belowY: 300, count: 5 }, regions: [{ x: 0, y: 300, width: 200, height: 100, elements: [{ selector: 'main', role: 'shifted' }] }] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'Everything at or below y=300 moved up by 24px (5 elements together) — the signature of content inserted or removed above that line. Look there for the root cause, not at the moved elements.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('pure shifts without a page shift', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, regions: [{ x: 0, y: 300, width: 200, height: 100, elements: [{ selector: 'main', role: 'shifted' }] }] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'All attributed regions are pure shifts (elements moved, content unchanged) — usually a layout/spacing change upstream, not a content change.',
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('shifted and changed regions', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, regions: [{ x: 0, y: 300, width: 200, height: 100, elements: [{ selector: 'main', role: 'shifted' }, { selector: 'h1', role: 'changed' }] }] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('DOM changed, passed', () => {
    expect(reading(explain(snap({ status: 'passed', diffPercent: 0, dom: DOM_CHANGED })))).toEqual({
      verdict: 'passed — nothing visible changed, but the DOM differs (4 added, 1 removed, 2 attribute changes, 3 text changes): hidden or off-screen content, or markup with no painted effect; nothing to approve',
      guidance: [
        'Nothing visible changed (no pixel above the threshold), but the DOM differs (4 added, 1 removed, 2 attribute changes, 3 text changes): hidden or off-screen content, or markup with no painted effect. Nothing to approve; worth knowing if the change was meant to be visible.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('DOM changed without a summary', () => {
    expect(reading(explain(snap({ dom: { ...DOM_CHANGED, summary: null } })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed — a real structural change; confirm it is intended before approving',
      guidance: [
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('noise auto-pass, styles not compared', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'noise', dom: { changed: false, noiseHint: true, summary: null } })))).toEqual({
      verdict: "passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance; styles were not compared (no style check in these results), so a stylesheet-only change is not ruled out — look at the diff",
      guidance: [
        "This diff auto-passed via the 'noise' criterion although its styles were not compared, so a stylesheet-only change was not ruled out — compare the images (get_diff) before relying on it.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('noise auto-pass, concentrated in one area', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'noise', dom: SAME_DOM, regions: ONE_AREA })))).toEqual({
      verdict: "passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance; but the diff is concentrated in one area (1 region within 100×40 px, 4.0% of the page), which render noise is not — look at the diff",
      guidance: [
        "This diff auto-passed via the 'noise' criterion although it is concentrated in one area (1 region within 100×40 px, 4.0% of the page), which render noise is not — compare the images (get_diff) before relying on it.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('noise auto-pass, small and scattered', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'noise', dom: SAME_DOM })))).toEqual({
      verdict: "passed — auto-passed by the configured 'noise' criterion: 0.40% pixels differ, within its tolerance",
      guidance: [
        "This diff auto-passed via the 'noise' criterion — reported for transparency, no action needed.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('threshold auto-pass, concentrated: no noise caveat', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'threshold', dom: SAME_DOM, regions: ONE_AREA })))).toEqual({
      verdict: "passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance",
      guidance: [
        "This diff auto-passed via the 'threshold' criterion — reported for transparency, no action needed.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('threshold auto-pass, styles not compared: no noise caveat', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'threshold', dom: { changed: false, noiseHint: true, summary: null } })))).toEqual({
      verdict: "passed — auto-passed by the configured 'threshold' criterion: 0.40% pixels differ, within its tolerance",
      guidance: [
        "This diff auto-passed via the 'threshold' criterion — reported for transparency, no action needed.",
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('shift auto-pass with a DOM change', () => {
    expect(reading(explain(snap({ status: 'passed', autoPassed: 'shift', dom: DOM_CHANGED })))).toEqual({
      verdict: "passed — auto-passed by the configured 'shift' criterion: 0.40% pixels differ, within its tolerance; the DOM also changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — nothing to approve, but check the tolerance is meant to cover a markup change",
      guidance: [
        "This diff auto-passed via the 'shift' criterion — reported for transparency, no action needed.",
        'The DOM also changed (4 added, 1 removed, 2 attribute changes, 3 text changes) within that tolerance. Nothing to approve, but check the tolerance is meant to cover a markup change.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('capture and mask warnings', () => {
    expect(reading(explain(snap({ dom: DOM_CHANGED, captureHealth: snapshotCaptureHealth(HEALTHY, IMAGE_BROKEN), maskWarnings: ['selector .ad matched nothing'] })))).toEqual({
      verdict: 'changed (0.40% pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      guidance: [
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Capture warnings (they make no capture unhealthy on their own): image example.com/img/hero.png did not load. A broken image shows as a changed region where it sits: check whether it is where the diff is.',
        'Mask warnings: selector .ad matched nothing — some configured masks could not be applied.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });

  it('layers: the ten largest regions, ten selectors of each role', () => {
    expect(explain(snap({ diffPercent: undefined, dom: DOM_CHANGED, regions: Array.from({ length: 12 }, (_, i) => ({ x: i * 10, y: 0, width: 10, height: i + 1, elements: [{ selector: `.s${i}`, role: 'shifted' as const }, { selector: `.c${i}`, role: 'changed' as const }] })) }))).toEqual({
      name: 'page',
      status: 'changed',
      verdict: 'changed (pixels differ) and the DOM changed (4 added, 1 removed, 2 attribute changes, 3 text changes) — a real structural change; confirm it is intended before approving',
      layers: {
        pixel: {
          diffPercent: null,
          regionCount: 12,
          regions: [
            {
              x: 110,
              y: 0,
              width: 10,
              height: 12,
              elements: [
                {
                  selector: '.s11',
                  role: 'shifted',
                },
                {
                  selector: '.c11',
                  role: 'changed',
                },
              ],
            },
            {
              x: 100,
              y: 0,
              width: 10,
              height: 11,
              elements: [
                {
                  selector: '.s10',
                  role: 'shifted',
                },
                {
                  selector: '.c10',
                  role: 'changed',
                },
              ],
            },
            {
              x: 90,
              y: 0,
              width: 10,
              height: 10,
              elements: [
                {
                  selector: '.s9',
                  role: 'shifted',
                },
                {
                  selector: '.c9',
                  role: 'changed',
                },
              ],
            },
            {
              x: 80,
              y: 0,
              width: 10,
              height: 9,
              elements: [
                {
                  selector: '.s8',
                  role: 'shifted',
                },
                {
                  selector: '.c8',
                  role: 'changed',
                },
              ],
            },
            {
              x: 70,
              y: 0,
              width: 10,
              height: 8,
              elements: [
                {
                  selector: '.s7',
                  role: 'shifted',
                },
                {
                  selector: '.c7',
                  role: 'changed',
                },
              ],
            },
            {
              x: 60,
              y: 0,
              width: 10,
              height: 7,
              elements: [
                {
                  selector: '.s6',
                  role: 'shifted',
                },
                {
                  selector: '.c6',
                  role: 'changed',
                },
              ],
            },
            {
              x: 50,
              y: 0,
              width: 10,
              height: 6,
              elements: [
                {
                  selector: '.s5',
                  role: 'shifted',
                },
                {
                  selector: '.c5',
                  role: 'changed',
                },
              ],
            },
            {
              x: 40,
              y: 0,
              width: 10,
              height: 5,
              elements: [
                {
                  selector: '.s4',
                  role: 'shifted',
                },
                {
                  selector: '.c4',
                  role: 'changed',
                },
              ],
            },
            {
              x: 30,
              y: 0,
              width: 10,
              height: 4,
              elements: [
                {
                  selector: '.s3',
                  role: 'shifted',
                },
                {
                  selector: '.c3',
                  role: 'changed',
                },
              ],
            },
            {
              x: 20,
              y: 0,
              width: 10,
              height: 3,
              elements: [
                {
                  selector: '.s2',
                  role: 'shifted',
                },
                {
                  selector: '.c2',
                  role: 'changed',
                },
              ],
            },
          ],
          shape: {
            kind: 'concentrated',
            regionCount: 12,
            box: {
              x: 0,
              y: 0,
              width: 120,
              height: 12,
            },
            pagePercent: 1.44,
          },
          sizeMismatch: null,
        },
        environment: null,
        element: {
          pageShift: null,
          shiftedSelectors: [
            '.s0',
            '.s1',
            '.s2',
            '.s3',
            '.s4',
            '.s5',
            '.s6',
            '.s7',
            '.s8',
            '.s9',
          ],
          changedSelectors: [
            '.c0',
            '.c1',
            '.c2',
            '.c3',
            '.c4',
            '.c5',
            '.c6',
            '.c7',
            '.c8',
            '.c9',
          ],
        },
        dom: {
          changed: true,
          noiseHint: false,
          summary: {
            added: 4,
            removed: 1,
            attributeChanges: 2,
            textChanges: 3,
          },
        },
        health: null,
      },
      guidance: [
        'The DOM changed structurally (4 added, 1 removed, 2 attribute changes, 3 text changes) — confirm the change is intended before approving.',
        'Baseline approval is a human decision: propose, do not auto-approve.',
      ],
    });
  });
});
