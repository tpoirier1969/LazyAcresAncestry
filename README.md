# Lazy Acres Ancestry

Interactive spherical genealogy atlas built from the supplied Ancestry GEDCOM.

## Current prototype

The genealogy scope starts from the established **430-person** map population and recursively follows **every GEDCOM-recorded descendant** of every one of those people. Missing spouses/co-parents are included only when needed to show a descendant family correctly. A supporting co-parent does not automatically open unrelated spouse families unless that person was already part of the seed population or is also reached legitimately through a descendant line.

The current GEDCOM produces a logical tree of **1,645 people**: the 430-person established seed population, 792 deeper descendants, and 423 supporting spouses/co-parents. The full logical tree remains loaded and searchable even when only part of it is visible on the sphere.

The renderer remains Canvas/WebGL based rather than creating one DOM element per person. Person plaques, relationship lines, and branch controls stay in Canvas/WebGL; hover details use one reusable tooltip.

The working globe radius is **225 physical layout units**. Person plaques keep fixed physical dimensions on the sphere; apparent size and foreshortening come from projection rather than generation-specific sizing.

## Scalable tree view

v0.4.28 keeps the compact expandable tree model but makes the initial working view **lineage-first instead of cousin-first**.

- The complete 1,645-person genealogy remains the authoritative in-memory tree.
- Initial display is capped at **600 people**, but slots are assigned by genealogical priority rather than simple graph distance.
- The current target, direct ancestors, and direct descendants form the primary vertical spine and are selected before collateral branches.
- Spouses/co-parents needed to keep those direct-line families intelligible are preferred before cousin branches.
- Automatic collateral display is limited to relatives within a three-generation common-ancestor envelope: siblings, close aunts/uncles and nieces/nephews, first cousins, and second cousins. Third-cousin and more distant branches start hidden.
- Search still covers the full logical tree. Focusing a person outside the current working window rebuilds the lineage-first window around that person rather than unloading genealogy data.
- Hidden descendants are exposed with small **family-branch chevrons drawn directly on the tree**. One family gets one branch control, rather than duplicate controls on both parents.
- A downward chevron reveals the next child generation for that family. The newly revealed children bring their spouses into view so family units remain intelligible.
- An upward chevron folds a manually expanded family branch back up. Nested manual expansions below that family fold with it.
- Expansion is deliberately incremental. One click does not recursively dump every deeper descendant onto the sphere; newly revealed generations expose their own branch arrows.
- **Reset expansions** returns to the target person’s lineage-first baseline.
- A compact status readout reports how many people are currently shown out of the complete logical population.
- Density warnings are based on readable plaques in the current viewport, not the total GEDCOM size.

This model is intended to scale to the complete GEDCOM: **full genealogy in memory, curated genealogy on screen**. Rendering cost should depend primarily on what is visible, while search, relationships, notes, media, and navigation retain access to the complete graph.

## Large-tree rendering

The large-tree renderer includes several scale controls exposed by the 1,645-person stress population.

- Family relationship topology and route planning are cached when family data changes instead of being rebuilt on every animation frame.
- Large-tree relationship routing runs in a Web Worker so route-conflict solving does not monopolize the browser UI thread.
- Relationship conflict scoring caches segment geometry and rejects route pairs whose planar bounds cannot interact before detailed segment comparisons.
- Person plaques are projected only for the visible tree and expensive plaque drawing is limited to the visible hemisphere and nearby viewport.
- Relationship polylines get a coarse visibility pass before high-resolution spherical sampling.
- During camera motion, relationship lines remain visible but switch to the cheaper moving sample density and omit expensive shadows. Very small plaques may still be culled while moving.
- Relationship lines remain present at wide overview distances rather than disappearing behind a hard zoom threshold.
- The 4096 × 2048 antique-style atlas is uploaded once within the device’s texture limit. A smaller software-rendered globe preserves the background when WebGL is unavailable.

These controls improve renderer scaling rather than reducing genealogy scope to conceal performance problems.

## Rendered antique atlas

The canonical globe background is an **antique-style physical map** rather than the coded fictional landmass drawing from v0.4.20.

