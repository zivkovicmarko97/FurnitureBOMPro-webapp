# FurnitureBOM Pro Web v1.10.2.9

## Offline PDF parser hotfix
- Uklonjena je poslednja `import.meta.url` ESM sintaksa iz klasičnog offline PDF.js fajla.
- PDF.js sada može da se parsira kao obična skripta pri otvaranju preko `file://`.
- Sačuvana je izolacija PDF.js opsega, pa standardne funkcije aplikacije ostaju aktivne.
- Zadržani su svi stabilni tokovi iz v1.10.2.6 i sve PDF ispravke do v1.10.2.8.
