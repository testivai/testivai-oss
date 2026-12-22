# Changelog

## 2.8.0

### Minor Changes

- 8ce1e93: The style check no longer calls an element restyled because rendering drift moved an `auto` margin. `getComputedStyle` returns an auto margin's used value, the free space it absorbs: in a flex row (Bootstrap's `.me-auto` navbar list), a brand text drawn 3 px wider on another machine moved the list's margin by 3 px, and the report called the list "a real change, not noise" though no CSS touched it (agent-visual-benchmark, study 2, on witness 2.7.2). The element-map collector now also writes `autoMarginStyleHash` for an element with an `auto` margin: the same digest with each auto side recorded as `auto`, read with CSS Typed OM (`computedStyleMap()`, checked in Chromium; a browser without it writes no new field). The compare uses it when both sides carry it and `styleHash` otherwise. `styleHash` is unchanged, so a baseline captured before compares as it did until it is re-approved, and an element without an auto margin is written byte for byte as before. A size change on such an element is still a style change: the used margin is the space its box leaves, which is how a resize showed before, so the new digest also takes the element's sizing properties (`width`, `height`, their `min-` and `max-`, `box-sizing`, `flex-basis`, `flex-grow`, `flex-shrink`) as Typed OM computes them, percentages and keywords as written and lengths in px: a column centred with `margin: 0 auto` whose `max-width` goes from 600px to 594px still reads as restyled. A length in `ch` or `ex` is computed from the font, so a centred `max-width: 60ch` can still differ between machines, as it did before. `CollectedElement` gains the optional `autoMarginStyleHash`; the Python, Java and Ruby packages ship the regenerated collector. Collecting it costs about 2–5% of the element map's time (3000 elements in Chromium).

### Patch Changes

