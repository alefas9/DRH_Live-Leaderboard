# DRH Race Control — Design Method εφαρμογή (v3, πλήρης)

**Ημερομηνία:** 2026-11-28
**Στόχος:** Εφαρμογή του `DRH-Design-Method.md` 100% σε ό,τι είναι CSS/JS-ελέγξιμο.

## Αλλαγές που έγιναν

### 1. Semantic accents (§5.2 / §5.3 / §10) — `styles.css`
| Section | Πριν | Μετά |
|---|---|---|
| Track Reveal | cyan | **fuchsia** |
| Championship | cyan | **yellow** |
| Archive | cyan | **violet** |
| Hall of Fame | cyan | **yellow** |
| Challenges/Duels | orange | orange (ήδη σωστό) |
| Community/PB | emerald | emerald (ήδη σωστό) |
| Timing/Live | cyan | cyan (ήδη σωστό) |

### 2. Leaderboard labels (§6.4 / §8.5) — `app.js`
`RACE DIRECTOR` → `WEEKLY TITLE` · `FROM RIVAL` → `GAP TO PREV`

### 3. Type scale 10–11px (§6.2) — `styles.css`
125 δηλώσεις `7px/8px/9px` → `10px/10px/11px` (micro=10px, label=11px). Κανένα overflow.

### 4. Hero watermark (§8.9 media truth) — `styles.css`
Το `drh-hero-kling.mp4` είναι στην πραγματικότητα **QuickTime .MOV** (mislabeled .mp4) με baked-in **KlingAI 4.0** watermark κάτω-δεξιά. Κρύφτηκε με `transform:scale(1.22)` (το `#hero` έχει `overflow:hidden`). Επαληθεύτηκε οπτικά: το watermark δεν φαίνεται, η σύνθεση παραμένει σωστή. Σύσταση: re-render ως πραγματικό H.264 MP4 χωρίς watermark.

### 5. Ενοποίηση CSS (§4.3 / §21) — 6 αρχεία → 1
`styles.css + redesign.css + typography.css + brand.css + cyberdeck.css + race-control.css` (521KB / 3 full redesign layers) → **ένα `styles.css`** (504KB), ίδια σειρά cascade, μηδενική αλλαγή συμπεριφοράς. Το `index.html` φορτώνει πλέον **1** stylesheet.

## Επαλήθευση
- Re-render σε 1440px & 390px, vision-confirmed: fuchsia/violet/yellow accents, νέα labels, watermark κρυμμένο, σύνθεση σωστή.
- **Κανένα horizontal overflow** (bodyScrollW == viewportW σε 1440 & 390).
- **Κανένα νέο JS error** (μόνο προϋπάρχοντα 404 από ελλιπή avatars).

## Εναπομείναντα (εκτός CSS/JS ή ρητά από τον χρήστη)
- **Avatars** — θα τα προσθέσει ο χρήστης manual (4/16 υπάρχουν).
- **Γλώσσα** — κανόνας επιβεβαιωμένος: UI αγγλικά + microcopy ελληνικά (ήδη συνεπές).
- **Video** — σύσταση re-render χωρίς watermark (προσωρινά κρυμμένο με CSS).
- **Dead rules** — η εσωτερική αφαίρεση τελείως ξεπερασμένων rules (χωρίς αλλαγή computed style) παραμένει προαιρετική εργασία βελτιστοποίησης.

## Release audit — v10.4 → v10.5 (2026-12-01)

### Baseline v10.4
Chromium inline/offline audit: Progression labels effectively ~6px at 390px and ~5px at 320px; contenders column 29px/23px respectively. Hero absolute layout risked overlap. Missing lap values could become zero; old video lacked round provenance; weekly_titles-only changes could miss rendering; stale gateway could block discovery of fresher export. Release blocked under §14.6 / §16.

