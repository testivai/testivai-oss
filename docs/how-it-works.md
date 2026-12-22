---
sidebar_position: 2
title: How It Works
---

# How It Works

TestivAI integrates with your existing test framework via a single function call. This page explains the **local pipeline** that ships with the open-source SDKs.

---

## At a Glance

```text
   ┌──────────────────┐    ┌──────────────────┐    ┌─────────────────────┐
   │  Your test       │───▶│  Capture layer   │───▶│  .testivai/temp/    │
   │  (Playwright,    │    │  (page, layout,  │    │    <name>/          │
   │   Selenium, …)   │    │   styles, …)     │    │      screenshot.png │
   └──────────────────┘    └──────────────────┘    └──────────┬──────────┘
                                                              │
                                  ┌───────────────────────────┘
                                  ▼
                  ┌────────────────────────────┐
                  │  Diff vs baseline          │       ┌──────────────────────────┐
                  │  .testivai/baselines/      │──────▶│  visual-report/          │
                  │    <name>/screenshot.png   │       │    index.html            │
                  └────────────────────────────┘       │    results.json          │
                                                       └──────────────────────────┘
```

Three things happen per test that calls `witness(...)`:

1. **Capture** — the SDK stabilizes the page (CSS animations/transitions frozen, caret hidden, web fonts awaited — disable with `stabilize: false`), then takes a screenshot via the test framework's native screenshot API (full-page where the framework supports it; WebdriverIO captures the viewport) and writes it to `.testivai/temp/<name>/screenshot.png`, with the DOM snapshot (`dom.html`) and, from most adapters, the element map (`elements.json`) beside it.
2. **Diff** — at the end of the run, the Playwright reporter, the WebdriverIO service or `npx testivai report` compares each temp capture against `.testivai/baselines/<name>/screenshot.png`.
3. **Report** — a self-contained `visual-report/index.html` is generated with a summary table, side-by-side images, and a `results.json` for CI consumption.

---

## Capture Layer

What the capture layer writes depends on the framework and on the active mode.

### Playwright (`@testivai/witness-playwright`)

Uses Playwright's native APIs directly:

| Captured | Written to |
|---|---|
| Full-page PNG via `page.screenshot({ fullPage: true })` | `temp/<name>/screenshot.png` |
| Page HTML snapshot | `temp/<name>/dom.html` |
| Element map — selectors, bounding boxes, computed styles | `temp/<name>/elements.json` |

No external Chrome remote-debugging port is needed.

### Other frameworks (`@testivai/witness` CLI)

When you wrap your test command with `testivai run "..."`, the CLI:

1. Starts your test command and waits for its Chrome to open the remote debugging port (`--remote-debugging-port=9222` by default).
2. Connects via Chrome DevTools Protocol (CDP).
3. Listens for `witness(name)` calls from your test helper file.
4. Captures the screenshot and metadata for each call.
5. Keeps each screenshot in memory, with no DOM snapshot and no element map (so these captures could get at most a pixel diff: no DOM diff, noise hint, style check, selector attribution or page-shift detection). Known gap: it does not yet write them to `.testivai/temp/`, so the report it generates at the end covers only captures already on disk.

Frameworks supported by the `init` wizard: Cypress, Puppeteer, Robot Framework, and others without a dedicated adapter. Playwright, WebdriverIO, Selenium (JS / Python / Java) and Ruby (Capybara) have native adapters and do not use this path.

Element maps (`elements.json`) come from the Playwright JS/TS, WebdriverIO, Selenium (JS / Python / Java) and Ruby adapters. playwright-python, playwright-java and the `testivai witness <url>` crawler capture the screenshot and the DOM without one, so computed styles are not compared for them (`styleCheck: "unavailable"`).

### Element paths

