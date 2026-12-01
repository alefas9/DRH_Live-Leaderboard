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
