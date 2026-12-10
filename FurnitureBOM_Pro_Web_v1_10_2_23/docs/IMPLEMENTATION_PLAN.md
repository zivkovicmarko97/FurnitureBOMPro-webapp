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
- Troškovnik obračunava materijal prema celim pločama iz optimizovanog plana, raspoređuje cenu otpada po površini delova i prikazuje obrezivanje, kupljenu površinu i otpad po materijalu; nepotpun plan krojenja i nepoznate cene blokiraju konačnu ponudu.
- Projektna ponuda čuva podatke kupca, opcioni rad po satima × satnici, ručno unetu maržu i PDV stopu; može da se štampa kao ponuda sa prodajnom cenom po elementu i ukupnim iznosom.
- Troškovnik još ne uključuje kant traku ni potrošni materijal; ove stavke se prikazuju kao ograničenje ponude.
- Optimizacija krojenja po materijalu koristi guillotine raspored, standardne formate ploča, podesivu širinu reza i obrezivanje ivica po materijalu (početno 0 mm); poravnava duže ose delova sa smerom godova i dužom stranom ploče, prikazuje trim zone, otpad i delove koji ne staju. Trošak celih ploča i otpada uključen je u troškovnik, a nepotpun raspored sprečava konačnu ponudu.

## Sledeće faze
1. Pri svakoj budućoj promeni šeme dodati odgovarajući migracioni korak i fixture starog backup-a.
2. Tokovi editovanja po tipu za garderober, komodu i kuhinjske elemente su završeni; dalje izmene čuvaju zajednički model i obračun.
3. Proveriti rezultate obrezivanja i obračuna celih ploča na proizvodnim projektima i prikupiti povratne informacije o trim dodatku, formatima i raspodeli otpada; zatim razmotriti obračun kant trake i potrošnog materijala.
4. Serverski backend: početna FastAPI/PostgreSQL implementacija sa Alembic migracijom, email/lozinka autentikacijom, Microsoft OIDC konfiguracijom, radnim prostorima, pozivnicama/ulogama i revision-guarded API-jem je implementirana. Produkciona konfiguracija i API testovi su dodati.
5. Frontend cloud integracija je implementirana kao ručni, eksplicitni prenos: email/lozinka i opcioni Microsoft login, izbor prostora, pozivnice i uloge, upload lokalnih podataka i uvoz cloud snapshot-a. Kreiranje naloga ne šalje lokalne podatke; zamena cloud baze zahteva prethodni download backupa, a zamena lokalne baze potvrdu i rollback snapshot. Upisi koriste revision guard; konflikti se ne spajaju niti prepisuju automatski. Browser regresioni testovi sa mock API-jem pokrivaju registraciju bez slanja lokalnih podataka, upload potvrdu, backup i frazu PREPIŠI, uvoz i povratak lokalne kopije, kao i revision conflict. Test za uvoz i povratak koristi stvarni IndexedDB tok u namenskoj, nasumičnoj testnoj bazi koja se briše po završetku. Testovi se pokreću preko `index.html?run-regression-tests=1`. Kontinuirana sinhronizacija i automatsko spajanje ostaju neurađeni.
6. Pre javnog puštanja: postaviti PostgreSQL/SMTP/Microsoft Entra ID, TLS i odgovarajući hosting; zatim proveriti migracije i OIDC callback u ciljnom okruženju.
7. React + TypeScript frontend i Tauri Windows paket.
