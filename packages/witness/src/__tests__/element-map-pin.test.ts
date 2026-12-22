/**
 * collectElementMap, pinned byte for byte.
 *
 * The collector's output (elements.json) is compared across runs, and
 * across languages: the Python, Java and Ruby packages inject a generated
 * copy of this function, and every adapter shares one baselines directory.
 * A restructured collector that wrote one byte differently would turn every
 * existing baseline's style check into a mismatch. These maps were recorded
 * from the collector before it was split into nested helpers; one page walks
 * every branch (anchors, escaping, an ignored subtree, an invalid selector,
 * a hidden parent with a visible child, a tiny element, a getComputedStyle
 * that throws, DPR and scroll, the element cap).
 *
 * The real-browser counterpart is e2e/src/element-id-attributes.test.ts
 * (default output byte-identical to a frozen copy of the collector).
 */

import { collectElementMap, type ElementLike } from '../capture/element-map';
import { fakeWindow, page } from './helpers/element-map-page';

/** One entry per line, so a failure points at the element that changed. */
const lines = (out: unknown[]) => out.map((e) => JSON.stringify(e));

describe('collectElementMap output is pinned', () => {
  it('default call (no ignore selectors, no anchors), DPR 2 and scrolled', () => {
    expect(lines(collectElementMap({ body: page() }, fakeWindow(2, 5, 10), 3000))).toEqual([
      "{\"path\":\"body\",\"x\":10,\"y\":20,\"width\":1600,\"height\":2400,\"styleHash\":\"9d5cc08f\"}",
      "{\"path\":\"body > header.site\",\"x\":10,\"y\":20,\"width\":1600,\"height\":160,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > header.site > h1\",\"x\":42,\"y\":52,\"width\":600,\"height\":81,\"styleHash\":\"e509a696\"}",
      "{\"path\":\"body > main\",\"x\":10,\"y\":181,\"width\":1600,\"height\":1800,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(1)\",\"x\":42,\"y\":220,\"width\":480,\"height\":240,\"styleHash\":\"5484c70c\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(2)\",\"x\":562,\"y\":220,\"width\":480,\"height\":240,\"styleHash\":\"59ffee10\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(3)\",\"x\":1082,\"y\":220,\"width\":480,\"height\":240,\"styleHash\":\"10eec8f4\"}",
      "{\"path\":\"body > main > div.ghost:nth-of-type(4) > p\",\"x\":10,\"y\":620,\"width\":400,\"height\":40,\"styleHash\":\"7f6ab676\"}",
      "{\"path\":\"body > main > section.ads\",\"x\":10,\"y\":860,\"width\":1600,\"height\":180,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > section.ads > div.banner\",\"x\":10,\"y\":860,\"width\":1600,\"height\":180,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div.boom:nth-of-type(5)\",\"x\":10,\"y\":1060,\"width\":200,\"height\":100,\"styleHash\":\"811c9dc5\"}",
      "{\"path\":\"body > main > div:nth-of-type(6)\",\"x\":10,\"y\":1180,\"width\":200,\"height\":80,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div:nth-of-type(7)\",\"x\":10,\"y\":1280,\"width\":200,\"height\":80,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div:nth-of-type(8)\",\"x\":10,\"y\":1380,\"width\":200,\"height\":80,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div:nth-of-type(8) > i\",\"x\":10,\"y\":1380,\"width\":100,\"height\":40,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div.empty-id:nth-of-type(9)\",\"x\":10,\"y\":1480,\"width\":200,\"height\":80,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > footer\",\"x\":10,\"y\":2220,\"width\":1600,\"height\":200,\"styleHash\":\"6d386a64\"}",
    ]);
  });

  it('with ignore selectors (one invalid) and anchors (deduplicated, invalid names dropped)', () => {
    const out = collectElementMap({ body: page() }, fakeWindow(1, 0, 0), 3000, ['::nope((', '.ads'], [
      'bad name',
      'data-testid',
      7 as unknown as string,
      'data-testid',
    ]);
    expect(lines(out)).toEqual([
      "{\"path\":\"body\",\"x\":0,\"y\":0,\"width\":800,\"height\":1200,\"styleHash\":\"9d5cc08f\"}",
      "{\"path\":\"header[data-testid=\\\"hdr\\\"]\",\"x\":0,\"y\":0,\"width\":800,\"height\":80,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"header[data-testid=\\\"hdr\\\"] > h1\",\"x\":16,\"y\":16,\"width\":300,\"height\":40,\"styleHash\":\"e509a696\"}",
      "{\"path\":\"body > main\",\"x\":0,\"y\":81,\"width\":800,\"height\":900,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(1)\",\"x\":16,\"y\":100,\"width\":240,\"height\":120,\"styleHash\":\"5484c70c\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(2)\",\"x\":276,\"y\":100,\"width\":240,\"height\":120,\"styleHash\":\"59ffee10\"}",
      "{\"path\":\"body > main > div.card:nth-of-type(3)\",\"x\":536,\"y\":100,\"width\":240,\"height\":120,\"styleHash\":\"10eec8f4\"}",
      "{\"path\":\"body > main > div.ghost:nth-of-type(4) > p\",\"x\":0,\"y\":300,\"width\":200,\"height\":20,\"styleHash\":\"7f6ab676\"}",
      "{\"path\":\"body > main > div.boom:nth-of-type(5)\",\"x\":0,\"y\":520,\"width\":100,\"height\":50,\"styleHash\":\"811c9dc5\"}",
      "{\"path\":\"body > main > div:nth-of-type(6)\",\"x\":0,\"y\":580,\"width\":100,\"height\":40,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div:nth-of-type(7)\",\"x\":0,\"y\":630,\"width\":100,\"height\":40,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"div[data-testid=\\\"a\\\\>b\\\\\\\"c\\\\\\\\d\\\\1 \\\"]\",\"x\":0,\"y\":680,\"width\":100,\"height\":40,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"div[data-testid=\\\"a\\\\>b\\\\\\\"c\\\\\\\\d\\\\1 \\\"] > i\",\"x\":0,\"y\":680,\"width\":50,\"height\":20,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > main > div.empty-id:nth-of-type(9)\",\"x\":0,\"y\":730,\"width\":100,\"height\":40,\"styleHash\":\"e274389a\"}",
      "{\"path\":\"body > footer\",\"x\":0,\"y\":1100,\"width\":800,\"height\":100,\"styleHash\":\"6d386a64\"}",
    ]);
  });

  it('stops at the element cap, in document order', () => {
    const out = collectElementMap({ body: page() }, fakeWindow(1, 0, 0), 4);
    expect(out.map((e) => e.path)).toEqual(['body', 'body > header.site', 'body > header.site > h1', 'body > main']);
  });

  it('an absent DPR or scroll position reads as 1 and 0', () => {
    const win = { ...fakeWindow(0, 0, 0), devicePixelRatio: undefined, scrollX: undefined, scrollY: undefined } as unknown as ReturnType<typeof fakeWindow>;
    expect(collectElementMap({ body: page() }, win, 1)).toEqual([{ path: 'body', x: 0, y: 0, width: 800, height: 1200, styleHash: '9d5cc08f' }]);
  });

  it('a document without a body gives an empty map', () => {
    expect(collectElementMap({ body: null as unknown as ElementLike }, fakeWindow(1, 0, 0), 3000, [], ['data-testid'])).toEqual([]);
  });
});
