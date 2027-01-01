# trenes-mexico

An explorable site about the planned Irapuato–Guadalajara passenger train: a 3D map of the official route, a synced elevation and speed profile, a simulated ride, the stations, how the signalling works, and links to the primary sources. In Spanish and English, fully static.

- `pnpm dev` runs the site locally
- `pnpm build:site` builds it to `docs/`, which GitHub Pages serves
- `pnpm typecheck` and `pnpm lint`

## Data

`scripts/build_data.py` turns the published project files into `packages/site/public/data`. The source folder is at https://drive.google.com/drive/folders/16cyZA8Ht_9IkizfXWfMNBwpovqtQAzsJ

What comes straight from the documents: the alignment (KMZ V6, 19 August 2026), speeds, curves and gradients (speed table, 21 August 2026), and stations.

What is computed here, and approximate:

- **Track height.** The gradients are added up along the line, then shifted to fit AWS Terrain Tiles by the median difference. Track and ground differ by about 4 m at the median.
- **Ride times.** Table speeds capped at the 160 km/h operating maximum, 0.5 m/s² acceleration and braking, 90-second stops.

`scripts/build_transit.py` turns Jalisco's official GTFS feed (SETRAN, https://mobilitydatabase.org/feeds/mdb-3632) into the light rail, Mi Macro and bus layers. It covers Guadalajara, Tepatitlán and Zapotlanejo, and the bus layer keeps only routes that stop within 500 m of a train station. We found no complete open feed for León, Silao or Irapuato, and the feed's page states no license.

Station lots come from the KMZ's `Predios` layer, which doesn't say whether the land has been acquired. Zapopan's outline is missing one side there, so the fill closes it with a straight line.

Road crossings and proposed passing loops were read by hand from track schematic S03 (22 September 2026); see `packages/site/src/route.ts`.

Base map by OpenFreeMap / OpenStreetMap, imagery by Esri, terrain from AWS Terrain Tiles, all loaded at runtime.

This is an independent project, not affiliated with ATTRAPI or the Mexican government.
