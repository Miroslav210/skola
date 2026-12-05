# Príprava na písomky

Zoznam materiálov na učenie. Zoznam (názov, predmet, popis) je verejný, **obsah lekcií je zašifrovaný** a otvorí sa až po prihlásení menom a heslom.

## Ako to funguje

- `index.html` – zoznam, filter podľa predmetu, vyhľadávanie (kláves `/`).
- `lekcia.html?id=...` – po prihlásení dešifruje a zobrazí lekciu s obsahom vľavo.
- `admin.html` – pridávanie lekcií a používateľov (len rola `admin`).
- `data/lessons.json` – verejný zoznam lekcií a predmetov.
- `data/lessons/*.json` – zašifrované lekcie (AES-256-GCM).
- `data/users.json` – používatelia. Pre každého je v ňom kľúč od obsahu zabalený jeho heslom (PBKDF2-SHA256, 600 000 iterácií). Heslá nikde nie sú.

Dešifrovanie prebieha len v prehliadači. GitHub Pages je statický hosting, takže ide o ochranu šifrovaním, nie o prihlásenie na serveri.

## Pridanie lekcie alebo používateľa

1. Otvor `admin.html` a prihlás sa ako admin.
2. Pridaj lekciu (HTML obsah, nadpisy `h2` sa stanú obsahom vľavo) alebo používateľa.
3. Stiahni pripravené súbory a nahraj ich na GitHub do uvedených priečinkov (`data/`, `data/lessons/`). Existujúce súbory sa prepíšu.

V obsahu fungujú napr. `<details><summary>Otázka</summary><div>Odpoveď</div></details>` na samokontrolu a video cez
`<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/ID_VIDEA"></iframe></div>`.

## Dôležité o bezpečnosti

- Ochrana stojí na sile hesla. Zašifrované súbory sú verejné, takže ich môže niekto skúšať lámať offline. Používaj dlhé heslá (aspoň 10 znakov, lepšie veta).
- Odstránenie používateľa mu zruší prihlásenie, ale kto už raz mal prístup alebo má starú verziu `users.json` z histórie, pozná starý kľúč. Na úplné odobratie prístupu treba kľúč vymeniť a lekcie znova zašifrovať.
