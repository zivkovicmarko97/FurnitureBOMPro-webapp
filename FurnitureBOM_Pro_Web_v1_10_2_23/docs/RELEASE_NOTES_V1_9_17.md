# FurnitureBOM Pro Web v1.9.17

## Šest luftova kod uvučenih vrata i tri uvučene fioke
Terminološka ispravka: spoljne granice su donja i gornja horizontalna ploča korpusa. Između vrata i fioka nalazi se horizontalna pregrada polja.

Kod tri uvučene fioke dole i uvučenih vrata gore računaju se 6 luftova po 4 mm:
1. donja horizontalna ploča / donja fioka;
2. donja / srednja fioka;
3. srednja / gornja fioka;
4. gornja fioka / horizontalna pregrada polja;
5. horizontalna pregrada polja / vrata;
6. vrata / gornja horizontalna ploča.

Za svetli otvor 2334 mm, donju zonu 650 mm i pregradu 18 mm:
- tri fronta fioka: `(650 - 4 × 4) / 3 = 211,3 mm`;
- otvor vrata: `2334 - 650 - 18 = 1666 mm`;
- front vrata: `1666 - 2 × 4 = 1658 mm`.

Kontrola: `4 + 211,333 + 4 + 211,333 + 4 + 211,333 + 4 + 18 + 4 + 1658 + 4 = 2334 mm`.
