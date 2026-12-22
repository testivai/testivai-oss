/**
 * OSS E2E — an `auto` margin under rendering drift, in real Chrome.
 *
 * agent-visual-benchmark, study 2: on a Bootstrap navbar, the `.me-auto`
 * list (`margin-right: auto`) was reported restyled, "a real change, not
 * noise", though no CSS touched it. getComputedStyle returns an auto
 * margin's used value, the free space it absorbs in the flex row, and the
 * baseline's font hinting drew the brand text 3 px narrower.
 *
 * The drift here is the same: the brand's web font gets `size-adjust: 103%`
 * in its @font-face. That is a descriptor of the font face, not a property
 * of any element, so every element's computed styles stay the same and only
 * the glyphs are wider, as with another machine's hinting.
 *
 * 1. Preconditions (so nothing below passes vacuously): the brand is wider,
 *    the list's used margin-right moved, and the collector as it was before
 *    this fix (fixtures/element-paths/collector-before.js, frozen) reports
 *    exactly the list as restyled: the reported bug.
 * 2. The current collector records the list's autoMarginStyleHash, the same
 *    on both sides, and compareStyleHashes reads "match".
 * 3. Through the Playwright adapter and the report: styleCheck "match".
 * 4. Real changes on the list are still caught: a restyled list, and an auto
 *    margin replaced by a fixed one.
 * 5. A centred column (`max-width: 600px; margin: 0 auto`): its auto margins
 *    are the space its box leaves, so the collector before caught a resize
 *    through them. Recorded as `auto`, the column's sizing properties are
 *    compared instead: 600px → 594px is still a style change (and, with
 *    noiseAutoPass on, not auto-passed as noise), while drift is not.
 *
 * Needs a Chrome/Chromium (TESTIVAI_CHROME_PATH, or one on PATH) and a
 * TrueType font file to serve. Without either the test is skipped, loudly,
 * except in CI (CI set), where it fails.
 */

import * as assert from 'assert';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import { type Browser, chromium, type Page } from 'playwright-core';

import { BaselineStore, buildElementMapExpression, generateReport } from '@testivai/witness';
import { witness } from '@testivai/witness-playwright';

interface Entry {
  path: string;
  styleHash: string;
  autoMarginStyleHash?: string;
}
// Not public API: the parser and comparator the report runs, from the built package.
const { compareStyleHashes, parseElementMap } = require(
  path.join(path.dirname(require.resolve('@testivai/witness')), 'diff', 'attribution.js'),
) as {
  compareStyleHashes(baseline: Entry[], candidate: Entry[]): { status: string; changed: string[] };
  parseElementMap(raw: unknown): Entry[];
};

const BEFORE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'element-paths', 'collector-before.js'), 'utf-8');
const beforeExpression = `(${BEFORE.slice(BEFORE.indexOf('function collectElementMap'))})(document, window, 3000, [])`;
const LIST = 'ul.navbar-nav';
const VIEWPORT = { width: 1000, height: 400 };

type Variant = 'baseline' | 'drift' | 'restyle' | 'fixed';
type ColumnVariant = 'baseline' | 'drift' | 'narrower';
const COLUMN = 'section.col';

function findChrome(): string | null {
  const fromEnv = process.env.TESTIVAI_CHROME_PATH;
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  if (process.platform === 'win32') return null;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium']) {
    try {
      const found = execFileSync('which', [name], { encoding: 'utf-8' }).trim();
      if (found) return found;
    } catch {
      // not on PATH
    }
  }
  return null;
}

