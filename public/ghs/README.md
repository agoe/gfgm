# GHS hazard pictograms

The 9 standard CLP/GHS pictogram SVGs from Wikimedia Commons,
renamed GHS01.svg through GHS09.svg.

## Populate this directory

```bash
bash scripts/fetch-ghs-svgs.sh
```

Run once after cloning. Commit the SVGs so CI builds don't need
Wikimedia access at build time.

## Mapping

| File | Wikimedia source | Hazard class |
|---|---|---|
| GHS01.svg | GHS-pictogram-explos.svg     | Explosive (exploding bomb) |
| GHS02.svg | GHS-pictogram-flamme.svg     | Flammable (flame) |
| GHS03.svg | GHS-pictogram-rondflam.svg   | Oxidizing (flame over circle) |
| GHS04.svg | GHS-pictogram-bottle.svg     | Gas under pressure (cylinder) |
| GHS05.svg | GHS-pictogram-acid.svg       | Corrosive |
| GHS06.svg | GHS-pictogram-skull.svg      | Toxic (skull and crossbones) |
| GHS07.svg | GHS-pictogram-exclam.svg     | Harmful / Irritant |
| GHS08.svg | GHS-pictogram-silhouette.svg | Health hazard (CMR / sensitiser) |
| GHS09.svg | GHS-pictogram-pollu.svg      | Environmental hazard |

## License

Public domain (PD-ineligible). The pictograms are too geometrically simple
to attract copyright protection. They are statutory standards under the
UN GHS and EU CLP regulations and can be redistributed freely.
