# Era of Nations

Çok oyunculu web tabanlı strateji oyunu. Oyuncular dünya haritasında ülke seçerek gerçek zamanlı olarak savaş, diplomasi, ekonomi ve askeri operasyonlar yürütür.

## Run & Operate

- `pnpm --filter @workspace/era-of-nations run dev` — frontend (port 20904)
- `pnpm --filter @workspace/api-server run dev` — API + Socket.io sunucusu (port 8080)
- `pnpm run typecheck` — tam typecheck
- `pnpm run build` — tüm paketleri derle
- `pnpm --filter @workspace/api-spec run codegen` — OpenAPI'dan hook ve Zod şemalarını üret
- `pnpm --filter @workspace/db run push` — DB şema değişikliklerini gönder (sadece dev)
- Gerekli env: `DATABASE_URL` — Postgres bağlantı dizesi

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19 + Vite 7 + Tailwind CSS 4
- API: Express 5 + Socket.io 4 (çok oyunculu)
- Game Engine: `lib/game-engine` (lib paketi, derleme adımı yok)
- Harita: Canvas renderer, d3-geo projeksiyon
- DB: PostgreSQL + Drizzle ORM
- Validasyon: Zod, drizzle-zod
- API codegen: Orval (OpenAPI spec'ten)

## Where things live

- `artifacts/era-of-nations/` — React frontend (oyun UI, harita, paneller)
- `artifacts/api-server/src/multiplayer/` — Socket.io çok oyunculu sunucu (oda, oyuncu, oyun durumu)
- `lib/game-engine/` — Oyun motoru (ülkeler, iller, ordu, bina, füze sistemi)
- `artifacts/era-of-nations/public/geodata/` — Harita GeoJSON verisi (provinces, countries, lakes, rivers)
- `artifacts/era-of-nations/public/flags/` — Ülke bayrakları (SVG)

## Architecture decisions

- **Çok oyunculu relay mimarisi**: Sunucu sadece mesajları yönlendirir; host istemci simülasyonu çalıştırır ve delta/tam durum yayınlar.
- **Canvas üçlü katman renderer**: SVG yerine 3 canvas (terrain, static, dynamic) — O(1) hover için picking buffer.
- **lib/game-engine src exports**: Derleme adımı yoktur; Vite doğrudan TypeScript dosyalarını işler.
- **Socket.io path `/api/socket.io`**: Paylaşımlı proxy `/api` yolunu API server'a yönlendirir, WebSocket upgrade da bu sayede çalışır.

## User preferences

_Kullanıcı tercihlerini buraya ekle._

## Gotchas

- `lib/game-engine` composite=true ama Vite TS6305 uyarısı verebilir — çalışmayı engellemiyor.
- Ordu animasyonları `useRef` kullanır, `useState` değil — yüksek frekanslı canvas güncellemeleri için kritik.
- Harita hover O(1) picking buffer ile çalışır, SVG event listener değil.
- Eksik adjacency verisi (457 il) "ship required" toast'ına yol açar — pathfinding bug değil.

## Pointers

- `pnpm-workspace` skill: workspace yapısı, TypeScript proje referansları
- `.agents/memory/MEMORY.md`: Önceki oturumlardan önemli kararlar ve mimari notlar
