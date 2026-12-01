# DRH — SUPERGRAPHICS SYSTEM (LOCKED v1.0)

**Ημερομηνία κλειδώματος:** 2026-11-30
**Κατάσταση:** ΚΛΕΙΔΩΜΕΝΟ — τα assets κατασκευάζονται στη Φάση 2
**Σχέση με μέθοδο:** συμπλήρωμα του `DRH-Design-Method.md` (§7.6 Υφή, §7.7 Open Canvas)

---

## 1. Αρχή

> **Δεν προσθέτουμε διακόσμηση πάνω στο περιεχόμενο. Σχεδιάζουμε τον χώρο γύρω από το περιεχόμενο.**

Το supergraphic είναι **αρχιτεκτονικό στοιχείο του χώρου**, όχι illustration. Δεν «στολίζει» το
περιεχόμενο· δηλώνει την ταυτότητα της ενότητας μέσα από το κενό της.

**Χαρακτήρας:** μεγάλα, μονόχρωμα, στατικά σύμβολα · πολύ χαμηλή αντίθεση · μερικό crop στα όρια
της section.

---

## 2. Κατανομή ανά section (LOCKED)

**Κανόνας εφαρμογής:** ένα graphic ανά **section του DOM** — όχι ανά υπο-ενότητα.
Η τοποθέτηση είναι **ενδεικτική**, όχι απόλυτη· μπορεί να αλλάξει ανά σύνθεση.

| Section (DOM) | Supergraphic | Χαρακτήρας | Τοποθέτηση (ενδεικτική) |
|---|---|---|---|
| `#hero` | **Κανένα** | Προστατεύουμε το cinematic asset | — |
| (Live Telemetry strip, εντός hero) | **Κανένα** | Καθαρή πληροφορία | — |
| `#event-countdown` | **Κανένα** | — | — |
| `#track-reveal` | **Gate** | Edge bleed | κόβεται / βγαίνει στην άκρη |
| `#timing` (Live Timing) | **Timing** | Διακριτικό, περιφερειακό | μικρή κλίμακα, άκρη/γωνία |
| `#challenges` (duels + paddock) | **Rivalry** *(ή Identity — 1 επιλογή)* | Fragment / ασύμμετρο | εκτός κέντρου, περιφερειακό |
| `#championship` | **Summit** | Monumental | μεγάλη κλίμακα, πίσω από τον τίτλο |
| `#archive` (Race Archive) | **Κανένα** | Καθαρή τεκμηρίωση | — |
| `#hall-of-fame` | **Κανένα** | — | — |
| band · footer · drawer · modal | **Κανένα** | — | — |

> **Σημείωση:** `Breakthrough`, `Rivalries`, `Paddock` **δεν** έχουν ξεχωριστό slot —
> είναι υπο-ενότητες μέσα στο `#challenges` και διαχειρίζονται **συνολικά** με ένα graphic.

---

## 3. Κανόνες (LOCKED — μη διαπραγματεύσιμοι)

1. **Μέγιστο ένα supergraphic ανά section.**
2. **Ποτέ μέσα σε μεμονωμένη κάρτα.**
3. **Σταθερό πάχος γραμμών** (ίδιο stroke σε όλα τα assets).
4. **Solid monochrome, opacity 5% ως βάση** (επιτρεπτό εύρος 4–6%, ποτέ >8%).
5. **Διαφορετική κλίμακα και τοποθέτηση** ανάλογα με τη σύνθεση.
6. **Καμία κίνηση, glow, gradient ή interaction.**
7. **Καμία πρόσθετη απόσταση για χάρη του supergraphic.**

### Απαγορεύεται ρητά
- Δεύτερο γραφικό στην ίδια section.
- Γραφικό μέσα σε card / panel / drawer / modal.
- Gradient, glow, blur, texture, grain, animation, parallax.
- Οποιαδήποτε αλλαγή σε layout, ύψος, spacing, δεδομένα ή interactions.
- Τοποθέτηση πάνω από κείμενο ή πάνω από media (πρέπει να μένει ΠΙΣΩ).
- Χρώμα πέραν του monochrome (ένα χρώμα ή λευκό, με opacity).

---

## 4. Τεχνική αρχιτεκτονική (συμβόλαιο υλοποίησης)

Τα supergraphics είναι **ανεξάρτητα SVG assets** στο **background layer** του section.

```html
<section id="championship">
  <div class="sg-slot" aria-hidden="true" data-sg="summit">
    <svg class="sg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
      <!-- το asset -->
    </svg>
  </div>
  <!-- το πραγματικό περιεχόμενο παραμένει ως έχει -->
</section>
```

