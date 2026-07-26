#!/usr/bin/env node
/**
 * fix-bosphorus.mjs
 *
 * Sorun: SEA_BLACK_SW'nin doğrudan SEA_MED_FE_N ve SEA_AEGEAN komşuluğu
 * gemilerin Türkiye'nin kara kütlesini keserek hareket etmesine yol açıyor.
 *
 * Düzeltme:
 *  1. SEA_BOSPHORUS (İstanbul Boğazı) geçiş bölgesi eklenir — SEA_SUEZ gibi
 *  2. SEA_BLACK_SW → SEA_AEGEAN doğrudan bağlantı KALDIRILIR
 *  3. SEA_BLACK_SW → SEA_MED_FE_N doğrudan bağlantı KALDIRILIR
 *  4. Yeni zincir: SEA_BLACK_SW ↔ SEA_BOSPHORUS ↔ SEA_AEGEAN ↔ SEA_MED_FE_N
 */
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, "../../lib/game-engine/data/sea-zones.json");

const zones = JSON.parse(readFileSync(SRC, "utf8"));

// ── 1. SEA_BOSPHORUS bölgesi ──────────────────────────────────────────────
// Boğaz'ın merkezi ~[29, 41]; Marmara Denizi'ni de kapsayan küçük bir
// organik poligon.  BLACK_SW ile AEGEAN arasına tam oturur.
const BOSPHORUS = {
  id: "SEA_BOSPHORUS",
  name: "İstanbul Boğazı",
  center: [28.5, 40.6],
  neighbors: ["SEA_BLACK_SW", "SEA_AEGEAN"],
  coastalCountries: ["TUR"],
  polygon: [
    // Kuzey kenar — BLACK_SW güneyi ile temas
    [26.5, 41.0], [27.5, 41.2], [28.8, 41.15], [30.0, 41.0],
    // Doğu kenar
    [30.2, 40.6], [30.0, 40.2],
    // Güney kenar — AEGEAN kuzeyi ile temas
    [29.0, 40.0], [27.5, 40.0], [26.5, 40.2],
    // Batı kenar
    [26.2, 40.6]
  ]
};

// ── 2. Komşulukları güncelle ──────────────────────────────────────────────
const result = zones.map(z => {
  if (z.id === "SEA_BLACK_SW") {
    // Doğrudan AEGEAN ve MED_FE_N kaldır, BOSPHORUS ekle
    return {
      ...z,
      neighbors: z.neighbors
        .filter(n => n !== "SEA_AEGEAN" && n !== "SEA_MED_FE_N")
        .concat("SEA_BOSPHORUS")
    };
  }
  if (z.id === "SEA_AEGEAN") {
    // BLACK_SW kaldır, BOSPHORUS ekle
    return {
      ...z,
      neighbors: z.neighbors
        .filter(n => n !== "SEA_BLACK_SW")
        .concat("SEA_BOSPHORUS")
    };
  }
  if (z.id === "SEA_MED_FE_N") {
    // BLACK_SW doğrudan bağlantısını kaldır
    return {
      ...z,
      neighbors: z.neighbors.filter(n => n !== "SEA_BLACK_SW")
    };
  }
  return z;
});

// BOSPHORUS'u AEGEAN'dan hemen önce ekle (coğrafi sıra için)
const aegeanIdx = result.findIndex(z => z.id === "SEA_AEGEAN");
result.splice(aegeanIdx, 0, BOSPHORUS);

// ── 3. Doğrula ────────────────────────────────────────────────────────────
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
for (const d of dupes) { console.error(`❌ Duplicate: ${d.id}`); errors++; }

if (errors > 0) { console.error(`${errors} error(s) — NOT writing`); process.exit(1); }

writeFileSync(SRC, JSON.stringify(result, null, 2), "utf8");
console.log(`✅ ${result.length} zones — Bosphorus eklendi, bağlantılar düzeltildi`);

// Kontrol
const bsw = result.find(z => z.id === "SEA_BLACK_SW");
const bos = result.find(z => z.id === "SEA_BOSPHORUS");
const aeg = result.find(z => z.id === "SEA_AEGEAN");
console.log("BLACK_SW neighbors:", bsw.neighbors);
console.log("BOSPHORUS neighbors:", bos.neighbors);
console.log("AEGEAN neighbors:", aeg.neighbors);
