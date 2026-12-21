# Thieve and Flee — Milestone 1 Design & City Blueprint

A zero-install, single-player, PvE heist-extraction prototype inspired by *Rob Run*'s core loop:
**Hideout (upgrade & prep) → City Run (rob targets, manage heat) → Fence (sell hot goods for full payout) → Extract → Upgrade & Repeat.**

---

## 1. Architecture Goals

- **Zero install, zero build step:** Pure HTML + CSS + JavaScript loaded in order under the `window.TF` namespace so double-clicking `index.html` works directly over `file://` with no local server or CORS issues.
- **Blueprint-first city generation:** The city is never hardcoded in rendering or AI logic. Every run compiles from a deterministic, seeded `CityBlueprint` object.
- **Simulation decoupled from rendering:** `js/simulation.js` holds pure state and tick updates with zero DOM/Canvas calls.
- **Co-op-ready without networking:** Player state lives in `state.players[]` (currently length 1) and all interactions reference a player entity ID rather than a global player object.

---

## 2. Procedural `CityBlueprint` Schema

Every seed produces a serializable `CityBlueprint` JSON object:

```json
{
  "version": 1,
  "seed": "48219",
  "world": { "width": 1680, "height": 1680, "tile": 40, "gridCols": 3, "gridRows": 3 },
  "lots": [
    {
      "id": "lot_1_1",
      "gx": 1, "gy": 1,
      "type": "bank",
      "tier": 3,
      "rect": { "x": 640, "y": 640, "w": 400, "h": 400 },
      "buildingRect": { "x": 700, "y": 700, "w": 280, "h": 280 },
      "doors": [{ "side": "S", "x": 840, "y": 980, "w": 56 }],
      "isIndoor": true
    }
  ],
  "zones": [{ "kind": "road | sidewalk | alley | floor | park | fence | extract", "x": 0, "y": 0, "w": 0, "h": 0 }],
  "walls": [{ "x": 0, "y": 0, "w": 0, "h": 0, "kind": "building | hedge | counter | pillar" }],
  "lootSockets": [{ "id": "l_0", "lotId": "lot_1_1", "x": 0, "y": 0, "itemId": "gold_bar" }],
  "cameras": [{ "id": "c_0", "x": 0, "y": 0, "baseAngle": 0, "sweep": 0.9, "range": 175 }],
  "patrolNodes": [{ "id": "p_0", "x": 0, "y": 0, "kind": "road | alley" }],
  "patrolEdges": [[0, 1]],
  "spawn": { "x": 0, "y": 0 },
  "fenceZone": { "x": 0, "y": 0, "w": 0, "h": 0 },
  "extractZone": { "x": 0, "y": 0, "w": 0, "h": 0 },
  "hotCategory": "jewelry"
}
```

### Compact 3×3 Starter District Rules
- Always places **1 Bank** (Tier 3, high payout + vault alarm + guard nearby).
- Always places **1 Fence Alley** (hidden garage buyer tucked into an alley cut-through).
- Always places **1 Extract Zone** on an outer edge far from the Bank (player spawns right by the getaway van).
- Fills remaining lots with a balanced mix of **Corner Store**, **Jewelry/Electronics**, **ATM Plaza**, and **Park/Courtyard** (sightline breakers).
- Every robbery building has **at least 2 doors/exits** so sneaking and escaping always feel fair.
- Roads form the outer loop and cross-streets; narrow alleys and parks cut sightlines between blocks.

---

## 3. Core Loop & Risk/Reward

- **Cash vs. Hot Loot:**
  - *Cash* (registers, ATMs) banks at **100%** upon extraction.
  - *Hot Goods* (phones, watches, jewels, gold, bearer bonds) sell at the **Fence for 100% + bonus** (extra **+40%** if matching the run's hot category + Fence Rep upgrade). Extracting raw hot goods without fencing pays only **55%** at the hideout.
- **Heat Levels (0–4):**
  - `0` Clean — cops patrol normally.
  - `1` Suspicious — spotted or noisy; nearby cop investigates.
  - `2` Wanted — active chase + reinforcement officer enters district.
  - `3` Lockdown — multiple officers + faster pursuit; cameras alert immediately.
  - `4` Manhunt — max pressure; high-tension extraction!
  - Heat decays once you break **all** cops' line of sight (smoke bombs break LOS instantly).
- **Hideout Upgrades (`localStorage` persisted):**
  - **Duffel Bag:** +2 loot slots per level.
  - **Lockpicks:** Faster looting & vault cracking.
  - **Street Shoes:** Higher move & sprint speed, better stamina.
  - **Low Profile:** Reduced detection speed & smaller footstep noise ring.
  - **Smoke Pouch:** Extra smoke bombs per run.
  - **Fence Rep:** Higher fence payout multiplier.

---

## 4. Next Milestones (Out of Scope for M1)
- Larger multi-district procedural city generator (4×4, 5×5, tiered districts).
- Getaway vehicles & roadblock chases.
- Optional stealth/combat gadgets (taser, decoy ping, glass cutter, jammer).
- Co-op networking layer on top of `state.players[]`.