function findFont(): string | null {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
    '/usr/share/fonts/truetype/liberation2/LiberationSerif-Regular.ttf',
    '/System/Library/Fonts/Supplemental/Georgia.ttf',
    '/System/Library/Fonts/Supplemental/Times New Roman.ttf',
    'C:\\Windows\\Fonts\\georgia.ttf',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

/** The benchmark's navbar: a brand, a `.me-auto` list (Bootstrap's margin-right: auto), a button. */
function navbarPage(variant: Variant): string {
  const sizeAdjust = variant === 'drift' ? '103%' : '100%';
  const listColor = variant === 'restyle' ? '#c00' : '#333';
  const meAuto = variant === 'fixed' ? '24px' : 'auto';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: "Brand"; src: url("/fonts/brand.ttf") format("truetype"); size-adjust: ${sizeAdjust}; }
    html, body { margin: 0; background: #fff; color: #222; font: 16px sans-serif; }
    .navbar { display: flex; align-items: center; padding: 8px 16px; background: #f4f4f4; }
    .navbar-brand { font: 22px "Brand"; margin-right: 16px; color: #111; text-decoration: none; }
    .navbar-nav { display: flex; list-style: none; padding: 0; margin: 0; color: ${listColor}; }
    .navbar-nav li { padding: 8px; }
    .me-auto { margin-right: ${meAuto} !important; }
    .btn { padding: 6px 12px; border: 1px solid #06c; background: #06c; color: #fff; }
    main { padding: 16px; }
  </style></head><body>
    <nav class="navbar"><a class="navbar-brand" href="#">Storefront</a>
      <ul class="navbar-nav me-auto"><li>Home</li><li>Shop</li><li>About</li></ul>
      <button class="btn">Sign in</button></nav>
    <main><h1>Products</h1><p>Six items in stock.</p></main>
  </body></html>`;
}

/** A column centred with `margin: 0 auto`, sparse rows spread across it, text in the Brand font. */
function columnPage(variant: ColumnVariant): string {
  const sizeAdjust = variant === 'drift' ? '103%' : '100%';
  const maxWidth = variant === 'narrower' ? '594px' : '600px';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: "Brand"; src: url("/fonts/brand.ttf") format("truetype"); size-adjust: ${sizeAdjust}; }
    html, body { margin: 0; background: #fff; color: #222; font: 16px "Brand"; }
    .col { max-width: ${maxWidth}; margin: 0 auto; padding: 16px; background: #f6f6f6; }
    .row { display: flex; justify-content: space-between; padding: 4px 0; }
  </style></head><body>
    <section class="col">
      <div class="row"><span>Item</span><span>Qty</span><span>Price</span></div>
      <div class="row"><span>Lamp</span><span>1</span><span>$40</span></div>
      <div class="row"><span>Chair</span><span>2</span><span>$90</span></div>
      <p>Prices include tax.</p>
    </section>
  </body></html>`;
}

function pageFor(pathname: string, query: string): string | null {
  const navbar: Variant[] = ['baseline', 'drift', 'restyle', 'fixed'];
  const column: ColumnVariant[] = ['baseline', 'drift', 'narrower'];
  const n = navbar.find((v) => v === query);
  if (pathname === '/navbar.html' && n) return navbarPage(n);
  const c = column.find((v) => v === query);
  if (pathname === '/column.html' && c) return columnPage(c);
  return null;
}

function serve(fontFile: string): Promise<{ server: http.Server; base: string }> {
  const font = fs.readFileSync(fontFile);
  const server = http.createServer((req, res) => {
    const [pathname, query = 'baseline'] = (req.url ?? '').split('?');
    if (pathname === '/fonts/brand.ttf') {
      res.writeHead(200, { 'content-type': 'font/ttf', 'cache-control': 'no-store' });
      res.end(font);
      return;
    }
    const html = pageFor(pathname, query);
    if (html === null) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })),
  );
}

interface Reading {
  current: Entry[];
  before: Entry[];
  brandWidth: number;
  listMarginRight: string;
}

async function load(page: Page, base: string, variant: Variant | ColumnVariant, file = 'navbar.html'): Promise<void> {
  await page.goto(`${base}/${file}?${variant}`, { waitUntil: 'load' });
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Brand' && f.status === 'loaded');
  });
  assert.ok(loaded, `${variant}: the Brand web font did not load`);
}

