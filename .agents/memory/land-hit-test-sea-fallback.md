---
name: Land hit-test before sea fallback
description: Rules for preventing land provinces from being interpreted as sea zones in the wrapped canvas map
---

## The rule
The map must complete an exact land-geometry check before resolving a click to an ocean sea zone. The spatial grid is only an accelerator; a miss from that grid is not evidence that the pointer is over water. Small or corrected coastal provinces must also remain separate display features when their visible identity matters to movement and port interaction.

**Why:** Small islands, dateline-edge geometries, and incomplete source adjacency/display data can make a valid land hit miss the fast picking path. The old nearest-sea-centroid fallback then converted that miss into a naval target, making land provinces appear to be sea zones.

**How to apply:** Keep the defensive all-province hit-test gated by the full land mask so normal ocean clicks stay cheap. When province-to-sea or land-neighbor data is incomplete, add explicit shared-engine overrides rather than UI-only fixes, and protect the affected province IDs from visual merging.

## United States movement graph
For USA provinces, movement uses an explicit symmetric state-neighbor graph in the shared engine rather than the incomplete generated admin-1 adjacency. Generated non-USA neighbours are preserved for Canadian and Mexican borders.

**Why:** The generated USA graph omitted many real state borders, so a move to an immediately adjacent state could resolve as a long multi-state route.

**How to apply:** Any future USA state or province ID changes must update the authoritative USA graph and keep it symmetric; validate all 51 state IDs and direct-neighbour examples before changing pathfinding.

Canada's coastal rule is also explicit in the shared engine: Manitoba, Ontario, British Columbia, Yukon, Québec, New Brunswick, Nova Scotia, Prince Edward Island, Newfoundland and Labrador, Nunavut, and Northwest Territories are coastal/port-enabled.

**Why:** Generated Canadian coast and port lists disagreed with the requested gameplay policy, notably omitting Yukon, Manitoba, and Ontario.

Canada's internal movement uses an explicit symmetric 13-province land graph; generated Canadian adjacency omitted borders and caused `no_land_route` to surface as the misleading ship-required message.

**Why:** Canada’s generated admin-1 graph split the country into disconnected components, so land armies could not cross between valid Canadian provinces.

Movement arrows must derive their displayed land route from the same live army `order.path` used by animation, not only from the React snapshot; otherwise the arrow can show a stale route while the army follows a newer order.

**Why:** Live refs update before React commits, so independently rendered path lines can disagree with the moving army during route changes.

**How to apply:** When changing army movement or interpolation, keep token position, target interpolation, and dashed route on the live armies ref; hide the arrow immediately when the live order is no longer a move.

## Caribbean island administrations

Cuba, Jamaica, the Bahamas, Puerto Rico, Cayman Islands, and the represented small island countries/territories treat every administrative unit as coastal and port-capable, with explicit country-to-sea-zone fallbacks. Haiti is fully coastal except Centre; the Dominican Republic only exposes its explicitly requested 17 coastal provinces.

**Why:** Island administrations have direct sea access even when generated coastline geometry is incomplete, but country-level naval checks also require a valid sea-zone mapping; Haiti’s Centre and the Dominican Republic’s inland provinces must remain excluded.

**How to apply:** Keep small island codes in the shared fully-coastal rule and map each to a valid nearby sea zone in `getCoastalSeaZones`; for countries with multiple shores, keep province-specific coastline/port sets and province-to-zone mappings (for example Costa Rica’s Caribbean Limón and Pacific Puntarenas/Guanacaste, Panama’s Caribbean Colón/Bocas del Toro and Pacific provinces, Guatemala’s Caribbean Izabal and Pacific departments, Honduras’s Caribbean departments and Pacific Choluteca/Valle, Nicaragua’s Caribbean Costa Caribe Norte/Sur and Pacific departments, El Salvador’s eight Pacific departments, Belize’s four Caribbean districts, Brazil’s 17 Atlantic states, Chile’s 14 regions excluding Santiago Metropolitan, or Peru’s 10 Pacific regions); then apply Haiti’s Centre exclusion and the Dominican Republic’s explicit coastal/inland sets so single-player and multiplayer use identical coast and harbour eligibility.

## Nicaragua land graph
Nicaragua’s generated graph disconnected the Caribbean autonomous regions from the rest of the country, so valid domestic moves could fall through to the generic “ship required” message. Rio San Juan is also an explicit Caribbean coastal/port province.

**Why:** The generated `NIC-2 ↔ NIC-6` edge was insufficient to connect all 17 Nicaraguan provinces; land armies must be able to cross between both coasts and the interior without transport ships.

**How to apply:** Preserve the generated graph, add symmetric land bridges for Rio San Juan–Costa Caribe Sur, Costa Caribe Sur–Chontales, Jinotega–Costa Caribe Norte, and Costa Caribe Norte–Matagalpa, and validate that every pair of Nicaraguan provinces has a land path.