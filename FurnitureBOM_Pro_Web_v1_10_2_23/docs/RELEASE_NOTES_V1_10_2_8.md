# FurnitureBOM Pro Web v1.10.2.8

## Kritična ispravka pokretanja aplikacije
- Izolovani su PDF.js i worker globalni opsezi.
- Uklonjen je sudar minifikovanih `const` promenljivih koji je zaustavljao `app.js`.
- Ponovo rade Novi projekat i standardna inicijalizacija aplikacije.
- Potpuno offline PDF importer i dalje radi preko dvoklika na `index.html`.
- Sačuvane su funkcije v1.10.2.6: konstrukcija, projekti, materijali, teksture, BOM, CSV, PDF, 2D prikazi i jedinstvena boja frontova.
