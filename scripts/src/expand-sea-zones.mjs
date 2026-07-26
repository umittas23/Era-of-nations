#!/usr/bin/env node
/**
 * expand-sea-zones.mjs
 * Splits large ocean sea zones into two halves, growing 89 → ~110 zones.
 * Updates all neighbor references so the graph stays valid.
 */
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, "../../lib/game-engine/data/sea-zones.json");

const zones = JSON.parse(readFileSync(SRC, "utf8"));

// ─── Helper: simple 4-vertex clockwise rectangle ──────────────────────────
function rect(w, e, s, n) {
  return [[w,n],[e,n],[e,s],[w,s]];
}

// ─── Splits: [ oldId, newZone1, newZone2 ] ────────────────────────────────
// When we split zone X into A and B:
//   - X is removed
//   - Any zone that had X in neighbors gets X replaced by [A, B]
//   - A and B each list the other as a neighbor plus inherit relevant ones

const splits = [
  // ── SEA_IND_C (55→90, -55→-35) ── split at lon=72.5
  ["SEA_IND_C",
    { id:"SEA_IND_CW", name:"Hint Ok. 05W", center:[63,-45], coastalCountries:["ZAF"],
      neighbors:["SEA_IND_W","SEA_IND_N","SEA_S_IND_W","SEA_IND_CE"],
      polygon: rect(55,72.5,-55,-35) },
    { id:"SEA_IND_CE", name:"Hint Ok. 05E", center:[81,-45], coastalCountries:["AUS"],
      neighbors:["SEA_IND_E","SEA_IND_NE","SEA_S_IND_E","SEA_IND_CW"],
      polygon: rect(72.5,90,-55,-35) }
  ],
  // ── SEA_CENT_ATL_NW (-68→-35, 8→25) ── split at lat=16
  ["SEA_CENT_ATL_NW",
    { id:"SEA_CENT_ATL_NW_N", name:"Orta Atlantik 01N", center:[-51.5,20.5], coastalCountries:[],
      neighbors:["SEA_NW_ATL_S","SEA_CARIBBEAN","SEA_CENT_ATL_NE","SEA_CENT_ATL_NW_S"],
      polygon: rect(-68,-35,16,25) },
    { id:"SEA_CENT_ATL_NW_S", name:"Orta Atlantik 01S", center:[-51.5,12], coastalCountries:[],
      neighbors:["SEA_CENT_ATL_NW_N","SEA_EQUAT_ATL_W","SEA_CENT_ATL_NE"],
      polygon: rect(-68,-35,8,16) }
  ],
  // ── SEA_NW_PAC (142→180, 25→45) ── split at lat=35
  ["SEA_NW_PAC",
    { id:"SEA_NW_PAC_S", name:"KB Pasifik 01S", center:[161,30], coastalCountries:["JPN"],
      neighbors:["SEA_SEA_OF_JAPAN","SEA_W_PAC_N","SEA_NW_PAC_N"],
      polygon: rect(142,180,25,35) },
    { id:"SEA_NW_PAC_N", name:"KB Pasifik 01N", center:[161,40], coastalCountries:["JPN","RUS"],
      neighbors:["SEA_NW_PAC_S","SEA_OKHOTSK","SEA_BERING_W"],
      polygon: rect(142,180,35,45) }
  ],
  // ── SEA_CENT_PAC_N (-180→-130, 5→35) ── split at lon=-155
  ["SEA_CENT_PAC_N",
    { id:"SEA_CENT_PAC_NW", name:"Orta Pasifik 01W", center:[-167.5,20], coastalCountries:[],
      neighbors:["SEA_NE_PAC","SEA_CENT_PAC_NE","SEA_CENT_PAC_SW","SEA_SW_PAC"],
      polygon: rect(-180,-155,5,35) },
    { id:"SEA_CENT_PAC_NE", name:"Orta Pasifik 01E", center:[-142.5,20], coastalCountries:["USA"],
      neighbors:["SEA_NE_PAC","SEA_CENT_PAC_NW","SEA_CENT_PAC_SE"],
      polygon: rect(-155,-130,5,35) }
  ],
  // ── SEA_CENT_PAC_S (-180→-130, -35→5) ── split at lon=-155
  ["SEA_CENT_PAC_S",
    { id:"SEA_CENT_PAC_SW", name:"Orta Pasifik 02W", center:[-167.5,-15], coastalCountries:[],
      neighbors:["SEA_CENT_PAC_NW","SEA_CENT_PAC_SE","SEA_SW_PAC","SEA_SOUTHERN_PAC"],
      polygon: rect(-180,-155,-35,5) },
    { id:"SEA_CENT_PAC_SE", name:"Orta Pasifik 02E", center:[-142.5,-15], coastalCountries:[],
      neighbors:["SEA_CENT_PAC_NE","SEA_CENT_PAC_SW","SEA_SE_PAC_N","SEA_SE_PAC_S"],
      polygon: rect(-155,-130,-35,5) }
  ],
  // ── SEA_NW_ATL_S (-80→-55, 25→50) ── split at lon=-67.5
  ["SEA_NW_ATL_S",
    { id:"SEA_NW_ATL_SW", name:"KB Atlantik 02W", center:[-73.75,37.5], coastalCountries:["USA"],
      neighbors:["SEA_NW_ATL_N","SEA_GULF_MEXICO","SEA_NW_ATL_SE"],
      polygon: rect(-80,-67.5,25,50) },
    { id:"SEA_NW_ATL_SE", name:"KB Atlantik 02E", center:[-61.25,37.5], coastalCountries:["USA","CAN"],
      neighbors:["SEA_NW_ATL_SW","SEA_CARIBBEAN","SEA_CENT_ATL_NW_N","SEA_NE_ATL_N"],
      polygon: rect(-67.5,-55,25,50) }
  ],
  // ── SEA_S_IND_W (18→55, -55→-35) ── split at lat=-45
  ["SEA_S_IND_W",
    { id:"SEA_S_IND_WN", name:"G. Hint Ok. 01N", center:[36.5,-40], coastalCountries:["ZAF","MOZ"],
      neighbors:["SEA_IND_W","SEA_IND_CW","SEA_S_IND_WS","SEA_S_ATL_SE"],
      polygon: rect(18,55,-45,-35) },
    { id:"SEA_S_IND_WS", name:"G. Hint Ok. 01S", center:[36.5,-50], coastalCountries:["ZAF"],
      neighbors:["SEA_S_IND_WN","SEA_SOUTHERN_IND","SEA_S_ATL_SE"],
      polygon: rect(18,55,-55,-45) }
  ],
  // ── SEA_S_IND_E (90→130, -55→-35) ── split at lat=-45
  ["SEA_S_IND_E",
    { id:"SEA_S_IND_EN", name:"G. Hint Ok. 02N", center:[110,-40], coastalCountries:["AUS"],
      neighbors:["SEA_IND_E","SEA_IND_CE","SEA_S_IND_ES"],
      polygon: rect(90,130,-45,-35) },
    { id:"SEA_S_IND_ES", name:"G. Hint Ok. 02S", center:[110,-50], coastalCountries:["AUS"],
      neighbors:["SEA_S_IND_EN","SEA_SOUTHERN_IND","SEA_SW_PAC"],
      polygon: rect(90,130,-55,-45) }
  ],
  // ── SEA_SOUTHERN_ATL (-70→20, -70→-55) ── split at lon=-25
  ["SEA_SOUTHERN_ATL",
    { id:"SEA_SOUTHERN_ATL_W", name:"G. Okyanus 01W", center:[-47.5,-62.5], coastalCountries:[],
      neighbors:["SEA_S_ATL_SW","SEA_SOUTHERN_ATL_E"],
      polygon: rect(-70,-25,-70,-55) },
    { id:"SEA_SOUTHERN_ATL_E", name:"G. Okyanus 01E", center:[-2.5,-62.5], coastalCountries:[],
      neighbors:["SEA_S_ATL_SE","SEA_SOUTHERN_ATL_W","SEA_SOUTHERN_IND_W"],
      polygon: rect(-25,20,-70,-55) }
  ],
  // ── SEA_SOUTHERN_IND (20→130, -70→-55) ── split at lon=75
  ["SEA_SOUTHERN_IND",
    { id:"SEA_SOUTHERN_IND_W", name:"G. Okyanus 02W", center:[47.5,-62.5], coastalCountries:[],
      neighbors:["SEA_S_IND_WS","SEA_SOUTHERN_ATL_E","SEA_SOUTHERN_IND_E"],
      polygon: rect(20,75,-70,-55) },
    { id:"SEA_SOUTHERN_IND_E", name:"G. Okyanus 02E", center:[102.5,-62.5], coastalCountries:[],
      neighbors:["SEA_S_IND_ES","SEA_SOUTHERN_IND_W","SEA_SOUTHERN_PAC_W"],
      polygon: rect(75,130,-70,-55) }
  ],
  // ── SEA_SOUTHERN_PAC (-180→-68, -70→-55) ── split at lon=-124
  ["SEA_SOUTHERN_PAC",
    { id:"SEA_SOUTHERN_PAC_W", name:"G. Okyanus 03W", center:[-152,-62.5], coastalCountries:[],
      neighbors:["SEA_SW_PAC","SEA_CENT_PAC_SW","SEA_SOUTHERN_PAC_E","SEA_SOUTHERN_IND_E"],
      polygon: rect(-180,-124,-70,-55) },
    { id:"SEA_SOUTHERN_PAC_E", name:"G. Okyanus 03E", center:[-96,-62.5], coastalCountries:[],
      neighbors:["SEA_SE_PAC_S","SEA_SOUTHERN_PAC_W"],
      polygon: rect(-124,-68,-70,-55) }
  ],
  // ── SEA_W_PAC_N (142→180, 0→25) ── split at lon=161
  ["SEA_W_PAC_N",
    { id:"SEA_W_PAC_NW", name:"Batı Pasifik 01W", center:[151.5,12.5], coastalCountries:[],
      neighbors:["SEA_PHILIPPINE","SEA_NW_PAC_S","SEA_W_PAC_NE","SEA_W_PAC_SW"],
      polygon: rect(142,161,0,25) },
    { id:"SEA_W_PAC_NE", name:"Batı Pasifik 01E", center:[170.5,12.5], coastalCountries:[],
      neighbors:["SEA_NW_PAC_S","SEA_W_PAC_NW","SEA_W_PAC_SE","SEA_CORAL"],
      polygon: rect(161,180,0,25) }
  ],
  // ── SEA_W_PAC_S (155→180, -28→0) ── split at lon=167.5
  ["SEA_W_PAC_S",
    { id:"SEA_W_PAC_SW", name:"Batı Pasifik 02W", center:[161,-14], coastalCountries:[],
      neighbors:["SEA_W_PAC_NW","SEA_CORAL","SEA_W_PAC_SE"],
      polygon: rect(155,167.5,-28,0) },
    { id:"SEA_W_PAC_SE", name:"Batı Pasifik 02E", center:[173.75,-14], coastalCountries:[],
      neighbors:["SEA_W_PAC_NE","SEA_W_PAC_SW","SEA_SW_PAC"],
      polygon: rect(167.5,180,-28,0) }
  ],
  // ── SEA_SE_PAC_N (-130→-68, -35→18) ── split at lon=-99
  ["SEA_SE_PAC_N",
    { id:"SEA_SE_PAC_NW", name:"GD Pasifik 01W", center:[-114.5,-8.5], coastalCountries:["CHL","PER","ECU"],
      neighbors:["SEA_NE_PAC","SEA_CENT_PAC_NE","SEA_CENT_PAC_SE","SEA_SE_PAC_NE","SEA_SE_PAC_SW"],
      polygon: rect(-130,-99,-35,18) },
    { id:"SEA_SE_PAC_NE", name:"GD Pasifik 01E", center:[-83.5,-8.5], coastalCountries:["ECU","COL","PAN","PER"],
      neighbors:["SEA_SE_PAC_NW","SEA_CARIBBEAN","SEA_SE_PAC_SE"],
      polygon: rect(-99,-68,-35,18) }
  ],
  // ── SEA_SE_PAC_S (-130→-68, -55→-35) ── split at lon=-99
  ["SEA_SE_PAC_S",
    { id:"SEA_SE_PAC_SW", name:"GD Pasifik 02W", center:[-114.5,-45], coastalCountries:["CHL"],
      neighbors:["SEA_SE_PAC_NW","SEA_CENT_PAC_SW","SEA_SOUTHERN_PAC_E","SEA_SE_PAC_SE"],
      polygon: rect(-130,-99,-55,-35) },
    { id:"SEA_SE_PAC_SE", name:"GD Pasifik 02E", center:[-83.5,-45], coastalCountries:["CHL"],
      neighbors:["SEA_SE_PAC_NE","SEA_SE_PAC_SW","SEA_SOUTHERN_PAC_E"],
      polygon: rect(-99,-68,-55,-35) }
  ],
];