- `assets/atlas-base.svg` bundles Natural Earth land and lake outlines in an equirectangular vector image, with pale parchment and blue-green water. Source and rights are in `assets/GEOGRAPHIC-WORLD-SOURCE.txt`.
- Thin coastlines, no political borders, and a faint coordinate grid leave names and relationship lines visually prominent. WebGL and Canvas 2D both enforce a brightness floor after sphere shading.
- The older fictional artwork stays archived as `assets/atlas-base-coded-fallback.svg`. If the geographic illustration cannot load, the renderer uses the neutral parchment at `assets/atlas-base-fallback.svg`, not fictional geography.
- Real Earth relief and regional WMS overlays remain disabled so the background avoids sharp modern imagery.
- `src/atlas-map.js` owns atlas selection, provenance, and the brightness floor.

The atlas is decorative physical geography, not a historic political map or evidence of ancestral locations.

## Globe renderer

- `src/globe-webgl.js` renders the atlas on a true GPU UV sphere with perspective-correct texture mapping, depth testing, hidden-surface removal, mipmapping where supported, and anisotropic filtering where available.
- The normal production sphere mesh is 360 × 180 segments, near the practical 16-bit index limit used by the current path.
- The WebGL globe and genealogy overlay share runtime yaw, camera pitch, focal length, radius, and camera distance, keeping plaques and relationship geometry locked to the surface.
- Relationship lines do not follow mesh triangles. Their points are calculated analytically on the sphere and sampled adaptively according to projected size.

## Family spacing model

Base placement is owned by `src/layout.js` and uses named physical rules for couple spacing, sibling spacing, minimum person clearance, between-family spacing, and generation spacing.

`src/layout-spacing.js` adds the scalable family-view spacing pass. It operates on the canonical base layout rather than replacing GEDCOM relationship authority.

- spouses remain compact visual units;
- sibling units from the same recorded family stay contiguous;
- unrelated origin families receive substantially larger horizontal separation;
- every generation row enforces a hard physical center-to-center clearance so plaques cannot occupy the same surface space;
- direct-ancestor row anchors are preserved while collateral family blocks are spread;
- family grouping is derived from GEDCOM family identity and supporting-spouse metadata, not from person-specific visual exceptions.

The goal is to allocate a family enough horizontal territory for its own descendant structure before routing begins, reducing the need for sibling rails to pass through neighboring families.

## Relationship routing

Couple and descent connectors use conventional genealogy grammar: partner bar, descent trunk, family rail, and child stems. Colors remain related brick/iron-oxide tones with a parchment halo for separation from the map.

Routing scores visual congestion:

- overlapping horizontal family rails are strongly penalized;
- near-parallel vertical stems are penalized heavily;
- vertical stems crossing busy horizontal rails are strongly penalized;
- available generation space is used for alternate rail heights;
- multi-child family trunks may slide a bounded distance along the parent/couple bar to find a clearer descent corridor;
- the couple midpoint remains preferred, so trunk movement occurs only when it materially reduces conflicts.

For one-child families, tiny decorative doglegs are suppressed. If the child lies beneath the couple span and the horizontal correction is small, the family uses a straight vertical descent.

At overview scale, line weight and sampling are reduced, but relationship geometry remains continuous during pan, zoom, and overview so family structure does not blink in and out.

Connectors remain evidence-based. Layout can change placement, but it cannot invent a parent, spouse, sibling, or child relationship.

## Person plaques

Person plaques are rigid physical objects in the local tangent plane of the globe. They do not rotate to face the camera independently of the sphere.

The current visual treatment uses dark wood nameplates with aged-metal trim. Male plaques use darker oil-rubbed bronze, female plaques use warmer rose bronze, and unspecified sex uses aged pewter.

Name typography remains dominant. Date typography uses a preferred size of about **4.9% of plaque width**, with a **3.5%** minimum for long wrapped dates.

## Interaction

