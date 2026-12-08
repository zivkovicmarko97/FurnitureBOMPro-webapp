# FurnitureBOM Pro Web v1.9.14

## Uvučeni frontovi fioka
- Dodata opcija `Uvučeni frontovi — unutar korpusa` za svako polje sa spoljnim fiokama.
- Uvučeni frontovi fioka koriste ukupan horizontalni zazor 4 mm.
- Uvučeni frontovi fioka koriste vertikalni zazor 4 mm.
- Opcija utiče samo na vidljive spoljne frontove; unutrašnje fioke iza vrata ostaju nepromenjene.

## Proračun
Širina uvučenog fronta fioke:
`svetla širina polja - 4 mm`.

Za N uvučenih frontova u zadatoj zoni:
`visina fronta = (visina zone - N × 4 mm) / N`.

Kod dve fioke, 4 mm predstavlja granični zazor prema vratima i 4 mm između frontova. Nema dodatnog zazora ispod najniže fioke. Kod polja samo sa fiokama, ukupan spoljni zazor je 2 mm gore + 2 mm dole, uz 4 mm između susednih frontova.

## Izveštaji i crteži
- Krojna lista koristi naziv `Uvučeni front fioke N - polje N`.
- BOM, CSV, PDF, materijal pojedinačnog fronta i kantovanje koriste stvarne mere.
- 2D i uporedni prikaz označavaju uvučene frontove isprekidanom linijom.
