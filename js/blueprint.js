(function () {
  window.TF = window.TF || {};

  // Helper: carve doorways cleanly out of a rectangular building perimeter
  function addBuildingPerimeter(walls, x, y, w, h, t, doors) {
    const bySide = { N: [], S: [], E: [], W: [] };
    for (const d of doors) {
      bySide[d.side].push(d);
    }

    // North wall (horizontal at y)
    const nGaps = bySide.N.map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((a, b) => a[0] - b[0]);
    let cur = x;
    for (const [gs, ge] of nGaps) {
      if (gs > cur) walls.push({ x: cur, y, w: gs - cur, h: t, kind: "building" });
      cur = Math.max(cur, ge);
    }
    if (cur < x + w) walls.push({ x: cur, y, w: x + w - cur, h: t, kind: "building" });

    // South wall (horizontal at y + h - t)
    const sGaps = bySide.S.map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((a, b) => a[0] - b[0]);
    cur = x;
    for (const [gs, ge] of sGaps) {
      if (gs > cur) walls.push({ x: cur, y: y + h - t, w: gs - cur, h: t, kind: "building" });
      cur = Math.max(cur, ge);
    }
    if (cur < x + w) walls.push({ x: cur, y: y + h - t, w: x + w - cur, h: t, kind: "building" });

    // West wall (vertical at x)
    const wGaps = bySide.W.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
    cur = y + t;
    for (const [gs, ge] of wGaps) {
      if (gs > cur) walls.push({ x, y: cur, w: t, h: gs - cur, kind: "building" });
      cur = Math.max(cur, ge);
    }
    if (cur < y + h - t) walls.push({ x, y: cur, w: t, h: y + h - t - cur, kind: "building" });

    // East wall (vertical at x + w - t)
    const eGaps = bySide.E.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
    cur = y + t;
    for (const [gs, ge] of eGaps) {
      if (gs > cur) walls.push({ x: x + w - t, y: cur, w: t, h: gs - cur, kind: "building" });
      cur = Math.max(cur, ge);
    }
    if (cur < y + h - t) walls.push({ x: x + w - t, y: cur, w: t, h: y + h - t - cur, kind: "building" });
  }

  function buildCityBlueprint(seedInput) {
    const { createRng } = window.TF.rng;
    const { TUNING, HOT_CATEGORIES } = window.TF.config;

    const seed = String(seedInput == null ? "48219" : seedInput).trim() || "48219";
    const rng = createRng(seed);

    const cols = TUNING.gridCols;
    const rows = TUNING.gridRows;
    const roadW = TUNING.roadWidth;
    const lotSize = TUNING.lotSize;
    const pad = TUNING.sidewalkPad;
    const wt = TUNING.wallThickness;
    const dw = TUNING.doorWidth;

    const worldW = (cols + 1) * roadW + cols * lotSize;
    const worldH = (rows + 1) * roadW + rows * lotSize;

    const zones = [];
    const walls = [];
    const lots = [];
    const lootSockets = [];
    const cameras = [];
    const civilians = [];
    const lockedDoors = [];
    const props = []; // visual details (trees, counters, stripes, cars)

    // 1. Road network background + road lanes
    zones.push({ kind: "road", x: 0, y: 0, w: worldW, h: worldH });

    const roadCentersX = [];
    for (let i = 0; i <= cols; i++) roadCentersX.push(i * (lotSize + roadW) + roadW / 2);
    const roadCentersY = [];
    for (let j = 0; j <= rows; j++) roadCentersY.push(j * (lotSize + roadW) + roadW / 2);

    // 2. Build patrol waypoint graph along road intersections
    const patrolNodes = [];
    const patrolEdges = [];
    const nodeIndex = (ix, iy) => iy * (cols + 1) + ix;
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        patrolNodes.push({
          id: patrolNodes.length,
          x: roadCentersX[ix],
          y: roadCentersY[iy],
          kind: "road"
        });
      }
    }
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        if (ix < cols) patrolEdges.push([nodeIndex(ix, iy), nodeIndex(ix + 1, iy)]);
        if (iy < rows) patrolEdges.push([nodeIndex(ix, iy), nodeIndex(ix, iy + 1)]);
      }
    }

    // 3. Assign lot archetypes smartly (always balanced for gameplay!)
    const coords = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        coords.push({ gx, gy });
      }
    }

    // Pick Extract on one outer corner lot
    const cornerCoords = [
      { gx: 0, gy: 0 },
      { gx: cols - 1, gy: 0 },
      { gx: 0, gy: rows - 1 },
      { gx: cols - 1, gy: rows - 1 }
    ];
    const extractCoord = rng.pick(cornerCoords);

    // Place Bank far from Extract (prefer center or opposite side)
    const bankCandidates = coords
      .filter((c) => !(c.gx === extractCoord.gx && c.gy === extractCoord.gy))
      .sort((a, b) => {
        const da = Math.abs(a.gx - extractCoord.gx) + Math.abs(a.gy - extractCoord.gy);
        const db = Math.abs(b.gx - extractCoord.gx) + Math.abs(b.gy - extractCoord.gy);
        return db - da;
      });
    const bankCoord = rng.pick(bankCandidates.slice(0, 3));

    // Place Fence roughly mid-distance so routing Bank -> Fence -> Extract feels great
    const remainingAfterBank = coords.filter(
      (c) =>
        !(c.gx === extractCoord.gx && c.gy === extractCoord.gy) &&
        !(c.gx === bankCoord.gx && c.gy === bankCoord.gy)
    );
    const fenceCandidates = remainingAfterBank.filter((c) => {
      const dExtract = Math.abs(c.gx - extractCoord.gx) + Math.abs(c.gy - extractCoord.gy);
      const dBank = Math.abs(c.gx - bankCoord.gx) + Math.abs(c.gy - bankCoord.gy);
      return dExtract >= 1 && dBank >= 1;
    });
    const fenceCoord = rng.pick(fenceCandidates.length ? fenceCandidates : remainingAfterBank);

    const poolCoords = rng.shuffle(
      remainingAfterBank.filter((c) => !(c.gx === fenceCoord.gx && c.gy === fenceCoord.gy))
    );

    const typeMap = new Map();
    const key = (gx, gy) => `${gx},${gy}`;
    typeMap.set(key(extractCoord.gx, extractCoord.gy), "extract_lot");
    typeMap.set(key(bankCoord.gx, bankCoord.gy), "bank");
    typeMap.set(key(fenceCoord.gx, fenceCoord.gy), "fence_alley");

    const fillerTypes = [
      "jewelry",
      "jewelry",
      "electronics",
      "electronics",
      "corner_store",
      "corner_store",
      "corner_store",
      "corner_store",
      "atm_plaza",
      "atm_plaza",
      "park",
      "park",
      "park"
    ];
    const shuffledFillers = rng.shuffle(fillerTypes);
    poolCoords.forEach((c, idx) => {
      typeMap.set(key(c.gx, c.gy), shuffledFillers[idx % shuffledFillers.length]);
    });

    let lootId = 0;
    let camId = 0;
    let civId = 0;
    let lockDoorId = 0;
    let fenceZone = null;
    let extractZone = null;
    let spawn = { x: roadCentersX[0], y: roadCentersY[0] };

    const addLoot = (lotId, x, y, itemId) => {
      lootSockets.push({ id: `l_${lootId++}`, lotId, x, y, itemId });
    };

    const addCam = (lotId, x, y, baseAngle, sweep = 0.9, range = 180) => {
      cameras.push({ id: `c_${camId++}`, lotId, x, y, baseAngle, sweep, range, speed: rng.range(0.75, 1.1) });
    };

    const addCiv = (lotId, x, y, role = "clerk", facing = Math.PI / 2) => {
      civilians.push({ id: `civ_${civId++}`, lotId, x, y, role, facing });
    };

    const addLockedDoor = (lotId, x, y, w, h, orientation = "h", pickTime = 2.4, label = "Back Door") => {
      lockedDoors.push({
        id: `ld_${lockDoorId++}`,
        lotId,
        x,
        y,
        w,
        h,
        orientation,
        pickTime,
        label
      });
    };

    const addPartitionWithLockedDoor = (lotId, bx, bw, wallT, partY, partH, doorCenterX, doorW, pickTime, label) => {
      const leftX = bx + wallT;
      const rightEdge = bx + bw - wallT;
      const gapStart = doorCenterX - doorW / 2;
      const gapEnd = doorCenterX + doorW / 2;
      if (gapStart > leftX) {
        walls.push({ x: leftX, y: partY, w: gapStart - leftX, h: partH, kind: "building" });
      }
      if (rightEdge > gapEnd) {
        walls.push({ x: gapEnd, y: partY, w: rightEdge - gapEnd, h: partH, kind: "building" });
      }
      addLockedDoor(lotId, gapStart, partY, doorW, partH, "h", pickTime, label);
    };

    // 4. Construct each lot from its modular archetype
    for (const { gx, gy } of coords) {
      const lx = roadW + gx * (lotSize + roadW);
      const ly = roadW + gy * (lotSize + roadW);
      const cx = lx + lotSize / 2;
      const cy = ly + lotSize / 2;
      const type = typeMap.get(key(gx, gy));
      const lotId = `lot_${gx}_${gy}`;

      // Every lot starts with a raised sidewalk base
      zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });

      if (type === "extract_lot") {
        // Getaway van staging plaza + small corner kiosk so even block 1 has action
        const zx = lx + 42;
        const zy = ly + 42;
        const zw = 170;
        const zh = 128;
        zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
        extractZone = { x: zx, y: zy, w: zw, h: zh };
        spawn = { x: zx + zw / 2, y: zy + zh + 34 };

        // Van obstacle parked near top edge of extract zone
        props.push({ kind: "van", x: zx + 26, y: zy + 20, w: 116, h: 52 });
        walls.push({ x: zx + 26, y: zy + 20, w: 116, h: 52, kind: "vehicle" });

        // Small planter hedge & bonus street ATM on opposite corner of lot
        walls.push({ x: lx + lotSize - 118, y: ly + lotSize - 70, w: 80, h: 24, kind: "hedge" });
        addLoot(lotId, lx + lotSize - 76, ly + lotSize - 102, "atm_cash");

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 0,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: null,
          doors: [],
          isIndoor: false,
          label: "GETAWAY"
        });
      } else if (type === "fence_alley") {
        // Two flanking brick buildings with a dark central alley cut-through housing the Fence!
        const alleyW = 112;
        const wingW = (lotSize - pad * 2 - alleyW) / 2;
        const wingH = lotSize - pad * 2;
        const leftX = lx + pad;
        const rightX = lx + pad + wingW + alleyW;
        const wingY = ly + pad;

        zones.push({ kind: "alley", x: leftX + wingW, y: ly, w: alleyW, h: lotSize });
        walls.push({ x: leftX, y: wingY, w: wingW, h: wingH, kind: "building" });
        walls.push({ x: rightX, y: wingY, w: wingW, h: wingH, kind: "building" });

        // Fence garage bay centered inside the alley
        const fx = leftX + wingW + 8;
        const fy = cy - 62;
        const fw = alleyW - 16;
        const fh = 124;
        zones.push({ kind: "fence", x: fx, y: fy, w: fw, h: fh });
        fenceZone = { x: fx, y: fy, w: fw, h: fh };

        // Optional alley node so cops occasionally swing near (not dead inside)
        patrolNodes.push({ id: patrolNodes.length, x: cx, y: ly + 10, kind: "alley" });

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 0,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: leftX, y: wingY, w: wingW, h: wingH },
          extraRect: { x: rightX, y: wingY, w: wingW, h: wingH },
          doors: [],
          isIndoor: false,
          label: "FENCE ALLEY"
        });
      } else if (type === "park") {
        zones.push({ kind: "park", x: lx + 16, y: ly + 16, w: lotSize - 32, h: lotSize - 32 });
        // Cross stone paths for quick escapes
        zones.push({ kind: "sidewalk", x: cx - 32, y: ly + 16, w: 64, h: lotSize - 32 });
        zones.push({ kind: "sidewalk", x: lx + 16, y: cy - 32, w: lotSize - 32, h: 64 });

        // Corner hedges & tree trunks (sightline breakers!)
        const hSize = 62;
        const offsets = [
          [lx + 42, ly + 42],
          [lx + lotSize - 42 - hSize, ly + 42],
          [lx + 42, ly + lotSize - 42 - hSize],
          [lx + lotSize - 42 - hSize, ly + lotSize - 42 - hSize]
        ];
        offsets.forEach(([ox, oy]) => {
          walls.push({ x: ox + 10, y: oy + 10, w: hSize - 20, h: hSize - 20, kind: "hedge" });
          props.push({ kind: "tree", x: ox + hSize / 2, y: oy + hSize / 2, r: 34 });
        });
        props.push({ kind: "fountain", x: cx, y: cy, r: 22 });
        walls.push({ x: cx - 18, y: cy - 18, w: 36, h: 36, kind: "pillar" });

        // Occasional dropped cash or street ATM on park corner
        addLoot(lotId, cx + 52, ly + 46, "register_cash");

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: null,
          doors: [],
          isIndoor: false,
          label: "PLAZA PARK"
        });
      } else if (type === "atm_plaza") {
        // Semi-open urban lot with two kiosks & side alley cover
        const bx = lx + 86;
        const by = ly + 96;
        const bw = 268;
        const bh = 186;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "plaza" });
        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "N", x: cx, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        walls.push({ x: cx - 22, y: by + bh / 2 - 12, w: 44, h: 24, kind: "counter" });

        addLoot(lotId, bx + 58, by + 62, "atm_cash");
        addLoot(lotId, bx + bw - 58, by + 62, "atm_cash");
        addLoot(lotId, lx + 86, ly + lotSize - 64, "phone_box");
        addCam(lotId, bx + 20, by + bh + 12, Math.PI * 0.48, 0.7, 175);
        addCiv(lotId, cx, by + 48, "attendant", Math.PI / 2);

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "ATM DEPOT"
        });
      } else if (type === "corner_store") {
        // Bigger Quick Mart with sealed north back room + pickable back entrance
        const bx = lx + 40;
        const by = ly + 44;
        const bw = lotSize - 80;
        const bh = lotSize - 88;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "store" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 100 });

        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "W", x: bx, y: by + 232, w: dw },
          { side: "N", x: cx, y: by, w: dw } // locked back entrance
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.1, "Back Entrance");

        // Partition separating back storage room from public sales floor, with a locked interior door
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 116, wt, cx, dw, 2.1, "Backroom Door");

        // Shelving & aisles
        walls.push({ x: bx + 62, y: by + 178, w: 22, h: 92, kind: "counter" });
        walls.push({ x: bx + bw - 84, y: by + 178, w: 22, h: 92, kind: "counter" });

        // Back room valuables
        addLoot(lotId, cx - 64, by + 64, "watch_tray");
        addLoot(lotId, cx + 64, by + 64, "register_cash");
        // Public floor loot
        addLoot(lotId, bx + 128, by + bh - 62, "register_cash");
        addLoot(lotId, bx + bw - 128, by + bh - 62, "phone_box");
        addCiv(lotId, cx, by + 176, "clerk", Math.PI / 2);

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "QUICK MART"
        });
      } else if (type === "electronics") {
        // Bigger Tech Haus with sealed north stock room + pickable back entrance
        const bx = lx + 36;
        const by = ly + 40;
        const bw = lotSize - 72;
        const bh = lotSize - 80;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "tech" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const doors = [
          { side: "W", x: bx, y: by + 238, w: dw },
          { side: "E", x: bx + bw, y: by + 238, w: dw },
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "N", x: cx, y: by, w: dw } // locked back entrance
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.5, "Stockroom Door");

        // Partition separating stock room from public showroom, with a locked interior door
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dw, 2.5, "Interior Stock Door");

        // Display island
        walls.push({ x: cx - 64, y: by + 206, w: 128, h: 24, kind: "counter" });

        // Stockroom high-value loot
        addLoot(lotId, cx - 70, by + 66, "gpu_crate");
        addLoot(lotId, cx + 70, by + 66, "diamond_case");
        // Showroom loot
        addLoot(lotId, cx - 98, by + 170, "phone_box");
        addLoot(lotId, cx + 98, by + 170, "gpu_crate");
        addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);
        addCiv(lotId, cx, by + 278, "clerk", -Math.PI / 2);

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "TECH HAUS"
        });
      } else if (type === "jewelry") {
        // Bigger Jewelers with sealed VIP back room + pickable back entrance
        const bx = lx + 36;
        const by = ly + 40;
        const bw = lotSize - 72;
        const bh = lotSize - 80;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "jewelry" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "E", x: bx + bw, y: by + 244, w: dw },
          { side: "W", x: bx, y: by + 244, w: dw },
          { side: "N", x: cx, y: by, w: dw } // locked back entrance
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.75, "VIP Back Door");

        // Partition separating VIP room from public showroom, with a locked interior door
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dw, 2.75, "Interior VIP Door");
        walls.push({ x: cx - 22, y: by + 216, w: 44, h: 44, kind: "counter" });

        // VIP back room valuables
        addLoot(lotId, cx - 64, by + 66, "diamond_case");
        addLoot(lotId, cx + 64, by + 66, "gold_bar");
        // Showroom cases
        addLoot(lotId, bx + 86, by + bh - 64, "watch_tray");
        addLoot(lotId, bx + bw - 86, by + bh - 64, "watch_tray");
        addCam(lotId, bx + bw - 26, by + 150, Math.PI * 0.75, 0.72, 205);
        addCiv(lotId, cx, by + 174, "jeweler", Math.PI / 2);

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "JEWELERS"
        });
      } else if (type === "bank") {
        // Premier Tier-3 target with vault room, lobby columns, and a locked back service entrance
        const bx = lx + 30;
        const by = ly + 36;
        const bw = lotSize - 60;
        const bh = lotSize - 72;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "bank" });
        zones.push({ kind: "vault", x: bx + 48, y: by + wt, w: bw - 96, h: 116 });

        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw + 8 },
          { side: "W", x: bx, y: by + bh - 82, w: dw },
          { side: "E", x: bx + bw, y: by + bh - 82, w: dw },
          { side: "N", x: cx, y: by, w: dw } // locked back vault-annex door
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 3.2, "Vault Service Door");

        // Vault bulkhead walls with a locked interior Vault Door facing the public lobby
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dw + 12, 3.4, "Vault Door");

        // Marble lobby pillars
        walls.push({ x: bx + 92, y: by + bh - 122, w: 26, h: 26, kind: "pillar" });
        walls.push({ x: bx + bw - 118, y: by + bh - 122, w: 26, h: 26, kind: "pillar" });

        addLoot(lotId, cx - 72, by + 70, "gold_bar");
        addLoot(lotId, cx + 72, by + 70, "bearer_bonds");
        addLoot(lotId, cx, by + 68, "diamond_case");
        addLoot(lotId, cx, by + 190, "atm_cash");

        addCam(lotId, bx + 28, by + 166, Math.PI * 0.16, 0.65, 225);
        addCam(lotId, bx + bw - 28, by + 166, Math.PI * 0.84, 0.65, 225);
        addCiv(lotId, cx, by + 260, "teller", Math.PI / 2);

        lots.push({
          id: lotId,
          gx,
          gy,
          type,
          tier: 3,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "METRO BANK"
        });
      }
    }

    // Halve total security cameras (seed-deterministic; keep at least 1 bank camera if present)
    const targetCamCount = Math.max(1, Math.floor(cameras.length / 2));
    const bankCams = cameras.filter((c) => {
      const lot = lots.find((l) => l.id === c.lotId);
      return lot && lot.type === "bank";
    });
    const otherCams = rng.shuffle(cameras.filter((c) => !bankCams.includes(c)));
    const keptCameras = [];
    if (bankCams.length > 0 && keptCameras.length < targetCamCount) {
      keptCameras.push(rng.pick(bankCams));
    }
    for (const c of otherCams) {
      if (keptCameras.length >= targetCamCount) break;
      keptCameras.push(c);
    }

    // Outer world boundary walls (thin border)
    const hotCategory = rng.pick(HOT_CATEGORIES);

    return {
      version: 1,
      seed,
      world: { width: worldW, height: worldH, gridCols: cols, gridRows: rows, roadWidth: roadW, lotSize },
      lots,
      zones,
      walls,
      props,
      lootSockets,
      cameras: keptCameras,
      civilians,
      lockedDoors,
      patrolNodes,
      patrolEdges,
      roadCentersX,
      roadCentersY,
      spawn,
      fenceZone,
      extractZone,
      hotCategory: hotCategory.id,
      hotCategoryName: hotCategory.name,
      hotCategoryColor: hotCategory.color
    };
  }

  function exportBlueprint(bp) {
    return {
      version: bp.version,
      seed: bp.seed,
      world: bp.world,
      hotCategory: bp.hotCategory,
      spawn: bp.spawn,
      fenceZone: bp.fenceZone,
      extractZone: bp.extractZone,
      lots: bp.lots.map((l) => ({
        id: l.id,
        gx: l.gx,
        gy: l.gy,
        type: l.type,
        tier: l.tier,
        label: l.label,
        doors: l.doors
      })),
      counts: {
        zones: bp.zones.length,
        walls: bp.walls.length,
        lootSockets: bp.lootSockets.length,
        cameras: bp.cameras.length,
        civilians: (bp.civilians || []).length,
        lockedDoors: (bp.lockedDoors || []).length,
        patrolNodes: bp.patrolNodes.length
      }
    };
  }

  window.TF.blueprint = { buildCityBlueprint, exportBlueprint };
})();