### v10.5 — corrective release candidate
- Hero normal-flow grid; real RD announcement visible on mobile rather than lost to a legacy hide rule; hero can extend beyond one viewport.
- Round/track-bound reveal video only; unbound legacy video fails closed. External watch link retained where valid.
- Shared lap formatter M:SS.mmm and signed gap; missing times unranked, no invented zero; missing adjacent gap remains unknown. Data envelope/known UI-field validation, timestamp-based stale fallback and rollback protection; weekly_titles dependency included. Three contenders show explicit P1–P3 gap.
- Mobile navigation, native pilot buttons, keyboard-operable tabs/dialogs with focus restoration, reduced-motion handling; Progression six pilots, responsive SVG and effective 11px labels.
- Conservative CSS cleanup: corrected stray selector syntax and merged six adjacent duplicate selector blocks. Broader cascade consolidation deferred.

### Evidence (§14.6)
55/55 automated assertions passed in Chromium, at 1440×900, 1024×768, 390×844, 320×568, with reduced motion. Inline actual local HTML/CSS/JS and local images, using real Week 8 export and embedded snapshot; network responses simulated with cloned exports and controlled timestamps. No uncaught application JS errors in tested cases. Hero content rectangles do not overlap; no document horizontal overflow; Progression effective label size 11px at both mobile widths, chart widths 350px and 280px. Keyboard menu, participation dialog, pilot drawer, tab switching and focus restoration passed. Stale gateway, titles-only update, missing lap, three contenders, invalid/rollback export and inconsistent historical points covered. See tests/release-test-results.json; reproduce with tests/release-qa.py and the Week 8 export (Python Playwright + Chromium).

### Provisional release scorecard (§16)
| Criterion | Score /2 | Evidence / limitation |
|---|---:|---|
| World | 2 | Existing DRH assets and semantic identity preserved |
| Focus | 2 | Hero content hierarchy and non-overlap tested; chart screenshots reviewed |
| Tokens | 1 | Targeted corrections; legacy cascade still requires consolidation |
| Truth | 1 | Fixture/export checks passed; actual live transport and Week 9 not verified |
| Formula | 2 | Existing section composition retained; responsive contender/progression layout corrected |
| Restraint | 1 | Reduced motion verified; full normal-motion review pending |
| Scale | 1 | Four widths tested; actual remote font and asset delivery pending |
| Continuity | 2 | Existing assets, sections and data sources retained |
| Total | **12/16** | Provisional, not certified |

**Release gate: NOT PASSED.** Live gateway/API/raw delivery, actual Week 9 round/media binding and YouTube playback, remote fonts/assets and normal-motion production browser validation remain unverified due to environment network restrictions. No claim of production-ready CTA or data correctness outside tested scenarios. Use staging only; require ≥14/16 and no independent release blocker before production. No bot/backend/gateway change. Original v10.4 preserved.

## v10.6 — targeted composition corrections
Baseline: v10.5. Hero telemetry is flush with countdown by removing the decorative HUD from grid flow; countdown caption/date spacing is 4px. Two-way title fight mirrors totals outside and portraits inside around official P1/P2 gap, with names below portraits. Three-way rendering remains separate. Rivalry portraits increased to 80px desktop / 64px compact. Title Fight portrait measurements: 96px at 1440, 71.67px at 1024, 70.19px at 390, 57.59px at 320. Existing data and app logic unchanged; artifact integration adds only a two-way presentation class. The desktop title fight expands from seven to nine grid columns to accommodate the mirrored layout; no additional cards or new effects.

Regression: 75/75 browser assertions passed (1440, 1024, 390, 320px; reduced motion; Week 8 fixture transport, not live). New assertions measure zero telemetry/countdown separation, caption/date gap, mirrored order and portrait dimensions. External asset retrieval, actual portrait image availability, ordinary-motion visual check and live gateway/YouTube playback are NOT TESTED. CSS consolidation and final §16 scorecard remain open; no production certification.

## v10.7 — Hero identity and rivalry alignment
Moved the two existing broadcast identity labels into normal flow above the hero title, removed redundant generated kicker, and grouped the timing label with the identity. Fixed rivalry grid track widths and label alignment, with stacked portrait/name columns on narrow screens. Removed the track info top border. File preview now explains why an embedded player is unavailable; HTTP preview instructions added to README. Round binding remains unchanged: fallback snapshot is Week 7 and its unbound ID matches the actual Week 8 export, so it must not be used for Week 7. 87/87 Chromium assertions passed at 1440, 1024, 390 and 320px with Week 8 fixture and reduced motion. New assertions cover brand alignment, hairline removal and rivalry column positions. No live YouTube playback or live gateway verified; production release gate remains open.

