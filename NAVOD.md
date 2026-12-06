# Príprava na písomky

Zoznam materiálov na učenie. Zoznam (názov, predmet, popis) je verejný, **obsah lekcií je zašifrovaný** a otvorí sa až po prihlásení menom a heslom.

## Ako to funguje

- `index.html` – zoznam, filter podľa predmetu, vyhľadávanie (kláves `/`), svetlý a tmavý režim.
- `lekcia.html?id=...` – po prihlásení dešifruje lekciu. **Každý nadpis `h2` je jedna obrazovka**, vľavo je obsah, dole Späť a Ďalej (aj šípky na klávesnici). Prehľad ukazuje dlaždice a najlepší výsledok testu.
- `admin.html` – správa používateľov a ručné pridanie lekcie (len rola `admin`).
- `data/lessons.json` – verejný zoznam lekcií a predmetov.
- `data/lessons/*.json` – zašifrované lekcie (AES-256-GCM).
- `data/users.json` – používatelia. Pre každého je v ňom kľúč od obsahu zabalený jeho heslom (PBKDF2-SHA256, 600 000 iterácií). Heslá nikde nie sú.
- `tools/` – nástroje na pridávanie obsahu (pozri nižšie).

Dešifrovanie prebieha len v prehliadači. GitHub Pages je statický hosting, takže ide o ochranu šifrovaním, nie o prihlásenie na serveri.

## Pridanie lekcie (Claude alebo admin v termináli)

Heslo sa dáva len cez premenné prostredia, nikdy do súborov.

```bash
export SKOLA_USER=claude SKOLA_PASS='...'
node tools/pull.mjs        # dešifruje existujúce lekcie do src/ (src/ je v .gitignore)
# uprav alebo pridaj src/<id>.html
node tools/publish.mjs     # zašifruje len zmenené lekcie a upraví data/lessons.json
node tools/adduser.mjs jaro user   # nový používateľ (heslo sa vygeneruje)
git add -A && git commit && git push
```

Prvý riadok každého `src/<id>.html` je metaúdaj:
`<!--meta {"id":"ccna3-modul-12","title":"...","subject":"siete","date":null,"kind":"Poznámky","tag":"CCNA 3","desc":"..."} -->`
(nový predmet: pridaj `"newSubject":{"name":"Ekonomika","color":"#e8b04a"}`).

## Obsah lekcie

Bežné HTML (`h2`, `h3`, `p`, `ul`, `table`, `code`, `pre`, `blockquote`, `.callout`, `<details><summary>…</summary><div>…</div></details>`). Špeciálne bloky:

**Test** (jedna správna odpoveď, `data-correct` je poradie správnej možnosti od 1):
```html
<h2>Test</h2>
<div class="quiz">
  <div class="q" data-correct="2"><p>Otázka?</p><ol><li>A</li><li>B</li></ol><div class="why">Vysvetlenie.</div></div>
</div>
```

**Video z YouTube** (11-znakové ID, čas kapitoly v sekundách alebo `m:ss`). Odkaz je len v zašifrovanom texte, video nahraj ako *neverejné*:
```html
<h2>Video</h2>
<div class="video-block" data-yt="ABCDEFGHIJK" data-title="Názov videa">
  <ol><li data-t="0">Úvod</li><li data-t="125">Téma</li></ol>
</div>
```

## Dôležité o bezpečnosti

- Ochrana stojí na sile hesla. Zašifrované súbory sú verejné, takže ich môže niekto skúšať lámať offline. Používaj dlhé heslá (aspoň 10 znakov, lepšie veta).
- Neverejné YouTube video vidí každý, kto pozná odkaz. Odkaz je v zašifrovanej lekcii, ale kto sa prihlási, môže ho zdieľať.
- Odstránenie používateľa mu zruší prihlásenie, ale kto už raz mal prístup alebo má starú verziu `users.json` z histórie, pozná starý kľúč. Na úplné odobratie prístupu treba kľúč vymeniť a lekcie znova zašifrovať.

## Kurzy a vlastné videá

- `data/courses.json` definuje kurz (napr. CCNA 3) a jeho moduly. Lekcia patrí do kurzu cez meta polia `course`, `module`, `features`. Kurz sa otvára na `kurz.html?id=<id>`.
- Video uložené na stránke: `<div class="video-block" data-file="nazov" data-title="...">` s kapitolami `<li data-t="0:10">`. Súbor vytvoríš `node tools/video.mjs video.mp4 nazov` (zašifruje sa do `data/videos/nazov.bin`).
