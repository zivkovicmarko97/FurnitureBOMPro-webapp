# FurnitureBOM Pro Web v1.10.2.5

## Create Selected Materials button hotfix
- Restored a direct inline action for the create button.
- Added delegated click handling so the action survives dialog or DOM re-rendering.
- Existing busy-state protection prevents duplicate creation when more than one handler receives the same click.
- Preserved the precise one-swatch-per-material crop from v1.10.2.4.