## v10.8 — conservative CSS consolidation
Baseline: v10.7, no feature or design changes. Removed one repeated declaration and 29 identical qualified rules within the same stylesheet/media parent, retaining the last occurrence and preserving other rule order. CSS 584213 → 582101 bytes. No speculative unused-selector removal, token redesign, or cross-media merge. Existing overrides remain intentionally. PostCSS parsing and Node syntax checks passed. Chromium suite rerun before and after the second cleanup: 87/87 on both, identical assertion records at 1440/1024/390/320px with reduced motion and Week 8 fixture. Screenshot comparison between these two runs: 11 of 12 pixel-identical; one small 8×9 pixel difference in desktop Progression, not established as a CSS regression. No full pixel-equivalence claim. All application JS, HTML, data, assets unchanged. No live gateway, external assets, normal-motion or YouTube verification in this run. §14.6 / §16 release gate remains open; previous provisional score not promoted. Staging only. Broader token rationalization remains deferred to avoid visual regression.

## v10.9 — canonical palette token consolidation
Baseline v10.8. Removed 20 redundant identical top-level :root declarations for canonical palette tokens (case-insensitive identical hex values; no scoped definitions or important declarations). Replaced 66 standalone opaque color declarations with existing tokens: --bg 53, --text 11, --cyan 1, --orange 1. No shorthand, gradients, typography, spacing, geometry, scope or conflicting-value tokens changed. CSS 582101 → 581938 bytes. The goal is maintainability rather than compression. Remaining legacy aliases and conflicting token values need a separately verified change; no claim of complete cascade normalization.

§14.6 evidence: PostCSS parses; baseline and candidate each pass 87/87 Chromium assertions with reduced motion and actual Week 8 export via simulated transport at 1440, 1024, 390, 320px. 11/12 screenshots identical; desktop Progression differs within a 7×9 pixel bounding box (cause not established). Additional normal-motion run passes 87/87, including computed RD pulse, verified feed pulse and hero autoplay flag at all four widths. Actual video playback not tested. App JS, HTML, data, assets, deployment configuration unchanged. Reproduce using tests/release-qa.py and tests/release-qa-motion.py with Week 8 export. Results in tests/release-test-results.json and tests/release-motion-results.json.

§16: retain previous provisional 12/16 assessment; token work is partial, and motion checks do not establish full restraint/scale or actual media delivery. NOT TESTED: live gateway, live active-round data and embedded YouTube playback, remote fonts/assets and full production interaction review. No final numerical score or production pass claimed. The user reported preview looked correct, but specific live checks were not independently verified. Production gate remains open until connected checks pass and scorecard is reassessed. No bot/backend/gateway change.

## v11 — final conservative CSS consolidation / release candidate
Baseline v10.9. Consolidated 35 superseded root custom-property declarations (only unscoped, unconditional, non-important definitions of the same property; final declaration retained at its original position), four equivalent font-family lists into existing tokens, and 359 identical declarations from the same selector and same stylesheet/conditional parent, retaining the last occurrence. Removed 22 empty CSS rules. CSS 581938 → 570247 bytes (−2.01%). No CSSOM manipulation of the stylesheet was found in the application scripts. No speculative removal of unused selectors or changes to geometry, colors, typography or application behavior. Detailed removal ledger: tests/css-consolidation-results.json. The safe consolidation pass is closed; broader structural refactoring is not part of this release candidate.

§14.6: Chromium baseline and candidate each pass 87/87 reduced-motion assertions at 1440, 1024, 390, 320px with the Week 8 fixture and simulated transport. Fixed identical export timestamp across both runs (optional DRH_QA_TIMESTAMP in test harness) eliminates the clock text difference observed in the previous comparisons. All 12 paired screenshots are pixel-identical. Candidate also passes 87/87 normal-motion assertions. All 21 local HTML media/script/stylesheet/link resource references exist; four local pilot PNGs are included, and other pilots use the existing fallback. PostCSS parsing, JavaScript syntax and ZIP integrity checked. HTML, application JS, data layer, configuration and media unchanged from v10.9. The tests do not establish full real-world browser/asset coverage.

