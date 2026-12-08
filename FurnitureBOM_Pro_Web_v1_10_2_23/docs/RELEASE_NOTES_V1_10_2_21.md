# FurnitureBOM Pro Web v1.10.2.21

- Added **Nastavak teksture frontova** to every field configuration, directly after the front material controls.
- Available values: **Nezavisno po frontu**, **Kontinuirano kroz polje**, and **Kontinuirano kroz ceo element**.
- The default for new fields and fields without a prior value is **Kontinuirano kroz ceo element**.
- The selected mode is stored separately for every field in `fieldConfigs[].textureContinuity`.
- Existing project data remains compatible; missing values are normalized to `element`.
