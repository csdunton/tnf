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

  // Helper: add a vertical interior wall with an open doorway gap
  function addVerticalWallWithDoor(walls, x, yStart, yEnd, t, doorCenterY, doorW) {
    const gs = doorCenterY - doorW / 2;
    const ge = doorCenterY + doorW / 2;
    if (gs > yStart) walls.push({ x, y: yStart, w: t, h: gs - yStart, kind: "building" });
    if (yEnd > ge) walls.push({ x, y: ge, w: t, h: yEnd - ge, kind: "building" });
  }

  // Helper: add a horizontal interior wall with an open doorway gap
  function addHorizontalWallWithDoor(walls, y, xStart, xEnd, t, doorCenterX, doorW) {
    const gs = doorCenterX - doorW / 2;
    const ge = doorCenterX + doorW / 2;
    if (gs > xStart) walls.push({ x: xStart, y, w: gs - xStart, h: t, kind: "building" });
    if (xEnd > ge) walls.push({ x: ge, y, w: xEnd - ge, h: t, kind: "building" });
  }

  const MULTI_THEMES = {
    corner_store: {
      floorTheme: "store",
      tier: 1,
      pickTime: 2.1,
      civRole: "clerk",
      deskStyle: "register",
      mergedLabel: "SUPER MART",
      walkwayLabel: "MART ARCADE",
      vaultLoot: ["watch_tray", "register_cash"],
      extraRoomLoot: ["phone_box", "register_cash"],
      wing1Loot: ["phone_box"],
      wing2Loot: ["register_cash", "phone_box"],
      hasRegisterOnDesk: true
    },
    electronics: {
      floorTheme: "tech",
      tier: 2,
      pickTime: 2.5,
      civRole: "clerk",
      deskStyle: "tech",
      mergedLabel: "TECH COMPLEX",
      walkwayLabel: "TECH WALK",
      vaultLoot: ["gpu_crate", "diamond_case"],
      extraRoomLoot: ["gpu_crate", "phone_box"],
      wing1Loot: ["phone_box"],
      wing2Loot: ["gpu_crate", "phone_box"],
      hasRegisterOnDesk: false
    },
    jewelry: {
      floorTheme: "jewelry",
      tier: 2,
      pickTime: 2.75,
      civRole: "jeweler",
      deskStyle: "jewelry",
      mergedLabel: "JEWEL GALLERY",
      walkwayLabel: "GEM COURT",
      vaultLoot: ["diamond_case", "gold_bar"],
      extraRoomLoot: ["watch_tray", "diamond_case"],
      wing1Loot: ["watch_tray"],
      wing2Loot: ["watch_tray", "register_cash"],
      hasRegisterOnDesk: false
    },
    atm_plaza: {
      floorTheme: "plaza",
      tier: 1,
      pickTime: 2.2,
      civRole: "attendant",
      deskStyle: "reception",
      mergedLabel: "ATM CENTER",
      walkwayLabel: "ATM PASSAGE",
      vaultLoot: ["atm_cash", "register_cash"],
      extraRoomLoot: ["atm_cash", "phone_box"],
      wing1Loot: ["atm_cash"],
      wing2Loot: ["atm_cash", "phone_box"],
      hasRegisterOnDesk: false
    },
    bank: {
      floorTheme: "bank",
      tier: 3,
      pickTime: 3.3,
      civRole: "teller",
      deskStyle: "bank",
      mergedLabel: "GRAND BANK",
      walkwayLabel: "BANK PLAZA",
      vaultLoot: ["gold_bar", "bearer_bonds", "diamond_case"],
      extraRoomLoot: ["atm_cash", "bearer_bonds"],
      wing1Loot: ["atm_cash"],
      wing2Loot: ["atm_cash", "register_cash"],
      hasRegisterOnDesk: false
    }
  };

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
    const props = [];

    // 1. Road network background
    zones.push({ kind: "road", x: 0, y: 0, w: worldW, h: worldH });

    const roadCentersX = [];
    for (let i = 0; i <= cols; i++) roadCentersX.push(i * (lotSize + roadW) + roadW / 2);
    const roadCentersY = [];
    for (let j = 0; j <= rows; j++) roadCentersY.push(j * (lotSize + roadW) + roadW / 2);

    // 2. Road intersection nodes & blocked-edge-aware connectivity helper
    const patrolNodes = [];
    const nodeIndex = (ix, iy) => iy * (cols + 1) + ix;
    const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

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

    const totalRoadNodes = patrolNodes.length;
    function isRoadGraphConnected(blockedSet) {
      const adj = Array.from({ length: totalRoadNodes }, () => []);
      for (let iy = 0; iy <= rows; iy++) {
        for (let ix = 0; ix <= cols; ix++) {
          const u = nodeIndex(ix, iy);
          if (ix < cols) {
            const v = nodeIndex(ix + 1, iy);
            if (!blockedSet.has(edgeKey(u, v))) {
              adj[u].push(v);
              adj[v].push(u);
            }
          }
          if (iy < rows) {
            const v = nodeIndex(ix, iy + 1);
            if (!blockedSet.has(edgeKey(u, v))) {
              adj[u].push(v);
              adj[v].push(u);
            }
          }
        }
      }
      for (let i = 0; i < totalRoadNodes; i++) {
        if (adj[i].length < 2) return false;
      }
      const visited = new Set([0]);
      const queue = [0];
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const nxt of adj[cur]) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      return visited.size === totalRoadNodes;
    }

    // 3. Footprint planning: extract + fence + 3 multi-tile footprints (2x1 & 1x2, walkway & merged)
    const occupied = Array.from({ length: rows }, () => Array(cols).fill(false));
    const blockedEdges = new Set();
    const footprints = [];

    // Reserve Extract on one outer corner lot
    const cornerCoords = [
      { gx: 0, gy: 0 },
      { gx: cols - 1, gy: 0 },
      { gx: 0, gy: rows - 1 },
      { gx: cols - 1, gy: rows - 1 }
    ];
    const extractCoord = rng.pick(cornerCoords);
    occupied[extractCoord.gy][extractCoord.gx] = true;
    footprints.push({
      gx: extractCoord.gx,
      gy: extractCoord.gy,
      spanW: 1,
      spanH: 1,
      gapMode: null,
      cells: [{ gx: extractCoord.gx, gy: extractCoord.gy }],
      fixedType: "extract_lot",
      type: "extract_lot"
    });

    // Reserve Fence at mid-distance from Extract (prefer not the farthest corner)
    const fenceCandidates = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (occupied[gy][gx]) continue;
        const d = Math.abs(gx - extractCoord.gx) + Math.abs(gy - extractCoord.gy);
        if (d >= 2 && d <= 4) fenceCandidates.push({ gx, gy });
      }
    }
    if (!fenceCandidates.length) {
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!occupied[gy][gx]) fenceCandidates.push({ gx, gy });
        }
      }
    }
    const fenceCoord = rng.pick(fenceCandidates);
    occupied[fenceCoord.gy][fenceCoord.gx] = true;
    footprints.push({
      gx: fenceCoord.gx,
      gy: fenceCoord.gy,
      spanW: 1,
      spanH: 1,
      gapMode: null,
      cells: [{ gx: fenceCoord.gx, gy: fenceCoord.gy }],
      fixedType: "fence_alley",
      type: "fence_alley"
    });

    // Multi-tile pair picker checking road graph connectivity
    function pickPair(orientation) {
      const candidates = [];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (orientation === "h") {
            if (gx + 1 >= cols || occupied[gy][gx] || occupied[gy][gx + 1]) continue;
            const e = edgeKey(nodeIndex(gx + 1, gy), nodeIndex(gx + 1, gy + 1));
            const nextBlocked = new Set(blockedEdges);
            nextBlocked.add(e);
            if (isRoadGraphConnected(nextBlocked)) {
              candidates.push({ gx, gy, spanW: 2, spanH: 1, edge: e, cells: [{ gx, gy }, { gx: gx + 1, gy }] });
            }
          } else {
            if (gy + 1 >= rows || occupied[gy][gx] || occupied[gy + 1][gx]) continue;
            const e = edgeKey(nodeIndex(gx, gy + 1), nodeIndex(gx + 1, gy + 1));
            const nextBlocked = new Set(blockedEdges);
            nextBlocked.add(e);
            if (isRoadGraphConnected(nextBlocked)) {
              candidates.push({ gx, gy, spanW: 1, spanH: 2, edge: e, cells: [{ gx, gy }, { gx, gy: gy + 1 }] });
            }
          }
        }
      }
      if (!candidates.length) return null;
      return rng.pick(candidates);
    }

    function placeMultiTile(orientation, gapMode) {
      const chosen = pickPair(orientation);
      if (!chosen) return false;
      for (const c of chosen.cells) occupied[c.gy][c.gx] = true;
      blockedEdges.add(chosen.edge);
      footprints.push({
        gx: chosen.gx,
        gy: chosen.gy,
        spanW: chosen.spanW,
        spanH: chosen.spanH,
        gapMode,
        cells: chosen.cells,
        fixedType: null,
        type: null
      });
      return true;
    }

    // Guarantee at least one 2x1 wide, one 1x2 tall, one walkway, and one merged
    const firstGap = rng.next() < 0.5 ? "walkway" : "merged";
    const secondGap = firstGap === "walkway" ? "merged" : "walkway";
    placeMultiTile("h", firstGap);
    placeMultiTile("v", secondGap);

    // Try a 3rd multi-tile building with random orientation & gap mode
    const thirdOrient = rng.next() < 0.5 ? "h" : "v";
    const thirdGap = rng.next() < 0.5 ? "walkway" : "merged";
    if (!placeMultiTile(thirdOrient, thirdGap)) {
      placeMultiTile(thirdOrient === "h" ? "v" : "h", thirdGap);
    }

    // Fill remaining unoccupied cells with 1x1 footprints
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (occupied[gy][gx]) continue;
        occupied[gy][gx] = true;
        footprints.push({
          gx,
          gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          cells: [{ gx, gy }],
          fixedType: null,
          type: null
        });
      }
    }

    // Populate patrolEdges omitting blocked interior road edges
    const patrolEdges = [];
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (ix < cols) {
          const v = nodeIndex(ix + 1, iy);
          if (!blockedEdges.has(edgeKey(u, v))) patrolEdges.push([u, v]);
        }
        if (iy < rows) {
          const v = nodeIndex(ix, iy + 1);
          if (!blockedEdges.has(edgeKey(u, v))) patrolEdges.push([u, v]);
        }
      }
    }

    // Place staggered streetlights along every active road segment
    for (const [a, b] of patrolEdges) {
      const na = patrolNodes[a];
      const nb = patrolNodes[b];
      if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
      const dx = nb.x - na.x;
      const dy = nb.y - na.y;
      const len = Math.hypot(dx, dy);
      if (len < 10) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const placements = [
        { t: 0.25, side: 1 },
        { t: 0.75, side: -1 }
      ];
      for (const pl of placements) {
        const mx = na.x + dx * pl.t;
        const my = na.y + dy * pl.t;
        let curbOff = roadW / 2 + 2;
        let px = mx + nx * pl.side * curbOff;
        let py = my + ny * pl.side * curbOff;
        if (px < 6 || px > worldW - 6 || py < 6 || py > worldH - 6) {
          curbOff = roadW / 2 - 6;
          px = mx + nx * pl.side * curbOff;
          py = my + ny * pl.side * curbOff;
        }
        const lampX = px - nx * pl.side * 18;
        const lampY = py - ny * pl.side * 18;
        props.push({ kind: "streetlight", x: px, y: py, lampX, lampY });
      }
    }

    // Assign Bank to one of the top 3 non-fixed footprints farthest from Extract
    const bankCandidates = footprints
      .filter((fp) => fp.fixedType === null)
      .map((fp) => ({
        fp,
        dist: Math.min(...fp.cells.map((c) => Math.abs(c.gx - extractCoord.gx) + Math.abs(c.gy - extractCoord.gy)))
      }))
      .sort((a, b) => b.dist - a.dist);
    if (bankCandidates.length > 0) {
      const bankPick = rng.pick(bankCandidates.slice(0, 3)).fp;
      bankPick.fixedType = "bank";
      bankPick.type = "bank";
    }

    // Build footprint orthogonal adjacency list
    const fpAdj = footprints.map(() => []);
    for (let i = 0; i < footprints.length; i++) {
      for (let j = i + 1; j < footprints.length; j++) {
        let adjacent = false;
        for (const a of footprints[i].cells) {
          for (const b of footprints[j].cells) {
            if (Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) === 1) {
              adjacent = true;
              break;
            }
          }
          if (adjacent) break;
        }
        if (adjacent) {
          fpAdj[i].push(j);
          fpAdj[j].push(i);
        }
      }
    }

    // Strict no-orthogonally-adjacent same-type solver (seeded backtracking)
    const multiDomain = ["electronics", "jewelry", "corner_store", "atm_plaza"];
    const singleDomain = ["corner_store", "electronics", "jewelry", "atm_plaza", "park"];
    const quotas = { corner_store: 3, electronics: 2, jewelry: 2, atm_plaza: 2, park: 2 };
    const used = { corner_store: 0, electronics: 0, jewelry: 0, atm_plaza: 0, park: 0 };

    const unassigned = [];
    for (let i = 0; i < footprints.length; i++) {
      if (footprints[i].fixedType === null) unassigned.push(i);
    }
    unassigned.sort((a, b) => {
      const ma = footprints[a].spanW > 1 || footprints[a].spanH > 1 ? 1 : 0;
      const mb = footprints[b].spanW > 1 || footprints[b].spanH > 1 ? 1 : 0;
      if (mb !== ma) return mb - ma;
      return fpAdj[b].length - fpAdj[a].length;
    });

    function solve(idx) {
      if (idx >= unassigned.length) return true;
      const fi = unassigned[idx];
      const fp = footprints[fi];
      const isMulti = fp.spanW > 1 || fp.spanH > 1;
      const domain = isMulti ? multiDomain : singleDomain;

      const blocked = new Set();
      for (const ni of fpAdj[fi]) {
        if (footprints[ni].type) blocked.add(footprints[ni].type);
      }

      const valid = domain.filter((t) => !blocked.has(t));
      if (!valid.length) return false;

      const shuffled = rng.shuffle(valid);
      shuffled.sort((a, b) => {
        const ua = used[a] < quotas[a] ? 0 : 1;
        const ub = used[b] < quotas[b] ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return used[a] - used[b];
      });

      for (const t of shuffled) {
        fp.type = t;
        used[t]++;
        if (solve(idx + 1)) return true;
        used[t]--;
        fp.type = null;
      }
      return false;
    }

    solve(0);

    // Fallback safety in case any seed somehow left a footprint null
    for (const fp of footprints) {
      if (!fp.type) {
        const fi = footprints.indexOf(fp);
        const blocked = new Set(fpAdj[fi].map((ni) => footprints[ni].type).filter(Boolean));
        const pool = fp.spanW > 1 || fp.spanH > 1 ? multiDomain : singleDomain;
        fp.type = pool.find((t) => !blocked.has(t)) || "corner_store";
      }
    }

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

    const addDesk = (lotId, x, y, w, h, orientation, style, hasRegister = false) => {
      walls.push({ x, y, w, h, kind: "counter" });
      props.push({ kind: "desk", x, y, w, h, orientation, style, hasRegister, lotId });
    };

    const addBollard = (x, y) => {
      walls.push({ x, y, w: 16, h: 16, kind: "pillar" });
      props.push({ kind: "bollard", x: x + 8, y: y + 8, r: 8 });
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

    // Helper: place loot cleanly (adding a counter beneath standalone register_cash so it never floats on bare floor)
    const addThemedLoot = (lotId, x, y, itemId) => {
      if (itemId === "register_cash") {
        walls.push({ x: x - 20, y: y - 10, w: 40, h: 20, kind: "counter" });
      }
      addLoot(lotId, x, y, itemId);
    };

    // 4. Multi-tile building builder (2x1 & 1x2, walkway & merged)
    function buildMultiTileBuilding(fp, lx, ly) {
      const lotId = `lot_${fp.gx}_${fp.gy}`;
      const type = fp.type;
      const cfg = MULTI_THEMES[type] || MULTI_THEMES.corner_store;
      const isWide = fp.spanW === 2 && fp.spanH === 1;
      const isWalkway = fp.gapMode === "walkway";
      const totalW = fp.spanW * lotSize + (fp.spanW - 1) * roadW;
      const totalH = fp.spanH * lotSize + (fp.spanH - 1) * roadW;
      const label = isWalkway ? cfg.walkwayLabel : cfg.mergedLabel;

      if (isWide && isWalkway) {
        // 2x1 with pedestrian walkway where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
        zones.push({ kind: "sidewalk", x: lx + lotSize + roadW, y: ly, w: lotSize, h: lotSize });
        const walkwayRect = { x: lx + lotSize, y: ly, w: roadW, h: lotSize };
        zones.push({ kind: "walkway", ...walkwayRect, orientation: "v" });

        // Corner bollards leaving an 80px pedestrian opening
        addBollard(lx + 448, ly + 8);
        addBollard(lx + 528, ly + 8);
        addBollard(lx + 448, ly + 416);
        addBollard(lx + 528, ly + 416);

        // Left Wing with locked north backroom
        const bx1 = lx + 36;
        const by1 = ly + 40;
        const bw1 = 368;
        const bh1 = 360;
        const cx1 = lx + 220;
        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

        const doors1 = [
          { side: "S", x: cx1, y: by1 + bh1, w: dw },
          { side: "W", x: bx1, y: by1 + 244, w: dw },
          { side: "E", x: bx1 + bw1, y: by1 + 244, w: dw },
          { side: "N", x: cx1, y: by1, w: dw }
        ];
        addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1);
        addLockedDoor(lotId, cx1 - dw / 2, by1, dw, wt, "h", cfg.pickTime, "Back Entrance");
        addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx1, dw, cfg.pickTime, "Backroom Door");

        addDesk(lotId, lx + 164, by1 + 196, 112, 22, "h", cfg.deskStyle, cfg.hasRegisterOnDesk);
        addCiv(lotId, cx1, by1 + 174, cfg.civRole, Math.PI / 2);

        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx1 - 80, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx1, by1 + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx1 + 80, by1 + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx1 - 68, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx1 + 68, by1 + 66, cfg.vaultLoot[1]);
        }
        if (cfg.hasRegisterOnDesk) {
          addLoot(lotId, cx1, by1 + 207, "register_cash");
        }
        addThemedLoot(lotId, bx1 + 84, by1 + bh1 - 60, cfg.wing1Loot[0]);

        // Right Wing (public gallery facing walkway)
        const bx2 = lx + 588;
        const by2 = ly + 40;
        const bw2 = 368;
        const bh2 = 360;
        const cx2 = lx + 772;
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        const doors2 = [
          { side: "W", x: bx2, y: by2 + 244, w: dw },
          { side: "S", x: cx2, y: by2 + bh2, w: dw },
          { side: "E", x: bx2 + bw2, y: by2 + 244, w: dw }
        ];
        addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2);

        addDesk(lotId, lx + 716, by2 + 104, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx2, by2 + 80, cfg.civRole, Math.PI / 2);

        addThemedLoot(lotId, bx2 + 86, by2 + bh2 - 64, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx2 + bw2 - 86, by2 + bh2 - 64, cfg.wing2Loot[1]);
        addCam(lotId, bx2 + bw2 - 26, by2 + 34, Math.PI * 0.72, 0.7, 215);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          walkwayRect,
          buildingRect: { x: bx1, y: by1, w: bw1, h: bh1 },
          extraRect: { x: bx2, y: by2, w: bw2, h: bh2 },
          doors: [...doors1, ...doors2],
          isIndoor: true,
          label
        });
      } else if (isWide && !isWalkway) {
        // 2x1 merged building with extra interior room where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        const bx = lx + 36;
        const by = ly + 40;
        const bw = 920;
        const bh = 360;
        const cx1 = lx + 220;
        const cx2 = lx + 772;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
        zones.push({ kind: "extra_room", x: lx + 420, y: by + wt, w: 168, h: bh - wt * 2, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: lx + 604, y: by + wt, w: 336, h: 102 });

        const doors = [
          { side: "S", x: cx1, y: by + bh, w: dw },
          { side: "W", x: bx, y: by + 236, w: dw },
          { side: "S", x: cx2, y: by + bh, w: dw },
          { side: "E", x: bx + bw, y: by + 236, w: dw },
          { side: "N", x: cx2, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);

        // Two interior vertical partitions framing the center extra room with open 68px doorways
        addVerticalWallWithDoor(walls, lx + 404, by + wt, by + bh - wt, wt, by + 236, 68);
        addVerticalWallWithDoor(walls, lx + 588, by + wt, by + bh - wt, wt, by + 236, 68);

        // East Wing dual locked doors (exterior north + interior vault partition)
        addLockedDoor(lotId, cx2 - dw / 2, by, dw, wt, "h", cfg.pickTime, "Back Entrance");
        addPartitionWithLockedDoor(lotId, lx + 604 - wt, 336 + wt * 2, wt, by + 118, wt, cx2, dw, cfg.pickTime, "Vault Door");

        // West Wing reception/checkout desk + employee #1
        addDesk(lotId, lx + 164, by + 132, 112, 22, "h", cfg.deskStyle, cfg.hasRegisterOnDesk);
        addCiv(lotId, cx1, by + 108, cfg.civRole, Math.PI / 2);
        if (cfg.hasRegisterOnDesk) {
          addLoot(lotId, cx1, by + 143, "register_cash");
        }
        addThemedLoot(lotId, cx1 - 80, by + bh - 62, cfg.wing1Loot[0]);

        // Center Extra Room loot (where the road used to be!)
        addThemedLoot(lotId, lx + 504, by + 104, cfg.extraRoomLoot[0]);
        addThemedLoot(lotId, lx + 504, by + bh - 86, cfg.extraRoomLoot[1]);

        // East Wing desk + employee #2 + vault loot
        addDesk(lotId, lx + 716, by + 206, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx2, by + 182, cfg.civRole, Math.PI / 2);

        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx2 - 80, by + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx2, by + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx2 + 80, by + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx2 - 68, by + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx2 + 68, by + 66, cfg.vaultLoot[1]);
        }
        addThemedLoot(lotId, cx2 + 86, by + bh - 62, cfg.wing2Loot[0]);
        addCam(lotId, bx + bw - 26, by + 152, Math.PI * 0.78, 0.7, 215);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label
        });
      } else if (!isWide && isWalkway) {
        // 1x2 with horizontal pedestrian walkway where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
        zones.push({ kind: "sidewalk", x: lx, y: ly + lotSize + roadW, w: lotSize, h: lotSize });
        const walkwayRect = { x: lx, y: ly + lotSize, w: lotSize, h: roadW };
        zones.push({ kind: "walkway", ...walkwayRect, orientation: "h" });

        // Corner bollards leaving an 80px pedestrian opening
        addBollard(lx + 8, ly + 448);
        addBollard(lx + 8, ly + 528);
        addBollard(lx + 416, ly + 448);
        addBollard(lx + 416, ly + 528);

        const cx = lx + lotSize / 2;

        // North Wing with locked backroom
        const bx1 = lx + 36;
        const by1 = ly + 40;
        const bw1 = 368;
        const bh1 = 360;
        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

        const doors1 = [
          { side: "S", x: cx, y: by1 + bh1, w: dw },
          { side: "W", x: bx1, y: by1 + 244, w: dw },
          { side: "E", x: bx1 + bw1, y: by1 + 244, w: dw },
          { side: "N", x: cx, y: by1, w: dw }
        ];
        addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1);
        addLockedDoor(lotId, cx - dw / 2, by1, dw, wt, "h", cfg.pickTime, "Back Entrance");
        addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx, dw, cfg.pickTime, "Backroom Door");

        addDesk(lotId, cx - 56, by1 + 196, 112, 22, "h", cfg.deskStyle, cfg.hasRegisterOnDesk);
        addCiv(lotId, cx, by1 + 174, cfg.civRole, Math.PI / 2);

        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx - 80, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx, by1 + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 80, by1 + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx - 68, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx + 68, by1 + 66, cfg.vaultLoot[1]);
        }
        if (cfg.hasRegisterOnDesk) {
          addLoot(lotId, cx, by1 + 207, "register_cash");
        }
        addThemedLoot(lotId, bx1 + 86, by1 + bh1 - 60, cfg.wing1Loot[0]);

        // South Wing facing walkway
        const bx2 = lx + 36;
        const by2 = ly + 592;
        const bw2 = 368;
        const bh2 = 360;
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        const doors2 = [
          { side: "N", x: cx, y: by2, w: dw },
          { side: "S", x: cx, y: by2 + bh2, w: dw },
          { side: "W", x: bx2, y: by2 + 190, w: dw },
          { side: "E", x: bx2 + bw2, y: by2 + 190, w: dw }
        ];
        addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2);

        addDesk(lotId, cx - 56, by2 + 168, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx, by2 + 144, cfg.civRole, Math.PI / 2);

        addThemedLoot(lotId, bx2 + 86, by2 + bh2 - 62, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx2 + bw2 - 86, by2 + bh2 - 62, cfg.wing2Loot[1]);
        addCam(lotId, bx2 + 26, by2 + 34, Math.PI * 0.28, 0.7, 215);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          walkwayRect,
          buildingRect: { x: bx1, y: by1, w: bw1, h: bh1 },
          extraRect: { x: bx2, y: by2, w: bw2, h: bh2 },
          doors: [...doors1, ...doors2],
          isIndoor: true,
          label
        });
      } else {
        // 1x2 merged tall building with extra interior room where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        const bx = lx + 36;
        const by = ly + 40;
        const bw = 368;
        const bh = 912;
        const cx = lx + lotSize / 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });
        zones.push({ kind: "extra_room", x: bx + wt, y: ly + 420, w: bw - wt * 2, h: 168, theme: cfg.floorTheme });

        const doors = [
          { side: "N", x: cx, y: by, w: dw },
          { side: "W", x: bx, y: by + 260, w: dw },
          { side: "E", x: bx + bw, y: by + 260, w: dw },
          { side: "W", x: bx, y: ly + 772, w: dw },
          { side: "E", x: bx + bw, y: ly + 772, w: dw },
          { side: "S", x: cx, y: by + bh, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);

        // North dual locked doors (exterior + vault partition)
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", cfg.pickTime, "Back Entrance");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dw, cfg.pickTime, "Vault Door");

        // Horizontal interior partitions framing the center extra room with open 68px doorways
        addHorizontalWallWithDoor(walls, ly + 404, bx + wt, bx + bw - wt, wt, cx, 68);
        addHorizontalWallWithDoor(walls, ly + 588, bx + wt, bx + bw - wt, wt, cx, 68);

        // Vault loot
        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx - 80, by + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx, by + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 80, by + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx - 68, by + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx + 68, by + 66, cfg.vaultLoot[1]);
        }

        // North Public Hall desk + employee #1
        addDesk(lotId, cx - 56, by + 210, 112, 22, "h", cfg.deskStyle, cfg.hasRegisterOnDesk);
        addCiv(lotId, cx, by + 186, cfg.civRole, Math.PI / 2);
        if (cfg.hasRegisterOnDesk) {
          addLoot(lotId, cx, by + 221, "register_cash");
        }
        addThemedLoot(lotId, bx + 82, by + 312, cfg.wing1Loot[0]);

        // Center Extra Room loot
        addThemedLoot(lotId, cx - 82, ly + 504, cfg.extraRoomLoot[0]);
        addThemedLoot(lotId, cx + 82, ly + 504, cfg.extraRoomLoot[1]);

        // South Main Showroom desk + employee #2
        addDesk(lotId, cx - 56, ly + 748, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx, ly + 724, cfg.civRole, Math.PI / 2);
        addThemedLoot(lotId, bx + 86, by + bh - 62, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx + bw - 86, by + bh - 62, cfg.wing2Loot[1]);
        addCam(lotId, bx + bw - 26, ly + 622, Math.PI * 0.75, 0.72, 215);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label
        });
      }
    }

    // 5. Construct each footprint
    for (const fp of footprints) {
      const lx = roadW + fp.gx * (lotSize + roadW);
      const ly = roadW + fp.gy * (lotSize + roadW);

      if (fp.spanW > 1 || fp.spanH > 1) {
        buildMultiTileBuilding(fp, lx, ly);
        continue;
      }

      const cx = lx + lotSize / 2;
      const cy = ly + lotSize / 2;
      const type = fp.type;
      const lotId = `lot_${fp.gx}_${fp.gy}`;

      zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });

      if (type === "extract_lot") {
        const zx = lx + 42;
        const zy = ly + 42;
        const zw = 170;
        const zh = 128;
        zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
        extractZone = { x: zx, y: zy, w: zw, h: zh };
        spawn = { x: zx + zw / 2, y: zy + zh + 34 };

        props.push({ kind: "van", x: zx + 26, y: zy + 20, w: 116, h: 52 });
        walls.push({ x: zx + 26, y: zy + 20, w: 116, h: 52, kind: "vehicle" });

        walls.push({ x: lx + lotSize - 118, y: ly + lotSize - 70, w: 80, h: 24, kind: "hedge" });
        addLoot(lotId, lx + lotSize - 76, ly + lotSize - 102, "atm_cash");

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 0,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: null,
          doors: [],
          isIndoor: false,
          label: "GETAWAY"
        });
      } else if (type === "fence_alley") {
        const alleyW = 112;
        const wingW = (lotSize - pad * 2 - alleyW) / 2;
        const wingH = lotSize - pad * 2;
        const leftX = lx + pad;
        const rightX = lx + pad + wingW + alleyW;
        const wingY = ly + pad;

        zones.push({ kind: "alley", x: leftX + wingW, y: ly, w: alleyW, h: lotSize });
        walls.push({ x: leftX, y: wingY, w: wingW, h: wingH, kind: "building" });
        walls.push({ x: rightX, y: wingY, w: wingW, h: wingH, kind: "building" });

        const fx = leftX + wingW + 8;
        const fy = cy - 62;
        const fw = alleyW - 16;
        const fh = 124;
        zones.push({ kind: "fence", x: fx, y: fy, w: fw, h: fh });
        fenceZone = { x: fx, y: fy, w: fw, h: fh };

        patrolNodes.push({ id: patrolNodes.length, x: cx, y: ly + 10, kind: "alley" });

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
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
        zones.push({ kind: "sidewalk", x: cx - 32, y: ly + 16, w: 64, h: lotSize - 32 });
        zones.push({ kind: "sidewalk", x: lx + 16, y: cy - 32, w: lotSize - 32, h: 64 });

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

        // Small park kiosk counter directly under the park's register
        walls.push({ x: cx + 31, y: ly + 36, w: 42, h: 20, kind: "counter" });
        addLoot(lotId, cx + 52, ly + 46, "register_cash");

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: null,
          doors: [],
          isIndoor: false,
          label: "PLAZA PARK"
        });
      } else if (type === "atm_plaza") {
        const bx = lx + 72;
        const by = ly + 76;
        const bw = 296;
        const bh = 248;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "plaza" });
        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "N", x: cx, y: by, w: dw },
          { side: "W", x: bx, y: by + 132, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);

        // East-side attendant counter with employee directly behind facing West
        addDesk(lotId, bx + bw - 74, by + 76, 22, 96, "v", "reception", false);
        addCiv(lotId, bx + bw - 34, by + 124, "attendant", Math.PI);

        addLoot(lotId, bx + 54, by + 56, "atm_cash");
        addLoot(lotId, bx + 54, by + bh - 56, "atm_cash");
        addLoot(lotId, lx + 86, ly + lotSize - 56, "phone_box");
        addCam(lotId, bx + 24, by + bh + 12, Math.PI * 0.48, 0.7, 175);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "ATM DEPOT"
        });
      } else if (type === "corner_store") {
        const bx = lx + 40;
        const by = ly + 44;
        const bw = lotSize - 80;
        const bh = lotSize - 88;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "store" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 100 });

        const doors = [
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "W", x: bx, y: by + 236, w: dw },
          { side: "N", x: cx, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.1, "Back Entrance");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 116, wt, cx, dw, 2.1, "Backroom Door");

        // Checkout counter on East-center with clerk behind & register sitting directly on it
        addDesk(lotId, bx + bw - 134, by + 188, 118, 24, "h", "register", true);
        addCiv(lotId, bx + bw - 76, by + 164, "clerk", Math.PI / 2);
        addLoot(lotId, bx + bw - 76, by + 200, "register_cash");

        // West shelving counter
        walls.push({ x: bx + 64, y: by + 186, w: 22, h: 92, kind: "counter" });

        // Backroom loot (small back desk under register)
        addLoot(lotId, cx - 64, by + 64, "watch_tray");
        walls.push({ x: cx + 44, y: by + 54, w: 40, h: 20, kind: "counter" });
        addLoot(lotId, cx + 64, by + 64, "register_cash");

        // Floor loot
        addLoot(lotId, bx + 118, by + bh - 56, "phone_box");

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "QUICK MART"
        });
      } else if (type === "electronics") {
        const bx = lx + 36;
        const by = ly + 40;
        const bw = lotSize - 72;
        const bh = lotSize - 80;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "tech" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const doors = [
          { side: "W", x: bx, y: by + 244, w: dw },
          { side: "E", x: bx + bw, y: by + 244, w: dw },
          { side: "S", x: cx, y: by + bh, w: dw },
          { side: "N", x: cx, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.5, "Stockroom Door");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dw, 2.5, "Interior Stock Door");

        // Reception counter with clerk behind
        addDesk(lotId, cx - 56, by + 196, 112, 22, "h", "tech", false);
        addCiv(lotId, cx, by + 174, "clerk", Math.PI / 2);

        addLoot(lotId, cx - 70, by + 66, "gpu_crate");
        addLoot(lotId, cx + 70, by + 66, "diamond_case");
        addLoot(lotId, cx - 104, by + 292, "phone_box");
        addLoot(lotId, cx + 104, by + 292, "gpu_crate");
        addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "TECH HAUS"
        });
      } else if (type === "jewelry") {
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
          { side: "N", x: cx, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 2.75, "VIP Back Door");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dw, 2.75, "Interior VIP Door");

        // Boutique reception counter with jeweler behind
        addDesk(lotId, cx - 56, by + 198, 112, 22, "h", "jewelry", false);
        addCiv(lotId, cx, by + 176, "jeweler", Math.PI / 2);

        addLoot(lotId, cx - 64, by + 66, "diamond_case");
        addLoot(lotId, cx + 64, by + 66, "gold_bar");
        addLoot(lotId, bx + 86, by + bh - 62, "watch_tray");
        addLoot(lotId, bx + bw - 86, by + bh - 62, "watch_tray");
        addCam(lotId, bx + bw - 26, by + 150, Math.PI * 0.75, 0.72, 205);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          isIndoor: true,
          label: "JEWELERS"
        });
      } else if (type === "bank") {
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
          { side: "N", x: cx, y: by, w: dw }
        ];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors);
        addLockedDoor(lotId, cx - dw / 2, by, dw, wt, "h", 3.2, "Vault Service Door");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dw + 12, 3.4, "Vault Door");

        // Marble teller counter with teller behind
        addDesk(lotId, cx - 60, by + 226, 120, 24, "h", "bank", false);
        addCiv(lotId, cx, by + 202, "teller", Math.PI / 2);

        // Marble lobby pillars
        walls.push({ x: bx + 76, y: by + bh - 110, w: 26, h: 26, kind: "pillar" });
        walls.push({ x: bx + bw - 102, y: by + bh - 110, w: 26, h: 26, kind: "pillar" });

        addLoot(lotId, cx - 76, by + 70, "gold_bar");
        addLoot(lotId, cx, by + 68, "diamond_case");
        addLoot(lotId, cx + 76, by + 70, "bearer_bonds");
        addLoot(lotId, bx + bw - 56, by + 196, "atm_cash");

        addCam(lotId, bx + 28, by + 166, Math.PI * 0.16, 0.65, 225);
        addCam(lotId, bx + bw - 28, by + 166, Math.PI * 0.84, 0.65, 225);

        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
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

    const hotCategory = rng.pick(HOT_CATEGORIES);

    return {
      version: 2,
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
        spanW: l.spanW || 1,
        spanH: l.spanH || 1,
        gapMode: l.gapMode || null,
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
        patrolNodes: bp.patrolNodes.length,
        patrolEdges: bp.patrolEdges.length
      }
    };
  }

  window.TF.blueprint = { buildCityBlueprint, exportBlueprint };
})();