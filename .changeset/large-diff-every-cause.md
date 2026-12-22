---
"@testivai/witness": patch
"@testivai/mcp": patch
---

Two readings of an identical DOM with matching styles now name every cause they can have, and lean on none.

- A large diff spread across the page: the HTML report's "Large diff" verdict, and in `@testivai/mcp` the verdict (`get_visual_results`, `explain_snapshot`) and the `explain_snapshot` guidance, now say "it can be fonts or rendering that differ between machines, a bad capture, or a change the style check does not cover (size, overflow, position, transform, text decoration, filters, pseudo-elements, or images and other assets)". They used to lead with "often fonts or rendering that differ between machines". The style check compares no sizes, so a width regression on a page whose height did not change gets this reading too, and the evidence does not tell the causes apart. The MCP verdict now also names what the style check does not cover.
- A page laid out taller or shorter: `explainHeightChange` (shared by the report's size-change verdict, `@testivai/mcp` and the GitHub Action's PR comment) also names a bad capture, beside a change the style check does not compare and fonts or rendering that differ between machines. Semicolons now separate the causes, so the examples of what is not compared no longer read as part of the list: "(a change the style check does not compare, such as width, height, flex-basis, gap or ::before/::after content; fonts or rendering that differ between machines; or a bad capture)".
