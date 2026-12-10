FURNITUREBOM PRO WEB v1.1

Pokretanje:
1. Raspakujte ZIP.
2. Dvaput kliknite START_FurnitureBOM.bat ili index.html.
3. Nije potrebna instalacija Pythona ili Node.js-a.

Podaci se čuvaju lokalno u browseru.

SERVERSKI BACKEND (opciono, u izradi):
- FastAPI/PostgreSQL osnova nalazi se u folderu backend.
- Uputstvo za lokalno pokretanje, konfiguraciju i testove: backend/README.md.
- Postojeći lokalni podaci se ne sinhronizuju automatski; cloud prijava i sinhronizacija još nisu povezane sa interfejsom.

VAŽNE ISPRAVKE v1.1:
- Bočna stranica 2400 x 600 ima kantovanje Prednja (2400) i Gornja (600), ABS 2 mm.
- Standardna vrata: (ukupna širina ormara - 3 mm između svakih vrata) / broj vrata.
- Primer 1200 mm i 2 vrata: (1200 - 3) / 2 = 598.5 mm.


NOVO U v1.2:
- Vidljive ručke u 2D prikazu za vrata i fioke.
- Automatski obračun ručki u okovima.
- Detaljniji 2D prikaz korpusa, ploča, pregrada i polica.
- Automatsko preuzimanje podataka iz v1.1.


NOVO U v1.3:
- Odvojeni prikaz unutrašnjosti.
- Odvojeni prikaz frontova i ručki.
- Uporedni prikaz dva tehnička pogleda.
- Automatsko preuzimanje podataka iz v1.2 i v1.1.


NOVO U v1.4:
- Jednake i ručne širine polja sa validacijom.
- Police, garderoberska šipka i fioke zasebno po polju.
- Automatska krojna lista, okovi i 2D prikaz konfiguracije.


NOVO U v1.4.1:
- Krojna lista je grupisana po elementima projekta.
- Svaki element ima naslov sa tipom, nazivom i ukupnim dimenzijama.
- Excel/CSV sadrži kolone Element i Tip elementa.
- PDF/štampa prikazuje iste odvojene grupe.


NOVO U v1.5:
- Izbor tipa klizača za fioke.
- Podesivi bočni i vertikalni zazori.
- Podesiva dužina klizača.
- Dimenzije kutije fioke zavise od izabranog sistema.
- Okovnica prikazuje tip i dužinu klizača.


NOVO U v1.6:
- Kombinacija vrata i spoljnih fioka u istom polju.
- Kombinacija otvorenih polica i spoljnih fioka bez vrata.
- Zasebna visina zone fioka.
- 2D frontovi i krojna lista prate režim svakog polja.


NOVO U v1.6.1:
- PDF krojne liste sadrži uporedni 2D crtež za svaki element.
- Crtež je postavljen ispod naziva elementa i iznad tabele delova.
- Svaki element počinje na posebnoj strani PDF dokumenta.


NOVO U v1.7:
- Biblioteka klizača, šarki, ručki, nosača polica i šipki.
- Proizvođač, model, šifra, tehnički parametri i cena.
- Izbor konkretnih artikala po polju garderobera.
- Okovnica sa šiframa, cenama i ukupnom vrednošću.


NOVO U v1.7.2:
- Izmena i brisanje materijala.
- Dobavljač je opciono polje.
- Zaštita od brisanja materijala koji se koristi u elementima.
- Verzija je napravljena direktno iz stabilne v1.7.


NOVO U v1.8:
- Sve opcije garderobera dostupne su na komodi i kuhinjskim elementima.
- Jedinstvena proizvodna logika za polja, police, vrata, fioke, klizače i okove.
- Donja kuhinja dobija soklu i radnu ploču; gornja kuhinja zidni veznik.


NOVO U v1.8.1:
- Donji kuhinjski element ima prilagođenu konfiguraciju polja.
- Dodato: spoljne fioke gore + vrata dole.
- Šipka je uklonjena iz donjeg kuhinjskog elementa.
- Ispravljen 2D i PDF prikaz donjeg kuhinjskog elementa.


