# FurnitureBOM Pro Web v1.10.2.1

## PDF.js worker path fix
- Fixed the worker URL resolving as `assets/vendor/vendor/pdf.worker.min.mjs`.
- Worker path is now resolved from the application document base URL.
- PDF catalog import remains fully local in the browser.
