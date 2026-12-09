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

## Sledeće faze
1. Pri svakoj budućoj promeni šeme dodati odgovarajući migracioni korak i fixture starog backup-a.
2. Razdvojiti elemente po tipu u namenske tokove editovanja, uz očuvanje postojećeg zajedničkog modela i obračuna.
3. Prednji, bočni i gornji tehnički pogled sa kotama.
4. WebGL 3D prikaz sa rotacijom i zumom.
5. Optimizacija krojenja po formatima tabli i smeru godova.
6. Troškovnik, cena rada, marža i PDF ponuda.
7. Serverski backend: FastAPI/ASP.NET Core + PostgreSQL.
8. React + TypeScript frontend i Tauri Windows paket.
