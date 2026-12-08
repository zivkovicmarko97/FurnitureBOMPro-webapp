# FurnitureBOM Pro Web v1.9.10

## Ispravka visine frontova garderobera

Uklonjeno je dvostruko oduzimanje sokle od 30 mm pri računanju frontova garderobera.

Za garderober ukupne visine 2400 mm:

- korisna visina frontova je `2400 - 30 = 2370 mm`;
- jedno klasično spoljašnje krilo bez spoljnih fioka ima visinu 2370 mm;
- kod vrata gore i dve spoljne fioke dole, sa zonom fioka 300 mm:
  - vrata = `2370 - 300 = 2070 mm`;
  - front fioke = `(300 - 2 × 3) / 2 = 147 mm`.

Pravilo zazora iz v1.9.9 primenjuje se samo kada polje ima spoljne fioke uz spoljašnja vrata. Unutrašnje fioke iza vrata ne skraćuju vrata.