Each element in the map is named by a path: tag, first class, and `:nth-of-type(n)` when it has siblings with the same tag, from `body` down (`body > main > div.card:nth-of-type(2)`). Baselines and captures are matched by that exact path. Two things follow: on pages whose classes say nothing (react-native-web's `css-g5y9jx`, CSS modules) the paths are hard to read, and content inserted above an element renumbers its `:nth-of-type` and every path below it, so an element that only moved looks like a different element and the region reads "change", not "shift".

`elementIdAttributes` (opt-in, in `config.json`, for example `["data-testid"]`) anchors the paths on attributes your tests already set. An element's path then starts at its nearest ancestor-or-self that carries one of them: `div[data-testid="board"]`, `div[data-testid="tile-r0-c1"] > div.css-146c3p1`. The rules:

- The first listed attribute that qualifies wins, so the list order is the precedence.
- A value only anchors when no other element in the page has it, and when it is not empty. A repeated value (`data-testid="row"` on every row) is skipped and the path goes on up to the next anchor, or to `body`, so paths stay unique.
- Values are written as CSS strings: quotes, backslashes, control characters such as newlines, and `>` are escaped, so each path is a working selector.
- Attribute names must be plain (letters, digits, `-`, `_`); other entries are ignored with a config warning.

Unset, the attributes are never read and every path is exactly as before. The Playwright JS/TS, Selenium (JS) and WebdriverIO adapters read it; the Python, Java and Ruby adapters do not yet, and keep the default paths. A capture records the setting in its `metadata.json` (only when set) and approving freezes it into the baseline's. Styles are only compared when both sides used the same setting: after turning it on, changing it, or mixing adapters that differ, `dom.styleCheck` is `"unavailable"` until the baselines are re-approved.

### What a capture records about where it came from

The Playwright JS/TS, WebdriverIO and Selenium (JS) adapters, the Python adapters and the `testivai witness <url>` crawler also write `temp/<name>/metadata.json` with an `environment` block: the OS (and the Linux distro), the browser and its version, the test framework, the adapter and how it took the screenshot (`full-page:cdp`, `full-page:playwright`, `full-page:stitched`, `viewport:webdriver`, or `screen:appium` for a native app, with the device it ran on), what the page was rendered with (viewport, device scale, color scheme, reduced motion, locale, time zone, measured in the page), the CI provider and runner image, a container, and `TESTIVAI_ENV_LABEL`. Approving a capture freezes its block into the baseline's `metadata.json`. The Ruby and Java adapters do not record it yet; their captures compare as before. `npx testivai env` prints this machine's part of the block (`--fonts` adds a fingerprint of the installed fonts). The full field list is in the [Extension API](./extension-api.md#capture-provenance-environment-in-metadatajson).

### What a capture records about what loaded

The Playwright JS/TS, WebdriverIO and Selenium (JS) adapters, the Python adapters and the `testivai witness <url>` crawler also record `health` in the same `metadata.json`: what failed to load when the page was captured, read in the page right after the screenshot. Web fonts (still loading, or a font face that failed), stylesheets that did not load, images that finished without pixels, and requests that answered 400 or more (Resource Timing, Chromium 109+), each URL as host and path only. The crawler also adds what it saw on the network, cross-origin requests included. Approving a capture freezes its health into the baseline's `metadata.json`. The Ruby and Java adapters do not record it yet, and a native app screen (WebdriverIO with Appium) has no page to check: their captures are "not checked", and compare as before. The shape is in the [Extension API](./extension-api.md#capture-health-health-in-metadatajson).

---

## Diff Algorithm

Local-mode diff is performed by `@testivai/witness/report` (`compareAll` in `report/compare.ts`):

1. Enumerate every `temp/<name>/screenshot.png` produced by the run.
2. For each, look up `baselines/<name>/screenshot.png`.
3. If no baseline exists → status `new` (you'll commit the temp file as the baseline).
4. If buffers are byte-identical → status `passed`.
5. If the two images have different dimensions, both are padded to the larger width and height and every padded pixel counts as changed; the result records both sizes in `sizeMismatch`, and the snapshot is never auto-passed. A taller or shorter page is read with the DOM diff and the page shift: the padded band at the bottom is the new height, not where the change is, so a page shift places the change, the DOM diff says what changed, and an identical DOM means the same content laid out taller or shorter (restyled; or, with matching styles, any of three causes: a change the style check does not compare, such as a size or `::before`/`::after` content; fonts and rendering that differ between machines; or a bad capture), not content added or removed. A different width is almost always the viewport or device scale factor, not the page, and the report says so.
6. Otherwise → status `changed` with a percent-diff estimate (subject to threshold from `.testivai/config.json`).

The threshold is configurable:

```json
// .testivai/config.json
{
  "threshold": 0.1,
  "reportDir": "visual-report",
  "maxDiffPercent": 0,
  "noiseAutoPass": false,
  "stabilize": true,
  "ignoreSelectors": []
}
```

`threshold` controls per-pixel color sensitivity. The **pass criteria** decide what happens when pixels do differ, and none of them is on until you configure it: diffs within `maxDiffPercent` / `maxDiffPixels` report as passed; with `noiseAutoPass` enabled, diffs within `noiseMaxDiffPercent` whose DOM is identical **and** whose computed styles were compared and match (`dom.styleCheck: "match"`) **and** whose diff is not concentrated in one area pass too (it never passes a diff whose styles were not compared or changed, or whose regions all fit in a box covering at most a third of the page); with `shiftTolerance` set, diffs made only of small pure element shifts pass. No criterion passes a snapshot whose dimensions changed (`sizeMismatch`), whatever its pixel count, or an unhealthy capture whose pixels differ (`captureHealth.unhealthy`, below), except that `maxDiffPercent`, `maxDiffPixels` and `shiftTolerance` still apply when both sides failed in exactly the same way (`captureHealth.sameOnBothSides`). A DOM change never decides the status on its own: the pixels do, and the report says when a passed snapshot's DOM differs (nothing visible changed, or within a tolerance). Auto-passed snapshots keep their diff image and carry `autoPassed: "threshold" | "noise" | "shift"` in `results.json`, so tolerance never hides information.

### When pixels differ and the DOM is identical

The DOM diff alone cannot tell render noise from a stylesheet-only change, so the computed-style check decides what the report says:

| `dom.styleCheck` | Reading |
|---|---|
| `"match"`, small and scattered diff | **Likely render noise** (anti-aliasing, font hinting): the DOM and computed styles are identical, at most 1% of pixels differ, and there are no regions or they are spread out. Likely, not proven; worth a glance, not a block. |
| `"match"`, diff concentrated in one area or large | **Diff concentrated in one area** (every region within a box covering at most a third of the page) or **Large diff** (over 1% of pixels): not noise. The style check covers a fixed list of properties, so this is a bad capture or a change it does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, images). Compare the images before approving. |
| `"mismatch"` | **Style-only change**: a real change, with the restyled elements in `dom.styleChanges`. |
| `"unavailable"`, or absent in older results | **Styles not compared**: could be render noise or a stylesheet-only change. No comparable style digests on both sides, so a stylesheet-only change is not ruled out. Compare the images before approving. |

`dom.noiseHint` is `true` in the first, second and last rows, so read it together with `dom.styleCheck`, `diffPercent` and `regions` (`diffShape` from `@testivai/witness/report` applies the rule).

The style check compares what the CSS says, not where layout put things. An `auto` margin enters it as `auto`, not as its used value (the free space it absorbs, which moves with any sibling's width): text drawn 3 px wider on another machine no longer makes a navbar's `.me-auto` list read as restyled. That needs CSS Typed OM (`computedStyleMap()`, checked in Chromium; in a browser without it the used value is still compared) and both captures taken with this collector: a baseline captured with an earlier version compares as before until it is re-approved. The used margin is the space the element's box leaves, so a change to the element's own size used to show through it; for an element with an auto margin the digest therefore also takes its sizing properties (`width`, `height`, their `min-` and `max-`, `box-sizing`, `flex-basis`, `flex-grow`, `flex-shrink`) as Typed OM computes them: percentages and keywords as written, lengths in px. A column centred with `margin: 0 auto` whose `max-width` changes still reads as restyled. A length in `ch` or `ex` is computed from the font, so a `max-width: 60ch` can still differ between machines, as it did before. On other elements, sizes (`width`, `height`, `max-width`, `flex-basis`…) are not compared, and neither are `gap`, `white-space` or `::before`/`::after` content, so with matching styles a page laid out taller or shorter can be a change in the stylesheet as well as fonts or rendering that differ between machines.

### When the environment changed since the baseline

When the baseline and the current capture both recorded their environment, the compare lists what changed (`environment.delta`) and the part of it that can change rendering (`environment.renderingDelta`: the browser, the OS, distro or architecture, the render settings, the capture method, a container or the label; framework, adapter and driver versions, the CI runner image and the project are context). A diff whose DOM is identical, whose styles match and whose rendering environment changed is **rendering drift**: the machine changed, not the page. The report says so ("Rendering drift — the environment changed since the baseline (chromium 130.0.6723.58 → 141.0.7390.37) …") instead of calling it render noise, and says it once at the top when several snapshots share the change. A size change from another capture method reads "Capture method changed — full page (CDP) → viewport (WebDriver)". Any other verdict keeps its reading and mentions the environment change as context.

`environmentPolicy` in `.testivai/config.json` decides what a change of environment does:

| Policy | Effect |
|---|---|
| `"warn"` (default) | Never changes a status: the report, MCP and the PR comment say what changed. |
| `"separate"` | The adapters key each snapshot by environment, `<name>__<browser>__<platform>`, so each browser and OS gates against its own baselines. Never keyed by version. Only baselines of an environment this run captured can be reported missing. |
| `"strict"` | A snapshot whose rendering environment changed is `changed`, whatever its pixels say (`environment.policy: "strict"`, exit 1 with `--fail-on-diff`). Approve it to re-baseline in the new environment. |

### When a capture is unhealthy

A web font that failed to load renders the page in a fallback font, and the DOM and the computed styles stay the same: the style check compares the *declared* `font-family`, not the font that drew the text. The diff is then a few glyphs spread over the page, the shape render noise takes, so before capture health it read "likely render noise" and `noiseAutoPass` passed it. A stylesheet that answered 404 does the same to everything it styled.

When either side recorded `health`, the compare judges it (`captureHealth` in `results.json`):

| What failed to load | Reading |
|---|---|
| Web fonts still loading, a font face that failed, a stylesheet that failed, or a stylesheet request that answered 400 or more (a font request that did counts only with a font face that failed: a face whose first `src` fails can load from the next) | **Unhealthy capture**, with the reasons in plain words ("web font 'Fancy' failed to load, so the page rendered with a fallback font", "stylesheet example.com/css/site.css returned 404"). Never render noise: `dom.noiseHint` is false and no pass criterion applies while pixels differ, so the snapshot stays `changed` (unless both sides failed the same way, below). It is a glitch of the capture or a broken asset: fix the page, the server or the test and re-run; never approve it as a baseline. |
| The baseline was captured unhealthy | **Unhealthy capture** on every compare against it: "the baseline was captured with a failed stylesheet (…); re-baseline from a healthy run". |
| Both sides failed in exactly the same way: the same font faces, stylesheets, and stylesheet and font requests with the same status, and fonts not still loading on either side (a permanently broken asset) | **Unhealthy capture**, "the baseline was captured with the same failures", and `captureHealth.sameOnBothSides: true`. Both images miss the same assets, so `maxDiffPercent`, `maxDiffPixels` and `shiftTolerance` still apply; `noiseAutoPass` never does, and it is never called render noise. Fix the asset, then re-baseline from a healthy run. |
| Broken images, failed scripts or other requests (a `fetch()` of a `.css` file, an image preload), a font file a face fell back from | A **warning** shown with the snapshot; it changes no reading. A broken image shows as a changed region where it sits. |
| Nothing failed, or health not recorded on either side | Nothing changes: the readings above apply as before. |

A snapshot whose pixels did not change still passes when a side is unhealthy, and the report, the PR comment and the MCP verdicts still say so. Unhealthy and rendering drift can both be true: the report says both, unhealthy first. `testivai approve` warns when the capture it promotes is unhealthy, and so does the reply of the approve action. How to keep captures healthy: [Stable baselines — Capture health](./guides/stable-baselines.md#capture-health).

---

## Report

`generateReport` writes:

```text
visual-report/
├── index.html          ← self-contained, opens in a browser
├── results.json        ← machine-readable summary
└── images/
    └── <name>/
        ├── baseline.png
        ├── current.png
        ├── diff.png    (when the PNGs differ: changed or auto-passed)
        └── thumb.png   (changed only: baseline | current | diff of the changed area, ≤ 800×400)
```

`results.json` schema (excerpt):

```json
{
  "version": "2.3.0",
  "timestamp": "2026-04-30T...",
  "summary": { "total": 2, "passed": 1, "changed": 1, "newSnapshots": 0 },
  "snapshots": [
    {
      "name": "homepage",
      "status": "changed",
      "diffPercent": 0.4,
      "dom": {
        "changed": true,
        "noiseHint": false,
        "summary": { "added": 2, "removed": 1, "attributeChanges": 0 }
      }
    },
    {
      "name": "hero",
      "status": "passed",
      "diffPercent": 0.3,
      "dom": { "changed": false, "noiseHint": true, "summary": null, "styleCheck": "match" },
      "autoPassed": "noise"
    }
  ]
}
```

This file is what your CI should fail on. See [CI/CD guide](./guides/ci-cd.md). It is also the contract for AI coding agents: an agent can run the tests, read `results.json`, and use `dom.changed`, `dom.styleCheck` and `dom.noiseHint` to decide whether a diff needs human attention: `dom.changed: true` is a structural change, `styleCheck: "mismatch"` with `dom.changed: false` is a real style-only change, and `noiseHint: true` is likely render noise only when `styleCheck` is `"match"` and the diff is small and scattered (with `"unavailable"`, styles were not compared; with every region in one area, or over 1% of pixels, it is a bad capture or a change the style check does not cover). See "Eyes for your coding agent" in the README.

---

## Baseline Lifecycle

```text
First run         →  status: new       →  commit temp/<name>/screenshot.png as baseline
Later runs        →  status: passed    →  no action
                  →  status: changed   →  inspect visual-report/index.html
                                         either approve (replace baseline) or fix code
```

Run `npx testivai approve <name>` (or `--all`) to promote a temp capture to the new baseline. The previous baseline is backed up under `.testivai/baselines/<name>/.previous/`; `--undo` restores it.

---

→ Continue to **[Playwright adapter](./frameworks/playwright.md)** or **[WebdriverIO adapter](./frameworks/webdriverio.md)**, or read the project **[philosophy](./philosophy.md)**.
