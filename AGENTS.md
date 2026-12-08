# Lazy Acres Ancestry — agent instructions and rolling checkpoint

## Resume protocol (read this first)
- Canonical target: `tpoirier1969/LazyAcresAncestry`, branch `main`; app: https://tpoirier1969.github.io/LazyAcresAncestry/. Do not confuse with genealogy-map or HistoryMuseum.
- At the start of each session, read this file and `src/version.js`, check recent main commits and current CI. The checkpoint may lag HEAD if another session/agent is working. Verify the target and preserve concurrent changes.
- Work in small, independently verifiable batches. Fetch only relevant source files or line ranges, targeted diffs and concise test results. Do not load or echo the entire GEDCOM, photo archive, commit history, or logs into chat. For genealogy research, use narrow person/family lookups, existing research/correction records and the established canonical dataset; never create a competing data source.
- After every material batch, update the rolling checkpoint below in place (replace stale state rather than accumulating a transcript), even if blocked. Record the version/commit, changed files, tests and deployment status, unfinished work, and precise next action. Keep this file short. Use Git history for older changes. Recheck HEAD before writes. Do not change app version for documentation alone.
- Report only material changes, failures and decisions. Distinguish committed, tested, deployed and visually verified; do not claim one implies the others. Preserve existing app features and genealogical evidence. Do not place private personal/photo information, credentials, or restricted images in this public repo or checkpoint.

## Standing tree behavior
- Branch layout is the only layout; no Original toggle. Sibling branches require explicit expansion, not automatic expansion when opening ancestry. Keep spouse focus and branch visibility coherent; restore prior expansion states when appropriate. Sibling arrows reflect actual visible membership. Avoid disconnected floating nodes and crossing/ambiguous connectors.
- Prefer male-left/female-right couple placement, except when topology or readability requires otherwise. Use only recorded family relationships for connectors.
- Alternate spouse/children: alternate spouse arrow outward on the opposite side from the currently shown spouse, with children indicated below that alternate family. Where a second parent is unknown, place the separate child arrow outside the current marriage, never implying children of the current couple.
- Preserve plausible but unconfirmed historical ancestry separately from established lines; visually distinguish speculative people with faded/grayscale styling and explanatory status. Do not turn hypotheses into confirmed links.
- Use sourced historical portraits where available; distinguish retrospective artistic depictions from contemporary likenesses. Crown for documented royalty; small eagle feather by the name tag only for documented Indigenous ancestry meeting the user's stated threshold of at least one quarter. Do not infer ancestry from appearance, surnames or unsupported trees. Preserve existing privacy/access controls for living people and restricted images.
- Genealogy corrections: use documentary evidence, distinguish inspected original records from cited-but-unexamined records, update canonical records and log the correction with evidence in the existing family-history spreadsheet. Never silently merge uncertain lines.

## Rolling checkpoint — 2026-12-08
**Last inspected app commit:** `e85b098b940966411ed5bb607a8bbd1997b75180`, version **0.4.316** (confirmed in `src/version.js`).
- 0.4.314 (`da3184eb`): conventional couple orientation and preserved historical ancestry hypotheses. Files: app.js, data.js, layout-spacing.js, scene-core.js, scene.js.
- 0.4.315 (`6cbf335a`): alternate-family arrow placement; initial historical portrait and distinction support. Files: app.js, data.js, historical-distinction.js, plaque.js, scene.js, tree-view.js; tests/descendant-control-position.test.mjs and tests/historical-distinction.test.mjs.
- 0.4.316 (`e85b098b`): insignia frame placement, sibling arrow clearance, additional sourced portraits. Files: src/historical-distinction.js, src/plaque.js, src/tree-view.js, src/version.js.
- Earlier 0.4.312–313 removed Original mode, required explicit sibling expansion and corrected sibling arrow visibility. The README contains older prototype information and is not a reliable current status source.

**Verification:** Validate run #665 failed because the canvas-free test fixture bypassed the real constructor and omitted sibling/ancestor state. It also expected implicit sibling expansion, disconnected cards and immutable plaque positions, contrary to current Branch behavior. Fixed the fixture and updated assertions in `tests/ancestor-branch-folds.test.mjs` (commit `3ffb42f83aab302fc3417811ea6d083ee69a454f`); targeted test passed in an isolated JS harness using fetched production modules and an assertion shim. Full GitHub Actions Validate run #667 (ID 48100130261) was queued when checked. No production code or app version change. No browser/deployment verification.

**Next actions:**
1. Check Validate run #667; if still failing, inspect only the first relevant failure and fix the actual cause. Confirm full deterministic and protected-access checks before declaring validation green.
2. Visually verify alternate families with two known partners and unknown co-parent, sibling controls, both sexes' couple ordering, crown/feather placement, speculative styling, and branch crossings/visibility. Confirm no unrelated regressions.
3. Audit historical portrait coverage, source/licensing and accuracy; expand only supported mappings. Verify documented eligibility for insignia. Do not claim comprehensive coverage yet.
4. Update this checkpoint with findings, latest version, commit and outstanding issues.