- Drag rotates the globe.
- Drag sensitivity uses a curved zoom response. Tight inspection is slower, while wide overview speed remains efficient.
- Wheel/trackpad movement changes camera distance across the supported near/far range.
- Camera angle changes continuously with zoom through a smooth curve rather than jumping between modes.
- Wheel zoom preserves the selected person's screen coordinate.
- During motion, relationship lines stay visible using the cheaper moving sample density while very small plaques may be culled.
- Desktop hover requires **1.25 seconds** of continuous intent before the compact person card appears.
- Click a person to focus that person and open full Person Details.
- Small parchment/brick chevrons are drawn at family branch junctions where more descendants are hidden.
- Downward chevron: reveal that family’s next child generation.
- Upward chevron: fold that manually expanded family branch back up, including nested manual expansions below it.
- `Reset expansions` restores the lineage-first baseline around the current target person.
- Search may retarget the lineage-first window when the requested person is not currently visible.
- Dense-view warnings are based on plaques actually readable in the current viewport.
- `Return to Tod` restores the home person.
- People can be searched and filtered by family side, century, relationship distance, and name.

## GEDCOM descendant scope

`src/proof-family.js` owns a two-stage scope:

1. reproduce the established 430-person map exactly, preserving the earlier proof/breadth/child rules;
2. freeze those 430 people as the descendant seed population and recursively follow every recorded child from them until no further descendants remain.

The recursive traversal is intentionally directional. Children continue the traversal. A missing spouse/co-parent may be displayed to keep a family intact, but that supporting person's unrelated unions do not automatically open unless the person was part of the original seed or is also reached through a descendant line.

GEDCOM identifiers remain stable external identifiers throughout the app.

## GEDCOM and saved records

Ancestry GEDCOM exports can preserve `_APID` identifiers on citations. When one is present and valid, the parser reconstructs the corresponding Ancestry discovery-record URL and Person Details exposes it through **Open record**. Ancestry may still require sign-in or the appropriate subscription. Records without a deterministic provider identifier remain descriptive rather than receiving a guessed URL.

Cross-site links are not inferred from titles alone.

## Architecture

- `src/geometry.js` owns spherical placement, projection, horizon tests, plaque frames, and sphere-capacity math.
- `src/camera-behavior.js` owns the zoom-to-view-angle curve, curved zoom-to-pan-speed response, focus framing, and motion timing.
- `src/layout.js` owns canonical GEDCOM-family-aware base placement, generation assignment, direct-ancestor spine centering, and collateral-family alignment.
- `src/layout-spacing.js` owns scalable family-block spreading and hard same-row plaque clearance.
- `src/tree-view.js` owns the lineage-first visible-window policy, second-cousin collateral boundary, family-level expansion state derivation, branch boundaries, and descendant-family collapse logic.
- `src/globe-webgl.js` owns the WebGL UV sphere, atlas texture rendering, and hidden-surface handling.
- `src/atlas-map.js` owns the rendered atlas, lightweight neutral relief input, and preserved fallback assets.
- `src/scene-core.js` owns the low-level camera, projection, Canvas plaque drawing, evidence-based relationship grouping, route geometry, surface sampling, and hover mechanics.
- `src/scene.js` owns the scalable scene layer: family spacing integration, background route worker, lineage-window application, inline family branch controls, viewport-density warnings, and moving level-of-detail policy.
- `src/relationship-worker.js` performs expensive family-route planning off the UI thread.
- `src/plaque.js` owns portrait medallions, wood nameplates, and canonical plaque typography.
- `src/plaque-metal.js` owns the male/female/unspecified metal palettes.
- `src/plaque-projection.js` projects rigid plaque artwork onto each person's tangent plane.
- `src/relationships.js` derives human-readable kinship labels.
- `src/gedcom.js` normalizes alternate names and saved records for details/hover UI.
- `src/gedcom-family-parser.js` parses GEDCOM families, preserves source/citation identifiers, and resolves supported Ancestry `_APID` links.
- `src/proof-family.js` owns the established 430-person seed plus recursive descendant closure.
- `src/data.js` loads and validates the GEDCOM and attaches prototype media.
- `src/version.js` is the sole current application-version source.

## Data and storage

The app reads the supplied GEDCOM directly and validates its family graph before building the logical population. Prototype family notes remain in browser local storage; data-quality notes remain separate from ordinary family notes.

Any future Supabase objects for this app must use the `lazy_acres_ancestry_` prefix because the personal Supabase project is shared with other applications. The intended permanent media archive remains Cloudflare R2.

