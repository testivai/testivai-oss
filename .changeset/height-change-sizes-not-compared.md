---
"@testivai/witness": patch
"@testivai/mcp": patch
---

A taller or shorter page with an identical DOM and matching styles no longer reads "often fonts or rendering that differ between machines" alone. The style check compares no used sizes (nor `gap`, `white-space` or `::before`/`::after` content), so a width regression reads the same way: in agent-visual-benchmark (study 2, witness 2.7.2), `.row-cols-2 > * { width: 50% }` became `25%`, which made a phone page 10 px taller with an identical DOM, and that verdict led every agent run to blame the (really drifted) baseline and change nothing. The reading (`explainHeightChange`, shared by the HTML report, the MCP verdict and guidance, and the GitHub Action's PR comment) now names both causes: "a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content, or fonts or rendering that differ between machines". Used sizes stay out of the style digest: a width or height in px moves with drifted text, so it would read every machine change as a restyle.