§16: previous provisional 12/16 remains a working assessment, not a final release score. Tokens remain partial (legacy aliases and responsive overrides intentionally preserved). Actual live export, deployed remote fonts/assets and embedded YouTube playback are NOT TESTED. Attempt to access the configured gateway from the execution environment failed at DNS resolution; no claim of an outage. The prior user observation that the v10.7 Vercel Preview looked correct is not independent confirmation of specific live checks for v11. Previously deferred Archive focus and announcement ordering are not changed in this pass. Production gate remains open until actual staging checks and final scorecard establish ≥14/16 with no independent functional blocker.

## v11.1 — role-based typography and Hero spacing
Baseline v11. Restored the Fastlap accent to normal flow with 12px separation, compacted the Hero RD to a maximum 480px (responsive to available mobile width), removed auto margin from its date, and allowed header wrapping. Applied §6.2 tokens to equivalent section kickers/metadata and timing labels (11/16px), telemetry values (12/18px), RD/Intelligence notes (16/25px) and selected subheadings (20/24px). Preserved major display hierarchy and numerical focal points rather than globally resizing all type. Computed-size survey in tests/typography-audit.json (after survey precedes final Challenges specificity refinement). Existing styles outside the selected roles intentionally retained.
§14.6: 91/91 assertions in both normal and reduced motion at 1440, 1024, 390, 320px with actual Week 8 export and simulated transport. New checks verify accent positioning, separation, RD date margin, label and note sizes. Visually inspected desktop and 390px Hero with fallback fonts. External fonts/assets, live transport and YouTube playback not verified; no final score promotion or production certification. Application HTML, JS, data and assets unchanged.


## v11.2 — typography cascade consolidation
Baseline v11.1. Removed 166 superseded literal typography longhand declarations (font-size, line-height, letter-spacing, font-weight), only when the exact selector, importance and parent context match a later supported literal declaration. Chromium CSS.supports accepted all old/new values. Merged two adjacent identical media queries without changing declaration order. CSS 572821 → 567943 bytes. No broad selector removal, no new design, no application JS/HTML/data/assets changes.
§14.6: baseline and candidate 91/91 reduced-motion tests; candidate 91/91 normal-motion tests, four viewports, real Week 8 fixture with simulated transport. 11/12 screenshot pairs pixel-identical in repeated comparison; desktop Progression RD column has raster differences, cause not established. Separate computed comparison of 1218 DOM elements at that view found identical element rectangles, font-size, line-height, letter-spacing, font-weight, opacity, transform and color. No claim of complete pixel equivalence. See tests/css-consolidation-v11.2.json. Live gateway, remote fonts/assets and YouTube NOT TESTED. Previous provisional 12/16 remains unchanged; §16 production gate not passed.

## v11.3 — preserve typography during consolidation
Baseline v11.2. Compared computed typography on the same DOM using v11.1, v11.2 and v11.3 CSS: 33 scenarios (11 widths from 320 to 1920px × weekly, season, progression), 30,107 element observations per stylesheet. Compared direct text-bearing elements, form controls and generated pseudo-element content for font-size, family, weight, style, line-height, letter-spacing, numeric variant, transform and whitespace. No v11.1→v11.2 differences found in this scope. Preserved v11.2 cleanup. In v11.3 merged three adjacent equivalent media pairs and one adjacent identical-selector pair while preserving all declaration order. The only detected computed typography change is the intentional Hero identity size increase from clamp(12px,1.15vw,16px) to clamp(14px,1.5vw,20px). All other measured typography matches v11.1. CSS 567943 → 567817 bytes. No other design or application changes.
§14.6: 91/91 reduced-motion and 91/91 normal-motion Chromium assertions passed at 1440, 1024, 390, 320px with real Week 8 export via simulated transport. Hero brand measured 20, 15.36, 14 and 14px; aligned with hero title and 24/24/20/20px separation respectively. Desktop and mobile inspected with fallback fonts. Report: tests/css-consolidation-v11.3.json. CSS parses, app syntax valid. Live gateway, actual deployed fonts and external media NOT TESTED. Prior provisional 12/16 remains, no production pass.


