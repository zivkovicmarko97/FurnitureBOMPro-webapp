# FurnitureBOM Pro Web v1.9.9

## Ispravljen proračun zazora frontova

Za kombinaciju jednih vrata i spoljnih fioka vertikalni zazori se sada računaju ovako:

- jedan zazor između vrata i prve fioke;
- jedan zazor između svaka dva susedna fronta fioke;
- nema dodatnog zazora ispod najniže fioke;
- granični zazor između vrata i zone fioka ne oduzima se drugi put od visine vrata.

Za `N` fioka ukupan broj zazora u zoni fioka je `N`:

`visina fronta fioke = (visina zone fioka - N × 3 mm) / N`

`visina vrata = korisna visina - visina zone fioka`

Primer: korisna visina 2370 mm, zona fioka 400 mm, dve fioke:

- vrata: 1970 mm;
- svaki front fioke: `(400 - 2 × 3) / 2 = 197 mm`.

Pravilo važi za oba rasporeda:

- vrata gore + spoljne fioke dole;
- spoljne fioke gore + vrata dole.