NOVO U v1.8.2:
- Donji kuhinjski element više nema gornju ploču.
- Dodata su dva vezača dimenzije unutrašnja širina x 100 mm.
- Količina vezača je 2 kom, sa ABS 2 mm na prednjoj dugoj ivici.
- 2D prikaz sadrži informaciju o dimenziji vezača.


NOVO U v1.8.3:
- Završna visina donje kuhinje uključuje stopice 100 mm i radnu ploču 37 mm.
- Visina korpusa se automatski umanjuje za 137 mm.
- Stopice su prikazane u 2D/PDF crtežu i u okovnici.
- Broj stopica: 4 + 2 po vertikalnoj pregradi.


NOVO U v1.8.4:
- Bočne stranice garderobera koriste materijal fronta.
- Kant traka svih kantovanih delova svih elemenata prati boju izabranog fronta.
- Krojna lista, CSV i PDF prikazuju naziv boje/materijala kant trake.


NOVO U v1.9:
- Automatske kotne linije.
- Bočni pogled i pogled odozgo.
- Kombinovani tehnički list.
- Tehnički list se izvozi u PDF iznad uporednog prikaza i krojne liste.


NOVO U v1.9.1:
- Uporedni prikaz je striktno kombinacija unutrašnjosti i frontova.
- PDF izvoz sadrži samo uporedni 2D prikaz iznad krojne liste.
- Bočni, gornji i tehnički prikaz ostaju dostupni u aplikaciji, ali se ne izvoze u PDF krojne liste.


NOVO U v1.9.2:
- Uporedni prikaz prikazuje unutrašnjost sa kotama i frontove sa kotama.
- PDF koristi isti kompletan uporedni prikaz sa kotama.


NOVO U v1.9.3:
- Uklonjen duplirani i nepotreban tekst iz unutrašnjosti, frontova i uporednog prikaza.
- Uklonjene duple crne kote; zadržane su crvene tehničke kote.
- Dubina se prikazuje samo jednom po pogledu.
- PDF koristi isti očišćeni prikaz.


NOVO U v1.9.4:
- Uklonjena duplirana dubina i kalkulacija visine donje kuhinje.
- Donje anotacije više se ne preklapaju sa kotama polja.
- PDF koristi isti očišćeni uporedni prikaz.


NOVO U v1.9.5:
- Podizna vrata za gornji kuhinjski element.
- Šarke na gornjoj ivici i 1 ili 2 amortizera za podizanje.
- Nova kategorija amortizera u biblioteci okova.
- Amortizer se prikazuje u okovnici, 2D prikazu i PDF-u.


NOVO U v1.9.6:
- Ručke podiznih vrata su horizontalne i centrirane pri donjoj ivici fronta.
- Vertikalna ručka se uklanja samo kod podiznih frontova.
- Izmena važi za 2D, uporedni i PDF prikaz.


NOVO U v1.9.7:
- Materijal se može menjati za pojedinačna vrata, podizni front ili pojedinačnu fioku.
- Krojna lista razdvaja frontove fioka i prikazuje stvarni materijal svakog fronta.
- Kant traka i BOM prate materijal konkretnog fronta.
- Dekorativni front je označen u 2D i PDF prikazu.


NOVO U v1.9.8:
- Garderober stoji na dve pune bočne stranice.
- Donja ploča je 30 mm iznad poda.
- Dodata sokla visine 30 mm.
- Frontovi, pregrade i leđa računaju se prema korisnoj visini iznad sokle.


NOVO U v1.9.9:
- Ispravljen proračun vertikalnih zazora vrata i spoljnih fioka.
- Granični zazor se računa tačno jednom.
- Nema donjeg zazora ispod najniže fioke.
- Za N fioka broj zazora u zoni je N.


NOVO U v1.9.10:
- Ispravljeno dvostruko oduzimanje sokle od 30 mm kod frontova garderobera.
- Vrata sa dve spoljne fioke u zoni 300 mm sada su 2070 mm, a ne 2040 mm.
- Klasična vrata bez spoljnih fioka koriste punu korisnu visinu 2370 mm.
- Unutrašnje fioke ne utiču na visinu vrata.


