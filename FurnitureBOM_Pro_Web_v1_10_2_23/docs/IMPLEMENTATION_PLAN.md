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
- Tehnički list sa prednjim, bočnim i gornjim pogledom, kotama ukupnih mera i dimenzionim rasporedom otvora, polica i krojnih delova.
- Koordinate rupa i montaže unose se po elementu u ortogonalnom koordinatnom sistemu; prečnik i dubina mogu se povezati sa opcionim metapodacima artikla okova.
- Tehnički raspored i navedeni metapodaci uključeni su u ekran i PDF/štampu; nedostajuće pozicije i mere se ne podrazumevaju.
- Osnovni WebGL 3D pregled koristi postojeće mere, polja, pregrade, police i soklu; model se rotira prevlačenjem i zumira točkićem miša. Frontovi su opcioni, a prikaz ne pretpostavlja nepoznate spojeve ili montažni okov.
- Troškovnik prikazuje poznate troškove materijala po površini delova i izabranih okova po njihovim jedinicama; nepoznate cene se označavaju i blokiraju konačnu ponudu umesto da se računaju kao nula.
- Projektna ponuda čuva podatke kupca, opcioni rad po satima × satnici, ručno unetu maržu i PDV stopu; može da se štampa kao ponuda sa prodajnom cenom po elementu i ukupnim iznosom.
- Troškovnik ne uključuje otpad/optimizaciju krojenja, kant traku ni potrošni materijal; ove stavke nisu obračunate i prikazuju se kao ograničenje ponude.

## Sledeće faze
1. Pri svakoj budućoj promeni šeme dodati odgovarajući migracioni korak i fixture starog backup-a.
2. Tokovi editovanja po tipu za garderober, komodu i kuhinjske elemente su završeni; dalje izmene čuvaju zajednički model i obračun.
3. Optimizacija krojenja po formatima tabli i smeru godova — NIJE URAĐENO; preskočeno za sada i ostaje na čekanju.
4. Serverski backend: početna FastAPI/PostgreSQL implementacija sa Alembic migracijom, email/lozinka autentikacijom, Microsoft OIDC konfiguracijom, radnim prostorima, pozivnicama/ulogama i revision-guarded API-jem je implementirana. Produkciona konfiguracija i API testovi su dodati.
5. Frontend cloud integracija je implementirana kao ručni, eksplicitni prenos: email/lozinka i opcioni Microsoft login, izbor prostora, pozivnice i uloge, upload lokalnih podataka i uvoz cloud snapshot-a. Kreiranje naloga ne šalje lokalne podatke; zamena cloud baze zahteva prethodni download backupa, a zamena lokalne baze potvrdu i rollback snapshot. Upisi koriste revision guard; konflikti se ne spajaju niti prepisuju automatski. Kontinuirana sinhronizacija, automatsko spajanje i UI testovi u pregledaču ostaju neurađeni.
6. Pre javnog puštanja: postaviti PostgreSQL/SMTP/Microsoft Entra ID, TLS i odgovarajući hosting; zatim proveriti migracije i OIDC callback u ciljnom okruženju.
7. React + TypeScript frontend i Tauri Windows paket.
