# Plan implementacije FurnitureBOM Pro

## Implementirano
- Projekti, arhiva, vraćanje, brisanje i pretraga.
- Materijali sa debljinom, dobavljačem i cenom.
- Garderober, komoda i kuhinjski elementi.
- Krojna lista, kantovanje, okovi, BOM i površina.
- Proporcionalni 2D prikaz iz stvarnih dimenzija.
- CSV/Excel i PDF/štampa.
- Ispravna formula standardnih vrata.
- Eksplicitno kantovanje gornje kratke ivice bočne stranice.
- Verzijski JSON backup/restore sa pregledom, prenosivim teksturama, podešavanjima i lokalnom rollback kopijom; podržan je legacy raw DB format.
- Šema baze v1 i migracija starih neversionisanih podataka; nepoznata novija šema se čuva netaknuta i otvara read-only oporavak preko backupa.
- Unapređen editor elemenata sa grupisanim sekcijama, uslovnim kontrolama, očuvanjem skrivenih vrednosti, validacijom uživo, 2D pregledom i automatskim nacrtom.
- Komoda pilot za editor po tipu: namenski nazivi i relevantne kontrole, uz očuvane skrivene vrednosti i postojeći model obračuna po poljima.
- Garderober pilot za editor po tipu: vidljiv izbor konstrukcije vrata i obračun uvučenih zazora kroz isti model polja.
- Donji kuhinjski pilot za editor po tipu: jasne ukupne dimenzije, prikaz konstrukcije radne ploče/stopica i validacija minimalne završne visine.
- Gornji kuhinjski pilot za editor po tipu: objašnjenje spoljnih mera i zidnog veznika, uz vidljivu konfiguraciju podiznih frontova i amortizera.

## Sledeće faze
1. Pri svakoj budućoj promeni šeme dodati odgovarajući migracioni korak i fixture starog backup-a.
2. Tokovi editovanja po tipu za garderober, komodu i kuhinjske elemente su završeni; dalje izmene čuvaju zajednički model i obračun.
3. Prednji, bočni i gornji tehnički pogled sa kotama.
4. WebGL 3D prikaz sa rotacijom i zumom.
5. Optimizacija krojenja po formatima tabli i smeru godova.
6. Troškovnik, cena rada, marža i PDF ponuda.
7. Serverski backend: FastAPI/ASP.NET Core + PostgreSQL.
8. React + TypeScript frontend i Tauri Windows paket.
