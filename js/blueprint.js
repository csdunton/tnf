(function () {
  window.TF = window.TF || {};

  // Helper: carve doorways and windows cleanly out of a rectangular building perimeter
  function addBuildingPerimeter(walls, x, y, w, h, t, doors, windows = [], windowWallsOut = null, lotId = null) {
    const bySide = { N: [], S: [], E: [], W: [] };
    for (const d of doors) {
      bySide[d.side].push(d);
    }
    for (const win of windows || []) {
      bySide[win.side].push(win);
      if (win.side === "N") {
        walls.push({ x: win.x - win.w / 2, y, w: win.w, h: t, kind: "window", orientation: "h", side: "N", lotId });
      } else if (win.side === "S") {
        walls.push({ x: win.x - win.w / 2, y: y + h - t, w: win.w, h: t, kind: "window", orientation: "h", side: "S", lotId });
      } else if (win.side === "W") {
        walls.push({ x, y: win.y - win.w / 2, w: t, h: win.w, kind: "window", orientation: "v", side: "W", lotId });
      } else if (win.side === "E") {
        walls.push({ x: x + w - t, y: win.y - win.w / 2, w: t, h: win.w, kind: "window", orientation: "v", side: "E", lotId });
      }
      if (windowWallsOut) {
        windowWallsOut.push({ side: win.side, x: win.x, y: win.y, w: win.w, lotId });
      }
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
      vaultLoot: [["watch_tray", "cash_box"], ["register_cash", "cash_box"]],
      extraRoomLoot: [["phone_box", "laptop_case"], ["register_cash", "cash_box"]],
      wing1Loot: [["phone_box", "laptop_case"]],
      wing2Loot: [["register_cash", "cash_box"], ["phone_box", "laptop_case"]],
      deskLoot: "cash_box"
    },
    electronics: {
      floorTheme: "tech",
      tier: 2,
      pickTime: 2.5,
      civRole: "clerk",
      deskStyle: "tech",
      mergedLabel: "TECH COMPLEX",
      walkwayLabel: "TECH WALK",
      vaultLoot: [["vr_headset", "gpu_crate"], ["diamond_case", "vr_headset", "gpu_crate"]],
      extraRoomLoot: [["laptop_case", "vr_headset"], ["phone_box", "laptop_case"]],
      wing1Loot: [["phone_box", "laptop_case"]],
      wing2Loot: [["laptop_case", "vr_headset"], ["phone_box", "laptop_case"]],
      deskLoot: "register_cash"
    },
    jewelry: {
      floorTheme: "jewelry",
      tier: 2,
      pickTime: 2.75,
      civRole: "jeweler",
      deskStyle: "jewelry",
      mergedLabel: "JEWEL GALLERY",
      walkwayLabel: "GEM COURT",
      vaultLoot: [["diamond_case", "royal_tiara"], ["gold_bar", "royal_tiara", "silver_ingot"]],
      extraRoomLoot: [["watch_tray", "pearl_necklace"], ["pearl_necklace", "diamond_case"]],
      wing1Loot: [["watch_tray", "pearl_necklace"]],
      wing2Loot: [["pearl_necklace", "watch_tray"], ["register_cash", "cash_box"]],
      deskLoot: "register_cash"
    },
    pawn_shop: {
      floorTheme: "pawn",
      tier: 2,
      pickTime: 2.65,
      civRole: "pawnbroker",
      deskStyle: "pawn",
      mergedLabel: "PAWN EMPORIUM",
      walkwayLabel: "PAWN ARCADE",
      vaultLoot: [
        ["silver_ingot", "gold_bar", "mint_coins", "bearer_bonds"],
        ["diamond_case", "royal_tiara", "pearl_necklace"]
      ],
      extraRoomLoot: [
        ["watch_tray", "pearl_necklace", "diamond_case"],
        ["mint_coins", "silver_ingot", "gold_bar"]
      ],
      wing1Loot: [["watch_tray", "pearl_necklace", "mint_coins", "silver_ingot"]],
      wing2Loot: [
        ["mint_coins", "silver_ingot", "gold_bar"],
        ["watch_tray", "pearl_necklace", "diamond_case"]
      ],
      deskLoot: "register_cash"
    },
    atm_plaza: {
      floorTheme: "plaza",
      tier: 1,
      pickTime: 2.2,
      civRole: "attendant",
      deskStyle: "reception",
      mergedLabel: "ATM CENTER",
      walkwayLabel: "ATM PASSAGE",
      vaultLoot: [["armored_bag", "atm_cash"], ["cash_box", "register_cash"]],
      extraRoomLoot: [["atm_cash", "cash_box"], ["cash_box", "phone_box"]],
      wing1Loot: [["atm_cash", "cash_box"]],
      wing2Loot: [["atm_cash", "cash_box"], ["phone_box", "laptop_case"]],
      deskLoot: "cash_box"
    },
    bank: {
      floorTheme: "bank",
      tier: 3,
      pickTime: 3.3,
      civRole: "teller",
      deskStyle: "bank",
      mergedLabel: "GRAND BANK",
      walkwayLabel: "BANK PLAZA",
      vaultLoot: [["mint_coins", "silver_ingot", "gold_bar"], ["gold_bar", "bearer_bonds"], ["diamond_case", "armored_bag"]],
      extraRoomLoot: [["atm_cash", "cash_box"], ["mint_coins", "silver_ingot", "gold_bar"]],
      wing1Loot: [["atm_cash"]],
      wing2Loot: [["atm_cash", "cash_box"], ["cash_box", "register_cash"]],
      deskLoot: null
    }
  };

  function buildCityBlueprint(seedInput) {
    const { createRng } = window.TF.rng;
    const { TUNING, HOT_CATEGORIES, ITEMS, RARITY_INFO } = window.TF.config;

    const seed = String(seedInput == null ? "48219" : seedInput).trim() || "48219";
    const rng = createRng(seed);

    const cols = TUNING.gridCols;
    const rows = TUNING.gridRows;
    const roadW = TUNING.roadWidth;
    const lotSize = TUNING.lotSize;
    const borderWall = TUNING.borderWall || 20;
    const pad = TUNING.sidewalkPad;
    const cwWidth = TUNING.crosswalkWidth || 68;
    const borderOffset = borderWall + pad;
    const wt = TUNING.wallThickness;
    const dwSingle = TUNING.singleDoorWidth || 38;
    const dwDouble = TUNING.doubleDoorWidth || TUNING.doorWidth || 68;

    const roadGridW = (cols + 1) * roadW + cols * lotSize;
    const roadGridH = (rows + 1) * roadW + rows * lotSize;
    const worldW = borderOffset * 2 + roadGridW;
    const worldH = borderOffset * 2 + roadGridH;

    const zones = [];
    const walls = [];
    const lots = [];
    const lootSockets = [];
    const cameras = [];
    const civilians = [];
    const lockedDoors = [];
    const interiorDoors = [];
    const rooms = [];
    const windows = [];
    const props = [];

    // 1. Perimeter sidewalk, road network background, and outer city wall
    zones.push({
      kind: "perimeter_sidewalk",
      x: borderWall,
      y: borderWall,
      w: worldW - borderWall * 2,
      h: worldH - borderWall * 2
    });
    zones.push({
      kind: "road",
      x: borderOffset,
      y: borderOffset,
      w: roadGridW,
      h: roadGridH
    });

    walls.push({ x: 0, y: 0, w: worldW, h: borderWall, kind: "perimeter" });
    walls.push({ x: 0, y: worldH - borderWall, w: worldW, h: borderWall, kind: "perimeter" });
    walls.push({ x: 0, y: borderWall, w: borderWall, h: worldH - borderWall * 2, kind: "perimeter" });
    walls.push({ x: worldW - borderWall, y: borderWall, w: borderWall, h: worldH - borderWall * 2, kind: "perimeter" });

    const roadCentersX = [];
    for (let i = 0; i <= cols; i++) roadCentersX.push(borderOffset + i * (lotSize + roadW) + roadW / 2);
    const roadCentersY = [];
    for (let j = 0; j <= rows; j++) roadCentersY.push(borderOffset + j * (lotSize + roadW) + roadW / 2);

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

    // Identify intersection connectivity (active H & V road segments meeting at each road node)
    const hasH = new Array(totalRoadNodes).fill(false);
    const hasV = new Array(totalRoadNodes).fill(false);
    for (const [a, b] of patrolEdges) {
      const na = patrolNodes[a];
      const nb = patrolNodes[b];
      if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
      if (Math.abs(nb.x - na.x) > Math.abs(nb.y - na.y)) {
        hasH[a] = true;
        hasH[b] = true;
      } else {
        hasV[a] = true;
        hasV[b] = true;
      }
    }
    const isIntersection = patrolNodes.map((_, i) => hasH[i] && hasV[i]);

    // Build sidewalk patrol graph (4 corner nodes around each road intersection/node, centered on 40px sidewalks)
    const sidewalkNodes = [];
    const sidewalkEdges = [];
    const swOff = roadW / 2 + pad / 2;
    const cornerOffsets = [
      { sx: -1, sy: -1 }, // 0: NW
      { sx: 1, sy: -1 },  // 1: NE
      { sx: 1, sy: 1 },   // 2: SE
      { sx: -1, sy: 1 }   // 3: SW
    ];
    const swIdx = (ix, iy, ci) => (iy * (cols + 1) + ix) * 4 + ci;
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        for (let ci = 0; ci < 4; ci++) {
          const { sx, sy } = cornerOffsets[ci];
          sidewalkNodes.push({
            id: sidewalkNodes.length,
            x: roadCentersX[ix] + sx * swOff,
            y: roadCentersY[iy] + sy * swOff,
            ix,
            iy,
            sx,
            sy
          });
        }
      }
    }

    // Connect sidewalks along every active road segment
    for (const [a, b] of patrolEdges) {
      const na = patrolNodes[a];
      const nb = patrolNodes[b];
      if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
      const ax = a % (cols + 1);
      const ay = Math.floor(a / (cols + 1));
      const bx = b % (cols + 1);
      const by = Math.floor(b / (cols + 1));
      if (na.y === nb.y) {
        const lix = ax < bx ? ax : bx;
        const rix = ax < bx ? bx : ax;
        sidewalkEdges.push([swIdx(lix, ay, 1), swIdx(rix, ay, 0)]); // North sidewalk: NE -> NW
        sidewalkEdges.push([swIdx(lix, ay, 2), swIdx(rix, ay, 3)]); // South sidewalk: SE -> SW
      } else {
        const tiy = ay < by ? ay : by;
        const biy = ay < by ? by : ay;
        sidewalkEdges.push([swIdx(ax, tiy, 3), swIdx(ax, biy, 0)]); // West sidewalk: SW -> NW
        sidewalkEdges.push([swIdx(ax, tiy, 2), swIdx(ax, biy, 1)]); // East sidewalk: SE -> NE
      }
    }

    // Connect crosswalks around road nodes (only along directions with active road segments)
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (hasH[u]) {
          sidewalkEdges.push([swIdx(ix, iy, 0), swIdx(ix, iy, 1)]); // NW <-> NE
          sidewalkEdges.push([swIdx(ix, iy, 3), swIdx(ix, iy, 2)]); // SW <-> SE
        }
        if (hasV[u]) {
          sidewalkEdges.push([swIdx(ix, iy, 0), swIdx(ix, iy, 3)]); // NW <-> SW
          sidewalkEdges.push([swIdx(ix, iy, 1), swIdx(ix, iy, 2)]); // NE <-> SE
        }
      }
    }

    // Place 2 diagonal streetlights + 2 crosswalk poles at every intersection, each with a Walk/Don't Walk indicator
    const cornerOff = roadW / 2 + 7;
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (!isIntersection[u]) continue;

        const nx = roadCentersX[ix];
        const ny = roadCentersY[iy];
        const armN = iy > 0 && !blockedEdges.has(edgeKey(u, nodeIndex(ix, iy - 1)));
        const armS = iy < rows && !blockedEdges.has(edgeKey(u, nodeIndex(ix, iy + 1)));
        const armW = ix > 0 && !blockedEdges.has(edgeKey(u, nodeIndex(ix - 1, iy)));
        const armE = ix < cols && !blockedEdges.has(edgeKey(u, nodeIndex(ix + 1, iy)));

        const diagA = rng.next() < 0.5;
        const clockwise = rng.next() < 0.5;
        const signalPhase = rng.range(0, 22);
        const signalCycle = rng.range(18, 24);

        const corners = [
          {
            id: "NW", sx: -1, sy: -1,
            cw: { active: armN, angle: 0, axis: "h" },
            ccw: { active: armW, angle: Math.PI / 2, axis: "v" }
          },
          {
            id: "NE", sx: 1, sy: -1,
            cw: { active: armE, angle: Math.PI / 2, axis: "v" },
            ccw: { active: armN, angle: Math.PI, axis: "h" }
          },
          {
            id: "SE", sx: 1, sy: 1,
            cw: { active: armS, angle: Math.PI, axis: "h" },
            ccw: { active: armE, angle: -Math.PI / 2, axis: "v" }
          },
          {
            id: "SW", sx: -1, sy: 1,
            cw: { active: armW, angle: -Math.PI / 2, axis: "v" },
            ccw: { active: armS, angle: 0, axis: "h" }
          }
        ];

        for (const c of corners) {
          const px = nx + c.sx * cornerOff;
          const py = ny + c.sy * cornerOff;
          const primary = clockwise ? c.cw : c.ccw;
          const secondary = clockwise ? c.ccw : c.cw;
          const chosen = primary.active ? primary : secondary.active ? secondary : primary;
          const isLight =
            (diagA && (c.id === "NW" || c.id === "SE")) ||
            (!diagA && (c.id === "NE" || c.id === "SW"));

          if (isLight) {
            props.push({
              kind: "streetlight",
              x: px,
              y: py,
              lampX: px - c.sx * 24,
              lampY: py - c.sy * 24,
              signalAngle: chosen.angle,
              signalAxis: chosen.axis,
              signalPhase,
              signalCycle
            });
          } else {
            props.push({
              kind: "crosswalk_pole",
              x: px,
              y: py,
              signalAngle: chosen.angle,
              signalAxis: chosen.axis,
              signalPhase,
              signalCycle
            });
          }
        }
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
    const multiDomain = ["electronics", "jewelry", "pawn_shop", "corner_store", "atm_plaza"];
    const singleDomain = ["corner_store", "electronics", "jewelry", "pawn_shop", "atm_plaza", "park"];
    const quotas = { corner_store: 2, electronics: 2, jewelry: 2, pawn_shop: 2, atm_plaza: 2, park: 2 };
    const used = { corner_store: 0, electronics: 0, jewelry: 0, pawn_shop: 0, atm_plaza: 0, park: 0 };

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

    const addLoot = (lotId, x, y, itemId, opts) => {
      const sock = { id: `l_${lootId++}`, lotId, x, y, itemId };
      if (opts && opts.onDesk) sock.onDesk = true;
      lootSockets.push(sock);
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

    const addRoom = (lotId, kind, x, y, w, h) => {
      const fracs = [0.18, 0.5, 0.82];
      const probes = [];
      for (const fy of fracs) {
        for (const fx of fracs) {
          probes.push({ x: x + w * fx, y: y + h * fy });
        }
      }
      rooms.push({ id: `room_${rooms.length}`, lotId, kind, x, y, w, h, probes });
    };

    const prepareDoorsAndWindows = (bx, by, bw, bh, wt, rawDoors, extraCandidates = []) => {
      const finalDoors = [];
      const converted = [];
      for (const d of rawDoors) {
        if (d.canBeWindow && rng.next() < 0.45) {
          converted.push({ side: d.side, x: d.x, y: d.y, w: 76 });
        } else {
          finalDoors.push(d);
        }
      }

      const finalWindows = [];
      const candidates = [...converted, ...extraCandidates];
      const isValidWin = (win) => {
        const horiz = win.side === "N" || win.side === "S";
        const c = horiz ? win.x : win.y;
        const ws = c - win.w / 2;
        const we = c + win.w / 2;
        const minBound = (horiz ? bx : by) + wt + 14;
        const maxBound = (horiz ? bx + bw : by + bh) - wt - 14;
        if (ws < minBound || we > maxBound) return false;
        for (const d of finalDoors) {
          if (d.side !== win.side) continue;
          const dc = horiz ? d.x : d.y;
          const ds = dc - d.w / 2;
          const de = dc + d.w / 2;
          if (we + 18 > ds && ws - 18 < de) return false;
        }
        for (const ow of finalWindows) {
          if (ow.side !== win.side) continue;
          const oc = horiz ? ow.x : ow.y;
          const os = oc - ow.w / 2;
          const oe = oc + ow.w / 2;
          if (we + 18 > os && ws - 18 < oe) return false;
        }
        return true;
      };

      for (const win of candidates) {
        if (isValidWin(win)) finalWindows.push(win);
      }
      return { doors: finalDoors, windows: finalWindows };
    };

    const addLockedDoor = (lotId, x, y, w, h, orientation = "h", pickTime = 2.4, label = "Back Door", variant = "single") => {
      lockedDoors.push({
        id: `ld_${lockDoorId++}`,
        lotId,
        x,
        y,
        w,
        h,
        orientation,
        pickTime,
        label,
        variant
      });
    };

    const addPartitionWithLockedDoor = (lotId, bx, bw, wallT, partY, partH, doorCenterX, doorW, pickTime, label, variant = "single") => {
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
      addLockedDoor(lotId, gapStart, partY, doorW, partH, "h", pickTime, label, variant);
    };

    const pickByRarity = (pool) => {
      if (!Array.isArray(pool)) return pool;
      if (pool.length === 1) return pool[0];
      let totalWeight = 0;
      const weights = pool.map((id) => {
        const item = ITEMS[id];
        const info = item && RARITY_INFO && RARITY_INFO[item.rarity];
        const w = info ? info.weight : 25;
        totalWeight += w;
        return w;
      });
      let roll = rng.next() * totalWeight;
      for (let i = 0; i < pool.length; i++) {
        roll -= weights[i];
        if (roll <= 0) return pool[i];
      }
      return pool[pool.length - 1];
    };

    // Helper: place loot cleanly (adding a counter beneath standalone register_cash so it never floats on bare floor)
    const addThemedLoot = (lotId, x, y, itemOrPool) => {
      const itemId = pickByRarity(itemOrPool);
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
      const vaultIsDouble = type === "bank";
      const vaultDoorW = vaultIsDouble ? dwDouble : dwSingle;
      const vaultDoorVariant = vaultIsDouble ? "double" : "single";

      if (isWide && isWalkway) {
        // 2x1 with pedestrian walkway where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
        zones.push({ kind: "sidewalk", x: lx + lotSize + roadW, y: ly, w: lotSize, h: lotSize });
        const walkwayRect = { x: lx + lotSize, y: ly, w: roadW, h: lotSize };
        zones.push({ kind: "walkway", ...walkwayRect, orientation: "v" });

        // Corner bollards leaving a centered pedestrian opening
        addBollard(lx + lotSize + 8, ly + pad + 2);
        addBollard(lx + lotSize + roadW - 24, ly + pad + 2);
        addBollard(lx + lotSize + 8, ly + lotSize - pad - 18);
        addBollard(lx + lotSize + roadW - 24, ly + lotSize - pad - 18);

        // Left Wing with locked north backroom
        const bx1 = lx + pad;
        const by1 = ly + pad;
        const bw1 = lotSize - pad * 2;
        const bh1 = lotSize - pad * 2;
        const cx1 = lx + lotSize / 2;
        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

        const rawDoors1 = [
          { side: "S", x: cx1, y: by1 + bh1, w: dwDouble, variant: "double" },
          { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwDouble, variant: "double" },
          { side: "N", x: cx1, y: by1, w: dwSingle, variant: "single" }
        ];
        const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
          { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
          { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 }
        ]);
        const doors1 = dw1.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx1 + wt, by1 + wt, bw1 - wt * 2, 102);
        addRoom(lotId, "main", bx1 + wt, by1 + 118 + wt, bw1 - wt * 2, bh1 - 118 - wt * 2);
        addLockedDoor(lotId, cx1 - dwSingle / 2, by1, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx1, vaultDoorW, cfg.pickTime, "Backroom Door", vaultDoorVariant);

        addDesk(lotId, cx1 - 56, by1 + 196, 112, 22, "h", cfg.deskStyle, Boolean(cfg.deskLoot));
        addCiv(lotId, cx1, by1 + 174, cfg.civRole, Math.PI / 2);

        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx1 - 80, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx1, by1 + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx1 + 80, by1 + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx1 - 68, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx1 + 68, by1 + 66, cfg.vaultLoot[1]);
        }
        if (cfg.deskLoot) {
          addLoot(lotId, cx1, by1 + 207, cfg.deskLoot, { onDesk: true });
        }
        addThemedLoot(lotId, bx1 + 84, by1 + bh1 - 60, cfg.wing1Loot[0]);

        // Right Wing (public gallery facing walkway)
        const bx2 = lx + lotSize + roadW + pad;
        const by2 = ly + pad;
        const bw2 = lotSize - pad * 2;
        const bh2 = lotSize - pad * 2;
        const cx2 = lx + lotSize + roadW + lotSize / 2;
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        const rawDoors2 = [
          { side: "W", x: bx2, y: by2 + 244, w: dwDouble, variant: "double" },
          { side: "S", x: cx2, y: by2 + bh2, w: dwDouble, variant: "double" },
          { side: "E", x: bx2 + bw2, y: by2 + 244, w: dwSingle, variant: "single", canBeWindow: true }
        ];
        const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
          { side: "S", x: bx2 + 80, y: by2 + bh2, w: 76 },
          { side: "S", x: bx2 + bw2 - 80, y: by2 + bh2, w: 76 },
          { side: "N", x: bx2 + 92, y: by2, w: 76 },
          { side: "N", x: bx2 + bw2 - 92, y: by2, w: 76 }
        ]);
        const doors2 = dw2.doors;
        addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
        addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, bh2 - wt * 2);

        addDesk(lotId, cx2 - 56, by2 + 104, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx2, by2 + 80, cfg.civRole, Math.PI / 2);

        addThemedLoot(lotId, bx2 + 86, by2 + bh2 - 64, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx2 + bw2 - 86, by2 + bh2 - 64, cfg.wing2Loot[1]);
        addCam(lotId, bx2 + bw2 - 26, by2 + 34, Math.PI * 0.72, 0.7, 215);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label
        });
      } else if (isWide && !isWalkway) {
        // 2x1 merged building with extra interior room where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        const bx = lx + pad;
        const by = ly + pad;
        const bw = totalW - pad * 2;
        const bh = lotSize - pad * 2;
        const cx1 = lx + lotSize / 2;
        const cx2 = lx + lotSize + roadW + lotSize / 2;
        const part1X = lx + lotSize - pad - wt;
        const part2X = lx + lotSize + roadW + pad;
        const extraX = part1X + wt;
        const extraW = part2X - extraX;
        const extraMidX = extraX + extraW / 2;
        const eastVaultX = part2X + wt;
        const eastVaultW = bx + bw - wt - eastVaultX;

        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
        zones.push({ kind: "extra_room", x: extraX, y: by + wt, w: extraW, h: bh - wt * 2, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: eastVaultX, y: by + wt, w: eastVaultW, h: 102 });

        const rawDoors = [
          { side: "S", x: cx1, y: by + bh, w: dwDouble, variant: "double" },
          { side: "W", x: bx, y: by + 236, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "S", x: cx2, y: by + bh, w: dwDouble, variant: "double" },
          { side: "E", x: bx + bw, y: by + 236, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx2, y: by, w: dwSingle, variant: "single" }
        ];
        const dwMergedW = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: cx1 + 100, y: by + bh, w: 76 },
          { side: "S", x: extraMidX, y: by + bh, w: 84 },
          { side: "S", x: cx2 - 100, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
          { side: "N", x: cx1 - 80, y: by, w: 76 },
          { side: "N", x: cx1 + 80, y: by, w: 76 },
          { side: "N", x: extraMidX, y: by, w: 84 }
        ]);
        const doors = dwMergedW.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwMergedW.windows, lotWins, lotId);
        addRoom(lotId, "main", bx + wt, by + wt, part1X - (bx + wt), bh - wt * 2);
        addRoom(lotId, "extra", extraX, by + wt, extraW, bh - wt * 2);
        addRoom(lotId, "vault", eastVaultX, by + wt, eastVaultW, 102);
        addRoom(lotId, "main", eastVaultX, by + 118 + wt, eastVaultW, bh - 118 - wt * 2);

        // Two interior vertical partitions framing the center extra room with open double doorways
        addVerticalWallWithDoor(walls, part1X, by + wt, by + bh - wt, wt, by + 236, dwDouble);
        addVerticalWallWithDoor(walls, part2X, by + wt, by + bh - wt, wt, by + 236, dwDouble);
        interiorDoors.push({ orientation: "v", x: part1X, y: by + 236, w: dwDouble, variant: "double" });
        interiorDoors.push({ orientation: "v", x: part2X, y: by + 236, w: dwDouble, variant: "double" });

        // East Wing dual locked doors (exterior north + interior vault partition)
        addLockedDoor(lotId, cx2 - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, part2X, eastVaultW + wt * 2, wt, by + 118, wt, cx2, vaultDoorW, cfg.pickTime, "Vault Door", vaultDoorVariant);

        // West Wing reception/checkout desk + employee #1
        addDesk(lotId, cx1 - 56, by + 132, 112, 22, "h", cfg.deskStyle, Boolean(cfg.deskLoot));
        addCiv(lotId, cx1, by + 108, cfg.civRole, Math.PI / 2);
        if (cfg.deskLoot) {
          addLoot(lotId, cx1, by + 143, cfg.deskLoot, { onDesk: true });
        }
        addThemedLoot(lotId, cx1 - 80, by + bh - 62, cfg.wing1Loot[0]);

        // Center Extra Room loot (where the road used to be!)
        addThemedLoot(lotId, extraMidX, by + 104, cfg.extraRoomLoot[0]);
        addThemedLoot(lotId, extraMidX, by + bh - 86, cfg.extraRoomLoot[1]);

        // East Wing desk + employee #2 + vault loot
        addDesk(lotId, cx2 - 56, by + 206, 112, 22, "h", cfg.deskStyle, false);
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

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label
        });
      } else if (!isWide && isWalkway) {
        // 1x2 with horizontal pedestrian walkway where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
        zones.push({ kind: "sidewalk", x: lx, y: ly + lotSize + roadW, w: lotSize, h: lotSize });
        const walkwayRect = { x: lx, y: ly + lotSize, w: lotSize, h: roadW };
        zones.push({ kind: "walkway", ...walkwayRect, orientation: "h" });

        // Corner bollards leaving a centered pedestrian opening
        addBollard(lx + pad + 2, ly + lotSize + 8);
        addBollard(lx + pad + 2, ly + lotSize + roadW - 24);
        addBollard(lx + lotSize - pad - 18, ly + lotSize + 8);
        addBollard(lx + lotSize - pad - 18, ly + lotSize + roadW - 24);

        const cx = lx + lotSize / 2;

        // North Wing with locked backroom
        const bx1 = lx + pad;
        const by1 = ly + pad;
        const bw1 = lotSize - pad * 2;
        const bh1 = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

        const rawDoors1 = [
          { side: "S", x: cx, y: by1 + bh1, w: dwDouble, variant: "double" },
          { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by1, w: dwSingle, variant: "single" }
        ];
        const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
          { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
          { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 }
        ]);
        const doors1 = dw1.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx1 + wt, by1 + wt, bw1 - wt * 2, 102);
        addRoom(lotId, "main", bx1 + wt, by1 + 118 + wt, bw1 - wt * 2, bh1 - 118 - wt * 2);
        addLockedDoor(lotId, cx - dwSingle / 2, by1, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx, vaultDoorW, cfg.pickTime, "Backroom Door", vaultDoorVariant);

        addDesk(lotId, cx - 56, by1 + 196, 112, 22, "h", cfg.deskStyle, Boolean(cfg.deskLoot));
        addCiv(lotId, cx, by1 + 174, cfg.civRole, Math.PI / 2);

        if (cfg.vaultLoot.length >= 3) {
          addThemedLoot(lotId, cx - 80, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx, by1 + 66, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 80, by1 + 66, cfg.vaultLoot[2]);
        } else {
          addThemedLoot(lotId, cx - 68, by1 + 66, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx + 68, by1 + 66, cfg.vaultLoot[1]);
        }
        if (cfg.deskLoot) {
          addLoot(lotId, cx, by1 + 207, cfg.deskLoot, { onDesk: true });
        }
        addThemedLoot(lotId, bx1 + 86, by1 + bh1 - 60, cfg.wing1Loot[0]);

        // South Wing facing walkway
        const bx2 = lx + pad;
        const by2 = ly + lotSize + roadW + pad;
        const bw2 = lotSize - pad * 2;
        const bh2 = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        const rawDoors2 = [
          { side: "N", x: cx, y: by2, w: dwDouble, variant: "double" },
          { side: "S", x: cx, y: by2 + bh2, w: dwDouble, variant: "double" },
          { side: "W", x: bx2, y: by2 + 190, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx2 + bw2, y: by2 + 190, w: dwSingle, variant: "single", canBeWindow: true }
        ];
        const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
          { side: "S", x: bx2 + 80, y: by2 + bh2, w: 76 },
          { side: "S", x: bx2 + bw2 - 80, y: by2 + bh2, w: 76 },
          { side: "N", x: bx2 + 80, y: by2, w: 76 },
          { side: "N", x: bx2 + bw2 - 80, y: by2, w: 76 }
        ]);
        const doors2 = dw2.doors;
        addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
        addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, bh2 - wt * 2);

        addDesk(lotId, cx - 56, by2 + 168, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx, by2 + 144, cfg.civRole, Math.PI / 2);

        addThemedLoot(lotId, bx2 + 86, by2 + bh2 - 62, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx2 + bw2 - 86, by2 + bh2 - 62, cfg.wing2Loot[1]);
        addCam(lotId, bx2 + 26, by2 + 34, Math.PI * 0.28, 0.7, 215);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label
        });
      } else {
        // 1x2 merged tall building with extra interior room where the road would be
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = totalH - pad * 2;
        const cx = lx + lotSize / 2;
        const cy2 = ly + lotSize + roadW + lotSize / 2;
        const part1Y = ly + lotSize - pad - wt;
        const part2Y = ly + lotSize + roadW + pad;
        const extraY = part1Y + wt;
        const extraH = part2Y - extraY;
        const extraMidY = extraY + extraH / 2;

        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });
        zones.push({ kind: "extra_room", x: bx + wt, y: extraY, w: bw - wt * 2, h: extraH, theme: cfg.floorTheme });

        const rawDoors = [
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
          { side: "W", x: bx, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx + bw, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "W", x: bx, y: cy2, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx + bw, y: cy2, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" }
        ];
        const dwMergedH = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "W", x: bx, y: extraMidY, w: 84 },
          { side: "E", x: bx + bw, y: extraMidY, w: 84 },
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
        ]);
        const doors = dwMergedH.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwMergedH.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
        addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, part1Y - (by + 118 + wt));
        addRoom(lotId, "extra", bx + wt, extraY, bw - wt * 2, extraH);
        addRoom(lotId, "main", bx + wt, part2Y + wt, bw - wt * 2, by + bh - wt - (part2Y + wt));

        // North dual locked doors (exterior + vault partition)
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, vaultDoorW, cfg.pickTime, "Vault Door", vaultDoorVariant);

        // Horizontal interior partitions framing the center extra room with open double doorways
        addHorizontalWallWithDoor(walls, part1Y, bx + wt, bx + bw - wt, wt, cx, dwDouble);
        addHorizontalWallWithDoor(walls, part2Y, bx + wt, bx + bw - wt, wt, cx, dwDouble);
        interiorDoors.push({ orientation: "h", x: cx, y: part1Y, w: dwDouble, variant: "double" });
        interiorDoors.push({ orientation: "h", x: cx, y: part2Y, w: dwDouble, variant: "double" });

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
        addDesk(lotId, cx - 56, by + 210, 112, 22, "h", cfg.deskStyle, Boolean(cfg.deskLoot));
        addCiv(lotId, cx, by + 186, cfg.civRole, Math.PI / 2);
        if (cfg.deskLoot) {
          addLoot(lotId, cx, by + 221, cfg.deskLoot, { onDesk: true });
        }
        addThemedLoot(lotId, bx + 82, by + 312, cfg.wing1Loot[0]);

        // Center Extra Room loot
        addThemedLoot(lotId, cx - 82, extraMidY, cfg.extraRoomLoot[0]);
        addThemedLoot(lotId, cx + 82, extraMidY, cfg.extraRoomLoot[1]);

        // South Main Showroom desk + employee #2
        addDesk(lotId, cx - 56, cy2 - 24, 112, 22, "h", cfg.deskStyle, false);
        addCiv(lotId, cx, cy2 - 48, cfg.civRole, Math.PI / 2);
        addThemedLoot(lotId, bx + 86, by + bh - 62, cfg.wing2Loot[0]);
        addThemedLoot(lotId, bx + bw - 86, by + bh - 62, cfg.wing2Loot[1]);
        addCam(lotId, bx + bw - 26, part2Y + wt + 18, Math.PI * 0.75, 0.72, 215);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label
        });
      }
    }

    // 5. Construct each footprint
    for (const fp of footprints) {
      const lx = borderOffset + roadW + fp.gx * (lotSize + roadW);
      const ly = borderOffset + roadW + fp.gy * (lotSize + roadW);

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
        const zx = lx + pad;
        const zy = ly + pad;
        const zw = 170;
        const zh = 128;
        zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
        extractZone = { x: zx, y: zy, w: zw, h: zh };
        spawn = { x: zx + zw / 2, y: zy + zh + 34 };

        props.push({ kind: "van", x: zx + 26, y: zy + 20, w: 116, h: 52 });
        walls.push({ x: zx + 26, y: zy + 20, w: 116, h: 52, kind: "vehicle" });

        walls.push({ x: lx + lotSize - pad - 80, y: ly + lotSize - pad - 24, w: 80, h: 24, kind: "hedge" });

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

        zones.push({ kind: "alley", x: leftX + wingW, y: wingY, w: alleyW, h: wingH });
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
        zones.push({ kind: "park", x: lx + pad, y: ly + pad, w: lotSize - pad * 2, h: lotSize - pad * 2 });
        zones.push({ kind: "sidewalk", x: cx - 32, y: ly + pad, w: 64, h: lotSize - pad * 2 });
        zones.push({ kind: "sidewalk", x: lx + pad, y: cy - 32, w: lotSize - pad * 2, h: 64 });

        const hSize = 58;
        const inset = pad + 24;
        const offsets = [
          [lx + inset, ly + inset],
          [lx + lotSize - inset - hSize, ly + inset],
          [lx + inset, ly + lotSize - inset - hSize],
          [lx + lotSize - inset - hSize, ly + lotSize - inset - hSize]
        ];
        offsets.forEach(([ox, oy]) => {
          walls.push({ x: ox + 10, y: oy + 10, w: hSize - 20, h: hSize - 20, kind: "hedge" });
          props.push({ kind: "tree", x: ox + hSize / 2, y: oy + hSize / 2, r: 34 });
        });
        props.push({ kind: "fountain", x: cx, y: cy, r: 22 });
        walls.push({ x: cx - 18, y: cy - 18, w: 36, h: 36, kind: "pillar" });

        // Freestanding park ATM kiosk
        addLoot(lotId, cx + 59, ly + pad + 26, "atm_cash");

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
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "plaza" });
        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "W", x: bx, y: by + bh / 2, w: dwSingle, variant: "single", canBeWindow: true }
        ];
        const dwAtm = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
          { side: "N", x: bx + 80, y: by, w: 76 },
          { side: "N", x: bx + bw - 80, y: by, w: 76 },
          { side: "E", x: bx + bw, y: by + bh / 2, w: 84 }
        ]);
        const doors = dwAtm.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwAtm.windows, lotWins, lotId);
        addRoom(lotId, "main", bx + wt, by + wt, bw - wt * 2, bh - wt * 2);

        // East-side attendant counter with employee directly behind facing West
        addDesk(lotId, bx + bw - 78, by + 122, 22, 116, "v", "reception", true);
        addCiv(lotId, bx + bw - 36, by + 180, "attendant", Math.PI);
        addLoot(lotId, bx + bw - 67, by + 180, "cash_box", { onDesk: true });

        addLoot(lotId, bx + 62, by + 76, "atm_cash");
        addLoot(lotId, bx + 62, by + bh - 76, pickByRarity(["atm_cash", "cash_box"]));
        addLoot(lotId, bx + bw - 96, by + bh - 64, pickByRarity(["cash_box", "phone_box", "laptop_case"]));
        addCam(lotId, bx + 28, by + 28, Math.PI * 0.25, 0.7, 200);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label: "ATM DEPOT"
        });
      } else if (type === "corner_store") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "store" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 100 });

        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "W", x: bx, y: by + 236, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwCorner = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
          { side: "E", x: bx + bw, y: by + 240, w: 84 }
        ]);
        const doors = dwCorner.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwCorner.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 100);
        addRoom(lotId, "main", bx + wt, by + 116 + wt, bw - wt * 2, bh - 116 - wt * 2);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.1, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 116, wt, cx, dwSingle, 2.1, "Backroom Door", "single");

        // Checkout counter on East-center with clerk behind & petty cash box sitting directly on it
        addDesk(lotId, bx + bw - 134, by + 188, 118, 24, "h", "register", true);
        addCiv(lotId, bx + bw - 76, by + 164, "clerk", Math.PI / 2);
        addLoot(lotId, bx + bw - 76, by + 200, "cash_box", { onDesk: true });

        // West shelving counter
        walls.push({ x: bx + 64, y: by + 186, w: 22, h: 92, kind: "counter" });

        // Backroom loot (only add a counter if register_cash is picked)
        addLoot(lotId, cx - 64, by + 64, pickByRarity(["watch_tray", "cash_box"]));
        addThemedLoot(lotId, cx + 64, by + 64, ["register_cash", "cash_box"]);

        // Floor loot
        addLoot(lotId, bx + 118, by + bh - 56, pickByRarity(["phone_box", "laptop_case"]));

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label: "QUICK MART"
        });
      } else if (type === "electronics") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "tech" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const rawDoors = [
          { side: "W", x: bx, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx + bw, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwElec = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
        ]);
        const doors = dwElec.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwElec.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
        addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.5, "Stockroom Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.5, "Interior Stock Door", "single");

        // Reception counter with clerk behind & register on desk
        addDesk(lotId, cx - 56, by + 196, 112, 22, "h", "tech", true);
        addCiv(lotId, cx, by + 174, "clerk", Math.PI / 2);
        addLoot(lotId, cx, by + 207, "register_cash", { onDesk: true });

        addLoot(lotId, cx - 70, by + 66, pickByRarity(["vr_headset", "gpu_crate"]));
        addLoot(lotId, cx + 70, by + 66, pickByRarity(["diamond_case", "vr_headset", "gpu_crate"]));
        addLoot(lotId, cx - 104, by + 292, pickByRarity(["phone_box", "laptop_case"]));
        addLoot(lotId, cx + 104, by + 292, pickByRarity(["laptop_case", "vr_headset"]));
        addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label: "TECH HAUS"
        });
      } else if (type === "jewelry") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "jewelry" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "E", x: bx + bw, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "W", x: bx, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwJewel = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
        ]);
        const doors = dwJewel.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwJewel.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
        addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.75, "VIP Back Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.75, "Interior VIP Door", "single");

        // Boutique reception counter with jeweler behind & register on desk
        addDesk(lotId, cx - 56, by + 198, 112, 22, "h", "jewelry", true);
        addCiv(lotId, cx, by + 176, "jeweler", Math.PI / 2);
        addLoot(lotId, cx, by + 209, "register_cash", { onDesk: true });

        addLoot(lotId, cx - 64, by + 66, pickByRarity(["diamond_case", "royal_tiara"]));
        addLoot(lotId, cx + 64, by + 66, pickByRarity(["gold_bar", "royal_tiara", "silver_ingot"]));
        addLoot(lotId, bx + 86, by + bh - 62, pickByRarity(["watch_tray", "pearl_necklace"]));
        addLoot(lotId, bx + bw - 86, by + bh - 62, pickByRarity(["pearl_necklace", "watch_tray"]));
        addCam(lotId, bx + bw - 26, by + 150, Math.PI * 0.75, 0.72, 205);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label: "JEWELERS"
        });
      } else if (type === "pawn_shop") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "pawn" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });

        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "E", x: bx + bw, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "W", x: bx, y: by + 244, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwPawn = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
        ]);
        const doors = dwPawn.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwPawn.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
        addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.65, "Pawn Back Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.65, "Vault Cage Door", "single");

        // Appraisal counter with pawnbroker behind & register on desk
        addDesk(lotId, cx - 56, by + 198, 112, 22, "h", "pawn", true);
        addCiv(lotId, cx, by + 176, "pawnbroker", Math.PI / 2);
        addLoot(lotId, cx, by + 209, "register_cash", { onDesk: true });

        // Backroom & showroom spawns mix both Jewelry and Bullion items
        addLoot(lotId, cx - 66, by + 66, pickByRarity(["silver_ingot", "gold_bar", "mint_coins", "bearer_bonds"]));
        addLoot(lotId, cx + 66, by + 66, pickByRarity(["diamond_case", "royal_tiara", "pearl_necklace"]));
        addLoot(lotId, bx + 86, by + bh - 62, pickByRarity(["watch_tray", "pearl_necklace", "diamond_case"]));
        addLoot(lotId, bx + bw - 86, by + bh - 62, pickByRarity(["mint_coins", "silver_ingot", "gold_bar"]));
        addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);

        windows.push(...lotWins);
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
          windows: lotWins,
          isIndoor: true,
          label: "PAWN SHOP"
        });
      } else if (type === "bank") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "bank" });
        zones.push({ kind: "vault", x: bx + 40, y: by + wt, w: bw - 80, h: 116 });

        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: "W", x: bx, y: by + bh - 82, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "E", x: bx + bw, y: by + bh - 82, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwBank = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
          { side: "W", x: bx, y: by + 204, w: 68 },
          { side: "E", x: bx + bw, y: by + 204, w: 68 }
        ]);
        const doors = dwBank.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwBank.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 116);
        addRoom(lotId, "main", bx + wt, by + 132 + 18, bw - wt * 2, bh - 150 - wt);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 3.2, "Vault Service Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dwDouble, 3.4, "Vault Door", "double");

        // Marble teller counter with teller behind
        addDesk(lotId, cx - 60, by + 224, 120, 24, "h", "bank", false);
        addCiv(lotId, cx, by + 200, "teller", Math.PI / 2);

        // Marble lobby pillars
        walls.push({ x: bx + 72, y: by + bh - 106, w: 26, h: 26, kind: "pillar" });
        walls.push({ x: bx + bw - 98, y: by + bh - 106, w: 26, h: 26, kind: "pillar" });

        addLoot(lotId, cx - 76, by + 70, pickByRarity(["mint_coins", "silver_ingot", "gold_bar"]));
        addLoot(lotId, cx, by + 68, pickByRarity(["silver_ingot", "diamond_case", "gold_bar", "armored_bag"]));
        addLoot(lotId, cx + 76, by + 70, pickByRarity(["gold_bar", "bearer_bonds"]));
        addLoot(lotId, bx + bw - 52, by + 196, "atm_cash");

        addCam(lotId, bx + 26, by + 166, Math.PI * 0.16, 0.65, 225);
        addCam(lotId, bx + bw - 26, by + 166, Math.PI * 0.84, 0.65, 225);

        windows.push(...lotWins);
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
          windows: lotWins,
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
      world: {
        width: worldW,
        height: worldH,
        gridCols: cols,
        gridRows: rows,
        roadWidth: roadW,
        lotSize,
        sidewalkWidth: pad,
        crosswalkWidth: cwWidth,
        wallThickness: wt,
        singleDoorWidth: dwSingle,
        doubleDoorWidth: dwDouble,
        borderWall
      },
      lots,
      zones,
      walls,
      props,
      lootSockets,
      cameras: keptCameras,
      civilians,
      lockedDoors,
      interiorDoors,
      rooms,
      windows,
      patrolNodes,
      patrolEdges,
      sidewalkNodes,
      sidewalkEdges,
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
        rooms: (bp.rooms || []).length,
        windows: (bp.windows || []).length,
        patrolNodes: bp.patrolNodes.length,
        patrolEdges: bp.patrolEdges.length
      }
    };
  }

  window.TF.blueprint = { buildCityBlueprint, exportBlueprint };
})();