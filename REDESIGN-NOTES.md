# CYBER DECK — Visual Layer (v1.0)

Ριζικό visual redesign του DRH Live Leaderboard (v109), **χωρίς καμία αλλαγή σε δομή ή αρχιτεκτονική**.

## Τι άλλαξε τεχνικά — 1 γραμμή

```html
<link rel="stylesheet" href="brand.css">
<link rel="stylesheet" href="cyberdeck.css">   <!-- ← μόνη προσθήκη -->
```

- **Δεν** άλλαξε το DOM (`index.html` body είναι byte-identical πλην του `<link>`).
- **Δεν** άγγιξε κανένα JS: `app.js`, `data.js`, `site-config.js`, `editor.js`, `spotlight.js`, `broadcast-motion.js` είναι ανέπαφα.
- **Δεν** αφαιρέθηκε/άλλαξε κανένα stylesheet: `styles.css`, `redesign.css`, `typography.css`, `brand.css` φορτώνονται όπως πριν· το `cyberdeck.css` απλώς υπερισχύει οπτικά.
- **Revert:** σβήσε τη μία γραμμή `<link>` → επιστρέφει ακριβώς στο προηγούμενο design.

## Η γλώσσα σχεδίασης

| Στοιχείο | Πριν | Τώρα |
|---|---|---|
| Γεωμετρία | μαλακές γωνίες, glows | 0–2px radius, κομμένη γωνία 18px (`clip-path`), hairlines |
| Επιφάνειες | gradients & σκιές | επίπεδα πάνελ: `#101017` / `#0b0b11` / `#15151e` |
| Τυπογραφία | mix μεγεθών | Archivo 900 uppercase για τίτλους, JetBrains Mono για data με `tabular-nums` |
| Χρώμα | accent διάσπαρτο | **ένα accent ανά ενότητα** μέσω `--acc` |
| Κίνηση | πολλά animations | μόνο hover/transition, `prefers-reduced-motion` σεβαστό |

### Accent ανά ενότητα
`#track-reveal` & `#timing` → cyan · `#challenges` → orange · `#championship` → fuchsia · `#battles` → emerald · `#archive` → violet · `#hall-of-fame` → yellow

## Χάρτης components

| Component | Selector | Νέο visual |
|---|---|---|
| Nav | `.top-nav` | fixed HUD μπάρα, blur, cyan hairline, mono telemetry |
| Hero | `.hero-title` | solid white + cyan «HELLAS», HUD γωνίες, scanline overlay |
| CTA | `.hero-cta` | solid cyan, slant clip, dark ink |
| RD radio | `.rd-block` | σκούρο well, αριστερό accent rail |
| Fast lap | `.fastlap` | well + κίτρινο top rule, τεράστιο mono νούμερο |
| Sections | `.section-head` | hairline top, mono kick με 22px rule, display h2 |
| Κάρτες | `.card` | flat panel, κομμένη πάνω-δεξιά γωνία |
| Podium | `.pod` | segmented blocks, P1 solid yellow bar |
| Leaderboard | `.lb-row` | hairline rows, 2px accent rail, τετράγωνο rank |
| Duels | `.duel` | well + hairline, VS σε accent block |
| Title fight | `.tf-*` | arena με pin-stripe υφή, fuchsia VS |
| Margin | `.margin-card` | inverted: κίτρινο φόντο, μαύρο 86px νούμερο |
| Paddock | `.spot-*`, `.riv-*` | 1px grid gaps αντί για κάρτες |
| Archive | `.arc-*` | violet accent, mono times |
| Hall of Fame | `.hof-*` | κίτρινο top rule, hairline columns |
| Drawer/Modal | `#drawer`, `.ob-*` | σκούρο πάνελ, slant κουμπιά |

## Έλεγχοι που έγιναν

- `cyberdeck.css` φορτώνεται τελευταίο και κερδίζει specificity (ελέγχθηκε computed style σε hero title, cards, tags, rank).
- Κανένα horizontal overflow: `scrollWidth == clientWidth` σε **1440 / 768 / 430 px**.
- Καμία αλλαγή σε JS console (καμία `ERROR` έξοδος στο probe).
- Responsive: nav telemetry κρύβεται <560px, cards μικραίνουν το κόψιμο <900px, HOF columns στοιβάζονται.