## v11.4 — Design Method typography role mapping
Baseline v11.3. Source: supplied DRH-Design-Method-v1.2.md, §§6.1–6.5 (not the older rem scale). Removed 24 superseded definitions and established canonical role size/line-height tokens, font stack aliases and tracking tokens. Body uses the permitted 14/22px desktop and 13/20px at <=480px. The Hero identity is Label 11/16px; the v11.3 discretionary increase is reversed. Section titles use the Section token; Hero statement uses Hero, primary numerical values use Stat, secondary data uses Small/Body/H3 as mapped. 290 selector entries in tests/typography-role-map-v11.4.json; entries include specificity fixes and may overlap. The mapping is a semantic interpretation of §6, not an additional type scale. Existing layout is retained except for wrapping and narrow-screen Title Fight identity spanning the two contender columns; points/portraits/gap order preserved. Legacy typography rules remain in the stylesheet; do not assume all legacy declarations are removed.

Local Chromium validation: 91/91 reduced motion and 91/91 normal motion, at 1440/1024/390/320px, actual Week 8 fixture via simulated fetch transport. Additional text-bearing DOM audit across 20 viewport/state combinations (weekly, season, progression, drawer, onboarding): 7,128 observations, all matched directly or inherited from a mapped selector; zero size/line-height deviations and zero direct weight deviations under this test. Audit excludes SVG, canvas, pseudo-elements, invisible text, unvisited states and external fonts; the separate regression suite measures SVG progression labels. Family, tracking and weight declarations are assigned in CSS but the audit does not independently verify every inherited family, tracking or weight. This does not certify every possible dynamic export or actual deployed fonts. Tests and audit JSON included. HTML, application JS, data and assets unchanged. No new design tokens outside permitted scale.

§14.6 / §16: no production certification. Previous provisional 12/16 remains pending full live review, external font/media verification and unvisited states.


## v11.5 — restore section display hierarchy / hairline cleanup
Baseline v11.4. At the user's explicit request, measured and restored the exact v11.3 responsive font-size formulas for the principal Track Reveal, Official Challenges, Championship, Race Archive and Hall of Fame openers, plus Official Classification on wide desktop (>=1181px). These are scoped `--fs-opener-display` aliases, not changes to the canonical §6.2 Section scale; they are requested display-size exceptions to that scale. Existing §6.3 display leading and tracking tokens are used. Smaller-screen Timing retains its v11.4 Section role because the v11.3 heading was a compact label/hidden there. All other font-role mappings remain unchanged. Allow wrapping on narrow viewports to prevent clipping.

Hairlines: the measured v11.3 and v11.4 active border/pseudo-line inventories were identical at the five sampled widths. Removed redundant bottom rules of the Track Reveal and Timing headers, Official Challenges opener and official-duel/paddock subheads, and the Challenges kicker pseudo-line. Reinforced previously documented no-line rules for SIMRUSH / OFFICIAL TRACK, Breakthrough RD, and horizontal Hall of Fame separators; removed the duplicate Archive index/browser boundary at <=1100px. Preserved section and media-band boundaries, data dividers, existing approved RD/Hero accents, control borders and keyboard focus indicators. The retained lines reflect the documented rules and functional purpose; no separate exhaustive user-approved whitelist was available.

Local QA: 91/91 normal-motion and 91/91 reduced-motion Chromium assertions passed at 1440, 1024, 390, 320px with the actual Week 8 export and simulated transport. Additional computed heading and border/pseudo-line comparison at 1440, 1024, 768, 390, 320px: restored sizes match v11.3; no horizontal document overflow; 7/8/8/9/9 line sources removed, zero new sources and no change to remaining measured border declarations. See tests/section-display-hairlines-v11.5.json. Real deployed fonts, unvisited states, live gateway and YouTube playback are not verified. Prior provisional 12/16 is not promoted, production gate remains open. HTML, JS, data, config and media unchanged from v11.4.


## v11.6 — YOUR MOVE CTA title
Restored only `.band-title` font-size to the measured v11.3 responsive scale using a scoped CTA alias; retained v11.4 family, weight, tracking and leading. User-requested size restoration, not a new global scale. Static Chromium comparison at nine widths confirms exact prior CTA font sizes, inherited emphasis size, no CTA horizontal text overflow and unchanged other heading sizes. Full dynamic regression, live fonts and deployment not tested in this pass.
