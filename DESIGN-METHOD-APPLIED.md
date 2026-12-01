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
