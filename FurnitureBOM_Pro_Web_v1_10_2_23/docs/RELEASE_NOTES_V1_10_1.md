# FurnitureBOM Pro Web v1.10.1

## v1.10.0: realna osnovna boja
- Svaki materijal ima osnovnu boju.
- Boja se prikazuje na korpusu, vratima i pojedinačnim frontovima fioka.
- Dekorativni front sa posebnim materijalom koristi sopstvenu boju.

## v1.10.1: lokalna tekstura
- Materijalu se može dodati JPG, PNG ili WebP tekstura.
- Tekstura se čuva lokalno u IndexedDB, odvojeno od projekta i localStorage podataka.
- Teksture se keširaju kao Image objekti radi brzog Canvas 2D crtanja.
- Uporedni prikaz koristi teksturu korpusa levo i stvarne teksture pojedinačnih frontova desno.
- PDF koristi keširane teksture iz istog Canvas prikaza.
- Ako tekstura nije dostupna, koristi se osnovna boja.

## Metapodaci kataloga
Materijal sada čuva proizvođača, šifru dekora/površine, smer teksture i skalu. Time je pripremljen za kasniji uvoz zvaničnih kataloških paketa.
