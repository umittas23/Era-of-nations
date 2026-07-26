---
name: game-engine package setup
description: How @workspace/game-engine is configured and why tsc shows TS6305 errors
---

## The rule
`lib/game-engine/package.json` exports via `"exports": { ".": "./src/index.ts" }` — no build step,
no dist/ directory. Vite resolves the .ts source directly and compiles fine.

**Why:** tsc project references expect a dist/index.d.ts output. Running `tsc --noEmit` from
era-of-nations triggers TS6305 "not built from source file" for every game-engine import. These
are false positives at the project-reference level; esbuild/Vite never see them.

## How to apply
- Don't try to add a `build` script to game-engine — it exports .ts directly by design.
- TS6305 errors from `pnpm tsc --noEmit` are expected and harmless during dev.
- If clean tsc output is needed, add a tsconfig with `"composite": false` or use `tsc --skipLibCheck`.
