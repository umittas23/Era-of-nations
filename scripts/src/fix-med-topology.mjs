#!/usr/bin/env node
/**
 * fix-med-topology.mjs
 *
 * İstenen değişiklikler:
 *  1. SEA_MED_FE_N (Akdeniz 07) tamamen kaldırılır — artık kullanılamaz
 *  2. SEA_AEGEAN (Ege 01) → SEA_MED_FE_S (Akdeniz 08) direkt bağlantı eklenir
 *  3. SEA_BOSPHORUS → SEA_MED_C_N (Akdeniz 03) bağlantısı eklenir
 *  4. Etkilenen diğer komşuluklar düzeltilir
 */
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, "../../lib/game-engine/data/sea-zones.json");

let zones = JSON.parse(readFileSync(SRC, "utf8"));

// ── 1. SEA_MED_FE_N'i tamamen kaldır ─────────────────────────────────────
zones = zones.filter(z => z.id !== "SEA_MED_FE_N");

// ── 2. Tüm komşu listelerinden SEA_MED_FE_N referanslarını temizle ────────
zones = zones.map(z => ({
  ...z,
  neighbors: z.neighbors.filter(n => n !== "SEA_MED_FE_N"),
}));

// ── 3. Komşuluk güncellemeleri ────────────────────────────────────────────
zones = zones.map(z => {
  switch (z.id) {
    case "SEA_BOSPHORUS":
      // Boğaz → Ege 01 + Akdeniz 03 (yeni)
      return {
        ...z,
        neighbors: [...new Set([...z.neighbors, "SEA_MED_C_N"])],
      };

    case "SEA_MED_C_N":
      // Akdeniz 03 ← Boğaz (yeni)
      return {
        ...z,
        neighbors: [...new Set([...z.neighbors, "SEA_BOSPHORUS"])],
      };

    case "SEA_AEGEAN":
      // Ege 01 → Akdeniz 08 direkt (yeni); Akdeniz 07 zaten temizlendi
      return {
        ...z,
        neighbors: [...new Set([...z.neighbors, "SEA_MED_FE_S"])],
      };

    case "SEA_MED_FE_S":
      // Akdeniz 08 ← Ege 01 (yeni); Akdeniz 07 zaten temizlendi
      return {
        ...z,
        neighbors: [...new Set([...z.neighbors, "SEA_AEGEAN"])],
      };

    default:
      return z;
  }
});

// ── 4. Doğrula ────────────────────────────────────────────────────────────
const ids = new Set(zones.map(z => z.id));
let errors = 0;
for (const z of zones) {
  for (const n of z.neighbors) {
    if (!ids.has(n)) {
      console.error(`❌ ${z.id} → unknown neighbor ${n}`);
      errors++;
    }
  }
}
const dupes = zones.filter((z, i) => zones.findIndex(x => x.id === z.id) !== i);
for (const d of dupes) { console.error(`❌ Duplicate: ${d.id}`); errors++; }

if (errors > 0) { console.error(`${errors} error(s) — NOT writing`); process.exit(1); }

writeFileSync(SRC, JSON.stringify(zones, null, 2), "utf8");
console.log(`✅ ${zones.length} zones yazıldı`);

// Özet
for (const id of ["SEA_BOSPHORUS","SEA_AEGEAN","SEA_MED_C_N","SEA_MED_EC_N","SEA_MED_FE_S"]) {
  const z = zones.find(x => x.id === id);
  console.log(id, "→", z?.neighbors);
}
const removed = zones.find(x => x.id === "SEA_MED_FE_N");
console.log("SEA_MED_FE_N (Akdeniz 07) mevcut mu:", removed ? "EVET ❌" : "hayır ✅");