NOVO U v1.9.11:
- Uvučena vrata računaju se prema svetlom otvoru između gornje i donje ploče.
- Za 2400/30/18 mm uvučeni front je 2331 mm uz ukupan zazor 3 mm.
- Standardna spoljašnja vrata ostaju 2370 mm.


NOVO U v1.9.12:
- Ukupan vertikalni montažni zazor uvučenih vrata je 4 mm.
- Za garderober 2400/30/18 mm visina uvučenog fronta je 2330 mm.
- Standardna spoljašnja vrata i spoljne fioke nisu promenjeni.


NOVO U v1.9.13:
- Ukupan horizontalni montažni zazor uvučenih vrata je 4 mm.
- Za garderober širine 600 mm i ploče 18 mm širina uvučenog fronta je 560 mm.
- Vertikalni zazor uvučenih vrata ostaje 4 mm.


NOVO U v1.9.14:
- Uvedeni uvučeni frontovi fioka unutar korpusa.
- Horizontalni i vertikalni zazor uvučenih fioka su 4 mm.
- Krojna lista, BOM, CSV, PDF i 2D prikaz koriste nove mere.


NOVO U v1.9.15:
- Obavezna horizontalna pregrada na prelazu vrata/vrata i vrata/spoljne fioke.
- Novi tip: vrata gore + vrata dole.
- Debljina pregrade ulazi u proračun frontova.
- Pregrada je prikazana u krojnoj listi, 2D i PDF-u.


NOVO U v1.9.16:
- Horizontalna pregrada koristi punu dubinu elementa.
- Za garderober dubine 600 mm pregrada je duboka 600 mm.
- Police i dalje ostaju 20 mm pliće od elementa.


NOVO U v1.9.17:
- Kod uvučenih vrata i tri uvučene fioke računa se 6 luftova po 4 mm.
- Donja i gornja granica su horizontalne ploče korpusa.
- Horizontalna pregrada polja razdvaja vrata i fioke.


NOVO U v1.9.18:
- Svaki od 6 vertikalnih luftova u kombinaciji uvučenih vrata i uvučenih fioka iznosi 3 mm.
- Za zonu 650 mm i 3 fioke front je 212,667 mm, a vrata 1660 mm.
- Horizontalni zazor ostaje 4 mm.


NOVO U v1.10.1:
- Osnovna boja svakog materijala.
- Lokalna JPG/PNG/WebP tekstura u IndexedDB.
- Prikaz realnih boja i tekstura u unutrašnjosti, frontovima i uporednom pogledu.
- Pojedinačni dekorativni front koristi svoj materijal.
- Proizvođač, šifra dekora, smer i skala teksture.


NOVO U v1.10.2:
- Uvoz PDF kataloga i automatsko kreiranje materijala.
- Prepoznavanje koda, površine i opisa ispod uzorka.
- Isecanje tekstura iz PDF stranice.
- Pregled i korekcija pre kreiranja.
- Lokalna obrada kroz ugrađeni PDF.js.

BACKUP I VRAĆANJE PODATAKA:
- U bočnoj koloni izaberite „Izvezi backup” da preuzmete JSON backup projekata, arhive, elemenata, materijala, okova i podešavanja.
- Backup sadrži i prenosive teksture materijala; zbog njih fajl može biti veliki.
- „Uvezi backup” prvo prikazuje sadržaj, a nakon potvrde zamenjuje sve trenutne podatke.
- Pre zamene se čuva lokalna sigurnosna kopija, dostupna preko „Vrati stanje pre uvoza”.
- Podržan je verzionisani backup format i legacy JSON koji sadrži direktno stanje aplikacije. Backup sa nedostajućom teksturom se odbija.
- Neversionisana lokalna baza migrira se u šemu podataka v1. Ako aplikacija naiđe na noviju nepoznatu šemu, zaključava izmene i traži validan backup za oporavak umesto da prepiše podatke.
