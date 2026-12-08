# FurnitureBOM Pro Web v1.10.2.4

## Precise one-swatch-per-material crop
- Horizontal crop now starts at the current material code X coordinate.
- Crop width is calculated from the distance to the next material code in the same row.
- The previous midpoint method, which included half of adjacent swatches, was removed.
- The same strict column limits are used when collecting the description below the swatch.
- Added a small inter-column gap to exclude borders and neighboring pixels.