async function read(page: Page, base: string, variant: Variant): Promise<Reading> {
  await load(page, base, variant);
  const raw = await page.evaluate(buildElementMapExpression(3000));
  const before = await page.evaluate(beforeExpression);
  const measured = await page.evaluate(() => ({
    brandWidth: (document.querySelector('.navbar-brand') as HTMLElement).getBoundingClientRect().width,
    listMarginRight: getComputedStyle(document.querySelector('.navbar-nav') as HTMLElement).marginRight,
  }));
  return { current: parseElementMap(raw), before: parseElementMap(before), ...measured };
}

const listEntry = (map: Reading['current']) => {
  const found = map.find((e) => e.path.endsWith(LIST));
  assert.ok(found, `no ${LIST} in the element map`);
  return found;
};

async function collectorReadsDriftAsMatch(page: Page, base: string): Promise<Reading> {
  const a = await read(page, base, 'baseline');
  const b = await read(page, base, 'drift');

  // 1. The drift happened, and the collector as it was reports the bug.
  assert.ok(b.brandWidth - a.brandWidth >= 1, `the brand did not get wider (${a.brandWidth} → ${b.brandWidth})`);
  assert.notStrictEqual(b.listMarginRight, a.listMarginRight, 'the list\'s used margin-right did not move');
  const old = compareStyleHashes(a.before, b.before);
  assert.strictEqual(old.status, 'mismatch', 'the collector before the fix did not reproduce the bug');
  assert.ok(old.changed.length === 1 && old.changed[0].endsWith(LIST), `before the fix, expected only the list restyled: ${JSON.stringify(old.changed)}`);
  console.log(
    `[e2e] ✓ Drift reproduced: brand ${a.brandWidth.toFixed(2)} → ${b.brandWidth.toFixed(2)} px wide, list margin-right ` +
      `${a.listMarginRight} → ${b.listMarginRight}; the collector before the fix calls ${old.changed[0]} restyled.`,
  );

  // 2. The current collector: styleHash keeps the used value, the auto-margin digest does not.
  const listA = listEntry(a.current);
  const listB = listEntry(b.current);
  assert.notStrictEqual(listA.styleHash, listB.styleHash, 'styleHash is meant to stay the used-value digest');
  assert.match(listA.autoMarginStyleHash ?? '', /^[0-9a-f]{8}$/, 'no autoMarginStyleHash on the list');
  assert.strictEqual(listB.autoMarginStyleHash, listA.autoMarginStyleHash, 'the auto-margin digest moved with the drift');
  const withAuto = a.current.filter((e) => e.autoMarginStyleHash !== undefined).map((e) => e.path);
  assert.deepStrictEqual(withAuto, [listA.path], 'only the list has an auto margin on this page');
  // Elements without an auto margin are written exactly as before.
  const strip = (m: Reading['current']) => JSON.stringify(m.map(({ autoMarginStyleHash, ...rest }) => rest));
  assert.strictEqual(strip(a.current), JSON.stringify(a.before), 'apart from autoMarginStyleHash, the map differs from the collector before');
  assert.deepStrictEqual(compareStyleHashes(a.current, b.current), { status: 'match', changed: [] }, 'drift alone still reads as a style change');
  console.log('[e2e] ✓ Current collector: the list carries the same autoMarginStyleHash on both sides; styles match.');
  return a;
}

async function realChangesStillMismatch(page: Page, base: string, a: Reading): Promise<void> {
  const restyled = await read(page, base, 'restyle');
  const r = compareStyleHashes(a.current, restyled.current);
  assert.strictEqual(r.status, 'mismatch', 'a restyled list was not caught');
  assert.ok(r.changed.some((p) => p.endsWith(LIST)), `the restyled list is not named: ${JSON.stringify(r.changed)}`);

  const fixed = await read(page, base, 'fixed');
  assert.strictEqual(listEntry(fixed.current).autoMarginStyleHash, undefined, 'a fixed margin has no auto-margin digest');
  const f = compareStyleHashes(a.current, fixed.current);
  assert.strictEqual(f.status, 'mismatch', 'margin-right: auto → 24px was not caught');
  assert.ok(f.changed.some((p) => p.endsWith(LIST)), `the list is not named: ${JSON.stringify(f.changed)}`);
  console.log('[e2e] ✓ Real changes on the list are still caught: a new colour, and margin-right auto → 24px.');
}

