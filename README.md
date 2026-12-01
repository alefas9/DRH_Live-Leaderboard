# Εικόνες πιλότων (manual)

Βάλε εδώ μια εικόνα ανά πιλότο. Θα εμφανίζεται μεγάλη και κεντραρισμένη
στην κορυφή του drawer (προφίλ) του.

## Ονομασία αρχείου

`<callsign>.png` — ακριβώς όπως γράφεται το όνομα στο leaderboard,
με κεφαλαία/πεζά όπως είναι. Παραδείγματα:

- `TettixPro.png`
- `DedalosFPV.png`
- `anthunder.png`

Αν κάποιος πιλότος δεν έχει εικόνα, εμφανίζονται αυτόματα τα αρχικά του
(όπως παλιά) — δεν σπάει τίποτα.

## Τεχνικά

- Τύπος: PNG (ή μετονόμασέ το — ο browser κρίνει από το περιεχόμενο,
  αλλά κράτα .png για συνέπεια)
- Τετράγωνη ή οριζόντια εικόνα — κόβεται αυτόματα (object-fit: cover)
- Προτεινόμενο μέγεθος: 400×400 ή μεγαλύτερο
- Μετά από κάθε προσθήκη: commit + push, και το Vercel το σερβίρει αμέσως

## Local Track Reveal preview
Open the extracted site via HTTP, not by double-clicking index.html:

```sh
python -m http.server 8000
```

Then visit http://localhost:8000. The official YouTube link remains available when the export identifies a video for the current round. A file:// preview intentionally uses the external link because YouTube can reject missing HTTP referrer information. The embedded fallback snapshot is Week 7 and its unbound video ID is not eligible. Live data access and YouTube embed permission are still required.

## v11 — Vercel release candidate
The CSS consolidation is complete for this release. No changes to application JS, bot, gateway, data or assets from v10.9. See DESIGN-METHOD-APPLIED.md and tests/css-consolidation-results.json for evidence.

Before merging into the production branch, test the actual Vercel Preview (not file://):
- Check the active round and track against the current bot export, including timestamps and the feed status. Confirm an automatic refresh and correct RD/Intelligence priority.
- Play the official Track Reveal video in the embedded player; confirm the correct round and the external watch link. If the bot has not published a round-bound video, standby is intentional; do not certify playback from that state.
- Check desktop/mobile, external fonts/images, normal/reduced motion, navigation and CTAs, and review the browser console. Use the Design Method §14.6/§16 scorecard. No production merge until the required checks pass and the score is at least 14/16.

The local QA uses simulated Week 8 export transport, not production network traffic. Optional DRH_QA_TIMESTAMP sets the fixture export timestamp for repeatable screenshot comparison (use a recent UTC ISO timestamp).