```css
/* Layer: πίσω από το περιεχόμενο, μηδενική επίδραση στο layout */
.section-with-sg{ position: relative; isolation: isolate; }
.sg-slot{
  position: absolute; inset: 0;
  overflow: hidden;            /* crop στα όρια της section */
  pointer-events: none;        /* ποτέ interaction */
  z-index: 0;                  /* πίσω από το περιεχόμενο */
  user-select: none;
}
.sg-slot > .sg{ position:absolute; display:block; }
/* το περιεχόμενο της section κάθεται από πάνω */
.sg-slot ~ *{ position: relative; z-index: 1; }

/* Βάση: monochrome, 5% */
.sg{ color:#fff; opacity:.05; fill:none; stroke:currentColor;
     stroke-width:2; vector-effect:non-scaling-stroke; }
```

**Εγγυήσεις:**
- `position:absolute` + `inset:0` → **δεν καταλαμβάνει χώρο** στο flow (κανένα ύψος, κανένα gap).
- `pointer-events:none` → **καμία** αλληλεπίδραση (hover/click/focus).
- `aria-hidden="true"` → αόρατο σε assistive tech.
- `z-index:0` + `isolation:isolate` → **ποτέ** πάνω από περιεχόμενο.
- `overflow:hidden` → το crop γίνεται από τα όρια της section, όχι από το asset.
- `vector-effect:non-scaling-stroke` → **σταθερό πάχος γραμμής** ανεξαρτήτως κλίμακας (Κανόνας 3).

**Mobile:**
```css
@media(max-width:820px){
  .sg-slot{ opacity:.8 }              /* προαιρετικά πιο αχνό */
  .sg-slot[data-sg="summit"],
  .sg-slot[data-sg="timing"]{ display:none }   /* ή αλλαγή θέσης/κλίμακας */
}
```
Επιτρέπεται: αλλαγή θέσης, αλλαγή κλίμακας, πλήρης αφαίρεση. Δεν επιτρέπεται: αλλαγή της αρχιτεκτονικής.

---

## 5. Naming & παράδοση assets (Φάση 2)

```
sg-{name}.svg          π.χ. sg-summit.svg, sg-gate.svg, sg-rivalry.svg,
                            sg-identity.svg, sg-breakthrough.svg, sg-timing.svg
```

Κάθε asset:
- `viewBox` ορισμένο, χωρίς πλάτος/ύψος attributes (κλιμακώνεται ελεύθερα).
- Γραμμές με `stroke="currentColor"`, `fill="none"`, `stroke-width` ενιαίο.
- **Χωρίς** `<style>`, filters, gradients, ή embedded fonts.
- Ένα επίπεδο σχεδίασης (single path group) όπου γίνεται.
- Μέγιστο ~12KB minified.

---

## 6. Έλεγχοι αποδοχής (πριν μπει κάθε asset)

| # | Έλεγχος | Τρόπος |
|---|---|---|
| 1 | Μηδενική επίδραση στο layout | `scrollHeight` & θέσεις sections **ίδια** πριν/μετά |
| 2 | Κανένα overflow | `scrollWidth == clientWidth` σε 1440/1253/390 |
| 3 | Πίσω από το περιεχόμενο | κανένα κείμενο κάτω από το 5% γραφικό |
| 4 | Ένα ανά section | μέτρημα `.sg-slot` ανά section ≤ 1 |
| 5 | Σταθερό πάχος | zoom in/out, stroke αμετάβλητο |
| 6 | Χωρίς interaction | click/hover/focus στο γραφικό = no-op |
| 7 | Mobile | αλλαγή θέσης/κλίμακας ή αφαίρεση, χωρίς σπάσιμο |
| 8 | A11y | `aria-hidden="true"`, δεν εμφανίζεται σε screen reader |

---

## 7. Αποφάσεις (κλειδωμένες)

1. **Ένα graphic ανά section** — όχι ανά υπο-ενότητα. Το Paddock διαχειρίζεται συνολικά
   με το `#challenges`. Τα `Breakthrough` / `Rivalries` δεν παίρνουν δικό τους slot.
2. **Hall of Fame:** κανένα graphic (σκόπιμα).
3. **Event countdown / CTA band / Footer / Drawer / Modal:** κανένα.
4. **Η τοποθέτηση είναι ενδεικτική** — αλλάζει ανά σύνθεση χωρίς νέο κανόνα.

### Μία εκκρεμότητα
Το `#challenges` είναι **ένα** section στο DOM, οπότε παίρνει **ένα** graphic:
`Rivalry` (θεματική duels/rivalries) **ή** `Identity` (θεματική community paddock);
→ προτεινόμενο: **`Rivalry`** (είναι ο τίτλος της ενότητας: OFFICIAL CHALLENGES).