// ─── Build replacement map: oldId → [newId1, newId2] ──────────────────────
const replacements = new Map(); // oldId → [newZone1, newZone2]
for (const [oldId, z1, z2] of splits) {
  replacements.set(oldId, [z1, z2]);
}

// ─── Helper: rewrite a neighbor list, expanding replaced ids ──────────────
function rewriteNeighbors(neighbors) {
  const out = [];
  for (const n of neighbors) {
    if (replacements.has(n)) {
      const [nz1, nz2] = replacements.get(n);
      if (!out.includes(nz1.id)) out.push(nz1.id);
      if (!out.includes(nz2.id)) out.push(nz2.id);
    } else {
      out.push(n);
    }
  }
  return out;
}

// ─── Process zones ─────────────────────────────────────────────────────────
const result = [];

for (const z of zones) {
  if (replacements.has(z.id)) {
    // Replace with two new zones — also rewrite their own neighbor lists
    const [z1, z2] = replacements.get(z.id);
    result.push({ ...z1, neighbors: rewriteNeighbors(z1.neighbors) });
    result.push({ ...z2, neighbors: rewriteNeighbors(z2.neighbors) });
  } else {
    result.push({ ...z, neighbors: rewriteNeighbors(z.neighbors) });
  }
}

// ─── Validate ──────────────────────────────────────────────────────────────
const ids = new Set(result.map(z => z.id));
let errors = 0;
for (const z of result) {
  for (const n of z.neighbors) {
    if (!ids.has(n)) {
      console.error(`❌ ${z.id} → unknown neighbor ${n}`);
      errors++;
    }
  }
}

const dupes = result.filter((z, i) => result.findIndex(x => x.id === z.id) !== i);
for (const d of dupes) {
  console.error(`❌ Duplicate ID: ${d.id}`);
  errors++;
}

if (errors > 0) {
  console.error(`\n${errors} error(s) found — NOT writing sea-zones.json`);
  process.exit(1);
}

writeFileSync(SRC, JSON.stringify(result, null, 2), "utf8");
console.log(`✅ Expanded: ${zones.length} → ${result.length} sea zones`);
console.log("✅ All neighbor references valid");
console.log("✅ No duplicate IDs");
