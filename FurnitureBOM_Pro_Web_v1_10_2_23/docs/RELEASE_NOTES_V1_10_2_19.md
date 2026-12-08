# FurnitureBOM Pro Web v1.10.2.19

- Replaced fixed row-count pagination with measured-height pagination.
- Each row is appended to the current A4 page and measured against the actual remaining page height.
- A continuation page is created only when the next complete row no longer fits.
- Variable-height kantovanje and Okov / bušenje rows are handled by their rendered height, not an estimated row count.
- Rows remain indivisible and table headers repeat on each generated continuation page.
- The first page retains the title, project metadata, element header and readable 2D comparison.