## Testing

GitHub Actions syntax-checks every `src/*.js` module and runs every `tests/*.test.mjs` file on canonical `main`.

Regression coverage includes:

- GEDCOM parsing and relationship authority;
- exact reproduction of the established 430-person seed population;
- independent verification that every descendant of those 430 seeds is present and unrelated supporting branches are not pulled in;
- layout of the recursively expanded population;
- lineage-first visible-window selection with a 600-person cap;
- deep direct ancestors and descendants surviving beyond the collateral cutoff;
- automatic inclusion of first and second cousins while third-cousin and more distant branches start hidden;
- incremental family-level generation expansion without recursively exposing all deeper descendants;
- one expansion control per GEDCOM family branch, including expand-to-collapse state changes;
- nested expanded-family cleanup when an ancestor branch is folded back up;
- distinct GEDCOM family blocks when parents have multiple spouse families;
- family-aware same-row spacing and non-interleaving origin-family blocks;
- direct-ancestor spine centering without shifting collateral single-child families;
- relationship-line continuity during camera motion and overview;
- near-parallel and crossing route avoidance;
- bounded descent-corridor trunk shifting;
- suppression of tiny single-child doglegs;
- adaptive spherical line sampling and zoom-dependent line thickness;
- same-family halo/stroke paint order and absence of junction nodes;
- 1.25-second hover intent;
- close-to-overview panning curves and camera angle behavior;
- plaque projection and typography;
- rendered-atlas ownership, lightweight neutral relief, and preservation of prior fallback treatments;
- deterministic Ancestry `_APID` record links;
- browser-module linkage for the canonical GEDCOM loading path.

## Hosting

The prototype publishes from canonical `main` through GitHub Pages during testing. The eventual production target is Cloudflare.

## Integrated archive

The root is the shared landing page; `family-tree.html` retains the existing atlas and `photos.html` reads Supabase. Public gallery exposes only explicitly published records with thumbnails. Allowlisted researchers can sign in and save notes; spreadsheet sync and thumbnail processing are pending.

## Protected family photos

Approved family accounts can open **Private photos** on a person’s tree profile. The app reuses the existing archive sign-in and the approved-family allowlist. It requests the metadata and bytes separately using the current session. Protected assets never enter the existing public archive catalog or its preview cache. An anonymous or unapproved account cannot read the metadata or open the image, even with its exact object path.

Before any ingest, verify the person and source, document attribution, provenance and the basis that permits copying/display, and compare the original’s SHA-256 and visible image against the existing archive and protected catalog. Restrictive source terms mean **source-link only**. Register those entries with `rights_basis = 'source_only'`, no original/thumbnail path and a stable SHA-256 photo key (hash of the source locator if original bytes may not be copied). Authorized relatives then see the credited original link on the profile, not a hosted copy. Unclear or unavailable **public** rights do not authorize public redistribution; do not attach restricted files, thumbnails, links to protected objects, or record identifiers in public assets. Use an authorized non-client upload workflow, the private `lazy_acres_ancestry_private_photos` bucket, a content-addressed `<sha256>/original.<ext>` path and optional `thumbnail.<ext>` under the same hash. Use privately cached or no-cache uploads and record the approved person IDs and evidence in the corresponding protected table; an unregistered object is not available to family viewers. Do not publish independently shareable signed URLs. Delete a withdrawn private registration immediately to revoke family reads; remove its object through the Storage API if authorized.

The family-index notice and private deep-link notice refer to protected records. This change does **not** make the pre-existing archival GEDCOM or its historic Git commits private. Those assets were already public; any change to their access or hosting is a separate decision.

Local verification: run the deterministic tests plus `tests/private-photos-rls.pg.cjs` against PGlite and `tests/private-family.browser.cjs` against a locally served checkout with synthetic fixtures. Do not add real restricted bytes or names to test fixtures.

From the family tree, choose **Sign in**. The archive form returns you to your tree view on successful password sign-in. If you request an email link, open it in the same browser and browser profile where you requested it. **Account** appears in the tree after sign-in; **Edit badges** still requires approved researcher access.
