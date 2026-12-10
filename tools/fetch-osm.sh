#!/usr/bin/env bash
# Fetch real OpenStreetMap data (~3 km box around Arignar Anna Zoological Park) and convert it.
# Needs network access to overpass-api.de. Usage: bash tools/fetch-osm.sh
set -euo pipefail
cd "$(dirname "$0")/.."
LAT=12.8790; LON=80.0817; DLAT=0.0135; DLON=0.0140
S=$(echo "$LAT - $DLAT" | bc -l); N=$(echo "$LAT + $DLAT" | bc -l); W=$(echo "$LON - $DLON" | bc -l); E=$(echo "$LON + $DLON" | bc -l)
BB="$S,$W,$N,$E"
Q="[out:json][timeout:90];(
way[\"highway\"~\"motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|track\"]($BB);
way[\"railway\"=\"rail\"]($BB);
way[\"building\"]($BB);
way[\"natural\"=\"water\"]($BB);way[\"water\"]($BB);
way[\"landuse\"~\"forest|grass|meadow|farmland\"]($BB);way[\"natural\"~\"wood|scrub|grassland\"]($BB);
way[\"leisure\"~\"zoo|park\"]($BB);way[\"tourism\"=\"zoo\"]($BB);relation[\"tourism\"=\"zoo\"]($BB);
node[\"railway\"=\"station\"]($BB);node[\"amenity\"~\"bus_station|place_of_worship|college|university\"][\"name\"]($BB);
way[\"amenity\"~\"bus_station|college|university\"]($BB);
);out geom;"
curl -sS --fail -m 120 -A "vettai-raja-game/1.0" --data-urlencode "data=$Q" https://overpass-api.de/api/interpreter -o tools/osm-raw.json
node tools/osm2map.mjs tools/osm-raw.json src/osm-map.js "$LAT" "$LON"