async function adapterReadsDriftAsMatch(browser: Browser, base: string): Promise<void> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'testivai-oss-e2e-auto-margin-'));
  fs.mkdirSync(path.join(root, '.testivai'), { recursive: true });
  fs.writeFileSync(path.join(root, '.testivai', 'config.json'), JSON.stringify({ autoOpen: false }));
  const cwd = process.cwd();
  try {
    process.chdir(root);
    const store = new BaselineStore(root);
    const capture = async (variant: Variant) => {
      const context = await browser.newContext({ viewport: VIEWPORT });
      const page = await context.newPage();
      await load(page, base, variant);
      await witness(page as unknown as Parameters<typeof witness>[0], {} as Parameters<typeof witness>[1], 'navbar');
      await context.close();
    };
    await capture('baseline');
    store.approve('navbar');
    store.clearTemp();
    await capture('drift');
    const s = generateReport({ projectRoot: root, autoOpen: false }).snapshots.find((x) => x.name === 'navbar');
    assert.ok(s, 'no result for the snapshot');
    assert.strictEqual(s.status, 'changed', 'the drift changed no pixel: the fixture does not exercise it');
    assert.strictEqual(s.dom?.changed, false, 'the DOM is meant to be identical');
    assert.strictEqual(s.dom?.styleCheck, 'match', `drift read as a style change: ${JSON.stringify(s.dom?.styleChanges)}`);
    console.log(`[e2e] ✓ Playwright adapter + report: ${s.diffPercent?.toFixed(2)}% of pixels differ, DOM identical, styleCheck match.`);
  } finally {
    process.chdir(cwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
}

interface ColumnReading {
  current: Entry[];
  before: Entry[];
  columnMargin: string;
  textWidth: number;
}

async function readColumn(page: Page, base: string, variant: ColumnVariant): Promise<ColumnReading> {
  await load(page, base, variant, 'column.html');
  const raw = await page.evaluate(buildElementMapExpression(3000));
  const before = await page.evaluate(beforeExpression);
  const measured = await page.evaluate(() => ({
    columnMargin: getComputedStyle(document.querySelector('.col') as HTMLElement).marginLeft,
    textWidth: (document.querySelector('.row span') as HTMLElement).getBoundingClientRect().width,
  }));
  return { current: parseElementMap(raw), before: parseElementMap(before), ...measured };
}

const named = (changed: string[], suffix: string) => changed.length === 1 && changed[0].endsWith(suffix);

async function centredColumnResizeStillMismatch(page: Page, base: string): Promise<void> {
  const a = await readColumn(page, base, 'baseline');
  const narrower = await readColumn(page, base, 'narrower');
  const drift = await readColumn(page, base, 'drift');

  // Preconditions: the resize moved the used margin, and the collector before the fix caught it there.
  assert.notStrictEqual(narrower.columnMargin, a.columnMargin, 'the column\'s used margin did not move with max-width');
  const old = compareStyleHashes(a.before, narrower.before);
  assert.strictEqual(old.status, 'mismatch', 'the collector before the fix did not catch the resize');
  assert.ok(named(old.changed, COLUMN), `before the fix, expected only the column restyled: ${JSON.stringify(old.changed)}`);
  assert.ok(drift.textWidth - a.textWidth > 0.5, `the text did not get wider (${a.textWidth} → ${drift.textWidth})`);

  const col = a.current.find((e) => e.path.endsWith(COLUMN));
  assert.match(col?.autoMarginStyleHash ?? '', /^[0-9a-f]{8}$/, 'no autoMarginStyleHash on the column');
  const resized = compareStyleHashes(a.current, narrower.current);
  assert.strictEqual(resized.status, 'mismatch', 'max-width 600px → 594px on a centred column reads as matching styles');
  assert.ok(named(resized.changed, COLUMN), `expected only the column restyled: ${JSON.stringify(resized.changed)}`);
  assert.deepStrictEqual(compareStyleHashes(a.current, drift.current), { status: 'match', changed: [] }, 'drift on the column reads as a style change');
  console.log(
    `[e2e] ✓ Centred column: max-width 600px → 594px (used margin ${a.columnMargin} → ${narrower.columnMargin}) is a style change on ` +
      `${resized.changed[0]}, as it was before the fix; drift (text ${a.textWidth.toFixed(2)} → ${drift.textWidth.toFixed(2)} px) is not.`,
  );
}

async function adapterCatchesColumnResize(browser: Browser, base: string): Promise<void> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'testivai-oss-e2e-auto-margin-col-'));
  fs.mkdirSync(path.join(root, '.testivai'), { recursive: true });
  fs.writeFileSync(path.join(root, '.testivai', 'config.json'), JSON.stringify({ autoOpen: false, noiseAutoPass: true }));
  const cwd = process.cwd();
  try {
    process.chdir(root);
    const store = new BaselineStore(root);
    const capture = async (variant: ColumnVariant) => {
      const context = await browser.newContext({ viewport: VIEWPORT });
      const page = await context.newPage();
      await load(page, base, variant, 'column.html');
      await witness(page as unknown as Parameters<typeof witness>[0], {} as Parameters<typeof witness>[1], 'column');
      await context.close();
    };
    await capture('baseline');
    store.approve('column');
    store.clearTemp();
    await capture('narrower');
    const s = generateReport({ projectRoot: root, autoOpen: false }).snapshots.find((x) => x.name === 'column');
    assert.ok(s, 'no result for the snapshot');
    assert.strictEqual(s.dom?.changed, false, 'the DOM is meant to be identical');
    assert.strictEqual(s.sizeMismatch, undefined, 'the page is meant to keep its size');
    assert.strictEqual(s.dom?.styleCheck, 'mismatch', `the resize read as matching styles (status ${s.status}, autoPassed ${s.autoPassed})`);
    assert.strictEqual(s.dom?.noiseHint, false, 'a resize is not render noise');
    assert.strictEqual(s.status, 'changed', `the resize passed: autoPassed ${s.autoPassed}`);
    assert.strictEqual(s.autoPassed, undefined, 'the resize was auto-passed');
    console.log(`[e2e] ✓ Playwright adapter + report, noiseAutoPass on: ${s.diffPercent?.toFixed(2)}% of pixels differ, styleCheck mismatch, changed.`);
  } finally {
    process.chdir(cwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const chrome = findChrome();
  const font = findFont();
  if (!chrome || !font) {
    assert.ok(!process.env.CI, `CI has no ${chrome ? 'TrueType font' : 'Chrome/Chromium (set TESTIVAI_CHROME_PATH)'}`);
    console.log(`[e2e] ⚠ SKIPPED auto margin: no ${chrome ? 'TrueType font' : 'Chrome/Chromium (set TESTIVAI_CHROME_PATH)'}`);
    return;
  }
  const { server, base } = await serve(font);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await (await browser.newContext({ viewport: VIEWPORT })).newPage();
    const a = await collectorReadsDriftAsMatch(page, base);
    await realChangesStillMismatch(page, base, a);
    await adapterReadsDriftAsMatch(browser, base);
    await centredColumnResizeStillMismatch(page, base);
    await adapterCatchesColumnResize(browser, base);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('[e2e] ✗ auto margin E2E failed');
  console.error(err);
  process.exit(1);
});
