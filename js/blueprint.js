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
      wildMergedLabel: "MEGA MART",
      wildWalkwayLabel: "BODEGA WALK",
      extremeMergedLabel: "HYPER MART",
      extremeWalkwayLabel: "DELI PLAZA",
      vaultLoot: [["watch_tray", "gold_bracelet", "pearl_necklace"], ["phone_box", "tablet_slate", "laptop_case", "camera_rig"]],
      extraRoomLoot: [["phone_box", "tablet_slate", "laptop_case", "camera_rig"], ["watch_tray", "gold_bracelet", "tablet_slate", "camera_rig"]],
      wing1Loot: [["phone_box", "tablet_slate", "laptop_case"]],
      wing2Loot: [["watch_tray", "gold_bracelet", "phone_box"], ["phone_box", "tablet_slate", "camera_rig"]],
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
      wildMergedLabel: "CYBER COMPLEX",
      wildWalkwayLabel: "CYBER ARCADE",
      extremeMergedLabel: "SILICON HQ",
      extremeWalkwayLabel: "TECH ATRIUM",
      vaultLoot: [["vr_headset", "drone_pack", "gpu_crate", "server_blade"], ["diamond_case", "vr_headset", "drone_pack", "gpu_crate", "server_blade"]],
      extraRoomLoot: [["laptop_case", "camera_rig", "vr_headset", "drone_pack"], ["phone_box", "tablet_slate", "laptop_case", "camera_rig"]],
      wing1Loot: [["phone_box", "tablet_slate", "laptop_case", "camera_rig"]],
      wing2Loot: [["laptop_case", "camera_rig", "vr_headset", "drone_pack"], ["phone_box", "tablet_slate", "laptop_case"]],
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
      wildMergedLabel: "DIAMOND PALACE",
      wildWalkwayLabel: "GEM ATRIUM",
      extremeMergedLabel: "CROWN PALACE",
      extremeWalkwayLabel: "TIARA WALK",
      vaultLoot: [["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg"], ["gold_bar", "gold_stack", "royal_tiara", "faberge_egg", "silver_ingot", "platinum_bar"]],
      extraRoomLoot: [["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring"], ["pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"]],
      wing1Loot: [["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring"]],
      wing2Loot: [["pearl_necklace", "ruby_ring", "watch_tray", "gold_bracelet"], ["gold_bracelet", "watch_tray", "ruby_ring"]],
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
      wildMergedLabel: "BULLION EMPORIUM",
      wildWalkwayLabel: "GOLD ARCADE",
      extremeMergedLabel: "GOLD FORTRESS",
      extremeWalkwayLabel: "PAWN COURT",
      vaultLoot: [
        ["silver_ingot", "platinum_bar", "gold_bar", "gold_stack", "mint_coins", "bullion_medals", "bearer_bonds", "treasury_plates"],
        ["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg", "pearl_necklace", "ruby_ring"]
      ],
      extraRoomLoot: [
        ["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"],
        ["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]
      ],
      wing1Loot: [["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "mint_coins", "bullion_medals", "silver_ingot", "platinum_bar"]],
      wing2Loot: [
        ["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"],
        ["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"]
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
      wildMergedLabel: "ARMORED CENTER",
      wildWalkwayLabel: "CASH PASSAGE",
      extremeMergedLabel: "CASH CITADEL",
      extremeWalkwayLabel: "ARMORED WALK",
      vaultLoot: [["silver_ingot", "mint_coins", "gold_bar"], ["bearer_bonds", "bullion_medals", "platinum_bar"]],
      extraRoomLoot: [["phone_box", "tablet_slate", "laptop_case", "camera_rig"], ["watch_tray", "gold_bracelet", "silver_ingot"]],
      wing1Loot: [["phone_box", "tablet_slate", "laptop_case", "camera_rig"]],
      wing2Loot: [["watch_tray", "gold_bracelet", "tablet_slate"], ["phone_box", "tablet_slate", "laptop_case", "camera_rig"]],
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
      wildMergedLabel: "RESERVE HQ",
      wildWalkwayLabel: "BULLION PLAZA",
      extremeMergedLabel: "CITADEL HQ",
      extremeWalkwayLabel: "VAULT PLAZA",
      vaultLoot: [["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"], ["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates"], ["diamond_case", "emerald_brooch", "royal_tiara"]],
      extraRoomLoot: [["silver_ingot", "mint_coins", "bearer_bonds"], ["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]],
      wing1Loot: [["silver_ingot", "mint_coins", "bearer_bonds"]],
      wing2Loot: [["mint_coins", "bearer_bonds", "watch_tray"], ["silver_ingot", "bullion_medals", "gold_bracelet"]],
      deskLoot: "register_cash"
    }
  };

  function buildCityBlueprint(seedInput, options) {
    const { createRng } = window.TF.rng;
    const cfg = window.TF.config;
    const { TUNING, HOT_CATEGORIES, ITEMS, RARITY_INFO } = cfg;

    const isDebug = Boolean(options && options.debug);
    const seed = String(seedInput == null ? "48219" : seedInput).trim() || "48219";
    const rng = createRng(seed);

    const citySize = isDebug ? "medium" : cfg.sanitizeCitySize(options && options.size);
    const cityShape = isDebug ? "grid" : cfg.sanitizeCityShape(options && (options.type || options.shape));
    const preset = cfg.CITY_PRESETS[citySize] || cfg.CITY_PRESETS.medium;
    const cornerStyleMode = cfg.sanitizeCornerStyleMode(
      options && options.cornerStyleMode != null ? options.cornerStyleMode : TUNING.cornerStyleMode
    );

    const cols = isDebug ? 6 : (cityShape === "freeform" ? preset.freeformGridSize : preset.gridSize);
    const rows = isDebug ? 33 : (cityShape === "freeform" ? preset.freeformGridSize : preset.gridSize);
    const targetTiles = isDebug ? cols * rows : preset.tileCount;
    const roadScale = TUNING.roadScale || 1;
    const sidewalkScale = TUNING.sidewalkScale || 1;
    const baseRoadW = TUNING.baseRoadWidth || 144;
    const basePad = TUNING.baseSidewalkPad || 40;
    const buildingSize = TUNING.buildingSize || 360;
    const roadW = Math.round(baseRoadW * roadScale);
    const pad = Math.round(basePad * sidewalkScale);
    const alleyW = TUNING.alleyWidth || 96;
    const alleyPairChance = TUNING.alleyPairChance != null ? TUNING.alleyPairChance : 0.45;
    const flankPadWeights = TUNING.flankPadWeights || { parking_pad: 0.55, service_yard: 0.45 };
    const alleyRng = createRng(`${seed}_alley_pairs`);
    const flankRng = createRng(`${seed}_flanks`);
    const lotSize = buildingSize + pad * 2;
    const borderWall = TUNING.borderWall || 20;
    const cwWidth = TUNING.crosswalkWidth || 68;
    const borderOffset = borderWall + pad;
    const wt = TUNING.wallThickness;
    const dwSingle = TUNING.singleDoorWidth || 38;
    const dwDouble = TUNING.doubleDoorWidth || TUNING.doorWidth || 68;

    const roadGridW = (cols + 1) * roadW + cols * lotSize;
    const roadGridH = (rows + 1) * roadW + rows * lotSize;
    const worldW = borderOffset * 2 + roadGridW;
    const worldH = borderOffset * 2 + roadGridH;

    const roadX0 = (ix) => borderOffset + ix * (lotSize + roadW);
    const roadX1 = (ix) => roadX0(ix) + roadW;
    const roadY0 = (iy) => borderOffset + iy * (lotSize + roadW);
    const roadY1 = (iy) => roadY0(iy) + roadW;
    const cellX = (gx) => roadX1(gx);
    const cellY = (gy) => roadY1(gy);

    // Build active tile mask (all true for grid/debug, connected N^2 cluster inside (N+1)x(N+1) for freeform)
    const active = Array.from({ length: rows }, () => Array(cols).fill(cityShape !== "freeform" || isDebug));
    const inBounds = (gx, gy) => gx >= 0 && gx < cols && gy >= 0 && gy < rows;
    const isActive = (gx, gy) => inBounds(gx, gy) && active[gy][gx];

    function countActiveComponents(mask) {
      const seen = Array.from({ length: rows }, () => Array(cols).fill(false));
      let comps = 0;
      let total = 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!mask[gy][gx]) continue;
          total++;
          if (seen[gy][gx]) continue;
          comps++;
          const q = [[gx, gy]];
          seen[gy][gx] = true;
          while (q.length) {
            const [cx, cy] = q.shift();
            for (const [dx, dy] of dirs) {
              const nx = cx + dx;
              const ny = cy + dy;
              if (inBounds(nx, ny) && mask[ny][nx] && !seen[ny][nx]) {
                seen[ny][nx] = true;
                q.push([nx, ny]);
              }
            }
          }
        }
      }
      return { components: comps, count: total };
    }

    function countConcaveExteriorCorners(mask) {
      let c = 0;
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (mask[gy][gx]) continue;
          const n = gy > 0 && mask[gy - 1][gx];
          const s = gy < rows - 1 && mask[gy + 1][gx];
          const w = gx > 0 && mask[gy][gx - 1];
          const e = gx < cols - 1 && mask[gy][gx + 1];
          if (n && w) c++;
          if (n && e) c++;
          if (s && w) c++;
          if (s && e) c++;
        }
      }
      return c;
    }

    function isMaskValidFreeform(mask, requireConcave) {
      const stats = countActiveComponents(mask);
      if (stats.count !== targetTiles || stats.components !== 1) return false;
      // Avoid isolated 1-cell interior holes enclosed on all 4 sides
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (mask[gy][gx]) continue;
          const n = gy > 0 && mask[gy - 1][gx];
          const s = gy < rows - 1 && mask[gy + 1][gx];
          const w = gx > 0 && mask[gy][gx - 1];
          const e = gx < cols - 1 && mask[gy][gx + 1];
          if (n && s && w && e) return false;
        }
      }
      if (requireConcave && countConcaveExteriorCorners(mask) < 1) return false;
      return true;
    }

    if (cityShape === "freeform" && !isDebug) {
      const freeformRng = createRng(`${seed}_freeform_${citySize}`);
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      let chosenMask = null;

      for (let attempt = 0; attempt < 10 && !chosenMask; attempt++) {
        const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
        const innerCoords = [];
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            if (cols >= 3 && rows >= 3 && gx >= 1 && gx <= cols - 2 && gy >= 1 && gy <= rows - 2) {
              innerCoords.push([gx, gy]);
            }
          }
        }
        const seedCell = innerCoords.length ? freeformRng.pick(innerCoords) : [Math.floor(cols / 2), Math.floor(rows / 2)];
        mask[seedCell[1]][seedCell[0]] = true;
        let placed = 1;
        let minX = seedCell[0], maxX = seedCell[0], minY = seedCell[1], maxY = seedCell[1];

        while (placed < targetTiles) {
          const frontier = [];
          const seen = new Set();
          for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
              if (!mask[gy][gx]) continue;
              for (const [dx, dy] of dirs) {
                const nx = gx + dx;
                const ny = gy + dy;
                if (!inBounds(nx, ny) || mask[ny][nx]) continue;
                const k = `${nx},${ny}`;
                if (seen.has(k)) continue;
                seen.add(k);
                let adj = 0;
                for (const [ax, ay] of dirs) {
                  if (inBounds(nx + ax, ny + ay) && mask[ny + ay][nx + ax]) adj++;
                }
                const expandsX = nx < minX || nx > maxX;
                const expandsY = ny < minY || ny > maxY;
                let weight = adj === 2 ? 3.0 : adj === 1 ? 2.2 : adj === 3 ? 1.4 : 0.45;
                if (expandsX || expandsY) weight += 1.6;
                // Slightly bias against filling straight into a plain (N x N) corner block
                const nextSpanX = Math.max(maxX, nx) - Math.min(minX, nx) + 1;
                const nextSpanY = Math.max(maxY, ny) - Math.min(minY, ny) + 1;
                if (nextSpanX === cols || nextSpanY === rows) weight += 0.35;
                frontier.push({ gx: nx, gy: ny, weight });
              }
            }
          }
          if (!frontier.length) break;
          let sumW = 0;
          for (const f of frontier) sumW += f.weight;
          let pick = freeformRng.next() * sumW;
          let chosen = frontier[frontier.length - 1];
          for (const f of frontier) {
            pick -= f.weight;
            if (pick <= 0) {
              chosen = f;
              break;
            }
          }
          mask[chosen.gy][chosen.gx] = true;
          placed++;
          if (chosen.gx < minX) minX = chosen.gx;
          if (chosen.gx > maxX) maxX = chosen.gx;
          if (chosen.gy < minY) minY = chosen.gy;
          if (chosen.gy > maxY) maxY = chosen.gy;
        }

        if (isMaskValidFreeform(mask, true)) {
          chosenMask = mask;
        }
      }

      if (!chosenMask) {
        // Clean deterministic L-stepped fallback verified by BFS
        const fb = Array.from({ length: rows }, () => Array(cols).fill(false));
        const nBase = Math.max(1, cols - 1);
        let placed = 0;
        for (let gy = 0; gy < nBase && placed < targetTiles; gy++) {
          for (let gx = 0; gx < nBase && placed < targetTiles; gx++) {
            if (gy === nBase - 1 && gx === nBase - 1) continue;
            fb[gy][gx] = true;
            placed++;
          }
        }
        // Step one tile into the outer margin so the silhouette always has a concave exterior corner
        const extras = [[nBase, 0], [0, nBase], [nBase, 1], [1, nBase], [nBase - 1, nBase - 1]];
        for (const [ex, ey] of extras) {
          if (placed >= targetTiles) break;
          if (inBounds(ex, ey) && !fb[ey][ex]) {
            fb[ey][ex] = true;
            placed++;
          }
        }
        for (let gy = 0; gy < rows && placed < targetTiles; gy++) {
          for (let gx = 0; gx < cols && placed < targetTiles; gx++) {
            if (!fb[gy][gx]) {
              fb[gy][gx] = true;
              placed++;
            }
          }
        }
        chosenMask = fb;
      }

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) active[gy][gx] = chosenMask[gy][gx];
      }
    }

    const zones = [];
    const walls = [];
    const lots = [];
    const cornerTransitionLots = [];
    const lootSockets = [];
    const cameras = [];
    const civilians = [];
    const lockedDoors = [];
    const interiorDoors = [];
    const rooms = [];
    const windows = [];
    const props = [];

    // Active road node/edge topology
    const nodeActive = (ix, iy) =>
      isActive(ix - 1, iy - 1) || isActive(ix, iy - 1) || isActive(ix - 1, iy) || isActive(ix, iy);
    const hEdgeStructActive = (ix, iy) => isActive(ix, iy - 1) || isActive(ix, iy);
    const vEdgeStructActive = (ix, iy) => isActive(ix - 1, iy) || isActive(ix, iy);

    // 1. Perimeter sidewalk, road network background, corner transitions, and outer city wall
    if (cityShape !== "freeform" || isDebug) {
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

      walls.push({ x: 0, y: 0, w: worldW, h: borderWall, kind: "perimeter", inwardSide: "S" });
      walls.push({ x: 0, y: worldH - borderWall, w: worldW, h: borderWall, kind: "perimeter", inwardSide: "N" });
      walls.push({ x: 0, y: borderWall, w: borderWall, h: worldH - borderWall * 2, kind: "perimeter", inwardSide: "E" });
      walls.push({ x: worldW - borderWall, y: borderWall, w: borderWall, h: worldH - borderWall * 2, kind: "perimeter", inwardSide: "W" });
    } else {
      // Non-overlapping road geometry covering every active road node and active road segment
      for (let iy = 0; iy <= rows; iy++) {
        for (let ix = 0; ix <= cols; ix++) {
          if (nodeActive(ix, iy)) {
            zones.push({
              kind: "road",
              x: roadX0(ix),
              y: roadY0(iy),
              w: roadW,
              h: roadW
            });
          }
          if (ix < cols && hEdgeStructActive(ix, iy)) {
            zones.push({
              kind: "road",
              x: cellX(ix),
              y: roadY0(iy),
              w: lotSize,
              h: roadW
            });
          }
          if (iy < rows && vEdgeStructActive(ix, iy)) {
            zones.push({
              kind: "road",
              x: roadX0(ix),
              y: cellY(iy),
              w: roadW,
              h: lotSize
            });
          }
        }
      }

      // Compute exact union of expanded active envelopes E(gx, gy) on a tiny breakpoint grid
      const xSet = new Set();
      const ySet = new Set();
      const envelopes = [];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!isActive(gx, gy)) continue;
          const env = {
            x0: roadX0(gx) - pad,
            y0: roadY0(gy) - pad,
            x1: roadX1(gx + 1) + pad,
            y1: roadY1(gy + 1) + pad
          };
          envelopes.push(env);
          xSet.add(env.x0);
          xSet.add(env.x1);
          ySet.add(env.y0);
          ySet.add(env.y1);
        }
      }
      const xs = Array.from(xSet).sort((a, b) => a - b);
      const ys = Array.from(ySet).sort((a, b) => a - b);
      const nxCells = xs.length - 1;
      const nyCells = ys.length - 1;
      const inside = Array.from({ length: nyCells }, () => Array(nxCells).fill(false));
      for (let j = 0; j < nyCells; j++) {
        const my = (ys[j] + ys[j + 1]) * 0.5;
        for (let i = 0; i < nxCells; i++) {
          const mx = (xs[i] + xs[i + 1]) * 0.5;
          for (let k = 0; k < envelopes.length; k++) {
            const e = envelopes[k];
            if (mx >= e.x0 && mx <= e.x1 && my >= e.y0 && my <= e.y1) {
              inside[j][i] = true;
              break;
            }
          }
        }
      }
      const isIn = (i, j) => i >= 0 && i < nxCells && j >= 0 && j < nyCells && inside[j][i];

      // Continuous perimeter sidewalk beneath roads (y = 0.0 < road 0.08)
      for (let j = 0; j < nyCells; j++) {
        for (let i = 0; i < nxCells; i++) {
          if (!inside[j][i]) continue;
          zones.push({
            kind: "perimeter_sidewalk",
            x: xs[i],
            y: ys[j],
            w: xs[i + 1] - xs[i],
            h: ys[j + 1] - ys[j]
          });
        }
      }

      // Collect unit outer boundary edges
      const hRaw = []; // { y, x0, x1, inwardSide: "S"|"N" }
      const vRaw = []; // { x, y0, y1, inwardSide: "E"|"W" }
      for (let j = 0; j < nyCells; j++) {
        for (let i = 0; i < nxCells; i++) {
          if (!inside[j][i]) continue;
          if (!isIn(i, j - 1)) hRaw.push({ y: ys[j], x0: xs[i], x1: xs[i + 1], inwardSide: "S" });
          if (!isIn(i, j + 1)) hRaw.push({ y: ys[j + 1], x0: xs[i], x1: xs[i + 1], inwardSide: "N" });
          if (!isIn(i - 1, j)) vRaw.push({ x: xs[i], y0: ys[j], y1: ys[j + 1], inwardSide: "E" });
          if (!isIn(i + 1, j)) vRaw.push({ x: xs[i + 1], y0: ys[j], y1: ys[j + 1], inwardSide: "W" });
        }
      }

      // Merge collinear boundary segments with matching coord & inwardSide
      const mergeSegs = (arr, coordKey, aKey, bKey) => {
        const groups = new Map();
        for (const s of arr) {
          const gk = `${s[coordKey]}_${s.inwardSide}`;
          if (!groups.has(gk)) groups.set(gk, []);
          groups.get(gk).push(s);
        }
        const merged = [];
        for (const list of groups.values()) {
          list.sort((u, v) => u[aKey] - v[aKey]);
          let cur = { ...list[0] };
          for (let k = 1; k < list.length; k++) {
            if (Math.abs(list[k][aKey] - cur[bKey]) < 0.01) {
              cur[bKey] = list[k][bKey];
            } else {
              merged.push(cur);
              cur = { ...list[k] };
            }
          }
          merged.push(cur);
        }
        return merged;
      };
      const hSegs = mergeSegs(hRaw, "y", "x0", "x1");
      const vSegs = mergeSegs(vRaw, "x", "y0", "y1");

      // Detect concave (3/4 inside) and convex (1/4 inside) vertices
      const concaveMap = new Map(); // "x,y" -> descriptor
      const convexSet = new Set();
      const vKey = (x, y) => `${x},${y}`;
      const rawCorners = [];
      for (let j = 0; j < ys.length; j++) {
        for (let i = 0; i < xs.length; i++) {
          const nw = isIn(i - 1, j - 1);
          const ne = isIn(i, j - 1);
          const sw = isIn(i - 1, j);
          const se = isIn(i, j);
          const count = (nw ? 1 : 0) + (ne ? 1 : 0) + (sw ? 1 : 0) + (se ? 1 : 0);
          const cx = xs[i];
          const cy = ys[j];
          if (count === 1) {
            convexSet.add(vKey(cx, cy));
          } else if (count === 3) {
            let cornerId, dx, dy;
            if (!se) { cornerId = "NW"; dx = 1; dy = 1; }
            else if (!sw) { cornerId = "NE"; dx = -1; dy = 1; }
            else if (!ne) { cornerId = "SW"; dx = 1; dy = -1; }
            else { cornerId = "SE"; dx = -1; dy = -1; }
            // Find owning inactive grid cell for metadata
            const gx = Math.max(0, Math.min(cols - 1, Math.floor((cx + dx * 24 - roadX1(0)) / (lotSize + roadW))));
            const gy = Math.max(0, Math.min(rows - 1, Math.floor((cy + dy * 24 - roadY1(0)) / (lotSize + roadW))));
            rawCorners.push({ cx, cy, dx, dy, cornerId, gx, gy, key: vKey(cx, cy) });
          }
        }
      }

      // Deterministic corner surface & style assignment
      const cornerRng = createRng(`${seed}_corners_${citySize}`);
      const cornerStyles = rawCorners.map(() => {
        if (cornerStyleMode === "diagonal") return "diagonal";
        if (cornerStyleMode === "square_90") return "square_90";
        return cornerRng.next() < 0.5 ? "diagonal" : "square_90";
      });
      if (cornerStyleMode === "mixed" && cornerStyles.length >= 2) {
        const allSame = cornerStyles.every((st) => st === cornerStyles[0]);
        if (allSame) {
          const flipIdx = Math.floor(cornerRng.next() * cornerStyles.length);
          cornerStyles[flipIdx] = cornerStyles[0] === "diagonal" ? "square_90" : "diagonal";
        }
      }

      const maxDiag = Math.max(48, Math.floor((lotSize - 2 * pad) * 0.42));
      const maxSq = Math.max(40, Math.floor((lotSize - 2 * pad) * 0.36));
      const diagBase = Math.min(TUNING.cornerDiagonalChamfer || 148, maxDiag);
      const sqBase = Math.min(TUNING.cornerSquareStep || 112, maxSq);

      // Compute safe transition size clamped to adjoining segment lengths
      const findAdjSegLen = (cx, cy, axis) => {
        if (axis === "h") {
          for (const s of hSegs) {
            if (Math.abs(s.y - cy) < 0.5 && (Math.abs(s.x0 - cx) < 0.5 || Math.abs(s.x1 - cx) < 0.5)) {
              return s.x1 - s.x0;
            }
          }
        } else {
          for (const s of vSegs) {
            if (Math.abs(s.x - cx) < 0.5 && (Math.abs(s.y0 - cy) < 0.5 || Math.abs(s.y1 - cy) < 0.5)) {
              return s.y1 - s.y0;
            }
          }
        }
        return lotSize - 2 * pad;
      };

      rawCorners.forEach((c, idx) => {
        const style = cornerStyles[idx];
        const surfaceKind = cornerRng.next() < 0.5 ? "dead_grass" : "blank_concrete";
        const minAdj = Math.min(findAdjSegLen(c.cx, c.cy, "h"), findAdjSegLen(c.cx, c.cy, "v"));
        const safeCap = Math.max(36, Math.floor((minAdj - 24) * 0.5));
        const trim = Math.min(style === "diagonal" ? diagBase : sqBase, safeCap);
        const desc = { ...c, style, surfaceKind, trim };
        concaveMap.set(c.key, desc);

        const xA = c.cx;
        const yA = c.cy;
        const xB = c.cx + c.dx * trim;
        const yB = c.cy + c.dy * trim;
        const minX = Math.min(xA, xB);
        const minY = Math.min(yA, yB);

        if (style === "diagonal") {
          const polygon = [[xA, yA], [xB, yA], [xA, yB]];
          zones.push({
            kind: surfaceKind,
            isCornerTransition: true,
            cornerStyle: "diagonal",
            cornerId: c.cornerId,
            gx: c.gx,
            gy: c.gy,
            polygon,
            x: minX,
            y: minY,
            w: trim,
            h: trim
          });

          // Outward unit normal pointing away from playable city into void
          const nx = c.dx / Math.SQRT2;
          const ny = c.dy / Math.SQRT2;
          const halfT = borderWall * 0.5;
          // Base hypotenuse centerline shifted outward by half wall thickness
          let px1 = xB + nx * halfT;
          let py1 = yA + ny * halfT;
          let px2 = xA + nx * halfT;
          let py2 = yB + ny * halfT;
          // Extend both ends along segment tangent to miter-seal with orthogonal wall ends
          const segLen = Math.hypot(px2 - px1, py2 - py1) || 1;
          const ux = (px2 - px1) / segLen;
          const uy = (py2 - py1) / segLen;
          const miterExt = borderWall * 0.72;
          px1 -= ux * miterExt;
          py1 -= uy * miterExt;
          px2 += ux * miterExt;
          py2 += uy * miterExt;
          const bbMinX = Math.min(px1, px2) - halfT;
          const bbMinY = Math.min(py1, py2) - halfT;
          const bbMaxX = Math.max(px1, px2) + halfT;
          const bbMaxY = Math.max(py1, py2) + halfT;
          walls.push({
            kind: "perimeter",
            shape: "diagonal",
            x1: px1,
            y1: py1,
            x2: px2,
            y2: py2,
            thickness: borderWall,
            inwardNx: -nx,
            inwardNy: -ny,
            x: bbMinX,
            y: bbMinY,
            w: bbMaxX - bbMinX,
            h: bbMaxY - bbMinY
          });

          cornerTransitionLots.push({
            id: `corner_${idx}`,
            gx: c.gx,
            gy: c.gy,
            cornerId: c.cornerId,
            cornerStyle: "diagonal",
            surfaceKind,
            size: trim,
            rect: { x: minX, y: minY, w: trim, h: trim },
            polygon
          });
        } else {
          // square_90 stepped corner transition & crisp 90-degree wall bend
          zones.push({
            kind: surfaceKind,
            isCornerTransition: true,
            cornerStyle: "square_90",
            cornerId: c.cornerId,
            gx: c.gx,
            gy: c.gy,
            x: minX,
            y: minY,
            w: trim,
            h: trim
          });
          // Outer horizontal leg along y = yB (from xA to xB), extending borderWall at corner bend
          const hx0 = Math.min(xA, xB);
          const hw = Math.abs(xB - xA) + borderWall;
          const hy = c.dy > 0 ? yB : yB - borderWall;
          const hStartX = c.dx > 0 ? hx0 : hx0 - borderWall;
          walls.push({
            kind: "perimeter",
            x: hStartX,
            y: hy,
            w: hw,
            h: borderWall,
            inwardSide: c.dy > 0 ? "N" : "S"
          });
          // Outer vertical leg along x = xB (from yA to yB)
          const vy0 = Math.min(yA, yB);
          const vh = Math.abs(yB - yA);
          const vx = c.dx > 0 ? xB : xB - borderWall;
          walls.push({
            kind: "perimeter",
            x: vx,
            y: vy0,
            w: borderWall,
            h: vh,
            inwardSide: c.dx > 0 ? "W" : "E"
          });

          cornerTransitionLots.push({
            id: `corner_${idx}`,
            gx: c.gx,
            gy: c.gy,
            cornerId: c.cornerId,
            cornerStyle: "square_90",
            surfaceKind,
            size: trim,
            rect: { x: minX, y: minY, w: trim, h: trim }
          });
        }
      });

      // Emit trimmed/extended axis-aligned outer perimeter walls
      for (const s of hSegs) {
        let sx0 = s.x0;
        let sx1 = s.x1;
        const leftConcave = concaveMap.get(vKey(s.x0, s.y));
        const rightConcave = concaveMap.get(vKey(s.x1, s.y));
        if (leftConcave) sx0 += leftConcave.trim;
        else if (convexSet.has(vKey(s.x0, s.y))) sx0 -= borderWall;
        if (rightConcave) sx1 -= rightConcave.trim;
        else if (convexSet.has(vKey(s.x1, s.y))) sx1 += borderWall;
        if (sx1 - sx0 < 2) continue;
        const wy = s.inwardSide === "S" ? s.y - borderWall : s.y;
        walls.push({
          x: sx0,
          y: wy,
          w: sx1 - sx0,
          h: borderWall,
          kind: "perimeter",
          inwardSide: s.inwardSide
        });
      }
      for (const s of vSegs) {
        let sy0 = s.y0;
        let sy1 = s.y1;
        const topConcave = concaveMap.get(vKey(s.x, s.y0));
        const botConcave = concaveMap.get(vKey(s.x, s.y1));
        if (topConcave) sy0 += topConcave.trim;
        else if (convexSet.has(vKey(s.x, s.y0))) sy0 -= borderWall;
        if (botConcave) sy1 -= botConcave.trim;
        else if (convexSet.has(vKey(s.x, s.y1))) sy1 += borderWall;
        if (sy1 - sy0 < 2) continue;
        const wx = s.inwardSide === "E" ? s.x - borderWall : s.x;
        walls.push({
          x: wx,
          y: sy0,
          w: borderWall,
          h: sy1 - sy0,
          kind: "perimeter",
          inwardSide: s.inwardSide
        });
      }
    }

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
          kind: nodeActive(ix, iy) ? "road" : "inactive"
        });
      }
    }

    const totalRoadNodes = patrolNodes.length;
    function isRoadGraphConnected(blockedSet) {
      const adj = Array.from({ length: totalRoadNodes }, () => []);
      const activeIds = [];
      for (let iy = 0; iy <= rows; iy++) {
        for (let ix = 0; ix <= cols; ix++) {
          const u = nodeIndex(ix, iy);
          if (nodeActive(ix, iy)) activeIds.push(u);
          if (ix < cols && hEdgeStructActive(ix, iy)) {
            const v = nodeIndex(ix + 1, iy);
            if (!blockedSet.has(edgeKey(u, v))) {
              adj[u].push(v);
              adj[v].push(u);
            }
          }
          if (iy < rows && vEdgeStructActive(ix, iy)) {
            const v = nodeIndex(ix, iy + 1);
            if (!blockedSet.has(edgeKey(u, v))) {
              adj[u].push(v);
              adj[v].push(u);
            }
          }
        }
      }
      if (!activeIds.length) return false;
      for (const id of activeIds) {
        if (adj[id].length < 2) return false;
      }
      const visited = new Set([activeIds[0]]);
      const queue = [activeIds[0]];
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const nxt of adj[cur]) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      return visited.size === activeIds.length;
    }

    // 3. Footprint planning: extract + fence + multi-tile footprints (size-aware)
    const occupied = Array.from({ length: rows }, (_, gy) =>
      Array.from({ length: cols }, (_, gx) => !isActive(gx, gy))
    );
    const blockedEdges = new Set();
    const footprints = [];
    const debugRowLabels = [];
    let extractCoord = null;

    if (isDebug) {
      const formatTypeTitle = (t) =>
        ({
          extract_lot: "EXTRACT LOT",
          fence_alley: "FENCE ALLEY",
          park: "PARK",
          atm_plaza: "ATM PLAZA",
          corner_store: "CORNER STORE",
          electronics: "ELECTRONICS",
          jewelry: "JEWELRY",
          pawn_shop: "PAWN SHOP",
          bank: "BANK"
        }[t] || t.toUpperCase());

      // Section 1: 1x1 locations (9 rows x 3 variants across gx = 0..2, gy = 0..8)
      const debug1x1Types = [
        "extract_lot",
        "fence_alley",
        "park",
        "atm_plaza",
        "corner_store",
        "electronics",
        "jewelry",
        "pawn_shop",
        "bank"
      ];
      debug1x1Types.forEach((type, gy) => {
        for (let variantIdx = 0; variantIdx < 3; variantIdx++) {
          footprints.push({
            gx: variantIdx,
            gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            cells: [{ gx: variantIdx, gy }],
            fixedType: type,
            type,
            forcedVariantIdx: variantIdx
          });
        }
        debugRowLabels.push({
          x: roadCentersX[0],
          y: borderOffset + roadW + gy * (lotSize + roadW) + lotSize / 2,
          title: `1×1 · ${formatTypeTitle(type)}`,
          sub: "CLASSIC · WILD · EXTREME →"
        });
      });

      // Section 2: 2x1 wide locations (12 rows x 3 variants across gx = 0,2,4, gy = 9..20)
      const debugMultiThemes = [
        "atm_plaza",
        "corner_store",
        "electronics",
        "jewelry",
        "pawn_shop",
        "bank"
      ];
      let curGy = 9;
      debugMultiThemes.forEach((type) => {
        ["walkway", "merged"].forEach((gapMode) => {
          for (let variantIdx = 0; variantIdx < 3; variantIdx++) {
            const gx = variantIdx * 2;
            footprints.push({
              gx,
              gy: curGy,
              spanW: 2,
              spanH: 1,
              gapMode,
              cells: [
                { gx, gy: curGy },
                { gx: gx + 1, gy: curGy }
              ],
              fixedType: type,
              type,
              forcedVariantIdx: variantIdx
            });
            blockedEdges.add(edgeKey(nodeIndex(gx + 1, curGy), nodeIndex(gx + 1, curGy + 1)));
          }
          debugRowLabels.push({
            x: roadCentersX[0],
            y: borderOffset + roadW + curGy * (lotSize + roadW) + lotSize / 2,
            title: `2×1 ${gapMode === "walkway" ? "WALK" : "MERGED"} · ${formatTypeTitle(type)}`,
            sub: "CLASSIC · WILD · EXTREME →"
          });
          curGy++;
        });
      });

      // Section 3: 1x2 tall locations (6 bands x 2 rows x 6 variants across gx = 0..5, gy = 21..32)
      debugMultiThemes.forEach((type, idx) => {
        const gy = 21 + idx * 2;
        for (let gx = 0; gx < 6; gx++) {
          const gapMode = gx < 3 ? "walkway" : "merged";
          const variantIdx = gx < 3 ? gx : gx - 3;
          footprints.push({
            gx,
            gy,
            spanW: 1,
            spanH: 2,
            gapMode,
            cells: [
              { gx, gy },
              { gx, gy: gy + 1 }
            ],
            fixedType: type,
            type,
            forcedVariantIdx: variantIdx
          });
          blockedEdges.add(edgeKey(nodeIndex(gx, gy + 1), nodeIndex(gx + 1, gy + 1)));
        }
        debugRowLabels.push({
          x: roadCentersX[0],
          y: borderOffset + roadW + gy * (lotSize + roadW) + lotSize + roadW / 2,
          title: `1×2 TALL · ${formatTypeTitle(type)}`,
          sub: "WALKWAY ×3 · MERGED ×3 →"
        });
      });
    } else {
      // Reserve Extract on one outer corner lot (grid) or active boundary lot (freeform)
      let extractCandidates = [];
      if (cityShape === "freeform") {
        const cornerish = [];
        const boundary = [];
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            if (!isActive(gx, gy)) continue;
            const activeNeighbors =
              (isActive(gx - 1, gy) ? 1 : 0) +
              (isActive(gx + 1, gy) ? 1 : 0) +
              (isActive(gx, gy - 1) ? 1 : 0) +
              (isActive(gx, gy + 1) ? 1 : 0);
            if (activeNeighbors <= 2) cornerish.push({ gx, gy });
            if (activeNeighbors <= 3) boundary.push({ gx, gy });
          }
        }
        extractCandidates = cornerish.length ? cornerish : boundary;
      } else {
        extractCandidates = [
          { gx: 0, gy: 0 },
          { gx: cols - 1, gy: 0 },
          { gx: 0, gy: rows - 1 },
          { gx: cols - 1, gy: rows - 1 }
        ].filter((c) => isActive(c.gx, c.gy));
      }
      extractCoord = rng.pick(extractCandidates);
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

      // Size-scaled multi-tile building placement (never straddling void or corner transition lots)
      if (preset.multiTileMode === "small") {
        const orient = rng.next() < 0.5 ? "h" : "v";
        const gapChoices = ["walkway", "merged", "alley"];
        const gapMode = gapChoices[Math.floor(rng.next() * gapChoices.length)];
        if (!placeMultiTile(orient, gapMode)) {
          placeMultiTile(orient === "h" ? "v" : "h", gapMode);
        }
      } else {
        // Medium (and baseline for Large): guarantee at least one 2x1 wide, one 1x2 tall, one walkway, one merged, and one 96-unit alley pair
        const firstGap = rng.next() < 0.5 ? "walkway" : "merged";
        const secondGap = firstGap === "walkway" ? "merged" : "walkway";
        if (!placeMultiTile("h", firstGap)) placeMultiTile("v", firstGap);
        if (!placeMultiTile("v", secondGap)) placeMultiTile("h", secondGap);

        // Pair 3: always an alley pair (preserve original main rng stream alignment)
        const thirdOrient = rng.next() < 0.5 ? "h" : "v";
        rng.next(); // preserve original thirdGap draw
        if (!placeMultiTile(thirdOrient, "alley")) {
          placeMultiTile(thirdOrient === "h" ? "v" : "h", "alley");
        }

        // Optional Pair 4: extra alley pair using decoupled alleyRng
        if (alleyRng.next() < alleyPairChance) {
          const fourthOrient = alleyRng.next() < 0.5 ? "h" : "v";
          if (!placeMultiTile(fourthOrient, "alley")) {
            placeMultiTile(fourthOrient === "h" ? "v" : "h", "alley");
          }
        }

        // Large preset: +2 extra 2x1 / 1x2 buildings
        if (preset.multiTileMode === "large") {
          const extraMultiRng = createRng(`${seed}_extra_multi_${citySize}`);
          const gapModes = ["walkway", "merged", "alley"];
          for (let ex = 0; ex < 2; ex++) {
            const prefOrient = ex % 2 === 0 ? "h" : "v";
            const gapMode = gapModes[Math.floor(extraMultiRng.next() * gapModes.length)];
            if (!placeMultiTile(prefOrient, gapMode)) {
              placeMultiTile(prefOrient === "h" ? "v" : "h", gapMode);
            }
          }
        }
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
    }

    // Populate patrolEdges omitting inactive edges and blocked interior road edges
    const patrolEdges = [];
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (ix < cols && hEdgeStructActive(ix, iy)) {
          const v = nodeIndex(ix + 1, iy);
          if (!blockedEdges.has(edgeKey(u, v))) patrolEdges.push([u, v]);
        }
        if (iy < rows && vEdgeStructActive(ix, iy)) {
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

    // Place 1 streetlight per active intersection (crosswalk signals are placed per selected crosswalk after lot/alley generation)
    const cornerOff = roadW / 2 + 7;
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (!isIntersection[u]) continue;

        const nx = roadCentersX[ix];
        const ny = roadCentersY[iy];
        const lightCornerIdx = Math.floor(rng.next() * 4);
        rng.next(); // preserve original clockwise draw alignment
        rng.range(0, 22); // preserve original signalPhase draw alignment
        rng.range(18, 24); // preserve original signalCycle draw alignment

        const cornerOffsetsLight = [
          { sx: -1, sy: -1 },
          { sx: 1, sy: -1 },
          { sx: 1, sy: 1 },
          { sx: -1, sy: 1 }
        ];
        const c = cornerOffsetsLight[lightCornerIdx];
        const px = nx + c.sx * cornerOff;
        const py = ny + c.sy * cornerOff;
        const lightRoll = rng.next();
        const lightState = lightRoll < 0.10 ? "broken" : lightRoll < 0.20 ? "damaged" : "normal";
        props.push({
          kind: "streetlight",
          x: px,
          y: py,
          lampX: px - c.sx * 24,
          lampY: py - c.sy * 24,
          lightState,
          flickerSeed: rng.range(0, 1000)
        });
      }
    }

    if (!isDebug) {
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
      const qVal = citySize === "small" ? 1 : citySize === "large" ? 3 : 2;
      const quotas = { corner_store: qVal, electronics: qVal, jewelry: qVal, pawn_shop: qVal, atm_plaza: qVal, park: qVal };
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
      if (opts && opts.facing != null) sock.facing = opts.facing;
      lootSockets.push(sock);
    };

    const addCam = (lotId, x, y, baseAngle, sweep = 0.9, range = 180, opts = null) => {
      const mode = (opts && opts.mode) || "sweep";
      const style = (opts && opts.style) || (mode === "spin" ? "dome" : "standard");
      const halfAngle = (opts && opts.halfAngle) || (style === "wide" ? 0.54 : style === "long" ? 0.23 : style === "dome" ? 0.4 : style === "fixed" ? 0.38 : 0.34);
      const speed = opts && opts.speed != null ? opts.speed : rng.range(0.75, 1.1);
      cameras.push({ id: `c_${camId++}`, lotId, x, y, baseAngle, sweep, range, speed, mode, style, halfAngle });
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

    const addLockedDoor = (lotId, x, y, w, h, orientation = "h", pickTime = 2.4, label = "Back Door", variant = "single", isExterior = true) => {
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
        variant,
        isExterior: Boolean(isExterior)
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
      addLockedDoor(lotId, gapStart, partY, doorW, partH, "h", pickTime, label, variant, false);
    };

    const addVerticalPartitionWithLockedDoor = (lotId, by, bh, wallT, partX, partW, doorCenterY, doorH, pickTime, label, variant = "single") => {
      const topY = by + wallT;
      const botEdge = by + bh - wallT;
      const gapStart = doorCenterY - doorH / 2;
      const gapEnd = doorCenterY + doorH / 2;
      if (gapStart > topY) {
        walls.push({ x: partX, y: topY, w: partW, h: gapStart - topY, kind: "building" });
      }
      if (botEdge > gapEnd) {
        walls.push({ x: partX, y: gapEnd, w: partW, h: botEdge - gapEnd, kind: "building" });
      }
      addLockedDoor(lotId, partX, gapStart, partW, doorH, "v", pickTime, label, variant, false);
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

    // Helper: deterministically pad leftover flank space inside paired alley blocks
    const addFlankPad = (f, lotId) => {
      const pWeight = flankPadWeights.parking_pad != null ? flankPadWeights.parking_pad : 0.55;
      const yWeight = flankPadWeights.service_yard != null ? flankPadWeights.service_yard : 0.45;
      const totalWgt = Math.max(0.01, pWeight + yWeight);
      const isParking = flankRng.next() < pWeight / totalWgt;
      if (isParking) {
        const stallCount = 4;
        const stallDepth = 112;
        const zone = {
          kind: "parking_pad",
          x: f.x,
          y: f.y,
          w: f.w,
          h: f.h,
          side: f.side,
          orientation: f.orientation,
          stallCount,
          stallDepth,
          lotId
        };
        zones.push(zone);
        if (f.side === "W" || f.side === "E") {
          const step = f.h / stallCount;
          const stopW = 8;
          const stopH = 50;
          const stopX = f.side === "W" ? f.x + 14 : f.x + f.w - 14 - stopW;
          for (let i = 0; i < stallCount; i++) {
            const sy = Math.round(f.y + (i + 0.5) * step - stopH / 2);
            props.push({ kind: "wheel_stop", x: stopX, y: sy, w: stopW, h: stopH, orientation: "v", lotId });
          }
        } else {
          const step = f.w / stallCount;
          const stopW = 50;
          const stopH = 8;
          const stopY = f.side === "N" ? f.y + 14 : f.y + f.h - 14 - stopH;
          for (let i = 0; i < stallCount; i++) {
            const sx = Math.round(f.x + (i + 0.5) * step - stopW / 2);
            props.push({ kind: "wheel_stop", x: sx, y: stopY, w: stopW, h: stopH, orientation: "h", lotId });
          }
        }
        return zone;
      }

      // service_yard: fenced on 3 outer edges (stopping short of building wall) with centered open gate
      const zone = {
        kind: "service_yard",
        x: f.x,
        y: f.y,
        w: f.w,
        h: f.h,
        side: f.side,
        orientation: f.orientation,
        lotId
      };
      zones.push(zone);
      const ft = 6;
      const apron = 28;
      const gateW = 76;
      if (f.side === "W") {
        const spanX = f.w - apron;
        const gy0 = f.y + Math.round((f.h - gateW) / 2);
        const gy1 = gy0 + gateW;
        walls.push({ x: f.x, y: f.y, w: spanX, h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x, y: f.y + f.h - ft, w: spanX, h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x, y: f.y + ft, w: ft, h: gy0 - (f.y + ft), kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x, y: gy1, w: ft, h: f.y + f.h - ft - gy1, kind: "yard_fence", style: "industrial" });
        props.push({ kind: "yard_gate_post", x: f.x + ft / 2, y: gy0, r: 4, lotId });
        props.push({ kind: "yard_gate_post", x: f.x + ft / 2, y: gy1, r: 4, lotId });
        props.push({ kind: "dumpster", x: f.x + 14, y: f.y + 18, w: 38, h: 68, orientation: "v", lotId });
        walls.push({ x: f.x + 14, y: f.y + 18, w: 38, h: 68, kind: "pillar" });
        props.push({ kind: "utility_crate", x: f.x + 16, y: f.y + f.h - 62, w: 42, h: 42, lotId });
        walls.push({ x: f.x + 16, y: f.y + f.h - 62, w: 42, h: 42, kind: "pillar" });
      } else if (f.side === "E") {
        const fx0 = f.x + apron;
        const spanX = f.w - apron;
        const gy0 = f.y + Math.round((f.h - gateW) / 2);
        const gy1 = gy0 + gateW;
        walls.push({ x: fx0, y: f.y, w: spanX, h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: fx0, y: f.y + f.h - ft, w: spanX, h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + f.w - ft, y: f.y + ft, w: ft, h: gy0 - (f.y + ft), kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + f.w - ft, y: gy1, w: ft, h: f.y + f.h - ft - gy1, kind: "yard_fence", style: "industrial" });
        props.push({ kind: "yard_gate_post", x: f.x + f.w - ft / 2, y: gy0, r: 4, lotId });
        props.push({ kind: "yard_gate_post", x: f.x + f.w - ft / 2, y: gy1, r: 4, lotId });
        props.push({ kind: "dumpster", x: f.x + f.w - 52, y: f.y + 18, w: 38, h: 68, orientation: "v", lotId });
        walls.push({ x: f.x + f.w - 52, y: f.y + 18, w: 38, h: 68, kind: "pillar" });
        props.push({ kind: "utility_crate", x: f.x + f.w - 58, y: f.y + f.h - 62, w: 42, h: 42, lotId });
        walls.push({ x: f.x + f.w - 58, y: f.y + f.h - 62, w: 42, h: 42, kind: "pillar" });
      } else if (f.side === "N") {
        const spanY = f.h - apron;
        const gx0 = f.x + Math.round((f.w - gateW) / 2);
        const gx1 = gx0 + gateW;
        walls.push({ x: f.x, y: f.y, w: ft, h: spanY, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + f.w - ft, y: f.y, w: ft, h: spanY, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + ft, y: f.y, w: gx0 - (f.x + ft), h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: gx1, y: f.y, w: f.x + f.w - ft - gx1, h: ft, kind: "yard_fence", style: "industrial" });
        props.push({ kind: "yard_gate_post", x: gx0, y: f.y + ft / 2, r: 4, lotId });
        props.push({ kind: "yard_gate_post", x: gx1, y: f.y + ft / 2, r: 4, lotId });
        props.push({ kind: "dumpster", x: f.x + 18, y: f.y + 14, w: 68, h: 38, orientation: "h", lotId });
        walls.push({ x: f.x + 18, y: f.y + 14, w: 68, h: 38, kind: "pillar" });
        props.push({ kind: "utility_crate", x: f.x + f.w - 62, y: f.y + 16, w: 42, h: 42, lotId });
        walls.push({ x: f.x + f.w - 62, y: f.y + 16, w: 42, h: 42, kind: "pillar" });
      } else {
        const fy0 = f.y + apron;
        const spanY = f.h - apron;
        const gx0 = f.x + Math.round((f.w - gateW) / 2);
        const gx1 = gx0 + gateW;
        walls.push({ x: f.x, y: fy0, w: ft, h: spanY, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + f.w - ft, y: fy0, w: ft, h: spanY, kind: "yard_fence", style: "industrial" });
        walls.push({ x: f.x + ft, y: f.y + f.h - ft, w: gx0 - (f.x + ft), h: ft, kind: "yard_fence", style: "industrial" });
        walls.push({ x: gx1, y: f.y + f.h - ft, w: f.x + f.w - ft - gx1, h: ft, kind: "yard_fence", style: "industrial" });
        props.push({ kind: "yard_gate_post", x: gx0, y: f.y + f.h - ft / 2, r: 4, lotId });
        props.push({ kind: "yard_gate_post", x: gx1, y: f.y + f.h - ft / 2, r: 4, lotId });
        props.push({ kind: "dumpster", x: f.x + 18, y: f.y + f.h - 52, w: 68, h: 38, orientation: "h", lotId });
        walls.push({ x: f.x + 18, y: f.y + f.h - 52, w: 68, h: 38, kind: "pillar" });
        props.push({ kind: "utility_crate", x: f.x + f.w - 62, y: f.y + f.h - 58, w: 42, h: 42, lotId });
        walls.push({ x: f.x + f.w - 62, y: f.y + f.h - 58, w: 42, h: 42, kind: "pillar" });
      }
      return zone;
    };

    // 4. Multi-tile building builder (2x1 & 1x2, walkway, alley & merged, classic / wild / extreme variants)
    function buildMultiTileBuilding(fp, lx, ly, variantIdx = 0) {
      const lotId = `lot_${fp.gx}_${fp.gy}`;
      const type = fp.type;
      const cfg = MULTI_THEMES[type] || MULTI_THEMES.corner_store;
      const isWide = fp.spanW === 2 && fp.spanH === 1;
      const isWalkway = fp.gapMode === "walkway";
      const isAlley = fp.gapMode === "alley";
      const isSplit = isWalkway || isAlley;
      const totalW = fp.spanW * lotSize + (fp.spanW - 1) * roadW;
      const totalH = fp.spanH * lotSize + (fp.spanH - 1) * roadW;
      const label = variantIdx === 2
        ? (isSplit ? cfg.extremeWalkwayLabel : cfg.extremeMergedLabel)
        : variantIdx === 1
        ? (isSplit ? cfg.wildWalkwayLabel : cfg.wildMergedLabel)
        : (isSplit ? cfg.walkwayLabel : cfg.mergedLabel);
      const variantTag = variantIdx === 2 ? "extreme" : variantIdx === 1 ? "wild" : "classic";
      const isWild = variantIdx === 1;
      const isExtreme = variantIdx === 2;
      const vaultIsDouble = type === "bank";
      const vaultDoorW = vaultIsDouble ? dwDouble : dwSingle;
      const vaultDoorVariant = vaultIsDouble ? "double" : "single";
      const mainDeskLoot = cfg.deskLoot || "cash_box";
      const altDeskLoot = mainDeskLoot === "register_cash" ? "cash_box" : "register_cash";

      if (isWide && isSplit) {
        let walkwayRect = null;
        let alleyRect = null;
        let flankPads = [];
        let bx1, by1, bw1, bh1, cx1, bx2, by2, bw2, bh2, cx2;
        if (isAlley) {
          // 2x1 paired alley block with 96-unit alley & flank padding
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
          const alleyX = lx + Math.round((totalW - alleyW) / 2);
          alleyRect = { x: alleyX, y: ly, w: alleyW, h: totalH };
          zones.push({ kind: "alley", ...alleyRect, orientation: "v", isPairedAlley: true });

          bx1 = alleyX - buildingSize;
          by1 = ly + pad;
          bw1 = buildingSize;
          bh1 = buildingSize;
          cx1 = bx1 + bw1 / 2;
          bx2 = alleyX + alleyW;
          by2 = ly + pad;
          bw2 = buildingSize;
          bh2 = buildingSize;
          cx2 = bx2 + bw2 / 2;

          flankPads = [
            addFlankPad({ x: lx + pad, y: ly + pad, w: bx1 - (lx + pad), h: bh1, side: "W", orientation: "v" }, lotId),
            addFlankPad({ x: bx2 + bw2, y: ly + pad, w: lx + totalW - pad - (bx2 + bw2), h: bh2, side: "E", orientation: "v" }, lotId)
          ];
        } else {
          // 2x1 with pedestrian walkway where the road would be
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
          zones.push({ kind: "sidewalk", x: lx + lotSize + roadW, y: ly, w: lotSize, h: lotSize });
          walkwayRect = { x: lx + lotSize, y: ly, w: roadW, h: lotSize };
          zones.push({ kind: "walkway", ...walkwayRect, orientation: "v" });

          // Corner bollards leaving a centered pedestrian opening
          addBollard(lx + lotSize + 8, ly + pad + 2);
          addBollard(lx + lotSize + roadW - 24, ly + pad + 2);
          addBollard(lx + lotSize + 8, ly + lotSize - pad - 18);
          addBollard(lx + lotSize + roadW - 24, ly + lotSize - pad - 18);

          bx1 = lx + pad;
          by1 = ly + pad;
          bw1 = lotSize - pad * 2;
          bh1 = lotSize - pad * 2;
          cx1 = lx + lotSize / 2;
          bx2 = lx + lotSize + roadW + pad;
          by2 = ly + pad;
          bw2 = lotSize - pad * 2;
          bh2 = lotSize - pad * 2;
          cx2 = lx + lotSize + roadW + lotSize / 2;
        }
        const lotWins = [];
        let doors1;
        let doors2;

        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        if (!isWild && !isExtreme) {
          zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

          const rawDoors1 = isAlley ? [
            { side: "S", x: cx1, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx1, y: by1, w: dwSingle, variant: "single" }
          ] : [
            { side: "S", x: cx1, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwDouble, variant: "double" },
            { side: "N", x: cx1, y: by1, w: dwSingle, variant: "single" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
            { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx1 + wt, by1 + wt, bw1 - wt * 2, 102);
          addRoom(lotId, "main", bx1 + wt, by1 + 118 + wt, bw1 - wt * 2, bh1 - 118 - wt * 2);
          addLockedDoor(lotId, cx1 - dwSingle / 2, by1, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
          addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx1, vaultDoorW, cfg.pickTime, "Backroom Door", vaultDoorVariant);

          addDesk(lotId, cx1 - 56, by1 + 196, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx1, by1 + 174, cfg.civRole, Math.PI / 2);

          if (cfg.vaultLoot.length >= 3) {
            addThemedLoot(lotId, cx1 - 92, by1 + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, bx1 + 46, by1 + 88, cfg.vaultLoot[1]);
            addThemedLoot(lotId, cx1 + 92, by1 + 44, cfg.vaultLoot[2]);
          } else {
            addThemedLoot(lotId, cx1 - 68, by1 + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, cx1 + 68, by1 + 44, cfg.vaultLoot[1]);
          }
          addLoot(lotId, cx1, by1 + 207, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx1 + wt + 18, by1 + 168, "atm_cash");
          }
          addThemedLoot(lotId, bx1 + 48, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addCam(lotId, bx1 + bw1 - 26, by1 + 148, Math.PI * 0.72, 0.65, 200);

          const rawDoors2 = isAlley ? [
            { side: "S", x: cx2, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 244, w: dwSingle, variant: "single", canBeWindow: true }
          ] : [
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
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, bh2 - wt * 2);

          addDesk(lotId, cx2 - 56, by2 + 104, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx2, by2 + 80, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx2, by2 + 115, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx2 + bw2 - wt - 18, by2 + 168, "atm_cash");
          }

          addThemedLoot(lotId, bx2 + 48, by2 + bh2 - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 48, by2 + bh2 - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx2 + bw2 - 26, by2 + 34, Math.PI * 0.72, 0.7, 215);
        } else if (isWild) {
          // Wild: Left Wing twin-employee gallery with 360° dome cam, Right Wing locked north vault with 3 loot & long-range cam
          const rawDoors1 = isAlley ? [
            { side: "S", x: cx1, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true }
          ] : [
            { side: "S", x: cx1, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwDouble, variant: "double" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
            { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 },
            { side: "N", x: bx1 + 92, y: by1, w: 76 },
            { side: "N", x: bx1 + bw1 - 92, y: by1, w: 76 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "main", bx1 + wt, by1 + wt, bw1 - wt * 2, bh1 - wt * 2);

          addDesk(lotId, cx1 - 78, by1 + 104, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx1 - 38, by1 + 80, cfg.civRole, Math.PI / 2);
          addCiv(lotId, cx1 + 38, by1 + 80, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx1, by1 + 115, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx1 + wt + 18, by1 + 168, "atm_cash");
          }
          addThemedLoot(lotId, bx1 + 48, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, cx1, by1 + 260, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx1 + bw1 - 48, by1 + bh1 - 44, cfg.wing2Loot[0]);
          addCam(lotId, cx1, by1 + 206, 0, 0, 170, { mode: "spin", style: "dome", speed: 1.1 });

          zones.push({ kind: "vault", x: bx2 + wt, y: by2 + wt, w: bw2 - wt * 2, h: 102 });
          const rawDoors2 = isAlley ? [
            { side: "S", x: cx2, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx2, y: by2, w: dwSingle, variant: "single" }
          ] : [
            { side: "W", x: bx2, y: by2 + 244, w: dwDouble, variant: "double" },
            { side: "S", x: cx2, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx2, y: by2, w: dwSingle, variant: "single" }
          ];
          const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
            { side: "S", x: bx2 + 80, y: by2 + bh2, w: 76 },
            { side: "S", x: bx2 + bw2 - 80, y: by2 + bh2, w: 76 }
          ]);
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx2 + wt, by2 + wt, bw2 - wt * 2, 102);
          addRoom(lotId, "main", bx2 + wt, by2 + 118 + wt, bw2 - wt * 2, bh2 - 118 - wt * 2);
          addLockedDoor(lotId, cx2 - dwSingle / 2, by2, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
          addPartitionWithLockedDoor(lotId, bx2, bw2, wt, by2 + 118, wt, cx2, vaultDoorW, cfg.pickTime, "Backroom Door", vaultDoorVariant);

          addDesk(lotId, cx2 - 56, by2 + 196, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx2, by2 + 174, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx2, by2 + 207, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx2 + bw2 - wt - 18, by2 + 168, "atm_cash");
          }

          addThemedLoot(lotId, cx2 - 92, by2 + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx2 + 46, by2 + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx2 + 92, by2 + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx2 + 48, by2 + bh2 - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 48, by2 + bh2 - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx2 + bw2 - 26, by2 + 152, Math.PI * 0.78, 0.56, 250, { style: "long", speed: 1.25 });
        } else {
          // Extreme: Double-Vault Arcade (West vault in Left Wing + East vault in Right Wing + exterior walkway long cam)
          const vaultW = 100;
          const part1X = bx1 + wt + vaultW;
          zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: vaultW, h: bh1 - wt * 2 });
          const rawDoors1 = isAlley ? [
            { side: "W", x: bx1, y: by1 + bh1 / 2, w: dwSingle, variant: "single" },
            { side: "S", x: bx1 + 238, y: by1 + bh1, w: dwDouble, variant: "double" }
          ] : [
            { side: "W", x: bx1, y: by1 + bh1 / 2, w: dwSingle, variant: "single" },
            { side: "S", x: bx1 + 238, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwDouble, variant: "double" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "S", x: bx1 + 170, y: by1 + bh1, w: 60 },
            { side: "S", x: bx1 + bw1 - 54, y: by1 + bh1, w: 56 },
            { side: "N", x: bx1 + 170, y: by1, w: 60 },
            { side: "N", x: bx1 + 238, y: by1, w: 60 },
            { side: "N", x: bx1 + bw1 - 54, y: by1, w: 56 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx1 + wt, by1 + wt, vaultW, bh1 - wt * 2);
          addRoom(lotId, "main", part1X + wt, by1 + wt, bx1 + bw1 - wt - (part1X + wt), bh1 - wt * 2);
          addLockedDoor(lotId, bx1, by1 + bh1 / 2 - dwSingle / 2, wt, dwSingle, "v", cfg.pickTime, "West Vault Access", "single");
          addVerticalPartitionWithLockedDoor(lotId, by1, bh1, wt, part1X, wt, by1 + bh1 / 2, vaultDoorW, cfg.pickTime, "West Vault Door", vaultDoorVariant);

          addThemedLoot(lotId, bx1 + 46, by1 + 52, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx1 + 46, by1 + 112, cfg.vaultLoot[1]);
          addThemedLoot(lotId, bx1 + 46, by1 + bh1 - 52, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);

          addDesk(lotId, bx1 + 174, by1 + 92, 128, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, bx1 + 208, by1 + 68, cfg.civRole, Math.PI / 2);
          addCiv(lotId, bx1 + 268, by1 + 68, cfg.civRole, Math.PI / 2);
          addLoot(lotId, bx1 + 238, by1 + 103, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, part1X + wt + 18, by1 + 278, "atm_cash");
          }
          addThemedLoot(lotId, bx1 + 176, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx1 + bw1 - 48, by1 + bh1 - 44, cfg.wing2Loot[0]);
          addCam(lotId, part1X + wt + 14, by1 + 28, Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.58 });

          // Right Wing: East vertical locked vault
          const part2X = bx2 + bw2 - wt - vaultW - wt;
          zones.push({ kind: "vault", x: part2X + wt, y: by2 + wt, w: vaultW, h: bh2 - wt * 2 });
          const rawDoors2 = isAlley ? [
            { side: "E", x: bx2 + bw2, y: by2 + bh2 / 2, w: dwSingle, variant: "single" },
            { side: "S", x: bx2 + 122, y: by2 + bh2, w: dwDouble, variant: "double" }
          ] : [
            { side: "E", x: bx2 + bw2, y: by2 + bh2 / 2, w: dwSingle, variant: "single" },
            { side: "S", x: bx2 + 122, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "W", x: bx2, y: by2 + 244, w: dwDouble, variant: "double" }
          ];
          const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
            { side: "S", x: bx2 + 54, y: by2 + bh2, w: 56 },
            { side: "S", x: bx2 + 190, y: by2 + bh2, w: 60 },
            { side: "N", x: bx2 + 54, y: by2, w: 56 },
            { side: "N", x: bx2 + 122, y: by2, w: 60 },
            { side: "N", x: bx2 + 190, y: by2, w: 60 }
          ]);
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "main", bx2 + wt, by2 + wt, part2X - (bx2 + wt), bh2 - wt * 2);
          addRoom(lotId, "vault", part2X + wt, by2 + wt, vaultW, bh2 - wt * 2);
          addLockedDoor(lotId, bx2 + bw2 - wt, by2 + bh2 / 2 - dwSingle / 2, wt, dwSingle, "v", cfg.pickTime, "East Vault Access", "single");
          addVerticalPartitionWithLockedDoor(lotId, by2, bh2, wt, part2X, wt, by2 + bh2 / 2, vaultDoorW, cfg.pickTime, "East Vault Door", vaultDoorVariant);

          addThemedLoot(lotId, bx2 + bw2 - 46, by2 + 52, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 46, by2 + 112, cfg.vaultLoot[1]);
          addThemedLoot(lotId, bx2 + bw2 - 46, by2 + bh2 - 52, cfg.vaultLoot[2] || cfg.extraRoomLoot[1]);

          addDesk(lotId, bx2 + 58, by2 + 92, 128, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, bx2 + 92, by2 + 68, cfg.civRole, Math.PI / 2);
          addCiv(lotId, bx2 + 152, by2 + 68, cfg.civRole, Math.PI / 2);
          addLoot(lotId, bx2 + 122, by2 + 103, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, part2X - 18, by2 + 266, "atm_cash");
          }
          addThemedLoot(lotId, bx2 + 48, by2 + bh2 - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + 192, by2 + bh2 - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx2 + 122, by2 + 206, 0, 0, 170, { mode: "spin", style: "dome", speed: -1.1 });

          // Exterior walkway/alley long-range surveillance camera
          addCam(lotId, alleyRect ? alleyRect.x + alleyRect.w / 2 : lx + lotSize + roadW / 2, ly + pad + 18, Math.PI / 2, 0.42, 255, { style: "long", speed: 1.1 });
        }

        windows.push(...lotWins);
        const bp1 = { x: bx1, y: by1, w: bw1, h: bh1 };
        const bp2 = { x: bx2, y: by2, w: bw2, h: bh2 };
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          walkwayRect,
          alleyRect,
          flankPads,
          buildingRect: bp1,
          extraRect: bp2,
          buildingParts: [bp1, bp2],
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
        if (isExtreme) {
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: part1X - (bx + wt), h: 102 });
        }
        zones.push({ kind: "vault", x: eastVaultX, y: by + wt, w: eastVaultW, h: 102 });

        const rawDoors = [
          { side: "S", x: cx1, y: by + bh, w: dwDouble, variant: "double" },
          { side: "W", x: bx, y: by + 236, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "S", x: cx2, y: by + bh, w: dwDouble, variant: "double" },
          { side: "E", x: bx + bw, y: by + 236, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx2, y: by, w: dwSingle, variant: "single" }
        ];
        if (isExtreme) {
          rawDoors.push({ side: "N", x: cx1, y: by, w: dwSingle, variant: "single" });
        }
        const mergedWExtraWins = [
          { side: "S", x: bx + 80, y: by + bh, w: 76 },
          { side: "S", x: cx1 + 100, y: by + bh, w: 76 },
          { side: "S", x: extraMidX, y: by + bh, w: 84 },
          { side: "S", x: cx2 - 100, y: by + bh, w: 76 },
          { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
          { side: "N", x: extraMidX, y: by, w: 84 }
        ];
        if (!isExtreme) {
          mergedWExtraWins.push({ side: "N", x: cx1 - 80, y: by, w: 76 });
          mergedWExtraWins.push({ side: "N", x: cx1 + 80, y: by, w: 76 });
        }
        const dwMergedW = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, mergedWExtraWins);
        const doors = dwMergedW.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwMergedW.windows, lotWins, lotId);
        if (isExtreme) {
          addRoom(lotId, "vault", bx + wt, by + wt, part1X - (bx + wt), 102);
          addRoom(lotId, "main", bx + wt, by + 118 + wt, part1X - (bx + wt), bh - 118 - wt * 2);
        } else {
          addRoom(lotId, "main", bx + wt, by + wt, part1X - (bx + wt), bh - wt * 2);
        }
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

        if (isExtreme) {
          addLockedDoor(lotId, cx1 - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "West Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx, part1X - bx + wt, wt, by + 118, wt, cx1, vaultDoorW, cfg.pickTime, "West Vault Door", vaultDoorVariant);
        }

        if (!isWild && !isExtreme) {
          // Classic West Wing reception/checkout desk + employee #1
          addDesk(lotId, cx1 - 56, by + 132, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx1, by + 108, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx1, by + 143, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, part1X - 18, by + 164, "atm_cash");
          }
          addThemedLoot(lotId, cx1 - 120, by + bh - 44, cfg.wing1Loot[0]);

          // Center Extra Room loot (where the road used to be!)
          addThemedLoot(lotId, extraMidX, by + 44, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, extraMidX, by + bh - 44, cfg.extraRoomLoot[1]);
          if (type === "atm_plaza") {
            addLoot(lotId, part2X + wt + 18, by + 164, "atm_cash");
          }

          // East Wing desk + employee #2 + vault loot
          addDesk(lotId, cx2 - 56, by + 206, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx2, by + 182, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx2, by + 217, altDeskLoot, { onDesk: true });

          if (cfg.vaultLoot.length >= 3) {
            addThemedLoot(lotId, cx2 - 92, by + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, eastVaultX + 30, by + 88, cfg.vaultLoot[1]);
            addThemedLoot(lotId, cx2 + 92, by + 44, cfg.vaultLoot[2]);
          } else {
            addThemedLoot(lotId, cx2 - 68, by + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, cx2 + 68, by + 44, cfg.vaultLoot[1]);
          }
          addThemedLoot(lotId, cx2 + 118, by + bh - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx + bw - 26, by + 152, Math.PI * 0.78, 0.7, 215);
        } else if (isWild) {
          // Wild: Twin West clerks, staffed Center Atrium with 3 loot + dome cam, 3-item East Vault + wide & long cams
          addDesk(lotId, cx1 - 78, by + 128, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx1 - 38, by + 104, cfg.civRole, Math.PI / 2);
          addCiv(lotId, cx1 + 38, by + 104, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx1, by + 139, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, part1X - 18, by + 164, "atm_cash");
          }
          addThemedLoot(lotId, cx1 - 118, by + bh - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, cx1 + 118, by + bh - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx + 26, by + 32, Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.58 });

          addDesk(lotId, extraMidX - 38, by + 136, 76, 20, "h", cfg.deskStyle, true);
          addCiv(lotId, extraMidX, by + 114, cfg.civRole, Math.PI / 2);
          addLoot(lotId, extraMidX, by + 146, altDeskLoot, { onDesk: true });
          addThemedLoot(lotId, extraMidX, by + 44, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, extraMidX - 42, by + bh - 44, cfg.extraRoomLoot[1]);
          addThemedLoot(lotId, extraMidX + 42, by + bh - 44, cfg.wing1Loot[0]);
          addCam(lotId, extraMidX, by + 236, 0, 0, 165, { mode: "spin", style: "dome", speed: -1.05 });

          addDesk(lotId, cx2 - 56, by + 206, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx2, by + 182, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx2, by + 217, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, part2X + wt + 18, by + 164, "atm_cash");
          }
          addThemedLoot(lotId, cx2 - 92, by + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, eastVaultX + 30, by + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx2 + 92, by + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, cx2 - 118, by + bh - 44, cfg.wing2Loot[1]);
          addThemedLoot(lotId, cx2 + 118, by + bh - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx + bw - 26, by + 152, Math.PI * 0.78, 0.58, 255, { style: "long", speed: 1.25 });
        } else {
          // Extreme: Twin-Vault Megacomplex (West & East North vaults, 2 clerks in Center Atrium, fixed East chokepoint cam)
          addThemedLoot(lotId, cx1 - 92, by + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 46, by + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx1 + 92, by + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);
          addDesk(lotId, cx1 - 78, by + 206, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx1 - 38, by + 182, cfg.civRole, Math.PI / 2);
          addCiv(lotId, cx1 + 38, by + 182, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx1, by + 217, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, part1X - 18, by + 164, "atm_cash");
          }
          addThemedLoot(lotId, cx1 - 118, by + bh - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, cx1 + 118, by + bh - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx + 26, by + 152, Math.PI * 0.22, 0.45, 175, { style: "wide", speed: 0.58 });

          addDesk(lotId, extraMidX - 48, by + 124, 96, 20, "h", cfg.deskStyle, true);
          addCiv(lotId, extraMidX - 24, by + 102, cfg.civRole, Math.PI / 2);
          addCiv(lotId, extraMidX + 24, by + 102, cfg.civRole, Math.PI / 2);
          addLoot(lotId, extraMidX, by + 134, altDeskLoot, { onDesk: true });
          addThemedLoot(lotId, extraMidX, by + 44, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, extraMidX - 42, by + bh - 44, cfg.extraRoomLoot[1]);
          addThemedLoot(lotId, extraMidX + 42, by + bh - 44, cfg.wing1Loot[0]);
          addCam(lotId, extraMidX, by + 236, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.2 });

          addDesk(lotId, cx2 - 56, by + 206, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx2, by + 182, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx2, by + 217, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, part2X + wt + 18, by + 164, "atm_cash");
          }
          addThemedLoot(lotId, cx2 - 92, by + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, eastVaultX + 30, by + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx2 + 92, by + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[1]);
          addThemedLoot(lotId, cx2 - 118, by + bh - 44, cfg.wing2Loot[1]);
          addThemedLoot(lotId, cx2 + 118, by + bh - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx + bw - 26, by + 152, Math.PI, 0, 235, { style: "fixed", speed: 0 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label
        });
      } else if (!isWide && isSplit) {
        let walkwayRect = null;
        let alleyRect = null;
        let flankPads = [];
        let cx, bx1, by1, bw1, bh1, bx2, by2, bw2, bh2;
        if (isAlley) {
          // 1x2 paired alley block with horizontal 96-unit alley & flank padding
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
          const alleyY = ly + Math.round((totalH - alleyW) / 2);
          alleyRect = { x: lx, y: alleyY, w: totalW, h: alleyW };
          zones.push({ kind: "alley", ...alleyRect, orientation: "h", isPairedAlley: true });

          bx1 = lx + pad;
          by1 = alleyY - buildingSize;
          bw1 = buildingSize;
          bh1 = buildingSize;
          cx = bx1 + bw1 / 2;
          bx2 = lx + pad;
          by2 = alleyY + alleyW;
          bw2 = buildingSize;
          bh2 = buildingSize;

          flankPads = [
            addFlankPad({ x: lx + pad, y: ly + pad, w: bw1, h: by1 - (ly + pad), side: "N", orientation: "h" }, lotId),
            addFlankPad({ x: lx + pad, y: by2 + bh2, w: bw2, h: ly + totalH - pad - (by2 + bh2), side: "S", orientation: "h" }, lotId)
          ];
        } else {
          // 1x2 with horizontal pedestrian walkway where the road would be
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
          zones.push({ kind: "sidewalk", x: lx, y: ly + lotSize + roadW, w: lotSize, h: lotSize });
          walkwayRect = { x: lx, y: ly + lotSize, w: lotSize, h: roadW };
          zones.push({ kind: "walkway", ...walkwayRect, orientation: "h" });

          // Corner bollards leaving a centered pedestrian opening
          addBollard(lx + pad + 2, ly + lotSize + 8);
          addBollard(lx + pad + 2, ly + lotSize + roadW - 24);
          addBollard(lx + lotSize - pad - 18, ly + lotSize + 8);
          addBollard(lx + lotSize - pad - 18, ly + lotSize + roadW - 24);

          cx = lx + lotSize / 2;
          bx1 = lx + pad;
          by1 = ly + pad;
          bw1 = lotSize - pad * 2;
          bh1 = lotSize - pad * 2;
          bx2 = lx + pad;
          by2 = ly + lotSize + roadW + pad;
          bw2 = lotSize - pad * 2;
          bh2 = lotSize - pad * 2;
        }
        const lotWins = [];
        let doors1;
        let doors2;

        zones.push({ kind: "floor", x: bx1, y: by1, w: bw1, h: bh1, theme: cfg.floorTheme });
        zones.push({ kind: "floor", x: bx2, y: by2, w: bw2, h: bh2, theme: cfg.floorTheme });

        if (!isWild && !isExtreme) {
          // Classic: North Wing locked backroom, South Wing public showroom
          zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });

          const rawDoors1 = isAlley ? [
            { side: "W", x: bx1, y: by1 + 244, w: dwDouble, variant: "double" },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx, y: by1, w: dwSingle, variant: "single" }
          ] : [
            { side: "S", x: cx, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx, y: by1, w: dwSingle, variant: "single" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
            { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx1 + wt, by1 + wt, bw1 - wt * 2, 102);
          addRoom(lotId, "main", bx1 + wt, by1 + 118 + wt, bw1 - wt * 2, bh1 - 118 - wt * 2);
          addLockedDoor(lotId, cx - dwSingle / 2, by1, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
          addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx, vaultDoorW, cfg.pickTime, "Backroom Door", vaultDoorVariant);

          addDesk(lotId, cx - 56, by1 + 196, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx, by1 + 174, cfg.civRole, Math.PI / 2);

          if (cfg.vaultLoot.length >= 3) {
            addThemedLoot(lotId, cx - 92, by1 + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, bx1 + 46, by1 + 88, cfg.vaultLoot[1]);
            addThemedLoot(lotId, cx + 92, by1 + 44, cfg.vaultLoot[2]);
          } else {
            addThemedLoot(lotId, cx - 68, by1 + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, cx + 68, by1 + 44, cfg.vaultLoot[1]);
          }
          addLoot(lotId, cx, by1 + 207, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx1 + wt + 18, by1 + 172, "atm_cash");
          }
          addThemedLoot(lotId, bx1 + 48, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addCam(lotId, bx1 + bw1 - 26, by1 + 148, Math.PI * 0.72, 0.65, 200);

          const rawDoors2 = isAlley ? [
            { side: "S", x: cx, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 190, w: dwSingle, variant: "single", canBeWindow: true }
          ] : [
            { side: "N", x: cx, y: by2, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by2 + bh2, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 190, w: dwSingle, variant: "single", canBeWindow: true }
          ];
          const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
            { side: "W", x: bx2, y: by2 + 190, w: 68 },
            { side: "S", x: bx2 + 80, y: by2 + bh2, w: 76 },
            { side: "S", x: bx2 + bw2 - 80, y: by2 + bh2, w: 76 },
            { side: "N", x: bx2 + 80, y: by2, w: 76 },
            { side: "N", x: bx2 + bw2 - 80, y: by2, w: 76 }
          ]);
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, bh2 - wt * 2);

          addDesk(lotId, bx2 + 54, by2 + 134, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx2 + 35, by2 + 180, cfg.civRole, 0);
          addLoot(lotId, bx2 + 65, by2 + 180, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx2 + bw2 - wt - 18, by2 + 70, "atm_cash");
          }

          addThemedLoot(lotId, bx2 + 48, by2 + bh2 - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 48, by2 + bh2 - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx2 + 26, by2 + 34, Math.PI * 0.28, 0.7, 215);
        } else if (isWild) {
          // Wild: North Wing twin opposing desks + 360° dome cam, South Wing flipped SOUTH vault + wide cam
          const rawDoors1 = isAlley ? [
            { side: "W", x: bx1, y: by1 + 266, w: dwDouble, variant: "double" }
          ] : [
            { side: "S", x: cx, y: by1 + bh1, w: dwDouble, variant: "double" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "W", x: bx1, y: by1 + 256, w: 68 },
            { side: "E", x: bx1 + bw1, y: by1 + 256, w: 68 },
            { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
            { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 },
            { side: "N", x: bx1 + 86, y: by1, w: 76 },
            { side: "N", x: bx1 + bw1 - 86, y: by1, w: 76 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "main", bx1 + wt, by1 + wt, bw1 - wt * 2, bh1 - wt * 2);

          addDesk(lotId, bx1 + 54, by1 + 116, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx1 + 35, by1 + 162, cfg.civRole, 0);
          addLoot(lotId, bx1 + 65, by1 + 162, mainDeskLoot, { onDesk: true });
          addDesk(lotId, bx1 + bw1 - 76, by1 + 116, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx1 + bw1 - 35, by1 + 162, cfg.civRole, Math.PI);
          addLoot(lotId, bx1 + bw1 - 65, by1 + 162, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx1 + wt + 18, by1 + 70, "atm_cash");
          }

          addThemedLoot(lotId, cx, by1 + 44, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx1 + 48, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx1 + bw1 - 48, by1 + bh1 - 44, cfg.wing2Loot[0]);
          addCam(lotId, cx, by1 + 178, 0, 0, 170, { mode: "spin", style: "dome", speed: 1.1 });

          // South Wing flipped SOUTH vault
          const southVaultY = by2 + bh2 - wt - 102;
          const southPartY = southVaultY - wt;
          zones.push({ kind: "vault", x: bx2 + wt, y: southVaultY, w: bw2 - wt * 2, h: 102 });

          const rawDoors2 = isAlley ? [
            { side: "S", x: cx, y: by2 + bh2, w: dwSingle, variant: "single" },
            { side: "W", x: bx2, y: by2 + 124, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true }
          ] : [
            { side: "N", x: cx, y: by2, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by2 + bh2, w: dwSingle, variant: "single" },
            { side: "W", x: bx2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx2 + bw2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true }
          ];
          const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
            { side: "N", x: bx2 + 80, y: by2, w: 76 },
            { side: "N", x: bx2 + bw2 - 80, y: by2, w: 76 }
          ]);
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, southPartY - (by2 + wt));
          addRoom(lotId, "vault", bx2 + wt, southVaultY, bw2 - wt * 2, 102);
          addLockedDoor(lotId, cx - dwSingle / 2, by2 + bh2 - wt, dwSingle, wt, "h", cfg.pickTime, "South Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx2, bw2, wt, southPartY, wt, cx, vaultDoorW, cfg.pickTime, "Vault Door", vaultDoorVariant);

          addDesk(lotId, cx - 56, by2 + 150, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx, by2 + 194, cfg.civRole, -Math.PI / 2);
          addLoot(lotId, cx, by2 + 161, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx2 + bw2 - wt - 18, by2 + 192, "atm_cash");
          }

          addThemedLoot(lotId, bx2 + 48, by2 + 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 48, by2 + 44, cfg.wing2Loot[1]);
          addThemedLoot(lotId, cx - 92, by2 + bh2 - 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx2 + 46, southVaultY + 30, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by2 + bh2 - 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[1]);
          addCam(lotId, bx2 + 26, by2 + 34, Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.6 });
        } else {
          // Extreme: Double-Vault Vertical Arcade (North vault in North Wing + South vault in South Wing + walkway cam)
          zones.push({ kind: "vault", x: bx1 + wt, y: by1 + wt, w: bw1 - wt * 2, h: 102 });
          const rawDoors1 = isAlley ? [
            { side: "W", x: bx1, y: by1 + 244, w: dwDouble, variant: "double" },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx, y: by1, w: dwSingle, variant: "single" }
          ] : [
            { side: "S", x: cx, y: by1 + bh1, w: dwDouble, variant: "double" },
            { side: "W", x: bx1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx1 + bw1, y: by1 + 244, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx, y: by1, w: dwSingle, variant: "single" }
          ];
          const dw1 = prepareDoorsAndWindows(bx1, by1, bw1, bh1, wt, rawDoors1, [
            { side: "S", x: bx1 + 80, y: by1 + bh1, w: 76 },
            { side: "S", x: bx1 + bw1 - 80, y: by1 + bh1, w: 76 }
          ]);
          doors1 = dw1.doors;
          addBuildingPerimeter(walls, bx1, by1, bw1, bh1, wt, doors1, dw1.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx1 + wt, by1 + wt, bw1 - wt * 2, 102);
          addRoom(lotId, "main", bx1 + wt, by1 + 118 + wt, bw1 - wt * 2, bh1 - 118 - wt * 2);
          addLockedDoor(lotId, cx - dwSingle / 2, by1, dwSingle, wt, "h", cfg.pickTime, "North Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx1, bw1, wt, by1 + 118, wt, cx, vaultDoorW, cfg.pickTime, "North Vault Door", vaultDoorVariant);

          addThemedLoot(lotId, cx - 92, by1 + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx1 + 46, by1 + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by1 + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);
          addDesk(lotId, cx - 78, by1 + 196, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx - 38, by1 + 174, cfg.civRole, Math.PI / 2);
          addCiv(lotId, cx + 38, by1 + 174, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx, by1 + 207, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx1 + wt + 18, by1 + 172, "atm_cash");
          }
          addThemedLoot(lotId, bx1 + 48, by1 + bh1 - 44, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx1 + bw1 - 48, by1 + bh1 - 44, cfg.wing2Loot[0]);
          addCam(lotId, bx1 + 26, by1 + 150, Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.58 });

          // South Wing with South locked vault
          const southVaultY = by2 + bh2 - wt - 102;
          const southPartY = southVaultY - wt;
          zones.push({ kind: "vault", x: bx2 + wt, y: southVaultY, w: bw2 - wt * 2, h: 102 });
          const rawDoors2 = isAlley ? [
            { side: "S", x: cx, y: by2 + bh2, w: dwSingle, variant: "single" },
            { side: "W", x: bx2, y: by2 + 124, w: dwDouble, variant: "double" },
            { side: "E", x: bx2 + bw2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true }
          ] : [
            { side: "N", x: cx, y: by2, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by2 + bh2, w: dwSingle, variant: "single" },
            { side: "W", x: bx2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx2 + bw2, y: by2 + 124, w: dwSingle, variant: "single", canBeWindow: true }
          ];
          const dw2 = prepareDoorsAndWindows(bx2, by2, bw2, bh2, wt, rawDoors2, [
            { side: "N", x: bx2 + 80, y: by2, w: 76 },
            { side: "N", x: bx2 + bw2 - 80, y: by2, w: 76 }
          ]);
          doors2 = dw2.doors;
          addBuildingPerimeter(walls, bx2, by2, bw2, bh2, wt, doors2, dw2.windows, lotWins, lotId);
          addRoom(lotId, "main", bx2 + wt, by2 + wt, bw2 - wt * 2, southPartY - (by2 + wt));
          addRoom(lotId, "vault", bx2 + wt, southVaultY, bw2 - wt * 2, 102);
          addLockedDoor(lotId, cx - dwSingle / 2, by2 + bh2 - wt, dwSingle, wt, "h", cfg.pickTime, "South Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx2, bw2, wt, southPartY, wt, cx, vaultDoorW, cfg.pickTime, "South Vault Door", vaultDoorVariant);

          addDesk(lotId, cx - 78, by2 + 150, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx - 38, by2 + 194, cfg.civRole, -Math.PI / 2);
          addCiv(lotId, cx + 38, by2 + 194, cfg.civRole, -Math.PI / 2);
          addLoot(lotId, cx, by2 + 161, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx2 + bw2 - wt - 18, by2 + 192, "atm_cash");
          }
          addThemedLoot(lotId, bx2 + 48, by2 + 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx2 + bw2 - 48, by2 + 44, cfg.wing2Loot[1]);
          addThemedLoot(lotId, cx - 92, by2 + bh2 - 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx2 + 46, southVaultY + 30, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by2 + bh2 - 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[1]);
          addCam(lotId, cx, by2 + 86, 0, 0, 170, { mode: "spin", style: "dome", speed: -1.15 });

          // Exterior walkway/alley long-range surveillance camera
          addCam(lotId, lx + pad + 18, alleyRect ? alleyRect.y + alleyRect.h / 2 : ly + lotSize + roadW / 2, 0, 0.42, 260, { style: "long", speed: 1.1 });
        }

        windows.push(...lotWins);
        const bp1 = { x: bx1, y: by1, w: bw1, h: bh1 };
        const bp2 = { x: bx2, y: by2, w: bw2, h: bh2 };
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: cfg.tier,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          walkwayRect,
          alleyRect,
          flankPads,
          buildingRect: bp1,
          extraRect: bp2,
          buildingParts: [bp1, bp2],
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

        const southVaultY = by + bh - wt - 102;
        const southPartY = southVaultY - wt;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });
        zones.push({ kind: "extra_room", x: bx + wt, y: extraY, w: bw - wt * 2, h: extraH, theme: cfg.floorTheme });
        if (isExtreme) {
          zones.push({ kind: "vault", x: bx + wt, y: southVaultY, w: bw - wt * 2, h: 102 });
        }

        const southSideDoorY = isWild ? by + bh - 56 : cy2;
        const rawDoors = isExtreme
          ? [
              { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
              { side: "W", x: bx, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "E", x: bx + bw, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "W", x: bx, y: part2Y + wt + 104, w: dwDouble, variant: "double" },
              { side: "E", x: bx + bw, y: part2Y + wt + 104, w: dwDouble, variant: "double" },
              { side: "S", x: cx, y: by + bh, w: dwSingle, variant: "single" }
            ]
          : isWild
          ? [
              { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
              { side: "W", x: bx, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "E", x: bx + bw, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" }
            ]
          : [
              { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
              { side: "W", x: bx, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "E", x: bx + bw, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "E", x: bx + bw, y: southSideDoorY, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" }
            ];
        const mergedHExtraWins = isExtreme
          ? [
              { side: "W", x: bx, y: extraMidY, w: 84 },
              { side: "E", x: bx + bw, y: extraMidY, w: 84 }
            ]
          : isWild
          ? [
              { side: "W", x: bx, y: extraMidY, w: 84 },
              { side: "E", x: bx + bw, y: extraMidY, w: 84 },
              { side: "W", x: bx, y: southSideDoorY, w: 68 },
              { side: "E", x: bx + bw, y: southSideDoorY, w: 68 },
              { side: "S", x: bx + 80, y: by + bh, w: 76 },
              { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
            ]
          : [
              { side: "W", x: bx, y: extraMidY, w: 84 },
              { side: "E", x: bx + bw, y: extraMidY, w: 84 },
              { side: "W", x: bx, y: southSideDoorY, w: 68 },
              { side: "S", x: bx + 80, y: by + bh, w: 76 },
              { side: "S", x: bx + bw - 80, y: by + bh, w: 76 }
            ];
        const dwMergedH = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, mergedHExtraWins);
        const doors = dwMergedH.doors;
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwMergedH.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
        addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, part1Y - (by + 118 + wt));
        addRoom(lotId, "extra", bx + wt, extraY, bw - wt * 2, extraH);
        if (isExtreme) {
          addRoom(lotId, "main", bx + wt, part2Y + wt, bw - wt * 2, southPartY - (part2Y + wt));
          addRoom(lotId, "vault", bx + wt, southVaultY, bw - wt * 2, 102);
        } else {
          addRoom(lotId, "main", bx + wt, part2Y + wt, bw - wt * 2, by + bh - wt - (part2Y + wt));
        }

        // North dual locked doors (exterior + vault partition)
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, vaultDoorW, cfg.pickTime, "Vault Door", vaultDoorVariant);

        if (isExtreme) {
          addLockedDoor(lotId, cx - dwSingle / 2, by + bh - wt, dwSingle, wt, "h", cfg.pickTime, "South Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, southPartY, wt, cx, vaultDoorW, cfg.pickTime, "South Vault Door", vaultDoorVariant);
        }

        // Horizontal interior partitions framing the center extra room with open double doorways
        addHorizontalWallWithDoor(walls, part1Y, bx + wt, bx + bw - wt, wt, cx, dwDouble);
        addHorizontalWallWithDoor(walls, part2Y, bx + wt, bx + bw - wt, wt, cx, dwDouble);
        interiorDoors.push({ orientation: "h", x: cx, y: part1Y, w: dwDouble, variant: "double" });
        interiorDoors.push({ orientation: "h", x: cx, y: part2Y, w: dwDouble, variant: "double" });

        if (!isWild && !isExtreme) {
          // Classic Vault loot
          if (cfg.vaultLoot.length >= 3) {
            addThemedLoot(lotId, cx - 92, by + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, bx + 46, by + 88, cfg.vaultLoot[1]);
            addThemedLoot(lotId, cx + 92, by + 44, cfg.vaultLoot[2]);
          } else {
            addThemedLoot(lotId, cx - 68, by + 44, cfg.vaultLoot[0]);
            addThemedLoot(lotId, cx + 68, by + 44, cfg.vaultLoot[1]);
          }

          // North Public Hall desk + employee #1
          addDesk(lotId, cx - 56, by + 210, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx, by + 186, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx, by + 221, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx + wt + 18, by + 184, "atm_cash");
          }
          addThemedLoot(lotId, bx + 48, by + 318, cfg.wing1Loot[0]);

          // Center Extra Room loot
          addThemedLoot(lotId, bx + 48, extraMidY, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx + bw - 48, extraMidY, cfg.extraRoomLoot[1]);
          if (type === "atm_plaza") {
            addLoot(lotId, bx + bw - wt - 18, extraY + 40, "atm_cash");
          }

          // South Main Showroom desk + employee #2 (vertical on West wall so back isn't to open North interior door)
          addDesk(lotId, bx + 54, cy2 - 46, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + 35, cy2, cfg.civRole, 0);
          addLoot(lotId, bx + 65, cy2, altDeskLoot, { onDesk: true });
          addThemedLoot(lotId, bx + 48, by + bh - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx + bw - 48, by + bh - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx + bw - 26, part2Y + wt + 18, Math.PI * 0.75, 0.72, 215);
        } else if (isWild) {
          // Wild: 3-item Vault, dome cam + 3 loot Center Extra Room, twin opposing desks South Showroom + long cam
          addThemedLoot(lotId, cx - 92, by + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 46, by + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);

          addDesk(lotId, cx - 56, by + 210, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx, by + 186, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx, by + 221, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx + wt + 18, by + 184, "atm_cash");
          }
          addThemedLoot(lotId, bx + 48, by + 318, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx + bw - 48, by + 318, cfg.wing2Loot[0]);

          addThemedLoot(lotId, bx + 48, extraY + 44, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx + 48, part2Y - 44, cfg.extraRoomLoot[1]);
          addThemedLoot(lotId, bx + bw - 48, part2Y - 44, cfg.wing1Loot[0]);
          if (type === "atm_plaza") {
            addLoot(lotId, bx + bw - wt - 18, extraY + 40, "atm_cash");
          }
          addCam(lotId, cx, extraMidY - 34, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.15 });

          addDesk(lotId, bx + 54, cy2 - 46, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + 35, cy2, cfg.civRole, 0);
          addLoot(lotId, bx + 65, cy2, mainDeskLoot, { onDesk: true });
          addDesk(lotId, bx + bw - 76, cy2 - 46, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + bw - 35, cy2, cfg.civRole, Math.PI);
          addLoot(lotId, bx + bw - 65, cy2, altDeskLoot, { onDesk: true });
          addThemedLoot(lotId, cx, cy2, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, bx + 48, by + bh - 44, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx + bw - 48, by + bh - 44, cfg.wing2Loot[1]);
          addCam(lotId, bx + bw - 26, part2Y + wt + 18, Math.PI * 0.75, 0.55, 255, { style: "long", speed: 1.25 });
        } else {
          // Extreme: Double-Vault Tower (North & South vaults, staffed Center Extra Room + dome cam, fixed South cam)
          addThemedLoot(lotId, cx - 92, by + 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 46, by + 88, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by + 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);

          addDesk(lotId, cx - 56, by + 210, 112, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx, by + 186, cfg.civRole, Math.PI / 2);
          addLoot(lotId, cx, by + 221, mainDeskLoot, { onDesk: true });
          if (type === "atm_plaza" || type === "bank") {
            addLoot(lotId, bx + wt + 18, by + 184, "atm_cash");
          }
          addThemedLoot(lotId, bx + 48, by + 318, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx + bw - 48, by + 318, cfg.wing2Loot[0]);
          addCam(lotId, bx + 26, by + 152, Math.PI * 0.25, 0.52, 250, { style: "long", speed: 1.2 });

          addDesk(lotId, bx + 54, extraMidY - 44, 22, 88, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + 35, extraMidY, cfg.civRole, 0);
          addLoot(lotId, bx + 65, extraMidY, altDeskLoot, { onDesk: true });
          if (type === "atm_plaza") {
            addLoot(lotId, bx + bw - wt - 18, extraY + 40, "atm_cash");
          }
          addThemedLoot(lotId, cx - 96, extraY + 36, cfg.extraRoomLoot[0]);
          addThemedLoot(lotId, cx - 96, part2Y - 36, cfg.extraRoomLoot[1]);
          addThemedLoot(lotId, cx + 98, part2Y - 36, cfg.wing1Loot[0]);
          addCam(lotId, cx, extraMidY + 38, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.15 });

          addDesk(lotId, cx - 78, part2Y + wt + 106, 156, 22, "h", cfg.deskStyle, true);
          addCiv(lotId, cx - 38, part2Y + wt + 150, cfg.civRole, -Math.PI / 2);
          addCiv(lotId, cx + 38, part2Y + wt + 150, cfg.civRole, -Math.PI / 2);
          addLoot(lotId, cx, part2Y + wt + 117, mainDeskLoot, { onDesk: true });
          addThemedLoot(lotId, bx + 48, part2Y + wt + 42, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx + bw - 48, part2Y + wt + 42, cfg.wing2Loot[1]);
          addCam(lotId, bx + bw - 26, part2Y + wt + 24, Math.PI * 0.78, 0, 235, { style: "fixed", speed: 0 });

          addThemedLoot(lotId, cx - 92, by + bh - 44, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 46, southVaultY + 30, cfg.vaultLoot[1]);
          addThemedLoot(lotId, cx + 92, by + bh - 44, cfg.vaultLoot[2] || cfg.extraRoomLoot[1]);
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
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

    // 3-way shuffled variant picker guaranteeing distinct variants when a building type repeats
    const variantQueues = {};
    const pickVariantIndex = (type, count = 3) => {
      if (!variantQueues[type] || !variantQueues[type].length) {
        const arr = [];
        for (let i = 0; i < count; i++) arr.push(i);
        variantQueues[type] = rng.shuffle(arr);
      }
      return variantQueues[type].shift();
    };

    // 5. Construct each footprint
    for (const fp of footprints) {
      const lx = borderOffset + roadW + fp.gx * (lotSize + roadW);
      const ly = borderOffset + roadW + fp.gy * (lotSize + roadW);
      const variantIdx = fp.forcedVariantIdx != null ? fp.forcedVariantIdx : pickVariantIndex(fp.type, 3);
      const isWild = variantIdx === 1;
      const isExtreme = variantIdx === 2;

      if (fp.spanW > 1 || fp.spanH > 1) {
        buildMultiTileBuilding(fp, lx, ly, variantIdx);
        continue;
      }

      const cx = lx + lotSize / 2;
      const cy = ly + lotSize / 2;
      const type = fp.type;
      const lotId = `lot_${fp.gx}_${fp.gy}`;

      zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });

      if (type === "extract_lot") {
        if (!isWild && !isExtreme) {
          const zx = lx + pad;
          const zy = ly + pad;
          const zw = 204;
          const zh = 148;
          zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
          extractZone = { x: zx, y: zy, w: zw, h: zh };
          spawn = { x: zx + zw / 2, y: zy + zh + 34 };

          props.push({ kind: "van", x: zx + 24, y: zy + 22, w: 156, h: 66 });
          walls.push({ x: zx + 24, y: zy + 22, w: 156, h: 66, kind: "vehicle" });

          walls.push({ x: lx + lotSize - pad - 80, y: ly + lotSize - pad - 24, w: 80, h: 24, kind: "hedge" });

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "curbside",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "GETAWAY"
          });
        } else if (isWild) {
          // Wild: SE Loading Dock with NW cover hedges, tree, and bollards
          const bx = lx + pad;
          const by = ly + pad;
          const zw = 204;
          const zh = 150;
          const zx = lx + lotSize - pad - zw;
          const zy = ly + lotSize - pad - zh;
          zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
          extractZone = { x: zx, y: zy, w: zw, h: zh };
          spawn = { x: zx - 36, y: zy + zh / 2 };

          props.push({ kind: "van", x: zx + 24, y: zy + 42, w: 156, h: 66 });
          walls.push({ x: zx + 24, y: zy + 42, w: 156, h: 66, kind: "vehicle" });

          walls.push({ x: bx + 8, y: by + 8, w: 96, h: 20, kind: "hedge" });
          walls.push({ x: bx + 8, y: by + 28, w: 20, h: 72, kind: "hedge" });
          walls.push({ x: bx + 65, y: by + 65, w: 18, h: 18, kind: "hedge" });
          props.push({ kind: "tree", x: bx + 74, y: by + 74, r: 28 });

          addBollard(zx, zy - 24);
          addBollard(zx + zw - 16, zy - 24);

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "loading_dock",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "GETAWAY GARAGE"
          });
        } else {
          // Extreme: Fortified Extraction Bay flanked by West & East brick walls
          const bx = lx + pad;
          const by = ly + pad;
          const bw = lotSize - pad * 2;
          const zw = 204;
          const zh = 148;
          const zx = cx - zw / 2;
          const zy = cy - zh / 2;
          zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
          extractZone = { x: zx, y: zy, w: zw, h: zh };
          spawn = { x: cx, y: by + 282 };

          props.push({ kind: "van", x: cx - 78, y: by + 132, w: 156, h: 66 });
          walls.push({ x: cx - 78, y: by + 132, w: 156, h: 66, kind: "vehicle" });

          walls.push({ x: bx + 8, y: by + 72, w: 34, h: 176, kind: "building" });
          walls.push({ x: bx + bw - 42, y: by + 72, w: 34, h: 176, kind: "building" });
          walls.push({ x: bx + 12, y: by + 12, w: 72, h: 20, kind: "hedge" });
          walls.push({ x: bx + bw - 84, y: by + 12, w: 72, h: 20, kind: "hedge" });
          addBollard(bx + 104, by + 14);
          addBollard(bx + 240, by + 14);

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "underground_ramp",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "EXTRACTION BAY"
          });
        }
      } else if (type === "fence_alley") {
        if (!isWild && !isExtreme) {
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
            variant: "narrow_alley",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: { x: leftX, y: wingY, w: wingW, h: wingH },
            extraRect: { x: rightX, y: wingY, w: wingW, h: wingH },
            doors: [],
            isIndoor: false,
            label: "FENCE ALLEY"
          });
        } else if (isWild) {
          // Wild: 4-way cross courtyard Black Market
          const bx = lx + pad;
          const by = ly + pad;
          const bw = lotSize - pad * 2;
          const bh = lotSize - pad * 2;
          const alleyW = 132;
          const blockW = (bw - alleyW) / 2;
          const blockH = (bh - alleyW) / 2;

          zones.push({ kind: "alley", x: bx + blockW, y: by, w: alleyW, h: bh });
          zones.push({ kind: "alley", x: bx, y: by + blockH, w: bw, h: alleyW });
          walls.push({ x: bx, y: by, w: blockW, h: blockH, kind: "building" });
          walls.push({ x: bx + blockW + alleyW, y: by, w: blockW, h: blockH, kind: "building" });
          walls.push({ x: bx, y: by + blockH + alleyW, w: blockW, h: blockH, kind: "building" });
          walls.push({ x: bx + blockW + alleyW, y: by + blockH + alleyW, w: blockW, h: blockH, kind: "building" });

          const fx = cx - 50;
          const fy = cy - 50;
          const fw = 100;
          const fh = 100;
          zones.push({ kind: "fence", x: fx, y: fy, w: fw, h: fh });
          fenceZone = { x: fx, y: fy, w: fw, h: fh };

          addBollard(cx - 58, cy - 58);
          addBollard(cx + 42, cy - 58);
          addBollard(cx - 58, cy + 42);
          addBollard(cx + 42, cy + 42);

          patrolNodes.push({ id: patrolNodes.length, x: cx, y: ly + 10, kind: "alley" });

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "cross_courtyard",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: { x: bx, y: by, w: blockW, h: blockH },
            extraRect: { x: bx + blockW + alleyW, y: by + blockH + alleyW, w: blockW, h: blockH },
            doors: [],
            isIndoor: false,
            label: "BLACK MARKET"
          });
        } else {
          // Extreme: Z-shaped blind-corner Smuggler's Den
          const bx = lx + pad;
          const by = ly + pad;
          const bw = lotSize - pad * 2;
          const bh = lotSize - pad * 2;

          zones.push({ kind: "alley", x: bx, y: by, w: 116, h: 240 });
          zones.push({ kind: "alley", x: bx, y: by + 120, w: bw, h: 120 });
          zones.push({ kind: "alley", x: bx + 244, y: by + 120, w: 116, h: 240 });

          walls.push({ x: bx + 116, y: by, w: 244, h: 120, kind: "building" });
          walls.push({ x: bx, y: by + 240, w: 244, h: 120, kind: "building" });

          const fx = cx - 56;
          const fy = cy - 46;
          const fw = 112;
          const fh = 92;
          zones.push({ kind: "fence", x: fx, y: fy, w: fw, h: fh });
          fenceZone = { x: fx, y: fy, w: fw, h: fh };

          addBollard(bx + 120, by + 122);
          addBollard(bx + 224, by + 222);

          patrolNodes.push({ id: patrolNodes.length, x: cx, y: ly + 10, kind: "alley" });

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "underground_market",
            tier: 0,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: { x: bx + 116, y: by, w: 244, h: 120 },
            extraRect: { x: bx, y: by + 240, w: 244, h: 120 },
            doors: [],
            isIndoor: false,
            label: "SMUGGLER'S DEN"
          });
        }
      } else if (type === "park") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;

        if (!isWild && !isExtreme) {
          // Classic: Plaza Park — crossroads fountain plaza with oak trees, benches & 1 ATM
          zones.push({ kind: "park", x: bx, y: by, w: bw, h: bh });
          zones.push({ kind: "sidewalk", x: cx - 32, y: by, w: 64, h: bh });
          zones.push({ kind: "sidewalk", x: bx, y: cy - 32, w: bw, h: 64 });
          zones.push({ kind: "sidewalk", x: cx - 50, y: cy - 50, w: 100, h: 100 });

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
          props.push({ kind: "fountain", x: cx, y: cy, r: 24 });
          walls.push({ x: cx - 18, y: cy - 18, w: 36, h: 36, kind: "pillar" });

          // 4 wooden benches framing the central crossroads
          props.push({ kind: "bench", x: cx - 76, y: cy - 52, w: 34, h: 12, orientation: "h" });
          props.push({ kind: "bench", x: cx + 42, y: cy - 52, w: 34, h: 12, orientation: "h" });
          props.push({ kind: "bench", x: cx - 76, y: cy + 40, w: 34, h: 12, orientation: "h" });
          props.push({ kind: "bench", x: cx + 42, y: cy + 40, w: 34, h: 12, orientation: "h" });

          // Freestanding park ATM kiosk
          addLoot(lotId, cx + 59, by + 26, "atm_cash");

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "plaza_park",
            tier: 1,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "PLAZA PARK"
          });
        } else if (isWild) {
          // Wild: Willow Pond — reflecting pond with wooden footbridge, willows, flowerbeds, lanterns & 2 ATMs
          zones.push({ kind: "park", x: bx, y: by, w: bw, h: bh, tint: "meadow" });
          zones.push({ kind: "sidewalk", x: cx - 32, y: by, w: 64, h: bh });
          zones.push({ kind: "sidewalk", x: bx + 68, y: by + 20, w: 224, h: 52 });
          zones.push({ kind: "sidewalk", x: bx + 68, y: by + bh - 72, w: 224, h: 52 });

          zones.push({ kind: "pond", x: cx - 108, y: cy - 64, w: 216, h: 128 });
          zones.push({ kind: "wood_bridge", x: cx - 30, y: cy - 70, w: 60, h: 140, orientation: "v" });

          // Water collision walls flanking the bridge (leaves a 64px walkable bridge span)
          walls.push({ x: cx - 104, y: cy - 60, w: 72, h: 120, kind: "water" });
          walls.push({ x: cx + 32, y: cy - 60, w: 72, h: 120, kind: "water" });

          // 4 corner weeping willow trees
          const willows = [
            [bx + 34, by + 34],
            [bx + bw - 34, by + 34],
            [bx + 34, by + bh - 34],
            [bx + bw - 34, by + bh - 34]
          ];
          willows.forEach(([tx, ty]) => {
            walls.push({ x: tx - 9, y: ty - 9, w: 18, h: 18, kind: "hedge" });
            props.push({ kind: "tree", style: "willow", x: tx, y: ty, r: 28 });
          });

          // Pastel flowerbeds flanking the bridge approaches
          const beds = [
            [cx - 72, cy - 88],
            [cx + 72, cy - 88],
            [cx - 72, cy + 88],
            [cx + 72, cy + 88]
          ];
          beds.forEach(([px, py]) => {
            props.push({ kind: "flowerbed", palette: "pastel", x: px - 18, y: py - 8, w: 36, h: 16 });
          });

          // 2 benches opposite the ATMs on the lakeside plazas
          props.push({ kind: "bench", x: cx + 56, y: by + 38, w: 38, h: 12, orientation: "h" });
          props.push({ kind: "bench", x: cx - 94, y: by + bh - 50, w: 38, h: 12, orientation: "h" });

          // 4 warm bridge corner lanterns
          const lamps = [
            [cx - 34, cy - 68],
            [cx + 34, cy - 68],
            [cx - 34, cy + 68],
            [cx + 34, cy + 68]
          ];
          lamps.forEach(([px, py]) => {
            props.push({ kind: "park_lamp", x: px, y: py, r: 6 });
          });

          // Twin ATMs on diagonally opposite lakeside plazas
          addLoot(lotId, cx - 74, by + 44, "atm_cash");
          addLoot(lotId, cx + 74, by + bh - 44, "atm_cash");

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "pond_park",
            tier: 1,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "WILLOW POND"
          });
        } else {
          // Extreme: Sculpture Garden — formal stone courtyard, L-hedges, autumn trees, monument & sculptures, 1 ATM
          zones.push({ kind: "park", x: bx, y: by, w: bw, h: bh, tint: "formal" });
          zones.push({ kind: "walkway", x: cx - 104, y: cy - 104, w: 208, h: 208 });
          zones.push({ kind: "walkway", x: cx - 34, y: by, w: 68, h: bh, orientation: "v" });
          zones.push({ kind: "walkway", x: bx, y: cy - 34, w: bw, h: 68, orientation: "h" });
          zones.push({ kind: "walkway", x: cx - 79, y: by + 25, w: 42, h: 42 });

          // 4 manicured L-shaped corner hedges
          walls.push({ x: bx + 18, y: by + 18, w: 70, h: 16, kind: "hedge" });
          walls.push({ x: bx + 18, y: by + 34, w: 16, h: 54, kind: "hedge" });
          walls.push({ x: bx + bw - 88, y: by + 18, w: 70, h: 16, kind: "hedge" });
          walls.push({ x: bx + bw - 34, y: by + 34, w: 16, h: 54, kind: "hedge" });
          walls.push({ x: bx + 18, y: by + bh - 34, w: 70, h: 16, kind: "hedge" });
          walls.push({ x: bx + 18, y: by + bh - 88, w: 16, h: 54, kind: "hedge" });
          walls.push({ x: bx + bw - 88, y: by + bh - 34, w: 70, h: 16, kind: "hedge" });
          walls.push({ x: bx + bw - 34, y: by + bh - 88, w: 16, h: 54, kind: "hedge" });

          // 4 golden-amber autumn ornamental trees inside the L-hedges
          const autumns = [
            [bx + 54, by + 54],
            [bx + bw - 54, by + 54],
            [bx + 54, by + bh - 54],
            [bx + bw - 54, by + bh - 54]
          ];
          autumns.forEach(([tx, ty]) => {
            walls.push({ x: tx - 7, y: ty - 7, w: 14, h: 14, kind: "hedge" });
            props.push({ kind: "tree", style: "autumn", x: tx, y: ty, r: 22 });
          });

          // Grand central monument & 2 secondary courtyard sculptures
          props.push({ kind: "statue", style: "monument", x: cx, y: cy, r: 28 });
          walls.push({ x: cx - 20, y: cy - 20, w: 40, h: 40, kind: "pillar" });

          const sculptures = [
            [cx - 68, cy - 68],
            [cx + 68, cy + 68]
          ];
          sculptures.forEach(([sx, sy]) => {
            props.push({ kind: "statue", style: "sculpture", x: sx, y: sy, r: 15 });
            walls.push({ x: sx - 10, y: sy - 10, w: 20, h: 20, kind: "pillar" });
          });

          // 2 royal crimson/gold formal flowerbeds on opposing courtyard corners
          props.push({ kind: "flowerbed", palette: "royal", x: cx + 68 - 19, y: cy - 68 - 10, w: 38, h: 20 });
          props.push({ kind: "flowerbed", palette: "royal", x: cx - 68 - 19, y: cy + 68 - 10, w: 38, h: 20 });

          // Single ATM on dedicated stone pad
          addLoot(lotId, cx - 58, by + 46, "atm_cash");

          lots.push({
            id: lotId,
            gx: fp.gx,
            gy: fp.gy,
            spanW: 1,
            spanH: 1,
            gapMode: null,
            type,
            variant: "sculpture_garden",
            tier: 1,
            rect: { x: lx, y: ly, w: lotSize, h: lotSize },
            buildingRect: null,
            doors: [],
            isIndoor: false,
            label: "SCULPTURE GARDEN"
          });
        }
      } else if (type === "atm_plaza") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "plaza" });
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwAtm.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwAtm.windows, lotWins, lotId);
          addRoom(lotId, "main", bx + wt, by + wt, bw - wt * 2, bh - wt * 2);

          // East-side attendant counter with employee directly behind facing West
          addDesk(lotId, bx + bw - 78, by + 122, 22, 116, "v", "reception", true);
          addCiv(lotId, bx + bw - 36, by + 180, "attendant", Math.PI);
          addLoot(lotId, bx + bw - 67, by + 180, "cash_box", { onDesk: true });

          // Twin ATMs flush against solid West wall (clear of W door at cy)
          addLoot(lotId, bx + wt + 18, by + 76, "atm_cash");
          addLoot(lotId, bx + wt + 18, by + bh - 76, "atm_cash");
          addLoot(lotId, bx + bw - 54, by + bh - 42, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));
          addCam(lotId, bx + 28, by + 28, Math.PI * 0.25, 0.7, 200);
        } else if (isWild) {
          // Wild: West locked Armored Cage, twin NE/SE attendants, wide + long cams
          const cageW = 104;
          const partX = bx + wt + cageW;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: cageW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "W", x: bx, y: cy, w: dwSingle, variant: "single" },
            { side: "S", x: bx + 240, y: by + bh, w: dwDouble, variant: "double" },
            { side: "N", x: bx + 240, y: by, w: dwSingle, variant: "single", canBeWindow: true }
          ];
          const dwAtm = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "S", x: bx + 168, y: by + bh, w: 60 },
            { side: "S", x: bx + 312, y: by + bh, w: 60 },
            { side: "N", x: bx + 174, y: by, w: 60 },
            { side: "N", x: bx + 306, y: by, w: 60 },
            { side: "E", x: bx + bw, y: by + 90, w: 72 },
            { side: "E", x: bx + bw, y: cy, w: 68 },
            { side: "E", x: bx + bw, y: by + bh - 90, w: 72 }
          ]);
          doors = dwAtm.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwAtm.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, cageW, bh - wt * 2);
          addRoom(lotId, "main", partX + wt, by + wt, bx + bw - wt - (partX + wt), bh - wt * 2);
          addLockedDoor(lotId, bx, cy - dwSingle / 2, wt, dwSingle, "v", 2.3, "Armored Drop Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, cy, dwSingle, 2.3, "Armored Cage Door", "single");

          addLoot(lotId, bx + 46, by + 52, pickByRarity(["silver_ingot", "mint_coins", "gold_bar"]));
          addLoot(lotId, bx + 46, by + 112, pickByRarity(["gold_bar", "bearer_bonds", "platinum_bar"]));
          addLoot(lotId, bx + 46, by + bh - 52, pickByRarity(["silver_ingot", "bullion_medals", "bearer_bonds"]));

          addDesk(lotId, bx + bw - 82, by + 56, 22, 88, "v", "reception", true);
          addCiv(lotId, bx + bw - 38, by + 100, "attendant", Math.PI);
          addLoot(lotId, bx + bw - 71, by + 100, "cash_box", { onDesk: true });

          addDesk(lotId, bx + bw - 82, by + bh - 144, 22, 88, "v", "reception", true);
          addCiv(lotId, bx + bw - 38, by + bh - 100, "attendant", Math.PI);
          addLoot(lotId, bx + bw - 71, by + bh - 100, "register_cash", { onDesk: true });

          // Twin ATMs flush against solid East face of vault partition wall
          addLoot(lotId, partX + wt + 18, by + 72, "atm_cash");
          addLoot(lotId, partX + wt + 18, by + bh - 72, "atm_cash");

          addCam(lotId, partX + wt + 14, by + 28, Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.55 });
          addCam(lotId, bx + bw - 26, by + 28, Math.PI * 0.72, 0.58, 245, { style: "long", speed: 1.25 });
        } else {
          // Extreme: East locked Drop Vault, 3 wall-mounted ATMs, central twin-attendant island, dome + fixed cams
          const cageW = 100;
          const partX = bx + bw - wt - cageW - wt;
          zones.push({ kind: "vault", x: partX + wt, y: by + wt, w: cageW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "E", x: bx + bw, y: cy, w: dwSingle, variant: "single" },
            { side: "N", x: bx + 122, y: by, w: dwDouble, variant: "double" },
            { side: "S", x: bx + 122, y: by + bh, w: dwDouble, variant: "double" }
          ];
          const dwAtm = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "W", x: bx, y: cy, w: 72 },
            { side: "N", x: bx + 188, y: by, w: 56 },
            { side: "S", x: bx + 188, y: by + bh, w: 56 }
          ]);
          doors = dwAtm.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwAtm.windows, lotWins, lotId);
          addRoom(lotId, "main", bx + wt, by + wt, partX - (bx + wt), bh - wt * 2);
          addRoom(lotId, "vault", partX + wt, by + wt, cageW, bh - wt * 2);
          addLockedDoor(lotId, bx + bw - wt, cy - dwSingle / 2, wt, dwSingle, "v", 2.35, "Drop Vault Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, cy, dwSingle, 2.35, "Interior Drop Door", "single");

          addLoot(lotId, bx + bw - 46, by + 52, pickByRarity(["silver_ingot", "mint_coins", "gold_bar"]));
          addLoot(lotId, bx + bw - 46, by + 112, pickByRarity(["gold_bar", "bearer_bonds", "platinum_bar"]));
          addLoot(lotId, bx + bw - 46, by + bh - 52, pickByRarity(["gold_bar", "bullion_medals", "bearer_bonds"]));
          addCam(lotId, bx + bw - 66, by + bh - 32, -Math.PI / 2, 0, 240, { style: "fixed", speed: 0 });

          // 3 wall-mounted ATMs flush against solid walls (2 West wall + 1 vault partition wall)
          addLoot(lotId, bx + wt + 18, by + 68, "atm_cash");
          addLoot(lotId, bx + wt + 18, by + bh - 68, "atm_cash");
          addLoot(lotId, partX - 18, by + 68, "atm_cash");

          addDesk(lotId, bx + 136, by + 96, 22, 168, "v", "reception", true);
          addCiv(lotId, bx + 178, by + 140, "attendant", Math.PI);
          addCiv(lotId, bx + 178, by + 220, "attendant", Math.PI);
          addLoot(lotId, bx + 147, by + 180, "cash_box", { onDesk: true });
          addCam(lotId, bx + 94, cy, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.1 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "cash_bunker" : isWild ? "armored_hub" : "atm_depot",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "DRIVE-THRU CASH" : isWild ? "ARMORED CASH HUB" : "ATM DEPOT"
        });
      } else if (type === "corner_store") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "store" });
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwCorner.doors;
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
          walls.push({ x: bx + 26, y: by + 176, w: 22, h: 92, kind: "counter" });

          // Backroom display loot tucked against North wall
          addLoot(lotId, cx - 72, by + 44, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace"]));
          addLoot(lotId, cx + 72, by + 44, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));

          // Floor loot tucked closer to South-West wall
          addLoot(lotId, bx + 68, by + bh - 42, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));
          addCam(lotId, bx + 26, by + 148, Math.PI * 0.25, 0.65, 195);
        } else if (isWild) {
          // Wild: Flipped South stockroom, North entrance, clerks facing North toward entrance, wide fisheye cam
          const stockY = by + bh - wt - 100;
          const partY = stockY - wt;
          zones.push({ kind: "vault", x: bx + wt, y: stockY, w: bw - wt * 2, h: 100 });

          const rawDoors = [
            { side: "N", x: cx, y: by, w: dwDouble, variant: "double" },
            { side: "W", x: bx, y: by + 118, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx + bw, y: by + 118, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "S", x: cx, y: by + bh, w: dwSingle, variant: "single" }
          ];
          const dwCorner = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 80, y: by, w: 76 },
            { side: "N", x: bx + bw - 80, y: by, w: 76 },
            { side: "W", x: bx, y: by + 190, w: 68 },
            { side: "E", x: bx + bw, y: by + 190, w: 68 }
          ]);
          doors = dwCorner.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwCorner.windows, lotWins, lotId);
          addRoom(lotId, "main", bx + wt, by + wt, bw - wt * 2, partY - (by + wt));
          addRoom(lotId, "vault", bx + wt, stockY, bw - wt * 2, 100);
          addLockedDoor(lotId, cx - dwSingle / 2, by + bh - wt, dwSingle, wt, "h", 2.1, "Alley Delivery Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, partY, wt, cx, dwSingle, 2.1, "Stockroom Door", "single");

          // Clerks moved just North of stockroom partition facing North (-PI/2) so their backs are never to open doors
          addDesk(lotId, bx + 36, partY - 54, 86, 22, "h", "register", true);
          addCiv(lotId, bx + 79, partY - 22, "clerk", -Math.PI / 2);
          addLoot(lotId, bx + 79, partY - 43, "register_cash", { onDesk: true });

          addDesk(lotId, bx + bw - 122, partY - 54, 86, 22, "h", "register", true);
          addCiv(lotId, bx + bw - 79, partY - 22, "clerk", -Math.PI / 2);
          addLoot(lotId, bx + bw - 79, partY - 43, "cash_box", { onDesk: true });

          // Wall-mounted ATM along East wall clear of E door (by+118) and E window (by+190)
          addLoot(lotId, bx + bw - wt - 18, by + 62, "atm_cash");

          addLoot(lotId, bx + 48, by + 62, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));
          addLoot(lotId, cx - 72, by + 112, pickByRarity(["phone_box", "tablet_slate", "watch_tray", "gold_bracelet"]));

          addLoot(lotId, cx - 92, by + bh - 44, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace"]));
          addLoot(lotId, bx + 46, stockY + 30, pickByRarity(["phone_box", "tablet_slate", "laptop_case"]));
          addLoot(lotId, cx + 92, by + bh - 44, pickByRarity(["watch_tray", "gold_bracelet", "camera_rig"]));

          addCam(lotId, bx + 30, partY - 12, -Math.PI * 0.25, 0.45, 175, { style: "wide", speed: 0.6 });
        } else {
          // Extreme: West Cold Storage, East-facing deli, 3 clerks, compact islands, fixed chokepoint cam
          const cageW = 96;
          const partX = bx + wt + cageW;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: cageW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "W", x: bx, y: cy, w: dwSingle, variant: "single" },
            { side: "E", x: bx + bw, y: cy, w: dwDouble, variant: "double" }
          ];
          const dwCorner = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "E", x: bx + bw, y: by + 84, w: 68 },
            { side: "E", x: bx + bw, y: by + bh - 84, w: 68 },
            { side: "N", x: bx + 168, y: by, w: 56 },
            { side: "N", x: bx + 236, y: by, w: 60 },
            { side: "S", x: bx + 168, y: by + bh, w: 56 },
            { side: "S", x: bx + 236, y: by + bh, w: 60 }
          ]);
          doors = dwCorner.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwCorner.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, cageW, bh - wt * 2);
          addRoom(lotId, "main", partX + wt, by + wt, bx + bw - wt - (partX + wt), bh - wt * 2);
          addLockedDoor(lotId, bx, cy - dwSingle / 2, wt, dwSingle, "v", 2.15, "Cold Storage Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, cy, dwSingle, 2.15, "Freezer Door", "single");

          addLoot(lotId, bx + 46, by + 52, pickByRarity(["watch_tray", "gold_bracelet"]));
          addLoot(lotId, bx + 46, by + 112, pickByRarity(["phone_box", "tablet_slate", "laptop_case"]));
          addLoot(lotId, bx + 46, by + bh - 52, pickByRarity(["watch_tray", "camera_rig"]));

          addDesk(lotId, bx + 160, by + 76, 152, 22, "h", "register", true);
          addCiv(lotId, bx + 200, by + 54, "clerk", Math.PI / 2);
          addCiv(lotId, bx + 272, by + 54, "clerk", Math.PI / 2);
          addLoot(lotId, bx + 236, by + 87, "register_cash", { onDesk: true });

          addDesk(lotId, bx + 178, by + bh - 98, 116, 22, "h", "register", true);
          addCiv(lotId, bx + 236, by + bh - 54, "clerk", -Math.PI / 2);
          addLoot(lotId, bx + 236, by + bh - 87, "cash_box", { onDesk: true });

          walls.push({ x: bx + 168, y: cy - 10, w: 44, h: 20, kind: "counter" });
          walls.push({ x: bx + 260, y: cy - 10, w: 44, h: 20, kind: "counter" });

          addLoot(lotId, bx + bw - 46, by + 120, pickByRarity(["phone_box", "laptop_case"]));
          addLoot(lotId, bx + bw - 46, by + 240, pickByRarity(["phone_box", "watch_tray"]));
          addLoot(lotId, bx + 236, cy, pickByRarity(["tablet_slate", "camera_rig"]));
          addCam(lotId, partX + wt + 10, cy, 0, 0, 205, { style: "fixed", speed: 0 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "night_market_deli" : isWild ? "all_night_bodega" : "quick_mart",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "CORNER DELI" : isWild ? "24/7 BODEGA" : "QUICK MART"
        });
      } else if (type === "electronics") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "tech" });
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwElec.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwElec.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
          addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.5, "Stockroom Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.5, "Interior Stock Door", "single");

          // Reception counter with clerk behind & register on desk
          addDesk(lotId, cx - 56, by + 196, 112, 22, "h", "tech", true);
          addCiv(lotId, cx, by + 174, "clerk", Math.PI / 2);
          addLoot(lotId, cx, by + 207, "register_cash", { onDesk: true });

          addLoot(lotId, cx - 72, by + 44, pickByRarity(["vr_headset", "drone_pack", "gpu_crate", "server_blade"]));
          addLoot(lotId, cx + 72, by + 44, pickByRarity(["diamond_case", "vr_headset", "drone_pack", "gpu_crate", "server_blade"]));
          addLoot(lotId, bx + 48, by + bh - 44, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));
          addLoot(lotId, bx + bw - 48, by + bh - 44, pickByRarity(["laptop_case", "camera_rig", "vr_headset", "drone_pack"]));
          addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);
        } else if (isWild) {
          // Wild: East locked Server Vault, 2 tech clerks, 360° dome cam + long vault cam
          const vaultW = 104;
          const partX = bx + bw - wt - vaultW - wt;
          zones.push({ kind: "vault", x: partX + wt, y: by + wt, w: vaultW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "E", x: bx + bw, y: cy, w: dwSingle, variant: "single" },
            { side: "S", x: bx + 120, y: by + bh, w: dwDouble, variant: "double" }
          ];
          const dwElec = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 120, y: by, w: 68 },
            { side: "W", x: bx, y: by + 84, w: 68 },
            { side: "W", x: bx, y: by + 150, w: 68 },
            { side: "W", x: bx, y: by + bh - 84, w: 68 },
            { side: "N", x: bx + 188, y: by, w: 56 },
            { side: "S", x: bx + 188, y: by + bh, w: 56 }
          ]);
          doors = dwElec.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwElec.windows, lotWins, lotId);
          addRoom(lotId, "main", bx + wt, by + wt, partX - (bx + wt), bh - wt * 2);
          addRoom(lotId, "vault", partX + wt, by + wt, vaultW, bh - wt * 2);
          addLockedDoor(lotId, bx + bw - wt, cy - dwSingle / 2, wt, dwSingle, "v", 2.5, "Server Service Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, cy, dwSingle, 2.5, "Server Vault Door", "single");

          addDesk(lotId, bx + 64, by + 94, 112, 22, "h", "tech", true);
          addCiv(lotId, bx + 120, by + 70, "clerk", Math.PI / 2);
          addLoot(lotId, bx + 120, by + 105, "register_cash", { onDesk: true });

          addDesk(lotId, bx + 54, by + 190, 22, 92, "v", "tech", true);
          addCiv(lotId, bx + 35, by + 236, "clerk", 0);
          addLoot(lotId, bx + 65, by + 236, "cash_box", { onDesk: true });

          addLoot(lotId, partX - 28, by + 68, pickByRarity(["phone_box", "tablet_slate", "laptop_case", "camera_rig"]));
          addLoot(lotId, partX - 28, by + bh - 44, pickByRarity(["laptop_case", "camera_rig", "vr_headset", "drone_pack"]));
          addLoot(lotId, bx + 48, by + bh - 44, pickByRarity(["phone_box", "tablet_slate", "camera_rig"]));
          addCam(lotId, bx + 132, cy, 0, 0, 170, { mode: "spin", style: "dome", speed: 1.15 });

          addLoot(lotId, bx + bw - 46, by + 52, pickByRarity(["vr_headset", "drone_pack", "gpu_crate", "server_blade"]));
          addLoot(lotId, bx + bw - 46, by + 112, pickByRarity(["diamond_case", "gpu_crate", "server_blade"]));
          addLoot(lotId, bx + bw - 46, by + bh - 52, pickByRarity(["vr_headset", "drone_pack", "laptop_case", "camera_rig"]));
          addCam(lotId, partX + wt + 16, by + 32, Math.PI * 0.48, 0.26, 265, { style: "long", speed: 1.2 });
        } else {
          // Extreme: Twin Locked Server Vaults (West & East), opposing vertical partition desks, dome + long cams
          const vaultW = 84;
          const part1X = bx + wt + vaultW;
          const part2X = bx + bw - wt - vaultW - wt;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: vaultW, h: bh - wt * 2 });
          zones.push({ kind: "vault", x: part2X + wt, y: by + wt, w: vaultW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "W", x: bx, y: cy, w: dwSingle, variant: "single" },
            { side: "E", x: bx + bw, y: cy, w: dwSingle, variant: "single" },
            { side: "N", x: cx, y: by, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" }
          ];
          const dwElec = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "S", x: bx + 58, y: by + bh, w: 50 },
            { side: "S", x: bx + bw - 58, y: by + bh, w: 50 }
          ]);
          doors = dwElec.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwElec.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, vaultW, bh - wt * 2);
          addRoom(lotId, "main", part1X + wt, by + wt, part2X - (part1X + wt), bh - wt * 2);
          addRoom(lotId, "vault", part2X + wt, by + wt, vaultW, bh - wt * 2);

          addLockedDoor(lotId, bx, cy - dwSingle / 2, wt, dwSingle, "v", 2.55, "West Server Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, part1X, wt, cy, dwSingle, 2.55, "West Rack Door", "single");
          addLockedDoor(lotId, bx + bw - wt, cy - dwSingle / 2, wt, dwSingle, "v", 2.55, "East Server Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, part2X, wt, cy, dwSingle, 2.55, "East Rack Door", "single");

          addLoot(lotId, bx + 46, by + 56, pickByRarity(["vr_headset", "gpu_crate"]));
          addLoot(lotId, bx + 46, by + bh - 56, pickByRarity(["gpu_crate", "laptop_case"]));

          addLoot(lotId, bx + bw - 46, by + 56, pickByRarity(["diamond_case", "gpu_crate"]));
          addLoot(lotId, bx + bw - 46, by + bh - 56, pickByRarity(["vr_headset", "gpu_crate"]));
          addCam(lotId, bx + 302, by + 30, Math.PI / 2, 0.25, 270, { style: "long", speed: 1.2 });

          // Vertical desks against West/East vault partitions so backs are never to the open N/S doors
          addDesk(lotId, part1X + wt + 28, by + 44, 22, 76, "v", "tech", true);
          addCiv(lotId, part1X + wt + 15, by + 82, "clerk", 0);
          addLoot(lotId, part1X + wt + 39, by + 82, "register_cash", { onDesk: true });

          addDesk(lotId, part2X - 50, by + bh - 120, 22, 76, "v", "tech", true);
          addCiv(lotId, part2X - 15, by + bh - 82, "clerk", Math.PI);
          addLoot(lotId, part2X - 39, by + bh - 82, "cash_box", { onDesk: true });

          addLoot(lotId, part1X + wt + 28, by + 252, pickByRarity(["phone_box", "laptop_case"]));
          addLoot(lotId, part2X - 28, by + 108, pickByRarity(["laptop_case", "vr_headset"]));
          addCam(lotId, cx, cy, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.15 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "esports_arena" : isWild ? "cyber_showroom" : "tech_haus",
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "SILICON VAULT" : isWild ? "CYBER LAB" : "TECH HAUS"
        });
      } else if (type === "jewelry") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "jewelry" });
        if (!isExtreme) {
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: 102 });
        }
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwJewel.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwJewel.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
          addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.75, "VIP Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.75, "Interior VIP Door", "single");

          // Boutique reception counter with jeweler behind & register on desk
          addDesk(lotId, cx - 56, by + 198, 112, 22, "h", "jewelry", true);
          addCiv(lotId, cx, by + 176, "jeweler", Math.PI / 2);
          addLoot(lotId, cx, by + 209, "register_cash", { onDesk: true });

          addLoot(lotId, cx - 72, by + 44, pickByRarity(["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg"]));
          addLoot(lotId, cx + 72, by + 44, pickByRarity(["gold_bar", "gold_stack", "royal_tiara", "faberge_egg", "silver_ingot", "platinum_bar"]));
          addLoot(lotId, bx + 54, by + bh - 42, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring"]));
          addLoot(lotId, bx + bw - 54, by + bh - 42, pickByRarity(["pearl_necklace", "ruby_ring", "watch_tray", "gold_bracelet"]));
          addCam(lotId, bx + bw - 26, by + 150, Math.PI * 0.75, 0.72, 205);
        } else if (isWild) {
          // Wild: Rear vault peep windows, 3 vault loot, opposing twin jewelers, wide + long crossfire cams
          const rawDoors = [
            { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
            { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
          ];
          const dwJewel = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 82, y: by, w: 60 },
            { side: "N", x: bx + bw - 82, y: by, w: 60 },
            { side: "S", x: bx + 80, y: by + bh, w: 76 },
            { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
            { side: "W", x: bx, y: by + 204, w: 68 },
            { side: "W", x: bx, y: by + 286, w: 60 },
            { side: "E", x: bx + bw, y: by + 204, w: 68 },
            { side: "E", x: bx + bw, y: by + 286, w: 60 }
          ]);
          doors = dwJewel.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwJewel.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 102);
          addRoom(lotId, "main", bx + wt, by + 118 + wt, bw - wt * 2, bh - 118 - wt * 2);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.8, "VIP Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 118, wt, cx, dwSingle, 2.8, "Interior VIP Door", "single");

          addDesk(lotId, bx + 54, by + 158, 22, 92, "v", "jewelry", true);
          addCiv(lotId, bx + 35, by + 204, "jeweler", 0);
          addLoot(lotId, bx + 65, by + 204, "register_cash", { onDesk: true });

          addDesk(lotId, bx + bw - 76, by + 158, 22, 92, "v", "jewelry", true);
          addCiv(lotId, bx + bw - 35, by + 204, "jeweler", Math.PI);
          addLoot(lotId, bx + bw - 65, by + 204, "register_cash", { onDesk: true });

          addLoot(lotId, cx - 92, by + 44, pickByRarity(["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg"]));
          addLoot(lotId, bx + 46, by + 88, pickByRarity(["royal_tiara", "faberge_egg", "pearl_necklace", "ruby_ring"]));
          addLoot(lotId, cx + 92, by + 44, pickByRarity(["gold_bar", "gold_stack", "royal_tiara", "faberge_egg", "silver_ingot", "platinum_bar"]));

          addLoot(lotId, cx, by + 204, pickByRarity(["pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"]));
          addLoot(lotId, bx + 54, by + bh - 42, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring"]));
          addLoot(lotId, bx + bw - 54, by + bh - 42, pickByRarity(["pearl_necklace", "ruby_ring", "watch_tray", "gold_bracelet"]));

          addCam(lotId, bx + 28, by + 148, Math.PI * 0.22, 0.52, 255, { style: "long", speed: 1.25 });
          addCam(lotId, bx + bw - 28, by + bh - 28, -Math.PI * 0.78, 0.45, 180, { style: "wide", speed: 0.62 });
        } else {
          // Extreme: Flipped South Crown Vault (double door), 3 jewelers facing North, twin counter-rotating domes + fixed vault cam
          const vaultY = by + bh - wt - 102;
          const partY = vaultY - wt;
          zones.push({ kind: "vault", x: bx + wt, y: vaultY, w: bw - wt * 2, h: 102 });

          const rawDoors = [
            { side: "N", x: cx, y: by, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by + bh, w: dwSingle, variant: "single" }
          ];
          const dwJewel = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 80, y: by, w: 76 },
            { side: "N", x: bx + bw - 80, y: by, w: 76 },
            { side: "W", x: bx, y: by + 120, w: 60 },
            { side: "W", x: bx, y: by + 190, w: 60 },
            { side: "E", x: bx + bw, y: by + 120, w: 60 },
            { side: "E", x: bx + bw, y: by + 190, w: 60 }
          ]);
          doors = dwJewel.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwJewel.windows, lotWins, lotId);
          addRoom(lotId, "main", bx + wt, by + wt, bw - wt * 2, partY - (by + wt));
          addRoom(lotId, "vault", bx + wt, vaultY, bw - wt * 2, 102);
          addLockedDoor(lotId, cx - dwSingle / 2, by + bh - wt, dwSingle, wt, "h", 2.85, "Crown Back Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, partY, wt, cx, dwDouble, 2.95, "Crown Vault Door", "double");

          // All 3 jewelers face North (-PI/2) toward the open North double door
          addDesk(lotId, bx + 36, partY - 54, 86, 22, "h", "jewelry", true);
          addCiv(lotId, bx + 79, partY - 22, "jeweler", -Math.PI / 2);
          addLoot(lotId, bx + 79, partY - 43, "register_cash", { onDesk: true });

          addDesk(lotId, bx + bw - 122, partY - 54, 86, 22, "h", "jewelry", true);
          addCiv(lotId, bx + bw - 79, partY - 22, "jeweler", -Math.PI / 2);
          addLoot(lotId, bx + bw - 79, partY - 43, "register_cash", { onDesk: true });

          addDesk(lotId, cx - 42, by + 116, 84, 22, "h", "jewelry", true);
          addCiv(lotId, cx, by + 148, "jeweler", -Math.PI / 2);
          addLoot(lotId, cx, by + 127, "cash_box", { onDesk: true });

          addLoot(lotId, bx + 46, by + 68, pickByRarity(["watch_tray", "pearl_necklace"]));
          addLoot(lotId, bx + 46, by + 138, pickByRarity(["pearl_necklace", "diamond_case"]));
          addLoot(lotId, bx + bw - 46, by + 68, pickByRarity(["watch_tray", "pearl_necklace"]));
          addLoot(lotId, bx + bw - 46, by + 138, pickByRarity(["pearl_necklace", "diamond_case"]));
          addCam(lotId, bx + 106, by + 92, 0, 0, 155, { mode: "spin", style: "dome", speed: 1.1 });
          addCam(lotId, bx + bw - 106, by + 92, 0, 0, 155, { mode: "spin", style: "dome", speed: -1.1 });

          addLoot(lotId, cx - 92, by + bh - 44, pickByRarity(["diamond_case", "royal_tiara"]));
          addLoot(lotId, bx + bw - 46, vaultY + 30, pickByRarity(["royal_tiara", "gold_bar"]));
          addLoot(lotId, cx + 92, by + bh - 44, pickByRarity(["diamond_case", "royal_tiara", "bearer_bonds"]));
          addCam(lotId, bx + 28, vaultY + 50, 0, 0, 260, { style: "fixed", speed: 0 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "crown_rotunda" : isWild ? "diamond_gallery" : "jewelers",
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "CROWN ROTUNDA" : isWild ? "DIAMOND ATRIUM" : "JEWELERS"
        });
      } else if (type === "pawn_shop") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "pawn" });
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwPawn.doors;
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
          addLoot(lotId, cx - 72, by + 44, pickByRarity(["silver_ingot", "platinum_bar", "gold_bar", "gold_stack", "mint_coins", "bullion_medals", "bearer_bonds", "treasury_plates"]));
          addLoot(lotId, cx + 72, by + 44, pickByRarity(["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg", "pearl_necklace", "ruby_ring"]));
          addLoot(lotId, bx + 54, by + bh - 42, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"]));
          addLoot(lotId, bx + bw - 54, by + bh - 42, pickByRarity(["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]));
          addCam(lotId, bx + 26, by + 150, Math.PI * 0.25, 0.72, 205);
        } else if (isWild) {
          // Wild: West locked Bullion Cage, 2 pawnbrokers, CCW 360° dome cam + long cage cam
          const cageW = 104;
          const partX = bx + wt + cageW;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: cageW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "W", x: bx, y: cy, w: dwSingle, variant: "single" },
            { side: "S", x: bx + 240, y: by + bh, w: dwDouble, variant: "double" }
          ];
          const dwPawn = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "E", x: bx + bw, y: by + 90, w: 72 },
            { side: "E", x: bx + bw, y: by + 286, w: 60 },
            { side: "S", x: bx + 168, y: by + bh, w: 60 },
            { side: "S", x: bx + 312, y: by + bh, w: 60 },
            { side: "N", x: bx + 174, y: by, w: 60 },
            { side: "N", x: bx + 240, y: by, w: 60 },
            { side: "N", x: bx + 306, y: by, w: 60 }
          ]);
          doors = dwPawn.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwPawn.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, cageW, bh - wt * 2);
          addRoom(lotId, "main", partX + wt, by + wt, bx + bw - wt - (partX + wt), bh - wt * 2);
          addLockedDoor(lotId, bx, cy - dwSingle / 2, wt, dwSingle, "v", 2.7, "Alley Cage Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, cy, dwSingle, 2.7, "Bullion Cage Door", "single");

          addLoot(lotId, bx + 46, by + 52, pickByRarity(["silver_ingot", "platinum_bar", "gold_bar", "gold_stack", "mint_coins", "bullion_medals", "bearer_bonds", "treasury_plates"]));
          addLoot(lotId, bx + 46, by + 112, pickByRarity(["diamond_case", "emerald_brooch", "royal_tiara", "faberge_egg"]));
          addLoot(lotId, bx + 46, by + bh - 52, pickByRarity(["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates", "royal_tiara", "faberge_egg"]));
          addCam(lotId, bx + 30, by + 30, Math.PI * 0.44, 0.25, 260, { style: "long", speed: 1.2 });

          addDesk(lotId, bx + 186, by + 76, 108, 22, "h", "pawn", true);
          addCiv(lotId, bx + 240, by + 54, "pawnbroker", Math.PI / 2);
          addLoot(lotId, bx + 240, by + 87, "register_cash", { onDesk: true });

          addDesk(lotId, bx + bw - 76, by + 144, 22, 84, "v", "pawn", true);
          addCiv(lotId, bx + bw - 35, by + 186, "pawnbroker", Math.PI);
          addLoot(lotId, bx + bw - 65, by + 186, "cash_box", { onDesk: true });

          addLoot(lotId, partX + wt + 28, by + 248, pickByRarity(["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "diamond_case", "emerald_brooch"]));
          addLoot(lotId, partX + wt + 30, by + bh - 44, pickByRarity(["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]));
          addLoot(lotId, bx + bw - 54, by + bh - 44, pickByRarity(["pearl_necklace", "ruby_ring", "gold_bar", "gold_stack"]));
          addCam(lotId, bx + 220, by + 216, 0, 0, 165, { mode: "spin", style: "dome", speed: -1.1 });
        } else {
          // Extreme: Twin North & South Locked Cages (Bullion N, Jewelry S), E-W Gallery, 2 pawnbrokers, long + fixed cams
          const vaultH = 86;
          const part1Y = by + wt + vaultH;
          const vault2Y = by + bh - wt - vaultH;
          const part2Y = vault2Y - wt;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: vaultH });
          zones.push({ kind: "vault", x: bx + wt, y: vault2Y, w: bw - wt * 2, h: vaultH });

          const rawDoors = [
            { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
            { side: "S", x: cx, y: by + bh, w: dwSingle, variant: "single" },
            { side: "W", x: bx, y: cy, w: dwDouble, variant: "double" },
            { side: "E", x: bx + bw, y: cy, w: dwDouble, variant: "double" }
          ];
          const dwPawn = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 80, y: by, w: 58 },
            { side: "N", x: bx + bw - 80, y: by, w: 58 },
            { side: "S", x: bx + 80, y: by + bh, w: 58 },
            { side: "S", x: bx + bw - 80, y: by + bh, w: 58 }
          ]);
          doors = dwPawn.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwPawn.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, vaultH);
          addRoom(lotId, "main", bx + wt, part1Y + wt, bw - wt * 2, part2Y - (part1Y + wt));
          addRoom(lotId, "vault", bx + wt, vault2Y, bw - wt * 2, vaultH);

          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.7, "North Bullion Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, part1Y, wt, cx, dwSingle, 2.7, "Bullion Cage Gate", "single");
          addLockedDoor(lotId, cx - dwSingle / 2, by + bh - wt, dwSingle, wt, "h", 2.7, "South Jewelry Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, part2Y, wt, cx, dwSingle, 2.7, "Jewelry Cage Gate", "single");

          addLoot(lotId, cx - 128, by + 44, pickByRarity(["silver_ingot", "gold_bar"]));
          addLoot(lotId, cx - 72, by + 74, pickByRarity(["mint_coins", "bearer_bonds"]));
          addLoot(lotId, cx + 96, by + 56, pickByRarity(["gold_bar", "bearer_bonds"]));

          addLoot(lotId, cx - 96, by + bh - 56, pickByRarity(["watch_tray", "pearl_necklace"]));
          addLoot(lotId, cx + 72, vault2Y + 28, pickByRarity(["diamond_case", "royal_tiara"]));
          addLoot(lotId, cx + 128, by + bh - 44, pickByRarity(["pearl_necklace", "royal_tiara"]));

          addDesk(lotId, bx + 64, by + 158, 86, 20, "h", "pawn", true);
          addCiv(lotId, bx + 107, by + 138, "pawnbroker", Math.PI / 2);
          addLoot(lotId, bx + 107, by + 168, "register_cash", { onDesk: true });

          addDesk(lotId, bx + bw - 150, by + 182, 86, 20, "h", "pawn", true);
          addCiv(lotId, bx + bw - 107, by + 222, "pawnbroker", -Math.PI / 2);
          addLoot(lotId, bx + bw - 107, by + 192, "cash_box", { onDesk: true });

          addLoot(lotId, bx + 107, part2Y - 28, pickByRarity(["watch_tray", "silver_ingot"]));
          addLoot(lotId, bx + bw - 107, part1Y + wt + 28, pickByRarity(["pearl_necklace", "gold_bar"]));

          addCam(lotId, bx + 28, by + 130, 0, 0.35, 250, { style: "long", speed: 1.15 });
          addCam(lotId, bx + bw - 28, by + 230, Math.PI, 0, 240, { style: "fixed", speed: 0 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "pawn_fortress" : isWild ? "bullion_exchange" : "pawn_shop",
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "PAWN FORTRESS" : isWild ? "GOLD & PAWN" : "PAWN SHOP"
        });
      } else if (type === "bank") {
        const bx = lx + pad;
        const by = ly + pad;
        const bw = lotSize - pad * 2;
        const bh = lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "bank" });
        if (!isExtreme) {
          zones.push({ kind: "vault", x: bx + 40, y: by + wt, w: bw - 80, h: 116 });
        }
        const lotWins = [];
        let doors;

        if (!isWild && !isExtreme) {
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
          doors = dwBank.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwBank.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 116);
          addRoom(lotId, "main", bx + wt, by + 132 + 18, bw - wt * 2, bh - 150 - wt);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 3.2, "Vault Service Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dwDouble, 3.4, "Vault Door", "double");

          // Marble teller counter with teller behind & cash register on desk
          addDesk(lotId, cx - 60, by + 224, 120, 24, "h", "bank", true);
          addCiv(lotId, cx, by + 200, "teller", Math.PI / 2);
          addLoot(lotId, cx, by + 236, "register_cash", { onDesk: true });

          // Marble lobby pillars
          walls.push({ x: bx + 72, y: by + bh - 106, w: 26, h: 26, kind: "pillar" });
          walls.push({ x: bx + bw - 98, y: by + bh - 106, w: 26, h: 26, kind: "pillar" });

          addLoot(lotId, cx - 104, by + 44, pickByRarity(["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]));
          addLoot(lotId, cx - 104, by + 100, pickByRarity(["silver_ingot", "platinum_bar", "diamond_case", "emerald_brooch", "gold_bar", "gold_stack"]));
          addLoot(lotId, cx + 104, by + 44, pickByRarity(["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates"]));
          // Flush against solid South face of thick vault partition wall
          addLoot(lotId, bx + bw - 68, by + 167, "atm_cash");

          addCam(lotId, bx + 26, by + 166, Math.PI * 0.16, 0.65, 225);
          addCam(lotId, bx + bw - 26, by + 166, Math.PI * 0.84, 0.65, 225);
        } else if (isWild) {
          // Wild: Federal Reserve — 4 vault stacks + interior dome cam, 3 tellers + 2 registers, twin ATMs & long crossfire cams
          const rawDoors = [
            { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
            { side: "W", x: bx, y: by + bh - 68, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "E", x: bx + bw, y: by + bh - 68, w: dwSingle, variant: "single", canBeWindow: true },
            { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
          ];
          const dwBank = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "S", x: bx + 80, y: by + bh, w: 76 },
            { side: "S", x: bx + bw - 80, y: by + bh, w: 76 },
            { side: "W", x: bx, y: by + 204, w: 68 },
            { side: "E", x: bx + bw, y: by + 204, w: 68 }
          ]);
          doors = dwBank.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwBank.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 116);
          addRoom(lotId, "main", bx + wt, by + 132 + 18, bw - wt * 2, bh - 150 - wt);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 3.3, "Armored Rear Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dwDouble, 3.5, "Reserve Vault Door", "double");

          addDesk(lotId, cx - 102, by + 222, 204, 22, "h", "bank", true);
          addCiv(lotId, cx - 66, by + 198, "teller", Math.PI / 2);
          addCiv(lotId, cx, by + 198, "teller", Math.PI / 2);
          addCiv(lotId, cx + 66, by + 198, "teller", Math.PI / 2);
          addLoot(lotId, cx - 40, by + 233, "register_cash", { onDesk: true });
          addLoot(lotId, cx + 40, by + 233, "register_cash", { onDesk: true });

          addLoot(lotId, cx - 116, by + 44, pickByRarity(["mint_coins", "bullion_medals", "silver_ingot", "platinum_bar", "gold_bar", "gold_stack"]));
          addLoot(lotId, cx - 82, by + 100, pickByRarity(["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates"]));
          addLoot(lotId, cx + 82, by + 100, pickByRarity(["diamond_case", "emerald_brooch", "royal_tiara"]));
          addLoot(lotId, cx + 116, by + 44, pickByRarity(["gold_bar", "gold_stack", "bearer_bonds", "treasury_plates"]));
          addCam(lotId, cx, by + 44, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.15 });

          // Twin ATMs flush against South face of thick vault partition wall
          addLoot(lotId, bx + 76, by + 167, "atm_cash");
          addLoot(lotId, bx + bw - 76, by + 167, "atm_cash");

          addCam(lotId, bx + 26, by + 168, Math.PI * 0.18, 0.58, 260, { style: "long", speed: 1.25 });
          addCam(lotId, bx + bw - 26, by + 168, Math.PI * 0.82, 0.58, 260, { style: "long", speed: 1.25 });
        } else {
          // Extreme: Twin-Vault Citadel Bank (West & East heavy vaults, opposing vertical teller counters, 2 ATMs, dome + fixed + long cams)
          const vaultW = 86;
          const part1X = bx + wt + vaultW;
          const part2X = bx + bw - wt - vaultW - wt;
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: vaultW, h: bh - wt * 2 });
          zones.push({ kind: "vault", x: part2X + wt, y: by + wt, w: vaultW, h: bh - wt * 2 });

          const rawDoors = [
            { side: "W", x: bx, y: cy, w: dwSingle, variant: "single" },
            { side: "E", x: bx + bw, y: cy, w: dwSingle, variant: "single" },
            { side: "N", x: cx, y: by, w: dwDouble, variant: "double" },
            { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" }
          ];
          const dwBank = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "N", x: bx + 58, y: by, w: 46 },
            { side: "N", x: bx + bw - 58, y: by, w: 46 }
          ]);
          doors = dwBank.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwBank.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, vaultW, bh - wt * 2);
          addRoom(lotId, "main", part1X + wt, by + wt, part2X - (part1X + wt), bh - wt * 2);
          addRoom(lotId, "vault", part2X + wt, by + wt, vaultW, bh - wt * 2);

          addLockedDoor(lotId, bx, cy - dwSingle / 2, wt, dwSingle, "v", 3.25, "West Armored Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, part1X, wt, cy, dwDouble, 3.45, "West Vault Door", "double");
          addLockedDoor(lotId, bx + bw - wt, cy - dwSingle / 2, wt, dwSingle, "v", 3.25, "East Armored Door", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, part2X, wt, cy, dwDouble, 3.45, "East Vault Door", "double");

          addLoot(lotId, bx + 46, by + 52, pickByRarity(["mint_coins", "silver_ingot", "gold_bar"]));
          addLoot(lotId, bx + 46, by + 112, pickByRarity(["gold_bar", "bearer_bonds"]));
          addLoot(lotId, bx + 46, by + bh - 52, pickByRarity(["silver_ingot", "platinum_bar"]));

          addLoot(lotId, bx + bw - 46, by + 52, pickByRarity(["diamond_case", "royal_tiara"]));
          addLoot(lotId, bx + bw - 46, by + 112, pickByRarity(["gold_bar", "bearer_bonds"]));
          addLoot(lotId, bx + bw - 46, by + bh - 52, pickByRarity(["mint_coins", "bearer_bonds"]));

          // Opposing vertical teller counters against West & East vault partitions so backs are never to N/S doors
          addDesk(lotId, part1X + wt + 28, by + 44, 22, 86, "v", "bank", true);
          addCiv(lotId, part1X + wt + 15, by + 68, "teller", 0);
          addCiv(lotId, part1X + wt + 15, by + 106, "teller", 0);
          addLoot(lotId, part1X + wt + 39, by + 87, "register_cash", { onDesk: true });

          addDesk(lotId, part2X - 50, by + bh - 130, 22, 86, "v", "bank", true);
          addCiv(lotId, part2X - 15, by + bh - 106, "teller", Math.PI);
          addCiv(lotId, part2X - 15, by + bh - 68, "teller", Math.PI);
          addLoot(lotId, part2X - 39, by + bh - 87, "register_cash", { onDesk: true });

          // Twin ATMs flush against opposite vault partition walls
          addLoot(lotId, part2X - 18, by + 84, "atm_cash");
          addLoot(lotId, part1X + wt + 18, by + bh - 84, "atm_cash");

          addCam(lotId, cx, cy, 0, 0, 165, { mode: "spin", style: "dome", speed: 1.2 });
          addCam(lotId, cx, by + 28, Math.PI / 2, 0, 260, { style: "fixed", speed: 0 });
          addCam(lotId, cx, by + bh - 28, -Math.PI / 2, 0.35, 260, { style: "long", speed: 1.15 });
        }

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          gapMode: null,
          type,
          variant: isExtreme ? "twin_vault_citadel" : isWild ? "bullion_reserve" : "metro_bank",
          tier: 3,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "CITADEL BANK" : isWild ? "FEDERAL RESERVE" : "METRO BANK"
        });
      }
    }

    if (isDebug) {
      // Pin extract & fence markers to the first (classic, gx = 0) lots and spawn on West Main Avenue
      const firstExtract = zones.find((z) => z.kind === "extract");
      if (firstExtract) {
        extractZone = { x: firstExtract.x, y: firstExtract.y, w: firstExtract.w, h: firstExtract.h };
      }
      const firstFence = zones.find((z) => z.kind === "fence");
      if (firstFence) {
        fenceZone = { x: firstFence.x, y: firstFence.y, w: firstFence.w, h: firstFence.h };
      }
      spawn = { x: roadCentersX[0], y: borderOffset + roadW + lotSize / 2 };
    }

    const hotCategory = rng.pick(HOT_CATEGORIES);

    // Normalize every lot to expose buildingParts (list of axis-aligned rects for future L/T/stepped shapes)
    for (const lot of lots) {
      if (!Array.isArray(lot.buildingParts)) {
        const parts = [];
        if (lot.buildingRect) parts.push(lot.buildingRect);
        if (lot.extraRect) parts.push(lot.extraRect);
        lot.buildingParts = parts;
      }
    }

    // Place one exterior security panel flush against a solid outside wall of every indoor structure
    const securityPanels = [];
    const panelRng = createRng(`${seed}_panels`);
    let panelId = 0;
    const panelSize = 14;
    const panelHalf = panelSize / 2;

    for (const lot of lots) {
      if (!lot.isIndoor) continue;
      const rects = lot.buildingParts && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);

      for (const rect of rects) {
        const bx = rect.x;
        const by = rect.y;
        const bw = rect.w;
        const bh = rect.h;

        const segsBySide = { N: [], S: [], W: [], E: [] };
        for (const w of walls) {
          if (w.kind !== "building") continue;
          if (Math.abs(w.y - by) < 1 && Math.abs(w.h - wt) < 1 && w.x >= bx - 1 && w.x + w.w <= bx + bw + 1) {
            segsBySide.N.push({ side: "N", start: w.x, end: w.x + w.w, len: w.w });
          } else if (Math.abs(w.y - (by + bh - wt)) < 1 && Math.abs(w.h - wt) < 1 && w.x >= bx - 1 && w.x + w.w <= bx + bw + 1) {
            segsBySide.S.push({ side: "S", start: w.x, end: w.x + w.w, len: w.w });
          } else if (Math.abs(w.x - bx) < 1 && Math.abs(w.w - wt) < 1 && w.y >= by - 1 && w.y + w.h <= by + bh + 1) {
            segsBySide.W.push({ side: "W", start: w.y, end: w.y + w.h, len: w.h });
          } else if (Math.abs(w.x - (bx + bw - wt)) < 1 && Math.abs(w.w - wt) < 1 && w.y >= by - 1 && w.y + w.h <= by + bh + 1) {
            segsBySide.E.push({ side: "E", start: w.y, end: w.y + w.h, len: w.h });
          }
        }

        const preferredSides = ["N", "W", "E"];
        let candidates = preferredSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= 40);
        if (!candidates.length) {
          candidates = segsBySide.S.filter((seg) => seg.len >= 40);
        }
        if (!candidates.length) {
          candidates = preferredSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= 24);
        }
        if (!candidates.length) {
          candidates = segsBySide.S.filter((seg) => seg.len >= 24);
        }
        if (!candidates.length) {
          const allSegs = [...segsBySide.N, ...segsBySide.W, ...segsBySide.E, ...segsBySide.S];
          if (allSegs.length) {
            allSegs.sort((a, b) => b.len - a.len);
            candidates = [allSegs[0]];
          }
        }
        if (!candidates.length) continue;

        const chosen = panelRng.pick(candidates);
        const mid = (chosen.start + chosen.end) / 2;
        let px = mid;
        let py = by - panelHalf;
        if (chosen.side === "N") {
          px = mid;
          py = by - panelHalf;
        } else if (chosen.side === "S") {
          px = mid;
          py = by + bh + panelHalf;
        } else if (chosen.side === "W") {
          px = bx - panelHalf;
          py = mid;
        } else if (chosen.side === "E") {
          px = bx + bw + panelHalf;
          py = mid;
        }

        securityPanels.push({
          id: `sp_${panelId++}`,
          lotId: lot.id,
          side: chosen.side,
          x: px,
          y: py,
          size: panelSize,
          structureRect: { x: bx, y: by, w: bw, h: bh }
        });
      }
    }

    // Ensure every structure with a security panel has at least one camera
    const camInRect = (c, r) => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h;
    for (const sp of securityPanels) {
      const r = sp.structureRect;
      const hasCam = cameras.some((c) => c.lotId === sp.lotId && camInRect(c, r));
      if (!hasCam) {
        addCam(sp.lotId, r.x + r.w - wt - 12, r.y + r.h - wt - 12, Math.PI * 1.25, 0.6, 195);
      }
    }

    // Keep ALL cameras in Debug City; in normal runs guarantee >= 1 camera per security panel, then fill up to half
    let keptCameras;
    if (isDebug) {
      keptCameras = cameras.slice();
    } else {
      keptCameras = [];
      const keptSet = new Set();
      for (const sp of securityPanels) {
        const structCams = cameras.filter((c) => c.lotId === sp.lotId && camInRect(c, sp.structureRect));
        if (structCams.length > 0) {
          const picked = rng.pick(structCams);
          if (!keptSet.has(picked)) {
            keptSet.add(picked);
            keptCameras.push(picked);
          }
        }
      }
      const targetCamCount = Math.max(keptCameras.length, Math.floor(cameras.length / 2));
      const remainingPool = rng.shuffle(cameras.filter((c) => !keptSet.has(c)));
      for (const c of remainingPool) {
        if (keptCameras.length >= targetCamCount) break;
        keptSet.add(c);
        keptCameras.push(c);
      }
    }

    // Orient ATMs to face into the center/interior of their room or lot, and registers to match their counter NPC
    const pointInRect = (px, py, r) => r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    const facingIntoContainer = (s) => {
      let box = rooms.find((r) => r.lotId === s.lotId && pointInRect(s.x, s.y, r));
      if (!box) {
        const lot = lots.find((l) => l.id === s.lotId);
        if (lot) {
          const parts = lot.buildingParts && lot.buildingParts.length
            ? lot.buildingParts
            : [lot.buildingRect, lot.extraRect].filter(Boolean);
          box = parts.find((r) => pointInRect(s.x, s.y, r)) || null;
          if (!box && pointInRect(s.x, s.y, lot.rect)) box = lot.rect;
          if (!box) box = parts[0] || lot.buildingRect || lot.rect;
        }
      }
      if (!box) return Math.PI / 2;
      const dL = s.x - box.x;
      const dR = (box.x + box.w) - s.x;
      const dT = s.y - box.y;
      const dB = (box.y + box.h) - s.y;
      const minEdge = Math.min(dL, dR, dT, dB);
      if (minEdge === dL) return 0;            // East
      if (minEdge === dR) return Math.PI;      // West
      if (minEdge === dT) return Math.PI / 2;  // South
      return -Math.PI / 2;                     // North
    };
    // --- World Polish Post-Pass: Loot Density Boost, roomKind tagging & Non-Blocking Filler Furniture ---
    const LOOT_DENSITY_CONFIG = {
      standardRoomExtra: 2,
      vaultTargetByTier: { 1: 5, 2: 6, 3: 8 },
      extraRoomTarget: 5,
      minLootSpacing: 36,
      furnitureSpacing: 56,
      doorClearance: 54
    };
    window.TF.LOOT_DENSITY_CONFIG = LOOT_DENSITY_CONFIG;

    const lotsByIdMap = new Map();
    for (const l of lots) lotsByIdMap.set(l.id, l);

    // Collect all doorway centers (exterior, locked interior, open interior)
    const allDoorCenters = [];
    for (const l of lots) {
      if (l.doors) {
        for (const d of l.doors) allDoorCenters.push({ x: d.x, y: d.y });
      }
    }
    for (const ld of lockedDoors) {
      allDoorCenters.push({ x: ld.x + ld.w / 2, y: ld.y + ld.h / 2 });
    }
    for (const idoor of interiorDoors) {
      allDoorCenters.push({ x: idoor.x, y: idoor.y });
    }

    const nearAnyDoor = (px, py, radius) => {
      for (let i = 0; i < allDoorCenters.length; i++) {
        if (Math.hypot(allDoorCenters[i].x - px, allDoorCenters[i].y - py) < radius) return true;
      }
      return false;
    };

    const hitsAnyWall = (px, py, pad) => {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (px >= w.x - pad && px <= w.x + w.w + pad && py >= w.y - pad && py <= w.y + w.h + pad) return true;
      }
      return false;
    };

    const nearAnyCiv = (px, py, radius) => {
      for (let i = 0; i < civilians.length; i++) {
        if (Math.hypot(civilians[i].x - px, civilians[i].y - py) < radius) return true;
      }
      return false;
    };

    const nearAnyLoot = (px, py, radius) => {
      for (let i = 0; i < lootSockets.length; i++) {
        if (Math.hypot(lootSockets[i].x - px, lootSockets[i].y - py) < radius) return true;
      }
      return false;
    };

    // Tag existing loot sockets with roomKind
    for (const sock of lootSockets) {
      if (sock.roomKind) continue;
      let kind = "main";
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (sock.x >= r.x && sock.x <= r.x + r.w && sock.y >= r.y && sock.y <= r.y + r.h) {
          kind = r.kind;
          break;
        }
      }
      sock.roomKind = kind;
    }

    // Helper: pick valid item ID pool for room kind & lot type
    const getLootPoolForRoom = (lot, roomKind) => {
      const cfg = lot && MULTI_THEMES[lot.type];
      let raw = [];
      if (cfg) {
        if (roomKind === "vault") raw = cfg.vaultLoot.flat();
        else if (roomKind === "extra") raw = cfg.extraRoomLoot.flat();
        else raw = [...(cfg.wing1Loot || []).flat(), ...(cfg.wing2Loot || []).flat()];
      }
      const filtered = raw.filter((id) => ITEMS[id] && id !== "atm_cash");
      if (filtered.length) return filtered;
      return ["watch_tray", "phone_box", "tablet_slate", "gold_bracelet"].filter((id) => ITEMS[id]);
    };

    // Deterministic Fisher-Yates shuffle using blueprint rng
    const shuffleArr = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    };

    // Helper: detect unlocked exterior doors & build straight front-entry walking corridors
    const isLockedDoorCenter = (dx, dy) => {
      for (let i = 0; i < lockedDoors.length; i++) {
        const ld = lockedDoors[i];
        if (Math.hypot(ld.x + ld.w / 2 - dx, ld.y + ld.h / 2 - dy) < 28) return true;
      }
      return false;
    };

    const getRoomEntryCorridors = (room) => {
      if (!room || room.kind === "vault") return [];
      const lot = lotsByIdMap.get(room.lotId);
      if (!lot || !lot.doors || !lot.doors.length) return [];
      const corrs = [];
      const halfCorridor = 28; // 56-unit wide unobstructed center corridor
      for (const d of lot.doors) {
        if (isLockedDoorCenter(d.x, d.y)) continue;
        if (d.side === "N" || d.side === "S") {
          const onEdge = d.side === "N" ? Math.abs(d.y - (room.y - wt)) <= 22 : Math.abs(d.y - (room.y + room.h + wt)) <= 22;
          if (onEdge && d.x >= room.x - 10 && d.x <= room.x + room.w + 10) {
            corrs.push({ x0: d.x - halfCorridor, x1: d.x + halfCorridor, y0: room.y - 8, y1: room.y + room.h + 8 });
          }
        } else {
          const onEdge = d.side === "W" ? Math.abs(d.x - (room.x - wt)) <= 22 : Math.abs(d.x - (room.x + room.w + wt)) <= 22;
          if (onEdge && d.y >= room.y - 10 && d.y <= room.y + room.h + 10) {
            corrs.push({ x0: room.x - 8, x1: room.x + room.w + 8, y0: d.y - halfCorridor, y1: d.y + halfCorridor });
          }
        }
      }
      return corrs;
    };

    const rectHitsCorridors = (cx, cy, uw, uh, corrs) => {
      if (!corrs || !corrs.length) return false;
      const x0 = cx - uw / 2;
      const x1 = cx + uw / 2;
      const y0 = cy - uh / 2;
      const y1 = cy + uh / 2;
      for (let i = 0; i < corrs.length; i++) {
        const c = corrs[i];
        if (x1 > c.x0 && x0 < c.x1 && y1 > c.y0 && y0 < c.y1) return true;
      }
      return false;
    };

    // Boost loot density using structured multi-slot display units (2-3 items) + single fallbacks
    const displayUnits = [];
    let displayUnitCounter = 0;

    const unitHitsObstacle = (cx, cy, uw, uh, doorPad = 46, corrs = null) => {
      const halfW = uw / 2;
      const halfH = uh / 2;
      // Reject if blocking the straight front-entry walking corridor
      if (rectHitsCorridors(cx, cy, uw, uh, corrs)) return true;
      // Reject if near any doorway
      for (let i = 0; i < allDoorCenters.length; i++) {
        const d = allDoorCenters[i];
        const dx = Math.max(0, Math.abs(d.x - cx) - halfW);
        const dy = Math.max(0, Math.abs(d.y - cy) - halfH);
        if (Math.hypot(dx, dy) < doorPad) return true;
      }
      // Reject if overlapping any wall/counter/pillar
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (cx + halfW + 2 > w.x && cx - halfW - 2 < w.x + w.w && cy + halfH + 2 > w.y && cy - halfH - 2 < w.y + w.h) return true;
      }
      // Reject if overlapping any civilian
      for (let i = 0; i < civilians.length; i++) {
        const civ = civilians[i];
        if (cx + halfW + 10 > civ.x && cx - halfW - 10 < civ.x + 1 && cy + halfH + 10 > civ.y && cy - halfH - 10 < civ.y + 1) return true;
      }
      // Reject if overlapping any existing loot socket
      for (let i = 0; i < lootSockets.length; i++) {
        const s = lootSockets[i];
        if (Math.abs(s.x - cx) < halfW + 14 && Math.abs(s.y - cy) < halfH + 14) return true;
      }
      // Reject if overlapping another display unit
      for (let i = 0; i < displayUnits.length; i++) {
        const u = displayUnits[i];
        if (cx + halfW + 10 > u.x && cx - halfW - 10 < u.x + u.w && cy + halfH + 10 > u.y && cy - halfH - 10 < u.y + u.h) return true;
      }
      return false;
    };

    const roomCorridorsMap = new Map();
    for (const room of rooms) {
      const lot = lotsByIdMap.get(room.lotId);
      if (!lot || !lot.isIndoor) continue;
      const isNarrow = room.kind !== "vault" && (room.w < 160 || room.h < 160);
      const corrs = getRoomEntryCorridors(room);
      roomCorridorsMap.set(room.id, corrs);

      const existing = lootSockets.filter(
        (s) => s.x >= room.x && s.x <= room.x + room.w && s.y >= room.y && s.y <= room.y + room.h
      ).length;
      const tier = lot.tier || 1;
      let target = existing;
      if (room.kind === "vault") {
        target = Math.max(existing, LOOT_DENSITY_CONFIG.vaultTargetByTier[tier] || 6);
      } else if (room.kind === "extra") {
        target = Math.max(existing + 1, LOOT_DENSITY_CONFIG.extraRoomTarget);
      } else {
        target = Math.min(8, existing + LOOT_DENSITY_CONFIG.standardRoomExtra);
      }
      if (isNarrow) {
        target = Math.min(target, existing + 1, 5);
      }
      let need = target - existing;
      if (need <= 0) continue;

      const pool = getLootPoolForRoom(lot, room.kind);
      const slotSpacing = 26;

      // 1. Prefer structured multi-slot (2-3 item) display units aligned along clear room walls
      const unitSpots = [];
      const wallInset = isNarrow ? 12 : 18;
      const unitStep = 94;
      const tryPushSpot = (cx, cy, slots, horiz) => {
        const longSpan = slots === 3 ? 82 : 56;
        const uw = horiz ? longSpan : 20;
        const uh = horiz ? 20 : longSpan;
        if (cx - uw / 2 < room.x + (isNarrow ? 2 : 6) || cx + uw / 2 > room.x + room.w - (isNarrow ? 2 : 6)) return;
        if (cy - uh / 2 < room.y + (isNarrow ? 2 : 6) || cy + uh / 2 > room.y + room.h - (isNarrow ? 2 : 6)) return;
        unitSpots.push({ cx, cy, uw, uh, slots, horiz });
      };

      const prefSlots = room.kind === "vault" ? [3, 2] : [2, 3];
      for (const slots of prefSlots) {
        if (!isNarrow || room.h < 160) {
          for (let x = room.x + 56; x <= room.x + room.w - 56; x += unitStep) {
            tryPushSpot(x, room.y + wallInset, slots, true);
            tryPushSpot(x, room.y + room.h - wallInset, slots, true);
          }
        }
        if (!isNarrow || room.w < 160) {
          for (let y = room.y + 56; y <= room.y + room.h - 56; y += unitStep) {
            tryPushSpot(room.x + wallInset, y, slots, false);
            tryPushSpot(room.x + room.w - wallInset, y, slots, false);
          }
        }
      }
      shuffleArr(unitSpots);
      // Vaults prioritize 3-slot units first for clean rows
      if (room.kind === "vault") unitSpots.sort((a, b) => b.slots - a.slots);

      for (const sp of unitSpots) {
        if (need < 2) break;
        const useSlots = Math.min(sp.slots, need);
        if (useSlots < 2) continue;
        const longSpan = useSlots === 3 ? 82 : 56;
        const uw = sp.horiz ? longSpan : 20;
        const uh = sp.horiz ? 20 : longSpan;
        if (unitHitsObstacle(sp.cx, sp.cy, uw, uh, 46, corrs)) continue;

        const unitId = `du_${displayUnitCounter++}`;
        const unit = {
          kind: "display_unit",
          id: unitId,
          lotId: room.lotId,
          roomKind: room.kind,
          x: sp.cx - uw / 2,
          y: sp.cy - uh / 2,
          w: uw,
          h: uh,
          orientation: sp.horiz ? "h" : "v",
          slotCount: useSlots,
          inGlassCase: false,
          glassCaseId: null
        };
        displayUnits.push(unit);
        props.push(unit);

        for (let k = 0; k < useSlots; k++) {
          const offset = (k - (useSlots - 1) / 2) * slotSpacing;
          const sx = sp.horiz ? sp.cx + offset : sp.cx;
          const sy = sp.horiz ? sp.cy : sp.cy + offset;
          const itemId = pool[Math.floor(rng.next() * pool.length)];
          addLoot(room.lotId, sx, sy, itemId);
          const s = lootSockets[lootSockets.length - 1];
          s.roomKind = room.kind;
          s.displayUnitId = unitId;
        }
        need -= useSlots;
      }

      // 2. Fallback: place any remaining needed items cleanly (never inside entry corridor; never centerline in non-vault rooms)
      if (need > 0 && !isNarrow) {
        const candidates = [];
        const pad = 26;
        const step = 34;
        const minX = room.x + pad;
        const maxX = room.x + room.w - pad;
        const minY = room.y + pad;
        const maxY = room.y + room.h - pad;
        for (let cy = minY; cy <= maxY; cy += step) {
          for (let cx = minX; cx <= maxX; cx += step) {
            if (rectHitsCorridors(cx, cy, 24, 24, corrs)) continue;
            if (nearAnyDoor(cx, cy, 44)) continue;
            if (hitsAnyWall(cx, cy, 20)) continue;
            if (nearAnyCiv(cx, cy, 28)) continue;
            if (nearAnyLoot(cx, cy, LOOT_DENSITY_CONFIG.minLootSpacing)) continue;
            candidates.push({ x: cx, y: cy });
          }
        }
        if (room.kind === "vault") {
          if (room.w < 120) {
            const midX = room.x + room.w / 2;
            for (let cy = minY; cy <= maxY; cy += step) {
              if (nearAnyDoor(midX, cy, 44) || hitsAnyWall(midX, cy, 18) || nearAnyCiv(midX, cy, 28)) continue;
              candidates.push({ x: midX, y: cy });
            }
          } else if (room.h < 120) {
            const midY = room.y + room.h / 2;
            for (let cx = minX; cx <= maxX; cx += step) {
              if (nearAnyDoor(cx, midY, 44) || hitsAnyWall(cx, midY, 18) || nearAnyCiv(cx, midY, 28)) continue;
              candidates.push({ x: cx, y: midY });
            }
          }
        }
        shuffleArr(candidates);
        for (const c of candidates) {
          if (need <= 0) break;
          if (nearAnyLoot(c.x, c.y, LOOT_DENSITY_CONFIG.minLootSpacing)) continue;
          const itemId = pool[Math.floor(rng.next() * pool.length)];
          addLoot(room.lotId, c.x, c.y, itemId);
          lootSockets[lootSockets.length - 1].roomKind = room.kind;
          need--;
        }
      }
    }

    // Snap loose standalone loot in narrow non-vault rooms against the side wall AND nudge any socket out of straight front-entry corridors
    for (const room of rooms) {
      const lot = lotsByIdMap.get(room.lotId);
      if (!lot || !lot.isIndoor || room.kind === "vault") continue;
      const isNarrow = room.w < 160 || room.h < 160;
      const corrs = roomCorridorsMap.get(room.id) || [];
      if (!isNarrow && !corrs.length) continue;
      for (const s of lootSockets) {
        if (s.onDesk || s.itemId === "atm_cash" || s.displayUnitId) continue;
        if (s.x < room.x || s.x > room.x + room.w || s.y < room.y || s.y > room.y + room.h) continue;
        if (isNarrow) {
          if (room.w < 160) {
            const leftX = room.x + 12;
            const rightX = room.x + room.w - 12;
            const snapX = Math.abs(s.x - leftX) <= Math.abs(s.x - rightX) ? leftX : rightX;
            if (!rectHitsCorridors(snapX, s.y, 20, 22, corrs) && !hitsAnyWall(snapX, s.y, 8)) {
              s.x = snapX;
            }
          } else if (room.h < 160) {
            const topY = room.y + 12;
            const botY = room.y + room.h - 12;
            const snapY = Math.abs(s.y - topY) <= Math.abs(s.y - botY) ? topY : botY;
            if (!rectHitsCorridors(s.x, snapY, 22, 20, corrs) && !hitsAnyWall(s.x, snapY, 8)) {
              s.y = snapY;
            }
          }
        }
        if (rectHitsCorridors(s.x, s.y, 22, 20, corrs)) {
          for (const c of corrs) {
            if (s.x + 11 <= c.x0 || s.x - 11 >= c.x1 || s.y + 10 <= c.y0 || s.y - 10 >= c.y1) continue;
            const verticalCorr = (c.y1 - c.y0) >= (c.x1 - c.x0);
            if (verticalCorr) {
              const candX = [c.x0 - 16, c.x1 + 16, c.x0 - 30, c.x1 + 30]
                .filter((x) => x >= room.x + 14 && x <= room.x + room.w - 14 && !hitsAnyWall(x, s.y, 12) && !rectHitsCorridors(x, s.y, 22, 20, corrs));
              if (candX.length) s.x = candX[0];
            } else {
              const candY = [c.y0 - 16, c.y1 + 16, c.y0 - 30, c.y1 + 30]
                .filter((y) => y >= room.y + 14 && y <= room.y + room.h - 14 && !hitsAnyWall(s.x, y, 12) && !rectHitsCorridors(s.x, y, 22, 20, corrs));
              if (candY.length) s.y = candY[0];
            }
          }
        }
      }
    }

    // Wrap every remaining standalone non-desk, non-ATM loot socket into a display_unit (merging collinear pairs/trios)
    const standalone = lootSockets.filter((s) => !s.onDesk && s.itemId !== "atm_cash" && !s.displayUnitId);
    const assigned = new Set();
    for (let i = 0; i < standalone.length; i++) {
      const a = standalone[i];
      if (assigned.has(a.id)) continue;
      const group = [a];
      // Look for collinear neighbors on H or V axis
      for (const axis of ["h", "v"]) {
        if (group.length > 1) break;
        const cand = [];
        for (let j = i + 1; j < standalone.length; j++) {
          const b = standalone[j];
          if (assigned.has(b.id) || b.lotId !== a.lotId || b.roomKind !== a.roomKind) continue;
          const sameLine = axis === "h" ? Math.abs(b.y - a.y) <= 6 : Math.abs(b.x - a.x) <= 6;
          const gap = axis === "h" ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y);
          if (sameLine && gap >= 22 && gap <= 68) cand.push(b);
        }
        if (cand.length) {
          const sorted = [a, ...cand].sort((u, v) => axis === "h" ? u.x - v.x : u.y - v.y);
          const spanOk = (axis === "h" ? sorted[sorted.length - 1].x - sorted[0].x : sorted[sorted.length - 1].y - sorted[0].y) <= 76;
          if (spanOk && sorted.length <= 3) {
            group.length = 0;
            for (const s of sorted) group.push(s);
          }
        }
      }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const s of group) {
        assigned.add(s.id);
        if (s.x < minX) minX = s.x;
        if (s.x > maxX) maxX = s.x;
        if (s.y < minY) minY = s.y;
        if (s.y > maxY) maxY = s.y;
      }
      const horiz = (maxX - minX) >= (maxY - minY);
      const uw = group.length === 1 ? 22 : (horiz ? (maxX - minX) + 26 : 20);
      const uh = group.length === 1 ? 20 : (horiz ? 20 : (maxY - minY) + 26);
      const ux = (minX + maxX) / 2 - uw / 2;
      const uy = (minY + maxY) / 2 - uh / 2;
      const unitId = `du_${displayUnitCounter++}`;
      const unit = {
        kind: "display_unit",
        id: unitId,
        lotId: a.lotId,
        roomKind: a.roomKind || "main",
        x: ux,
        y: uy,
        w: uw,
        h: uh,
        orientation: horiz ? "h" : "v",
        slotCount: group.length,
        inGlassCase: false,
        glassCaseId: null
      };
      displayUnits.push(unit);
      props.push(unit);
      for (const s of group) s.displayUnitId = unitId;
    }

    // Strict Non-Loot Filler Furniture Pool (ZERO empty display stands, shelves, cabinets, or tables)
    const placedFurniture = [];
    const nearAnyFurniture = (px, py, radius) => {
      for (let i = 0; i < placedFurniture.length; i++) {
        if (Math.hypot(placedFurniture[i].x - px, placedFurniture[i].y - py) < radius) return true;
      }
      return false;
    };
    const nearAnyDisplayUnit = (px, py, pad) => {
      for (let i = 0; i < displayUnits.length; i++) {
        const u = displayUnits[i];
        if (px >= u.x - pad && px <= u.x + u.w + pad && py >= u.y - pad && py <= u.y + u.h + pad) return true;
      }
      return false;
    };

    const getFillerStyles = (lot, roomKind) => {
      if (roomKind === "vault" || roomKind === "extra") return ["lounge_chair", "filing_cabinet", "utility_box"];
      if (!lot) return ["lounge_chair", "utility_box"];
      if (lot.type === "bank" || lot.type === "jewelry") return ["potted_plant", "office_chair", "lounge_chair", "filing_cabinet"];
      if (lot.type === "electronics") return ["potted_plant", "office_chair", "utility_box"];
      return ["lounge_chair", "filing_cabinet", "utility_box", "potted_plant"];
    };

    for (const room of rooms) {
      const lot = lotsByIdMap.get(room.lotId);
      if (!lot || !lot.isIndoor) continue;
      if (room.w < 70 || room.h < 70) continue;

      const maxItems = room.kind === "vault" ? 2 : (room.w * room.h > 45000 ? 4 : 3);
      const fStyles = getFillerStyles(lot, room.kind);
      const wallSpots = [];
      const inset = 14;
      const step = 48;
      for (let x = room.x + 28; x <= room.x + room.w - 28; x += step) {
        wallSpots.push({ cx: x, cy: room.y + inset, w: 20, h: 14, orientation: "h", wallSide: "N" });
        wallSpots.push({ cx: x, cy: room.y + room.h - inset, w: 20, h: 14, orientation: "h", wallSide: "S" });
      }
      for (let y = room.y + 28; y <= room.y + room.h - 28; y += step) {
        wallSpots.push({ cx: room.x + inset, cy: y, w: 14, h: 20, orientation: "v", wallSide: "W" });
        wallSpots.push({ cx: room.x + room.w - inset, cy: y, w: 14, h: 20, orientation: "v", wallSide: "E" });
      }
      shuffleArr(wallSpots);

      let placed = 0;
      for (const sp of wallSpots) {
        if (placed >= maxItems) break;
        if (nearAnyDoor(sp.cx, sp.cy, LOOT_DENSITY_CONFIG.doorClearance)) continue;
        if (nearAnyLoot(sp.cx, sp.cy, 34)) continue;
        if (nearAnyDisplayUnit(sp.cx, sp.cy, 18)) continue;
        if (nearAnyCiv(sp.cx, sp.cy, 28)) continue;
        if (hitsAnyWall(sp.cx, sp.cy, 12)) continue;
        if (nearAnyFurniture(sp.cx, sp.cy, LOOT_DENSITY_CONFIG.furnitureSpacing)) continue;
        const style = fStyles[Math.floor(rng.next() * fStyles.length)];
        props.push({
          kind: "filler_furniture",
          style,
          x: sp.cx - sp.w / 2,
          y: sp.cy - sp.h / 2,
          w: sp.w,
          h: sp.h,
          orientation: sp.orientation,
          wallSide: sp.wallSide,
          lotId: room.lotId,
          roomKind: room.kind
        });
        placedFurniture.push({ x: sp.cx, y: sp.cy });
        placed++;
      }
    }

    // Restrict Glass Display Cases strictly to high-tier/vault/high-value display units (shared glassCaseId)
    const socketsByUnit = new Map();
    for (const sock of lootSockets) {
      if (!sock.displayUnitId) continue;
      let arr = socketsByUnit.get(sock.displayUnitId);
      if (!arr) { arr = []; socketsByUnit.set(sock.displayUnitId, arr); }
      arr.push(sock);
    }
    for (const unit of displayUnits) {
      const unitSockets = socketsByUnit.get(unit.id) || [];
      if (!unitSockets.length) continue;
      const lot = lotsByIdMap.get(unit.lotId);
      const tier = lot ? (lot.tier || 1) : 1;
      const highValue = unitSockets.some((s) => ITEMS[s.itemId] && ITEMS[s.itemId].value >= 600);
      const encased = Boolean(lot && (tier === 3 || (unit.roomKind === "vault" && tier >= 2) || highValue));
      if (encased) {
        const gcId = `gc_${unit.id}`;
        unit.inGlassCase = true;
        unit.glassCaseId = gcId;
        for (const s of unitSockets) {
          s.inGlassCase = true;
          s.glassCaseId = gcId;
        }
      } else {
        unit.inGlassCase = false;
        unit.glassCaseId = null;
        for (const s of unitSockets) {
          s.inGlassCase = false;
          s.glassCaseId = null;
        }
      }
    }

    for (const sock of lootSockets) {
      if (sock.facing != null) continue;
      if (sock.itemId === "atm_cash") {
        sock.facing = facingIntoContainer(sock);
      } else if (sock.itemId === "register_cash" || sock.itemId === "cash_box") {
        let nearest = null;
        let nearestDist = Infinity;
        for (const civ of civilians) {
          if (civ.lotId !== sock.lotId) continue;
          const d = Math.hypot(civ.x - sock.x, civ.y - sock.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = civ;
          }
        }
        if (nearest && nearestDist <= 120 && nearest.facing != null) {
          sock.facing = nearest.facing;
        } else {
          sock.facing = facingIntoContainer(sock);
        }
      }
    }

    // Build alley mouth & flank driveway exclusion aprons (suppress signals and street_clutter)
    const alleyZones = zones.filter((z) => z.kind === "alley");
    const flankZones = zones.filter((z) => z.kind === "parking_pad" || z.kind === "service_yard");
    const driveAprons = [];
    for (const z of flankZones) {
      if (z.side === "W") driveAprons.push({ x: z.x - pad, y: z.y, w: z.w + pad, h: z.h });
      else if (z.side === "E") driveAprons.push({ x: z.x, y: z.y, w: z.w + pad, h: z.h });
      else if (z.side === "N") driveAprons.push({ x: z.x, y: z.y - pad, w: z.w, h: z.h + pad });
      else if (z.side === "S") driveAprons.push({ x: z.x, y: z.y, w: z.w, h: z.h + pad });
      else driveAprons.push({ x: z.x, y: z.y, w: z.w, h: z.h });
    }
    const pointInApron = (px, py, r, margin) =>
      px >= r.x - margin && px <= r.x + r.w + margin && py >= r.y - margin && py <= r.y + r.h + margin;

    // Suppress any legacy crosswalk_pole signals inside alley mouths or flank driveway aprons
    for (let i = props.length - 1; i >= 0; i--) {
      const pr = props[i];
      if (pr.kind !== "crosswalk_pole") continue;
      if (
        alleyZones.some((z) => pointInApron(pr.x, pr.y, z, 12)) ||
        driveAprons.some((r) => pointInApron(pr.x, pr.y, r, 12))
      ) {
        props.splice(i, 1);
      }
    }

    // --- Alley-aware sidewalk patrol graph + selective graph-connected crosswalks ---
    const rawSidewalkNodes = [];
    const baseEdges = [];
    const alleyLinks = [];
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
          const tileGx = sx < 0 ? ix - 1 : ix;
          const tileGy = sy < 0 ? iy - 1 : iy;
          const onActiveTile = isActive(tileGx, tileGy);
          rawSidewalkNodes.push({
            id: rawSidewalkNodes.length,
            x: roadCentersX[ix] + sx * swOff,
            y: roadCentersY[iy] + sy * swOff,
            ix,
            iy,
            sx,
            sy,
            tileGx,
            tileGy,
            isPerimeterSidewalk: !onActiveTile,
            kind: "sidewalk"
          });
        }
      }
    }
    const isActiveSw = (id) => Boolean(rawSidewalkNodes[id] && !rawSidewalkNodes[id].isPerimeterSidewalk);

    // Active edge adjacency per road node (from patrolEdges only)
    const activeEdgeSet = new Set();
    for (const [a, b] of patrolEdges) {
      activeEdgeSet.add(edgeKey(a, b));
    }
    const hasArm = (ix, iy, dx, dy) => {
      const nx = ix + dx;
      const ny = iy + dy;
      if (nx < 0 || nx > cols || ny < 0 || ny > rows) return false;
      return activeEdgeSet.has(edgeKey(nodeIndex(ix, iy), nodeIndex(nx, ny)));
    };

    // 1) Sidewalks along every active road segment (lot-facing active tiles only)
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
        const nA = swIdx(lix, ay, 1), nB = swIdx(rix, ay, 0);
        const sA = swIdx(lix, ay, 2), sB = swIdx(rix, ay, 3);
        if (isActiveSw(nA) && isActiveSw(nB)) baseEdges.push([nA, nB]); // North sidewalk
        if (isActiveSw(sA) && isActiveSw(sB)) baseEdges.push([sA, sB]); // South sidewalk
      } else {
        const tiy = ay < by ? ay : by;
        const biy = ay < by ? by : ay;
        const wA = swIdx(ax, tiy, 3), wB = swIdx(ax, biy, 0);
        const eA = swIdx(ax, tiy, 2), eB = swIdx(ax, biy, 1);
        if (isActiveSw(wA) && isActiveSw(wB)) baseEdges.push([wA, wB]); // West sidewalk
        if (isActiveSw(eA) && isActiveSw(eB)) baseEdges.push([eA, eB]); // East sidewalk
      }
    }

    // 2) Continuous non-crossing sidewalk bends at T-junctions & L-corners (lot-facing only)
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (!hasH[u] && !hasV[u]) continue;
        const armN = hasArm(ix, iy, 0, -1);
        const armS = hasArm(ix, iy, 0, 1);
        const armW = hasArm(ix, iy, -1, 0);
        const armE = hasArm(ix, iy, 1, 0);
        if (!armN && hasH[u]) {
          const a = swIdx(ix, iy, 0), b = swIdx(ix, iy, 1);
          if (isActiveSw(a) && isActiveSw(b)) baseEdges.push([a, b]); // NW <-> NE
        }
        if (!armS && hasH[u]) {
          const a = swIdx(ix, iy, 3), b = swIdx(ix, iy, 2);
          if (isActiveSw(a) && isActiveSw(b)) baseEdges.push([a, b]); // SW <-> SE
        }
        if (!armW && hasV[u]) {
          const a = swIdx(ix, iy, 0), b = swIdx(ix, iy, 3);
          if (isActiveSw(a) && isActiveSw(b)) baseEdges.push([a, b]); // NW <-> SW
        }
        if (!armE && hasV[u]) {
          const a = swIdx(ix, iy, 1), b = swIdx(ix, iy, 2);
          if (isActiveSw(a) && isActiveSw(b)) baseEdges.push([a, b]); // NE <-> SE
        }
      }
    }

    // 3) First-class alleyway & walkway transit links connecting opposite sidewalks
    const findNearestIdx = (arr, val) => {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < arr.length; i++) {
        const d = Math.abs(arr[i] - val);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };
    const walkwayZonesForGraph = zones.filter((z) => z.kind === "walkway");
    const transitZones = [
      ...alleyZones.filter((z) => z.isPairedAlley).map((z) => ({ z, kind: "alley" })),
      ...walkwayZonesForGraph.map((z) => ({ z, kind: "walkway" }))
    ];
    for (const item of transitZones) {
      const z = item.z;
      const isVert = z.orientation === "v" || (!z.orientation && z.h > z.w);
      if (isVert) {
        const ax = z.x + z.w * 0.5;
        const ix = findNearestIdx(roadCentersX, ax);
        let iyTop = -1;
        let iyBot = -1;
        for (let iy = 0; iy < roadCentersY.length; iy++) {
          if (roadCentersY[iy] < z.y + 4) iyTop = iy;
          if (iyBot < 0 && roadCentersY[iy] > z.y + z.h - 4) iyBot = iy;
        }
        if (iyTop < 0 || iyBot < 0 || iyTop === iyBot) continue;
        const topOk = hasH[nodeIndex(ix, iyTop)];
        const botOk = hasH[nodeIndex(ix, iyBot)];
        if (!topOk || !botOk) continue;
        const topCorners = [swIdx(ix, iyTop, 3), swIdx(ix, iyTop, 2)].filter(isActiveSw);
        const botCorners = [swIdx(ix, iyBot, 0), swIdx(ix, iyBot, 1)].filter(isActiveSw);
        if (!topCorners.length || !botCorners.length) continue;
        const nTop = rawSidewalkNodes.length;
        rawSidewalkNodes.push({ id: nTop, x: ax, y: roadCentersY[iyTop] + swOff, isPerimeterSidewalk: false, kind: item.kind });
        const nBot = rawSidewalkNodes.length;
        rawSidewalkNodes.push({ id: nBot, x: ax, y: roadCentersY[iyBot] - swOff, isPerimeterSidewalk: false, kind: item.kind });
        baseEdges.push([nTop, nBot]);
        for (const c of topCorners) baseEdges.push([nTop, c]);
        for (const c of botCorners) baseEdges.push([nBot, c]);
        alleyLinks.push({
          kind: item.kind,
          orientation: "v",
          midX: ax,
          midY: z.y + z.h * 0.5,
          x1: ax,
          y1: roadCentersY[iyTop] + swOff,
          x2: ax,
          y2: roadCentersY[iyBot] - swOff
        });
      } else {
        const ay = z.y + z.h * 0.5;
        const iy = findNearestIdx(roadCentersY, ay);
        let ixLeft = -1;
        let ixRight = -1;
        for (let ix = 0; ix < roadCentersX.length; ix++) {
          if (roadCentersX[ix] < z.x + 4) ixLeft = ix;
          if (ixRight < 0 && roadCentersX[ix] > z.x + z.w - 4) ixRight = ix;
        }
        if (ixLeft < 0 || ixRight < 0 || ixLeft === ixRight) continue;
        const leftOk = hasV[nodeIndex(ixLeft, iy)];
        const rightOk = hasV[nodeIndex(ixRight, iy)];
        if (!leftOk || !rightOk) continue;
        const leftCorners = [swIdx(ixLeft, iy, 1), swIdx(ixLeft, iy, 2)].filter(isActiveSw);
        const rightCorners = [swIdx(ixRight, iy, 0), swIdx(ixRight, iy, 3)].filter(isActiveSw);
        if (!leftCorners.length || !rightCorners.length) continue;
        const nLeft = rawSidewalkNodes.length;
        rawSidewalkNodes.push({ id: nLeft, x: roadCentersX[ixLeft] + swOff, y: ay, isPerimeterSidewalk: false, kind: item.kind });
        const nRight = rawSidewalkNodes.length;
        rawSidewalkNodes.push({ id: nRight, x: roadCentersX[ixRight] - swOff, y: ay, isPerimeterSidewalk: false, kind: item.kind });
        baseEdges.push([nLeft, nRight]);
        for (const c of leftCorners) baseEdges.push([nLeft, c]);
        for (const c of rightCorners) baseEdges.push([nRight, c]);
        alleyLinks.push({
          kind: item.kind,
          orientation: "h",
          midX: z.x + z.w * 0.5,
          midY: ay,
          x1: roadCentersX[ixLeft] + swOff,
          y1: ay,
          x2: roadCentersX[ixRight] - swOff,
          y2: ay
        });
      }
    }

    // 4) Collect candidate crosswalks at active intersections (lot-to-lot crossings only)
    const cwRng = createRng(`${seed}_crosswalks_${citySize}_${cityShape}`);
    const cwSetback = 6;
    const cwCenter = roadW / 2 + cwSetback + cwWidth / 2;
    const rectsOverlapSimple = (a, b, padAmt = 0) =>
      a.x < b.x + b.w + padAmt &&
      a.x + a.w + padAmt > b.x &&
      a.y < b.y + b.h + padAmt &&
      a.y + a.h + padAmt > b.y;
    const candidateCrosswalks = [];
    const fallbackBlockedCrosswalks = [];
    const interSignals = new Map();

    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const u = nodeIndex(ix, iy);
        if (!isIntersection[u]) continue;
        const nx = roadCentersX[ix];
        const ny = roadCentersY[iy];
        interSignals.set(u, {
          phase: cwRng.range(0, 22),
          cycle: cwRng.range(18, 24)
        });
        const armDefs = [
          hasArm(ix, iy, 0, -1) ? {
            arm: "N", axis: "h", nodeId: u, ix, iy,
            swA: swIdx(ix, iy, 0), swB: swIdx(ix, iy, 1),
            cx: nx, cy: ny - cwCenter,
            rect: { x: nx - roadW / 2 + 10, y: ny - cwCenter - cwWidth / 2, w: roadW - 20, h: cwWidth }
          } : null,
          hasArm(ix, iy, 0, 1) ? {
            arm: "S", axis: "h", nodeId: u, ix, iy,
            swA: swIdx(ix, iy, 3), swB: swIdx(ix, iy, 2),
            cx: nx, cy: ny + cwCenter,
            rect: { x: nx - roadW / 2 + 10, y: ny + cwCenter - cwWidth / 2, w: roadW - 20, h: cwWidth }
          } : null,
          hasArm(ix, iy, -1, 0) ? {
            arm: "W", axis: "v", nodeId: u, ix, iy,
            swA: swIdx(ix, iy, 0), swB: swIdx(ix, iy, 3),
            cx: nx - cwCenter, cy: ny,
            rect: { x: nx - cwCenter - cwWidth / 2, y: ny - roadW / 2 + 10, w: cwWidth, h: roadW - 20 }
          } : null,
          hasArm(ix, iy, 1, 0) ? {
            arm: "E", axis: "v", nodeId: u, ix, iy,
            swA: swIdx(ix, iy, 1), swB: swIdx(ix, iy, 2),
            cx: nx + cwCenter, cy: ny,
            rect: { x: nx + cwCenter - cwWidth / 2, y: ny - roadW / 2 + 10, w: cwWidth, h: roadW - 20 }
          } : null
        ];
        for (const cand of armDefs) {
          if (!cand) continue;
          if (!isActiveSw(cand.swA) || !isActiveSw(cand.swB)) continue;
          const blockedByApron =
            alleyZones.some((z) => rectsOverlapSimple(cand.rect, z, 0)) ||
            driveAprons.some((r) => rectsOverlapSimple(cand.rect, r, 0));
          cand.nearAlley = alleyLinks.some((al) => Math.hypot(cand.cx - al.midX, cand.cy - al.midY) < lotSize * 0.85);
          cand.blockedByApron = blockedByApron;
          if (blockedByApron) fallbackBlockedCrosswalks.push(cand);
          else candidateCrosswalks.push(cand);
        }
      }
    }

    // Union-Find starting with sidewalks + alleyways/walkways
    const ufParent = new Int32Array(rawSidewalkNodes.length);
    for (let i = 0; i < ufParent.length; i++) ufParent[i] = i;
    const ufFind = (x) => {
      while (ufParent[x] !== x) {
        ufParent[x] = ufParent[ufParent[x]];
        x = ufParent[x];
      }
      return x;
    };
    const ufUnion = (a, b) => {
      const ra = ufFind(a);
      const rb = ufFind(b);
      if (ra === rb) return false;
      ufParent[ra] = rb;
      return true;
    };
    const baseEdgeSet = new Set();
    const pairKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    for (const [a, b] of baseEdges) {
      ufUnion(a, b);
      baseEdgeSet.add(pairKey(a, b));
    }

    const selectedCrosswalks = [];
    const selectedSet = new Set();
    const cwCountByNode = new Map();
    const addCw = (c) => {
      if (!c || selectedSet.has(c)) return;
      selectedSet.add(c);
      selectedCrosswalks.push(c);
      ufUnion(c.swA, c.swB);
      cwCountByNode.set(c.nodeId, (cwCountByNode.get(c.nodeId) || 0) + 1);
    };

    const findCandForPair = (a, b) => {
      for (const c of candidateCrosswalks) {
        if ((c.swA === a && c.swB === b) || (c.swA === b && c.swB === a)) return c;
      }
      for (const c of fallbackBlockedCrosswalks) {
        if ((c.swA === a && c.swB === b) || (c.swA === b && c.swB === a)) return c;
      }
      return null;
    };

    // Trace closed clockwise inner-perimeter ring along the lot-facing outer border & force its required crosswalks
    const rawInnerLoop = [];
    const pushLoopNode = (id) => {
      if (id == null || !isActiveSw(id)) return;
      if (rawInnerLoop.length === 0 || rawInnerLoop[rawInnerLoop.length - 1] !== id) {
        rawInnerLoop.push(id);
      }
    };
    let startGx = -1;
    let startGy = -1;
    for (let gy = 0; gy < rows && startGx < 0; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (isActive(gx, gy)) {
          startGx = gx;
          startGy = gy;
          break;
        }
      }
    }
    if (startGx >= 0) {
      const DX = [1, 0, -1, 0];
      const DY = [0, 1, 0, -1];
      const edgeCorners = (gx, gy, dir) => {
        if (dir === 0) return [swIdx(gx, gy, 2), swIdx(gx + 1, gy, 3)];
        if (dir === 1) return [swIdx(gx + 1, gy, 3), swIdx(gx + 1, gy + 1, 0)];
        if (dir === 2) return [swIdx(gx + 1, gy + 1, 0), swIdx(gx, gy + 1, 1)];
        return [swIdx(gx, gy + 1, 1), swIdx(gx, gy, 2)];
      };
      const concaveMidSw = (gx, gy, dir) => {
        if (dir === 0) return swIdx(gx + 1, gy, 2);
        if (dir === 1) return swIdx(gx + 1, gy + 1, 3);
        if (dir === 2) return swIdx(gx, gy + 1, 0);
        return swIdx(gx, gy, 1);
      };
      let gx = startGx;
      let gy = startGy;
      let dir = 0;
      const maxSteps = Math.max(32, cols * rows * 8);
      for (let step = 0; step < maxSteps; step++) {
        const [startSw, endSw] = edgeCorners(gx, gy, dir);
        pushLoopNode(startSw);
        pushLoopNode(endSw);
        const leftDir = (dir + 3) % 4;
        const rightDir = (dir + 1) % 4;
        const ax = gx + DX[dir];
        const ay = gy + DY[dir];
        const alx = ax + DX[leftDir];
        const aly = ay + DY[leftDir];
        let ngx = gx;
        let ngy = gy;
        let ndir = dir;
        if (isActive(ax, ay) && isActive(alx, aly)) {
          // Case 1: Concave turn LEFT
          ngx = alx;
          ngy = aly;
          ndir = leftDir;
          const midSw = concaveMidSw(gx, gy, dir);
          const nextStartSw = edgeCorners(ngx, ngy, ndir)[0];
          if (!baseEdgeSet.has(pairKey(endSw, midSw))) {
            addCw(findCandForPair(endSw, midSw));
          }
          if (!baseEdgeSet.has(pairKey(midSw, nextStartSw))) {
            addCw(findCandForPair(midSw, nextStartSw));
          }
          pushLoopNode(midSw);
        } else if (isActive(ax, ay) && !isActive(alx, aly)) {
          // Case 2: Straight
          ngx = ax;
          ngy = ay;
          ndir = dir;
          const nextStartSw = edgeCorners(ngx, ngy, ndir)[0];
          if (!baseEdgeSet.has(pairKey(endSw, nextStartSw))) {
            addCw(findCandForPair(endSw, nextStartSw));
          }
        } else {
          // Case 3: Convex turn RIGHT
          ngx = gx;
          ngy = gy;
          ndir = rightDir;
        }
        gx = ngx;
        gy = ngy;
        dir = ndir;
        if (gx === startGx && gy === startGy && dir === 0) break;
      }
      if (rawInnerLoop.length > 1 && rawInnerLoop[rawInnerLoop.length - 1] === rawInnerLoop[0]) {
        rawInnerLoop.pop();
      }
    }

    // Shuffle candidates deterministically, preferring crossings away from alley shortcuts
    const shuffledCands = candidateCrosswalks.slice();
    for (let i = shuffledCands.length - 1; i > 0; i--) {
      const j = Math.floor(cwRng.next() * (i + 1));
      const tmp = shuffledCands[i];
      shuffledCands[i] = shuffledCands[j];
      shuffledCands[j] = tmp;
    }
    shuffledCands.sort((a, b) => (a.nearAlley === b.nearAlley ? 0 : a.nearAlley ? 1 : -1));

    // Spanning-tree pass across sidewalk/alley components
    for (const cand of shuffledCands) {
      if (ufFind(cand.swA) !== ufFind(cand.swB)) {
        addCw(cand);
      }
    }

    // Fallback bridge pass if apron exclusions isolated a component
    for (const cand of fallbackBlockedCrosswalks) {
      if (ufFind(cand.swA) !== ufFind(cand.swB)) {
        addCw(cand);
      }
    }

    // Loop pass: add tunable extra crosswalks for natural patrol loops
    const extraRatio = TUNING.extraCrosswalkRatio != null ? TUNING.extraCrosswalkRatio : 0.25;
    const remaining = shuffledCands.filter((c) => !selectedSet.has(c));
    const extraTarget = Math.max(0, Math.round(remaining.length * extraRatio));
    for (let e = 0; e < extraTarget && remaining.length > 0; e++) {
      remaining.sort((a, b) => {
        if (a.nearAlley !== b.nearAlley) return a.nearAlley ? 1 : -1;
        const ca = cwCountByNode.get(a.nodeId) || 0;
        const cb = cwCountByNode.get(b.nodeId) || 0;
        return ca - cb;
      });
      const pick = remaining.shift();
      addCw(pick);
    }

    // Assign final IDs and build compacted sidewalkNodes/sidewalkEdges
    const crosswalks = selectedCrosswalks.map((c, idx) => ({
      id: `cw_${idx}`,
      nodeId: c.nodeId,
      ix: c.ix,
      iy: c.iy,
      arm: c.arm,
      axis: c.axis,
      cx: c.cx,
      cy: c.cy,
      rect: c.rect,
      nearAlley: Boolean(c.nearAlley),
      swA: c.swA,
      swB: c.swB
    }));

    const rawSidewalkEdges = baseEdges.slice();
    for (const cw of crosswalks) rawSidewalkEdges.push([cw.swA, cw.swB]);

    const usedSw = new Set();
    for (const [a, b] of rawSidewalkEdges) {
      usedSw.add(a);
      usedSw.add(b);
    }
    const swRemap = new Map();
    const sidewalkNodes = [];
    for (let i = 0; i < rawSidewalkNodes.length; i++) {
      if (!usedSw.has(i)) continue;
      swRemap.set(i, sidewalkNodes.length);
      sidewalkNodes.push({ ...rawSidewalkNodes[i], id: sidewalkNodes.length });
    }
    const sidewalkEdges = rawSidewalkEdges.map(([a, b]) => [swRemap.get(a), swRemap.get(b)]);

    // Remap closed inner-perimeter loop to compacted sidewalk node IDs
    const innerPerimeterLoop = [];
    for (const rawId of rawInnerLoop) {
      const mapped = swRemap.get(rawId);
      if (mapped == null) continue;
      if (innerPerimeterLoop.length === 0 || innerPerimeterLoop[innerPerimeterLoop.length - 1] !== mapped) {
        innerPerimeterLoop.push(mapped);
      }
    }
    if (innerPerimeterLoop.length > 1 && innerPerimeterLoop[innerPerimeterLoop.length - 1] === innerPerimeterLoop[0]) {
      innerPerimeterLoop.pop();
    }

    // Local adjacency list over compacted sidewalkEdges
    const swAdj = sidewalkNodes.map(() => []);
    for (const [a, b] of sidewalkEdges) {
      if (a == null || b == null) continue;
      swAdj[a].push(b);
      swAdj[b].push(a);
    }
    const findNearestSidewalkId = (px, py) => {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < sidewalkNodes.length; i++) {
        const sn = sidewalkNodes[i];
        const d = Math.hypot(px - sn.x, py - sn.y);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };

    // Deterministic free-roam / jaywalker waypoints cutting across roads & interior blocks
    const roamRng = createRng(`${seed}_free_roam_${citySize}_${cityShape}`);
    const roamCandidates = [];
    const indoorLots = lots.filter((l) => l.isIndoor);
    for (const [a, b] of patrolEdges) {
      const na = patrolNodes[a];
      const nb = patrolNodes[b];
      if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
      roamCandidates.push({ x: (na.x + nb.x) * 0.5, y: (na.y + nb.y) * 0.5, prio: 1 });
    }
    for (let i = 0; i < patrolNodes.length; i++) {
      const pn = patrolNodes[i];
      if (pn.kind === "road" && (hasH[i] || hasV[i])) {
        roamCandidates.push({ x: pn.x, y: pn.y, prio: 2 });
      }
    }
    const indoorFrontage = [];
    for (const lot of indoorLots) {
      const lr = lot.rect;
      const cxLot = lr ? lr.x + lr.w * 0.5 : spawn.x;
      const cyLot = lr ? lr.y + lr.h * 0.5 : spawn.y;
      const d0 = lot.doors && lot.doors[0];
      const snId = findNearestSidewalkId(d0 ? d0.x : cxLot, d0 ? d0.y : cyLot);
      const sn = sidewalkNodes[snId];
      if (sn) {
        indoorFrontage.push({ x: sn.x, y: sn.y, lotId: lot.id, prio: 0 });
      }
    }
    if (citySize === "small") {
      for (const fp of indoorFrontage) roamCandidates.push({ x: fp.x, y: fp.y, prio: 0 });
    } else if (indoorFrontage.length > 0) {
      const orderedFront = indoorFrontage.slice().sort((a, b) => a.lotId.localeCompare(b.lotId));
      const pickN = Math.min(4, orderedFront.length);
      for (let i = 0; i < pickN; i++) {
        const fp = orderedFront[Math.floor((i * orderedFront.length) / pickN)];
        roamCandidates.push({ x: fp.x, y: fp.y, prio: 0 });
      }
    }
    // Filter clear of walls and deduplicate within 80px
    const dedupRoam = [];
    for (let i = roamCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(roamRng.next() * (i + 1));
      const tmp = roamCandidates[i];
      roamCandidates[i] = roamCandidates[j];
      roamCandidates[j] = tmp;
    }
    roamCandidates.sort((a, b) => a.prio - b.prio);
    for (const c of roamCandidates) {
      if (hitsAnyWall(c.x, c.y, 18)) continue;
      if (dedupRoam.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 80)) continue;
      dedupRoam.push({ x: c.x, y: c.y, prio: c.prio });
    }
    // Order into a cross-city weaving tour so the free-roamer crosses roads mid-block off-crosswalk
    const freeRoamWaypoints = [];
    if (dedupRoam.length > 0) {
      const cap = citySize === "small" ? Math.min(10, dedupRoam.length) : citySize === "medium" ? Math.min(12, dedupRoam.length) : Math.min(16, dedupRoam.length);
      const pool = dedupRoam.slice();
      const selected = [];
      for (let i = pool.length - 1; i >= 0; i--) {
        if (pool[i].prio === 0 && selected.length < cap) {
          selected.push(pool.splice(i, 1)[0]);
        }
      }
      const midBlocks = pool.filter((p) => p.prio === 1);
      const inters = pool.filter((p) => p.prio !== 1);
      for (const p of midBlocks) {
        if (selected.length >= cap) break;
        selected.push(p);
      }
      for (const p of inters) {
        if (selected.length >= cap) break;
        selected.push(p);
      }
      const remainingTour = selected.slice(1);
      freeRoamWaypoints.push({ x: selected[0].x, y: selected[0].y });
      while (remainingTour.length > 0) {
        const last = freeRoamWaypoints[freeRoamWaypoints.length - 1];
        remainingTour.sort((a, b) => {
          const da = Math.hypot(a.x - last.x, a.y - last.y);
          const db = Math.hypot(b.x - last.x, b.y - last.y);
          const target = lotSize * 1.45;
          return Math.abs(da - target) - Math.abs(db - target);
        });
        const nextWp = remainingTour.shift();
        freeRoamWaypoints.push({ x: nextWp.x, y: nextWp.y });
      }
    }

    // Deterministic closed-loop building circuits covering 100% of indoor buildings
    const baseCopCount = Math.max(0, (TUNING.startingCops || 0) + (isDebug ? 0 : preset.copDelta));
    const circuitCount = Math.max(0, baseCopCount - 2);
    const buildingCircuits = [];
    const indoorTargets = indoorLots.map((lot) => {
      const lr = lot.rect;
      const cxLot = lr ? lr.x + lr.w * 0.5 : spawn.x;
      const cyLot = lr ? lr.y + lr.h * 0.5 : spawn.y;
      const d0 = lot.doors && lot.doors[0];
      const nodeId = findNearestSidewalkId(d0 ? d0.x : cxLot, d0 ? d0.y : cyLot);
      return { lotId: lot.id, nodeId, cx: cxLot, cy: cyLot };
    });

    const swBfsDists = (startId) => {
      const dists = new Int32Array(sidewalkNodes.length);
      dists.fill(-1);
      if (startId < 0 || startId >= sidewalkNodes.length) return dists;
      const q = [startId];
      dists[startId] = 0;
      for (let qi = 0; qi < q.length; qi++) {
        const u = q[qi];
        const du = dists[u] + 1;
        const nbrs = swAdj[u] || [];
        for (let k = 0; k < nbrs.length; k++) {
          const v = nbrs[k];
          if (dists[v] < 0) {
            dists[v] = du;
            q.push(v);
          }
        }
      }
      return dists;
    };

    const swShortestPathSmooth = (startId, goalId, avoidPrev) => {
      if (startId === goalId) return [startId];
      const n = sidewalkNodes.length;
      const bestCost = new Float32Array(n);
      bestCost.fill(Infinity);
      const prev = new Int32Array(n);
      prev.fill(-1);
      bestCost[startId] = 0;
      const queue = [{ id: startId, cost: 0, from: avoidPrev != null ? avoidPrev : -1 }];
      while (queue.length > 0) {
        let bestI = 0;
        for (let i = 1; i < queue.length; i++) {
          if (queue[i].cost < queue[bestI].cost) bestI = i;
        }
        const cur = queue.splice(bestI, 1)[0];
        if (cur.cost > bestCost[cur.id] + 1e-6) continue;
        if (cur.id === goalId) break;
        const nbrs = swAdj[cur.id] || [];
        for (let k = 0; k < nbrs.length; k++) {
          const v = nbrs[k];
          const stepCost = 1 + (v === cur.from ? 1.5 : 0);
          const nc = cur.cost + stepCost;
          if (nc < bestCost[v]) {
            bestCost[v] = nc;
            prev[v] = cur.id;
            queue.push({ id: v, cost: nc, from: cur.id });
          }
        }
      }
      if (prev[goalId] < 0) return [startId, goalId];
      const path = [];
      let cur = goalId;
      let guard = n + 4;
      while (cur >= 0 && guard-- > 0) {
        path.push(cur);
        if (cur === startId) break;
        cur = prev[cur];
      }
      path.reverse();
      return path;
    };

    if (circuitCount > 0 && indoorTargets.length > 0 && sidewalkNodes.length > 0) {
      let groups = [];
      if (circuitCount === 1 || indoorTargets.length <= 1) {
        groups = [indoorTargets];
      } else {
        let mx = 0;
        let my = 0;
        for (const t of indoorTargets) { mx += t.cx; my += t.cy; }
        mx /= indoorTargets.length;
        my /= indoorTargets.length;
        const sortedTargets = indoorTargets.slice().sort((a, b) => {
          const aa = Math.atan2(a.cy - my, a.cx - mx);
          const ab = Math.atan2(b.cy - my, b.cx - mx);
          return aa - ab || a.lotId.localeCompare(b.lotId);
        });
        const effCount = Math.min(circuitCount, sortedTargets.length);
        for (let i = 0; i < effCount; i++) {
          const sIdx = Math.floor((i * sortedTargets.length) / effCount);
          const eIdx = Math.floor(((i + 1) * sortedTargets.length) / effCount);
          if (eIdx > sIdx) groups.push(sortedTargets.slice(sIdx, eIdx));
        }
      }

      for (const group of groups) {
        const uniqueNodes = [];
        const seenNodes = new Set();
        for (const t of group) {
          if (!seenNodes.has(t.nodeId)) {
            seenNodes.add(t.nodeId);
            uniqueNodes.push(t.nodeId);
          }
        }
        uniqueNodes.sort((a, b) => {
          const da = Math.hypot(sidewalkNodes[b].x - spawn.x, sidewalkNodes[b].y - spawn.y);
          const db = Math.hypot(sidewalkNodes[a].x - spawn.x, sidewalkNodes[a].y - spawn.y);
          return da - db;
        });
        const tourNodes = [uniqueNodes.shift()];
        while (uniqueNodes.length > 0) {
          const curId = tourNodes[tourNodes.length - 1];
          const dMap = swBfsDists(curId);
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < uniqueNodes.length; i++) {
            const d = dMap[uniqueNodes[i]];
            const val = d >= 0 ? d : 999999;
            if (val < bestDist) { bestDist = val; bestIdx = i; }
          }
          tourNodes.push(uniqueNodes.splice(bestIdx, 1)[0]);
        }
        const routeNodes = [];
        if (tourNodes.length === 1) {
          const base = tourNodes[0];
          routeNodes.push(base);
          const nbrs = swAdj[base] || [];
          if (nbrs.length > 0) routeNodes.push(nbrs[0]);
        } else {
          let prevStep = -1;
          for (let i = 0; i < tourNodes.length; i++) {
            const a = tourNodes[i];
            const b = tourNodes[(i + 1) % tourNodes.length];
            const seg = swShortestPathSmooth(a, b, prevStep);
            for (let s = 0; s < seg.length; s++) {
              if (s === 0 && routeNodes.length > 0 && routeNodes[routeNodes.length - 1] === seg[0]) continue;
              routeNodes.push(seg[s]);
            }
            if (seg.length >= 2) prevStep = seg[seg.length - 2];
          }
          if (routeNodes.length > 1 && routeNodes[routeNodes.length - 1] === routeNodes[0]) {
            routeNodes.pop();
          }
        }
        buildingCircuits.push({
          routeNodes,
          lotIds: group.map((g) => g.lotId)
        });
      }
    }

    // Place dual-end animated pedestrian signal posts for every selected crosswalk
    const curbOff = roadW / 2 + 7;
    const streetlightsList = props.filter((p) => p.kind === "streetlight");
    const nudgeFromStreetlight = (px, py, dx, dy) => {
      let rx = px;
      let ry = py;
      for (const sl of streetlightsList) {
        if (Math.hypot(rx - sl.x, ry - sl.y) < 12) {
          rx += dx * 14;
          ry += dy * 14;
        }
      }
      return { x: rx, y: ry };
    };
    for (const cw of crosswalks) {
      const sig = interSignals.get(cw.nodeId) || { phase: 0, cycle: 20 };
      const nx = roadCentersX[cw.ix];
      const ny = roadCentersY[cw.iy];
      const ends =
        cw.axis === "h"
          ? [
              { end: "A", ...nudgeFromStreetlight(nx - curbOff, cw.cy, 0, cw.arm === "N" ? -1 : 1), angle: 0 },
              { end: "B", ...nudgeFromStreetlight(nx + curbOff, cw.cy, 0, cw.arm === "N" ? -1 : 1), angle: Math.PI }
            ]
          : [
              { end: "A", ...nudgeFromStreetlight(cw.cx, ny - curbOff, cw.arm === "W" ? -1 : 1, 0), angle: Math.PI / 2 },
              { end: "B", ...nudgeFromStreetlight(cw.cx, ny + curbOff, cw.arm === "W" ? -1 : 1, 0), angle: -Math.PI / 2 }
            ];
      for (const e of ends) {
        props.push({
          kind: "crosswalk_signal",
          crosswalkId: cw.id,
          end: e.end,
          x: e.x,
          y: e.y,
          signalAngle: e.angle,
          signalAxis: cw.axis,
          signalPhase: sig.phase,
          signalCycle: sig.cycle
        });
      }
    }

    // Non-blocking exterior sidewalk street clutter (trash cans, newspaper boxes, fire hydrants)
    const placedClutter = [];
    const walkwayZones = zones.filter((z) => z.kind === "walkway");
    const streetPropObst = props.filter((pr) =>
      pr.kind === "streetlight" || pr.kind === "crosswalk_pole" || pr.kind === "crosswalk_signal" || pr.kind === "bollard" ||
      pr.kind === "bench" || pr.kind === "tree" || pr.kind === "flowerbed" || pr.kind === "fountain" || pr.kind === "statue" ||
      pr.kind === "dumpster" || pr.kind === "wheel_stop" || pr.kind === "yard_gate_post" || pr.kind === "utility_crate"
    );
    const clutterClearOfZones = (px, py) => {
      // Tight intersection curb clearance
      const interClear = roadW / 2 + 16;
      for (let iy = 0; iy < roadCentersY.length; iy++) {
        for (let ix = 0; ix < roadCentersX.length; ix++) {
          if (Math.abs(px - roadCentersX[ix]) < interClear && Math.abs(py - roadCentersY[iy]) < interClear) return false;
        }
      }
      // Selected crosswalk clearance only
      for (let i = 0; i < crosswalks.length; i++) {
        const cr = crosswalks[i].rect;
        if (px >= cr.x - 18 && px <= cr.x + cr.w + 18 && py >= cr.y - 18 && py <= cr.y + cr.h + 18) return false;
      }
      // Two-tile shop walkway clearance
      for (let i = 0; i < walkwayZones.length; i++) {
        const z = walkwayZones[i];
        if (px >= z.x - 14 && px <= z.x + z.w + 14 && py >= z.y - 14 && py <= z.y + z.h + 14) return false;
      }
      // Alley mouth & flank driveway apron clearance
      for (let i = 0; i < alleyZones.length; i++) {
        if (pointInApron(px, py, alleyZones[i], 16)) return false;
      }
      for (let i = 0; i < driveAprons.length; i++) {
        if (pointInApron(px, py, driveAprons[i], 16)) return false;
      }
      // Security panel clearance
      for (let i = 0; i < securityPanels.length; i++) {
        const sp = securityPanels[i];
        if (Math.hypot(px - sp.x, py - sp.y) < 28) return false;
      }
      // Existing street prop clearance
      for (let i = 0; i < streetPropObst.length; i++) {
        const pr = streetPropObst[i];
        const ox = pr.x + (pr.w ? pr.w / 2 : 0);
        const oy = pr.y + (pr.h ? pr.h / 2 : 0);
        if (Math.hypot(px - ox, py - oy) < 34) return false;
      }
      // Spacing between clutter props
      for (let i = 0; i < placedClutter.length; i++) {
        if (Math.hypot(px - placedClutter[i].x, py - placedClutter[i].y) < 72) return false;
      }
      return true;
    };

    const clutterRng = createRng(`${seed}_street_clutter`);
    for (const lot of lots) {
      if (!lot.isIndoor && lot.type !== "park") continue;
      const lr = lot.rect;
      if (!lr) continue;
      const spots = [];
      const curbOff = 10;
      const edgeMargin = Math.max(88, cwWidth + 20);
      const step = 108;
      for (let x = lr.x + edgeMargin; x <= lr.x + lr.w - edgeMargin; x += step) {
        spots.push({ x, y: lr.y + curbOff, facing: -Math.PI / 2 });
        spots.push({ x, y: lr.y + lr.h - curbOff, facing: Math.PI / 2 });
      }
      for (let y = lr.y + edgeMargin; y <= lr.y + lr.h - edgeMargin; y += step) {
        spots.push({ x: lr.x + curbOff, y, facing: Math.PI });
        spots.push({ x: lr.x + lr.w - curbOff, y, facing: 0 });
      }
      shuffleArr(spots);
      let lotPlaced = 0;
      const lotCap = (lr.w > lotSize + 20 || lr.h > lotSize + 20) ? 3 : 2;
      for (const sp of spots) {
        if (lotPlaced >= lotCap) break;
        if (nearAnyDoor(sp.x, sp.y, Math.max(64, pad + 32))) continue;
        if (hitsAnyWall(sp.x, sp.y, 12)) continue;
        if (!clutterClearOfZones(sp.x, sp.y)) continue;
        const r = clutterRng.next();
        const style = r < 0.20 ? "fire_hydrant" : (r < 0.65 ? "trash_can" : "newspaper_box");
        const entry = {
          kind: "street_clutter",
          style,
          x: sp.x,
          y: sp.y,
          facing: sp.facing,
          variant: Math.floor(clutterRng.next() * 3)
        };
        props.push(entry);
        placedClutter.push(entry);
        lotPlaced++;
      }
    }

    // Compute tight activeBounds wrapping all active tiles, perimeter walls, roads, and corner transition lots
    let abMinX = Infinity;
    let abMinY = Infinity;
    let abMaxX = -Infinity;
    let abMaxY = -Infinity;
    const expandBounds = (r) => {
      if (!r) return;
      if (r.shape === "diagonal") {
        const ht = (r.thickness || borderWall) * 0.5;
        abMinX = Math.min(abMinX, r.x1 - ht, r.x2 - ht);
        abMaxX = Math.max(abMaxX, r.x1 + ht, r.x2 + ht);
        abMinY = Math.min(abMinY, r.y1 - ht, r.y2 - ht);
        abMaxY = Math.max(abMaxY, r.y1 + ht, r.y2 + ht);
      } else if (r.x != null && r.y != null && r.w != null && r.h != null) {
        abMinX = Math.min(abMinX, r.x);
        abMinY = Math.min(abMinY, r.y);
        abMaxX = Math.max(abMaxX, r.x + r.w);
        abMaxY = Math.max(abMaxY, r.y + r.h);
      }
    };
    for (const w of walls) {
      if (w.kind === "perimeter") expandBounds(w);
    }
    for (const lot of lots) expandBounds(lot.rect);
    for (const cl of cornerTransitionLots) expandBounds(cl.rect);
    for (const z of zones) {
      if (z.kind === "road" || z.kind === "perimeter_sidewalk") expandBounds(z);
    }
    const activeBounds =
      Number.isFinite(abMinX) && Number.isFinite(abMaxX)
        ? {
            minX: abMinX,
            minY: abMinY,
            maxX: abMaxX,
            maxY: abMaxY,
            width: Math.max(1, abMaxX - abMinX),
            height: Math.max(1, abMaxY - abMinY)
          }
        : { minX: 0, minY: 0, maxX: worldW, maxY: worldH, width: worldW, height: worldH };

    return {
      version: 2,
      seed,
      isDebug,
      debugRowLabels: isDebug ? debugRowLabels : [],
      world: {
        width: worldW,
        height: worldH,
        activeBounds,
        gridCols: cols,
        gridRows: rows,
        citySize,
        cityShape,
        tileCount: targetTiles,
        copDelta: isDebug ? 0 : preset.copDelta,
        cornerStyleMode,
        activeGrid: active,
        roadScale,
        sidewalkScale,
        buildingSize,
        roadWidth: roadW,
        alleyWidth: alleyW,
        lotSize,
        sidewalkWidth: pad,
        crosswalkWidth: cwWidth,
        wallThickness: wt,
        singleDoorWidth: dwSingle,
        doubleDoorWidth: dwDouble,
        borderWall
      },
      lots,
      cornerTransitionLots,
      crosswalks,
      alleyLinks,
      candidateCrosswalkCount: candidateCrosswalks.length + fallbackBlockedCrosswalks.length,
      zones,
      walls,
      props,
      lootSockets,
      cameras: keptCameras,
      securityPanels,
      civilians,
      lockedDoors,
      interiorDoors,
      rooms,
      windows,
      patrolNodes,
      patrolEdges,
      sidewalkNodes,
      sidewalkEdges,
      innerPerimeterLoop,
      freeRoamWaypoints,
      buildingCircuits,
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

  function buildHideoutBlueprint(seedInput, hideoutUpgrades) {
    const { createRng } = window.TF.rng;
    const { TUNING, sanitizeHideoutUpgrades, HIDEOUT_SHED_DEF } = window.TF.config;

    const hu = sanitizeHideoutUpgrades(hideoutUpgrades);
    const seed = String(seedInput == null ? "48219" : seedInput).trim() || "48219";
    const lotSize = TUNING.hideoutLotSize || 440; // 2x2 = 880x880
    const yardW = lotSize * 2;
    const yardH = lotSize * 2;
    const marginX = 88;
    const marginTop = 108;
    const marginBottom = 88;
    const worldW = yardW + marginX * 2; // 1056
    const worldH = yardH + marginTop + marginBottom; // 1076
    const yardX = marginX; // 88
    const yardY = marginTop; // 108
    const cx = yardX + yardW / 2; // 528
    const cy = yardY + yardH / 2; // 548
    const ft = 12;
    const openW = 124;
    const openLeft = cx - openW / 2; // 466
    const openRight = cx + openW / 2; // 590

    const zones = [];
    const walls = [];
    const lots = [];
    const rooms = [];
    const windows = [];
    const props = [];

    // Outer world ground & 2x2 fenced yard
    zones.push({ kind: "hideout_outer", x: 0, y: 0, w: worldW, h: worldH });
    zones.push({ kind: "hideout_ground", x: yardX, y: yardY, w: yardW, h: yardH });

    // Deterministic patchy grass & dirt blotches inside the 880x880 yard
    const patchRng = createRng("hideout_yard_v1");
    const flowerRng = createRng("hideout_flowers_v1");
    const grassPatches = [];
    const patchCount = 48;
    for (let i = 0; i < patchCount; i++) {
      const qx = i % 2;
      const qy = Math.floor(i / 2) % 2;
      const pad = 28;
      const px = i < 40
        ? yardX + pad + (qx * 0.5 + patchRng.range(0, 0.5)) * (yardW - pad * 2)
        : patchRng.range(yardX + pad, yardX + yardW - pad);
      const py = i < 40
        ? yardY + pad + (qy * 0.5 + patchRng.range(0, 0.5)) * (yardH - pad * 2)
        : patchRng.range(yardY + pad, yardY + yardH - pad);

      const roll = patchRng.next();
      let rawKind;
      let rx;
      let ry;
      if (roll < 0.34) {
        rawKind = "dirt";
        rx = patchRng.range(26, 68);
        ry = patchRng.range(18, 46);
      } else if (roll < 0.62) {
        rawKind = "grass_lush";
        rx = patchRng.range(34, 82);
        ry = patchRng.range(24, 58);
      } else {
        rawKind = "grass_dry";
        rx = patchRng.range(28, 70);
        ry = patchRng.range(20, 48);
      }

      const tufts = [];
      const tuftCount = rawKind === "dirt" ? 2 : Math.floor(patchRng.range(3, 6));
      for (let t = 0; t < tuftCount; t++) {
        tufts.push({
          ox: patchRng.range(-rx * 0.65, rx * 0.65),
          oy: patchRng.range(-ry * 0.65, ry * 0.65),
          h: patchRng.range(5, 10)
        });
      }

      const pebbles = [];
      const pebbleCount = rawKind === "dirt" ? Math.floor(patchRng.range(2, 5)) : 1;
      for (let p = 0; p < pebbleCount; p++) {
        pebbles.push({
          ox: patchRng.range(-rx * 0.7, rx * 0.7),
          oy: patchRng.range(-ry * 0.7, ry * 0.7),
          r: patchRng.range(1.2, 2.6)
        });
      }

      const rot = Number(patchRng.range(-0.6, 0.6).toFixed(2));
      const shade = patchRng.next() < 0.5 ? 0 : 1;

      let kind = rawKind;
      let outPebbles = pebbles;
      let flowers = [];

      if (hu.grassLevel === 1) {
        kind = rawKind === "dirt" ? "grass_mid" : "grass_lush";
        outPebbles = [];
      } else if (hu.grassLevel >= 2) {
        kind = "grass_lush";
        outPebbles = [];
        const flowerCount = Math.floor(flowerRng.range(1, 4));
        const flowerColors = ["#f8fafc", "#fef08a", "#fbcfe8"];
        for (let f = 0; f < flowerCount; f++) {
          flowers.push({
            ox: flowerRng.range(-rx * 0.65, rx * 0.65),
            oy: flowerRng.range(-ry * 0.65, ry * 0.65),
            color: flowerColors[Math.floor(flowerRng.next() * flowerColors.length)]
          });
        }
      }

      grassPatches.push({
        x: Math.round(px),
        y: Math.round(py),
        rx: Math.round(rx),
        ry: Math.round(ry),
        rot,
        kind,
        shade,
        tufts,
        pebbles: outPebbles,
        flowers
      });
    }

    // Pathway from top gate opening straight to shelter North door (full exit width)
    zones.push({ kind: "hideout_path", style: hu.pathStyle, x: openLeft, y: 26, w: openW, h: 554, orientation: "v" });

    // Leave to Rob zone at the top fence opening
    const leaveZone = { x: 468, y: 26, w: 120, h: 86 };
    zones.push({ kind: "leave_to_rob", ...leaveZone });

    // Perimeter fence around the 2x2 yard with opening at the top center
    walls.push({ x: yardX, y: yardY - ft / 2, w: openLeft - yardX, h: ft, kind: "yard_fence", orientation: "h" });
    walls.push({ x: openRight, y: yardY - ft / 2, w: yardX + yardW - openRight, h: ft, kind: "yard_fence", orientation: "h" });
    walls.push({ x: yardX, y: yardY + yardH - ft / 2, w: yardW, h: ft, kind: "yard_fence", orientation: "h" });
    walls.push({ x: yardX - ft / 2, y: yardY, w: ft, h: yardH, kind: "yard_fence", orientation: "v" });
    walls.push({ x: yardX + yardW - ft / 2, y: yardY, w: ft, h: yardH, kind: "yard_fence", orientation: "v" });

    // Exit driveway apron containment so player walks cleanly into leaveZone
    walls.push({ x: openLeft - ft, y: 20, w: ft, h: yardY - 20, kind: "yard_fence", orientation: "v" });
    walls.push({ x: openRight, y: 20, w: ft, h: yardY - 20, kind: "yard_fence", orientation: "v" });
    walls.push({ x: openLeft - ft, y: 0, w: openRight - openLeft + ft * 2, h: 20, kind: "perimeter" });

    let shelterType = "tent";
    let shelterWt = 8;
    let shelterInteriorRect;
    let computerPoint;
    let safePoint = null;
    let closetPoint = null;

    if (hu.shelterLevel >= 2) {
      shelterType = "luxury_rv";
      // Architectural slate parking pad beneath the Luxury Coach RV
      zones.push({ kind: "luxury_pad", x: 282, y: 564, w: 460, h: 220 });

      const rvX = 304;
      const rvY = 580;
      const rvW = 416;
      const rvH = 188;
      const rvWt = 12;
      shelterWt = rvWt;
      const rvDoors = [{ side: "N", x: 528, y: rvY, w: 48, variant: "single" }];
      const rvWindows = [
        { side: "N", x: 392, y: rvY, w: 72 },
        { side: "N", x: 644, y: rvY, w: 68 },
        { side: "S", x: 392, y: rvY + rvH, w: 76 },
        { side: "S", x: 528, y: rvY + rvH, w: 68 },
        { side: "S", x: 650, y: rvY + rvH, w: 64 },
        { side: "E", x: rvX + rvW, y: rvY + rvH / 2, w: 128 }
      ];

      const rvWalls = [];
      addBuildingPerimeter(rvWalls, rvX, rvY, rvW, rvH, rvWt, rvDoors, rvWindows, windows, "hideout_rv");
      for (const w of rvWalls) {
        walls.push(w.kind === "building" ? { ...w, kind: "rv_luxury_wall" } : w);
      }

      shelterInteriorRect = {
        x: rvX + rvWt,
        y: rvY + rvWt,
        w: rvW - rvWt * 2,
        h: rvH - rvWt * 2
      };
      zones.push({ kind: "floor", theme: "luxury_rv", ...shelterInteriorRect });

      const rvProbes = [];
      for (const fy of [0.18, 0.5, 0.82]) {
        for (const fx of [0.18, 0.5, 0.82]) {
          rvProbes.push({
            x: shelterInteriorRect.x + shelterInteriorRect.w * fx,
            y: shelterInteriorRect.y + shelterInteriorRect.h * fy
          });
        }
      }
      rooms.push({
        id: "room_rv",
        lotId: "hideout_rv",
        kind: "luxury_rv",
        ...shelterInteriorRect,
        probes: rvProbes
      });

      lots.push({
        id: "hideout_rv",
        gx: 0,
        gy: 0,
        spanW: 1,
        spanH: 1,
        gapMode: null,
        type: "hideout_rv",
        variant: "luxury_rv",
        tier: 2,
        rect: { x: rvX - 16, y: rvY - 16, w: rvW + 32, h: rvH + 32 },
        buildingRect: { x: rvX, y: rvY, w: rvW, h: rvH },
        doors: rvDoors,
        windows: rvWindows,
        isIndoor: true,
        label: "LUXURY COACH RV"
      });

      // Triple-monitor command desk
      walls.push({ x: 320, y: 626, w: 36, h: 92, kind: "counter" });
      props.push({ kind: "rv_luxury_computer", x: 320, y: 626, w: 36, h: 92 });
      computerPoint = { x: 356, y: 672 };

      // Granite galley kitchen
      walls.push({ x: 374, y: 594, w: 96, h: 24, kind: "counter" });
      props.push({ kind: "rv_luxury_kitchen", x: 374, y: 594, w: 96, h: 24 });

      // King master bed
      walls.push({ x: 374, y: 710, w: 98, h: 42, kind: "counter" });
      props.push({ kind: "rv_luxury_bed", x: 374, y: 710, w: 98, h: 42 });

      // Cream leather lounge sofa
      walls.push({ x: 492, y: 722, w: 72, h: 30, kind: "counter" });
      props.push({ kind: "rv_luxury_lounge", x: 492, y: 722, w: 72, h: 30 });

      // Gold-trimmed vault safe
      walls.push({ x: 572, y: 596, w: 38, h: 30, kind: "counter" });
      props.push({ kind: "rv_luxury_safe", x: 572, y: 596, w: 38, h: 30 });
      safePoint = { x: 591, y: 626 };

      // Outfit closet along south-east wall
      walls.push({ x: 578, y: 724, w: 46, h: 28, kind: "counter" });
      props.push({ kind: "rv_closet", x: 578, y: 724, w: 46, h: 28, facing: "N" });
      closetPoint = { x: 601, y: 724 };

      // Panoramic luxury captain's cockpit
      walls.push({ x: 686, y: 604, w: 18, h: 140, kind: "counter" });
      props.push({ kind: "rv_luxury_cab", x: 632, y: 604, w: 72, h: 140 });

      // Exterior coach chassis details & dual porch lights
      props.push({ kind: "rv_luxury_exterior", x: rvX, y: rvY, w: rvW, h: rvH, doorX: 528, doorW: 48 });
      props.push({ kind: "rv_porch_light", x: 494, y: rvY - 4 });
      props.push({ kind: "rv_porch_light", x: 562, y: rvY - 4 });
    } else if (hu.shelterLevel >= 1) {
      shelterType = "rv";
      // Gravel parking pad beneath the RV
      zones.push({ kind: "gravel_pad", x: 342, y: 566, w: 324, h: 176 });

      // Walk-in RV building
      const rvX = 360;
      const rvY = 580;
      const rvW = 288;
      const rvH = 148;
      const rvWt = 12;
      shelterWt = rvWt;
      const rvDoors = [{ side: "N", x: 528, y: rvY, w: 44, variant: "single" }];
      const rvWindows = [
        { side: "N", x: 436, y: rvY, w: 52 },
        { side: "N", x: 594, y: rvY, w: 40 },
        { side: "S", x: 436, y: rvY + rvH, w: 52 },
        { side: "S", x: 594, y: rvY + rvH, w: 40 },
        { side: "E", x: rvX + rvW, y: rvY + rvH / 2, w: 92 }
      ];

      const rvWalls = [];
      addBuildingPerimeter(rvWalls, rvX, rvY, rvW, rvH, rvWt, rvDoors, rvWindows, windows, "hideout_rv");
      for (const w of rvWalls) {
        walls.push(w.kind === "building" ? { ...w, kind: "rv_wall" } : w);
      }

      shelterInteriorRect = {
        x: rvX + rvWt,
        y: rvY + rvWt,
        w: rvW - rvWt * 2,
        h: rvH - rvWt * 2
      };
      zones.push({ kind: "floor", theme: "rv", ...shelterInteriorRect });

      // Pre-register RV room so lighting/room visibility helpers work smoothly
      const rvProbes = [];
      for (const fy of [0.18, 0.5, 0.82]) {
        for (const fx of [0.18, 0.5, 0.82]) {
          rvProbes.push({
            x: shelterInteriorRect.x + shelterInteriorRect.w * fx,
            y: shelterInteriorRect.y + shelterInteriorRect.h * fy
          });
        }
      }
      rooms.push({
        id: "room_rv",
        lotId: "hideout_rv",
        kind: "rv",
        ...shelterInteriorRect,
        probes: rvProbes
      });

      lots.push({
        id: "hideout_rv",
        gx: 0,
        gy: 0,
        spanW: 1,
        spanH: 1,
        gapMode: null,
        type: "hideout_rv",
        variant: "starter_rv",
        tier: 1,
        rect: { x: rvX - 16, y: rvY - 16, w: rvW + 32, h: rvH + 32 },
        buildingRect: { x: rvX, y: rvY, w: rvW, h: rvH },
        doors: rvDoors,
        windows: rvWindows,
        isIndoor: true,
        label: "HIDEOUT RV"
      });

      // RV interior furnishings & computer terminal
      walls.push({ x: 374, y: 622, w: 32, h: 64, kind: "counter" });
      props.push({ kind: "rv_computer", x: 374, y: 622, w: 32, h: 64 });
      computerPoint = { x: 406, y: 654 };

      walls.push({ x: 386, y: 594, w: 68, h: 20, kind: "counter" });
      props.push({ kind: "rv_kitchen", x: 386, y: 594, w: 68, h: 20 });

      walls.push({ x: 462, y: 594, w: 36, h: 22, kind: "counter" });
      props.push({ kind: "rv_closet", x: 462, y: 594, w: 36, h: 22, facing: "S" });
      closetPoint = { x: 480, y: 616 };

      walls.push({ x: 416, y: 694, w: 76, h: 20, kind: "counter" });
      props.push({ kind: "rv_bunk", x: 416, y: 694, w: 76, h: 20 });

      walls.push({ x: 512, y: 686, w: 32, h: 28, kind: "counter" });
      props.push({ kind: "rv_safe", x: 512, y: 686, w: 32, h: 28 });
      safePoint = { x: 528, y: 686 };

      walls.push({ x: 618, y: 602, w: 16, h: 104, kind: "counter" });
      props.push({ kind: "rv_cab", x: 574, y: 598, w: 60, h: 112 });

      // Exterior RV chassis details & porch light
      props.push({ kind: "rv_exterior", x: rvX, y: rvY, w: rvW, h: rvH, doorX: 528, doorW: 44 });
      props.push({ kind: "rv_porch_light", x: 528, y: rvY - 4 });
    } else {
      shelterType = "tent";
      // Compact starter Camp Tent (~half RV size, sleeping bag + laptop, no safe)
      const tentW = 156;
      const tentH = 116;
      const tentWt = 8;
      shelterWt = tentWt;
      const tentX = cx - tentW / 2; // 450
      const tentY = 580;
      const tentDoors = [{ side: "N", x: 528, y: tentY, w: 46, variant: "single" }];

      const tentWalls = [];
      addBuildingPerimeter(tentWalls, tentX, tentY, tentW, tentH, tentWt, tentDoors, [], windows, "hideout_tent");
      for (const w of tentWalls) {
        walls.push(w.kind === "building" ? { ...w, kind: "tent_wall" } : w);
      }

      shelterInteriorRect = {
        x: tentX + tentWt,
        y: tentY + tentWt,
        w: tentW - tentWt * 2,
        h: tentH - tentWt * 2
      };
      zones.push({ kind: "floor", theme: "tent", ...shelterInteriorRect });

      const tentProbes = [];
      for (const fy of [0.18, 0.5, 0.82]) {
        for (const fx of [0.18, 0.5, 0.82]) {
          tentProbes.push({
            x: shelterInteriorRect.x + shelterInteriorRect.w * fx,
            y: shelterInteriorRect.y + shelterInteriorRect.h * fy
          });
        }
      }
      rooms.push({
        id: "room_tent",
        lotId: "hideout_tent",
        kind: "tent",
        ...shelterInteriorRect,
        probes: tentProbes
      });

      lots.push({
        id: "hideout_tent",
        gx: 0,
        gy: 0,
        spanW: 1,
        spanH: 1,
        gapMode: null,
        type: "hideout_tent",
        variant: "starter_tent",
        tier: 1,
        rect: { x: tentX - 16, y: tentY - 16, w: tentW + 32, h: tentH + 32 },
        buildingRect: { x: tentX, y: tentY, w: tentW, h: tentH },
        doors: tentDoors,
        windows: [],
        isIndoor: true,
        label: "CAMP TENT"
      });

      // Tent interior furnishings: sleeping bag (walkable) + laptop crate
      props.push({ kind: "tent_sleeping_bag", x: 468, y: 616, w: 34, h: 64 });

      walls.push({ x: 556, y: 626, w: 34, h: 42, kind: "counter" });
      props.push({ kind: "tent_laptop", x: 556, y: 626, w: 34, h: 42 });
      computerPoint = { x: 556, y: 647 };
      safePoint = null;

      props.push({ kind: "tent_exterior", x: tentX, y: tentY, w: tentW, h: tentH, doorX: 528, doorW: 46 });
      props.push({ kind: "tent_lantern", x: 498, y: tentY - 6 });
    }

    // Optional walk-in Hideout Shed (square with doors on all 4 sides)
    if (hu.shed && hu.shed.owned && hu.shed.placed) {
      const isMetalShed = Boolean(hu.shed.upgrades && hu.shed.upgrades.metal);
      const shedSize = (HIDEOUT_SHED_DEF && HIDEOUT_SHED_DEF.size) || 200;
      const shedWt = (HIDEOUT_SHED_DEF && HIDEOUT_SHED_DEF.wallThickness) || 10;
      const sx = Math.round(hu.shed.x - shedSize / 2);
      const sy = Math.round(hu.shed.y - shedSize / 2);
      const shedDoors = [
        { side: "N", x: sx + shedSize / 2, y: sy, w: 44, variant: "single" },
        { side: "S", x: sx + shedSize / 2, y: sy + shedSize, w: 44, variant: "single" },
        { side: "W", x: sx, y: sy + shedSize / 2, w: 44, variant: "single" },
        { side: "E", x: sx + shedSize, y: sy + shedSize / 2, w: 44, variant: "single" }
      ];

      const shedWalls = [];
      addBuildingPerimeter(shedWalls, sx, sy, shedSize, shedSize, shedWt, shedDoors, [], windows, "hideout_shed");
      for (const w of shedWalls) {
        walls.push(w.kind === "building" ? { ...w, kind: isMetalShed ? "shed_metal_wall" : "shed_wall" } : w);
      }

      const shedInteriorRect = {
        x: sx + shedWt,
        y: sy + shedWt,
        w: shedSize - shedWt * 2,
        h: shedSize - shedWt * 2
      };
      zones.push({ kind: "floor", theme: isMetalShed ? "metal_shed" : "shed", ...shedInteriorRect });

      const shedProbes = [];
      for (const fy of [0.18, 0.5, 0.82]) {
        for (const fx of [0.18, 0.5, 0.82]) {
          shedProbes.push({
            x: shedInteriorRect.x + shedInteriorRect.w * fx,
            y: shedInteriorRect.y + shedInteriorRect.h * fy
          });
        }
      }
      rooms.push({
        id: "room_shed",
        lotId: "hideout_shed",
        kind: isMetalShed ? "metal_shed" : "shed",
        ...shedInteriorRect,
        probes: shedProbes
      });

      lots.push({
        id: "hideout_shed",
        gx: 0,
        gy: 0,
        spanW: 1,
        spanH: 1,
        gapMode: null,
        type: "hideout_shed",
        variant: isMetalShed ? "metal_shed" : "wood_shed",
        tier: isMetalShed ? 2 : 1,
        rect: { x: sx - 16, y: sy - 16, w: shedSize + 32, h: shedSize + 32 },
        buildingRect: { x: sx, y: sy, w: shedSize, h: shedSize },
        doors: shedDoors,
        windows: [],
        isIndoor: true,
        label: isMetalShed ? "METAL SHED" : "SHED"
      });

      props.push({
        kind: isMetalShed ? "shed_metal_exterior" : "shed_exterior",
        x: sx,
        y: sy,
        w: shedSize,
        h: shedSize,
        doorW: 44
      });

      if (hu.shed.upgrades && hu.shed.upgrades.couch) {
        const couchRect = { x: sx + 14, y: sy + 14, w: 60, h: 28 };
        walls.push({ ...couchRect, kind: "counter" });
        props.push({ kind: "shed_couch", ...couchRect });
      }
    }

    // Optional wide-spaced pathway lights (156px clearance for vehicles)
    if (hu.pathLights) {
      for (const ly of [215, 345, 475]) {
        props.push({ kind: "path_lamp", x: openLeft - 16, y: ly });
        props.push({ kind: "path_lamp", x: openRight + 16, y: ly });
      }
    }

    // Yard gate lamps
    props.push({ kind: "gate_lamp", x: openLeft - 6, y: yardY + 4 });
    props.push({ kind: "gate_lamp", x: openRight + 6, y: yardY + 4 });

    const spawn = { x: 528, y: 522 };

    return {
      version: 2,
      seed,
      isDebug: false,
      isHideout: true,
      hideoutUpgrades: hu,
      shelterType,
      grassLevel: hu.grassLevel,
      pathStyle: hu.pathStyle,
      debugRowLabels: [],
      world: {
        width: worldW,
        height: worldH,
        gridCols: 2,
        gridRows: 2,
        roadWidth: 0,
        lotSize,
        sidewalkWidth: 0,
        crosswalkWidth: 0,
        wallThickness: shelterWt,
        singleDoorWidth: 44,
        doubleDoorWidth: 68,
        borderWall: 20
      },
      yardRect: { x: yardX, y: yardY, w: yardW, h: yardH },
      grassPatches,
      shelterInteriorRect,
      rvInteriorRect: shelterInteriorRect,
      computerPoint,
      safePoint,
      closetPoint,
      leaveZone,
      lots,
      zones,
      walls,
      props,
      lootSockets: [],
      cameras: [],
      securityPanels: [],
      civilians: [],
      lockedDoors: [],
      interiorDoors: [],
      rooms,
      windows,
      patrolNodes: [],
      patrolEdges: [],
      sidewalkNodes: [],
      sidewalkEdges: [],
      roadCentersX: [],
      roadCentersY: [],
      spawn,
      fenceZone: null,
      extractZone: null,
      hotCategory: "jewelry",
      hotCategoryName: "Jewelry",
      hotCategoryColor: "#e879f9"
    };
  }

  function exportBlueprint(bp) {
    return {
      version: bp.version,
      seed: bp.seed,
      isDebug: Boolean(bp.isDebug),
      isHideout: Boolean(bp.isHideout),
      world: bp.world,
      hotCategory: bp.hotCategory,
      spawn: bp.spawn,
      fenceZone: bp.fenceZone,
      extractZone: bp.extractZone,
      leaveZone: bp.leaveZone || null,
      lots: bp.lots.map((l) => ({
        id: l.id,
        gx: l.gx,
        gy: l.gy,
        spanW: l.spanW || 1,
        spanH: l.spanH || 1,
        gapMode: l.gapMode || null,
        type: l.type,
        variant: l.variant || "classic",
        tier: l.tier,
        label: l.label,
        doors: l.doors
      })),
      counts: {
        zones: bp.zones.length,
        walls: bp.walls.length,
        lootSockets: bp.lootSockets.length,
        cameras: bp.cameras.length,
        securityPanels: (bp.securityPanels || []).length,
        civilians: (bp.civilians || []).length,
        lockedDoors: (bp.lockedDoors || []).length,
        rooms: (bp.rooms || []).length,
        windows: (bp.windows || []).length,
        patrolNodes: bp.patrolNodes.length,
        patrolEdges: bp.patrolEdges.length
      }
    };
  }

  function buildDebugCityBlueprint(seedInput) {
    return buildCityBlueprint(seedInput, { debug: true });
  }

  window.TF.blueprint = {
    buildCityBlueprint,
    buildDebugCityBlueprint,
    buildHideoutBlueprint,
    exportBlueprint
  };
})();