- 8ce1e93: A taller or shorter page with an identical DOM and matching styles no longer reads "often fonts or rendering that differ between machines" alone. The style check compares no used sizes (nor `gap`, `white-space` or `::before`/`::after` content), so a width regression reads the same way: in agent-visual-benchmark (study 2, witness 2.7.2), `.row-cols-2 > * { width: 50% }` became `25%`, which made a phone page 10 px taller with an identical DOM, and that verdict led every agent run to blame the (really drifted) baseline and change nothing. The reading (`explainHeightChange`, shared by the HTML report, the MCP verdict and guidance, and the GitHub Action's PR comment) now names both causes: "a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content, or fonts or rendering that differ between machines". Used sizes stay out of the style digest: a width or height in px moves with drifted text, so it would read every machine change as a restyle.

## 2.7.3

### Patch Changes

- 49c58b7: Drops two runtime dependencies that nothing imported: `ora` (unused since the package was split out; its engines field asked for Node 20) and `ws` (chrome-remote-interface installs its own). Installing `@testivai/witness` no longer pulls in ora and the packages it depends on. No behaviour changes.

## 2.7.2

### Patch Changes

- b9e4795: `testivai init-claude` replaces a `/testivai` skill that an earlier release wrote and nobody edited (recognised by its SHA-256, listed in `PREVIOUS_SKILL_SHA256`), without `--force`: upgrading from 2.7.0 is `npx testivai init-claude`. A file that differs from every released version is still kept unless `--force`, and the message now says so.
- 74c5082: `testivai witness <url>`: the headless Chrome it launches picks a free debugging port itself (`--remote-debugging-port=0`, read back from `DevToolsActivePort`). The port used to be random in 9222–10021 and never checked, so a port another process held made the run wait 30s and fail. A Chrome that has not opened its debugging endpoint by half of `TESTIVAI_CHROME_STARTUP_TIMEOUT_MS` (default 30s) is stopped and launched once more, with a warning quoting its stderr; if both launches stall, the error says so and quotes both. A Chrome that exits still fails at once. `--port` (reuse a running Chrome) is unchanged.

## 2.7.1

### Patch Changes

- 0f3ae5c: The `/testivai` skill (`testivai init-claude`): `/testivai report` shows the report with its screenshots. It runs `npx testivai report --share` and shows `visual-report/share.html`, every image inlined, since the app's side panel cannot load `index.html`'s `images/` folder. It never does when `.testivai/config.json` sets `shareUploadCommand`, which would upload the report: then it gives the path of `index.html`. `/testivai status` also names restyled elements (`dom.styleChanges`) and a page shift when the DOM changed too. Run `npx testivai init-claude --force` to update an installed skill.

## 2.7.0

### Minor Changes

- 1a3692c: `testivai init-claude` adds a `/testivai` command for Claude Code to the project (`.claude/skills/testivai/SKILL.md`): `status` summarises `visual-report/results.json`, `report` points to the report, and `approve <name...|--all>` runs `testivai approve` on the local captures, or with `--pr` comments `/testivai approve` on the pull request. It works in the terminal, the desktop app and claude.ai/code cloud sessions, which load project skills but no plugins. Only a person typing `/testivai` runs it (`disable-model-invocation: true`). A changed file is kept unless `--force`. Also exported: `installClaudeSkill`, `TESTIVAI_SKILL`, `CLAUDE_SKILL_PATH`.

## 2.6.0

### Minor Changes

- 1ac04ef: Capture health: an unhealthy capture is never "render noise". A web font that failed and fell back to a system font, or a stylesheet that answered 404, leaves the DOM identical and the computed styles matching (the style digest hashes the declared `font-family`, not the font that rendered), so its small, scattered diff read "likely render noise" and `noiseAutoPass` passed it. The Playwright JS/TS adapter and `testivai witness <url>` now record, after each screenshot, what failed to load as `health` in the capture's `metadata.json`: `document.fonts.status` and every font face that errored, `<link rel=stylesheet>` elements that did not load, broken `<img>`s, and requests that answered 400 or more (Resource Timing, Chromium 109+), each URL as host and path only, never the query string. The crawler also merges the failed requests it saw on the network (CDP), cross-origin ones included. Approving freezes the capture's health into the baseline's `metadata.json`. results.json schema 2.7.0 (additive) adds `snapshots[].captureHealth` (both blocks, `unhealthy`: `"candidate"` / `"baseline"` / `"both"` / `null`, and `reasons` and `warnings` in plain words), present when either side recorded health, new snapshots included. Web fonts still loading, a font face that failed, a failed stylesheet, or a failed stylesheet request make a capture unhealthy (a failed font request only with a font face that failed, since a face can load from its next `src`; a `fetch()`/XHR request or a `<link>` that no `<link rel=stylesheet>` names and that does not end in `.css` is never a stylesheet): `dom.noiseHint` is then false and no pass criterion (`noiseAutoPass`, `maxDiffPercent` / `maxDiffPixels`, `shiftTolerance`) applies while pixels differ; a zero-pixel diff still passes. The HTML report, `@testivai/mcp` (`get_visual_results` verdicts, `explain_snapshot`'s new `layers.health` and guidance, the `triage-visual-diff` rubric and the review prompt; unhealthy captures are never grouped) and the GitHub Action comment read **Unhealthy capture** with what failed, before any other reading (rendering drift too, when both are true), and call out an unhealthy baseline on every compare against it ("re-baseline from a healthy run"). Broken images, failed scripts and other requests are warnings only. `testivai approve` warns when the capture it promotes is unhealthy. `@testivai/witness` exports `HEALTH_PROBE_EXPRESSION`, `parseHealth`, `mergeResourceFailures` and the types, and `@testivai/witness/report` the readings (`assessHealth`, `snapshotCaptureHealth`, `captureHealthReading`, `isUnhealthyCapture`, `approveHealthWarning`). The WebdriverIO, Selenium, Python, Ruby and Java adapters do not record health yet: their captures read "not checked" and compare exactly as before.
- 117bac5: New opt-in config `elementIdAttributes` (for example `["data-testid"]`) anchors element-map paths on attributes your tests already set. An element's path starts at its nearest ancestor-or-self carrying one of them with a non-empty value no other element in the page shares: `div[data-testid="board"] > div.css-146c3p1` instead of a `body > div > div.css-g5y9jx > div.css-g5y9jx:nth-of-type(2) > …` chain. Content inserted above an anchored element no longer renumbers its path, so an element that only moved reads as a shift (with the page shift detected) instead of a change, and the style check pairs the same elements. The list order is the precedence; a duplicated value is skipped and the path continues upward, so paths stay unique; values are escaped as CSS strings (`>` included), so each anchored path is a working selector. Unset, nothing changes: the attributes are never read and `elements.json`, the style digests, `results.json` and the report are byte-identical. The Playwright, Selenium and WebdriverIO adapters read it from `.testivai/config.json` and record it in the capture's `metadata.json` (only when set); approving freezes it into the baseline, and styles are compared only when both sides used the same setting (`dom.styleCheck: "unavailable"` until baselines are re-approved after a change), so paths built two ways never produce a style verdict on part of the page. `@testivai/witness` exports `normalizeElementIdAttributes`; `buildElementMapExpression` takes the list as a third argument.
- f3e3fc7: Native app screens (experimental): `@testivai/witness-webdriverio` captures native Android and iOS app screens in an Appium session. In a session on Android or iOS that names no browser and is in the `NATIVE_APP` context (or, when the context cannot be read, was started with `app`, `appPackage` or `bundleId`), `witness()` runs no page script: a native screen has no page, Appium rejects them there and WebdriverIO resends each failed one three times (~1.5 s each, ~8 s per capture on an Android 14 emulator). The capture is the whole screen, pixel diff only. The status bar is masked per capture (`masks: [{ "top": <px> }]` in the capture's `metadata.json`): on Android to the bottom of the bar's frame in the window manager at capture time (`mobile: getSystemBars`), so a rotation is followed; UiAutomator2's own reading (`mobile: viewportRect`, the session capabilities) is taken once at the session start and came back 63 px for a 136 px bar in one emulator run, so it is only the fallback. On iOS it comes from `mobile: viewportRect`. The environment block comes from the capabilities, with `browser.name: "native-app"`, capture method `screen:appium` and a new `device` section (platform, OS version, model, the requested device name, the Appium driver, screen size, density). The snapshot is keyed `<name>__<platform>-<device>-<osMajor>` (`login__android-pixel_7-15`) unless the call gives a `variant`. New options `native` (`true` forces native mode, `false` keeps the web path) and `maskStatusBar` (default `true`); `WitnessBrowser` gains the optional `getContext()`. A hybrid app in a web view, and every browser session, keep the web path, and a browser session makes no extra call. Verified on an Android 14 emulator in CI; iOS is not verified.

  `@testivai/witness`: results.json schema 2.9.0 (additive) adds the `device` section of a snapshot's environment blocks and capture method `screen:appium`. The device's platform, OS version, model, screen and density can change rendering; the device name and the Appium driver are context, and so is `os` (the machine running the tests) when both sides are native app captures. The report words device changes ("device sdk_gphone64_x86_64 → Pixel 7, device OS 14 → 15") and the capture method ("full screen (Appium)"). New exports: `appiumEnvironment`, `isNativeAppCapabilities`, `mobilePlatform`, `namesBrowser`, `nativeAppDevice`, `nativeAppVariant`, `statusBarFromCapabilities`, `statusBarFromSystemBars`, `statusBarFromViewportRect`, `CAPTURE_METHODS.APPIUM_SCREEN` and the `DeviceEnvironment` type. Guide: docs/guides/native-mobile.md.

- 9eaa9f4: A failing test no longer leaves a pull request without a visual report. `testivai merge-captures` now writes `testivai-merge.json` beside the captures it merges in `.testivai/temp/` (the shard total, the shards seen and the shards missing; exported as `MERGE_RECORD` and the `MergeRecord` type), so a later step can tell a merge that lacks a shard from the whole suite. The `testivai/testivai-oss@v1` action uses it: when a run wrote no `results.json`, the action compares the captures in `.testivai/temp/` itself, but never one shard's slice or an incomplete merge. In capture-only mode, the Playwright reporter's hint now says to run the compare step with `if: ${{ !cancelled() }}` (and on a job that `needs` the shards, too), since a CI step runs only on success by default.
- a3278e1: The report writes `images/<name>/thumb.png` for each `changed` snapshot: the changed area of the baseline, the current capture and the diff side by side, 2 px apart, at most 800×400 px (area-average downscale, never upscaled), small enough to show inline where a full-page diff is not, such as a pull request comment. The area is the union of the up to three largest diff regions padded 24 px, or without regions a 400 px band from the first differing row; on a size change it is on the padded canvas. results.json schema 2.6.0 (additive) records it as `snapshots[].thumbPath`. Never written for passed (auto-passed included) or new snapshots; the HTML report does not show it. `parseReportData` accepts `thumbPath` as text and, like the other image paths, never copies it from the file.
- 62964eb: Four fixes found running React Native screens through react-native-web.

  - **A claimed shift is checked against the pixels.** Element maps pair elements by path, and content inserted above an element renumbers its `:nth-of-type` path, which can pair it with a look-alike neighbour (same size and styles, different content). That read as a shift by a wrong distance (−16 px while the content moved +64 px) with a wrong `pageShift`. A pair now counts as a shift, in `regions` and in `pageShift`, only when the element's pixels match at its new position: at most 1% differ, at the diff's colour threshold, masks excluded, best of ±1 px. In real Chrome true shifts differed on 0.00% of their pixels (fractional moves included), look-alike neighbours on 4.8–6.7%. Shifts that were right before are unchanged; wrong ones now read as `change`, which also keeps `shiftTolerance` from passing them.
  - **`<script>` attribute values are not a DOM change.** A script never renders, but a bundle renamed by content hash (Expo's `index-<hash>.js`), its `integrity` and a per-request `nonce` counted as attribute changes, so a stylesheet-only change did not read style-only. Their presence still counts, and so does a script added or removed. A snapshot whose only DOM difference was a script attribute now has `dom.changed: false`, so its noise hint follows the style check.
  - **The Playwright adapter restores the device emulation its full-page capture drops.** The default capture's beyond-viewport screenshot, over the adapter's own CDP session, left the page without its emulation for the rest of the test (Pixel 7: `devicePixelRatio` 2.625 → 1, touch off). `witness()` now puts back the pixel ratio and touch emulation after everything it measures, and `metadata.json` records the pixel ratio the image was rendered at: 1 for a Chromium CDP capture, which used to record the profile's value. A baseline approved before this, on a Chromium profile with a `deviceScaleFactor` other than 1, reads as an environment change in `render.deviceScaleFactor` until it is re-approved: wording only by default, a status change with `environmentPolicy: "strict"`. The captured images do not change.
  - **No "Browser screenshot failed" on WebKit and Firefox.** They are captured with Playwright's full-page screenshot directly; a CDP failure on Chromium is still reported.

- c53604c: A permanently broken asset no longer turns off every pass tolerance. Since capture health (schema 2.7.0), no pass criterion passed an unhealthy capture whose pixels differed, so a site whose web font or stylesheet fails on every CI run lost `maxDiffPercent`, `maxDiffPixels` and `shiftTolerance` on every affected snapshot, and a small anti-aliasing diff failed even with the baseline unhealthy in the same way. Now, when both sides are unhealthy with exactly the same failures (the same font faces by family, weight and style, the same failed stylesheets, and the same failed stylesheet and font requests by host, path and status), results.json schema 2.8.0 (additive) sets `snapshots[].captureHealth.sameOnBothSides: true` and those three tolerances apply again (`autoPassed` `"threshold"` or `"shift"`). `noiseAutoPass` never passes an unhealthy capture, `dom.noiseHint` stays false, and the reading is still **Unhealthy capture**, never render noise: the HTML report, the `@testivai/mcp` verdicts, `explain_snapshot` guidance and triage rubric, and the GitHub Action comment add "the baseline was captured with the same failures", that the tolerances still apply but noise auto-pass does not, and which criterion passed it. It is never "the same" while web fonts were still loading on either side, when one side could see what the other could not (Font Loading API, request statuses), or when a list may have been cut at 10 entries; broken images and failed scripts are not compared (they are warnings). One side unhealthy, or different failures, behave as before. `@testivai/witness/report` exports `sameHealthFailures`, `healthAllowsTolerances` and `SAME_FAILURES_NEXT`; `parseReportData` keeps `sameOnBothSides` only as `true` with `unhealthy: "both"`.

## 2.5.0

### Minor Changes

- cd9ffe7: Capture provenance: every capture now records where it came from, and the report says when a diff is the machine changing rather than the page. The Playwright, WebdriverIO and Selenium (JS) adapters and `testivai witness <url>` write an `environment` block into the capture's `metadata.json`: the OS (and the Linux distro), the browser and its version (and the WebDriver binary), the test framework, the adapter and how it took the screenshot (`full-page:cdp`, `full-page:playwright`, `full-page:stitched`, `viewport:webdriver`), what the page was rendered with (viewport, device scale, color scheme, reduced motion, locale, time zone, measured in the page), the CI provider and runner image, a container, and `TESTIVAI_ENV_LABEL`. Approving a capture freezes its block into the baseline's `metadata.json` (and drops a stale one). The compare reads both blocks: results.json schema 2.5.0 (additive) adds `snapshots[].environment` (`delta`, `renderingDelta`, both blocks when they differ) and a run-level `environment` (the fields every capture of the run agrees on). Framework, adapter and driver versions, the CI runner image, the project and the Linux kernel are context; the rest can change rendering. A diff whose DOM is identical, whose computed styles match and whose rendering environment changed is now **rendering drift** in the HTML report, `@testivai/mcp` (`get_visual_results` verdicts, its grouping and a new opening line when several snapshots share one change; `explain_snapshot`'s new `layers.environment`; the `triage-visual-diff` rubric) and the GitHub Action comment, never "likely render noise"; a size change from another capture method says so instead of "page grew". New config `environmentPolicy`: `"warn"` (default) never changes a status; `"separate"` keys snapshots `<name>__<browser>__<platform>` (never by version) and reports missing only the baselines of an environment the run captured; `"strict"` makes a rendering change of environment `changed` whatever its pixels say. New `testivai env` prints this machine's part of the block (`--fonts` adds a fingerprint of the installed fonts, `--json` for machines). `@testivai/witness` exports the collectors (`collectHostEnvironment`, `RENDER_PROBE_EXPRESSION`, `browserFromCapabilities`, `webDriverEnvironment`, `applyEnvironmentPolicyToName`, …) and `@testivai/witness/report` the readings (`diffEnvironments`, `isRenderingDrift`, `environmentChangeGroups`, `environmentChangeLine`, …). `BaselineStore` gains `writeTempMetadata` and `readTempMetadata`. The WebdriverIO and Selenium `WitnessBrowser` / `WitnessDriver` types gain the optional `capabilities` / `getCapabilities()` they read the browser from. The Python, Ruby and Java adapters do not record the block yet; their captures compare exactly as before.
- c05d870: The HTML report now escapes every value it shows, and each snapshot has its own link target.

  - **Escaping.** The report wrote six values from `results.json` into the page without escaping them: the baseline, current and diff image paths, the diff path on each changed region's zoom link, the auto-pass criterion and where a mask came from. A `results.json` with markup in one of those fields (one you did not produce, such as from a fork's CI run) could add elements or script to the page. They are escaped now, like every other value.
  - **Link targets.** Each snapshot card has an id, so `index.html#snap-home` opens the report at that snapshot, outlined. On phones the card stays below the top bar. Clicking a snapshot's name puts its link in the address bar. `snapshotAnchorId(name)` is exported, so other tools (the PR comment) build the same link: plain names stay readable (`snap-home`), and any other name gets a hash suffix so that `home page` and `home/page` never share an id.
  - **Reading a results.json you did not produce.** `parseReportData(json)` checks every field the report reads (each must have its type, within size limits, or the file is rejected with the field's path), drops fields it does not know, and never takes image paths from the file. It reads the 2.x formats, capture provenance (2.5.0) included; a newer major is refused with "open the report ZIP". The GitHub Pages publisher renders reports from other people's CI runs, forks included, only through it.
  - **Options for a published report.** `renderHtml(data, { notices, noindex, csp })`: notices are lines at the top of the report (which pull request, commit and CI run it is, and a warning for a fork's results), each with links to https pages only; `noindex` asks search engines not to index the page; `csp` adds a Content-Security-Policy that lets the page use only its own inline styles and scripts and its own images, so nothing is loaded from or sent to another site even if markup ever got through the escaping (project sites on `<owner>.github.io` share one origin). Without options the report is unchanged.

## 2.4.0

### Minor Changes

- ebaf705: New exports for adapters that capture through CDP `Page.captureScreenshot` with `captureBeyondViewport`: `FRESH_FRAME_EXPRESSION` and `FRESH_FRAME_TIMEOUT_MS` (an in-page wait for two rendered animation frames), `settleFreshFrame()` (waits for a fresh frame, retries once, never throws), `captureUntilStable()` (captures until two in a row match, at most `MAX_STABLE_CAPTURES`, 4), and the `CaptureLog` and `CaptureUntilStableOptions` types. They guard against Chrome returning a frame painted for the wrong viewport while it sets up a beyond-viewport capture. `@testivai/witness-playwright` uses them, and `testivai witness <url>` now runs on the same code, with no change in behavior.

## 2.3.1

### Patch Changes

- 0ec2cf8: A taller or shorter capture no longer reads as "content was added below the baseline's height". The padded band at the bottom of the diff is the page's new height, not where the change is: a banner inserted near the top makes the page taller too. The report verdict and the MCP verdict and guidance now read a height change with the page shift and the DOM signal, through the new shared `explainHeightChange` in `@testivai/witness/report`: a page shift places the change ("everything below y=203 moved down 73 px, so look above that line"), a DOM change says what changed but not where, and an identical DOM is the same content laid out taller or shorter (restyled when the computed styles differ, otherwise often fonts or rendering that differ between machines), never content added or removed. Before, an identical DOM read "the extra height is layout, not new elements: content was added". Found by running testivai-example's demo (an inserted banner) and its suite against baselines captured on another machine (pages 5 and 10 px taller, DOM and styles identical).

## 2.3.0

### Minor Changes

- f538f0c: A capture whose dimensions differ from its baseline's is now always reported as changed. `compareAll` sized the diff canvas to the baseline and truncated the candidate to it, so a page that grew (content added below the fold) had an identical overlap, `diffCount: 0`, and was passed at 0% while the DOM diff said elements were added; a different width misaligned every row into a nonsense diff. The two captures are now padded to the larger width and height, every padded pixel counts as changed and is painted as heat in the diff image (the engine's `diff()` takes the new `dimensions` option for that, so a width difference normalizes too; with `handleSizeMismatch: 'pad'` the engine now counts the padded pixels in `diffCount` on its older length-inferred path as well), and the result records both sizes as `sizeMismatch` (results.json schema 2.4.0, additive). No pass criterion (`maxDiffPercent`, `maxDiffPixels`, `noiseAutoPass`, `shiftTolerance`, or the zero-count pass) applies to a snapshot with `sizeMismatch`; a byte-identical capture still takes the fast path, and a DOM change on its own still never decides the status (the pixel tolerances stay pixel tolerances). A passed snapshot whose DOM changed, with nothing visible or within a tolerance, now says so in the report and the MCP verdict and guidance instead of asking to confirm before approving. The report row shows both sizes (`baseline 1280×2348 → current 1280×2538 (+190 px)`), and the verdict says what the change means: a taller or shorter page is content added or removed, with the DOM summary; a width change is almost always the viewport or device scale factor, not the page. `@testivai/witness/report` exports the shared wording (`describeSizeChange`, `formatSizeMismatch`, `formatSizes`, `sizeMismatchKind`). In `@testivai/mcp`, `get_visual_results` gives such a snapshot the size verdict before any other reading, `explain_snapshot` carries the two sizes in the pixel layer and leads its guidance with them, and a snapshot whose dimensions changed is never grouped with others, since its pixel signals describe the padding.

## 2.2.1

### Patch Changes

- 18ef81d: Standalone captures (`testivai witness <url>`) now wait for each page to load before preparing and capturing it. A new tab shows `about:blank`, which already reports itself loaded, until the page's response arrives. On the first page of a freshly launched Chrome, or on any page of a server that takes a moment to answer, the capture stabilization, the `ignoreSelectors` hiding, the web-font wait and the reveal-on-scroll pass all ran on `about:blank` and were lost, and the page was captured with its animations still running, so an unchanged page could be reported as changed. Crawling had the same gap and could read its links from `about:blank`. Each page now opens on `about:blank` at the capture viewport, is then navigated to its URL, and is prepared once that page has loaded, so it also never lays out at another viewport first.

## 2.2.0

### Minor Changes

- 23c126e: A diff with an identical DOM and matching computed styles is called likely render noise only when it is also small and scattered. The style digest covers a fixed list of properties, so a real change to size, overflow, position, transform, text decoration, filters, pseudo-elements or an image leaves the DOM identical and the styles matching, and so does a bad capture. Render noise is scattered; those are not.

  - **`noiseAutoPass` no longer passes a diff concentrated in one area.** When every diff region fits in a box covering at most a third of the page, the snapshot stays `changed` for a human, whatever `noiseMaxDiffPercent` allows. Scattered diffs pass as before, up to `noiseMaxDiffPercent`. Measured on real runs: a `max-height`/`overflow` bug that clipped one product card (0.03% of pixels, 3 regions in 0.8% of the page), a capture whose card text did not paint, and a baseline with a shifted band no longer auto-pass; text-rendering noise spread over the page (20 regions over 38% of it) still does.
  - **The HTML report has its own verdict for these diffs.** "Diff concentrated in one area" names the regions and their box, and says it is a bad capture or a change the style check does not cover. "Large diff" covers a spread-out diff over 1% of pixels. "Likely render noise" now also says the diff is small and scattered.
  - **New exports from `@testivai/witness/report`:** `diffShape(result)` reads that shape from `diffPercent`, `totalPixels` and `regions` (with `describeRegions`, `NOISE_MAX_DIFF_PERCENT`, `CONCENTRATED_MAX_PAGE_SHARE` and `STYLE_CHECK_DOES_NOT_COVER`), so `@testivai/mcp` and the GitHub Action apply the same rule.

  Known limit: a change to a class that repeats down a long page spreads its regions as widely as text-rendering noise, so a small one can still read as scattered.

  `results.json` is unchanged: `dom.noiseHint` still means "DOM identical and no style mismatch found". The shape is read from fields results.json already has, so older results read the same way.

- 34d7304: An identical DOM is no longer called likely render noise unless the computed styles were compared and matched.

  - **`noiseAutoPass` now requires a style match.** It passes a diff only when the DOM is identical **and** `dom.styleCheck` is `"match"` (still within `noiseMaxDiffPercent`). A snapshot whose styles were not compared (`"unavailable"`) stays `changed` for a human, so a stylesheet-only change can no longer auto-pass silently. This matters for captures with a DOM but no element map: the standalone crawler (`testivai witness <url>`), playwright-python and playwright-java. The `@testivai/witness-playwright`, `-webdriverio` and `-selenium` adapters, Selenium for Python and Java, and the Ruby adapter record styles and behave as before, as long as the baseline has an element map too: a baseline approved before its adapter recorded one (or captured with the element map turned off) has no style data, so its snapshots now stay `changed` until the baseline is re-approved. The `testivai run` sidecar captures no DOM, so it never had a noise hint and is unaffected.
  - **The HTML report has a third verdict, "Styles not compared".** It means the DOM is identical but the computed styles were not compared, so it could be render noise or a stylesheet-only change: compare the images before approving. Results written before the style check existed (no `styleCheck`) read the same way. The likely-noise verdict and badge now appear only when the styles matched, and say so.
  - A DOM change that also restyles elements (for example a `class` attribute change) now reads as a structural change that names the restyled elements, instead of "style-only change … identical DOM".
  - The report sidebar, the auto-pass note and the config docs say what is true: captures are stabilized by default, other dynamic content needs `ignoreSelectors`/`mask`, and noise is labelled, not removed.

  `results.json` is unchanged: `dom.noiseHint` still means "DOM identical and no style mismatch found"; read it together with `dom.styleCheck`.

### Patch Changes

- b3fb0e6: Standalone captures (`testivai witness <url>`) no longer report an unchanged page as changed now and then. Even after the page had rendered fresh frames, Chrome occasionally returned an older frame for the full-page screenshot: the layout from before the capture viewport was applied (narrow-viewport styles, a collapsed `min-height: 100vh` hero), or an entry animation part-way through. Each page is now captured until two captures in a row match, up to four captures, so a stale frame is caught and replaced. A page whose captures always match costs one extra screenshot.

  The wait for a fresh frame before capturing is also retried once when no frame arrives within a second, and runs again when a freshly launched Chrome needed its layout polled before it reported a usable page size.

## 2.1.1

### Patch Changes

- 10dc7d3: Standalone capture (`testivai witness <url>`) now says why Chrome failed to start. Chrome's stderr used to be discarded and the launcher always waited a fixed 12 seconds, so a crash and a slow start produced the same "did not open its debugging endpoint within 12s" error. A Chrome that exits is now reported straight away with its exit code and the end of its stderr (for example "Running as root without --no-sandbox is not supported"). The wait for a slow start defaults to 30 seconds and can be changed with `TESTIVAI_CHROME_STARTUP_TIMEOUT_MS`.

## 2.1.0

### Minor Changes

- b2892e5: Turn off the per-call approval prompt when you want to. By default `approve_snapshot` and `approve_all` make Claude Code ask you on every call. Start the MCP server with `--no-approval-prompt`, or set `"mcpApprovalPrompt": false` in `.testivai/config.json`, and the approve tools follow your client's own permission settings instead (allow rules, "don't ask again", auto modes). The flag wins over the config key, and `--approval-prompt` turns the prompt back on. `@testivai/witness` now recognises `mcpApprovalPrompt` as a boolean config key instead of warning that it is unknown.

### Patch Changes

- b380f3c: Standalone captures (`testivai witness <url>`) are now deterministic. Chrome could hand back a stale frame for the full-page screenshot: the page measured correctly, but the pixels showed styles resolved against an earlier viewport, such as a collapsed `min-height: 100vh` hero or narrow-viewport media rules. The same unchanged page then flipped between two renders from run to run and was reported as changed. The capture now waits for the page to render a fresh frame first (bounded at one second).

  Baselines approved with standalone mode before this release may hold the stale render. If a page shows as changed once after upgrading, open the report to confirm the new capture is the correct one, then approve it.

## 2.0.2

### Patch Changes

- fcd39f8: The computed-style check no longer reports a verdict it has no evidence for. A
  `styleHash` is optional in the element map — `parseElementMap` defaults it to
  `''`, because the Extension API asks adapters for a path and a box, not styles —
  so a map can legitimately arrive with no digests at all. Those empty strings were
  being compared like real values, in both directions: two digest-free maps matched
  each other, and the report rendered that as "computed styles are identical" for a
  check that never ran; a digest-free baseline against a digest-carrying capture
  differed on every shared path, naming every element as restyled.

  Pairs are now only compared when both sides carry a non-empty digest, and a run
  with no comparable pair reports `styleCheck: "unavailable"` instead of `"match"`
  or `"mismatch"`. `unavailable` is an existing value of the documented enum and
  already has its own report rendering, so nothing new appears in `results.json`.

  No first-party adapter is affected: every adapter that emits an element map
  (Playwright, Selenium, Python, Java, Ruby) emits digests from the same shared
  collector, and WebdriverIO emits no map at all and was already `unavailable`.
  This matters for community adapters built against the Extension API, and for any
  bounds-only source where there are no computed styles to digest.

## 2.0.1

### Patch Changes

- e289450: Launch Chrome with `--no-sandbox` when running as root, so `testivai witness <url>` works inside containers.

  Chrome refuses to start as root unless its sandbox is disabled, and root is the
  default user in Docker images and CI containers — the standalone witness flow
  failed there with a launch timeout that looked like a broken Chrome binary.
  It now detects the root case (overridable with `TESTIVAI_CHROME_NO_SANDBOX`),
  adds `--disable-dev-shm-usage` alongside it for Docker's 64MB `/dev/shm`, and
  the timeout error names the sandbox as a possible cause.

## 2.0.0

### Major Changes

- ec92541: Remove the retired cloud/hosted-service code paths. TestivAI is local-only; every capture now produces full evidence (screenshot, DOM snapshot, computed-style digest, element map) unconditionally.

  BREAKING (`@testivai/witness`):

  - The `testivai auth` CLI command is removed. There is no account and no API key.
  - `mode` is removed from `.testivai/config.json` (`LocalConfig`). Existing configs that still carry it load fine — the field is ignored.
  - Removed exports: `authCommand`, `isLocalMode`, and the `@testivai/common` re-exports (`CoreApiClient`, `DEFAULT_CORE_API_URL`, `saveCredentials`, `loadCredentials`, `deleteCredentials`, `getApiKey`, `isAuthenticated`, `findConfigFile`, `loadConfig`, `configExists`, `getOutputDir`, `CompressionHelper`, `compressionHelper`).
  - Removed types: `GitInfo`, `BrowserInfo`, `BatchPayload`, `CiInfoPayload`, `BatchResult`, `PerformanceTimings`, `LighthouseResults`.
  - `testivai run` no longer takes `--batch-id` and never contacts a server.
  - The `@testivai/common` package is retired; nothing depends on it anymore.

  BREAKING (`@testivai/witness-playwright`):

  - `TESTIVAI_API_KEY`, `TESTIVAI_API_URL`, and `TESTIVAI_MODE` no longer affect the adapter. Previously a stray API key silently switched the reporter into a cloud-upload path that skipped DOM/style capture and report generation.
  - Reporter options `apiUrl`, `apiKey`, and `compression` are removed (`debug` and `captureOnly` remain).
  - `TestivAIConfig` is reduced to the options the local pipeline consumes: `useBrowserCapture`, `ignoreSelectors`, `stabilize`, `mask`. The cloud-analysis knobs (`layout`, `ai`, `structure`, `performanceMetrics`, `selectors`, `environments`, plus `apiKey`/`apiUrl` in `testivai.config.ts`) are removed and were ignored locally.
  - Removed exports: `testivai.ci` and the `StructureAnalysis`/`StructureAnalysisConfig` types.
  - Runtime dependencies dropped: `axios`, `cross-fetch`, `simple-git`, `chalk`, `commander`, `@testivai/common`.

  `@testivai/witness-webdriverio`:

  - The service now generates the report unconditionally in `onComplete`. Previously a project without `.testivai/config.json` (or with a legacy `mode: "cloud"` value) got no report at all and a "Cloud mode is not yet supported" log line. Zero-config projects now work like the other adapters.

  Also fixes a latent bug: DOM snapshots larger than 5 MB were gzip-compressed and then stored as a UTF-8 string, corrupting the stored HTML. The compression step (an upload optimization) is gone.

### Minor Changes

- 5af0816: Validate `.testivai/config.json` on load. Unknown keys now warn with a did-you-mean suggestion (`"thresold" — did you mean "threshold"?`), mistyped values (e.g. `"threshold": "0.1"`) warn and fall back to the documented default instead of flowing into comparisons, a leftover `mode` key gets a targeted retirement notice, and a file that isn't valid JSON says so instead of being silently ignored. Warnings only — a config nit never fails a run, and unknown keys are kept for forward compatibility.

## 1.13.0

### Minor Changes

- f80f6c6: Sharded and parallel runs now work the same way in every language, not just Playwright. `TESTIVAI_SHARD=i/N` and `TESTIVAI_CAPTURE_ONLY=1` are honoured by the Playwright, Selenium, Python, Java and Ruby adapters, so a Selenium or pytest suite joins the same capture → merge → compare-once flow with the same completeness guarantee. Playwright still auto-detects `--shard`, now as a convenience on top of the shared contract rather than a separate mechanism.

  Also fixes a real bug in the pytest plugin: `pytest_sessionfinish` fires in every xdist worker, so `pytest -n 8` launched eight concurrent comparisons racing on the same `visual-report/`. Only the controller reports now.

- 09eafd4: Captures now wait for the page to stop changing, in every language. On top of the existing animation/caret/font stabilization, `stabilize` waits for `document.readyState === 'complete'`, for every image to finish, and for 150ms without DOM mutations — bounded at 5 seconds, so a page that never settles is captured rather than hanging the suite. The probe is generated from one TypeScript source and shipped to the Python, Java and Ruby adapters, so all five poll the identical predicate. Deliberately not network idle, which Playwright's own docs mark DISCOURAGED for testing and which is the wrong signal for a screenshot.

### Patch Changes

- 6fdc1db: Adds a verified per-framework recipe for splitting a suite across CI nodes: Playwright's built-in `--shard`, Jest's `--shard`, pytest-split's `--splits/--group`, and deterministic file/class splitters for Maven Surefire and RSpec, which have no shard flag. Also documents that splitting the tests is the runner's job and TestivAI's `TESTIVAI_SHARD` only needs to agree on the index — plus a one-liner to prove the split covers every file.

## 1.12.0

### Minor Changes

- 003765d: Ruby suites get a native adapter. The new `testivai` gem captures screenshots, DOM snapshots, and element maps directly through Capybara or Selenium — no sidecar, no Chrome debug port, and no wrapper around your test command, so `bundle exec rspec` runs unchanged. `testivai init`'s RSpec and Cucumber templates now use the gem instead of the sidecar binding.
- 0eb2adb: The Selenium (JavaScript) adapter now captures the element map, so region→selector attribution, the style-only-change verdict, and page-shift detection work there exactly as they do for Playwright. The page-side collector moved into `@testivai/witness` and is exported as `collectElementMap` / `buildElementMapExpression`, so every adapter injects the identical function rather than a copy. New per-call options: `skipElementMap` and `maxElements`. Capture is best-effort — if the script is blocked, the report falls back to the pixel and DOM layers instead of failing.
- 9aa0f14: Sharded runs now prove every shard reported before comparing. Each shard writes a `testivai-shard.json` manifest alongside its captures at end of run, and `merge-captures` refuses to proceed when one is unaccounted for — naming the missing shard indices. A shard that crashes or is cancelled leaves no manifest, which previously meant the merge compared partial coverage and passed silently whenever `failOnMissing` was off. The shard total is read from the manifests, with `--expect <n>` to assert it explicitly and `--allow-incomplete` to proceed anyway.
- 8997ccd: Sharded Playwright runs now work correctly. A shard only executes a slice of the suite, so comparing inside it reported every baseline owned by another shard as missing coverage — measured on a real 8-shard run, every shard exited 3 with roughly 90% of the suite listed as missing, and produced 8 partial reports with no combined view. The reporter now detects a sharded run (`--shard=i/N`) and switches to capture-only: captures are written, comparison and report generation are skipped. The new `testivai merge-captures <dirs...>` command unions the shards' captures so a single `testivai report` compares the whole suite at once — one exit code, one report, and missing-baseline detection that is correct by construction. Opt in or out explicitly with the `captureOnly` reporter option or `TESTIVAI_CAPTURE_ONLY`.

### Patch Changes

- ffc2171: Docs and CLI output now match what the tool actually does. `testivai init` no longer offers a "Cloud" mode or tells you to run `testivai auth <api-key>`; the second wizard choice is what it always really was — helper-file generation for non-Playwright frameworks. Removed the last `dashboard.testiv.ai` URLs from CLI output and error messages. Corrected the documented exit-code contract (code 3 fires by default), the `results.json` schema version and field list, several nonexistent CLI flags, and the WebdriverIO quickstart, which silently produced no report without `.testivai/config.json`.
- 90109b5: The element-map collector is now generated into a JavaScript asset for the Python wheel and the Java jar (`scripts/generate-element-map-asset.js`), so all four adapters inject the identical function. CI regenerates the asset and fails if the checked-in copies are stale — adapters that share one baseline directory can no longer drift into producing different maps for the same page.
- 2a37518: Documents two questions teams actually ask before adopting: what committing baselines does to repository size (with measured numbers and honest Git LFS guidance — usually don't), and what connecting an AI model adds over the deterministic verdict (interpretation, not detection).
- 750562e: Adds a "Maintenance & roadmap" documentation page answering what a team evaluating a dependency actually needs to know: who maintains it, the real release cadence, where the public roadmap is, and precisely what happens to your setup if maintenance stops. Also refreshes ROADMAP.md, which still described Ruby as sidecar-only and MCP image downscaling as upcoming.
- 1efe97f: Fixes the agent-facing verdict for style-only changes. When the DOM was identical but computed styles differed, `explain_snapshot` and `get_visual_results` reported "no DOM data; treat as needing human review" — contradicting the HTML report, which correctly calls it a style-only change, and hiding the signal agents most need. Verdicts now say "style-only change: N elements restyled with identical DOM" with the affected selectors, and a captured-but-unremarkable DOM no longer claims to be missing. Adds a dedicated MCP documentation page.
- c9b01a6: Refreshes npm descriptions and keywords. `@testivai/witness-playwright` still described itself as a "Playwright sensor for Testivai Visual Regression Test system" — pre-rename terminology with the brand misspelled, on the most-viewed package page. Descriptions now match the local-first positioning and keywords cover the terms people actually search.
- cba53b5: Docs now present Ruby as a first-class adapter: the `testivai` gem is published on RubyGems, so Capybara/RSpec suites no longer route through the experimental sidecar. The getting-started guide gains a Ruby quickstart and the `init` wizard's framework list reflects which frameworks have native adapters.
- Updated dependencies [ffc2171]
  - @testivai/common@0.2.3

## 1.11.1

### Patch Changes

- b70ebd9: The HTML report is now mobile-friendly: on narrow screens (≤900px) the sidebar becomes an off-canvas drawer — collapsed by default behind a hamburger top bar — the baseline/diff/current images stack vertically, and long commands/selectors wrap instead of overflowing. Desktop layout is unchanged.

## 1.11.0

### Minor Changes

- 8de6c13: New `shiftTolerance` pass criterion — the layout-tolerance layer, reimplemented local-first. When every diff region is a **pure element shift** (content unchanged, element just moved) of at most N pixels per axis, the snapshot auto-passes as `autoPassed: "shift"` (auditable in the report and results.json). Kills sub-pixel/rounding layout jitter without masking real changes: content-changed regions, unattributed regions, or shifts beyond the bound keep the snapshot `changed`. Config: `"shiftTolerance": 2` in `.testivai/config.json`. Off by default.

### Patch Changes

- f94048d: `testivai init`'s Playwright scaffold now prints the canonical `witness()` capture example.

## 1.10.0

### Minor Changes

- 271f30d: The diff image is now a proper **heatmap**. Previously changed pixels were direction-colored at ≤75% alpha on a fully transparent background — subtle diffs were nearly invisible. Now:

  - **Washed context**: unchanged pixels render as a light grayscale of the baseline, so the heat sits on the actual page instead of a void.
  - **Magnitude heat ramp**: changed pixels are fully opaque, yellow (subtle) → orange → red (strong), normalized from the configured threshold to the YIQ maximum.
  - **Region outlines**: every detected region gets a 2px deep-red box, so even a handful of changed pixels is findable at page zoom.
  - The report's Diff column gains a `subtle → strong` gradient legend.

  Diff _detection_ (counts, threshold, hash, regions) is byte-for-byte unchanged — this is presentation only.

## 1.9.0

### Minor Changes

- 381279b: Field-feedback fixes for noise-hint robustness and cross-platform teams:

  - **`volatileAttributes` config**: attribute names whose _values_ the DOM diff ignores (presence still counts) — stops per-run `src`/`srcset` URL churn from poisoning the render-noise hint with `attributeChanges: 1`. Independent of the list, `blob:` object URLs are now always normalized (they are per-session by construction); `data:` URIs stay significant.
  - **`baselinesDir` config is now honored** (it existed but was silently ignored) with a `{platform}` token for per-OS baselines: `".testivai/baselines-{platform}"` gives mac devs and linux CI their own committed baseline sets instead of permanent cross-OS font-rasterization noise. Element-map attribution and the MCP server resolve the same directory.
  - **Silently-green guard**: `testivai report` now prints a loud warning when snapshots changed but no diff gate is configured (`--fail-on-diff` / `failOnDiff`), so a report-only pipeline can't quietly pass with visual changes. (Note: the diff gate has been opt-in since the command was introduced — this release makes the tradeoff visible, and new docs cover both gates.)

## 1.8.0

### Minor Changes

- 139d28d: Report UI overhaul:
  - **Light theme by default** with a persisted dark-mode toggle (CSS custom properties; preference stored in `localStorage`).
  - New per-snapshot **"Layered analysis"** panel with a plain-language verdict headline — "Style-only change (real, not noise)", "Layout shift — look above y=N for inserted content", "Structural change (n added)", "Likely render noise" — synthesized from the DOM/style signal, attributed regions, and page-shift detection. This is the human-facing view of the same evidence `@testivai/mcp`'s `explain_snapshot` serves to AI agents (noted in the panel header).
  - General polish: summary card grid, softer cards/shadows, section dot-titles, themed region chips and mask hatching.
- 1c4c883: Team-workflow hardening for the report and CI gate:

  - **Missing-baseline coverage gate is ON by default**: results.json (schema **2.3.0**, additive) reports `missingBaselines[]` + `summary.missing` — baselines that received no capture this run (the way a deleted/renamed test silently stops guarding its page). `testivai report` exits **3** when any are found (precedence: changed 1 > missing 3 > new 2). Disable via config `failOnMissing: false`, or per-run with `--allow-missing` for filtered runs (`--grep`). The HTML report shows a coverage-loss notice.
  - **`testivai report --share`** writes `share.html` — one self-contained file with every image inlined as a data URI. Optional **storage-agnostic upload hook**: config `shareUploadCommand` runs any shell command (`aws s3 cp`, `gsutil`, `rclone`, `curl` — `{file}` placeholder), and its last stdout line is printed as the shared URL. No cloud SDKs shipped; local file is the default.
  - **Baseline provenance**: each result now carries `baselineApprovedAt` (from the baseline's metadata, stamped on approve/add) and the report shows "baseline approved YYYY-MM-DD" — a months-old baseline deserves a closer look than yesterday's. Only the last approved baseline is kept (plus the `.previous/` undo slot), so the flow is unchanged.

  The GitHub Action's PR comment carries the layered-analysis verdicts — "Style-only change — real, not noise (`button.cta`)", "Layout shift — look above y=N", and the missing-baselines coverage warning — and its footer points agents at `@testivai/mcp` instead of the retired hosted service.

## 1.7.1

### Patch Changes

- fa0deb5: `testivai auth` now prints a deprecation notice: TestivAI is local-first and the hosted service is discontinued — no account or API key is needed. The command still works (`--delete` clears stored credentials) and will be removed in the next major release.
- e37eb33: The HTML report sidebar now points AI-agent users at `@testivai/mcp` (including the new `explain_snapshot` tool) instead of a hosted-service upsell, and the noise-reduction tips mention `mode: "collapse"` for variable-height regions.

## 1.7.0

### Minor Changes

- 5bfdca5: Agent-grade `testivai report` CLI contract:

  - `--json` prints the `results.json` payload (the public schema, incl. per-snapshot region→selector attribution) to stdout instead of the pretty summary — so agents/CI parse one stable contract, no ANSI scraping.
  - Documented exit codes, enforced when gated (`--fail-on-diff` or config `failOnDiff`): **0** pass · **1** changed · **2** new-only. New snapshots get their own code instead of conflating with regressions.
  - `--allow-new` treats new snapshots as passing (exit 0) for first runs before baselines exist.

  `--json` also added to `approve` (`{ approved, failed }`) and `init` (Playwright scaffold `{ framework, mode, created }`).

- 9db57c2: `testivai init` now detects Playwright projects **first** and scaffolds the local reporter flow — `.testivai/config.json` (`mode: "local"`), the baselines directory, `.gitignore` entries, and the reporter snippet to add to `playwright.config.ts` — instead of emitting the CDP `browserPort` sidecar config. It is idempotent (existing config left untouched without `--force`) and exits 0 cleanly on success.

## 1.6.0

### Minor Changes

- 2168b81: Computed-style fingerprint — closes the documented noise-hint false negative. A stylesheet-only change (identical DOM, different pixels) used to read as "likely render noise"; the hint now also requires the computed-style digests (captured in the element map) to match. A digest mismatch becomes an explicit, attributed signal — "Styles changed: 1 element restyled with identical DOM: `button.cta`" — surfaced in the report and results.json (`dom.styleCheck`, `dom.styleChanges`), and `noiseAutoPass` can never auto-pass it. Captures without element maps keep the legacy DOM-only hint, visibly labeled `styleCheck: "unavailable"`.

## 1.5.0

### Minor Changes

- a13563e: Element attribution + shift classification. The Playwright adapter captures an element map (`elements.json`: deterministic CSS path, rect, computed-style digest per visible element) alongside every local-mode screenshot. The comparison engine intersects diff regions with the map to name WHICH element changed, and classifies pure translations from layout — same element, same size, same style digest, new position → "shifted +8px vertically — content unchanged", with exact (dx, dy). A whole-page pass reports "everything below y=N shifted" (the injected-banner signature) as `pageShift`. All additive in results.json (regions[].elements/classification/shift, snapshot pageShift); image-only inputs and older captures degrade gracefully to plain regions. `approve` carries the element map to the baseline.

## 1.4.0

### Minor Changes

- a8cbabf: Masking DSL + diff clustering. Config/per-call `mask` accepts CSS selectors (geometry captured at capture time) or geometric regions (px, 0–1 ratios, "NN%", single-edge shorthands like `{ top: 24 }`); masked areas are excluded from the pixel diff AND hatched in the diff image with a full audit trail in the report — never silent. Changed pixels are clustered into regions (`results.json` 2.2.0, additive: `regions[]`, `masks[]`, `maskWarnings[]`) with `diffRegions.minSize` / `mergeDistance` tunables; the report shows clickable region chips. Also fixes results.json's schema version field, which previously carried the package version.

## 1.3.1

### Patch Changes

- 7cb179f: `TESTIVAI_MODE=cloud|local` now overrides `.testivai/config.json` for lane selection. Repos hosting both lanes side by side (like the demo app) previously had the cloud lane silently hijacked into local mode by the OSS lane's `{ "mode": "local" }` marker file.

## 1.3.0

### Minor Changes

- 767385e: Added `--dry-run` flag to `testivai approve` that prints what would be approved without modifying files. Also changed `testivai approve --undo` (without a name) to automatically undo the last approval by finding the most recent `.previous/` backup — no longer requires an explicit snapshot name.
- 0158619: New `testivai report` command — the language-agnostic half of the adapter contract. Any Playwright binding (Python, Java, .NET, …) can capture by writing `.testivai/temp/<name>/screenshot.png` (+ `dom.html`) with its native APIs, then run `testivai report` for diffing, tolerances, the noise hint, the HTML report, and CI exit codes (`--fail-on-diff`, `--open`). This powers the new `testivai` Python package (PyPI) and the experimental Java adapter.

## 1.2.0

### Minor Changes

- d239b31: Attack the top reasons teams abandon visual testing — flaky captures and pixel-perfect strictness:

  **Stabilized captures (both adapters, on by default).** Before every screenshot: CSS animations and transitions are frozen, the text caret is hidden, smooth scrolling is forced instant, and the capture waits (bounded 3s) for web fonts to finish loading. Disable with `stabilize: false` — globally in `.testivai/config.json`, per project in `testivai.config.ts` (Playwright), or per call.

  **Human-intuitive pass criteria (`@testivai/witness`).** New `.testivai/config.json` fields:

  - `maxDiffPercent` (default 0) — diffs at or below this percentage report as passed
  - `maxDiffPixels` — absolute changed-pixel variant; either criterion passing is enough
  - `noiseAutoPass` (default false) + `noiseMaxDiffPercent` (default 1) — DOM-identical diffs (the noise hint) within the bound auto-pass instead of demanding review

  Auto-passed snapshots keep their diff image and carry `autoPassed: "threshold" | "noise"` in `results.json` (additive schema change); the HTML report labels them. Byte-different but visually identical captures (nothing above the per-pixel threshold) now report as passed instead of `changed 0.01%`.

  **WebdriverIO parity: `ignoreSelectors`.** The WebdriverIO adapter now honors `ignoreSelectors` from `.testivai/config.json` and accepts per-call `ignoreSelectors` in `witness()` options, hiding matched elements (`visibility: hidden`, layout-preserving) for the duration of the capture — matching the Playwright adapter.

- c0ac195: Zero-test-suite mode: `testivai witness <url>` captures a running app with no test framework at all — built for AI-generated and vibe-coded apps that ship without tests.

  ```bash
  npx testivai witness http://localhost:3000
  ```

  - Discovers same-origin pages by crawling the start page's links (cap with `--max-pages`), or capture exactly the routes you list via `--pages "/,/pricing"` or `pages` in `.testivai/config.json`
  - Launches its own headless Chrome (or reuses a debuggable one via `--port`); set `TESTIVAI_CHROME_PATH` to point at any Chrome/Chromium binary, including a Playwright-downloaded one
  - Full-page screenshot + DOM snapshot per page, with the same capture stabilization and `ignoreSelectors` handling as the test-suite adapters
  - Everything downstream is the standard pipeline: baselines, pixel diff with your configured tolerances, DOM noise hint, HTML report, `testivai approve`, and the GitHub Action PR flow
  - New config fields: `pages`, `maxPages`, `viewport`; new flags: `--pages`, `--max-pages`, `--viewport`

  The existing sidecar form (`testivai witness <name>` against an already-running debuggable Chrome) is unchanged.

- 6a74d40: Dogfooding fixes — found by running `testivai witness` against our own marketing site:

  **Stabilization no longer hides entry-animated content.** The injected CSS now uses near-zero durations (`animation-duration: 0.001s`, one iteration, `transition-duration: 0.001s`) instead of `animation/transition: none`, so animations **complete instantly at their final state**. Pages whose content starts at `opacity: 0` and reveals via entry animations or class transitions — most modern marketing/vibe-coded sites — render fully instead of capturing blank.

  **Standalone mode reveals scroll-triggered content.** `testivai witness <url>` now scrolls stepwise through the page (bounded) and returns to the top before capturing, so IntersectionObserver reveal-on-scroll sections actually render — without resizing the viewport, which would break `100vh` layouts.

  **The DOM diff now sees text.** Visible text nodes are tokenized (whitespace-normalized; script/style bodies stay opaque) and reported as `textChanges` in the DOM summary. Previously a wording change (`Free` → `Gratis`) read as "structurally identical" — harmless when the noise hint was only a label, but with `noiseAutoPass` enabled it silently auto-passed real text regressions. Text changes now mark the DOM as changed, never auto-pass, and appear in the HTML report, the PR comment, and MCP verdicts (`results.json` schema addition, backward compatible).

  **`ignoreSelectors` now excludes elements from the DOM snapshot too.** Ignored elements were only hidden visually; with the text-aware DOM diff, dynamic ignored content (live counters, feeds) would flag DOM changes the pixels could not show. All three capture paths now serialize the DOM with ignored elements removed — one consistent semantic: ignored means excluded from both signals.

  **Standalone capture hardening (from live-site dogfooding):** layout metrics are polled until non-zero (fresh Chrome can report 0-width before first layout), and the web-font wait is extended to 10s bounded — a fallback-font capture diffs 30%+ against a webfont baseline on real networks.

### Patch Changes

- aa66850: Fix the `testivai` CLI crashing on startup with commander 14. Commander 14 treats conflicting flags as fatal, and the CLI declared `-v` for both `--version` and `--verbose`; every invocation threw `Cannot add option '-v, --verbose'`. Version now uses the conventional `-V, --version`, leaving `-v` for `--verbose`. The startup banner also now uses local-first wording.

## 1.1.0

### Minor Changes

- 0897932: feat: OSS noise warning in HTML report + ignoreSelectors support

  **HTML report** — adds an "OSS mode — pixel-exact" notice in the sidebar
  explaining that dynamic content may cause false positives, how to reduce
  noise (`threshold`, `ignoreSelectors`), and a pointer to TestivAI Cloud
  for AI-powered noise filtering.

  **ignoreSelectors** — new config option that hides matched CSS elements
  (via `visibility: hidden`) before the screenshot is taken, so dynamic
  content never contributes to the diff. Works in both baseline and
  candidate runs so hidden areas are always identical.

  Configure globally in `.testivai/config.json`:

  ```json
  { "ignoreSelectors": [".version-badge", "[data-testivai-ignore]"] }
  ```

  Or per-snapshot in the test:

  ```ts
  await testivai.witness(page, testInfo, "home", {
    ignoreSelectors: ["#live-chat-widget"],
  });
  ```

## 1.0.4

### Patch Changes

- d37a2bc: fix: properly decode PNG files before pixel diff

  The diff image in the visual report was rendering as a broken image
  because the compare engine was treating compressed PNG buffers as raw
  RGBA pixel data. Added `pngjs` to decode PNG → RGBA before diffing
  and encode the diff output back to a valid PNG file. Diff percentages
  and diff heatmap images in the HTML report now display correctly.

## 1.0.3

### Patch Changes

- 60a886f: **DOM diff noise-hint** — `@testivai/witness` now runs a lightweight DOM comparison alongside every pixel diff. When screenshots diverge but the DOM tree is structurally identical, the diff is flagged with `"noiseHint": true` in `results.json` and in the GitHub Action PR comment, signalling render-timing or anti-aliasing noise rather than a real UI change. No external dependencies added (~5 KB gzipped).

  `@testivai/witness-playwright` reporter updated to read and surface the `dom` field from `results.json` in the HTML report and via `mcbuddy/testivai-oss@v1` PR comments.

All notable changes to @testivai/witness will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Local mode support for visual regression testing without cloud
- Baseline store for local filesystem storage
- HTML report generator
- CLI commands: `init`, `run`, `approve`
- Subpath exports: `/diff`, `/baselines`, `/config`, `/report`

## [1.0.1] - 2026-03-19

### Changed

- Renamed from `@testivai/witness-cdp` to `@testivai/witness`
- Updated terminology for IP protection (CDP → browser integration)

## [1.0.0] - 2025-01-15

### Added

- Initial release
- Visual diff engine with pbd algorithm
- Screenshot capture via browser integration
- DOM structure analysis
- CSS computed styles capture
- Layout metrics capture
