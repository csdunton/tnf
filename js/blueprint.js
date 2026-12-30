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
    },
    restaurant: {
      floorTheme: "diner",
      tier: 1,
      pickTime: 2.2,
      civRole: "barista_clerk",
      deskStyle: "restaurant",
      mergedLabel: "BISTRO 44",
      walkwayLabel: "CAFÉ ARCADE",
      wildMergedLabel: "GRAND BISTRO",
      wildWalkwayLabel: "BISTRO WALK",
      extremeMergedLabel: "NOCTURNE DINER",
      extremeWalkwayLabel: "DINER PLAZA",
      vaultLoot: [["vintage_champagne", "top_shelf_whiskey", "cash_box"], ["rare_scotch", "vintage_champagne", "house_wine"]],
      extraRoomLoot: [["house_wine", "top_shelf_whiskey", "craft_sixpack"], ["vintage_champagne", "house_wine", "cash_box"]],
      wing1Loot: [["house_wine", "top_shelf_whiskey", "craft_sixpack"]],
      wing2Loot: [["craft_sixpack", "house_wine", "cash_box"], ["house_wine", "top_shelf_whiskey"]],
      deskLoot: "register_cash"
    },
    gas_station: {
      floorTheme: "gas_station",
      tier: 1,
      pickTime: 2.1,
      civRole: "attendant_clerk",
      deskStyle: "gas_station",
      mergedLabel: "APEX FUEL",
      walkwayLabel: "FUEL DEPOT",
      wildMergedLabel: "ROUTE 66 PLAZA",
      wildWalkwayLabel: "ROUTE 66 FUEL",
      extremeMergedLabel: "HIGHWAY MART",
      extremeWalkwayLabel: "APEX STATION",
      vaultLoot: [["craft_sixpack", "house_wine", "top_shelf_whiskey"], ["house_wine", "craft_sixpack", "cash_box"]],
      extraRoomLoot: [["craft_sixpack", "phone_box", "tablet_slate"], ["house_wine", "craft_sixpack", "cash_box"]],
      wing1Loot: [["craft_sixpack", "phone_box", "house_wine"]],
      wing2Loot: [["craft_sixpack", "tablet_slate", "cash_box"], ["house_wine", "craft_sixpack"]],
      deskLoot: "register_cash"
    },
    liquor_store: {
      floorTheme: "liquor",
      tier: 2,
      pickTime: 2.7,
      civRole: "liquor_clerk",
      deskStyle: "liquor",
      mergedLabel: "CELLAR 9",
      walkwayLabel: "VINTAGE WALK",
      wildMergedLabel: "RESERVE CELLAR",
      wildWalkwayLabel: "SPIRITS & WINE",
      extremeMergedLabel: "MIDNIGHT LIQUOR",
      extremeWalkwayLabel: "SPIRITS GALLERY",
      vaultLoot: [["rare_scotch", "vintage_champagne", "top_shelf_whiskey"], ["rare_scotch", "vintage_champagne", "house_wine"]],
      extraRoomLoot: [["top_shelf_whiskey", "vintage_champagne", "house_wine"], ["craft_sixpack", "house_wine", "top_shelf_whiskey"]],
      wing1Loot: [["craft_sixpack", "house_wine", "top_shelf_whiskey"]],
      wing2Loot: [["house_wine", "top_shelf_whiskey", "vintage_champagne"], ["craft_sixpack", "house_wine"]],
      deskLoot: "register_cash"
    }
  };

  function buildCityBlueprint(seedInput, options) {
    const { createRng } = window.TF.rng;
    const cfg = window.TF.config;
    const { TUNING, HOT_CATEGORIES, ITEMS, RARITY_INFO, resolveArchetype } = cfg;

    const isDebug = Boolean(options && options.debug);
    const seed = String(seedInput == null ? "48219" : seedInput).trim() || "48219";
    const rng = createRng(seed);
    const rawTrackedTarget = !isDebug && options && options.trackedTarget ? String(options.trackedTarget).trim() : null;
    const trackedTarget =
      rawTrackedTarget && cfg.isValidKeyArchetype && cfg.isValidKeyArchetype(rawTrackedTarget)
        ? rawTrackedTarget
        : null;
    const trackedTargetParsed = trackedTarget && cfg.parseArchetypeKey ? cfg.parseArchetypeKey(trackedTarget) : null;
    let forcedTargetFp = null;
    let trackedTargetLotId = null;

    const citySize = isDebug ? "medium" : cfg.sanitizeCitySize(options && options.size);
    const cityShape = isDebug ? "grid" : cfg.sanitizeCityShape(options && (options.type || options.shape));
    const preset = cfg.CITY_PRESETS[citySize] || cfg.CITY_PRESETS.medium;
    const cornerStyleMode = cfg.sanitizeCornerStyleMode(
      options && options.cornerStyleMode != null ? options.cornerStyleMode : TUNING.cornerStyleMode
    );

    const freeformWorkspace = preset.gridSize + Math.floor(preset.gridSize / 2);
    let cols = isDebug ? 6 : (cityShape === "freeform" ? freeformWorkspace : preset.gridSize);
    let rows = isDebug ? 49 : (cityShape === "freeform" ? freeformWorkspace : preset.gridSize);
    const targetTiles = isDebug ? cols * rows : preset.tileCount;
    const roadScale = TUNING.roadScale || 1;
    const sidewalkScale = TUNING.sidewalkScale || 1;
    const baseRoadW = TUNING.baseRoadWidth || 144;
    const basePad = TUNING.baseSidewalkPad || 48;
    const buildingSize = TUNING.buildingSize || 448;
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

    const roadX0 = (ix) => borderOffset + ix * (lotSize + roadW);
    const roadX1 = (ix) => roadX0(ix) + roadW;
    const roadY0 = (iy) => borderOffset + iy * (lotSize + roadW);
    const roadY1 = (iy) => roadY0(iy) + roadW;
    const cellX = (gx) => roadX1(gx);
    const cellY = (gy) => roadY1(gy);

    // Build active tile mask (all true for grid/debug, connected N^2 cluster inside wider workspace trimmed to tight bbox for freeform)
    let active = Array.from({ length: rows }, () => Array(cols).fill(cityShape !== "freeform" || isDebug));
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

    function hasEnough2x2(mask, minCount) {
      const used = Array.from({ length: rows }, () => Array(cols).fill(false));
      let found = 0;
      for (let gy = 0; gy + 1 < rows; gy++) {
        for (let gx = 0; gx + 1 < cols; gx++) {
          if (
            mask[gy][gx] && mask[gy][gx + 1] && mask[gy + 1][gx] && mask[gy + 1][gx + 1] &&
            !used[gy][gx] && !used[gy][gx + 1] && !used[gy + 1][gx] && !used[gy + 1][gx + 1]
          ) {
            used[gy][gx] = used[gy][gx + 1] = used[gy + 1][gx] = used[gy + 1][gx + 1] = true;
            found++;
            if (found >= minCount) return true;
          }
        }
      }
      return false;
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
      const wantTwo2x2 = citySize === "large" || citySize === "xl";

      for (let attempt = 0; attempt < 16 && !chosenMask; attempt++) {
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
                let weight = adj === 2 ? 3.2 : adj === 3 ? 2.0 : adj === 1 ? 1.7 : 0.45;
                if (expandsX || expandsY) weight += 1.1;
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
          if (!wantTwo2x2 || hasEnough2x2(mask, 2) || attempt >= 12) {
            chosenMask = mask;
          }
        }
      }

      if (!chosenMask) {
        // Clean deterministic L-stepped fallback verified by BFS
        const fb = Array.from({ length: rows }, () => Array(cols).fill(false));
        const nBase = Math.max(1, preset.gridSize);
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

      // Trim completely empty outer rows & columns so worldW/worldH tightly wrap the occupied freeform footprint
      let minC = cols, maxC = -1, minR = rows, maxR = -1;
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!chosenMask[gy][gx]) continue;
          if (gx < minC) minC = gx;
          if (gx > maxC) maxC = gx;
          if (gy < minR) minR = gy;
          if (gy > maxR) maxR = gy;
        }
      }
      if (maxC >= minC && maxR >= minR) {
        const trimCols = maxC - minC + 1;
        const trimRows = maxR - minR + 1;
        const trimmed = Array.from({ length: trimRows }, () => Array(trimCols).fill(false));
        for (let gy = minR; gy <= maxR; gy++) {
          for (let gx = minC; gx <= maxC; gx++) {
            trimmed[gy - minR][gx - minC] = Boolean(chosenMask[gy][gx]);
          }
        }
        cols = trimCols;
        rows = trimRows;
        active = trimmed;
      }
    }

    const roadGridW = (cols + 1) * roadW + cols * lotSize;
    const roadGridH = (rows + 1) * roadW + rows * lotSize;
    const worldW = borderOffset * 2 + roadGridW;
    const worldH = borderOffset * 2 + roadGridH;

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
    const fuelCanopies = [];
    const vendingMachines = [];
    const parkCanopies = [];
    const elevators = [];
    const towerExtras = {
      stairwells: [],
      fireEscapes: [],
      upperWalls: [],
      upperWindows: [],
      upperRooms: [],
      safes: [],
      searchables: [],
      securityPanels: []
    };
    let heroParkMeta = null;
    let parkJoggerLoop = [];

    // Active road node/edge topology
    const nodeActive = (ix, iy) =>
      isActive(ix - 1, iy - 1) || isActive(ix, iy - 1) || isActive(ix - 1, iy) || isActive(ix, iy);
    const hEdgeStructActive = (ix, iy) => isActive(ix, iy - 1) || isActive(ix, iy);
    const vEdgeStructActive = (ix, iy) => isActive(ix - 1, iy) || isActive(ix, iy);

    // 1. Perimeter sidewalk, road network background, corner transitions, and outer city wall
    if (cityShape !== "freeform" || isDebug) {
      // 4 non-overlapping outer border sidewalk strips (so raised curbs never overlap road planes)
      zones.push({
        kind: "perimeter_sidewalk",
        x: borderWall,
        y: borderWall,
        w: worldW - borderWall * 2,
        h: pad
      });
      zones.push({
        kind: "perimeter_sidewalk",
        x: borderWall,
        y: borderOffset + roadGridH,
        w: worldW - borderWall * 2,
        h: pad
      });
      zones.push({
        kind: "perimeter_sidewalk",
        x: borderWall,
        y: borderOffset,
        w: pad,
        h: roadGridH
      });
      zones.push({
        kind: "perimeter_sidewalk",
        x: borderOffset + roadGridW,
        y: borderOffset,
        w: pad,
        h: roadGridH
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

      // Non-overlapping perimeter sidewalk apron (subtract road zones so raised curbs never overlap roads)
      const roadCutters = zones.filter((z) => z.kind === "road");
      const subtractRectList = (base, cutters) => {
        let parts = [{ x: base.x, y: base.y, w: base.w, h: base.h }];
        for (let ci = 0; ci < cutters.length; ci++) {
          const c = cutters[ci];
          const next = [];
          for (let pi = 0; pi < parts.length; pi++) {
            const r = parts[pi];
            const ix0 = Math.max(r.x, c.x);
            const iy0 = Math.max(r.y, c.y);
            const ix1 = Math.min(r.x + r.w, c.x + c.w);
            const iy1 = Math.min(r.y + r.h, c.y + c.h);
            if (ix1 <= ix0 || iy1 <= iy0) {
              next.push(r);
              continue;
            }
            if (iy0 > r.y) next.push({ x: r.x, y: r.y, w: r.w, h: iy0 - r.y });
            if (iy1 < r.y + r.h) next.push({ x: r.x, y: iy1, w: r.w, h: r.y + r.h - iy1 });
            if (ix0 > r.x) next.push({ x: r.x, y: iy0, w: ix0 - r.x, h: iy1 - iy0 });
            if (ix1 < r.x + r.w) next.push({ x: ix1, y: iy0, w: r.x + r.w - ix1, h: iy1 - iy0 });
          }
          parts = next;
          if (!parts.length) break;
        }
        return parts;
      };
      for (let j = 0; j < nyCells; j++) {
        for (let i = 0; i < nxCells; i++) {
          if (!inside[j][i]) continue;
          const cellRect = {
            x: xs[i],
            y: ys[j],
            w: xs[i + 1] - xs[i],
            h: ys[j + 1] - ys[j]
          };
          const trimmed = subtractRectList(cellRect, roadCutters);
          for (let ti = 0; ti < trimmed.length; ti++) {
            const tr = trimmed[ti];
            if (tr.w > 0.5 && tr.h > 0.5) {
              zones.push({
                kind: "perimeter_sidewalk",
                x: tr.x,
                y: tr.y,
                w: tr.w,
                h: tr.h
              });
            }
          }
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
    const suppressedRoadNodes = new Set();
    function isRoadGraphConnected(blockedSet, suppressedSet = suppressedRoadNodes) {
      const adj = Array.from({ length: totalRoadNodes }, () => []);
      const activeIds = [];
      for (let iy = 0; iy <= rows; iy++) {
        for (let ix = 0; ix <= cols; ix++) {
          const u = nodeIndex(ix, iy);
          if (nodeActive(ix, iy) && !(suppressedSet && suppressedSet.has(u))) activeIds.push(u);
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
          bank: "BANK",
          restaurant: "RESTAURANT",
          gas_station: "GAS STATION",
          liquor_store: "LIQUOR STORE",
          residential_home: "RESIDENTIAL HOME"
        }[t] || t.toUpperCase());

      // Section 1: 1x1 locations (13 rows x 3 variants across gx = 0..2, gy = 0..12)
      const debug1x1Types = [
        "extract_lot",
        "fence_alley",
        "park",
        "atm_plaza",
        "corner_store",
        "electronics",
        "jewelry",
        "pawn_shop",
        "bank",
        "restaurant",
        "gas_station",
        "liquor_store",
        "residential_home"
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

      // Section 2: 2x1 wide locations (18 rows x 3 variants across gx = 0,2,4, gy = 12..29)
      const debugMultiThemes = [
        "atm_plaza",
        "corner_store",
        "electronics",
        "jewelry",
        "pawn_shop",
        "bank",
        "restaurant",
        "gas_station",
        "liquor_store"
      ];
      let curGy = debug1x1Types.length;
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

      // Section 3: 1x2 tall locations (9 bands x 2 rows x 6 variants across gx = 0..5, gy = 30..47)
      const s3Start = curGy;
      debugMultiThemes.forEach((type, idx) => {
        const gy = s3Start + idx * 2;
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

      // Unified cell-edge classifier for modular cell-tile clusters
      function classifyClusterCells(cells, roleMap = null) {
        const keySet = new Set(cells.map((c) => `${c.gx},${c.gy}`));
        return cells.map((c) => {
          const k = `${c.gx},${c.gy}`;
          const out = {
            col: c.gx,
            row: c.gy,
            gx: c.gx,
            gy: c.gy,
            edges: {
              N: keySet.has(`${c.gx},${c.gy - 1}`) ? "internal" : "exterior",
              S: keySet.has(`${c.gx},${c.gy + 1}`) ? "internal" : "exterior",
              W: keySet.has(`${c.gx - 1},${c.gy}`) ? "internal" : "exterior",
              E: keySet.has(`${c.gx + 1},${c.gy}`) ? "internal" : "exterior"
            }
          };
          if (roleMap && roleMap[k]) out.role = roleMap[k];
          else if (c.role) out.role = c.role;
          return out;
        });
      }

      // Tier 3 3-tile L-cluster picker checking both interior road gaps & road graph connectivity
      function pickLCluster(rngSource) {
        const candidates = [];
        for (let gy0 = 0; gy0 + 1 < rows; gy0++) {
          for (let gx0 = 0; gx0 + 1 < cols; gx0++) {
            const defs = [
              {
                missingCorner: "BR",
                clusterShape: "L_NW",
                pivotCell: { gx: gx0, gy: gy0 },
                horizCell: { gx: gx0 + 1, gy: gy0 },
                vertCell: { gx: gx0, gy: gy0 + 1 },
                eH: edgeKey(nodeIndex(gx0 + 1, gy0), nodeIndex(gx0 + 1, gy0 + 1)),
                eV: edgeKey(nodeIndex(gx0, gy0 + 1), nodeIndex(gx0 + 1, gy0 + 1)),
                activeOk: vEdgeStructActive(gx0 + 1, gy0) && hEdgeStructActive(gx0, gy0 + 1)
              },
              {
                missingCorner: "BL",
                clusterShape: "L_NE",
                pivotCell: { gx: gx0 + 1, gy: gy0 },
                horizCell: { gx: gx0, gy: gy0 },
                vertCell: { gx: gx0 + 1, gy: gy0 + 1 },
                eH: edgeKey(nodeIndex(gx0 + 1, gy0), nodeIndex(gx0 + 1, gy0 + 1)),
                eV: edgeKey(nodeIndex(gx0 + 1, gy0 + 1), nodeIndex(gx0 + 2, gy0 + 1)),
                activeOk: vEdgeStructActive(gx0 + 1, gy0) && hEdgeStructActive(gx0 + 1, gy0 + 1)
              },
              {
                missingCorner: "TR",
                clusterShape: "L_SW",
                pivotCell: { gx: gx0, gy: gy0 + 1 },
                horizCell: { gx: gx0 + 1, gy: gy0 + 1 },
                vertCell: { gx: gx0, gy: gy0 },
                eH: edgeKey(nodeIndex(gx0 + 1, gy0 + 1), nodeIndex(gx0 + 1, gy0 + 2)),
                eV: edgeKey(nodeIndex(gx0, gy0 + 1), nodeIndex(gx0 + 1, gy0 + 1)),
                activeOk: vEdgeStructActive(gx0 + 1, gy0 + 1) && hEdgeStructActive(gx0, gy0 + 1)
              },
              {
                missingCorner: "TL",
                clusterShape: "L_SE",
                pivotCell: { gx: gx0 + 1, gy: gy0 + 1 },
                horizCell: { gx: gx0, gy: gy0 + 1 },
                vertCell: { gx: gx0 + 1, gy: gy0 },
                eH: edgeKey(nodeIndex(gx0 + 1, gy0 + 1), nodeIndex(gx0 + 1, gy0 + 2)),
                eV: edgeKey(nodeIndex(gx0 + 1, gy0 + 1), nodeIndex(gx0 + 2, gy0 + 1)),
                activeOk: vEdgeStructActive(gx0 + 1, gy0 + 1) && hEdgeStructActive(gx0 + 1, gy0 + 1)
              }
            ];
            for (const d of defs) {
              if (!d.activeOk) continue;
              const cells = [d.pivotCell, d.horizCell, d.vertCell];
              if (cells.some((c) => occupied[c.gy][c.gx])) continue;
              if (blockedEdges.has(d.eH) || blockedEdges.has(d.eV)) continue;
              const nextBlocked = new Set(blockedEdges);
              nextBlocked.add(d.eH);
              nextBlocked.add(d.eV);
              if (isRoadGraphConnected(nextBlocked)) {
                candidates.push({
                  gx: gx0,
                  gy: gy0,
                  missingCorner: d.missingCorner,
                  clusterShape: d.clusterShape,
                  pivotCell: d.pivotCell,
                  horizCell: d.horizCell,
                  vertCell: d.vertCell,
                  edges: [d.eH, d.eV],
                  cells
                });
              }
            }
          }
        }
        if (!candidates.length) return null;
        return rngSource.pick(candidates);
      }

      function placeLCluster(rngSource) {
        const chosen = pickLCluster(rngSource);
        if (!chosen) return false;
        for (const c of chosen.cells) occupied[c.gy][c.gx] = true;
        for (const e of chosen.edges) blockedEdges.add(e);
        const roleMap = {
          [`${chosen.pivotCell.gx},${chosen.pivotCell.gy}`]: "entry",
          [`${chosen.horizCell.gx},${chosen.horizCell.gy}`]: "main_floor",
          [`${chosen.vertCell.gx},${chosen.vertCell.gy}`]: "vault_backroom"
        };
        footprints.push({
          gx: chosen.gx,
          gy: chosen.gy,
          spanW: 2,
          spanH: 2,
          tileCount: 3,
          clusterShape: chosen.clusterShape,
          missingCorner: chosen.missingCorner,
          pivotCell: chosen.pivotCell,
          horizCell: chosen.horizCell,
          vertCell: chosen.vertCell,
          gapMode: "merged",
          cells: classifyClusterCells(chosen.cells, roleMap),
          fixedType: null,
          type: null
        });
        return true;
      }

      function placeMultiTile(orientation, gapMode) {
        const chosen = pickPair(orientation);
        if (!chosen) return false;
        for (const c of chosen.cells) occupied[c.gy][c.gx] = true;
        blockedEdges.add(chosen.edge);
        const clusterShape = chosen.spanW === 2 ? "2x1" : "1x2";
        footprints.push({
          gx: chosen.gx,
          gy: chosen.gy,
          spanW: chosen.spanW,
          spanH: chosen.spanH,
          tileCount: 2,
          clusterShape,
          missingCorner: null,
          gapMode,
          cells: classifyClusterCells(chosen.cells),
          fixedType: null,
          type: null
        });
        return true;
      }

      // Optional/Guaranteed 2x2 Hero Park (small: 0, medium: ~60%, large/xl: 1)
      function pickHeroPark2x2(rngSource) {
        const candidates = [];
        let sumGx = 0, sumGy = 0, activeCnt = 0;
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            if (isActive(gx, gy)) { sumGx += gx; sumGy += gy; activeCnt++; }
          }
        }
        const cGx = activeCnt ? sumGx / activeCnt : (cols - 1) * 0.5;
        const cGy = activeCnt ? sumGy / activeCnt : (rows - 1) * 0.5;
        const maxR = Math.max(1, Math.hypot(cols * 0.5, rows * 0.5));
        for (let gy0 = 0; gy0 + 1 < rows; gy0++) {
          for (let gx0 = 0; gx0 + 1 < cols; gx0++) {
            const cells = [
              { gx: gx0, gy: gy0 },
              { gx: gx0 + 1, gy: gy0 },
              { gx: gx0, gy: gy0 + 1 },
              { gx: gx0 + 1, gy: gy0 + 1 }
            ];
            if (cells.some((c) => occupied[c.gy][c.gx])) continue;
            const centerNode = nodeIndex(gx0 + 1, gy0 + 1);
            const edges = [
              edgeKey(nodeIndex(gx0 + 1, gy0), centerNode),
              edgeKey(centerNode, nodeIndex(gx0 + 1, gy0 + 2)),
              edgeKey(nodeIndex(gx0, gy0 + 1), centerNode),
              edgeKey(centerNode, nodeIndex(gx0 + 2, gy0 + 1))
            ];
            if (edges.some((e) => blockedEdges.has(e))) continue;
            const nextBlocked = new Set(blockedEdges);
            for (const e of edges) nextBlocked.add(e);
            const nextSuppressed = new Set(suppressedRoadNodes);
            nextSuppressed.add(centerNode);
            if (!isRoadGraphConnected(nextBlocked, nextSuppressed)) continue;
            const fpCx = gx0 + 0.5;
            const fpCy = gy0 + 0.5;
            const dNorm = Math.hypot(fpCx - cGx, fpCy - cGy) / maxR;
            // Prefer mid-ring blocks so Downtown Core keeps room for Bank / L-clusters / future Pass B towers
            const midBias = Math.abs(dNorm - 0.52);
            candidates.push({ gx: gx0, gy: gy0, cells, edges, centerNode, midBias });
          }
        }
        if (!candidates.length) return null;
        candidates.sort((a, b) => a.midBias - b.midBias);
        const topK = candidates.slice(0, Math.min(4, candidates.length));
        return rngSource.pick(topK);
      }

      if (citySize !== "small") {
        const heroParkRng = createRng(`${seed}_heropark_${citySize}_${cityShape}`);
        const shouldPlaceHeroPark = citySize === "medium" ? heroParkRng.next() < 0.60 : true;
        if (shouldPlaceHeroPark) {
          const chosenPark = pickHeroPark2x2(heroParkRng);
          if (chosenPark) {
            for (const c of chosenPark.cells) occupied[c.gy][c.gx] = true;
            for (const e of chosenPark.edges) blockedEdges.add(e);
            suppressedRoadNodes.add(chosenPark.centerNode);
            footprints.push({
              gx: chosenPark.gx,
              gy: chosenPark.gy,
              spanW: 2,
              spanH: 2,
              tileCount: 4,
              clusterShape: "2x2_park",
              missingCorner: null,
              gapMode: "park",
              cells: classifyClusterCells(chosenPark.cells),
              fixedType: "park",
              type: "park",
              isHeroPark: true,
              district: "park"
            });
          }
        }
      }

      // M4 Pass B: 2x2 ~6-story Hero Towers (small: 0, medium: 0, large: 1, xl: 1-2)
      function pickHeroTower2x2(rngSource) {
        const candidates = [];
        let sumGx = 0, sumGy = 0, activeCnt = 0;
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            if (isActive(gx, gy)) { sumGx += gx; sumGy += gy; activeCnt++; }
          }
        }
        const cGx = activeCnt ? sumGx / activeCnt : (cols - 1) * 0.5;
        const cGy = activeCnt ? sumGy / activeCnt : (rows - 1) * 0.5;
        const maxR = Math.max(1, Math.hypot(cols * 0.5, rows * 0.5));
        for (let gy0 = 0; gy0 + 1 < rows; gy0++) {
          for (let gx0 = 0; gx0 + 1 < cols; gx0++) {
            const cells = [
              { gx: gx0, gy: gy0 },
              { gx: gx0 + 1, gy: gy0 },
              { gx: gx0, gy: gy0 + 1 },
              { gx: gx0 + 1, gy: gy0 + 1 }
            ];
            if (cells.some((c) => occupied[c.gy][c.gx])) continue;
            const centerNode = nodeIndex(gx0 + 1, gy0 + 1);
            const edges = [
              edgeKey(nodeIndex(gx0 + 1, gy0), centerNode),
              edgeKey(centerNode, nodeIndex(gx0 + 1, gy0 + 2)),
              edgeKey(nodeIndex(gx0, gy0 + 1), centerNode),
              edgeKey(centerNode, nodeIndex(gx0 + 2, gy0 + 1))
            ];
            if (edges.some((e) => blockedEdges.has(e))) continue;
            const nextBlocked = new Set(blockedEdges);
            for (const e of edges) nextBlocked.add(e);
            const nextSuppressed = new Set(suppressedRoadNodes);
            nextSuppressed.add(centerNode);
            if (!isRoadGraphConnected(nextBlocked, nextSuppressed)) continue;
            const fpCx = gx0 + 0.5;
            const fpCy = gy0 + 0.5;
            const dNorm = Math.hypot(fpCx - cGx, fpCy - cGy) / maxR;
            candidates.push({ gx: gx0, gy: gy0, cells, edges, centerNode, dNorm });
          }
        }
        if (!candidates.length) return null;
        candidates.sort((a, b) => a.dNorm - b.dNorm);
        const topK = candidates.slice(0, Math.min(3, candidates.length));
        return rngSource.pick(topK);
      }

      if (citySize === "large" || citySize === "xl") {
        const heroTowerRng = createRng(`${seed}_herotower_${citySize}_${cityShape}`);
        const towerTarget = citySize === "xl" ? 2 : 1;
        const towerTypes = ["bank", "jewelry", "electronics"];
        const usedTypes = new Set();
        for (let ti = 0; ti < towerTarget; ti++) {
          const chosenTower = pickHeroTower2x2(heroTowerRng);
          if (!chosenTower) break;
          for (const c of chosenTower.cells) occupied[c.gy][c.gx] = true;
          for (const e of chosenTower.edges) blockedEdges.add(e);
          suppressedRoadNodes.add(chosenTower.centerNode);
          let tType = null;
          if (
            ti === 0 &&
            trackedTargetParsed &&
            trackedTargetParsed.tier === 4 &&
            towerTypes.includes(trackedTargetParsed.type)
          ) {
            tType = trackedTargetParsed.type;
          } else {
            const avail = towerTypes.filter((tt) => !usedTypes.has(tt));
            tType = heroTowerRng.pick(avail.length ? avail : towerTypes);
          }
          usedTypes.add(tType);
          const fpTower = {
            gx: chosenTower.gx,
            gy: chosenTower.gy,
            spanW: 2,
            spanH: 2,
            tileCount: 4,
            clusterShape: "2x2_tower",
            missingCorner: null,
            gapMode: "tower",
            cells: classifyClusterCells(chosenTower.cells),
            fixedType: tType,
            type: tType,
            fixedTier: 4,
            isHeroTower: true,
            district: "downtown"
          };
          if (
            trackedTargetParsed &&
            trackedTargetParsed.tier === 4 &&
            trackedTargetParsed.type === tType &&
            !forcedTargetFp
          ) {
            fpTower.isTrackedTarget = true;
            forcedTargetFp = fpTower;
          }
          footprints.push(fpTower);
        }
      }

      // Tier 3 3-tile L-clusters placed first using a dedicated deterministic RNG
      const lClusterRng = createRng(`${seed}_lcluster_${citySize}_${cityShape}`);
      const lClusterTarget = preset.lClusterTarget != null ? preset.lClusterTarget : 1;
      for (let li = 0; li < lClusterTarget; li++) {
        if (!placeLCluster(lClusterRng)) break;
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
        // Medium (and baseline for Large/XL): guarantee at least one 2x1 wide, one 1x2 tall, one walkway, one merged, and one 96-unit alley pair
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

        // Optional Pair 4: extra alley pair on large/xl maps only (keeps medium maps roomy enough for residential neighborhoods)
        if ((preset.multiTileMode === "large" || preset.multiTileMode === "xl") && alleyRng.next() < alleyPairChance) {
          const fourthOrient = alleyRng.next() < 0.5 ? "h" : "v";
          if (!placeMultiTile(fourthOrient, "alley")) {
            placeMultiTile(fourthOrient === "h" ? "v" : "h", "alley");
          }
        }

        // Large/XL preset: extra 2x1 / 1x2 buildings
        if (preset.multiTileMode === "large" || preset.multiTileMode === "xl") {
          const extraMultiRng = createRng(`${seed}_extra_multi_${citySize}`);
          const gapModes = ["walkway", "merged", "alley"];
          const extraPairsTarget = preset.multiTileMode === "xl" ? 6 : 2;
          const minRemainingSingles = preset.multiTileMode === "xl" ? 18 : 7;
          const countFreeCells = () => {
            let free = 0;
            for (let gy = 0; gy < rows; gy++) {
              for (let gx = 0; gx < cols; gx++) {
                if (isActive(gx, gy) && !occupied[gy][gx]) free++;
              }
            }
            return free;
          };
          for (let ex = 0; ex < extraPairsTarget; ex++) {
            if (countFreeCells() - 2 < minRemainingSingles) break;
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
            tileCount: 1,
            clusterShape: "1x1",
            missingCorner: null,
            gapMode: null,
            cells: classifyClusterCells([{ gx, gy }]),
            fixedType: null,
            type: null
          });
        }
      }
    }

    // Mark suppressed interior nodes (e.g. inside 2x2 Hero Park) inactive so patrol graph stays single-component
    for (const supId of suppressedRoadNodes) {
      if (patrolNodes[supId]) patrolNodes[supId].kind = "inactive";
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
      // Three-district gradient assignment (small preserves tight single-core layout)
      const PREFERRED_DISTRICT = {
        bank: "downtown",
        jewelry: "downtown",
        electronics: "downtown",
        atm_plaza: "downtown",
        gas_station: "commercial",
        liquor_store: "commercial",
        restaurant: "commercial",
        corner_store: "commercial",
        pawn_shop: "commercial",
        residential_home: "residential",
        park: "park"
      };
      let actSumX = 0, actSumY = 0, actCnt = 0;
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (isActive(gx, gy)) { actSumX += gx; actSumY += gy; actCnt++; }
        }
      }
      const gridCx = actCnt ? actSumX / actCnt : (cols - 1) * 0.5;
      const gridCy = actCnt ? actSumY / actCnt : (rows - 1) * 0.5;
      let maxGridR = 1;
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!isActive(gx, gy)) continue;
          const r = Math.hypot(gx - gridCx, gy - gridCy);
          if (r > maxGridR) maxGridR = r;
        }
      }
      const dtCut = citySize === "medium" ? 0.44 : citySize === "large" ? 0.42 : 0.40;
      const commCut = citySize === "medium" ? 0.74 : citySize === "large" ? 0.72 : 0.70;
      for (const fp of footprints) {
        if (fp.isHeroPark) {
          fp.district = "park";
          continue;
        }
        if (fp.isHeroTower) {
          fp.district = "downtown";
          continue;
        }
        const cells = fp.cells || [{ gx: fp.gx, gy: fp.gy }];
        let fx = 0, fy = 0;
        for (const c of cells) { fx += c.gx; fy += c.gy; }
        fx /= cells.length;
        fy /= cells.length;
        const dNorm = Math.hypot(fx - gridCx, fy - gridCy) / maxGridR;
        if (citySize === "small") {
          fp.district = (fp.fixedType === "bank" || (fp.tileCount || cells.length) >= 3) ? "downtown" : "commercial";
        } else if (dNorm <= dtCut) {
          fp.district = "downtown";
        } else if (dNorm <= commCut) {
          fp.district = "commercial";
        } else {
          fp.district = "residential";
        }
      }

      const targetMatchesFp = (fp, ttType, ttTier) => {
        const tc = fp.tileCount || (fp.cells && fp.cells.length) || 1;
        if (ttType === "residential_home") return ttTier === 1 && tc === 1;
        if (ttType === "liquor_store") return ttTier === 2 && (tc === 2 || tc === 1);
        if (ttType === "gas_station") {
          if (ttTier === 2) return tc === 2 && fp.gapMode !== "alley";
          if (ttTier === 1) return tc === 1;
          return false;
        }
        if (ttTier === 3) return tc >= 3;
        if (ttTier === 2) return tc === 2;
        if (ttTier === 1) return tc === 1;
        return false;
      };

      const preTargetCands = trackedTargetParsed
        ? footprints.filter((fp) => fp.fixedType === null && targetMatchesFp(fp, trackedTargetParsed.type, trackedTargetParsed.tier))
        : [];

      // Assign Bank to one of the top 3 non-fixed footprints farthest from Extract (prefer downtown on medium+)
      let bankCandidates = footprints
        .filter((fp) => fp.fixedType === null)
        .map((fp) => ({
          fp,
          dist: Math.min(...fp.cells.map((c) => Math.abs(c.gx - extractCoord.gx) + Math.abs(c.gy - extractCoord.gy)))
        }))
        .sort((a, b) => b.dist - a.dist);

      if (citySize !== "small") {
        const dtBanks = bankCandidates.filter((c) => c.fp.district === "downtown" && (c.fp.tileCount || 1) >= 2);
        if (dtBanks.length > 0 && !(trackedTargetParsed && trackedTargetParsed.type === "bank")) {
          bankCandidates = dtBanks;
        }
      }

      if (trackedTargetParsed && trackedTargetParsed.type === "bank" && preTargetCands.length > 0) {
        const matchingBank = bankCandidates.filter((c) => targetMatchesFp(c.fp, "bank", trackedTargetParsed.tier));
        const dtMatchingBank = matchingBank.filter((c) => c.fp.district === "downtown");
        if (dtMatchingBank.length > 0) bankCandidates = dtMatchingBank;
        else if (matchingBank.length > 0) bankCandidates = matchingBank;
      } else if (trackedTargetParsed && trackedTargetParsed.type !== "bank" && preTargetCands.length === 1) {
        const reserved = preTargetCands[0];
        const filtered = bankCandidates.filter((c) => c.fp !== reserved);
        if (filtered.length > 0) bankCandidates = filtered;
      }

      if (bankCandidates.length > 0) {
        const bankPick = rng.pick(bankCandidates.slice(0, 3)).fp;
        bankPick.fixedType = "bank";
        bankPick.type = "bank";
        if (trackedTargetParsed && trackedTargetParsed.type === "bank" && targetMatchesFp(bankPick, "bank", trackedTargetParsed.tier)) {
          bankPick.isTrackedTarget = true;
          forcedTargetFp = bankPick;
        }
      }

      // Deterministic District-Aware Tracked Target lot guarantee for non-bank types
      if (trackedTargetParsed && trackedTargetParsed.type !== "bank" && !forcedTargetFp) {
        const ttRng = createRng(`${seed}_tracked_${trackedTarget}`);
        const prefDist = PREFERRED_DISTRICT[trackedTargetParsed.type] || null;
        let ttCands = footprints.filter(
          (fp) => fp.fixedType === null && targetMatchesFp(fp, trackedTargetParsed.type, trackedTargetParsed.tier)
        );
        if (ttCands.length === 0 && trackedTargetParsed.type === "liquor_store") {
          ttCands = footprints.filter((fp) => fp.fixedType === null && (fp.tileCount || fp.cells.length || 1) === 1);
        }
        if (prefDist && ttCands.length > 0) {
          const prefCands = ttCands.filter((fp) => fp.district === prefDist);
          if (prefCands.length > 0) ttCands = prefCands;
        }
        if (ttCands.length > 0) {
          const ttPick = ttRng.pick(ttCands);
          ttPick.fixedType = trackedTargetParsed.type;
          ttPick.type = trackedTargetParsed.type;
          ttPick.isTrackedTarget = true;
          forcedTargetFp = ttPick;
        }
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

      // Strict no-orthogonally-adjacent same-type solver (seeded backtracking) with soft residential neighborhood clustering
      const lClusterDomain = ["electronics", "jewelry", "pawn_shop", "corner_store", "atm_plaza", "restaurant", "liquor_store"];
      const multiDomain = ["electronics", "jewelry", "pawn_shop", "corner_store", "atm_plaza", "restaurant", "gas_station", "liquor_store"];
      const multiAlleyDomain = ["electronics", "jewelry", "pawn_shop", "corner_store", "atm_plaza", "restaurant", "liquor_store"];
      const singleDomain = ["corner_store", "electronics", "jewelry", "pawn_shop", "atm_plaza", "park", "restaurant", "gas_station", "liquor_store", "residential_home"];
      const singleUnassignedList = footprints.filter((f) => f.fixedType === null && (f.tileCount || f.cells.length || 1) === 1);
      const singleUnassignedCount = singleUnassignedList.length;
      let hasAdjSingles = false;
      for (let si = 0; si < singleUnassignedList.length && !hasAdjSingles; si++) {
        for (let sj = si + 1; sj < singleUnassignedList.length; sj++) {
          for (const a of singleUnassignedList[si].cells) {
            for (const b of singleUnassignedList[sj].cells) {
              if (Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) === 1) {
                hasAdjSingles = true;
                break;
              }
            }
            if (hasAdjSingles) break;
          }
          if (hasAdjSingles) break;
        }
      }
      const resQuota = citySize === "small"
        ? (hasAdjSingles ? Math.min(2, singleUnassignedCount) : Math.min(1, singleUnassignedCount))
        : citySize === "xl"
        ? Math.min(12, Math.max(8, Math.floor(singleUnassignedCount * 0.48)))
        : citySize === "large"
        ? Math.min(5, Math.max(3, Math.floor(singleUnassignedCount * 0.52)))
        : Math.min(3, Math.max(2, Math.floor(singleUnassignedCount * 0.55)));
      const qVal = citySize === "small" ? 1 : citySize === "xl" ? 6 : citySize === "large" ? 3 : 2;
      const quotas = { corner_store: qVal, electronics: qVal, jewelry: qVal, pawn_shop: qVal, atm_plaza: qVal, park: qVal, restaurant: qVal, gas_station: qVal, liquor_store: qVal, residential_home: resQuota };
      const used = { corner_store: 0, electronics: 0, jewelry: 0, pawn_shop: 0, atm_plaza: 0, park: 0, restaurant: 0, gas_station: 0, liquor_store: 0, residential_home: 0 };

      const multiUnassigned = [];
      const singleUnassigned = [];
      for (let i = 0; i < footprints.length; i++) {
        if (footprints[i].fixedType !== null) continue;
        const tc = footprints[i].tileCount || footprints[i].cells.length || 1;
        if (tc > 1) multiUnassigned.push(i);
        else singleUnassigned.push(i);
      }
      multiUnassigned.sort((a, b) => {
        const ma = (footprints[a].tileCount || footprints[a].cells.length || 1);
        const mb = (footprints[b].tileCount || footprints[b].cells.length || 1);
        if (mb !== ma) return mb - ma;
        return fpAdj[b].length - fpAdj[a].length;
      });
      // Seeded BFS order across 1x1 unassigned tiles so consecutive single tiles are orthogonally adjacent for natural neighborhoods
      const singleSet = new Set(singleUnassigned);
      const countSingleNbrs = (fi) => fpAdj[fi].reduce((acc, ni) => acc + (singleSet.has(ni) ? 1 : 0), 0);
      const orderedSingles = [];
      const visitedSingle = new Set();
      while (orderedSingles.length < singleUnassigned.length) {
        const remaining = singleUnassigned.filter((fi) => !visitedSingle.has(fi));
        if (!remaining.length) break;
        remaining.sort((a, b) => countSingleNbrs(b) - countSingleNbrs(a));
        const maxNbr = countSingleNbrs(remaining[0]);
        const seedPool = remaining.filter((fi) => countSingleNbrs(fi) === maxNbr);
        const startFi = rng.pick(seedPool);
        const q = [startFi];
        visitedSingle.add(startFi);
        while (q.length) {
          const cur = q.shift();
          orderedSingles.push(cur);
          const nbrs = rng.shuffle(fpAdj[cur].filter((ni) => singleSet.has(ni) && !visitedSingle.has(ni)));
          for (const ni of nbrs) {
            visitedSingle.add(ni);
            q.push(ni);
          }
        }
      }
      const unassigned = [...multiUnassigned, ...orderedSingles];

      function solve(idx) {
        if (idx >= unassigned.length) return true;
        const fi = unassigned[idx];
        const fp = footprints[fi];
        const tc = fp.tileCount || fp.cells.length || 1;
        const domain = tc >= 3 ? lClusterDomain : tc === 2 ? (fp.gapMode === "alley" ? multiAlleyDomain : multiDomain) : singleDomain;

        const blocked = new Set();
        let resAdj = 0;
        let hasSingleNeighbor = false;
        for (const ni of fpAdj[fi]) {
          const nf = footprints[ni];
          if (nf.type) {
            blocked.add(nf.type);
            if (nf.type === "residential_home") resAdj++;
          }
          if ((nf.tileCount || nf.cells.length || 1) === 1 && nf.fixedType === null) {
            hasSingleNeighbor = true;
          }
        }

        const valid = domain.filter((t) => resolveArchetype(t, 1).allowSameTypeAdjacency || !blocked.has(t));
        if (!valid.length) return false;

        const shuffled = rng.shuffle(valid);
        const needRes = tc === 1 && used.residential_home < quotas.residential_home;
        const resFull = used.residential_home >= quotas.residential_home;
        const fpDistrict = fp.district || "commercial";
        const useDistrictBias = citySize !== "small";
        const distScore = (t) => {
          if (!useDistrictBias) return 0;
          if (fpDistrict === "residential") return t === "residential_home" ? 0 : 2;
          if (fpDistrict === "downtown") return (t === "electronics" || t === "jewelry" || t === "atm_plaza") ? 0 : 1;
          return (t === "gas_station" || t === "liquor_store" || t === "restaurant" || t === "corner_store" || t === "pawn_shop") ? 0 : 1;
        };
        shuffled.sort((a, b) => {
          if (needRes && (!useDistrictBias || fpDistrict === "residential")) {
            const aRes = a === "residential_home";
            const bRes = b === "residential_home";
            if (aRes !== bRes) return aRes ? -1 : 1;
          }
          if (resFull) {
            const aRes = a === "residential_home";
            const bRes = b === "residential_home";
            if (aRes !== bRes) return aRes ? 1 : -1;
          }
          if (useDistrictBias) {
            const da = distScore(a);
            const db = distScore(b);
            if (da !== db) return da - db;
          }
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
          const tc = fp.tileCount || fp.cells.length || 1;
          const pool = tc >= 3 ? lClusterDomain : tc === 2 ? (fp.gapMode === "alley" ? multiAlleyDomain : multiDomain) : singleDomain;
          fp.type = pool.find((t) => resolveArchetype(t, 1).allowSameTypeAdjacency || !blocked.has(t)) || "corner_store";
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
      if (opts && opts.surfaceY != null) sock.surfaceY = opts.surfaceY;
      if (opts && opts.alarmed != null) sock.alarmed = Boolean(opts.alarmed);
      lootSockets.push(sock);
    };

    const addCam = (lotId, x, y, baseAngle, sweep = 0.9, range = 180, opts = null) => {
      const mode = (opts && opts.mode) || "sweep";
      const style = (opts && opts.style) || (mode === "spin" ? "dome" : "standard");
      const halfAngle = (opts && opts.halfAngle) || (style === "wide" ? 0.54 : style === "long" ? 0.23 : style === "dome" ? 0.4 : style === "fixed" ? 0.38 : 0.34);
      const speed = opts && opts.speed != null ? opts.speed : rng.range(0.75, 1.1);
      const camObj = { id: `c_${camId++}`, lotId, x, y, baseAngle, sweep, range, speed, mode, style, halfAngle };
      if (opts && opts.isExterior) camObj.isExterior = true;
      if (opts && opts.mountY != null) camObj.mountY = opts.mountY;
      cameras.push(camObj);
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

    const addLockedDoor = (lotId, x, y, w, h, orientation = "h", pickTime = 2.4, label = "Back Door", variant = "single", isExterior = true, style = null) => {
      const entry = {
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
      };
      if (style) entry.style = style;
      lockedDoors.push(entry);
    };

    const addPartitionWithLockedDoor = (lotId, bx, bw, wallT, partY, partH, doorCenterX, doorW, pickTime, label, variant = "single", style = null) => {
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
      addLockedDoor(lotId, gapStart, partY, doorW, partH, "h", pickTime, label, variant, false, style);
    };

    const addVerticalPartitionWithLockedDoor = (lotId, by, bh, wallT, partX, partW, doorCenterY, doorH, pickTime, label, variant = "single", style = null) => {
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
      addLockedDoor(lotId, partX, gapStart, partW, doorH, "v", pickTime, label, variant, false, style);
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

    const addGasStationForecourt = (lotId, lx, ly, totalW, totalH, bx, by, bw, bh, isTier2, isTall, variantIdx = 0) => {
      const brands = [
        { name: "ROUTE 66 FUEL", accentHex: "#ef4444", colorNum: 0xef4444 },
        { name: "APEX FUEL", accentHex: "#f59e0b", colorNum: 0xf59e0b },
        { name: "METRO FUEL", accentHex: "#14b8a6", colorNum: 0x14b8a6 }
      ];
      const brand = brands[(variantIdx + (lotId.charCodeAt(lotId.length - 1) || 0)) % brands.length];

      const fcX = lx + 32;
      const fcY = by + bh + 28;
      const fcW = totalW - 64;
      const fcH = Math.max(120, ly + totalH - 16 - fcY);
      zones.push({ kind: "gas_forecourt", x: fcX, y: fcY, w: fcW, h: fcH, lotId });

      const islandW = 84;
      const islandH = 24;
      let canopyX, canopyY, canopyW, canopyH, cols, rows;
      const pumpCenters = [];
      const colCoords = [];

      if (isTier2 && isTall) {
        // Tier 2 1x2 tall: 4 islands (2 rows x 2 cols) in South half forecourt
        canopyW = 420;
        canopyH = 360;
        canopyX = lx + Math.round((totalW - canopyW) / 2);
        canopyY = ly + 660;
        cols = 2;
        rows = 3;
        const xs = [canopyX + 112, canopyX + canopyW - 112];
        const ys = [canopyY + 102, canopyY + canopyH - 102];
        for (const py of ys) {
          for (const px of xs) pumpCenters.push({ x: px, y: py });
        }
        const colYs = [canopyY + 20, canopyY + canopyH / 2, canopyY + canopyH - 20];
        for (const cy of colYs) {
          colCoords.push({ x: canopyX + 20, y: cy });
          colCoords.push({ x: canopyX + canopyW - 20, y: cy });
        }
      } else if (isTier2) {
        // Tier 2 2x1 wide: 3 islands (classic) or 4 islands (wild/extreme)
        const islandCount = variantIdx >= 1 ? 4 : 3;
        canopyW = islandCount === 4 ? 920 : 760;
        canopyH = 160;
        canopyX = lx + Math.round((totalW - canopyW) / 2);
        canopyY = by + bh + 72;
        cols = islandCount;
        rows = 2;
        const step = canopyW / (islandCount + 0.4);
        const startX = canopyX + (canopyW - step * (islandCount - 1)) / 2;
        const py = canopyY + canopyH / 2;
        for (let i = 0; i < islandCount; i++) {
          pumpCenters.push({ x: Math.round(startX + i * step), y: py });
        }
        const colCountX = islandCount === 4 ? 4 : 3;
        for (let i = 0; i < colCountX; i++) {
          const cx = Math.round(canopyX + 22 + (i * (canopyW - 44)) / (colCountX - 1));
          colCoords.push({ x: cx, y: canopyY + 18 });
          colCoords.push({ x: cx, y: canopyY + canopyH - 18 });
        }
      } else {
        // Tier 1 1x1: 2 islands under 360x156 canopy
        canopyW = 360;
        canopyH = 156;
        canopyX = lx + Math.round((totalW - canopyW) / 2);
        canopyY = by + bh + 72;
        cols = 3;
        rows = 2;
        const py = canopyY + canopyH / 2;
        pumpCenters.push({ x: canopyX + 108, y: py });
        pumpCenters.push({ x: canopyX + 252, y: py });
        colCoords.push({ x: canopyX + 18, y: canopyY + 18 });
        colCoords.push({ x: canopyX + canopyW - 18, y: canopyY + 18 });
        colCoords.push({ x: canopyX + 18, y: canopyY + canopyH - 18 });
        colCoords.push({ x: canopyX + canopyW - 18, y: canopyY + canopyH - 18 });
      }

      for (const pc of pumpCenters) {
        props.push({
          kind: "fuel_pump",
          lotId,
          x: pc.x - islandW / 2,
          y: pc.y - islandH / 2,
          w: islandW,
          h: islandH,
          orientation: "h",
          accentHex: brand.accentHex,
          accentColor: brand.colorNum
        });
      }
      for (const cc of colCoords) {
        props.push({
          kind: "canopy_column",
          lotId,
          x: cc.x,
          y: cc.y,
          r: 7,
          accentHex: brand.accentHex,
          accentColor: brand.colorNum
        });
      }

      const canopySpec = {
        lotId,
        x: canopyX,
        y: canopyY,
        w: canopyW,
        h: canopyH,
        brandName: brand.name,
        accentHex: brand.accentHex,
        accentColor: brand.colorNum,
        cols,
        rows,
        isTier2: Boolean(isTier2)
      };
      fuelCanopies.push(canopySpec);
      return canopySpec;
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

      if (type === "gas_station") {
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        const lotWins = [];
        let bx, by, bw, bh, doors;

        if (isWide) {
          bw = 820;
          bh = 224;
          bx = lx + Math.round((totalW - bw) / 2);
          by = ly + pad;
          const coolerW = 180;
          const partX = bx + wt + coolerW;
          const mainDoorX = bx + 480;
          zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: coolerW, h: bh - wt * 2 });
          const rawDoors = [
            { side: "S", x: mainDoorX, y: by + bh, w: dwDouble, variant: "double" },
            { side: "N", x: mainDoorX, y: by, w: dwSingle, variant: "single" }
          ];
          const dwGas = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "S", x: bx + 310, y: by + bh, w: 68 },
            { side: "S", x: bx + 650, y: by + bh, w: 72 },
            { side: "E", x: bx + bw, y: by + bh / 2, w: 68 }
          ]);
          doors = dwGas.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwGas.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, coolerW, bh - wt * 2);
          addRoom(lotId, "main", partX + wt, by + wt, bx + bw - wt - (partX + wt), bh - wt * 2);
          addLockedDoor(lotId, mainDoorX - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
          addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, by + Math.round(bh / 2), dwSingle, cfg.pickTime, "Beer Cooler Door", "single");

          // Cooler loot
          addThemedLoot(lotId, bx + 56, by + 56, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 128, by + 56, cfg.vaultLoot[1]);
          addThemedLoot(lotId, bx + 56, by + bh - 56, cfg.vaultLoot[0]);
          addThemedLoot(lotId, bx + 128, by + bh - 56, cfg.vaultLoot[1]);

          // Checkout counters (clear of South door & North door aprons)
          addDesk(lotId, bx + 650, by + 62, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + 694, by + 108, cfg.civRole, Math.PI);
          addLoot(lotId, bx + 661, by + 108, "register_cash", { onDesk: true });
          if (isWild || isExtreme) {
            addDesk(lotId, bx + 738, by + 62, 22, 92, "v", cfg.deskStyle, true);
            addCiv(lotId, bx + 782, by + 108, cfg.civRole, Math.PI);
            addLoot(lotId, bx + 749, by + 108, "cash_box", { onDesk: true });
          }

          addThemedLoot(lotId, bx + 330, by + 52, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx + 330, by + bh - 52, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx + 580, by + 52, cfg.wing2Loot[1]);
          addCam(lotId, bx + bw - 26, by + 28, Math.PI * 0.78, 0.7, 230);
          addCam(lotId, partX + wt + 24, by + 28, Math.PI * 0.28, 0.65, 220);

          // Exterior flush ice chest on solid beer cooler front wall
          props.push({ kind: "ice_chest", lotId, x: bx + 62, y: by + bh + 1, w: 46, h: 20, orientation: "h" });
        } else {
          // 1x2 tall gas station: full 448x448 rear mart + 4-island forecourt south
          bw = buildingSize;
          bh = buildingSize;
          bx = lx + Math.round((totalW - bw) / 2);
          by = ly + pad;
          const cx = bx + bw / 2;
          const coolerH = 102;
          zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: cfg.floorTheme });
          zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: coolerH });
          const rawDoors = [
            { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
            { side: "N", x: cx, y: by, w: dwSingle, variant: "single" },
            { side: "E", x: bx + bw, y: by + 260, w: dwSingle, variant: "single", canBeWindow: true }
          ];
          const dwGas = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
            { side: "S", x: bx + 110, y: by + bh, w: 68 },
            { side: "S", x: bx + bw - 82, y: by + bh, w: 68 },
            { side: "W", x: bx, y: by + 260, w: 72 }
          ]);
          doors = dwGas.doors;
          addBuildingPerimeter(walls, bx, by, bw, bh, wt, doors, dwGas.windows, lotWins, lotId);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, coolerH);
          addRoom(lotId, "main", bx + wt, by + coolerH + wt * 2, bw - wt * 2, bh - coolerH - wt * 3);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", cfg.pickTime, "Back Entrance", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + wt + coolerH, wt, cx, dwSingle, cfg.pickTime, "Beer Cooler Door", "single");

          addThemedLoot(lotId, cx - 90, by + 52, cfg.vaultLoot[0]);
          addThemedLoot(lotId, cx + 90, by + 52, cfg.vaultLoot[1]);
          addThemedLoot(lotId, bx + 54, by + 84, cfg.vaultLoot[0]);

          addDesk(lotId, bx + bw - 88, by + 206, 22, 92, "v", cfg.deskStyle, true);
          addCiv(lotId, bx + bw - 44, by + 252, cfg.civRole, Math.PI);
          addLoot(lotId, bx + bw - 77, by + 252, "register_cash", { onDesk: true });
          addThemedLoot(lotId, bx + 56, by + 220, cfg.wing1Loot[0]);
          addThemedLoot(lotId, bx + 56, by + 350, cfg.wing2Loot[0]);
          addThemedLoot(lotId, bx + bw - 60, by + 360, cfg.wing2Loot[1]);
          addCam(lotId, bx + 28, by + coolerH + wt * 2 + 24, Math.PI * 0.25, 0.72, 235);

          // Exterior flush ice chest on solid south corner clear of S door & windows
          props.push({ kind: "ice_chest", lotId, x: bx + 20, y: by + bh + 1, w: 46, h: 20, orientation: "h" });
        }

        const canopySpec = addGasStationForecourt(lotId, lx, ly, totalW, totalH, bx, by, bw, bh, true, !isWide, variantIdx);
        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          tileCount: 2,
          clusterShape: fp.clusterShape || (isWide ? "2x1" : "1x2"),
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: totalW, h: totalH }],
          gapMode: fp.gapMode || "merged",
          type,
          variant: variantTag,
          tier: 2,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          fuelCanopies: [canopySpec],
          label: canopySpec.brandName
        });
        return;
      }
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
          if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
            zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
          }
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
          if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
            zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
            zones.push({ kind: "sidewalk", x: lx + lotSize + roadW, y: ly, w: lotSize, h: lotSize });
          }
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
        const swRects = isAlley
          ? [{ x: lx, y: ly, w: totalW, h: totalH }]
          : [
              { x: lx, y: ly, w: lotSize, h: lotSize },
              { x: lx + lotSize + roadW, y: ly, w: lotSize, h: lotSize }
            ];
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          tileCount: 2,
          clusterShape: fp.clusterShape || "2x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: swRects,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: 2,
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
        if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        }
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
          tileCount: 2,
          clusterShape: fp.clusterShape || "2x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: totalW, h: totalH }],
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: 2,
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
          if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
            zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
          }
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
          if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
            zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
            zones.push({ kind: "sidewalk", x: lx, y: ly + lotSize + roadW, w: lotSize, h: lotSize });
          }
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
        const swRects = isAlley
          ? [{ x: lx, y: ly, w: totalW, h: totalH }]
          : [
              { x: lx, y: ly, w: lotSize, h: lotSize },
              { x: lx, y: ly + lotSize + roadW, w: lotSize, h: lotSize }
            ];
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: fp.spanW,
          spanH: fp.spanH,
          tileCount: 2,
          clusterShape: fp.clusterShape || "1x2",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: swRects,
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: 2,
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
        if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
          zones.push({ kind: "sidewalk", x: lx, y: ly, w: totalW, h: totalH });
        }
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
          tileCount: 2,
          clusterShape: fp.clusterShape || "1x2",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: totalW, h: totalH }],
          gapMode: fp.gapMode,
          type,
          variant: variantTag,
          tier: 2,
          rect: { x: lx, y: ly, w: totalW, h: totalH },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label
        });
      }
    }

    // 4b. Tier 3 3-tile L-shaped cluster builder (all 4 corner orientations)
    function buildLClusterBuilding(fp, lx, ly, variantIdx = 0) {
      const lotId = `lot_${fp.gx}_${fp.gy}`;
      const type = fp.type;
      const cfg = MULTI_THEMES[type] || MULTI_THEMES.bank;
      const missingCorner = fp.missingCorner || "BR";
      const isTopBar = missingCorner === "BR" || missingCorner === "BL";
      const isLeftWing = missingCorner === "BR" || missingCorner === "TR";

      const x0 = lx;
      const y0 = ly;
      const x1 = x0 + lotSize + roadW;
      const y1 = y0 + lotSize + roadW;
      const span2 = lotSize * 2 + roadW;

      const label = variantIdx === 2
        ? cfg.extremeMergedLabel
        : variantIdx === 1
        ? cfg.wildMergedLabel
        : cfg.mergedLabel;
      const variantTag = variantIdx === 2 ? "extreme" : variantIdx === 1 ? "wild" : "classic";
      const vaultIsDouble = type === "bank";
      const vaultDoorW = vaultIsDouble ? dwDouble : dwSingle;
      const vaultDoorVariant = vaultIsDouble ? "double" : "single";
      const mainDeskLoot = cfg.deskLoot || "cash_box";
      const altDeskLoot = mainDeskLoot === "register_cash" ? "cash_box" : "register_cash";

      // Strictly non-overlapping sidewalk rects covering ONLY the 3 claimed cells + 2 suppressed road strips
      let swA, swB;
      if (missingCorner === "BR") {
        swA = { x: x0, y: y0, w: span2, h: lotSize };
        swB = { x: x0, y: y0 + lotSize, w: lotSize, h: roadW + lotSize };
      } else if (missingCorner === "BL") {
        swA = { x: x0, y: y0, w: span2, h: lotSize };
        swB = { x: x1, y: y0 + lotSize, w: lotSize, h: roadW + lotSize };
      } else if (missingCorner === "TR") {
        swA = { x: x0, y: y1, w: span2, h: lotSize };
        swB = { x: x0, y: y0, w: lotSize, h: lotSize + roadW };
      } else {
        // TL
        swA = { x: x0, y: y1, w: span2, h: lotSize };
        swB = { x: x1, y: y0, w: lotSize, h: lotSize + roadW };
      }
      const sidewalkRects = [swA, swB];
      if (resolveArchetype(type, cfg.tier || 1).hasFullLotSidewalk) {
        zones.push({ kind: "sidewalk", ...swA });
        zones.push({ kind: "sidewalk", ...swB });
      }

      // Flush non-overlapping buildingParts: horizontal 2-cell bar (partH) + vertical wing extending across suppressed road (partV)
      const partH = {
        x: x0 + pad,
        y: isTopBar ? y0 + pad : y1 + pad,
        w: span2 - pad * 2,
        h: buildingSize
      };
      const partV = {
        x: isLeftWing ? x0 + pad : x1 + pad,
        y: isTopBar ? partH.y + partH.h : y0 + pad,
        w: buildingSize,
        h: lotSize + roadW
      };

      zones.push({ kind: "floor", ...partH, theme: cfg.floorTheme });
      zones.push({ kind: "floor", ...partV, theme: cfg.floorTheme });

      // Cell centers inside partH
      const leftCellX = x0 + pad;
      const rightCellX = x1 + pad;
      const pivotX = isLeftWing ? leftCellX : rightCellX;
      const horizX = isLeftWing ? rightCellX : leftCellX;
      const pivotCx = pivotX + buildingSize / 2;
      const horizCx = horizX + buildingSize / 2;
      const vCx = partV.x + partV.w / 2;

      // Seam between partH and partV (owned by partH as a single wt wall with wide open interior doorway)
      const seamSideOnH = isTopBar ? "S" : "N";
      const outerSideOnH = isTopBar ? "N" : "S";
      const seamYOnH = isTopBar ? partH.y + partH.h : partH.y;
      const seamDoor = { side: seamSideOnH, x: vCx, y: seamYOnH, w: dwDouble, variant: "double" };

      // Exterior doors & windows for partH (keep seamDoor out of lot.doors!)
      const rawHExtDoors = [
        { side: seamSideOnH, x: horizCx, y: seamYOnH, w: dwDouble, variant: "double" },
        { side: outerSideOnH, x: horizCx, y: isTopBar ? partH.y : partH.y + partH.h, w: dwDouble, variant: "double" },
        { side: isLeftWing ? "E" : "W", x: isLeftWing ? partH.x + partH.w : partH.x, y: partH.y + Math.round(partH.h * 0.5), w: dwSingle, variant: "single", canBeWindow: true }
      ];
      const hExtraWins = [
        { side: seamSideOnH, x: horizCx - 110, y: seamYOnH, w: 72 },
        { side: seamSideOnH, x: horizCx + 110, y: seamYOnH, w: 72 },
        { side: outerSideOnH, x: pivotCx - 100, y: isTopBar ? partH.y : partH.y + partH.h, w: 72 },
        { side: outerSideOnH, x: pivotCx + 100, y: isTopBar ? partH.y : partH.y + partH.h, w: 72 },
        { side: outerSideOnH, x: horizCx - 110, y: isTopBar ? partH.y : partH.y + partH.h, w: 72 },
        { side: outerSideOnH, x: horizCx + 110, y: isTopBar ? partH.y : partH.y + partH.h, w: 72 },
        { side: seamSideOnH, x: x0 + lotSize + roadW / 2, y: seamYOnH, w: 84 },
        { side: outerSideOnH, x: x0 + lotSize + roadW / 2, y: isTopBar ? partH.y : partH.y + partH.h, w: 84 }
      ];
      const dwH = prepareDoorsAndWindows(partH.x, partH.y, partH.w, partH.h, wt, rawHExtDoors, hExtraWins);
      const lotWins = [];
      const wallsBeforeH = walls.length;
      addBuildingPerimeter(walls, partH.x, partH.y, partH.w, partH.h, wt, [...dwH.doors, seamDoor], dwH.windows, lotWins, lotId);
      // Split any wall segment on partH's seam edge that crosses the inner L-corner so interior vs exterior faces classify accurately
      const innerCornerX = isLeftWing ? (partV.x + partV.w) : partV.x;
      const seamWallY = isTopBar ? (partH.y + partH.h - wt) : partH.y;
      for (let wi = wallsBeforeH; wi < walls.length; wi++) {
        const w = walls[wi];
        if (w.kind === "building" && Math.abs(w.y - seamWallY) < 1 && Math.abs(w.h - wt) < 1 && w.x < innerCornerX - 1 && w.x + w.w > innerCornerX + 1) {
          const rightW = (w.x + w.w) - innerCornerX;
          w.w = innerCornerX - w.x;
          walls.push({ x: innerCornerX, y: w.y, w: rightW, h: w.h, kind: "building" });
          break;
        }
      }
      interiorDoors.push({
        orientation: "h",
        x: vCx,
        y: isTopBar ? partH.y + partH.h - wt : partH.y,
        w: dwDouble,
        variant: "double"
      });

      // Vertical wing (partV): emit ONLY 3 exterior sides (skip seam side already owned by partH)
      const innerCornerSideOnV = isLeftWing ? "E" : "W";
      const outerSideOnV = isLeftWing ? "W" : "E";
      const outerEndSideOnV = isTopBar ? "S" : "N";
      const outerEndY = isTopBar ? partV.y + partV.h : partV.y;
      const vDoorCenterY = isTopBar ? (y1 + pad + 188) : (y0 + pad + buildingSize - 188);
      const vExtDoors = [
        { side: innerCornerSideOnV, x: isLeftWing ? partV.x + partV.w : partV.x, y: vDoorCenterY, w: dwDouble, variant: "double" }
      ];
      const vBridgeMidY = isTopBar ? (partV.y + Math.round((pad * 2 + roadW) * 0.5)) : (partV.y + partV.h - Math.round((pad * 2 + roadW) * 0.5));
      const vWinCandidates = [
        { side: innerCornerSideOnV, x: isLeftWing ? partV.x + partV.w : partV.x, y: vBridgeMidY, w: 84 },
        { side: outerSideOnV, x: isLeftWing ? partV.x : partV.x + partV.w, y: vBridgeMidY, w: 84 },
        { side: outerSideOnV, x: isLeftWing ? partV.x : partV.x + partV.w, y: vDoorCenterY, w: 72 }
      ];
      const bySideV = { W: [], E: [], [outerEndSideOnV]: [] };
      for (const d of vExtDoors) bySideV[d.side].push(d);
      for (const win of vWinCandidates) {
        bySideV[win.side].push(win);
        if (win.side === "W") {
          walls.push({ x: partV.x, y: win.y - win.w / 2, w: wt, h: win.w, kind: "window", orientation: "v", side: "W", lotId });
        } else {
          walls.push({ x: partV.x + partV.w - wt, y: win.y - win.w / 2, w: wt, h: win.w, kind: "window", orientation: "v", side: "E", lotId });
        }
        lotWins.push({ side: win.side, x: win.x, y: win.y, w: win.w, lotId });
      }
      // Locked exterior back door at the outer end of the vault cell
      const vaultBackDoor = { side: outerEndSideOnV, x: vCx, y: outerEndY, w: dwSingle, variant: "single" };
      bySideV[outerEndSideOnV].push(vaultBackDoor);

      // Outer end wall (S if isTopBar, N if !isTopBar)
      const endWallY = isTopBar ? partV.y + partV.h - wt : partV.y;
      const endGaps = bySideV[outerEndSideOnV].map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((a, b) => a[0] - b[0]);
      let cur = partV.x;
      for (const [gs, ge] of endGaps) {
        if (gs > cur) walls.push({ x: cur, y: endWallY, w: gs - cur, h: wt, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < partV.x + partV.w) walls.push({ x: cur, y: endWallY, w: partV.x + partV.w - cur, h: wt, kind: "building" });

      // West & East walls of partV flush against partH (zero overlap with partH seam wall or outer end wall)
      const vSideStart = isTopBar ? partV.y : partV.y + wt;
      const vSideEnd = isTopBar ? partV.y + partV.h - wt : partV.y + partV.h;
      const wGapsV = bySideV.W.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
      cur = vSideStart;
      for (const [gs, ge] of wGapsV) {
        if (gs > cur) walls.push({ x: partV.x, y: cur, w: wt, h: gs - cur, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < vSideEnd) walls.push({ x: partV.x, y: cur, w: wt, h: vSideEnd - cur, kind: "building" });

      const eGapsV = bySideV.E.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
      cur = vSideStart;
      for (const [gs, ge] of eGapsV) {
        if (gs > cur) walls.push({ x: partV.x + partV.w - wt, y: cur, w: wt, h: gs - cur, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < vSideEnd) walls.push({ x: partV.x + partV.w - wt, y: cur, w: wt, h: vSideEnd - cur, kind: "building" });

      // Internal room dividers inside partH (H-bridge across suppressed vertical road)
      const part1X = x0 + lotSize - pad - wt;
      const part2X = x1 + pad;
      const hExtraX = part1X + wt;
      const hExtraW = part2X - hExtraX;
      const hDoorY = partH.y + Math.round(partH.h * 0.5);
      addVerticalWallWithDoor(walls, part1X, partH.y + wt, partH.y + partH.h - wt, wt, hDoorY, dwDouble);
      addVerticalWallWithDoor(walls, part2X, partH.y + wt, partH.y + partH.h - wt, wt, hDoorY, dwDouble);
      interiorDoors.push({ orientation: "v", x: part1X, y: hDoorY, w: dwDouble, variant: "double" });
      interiorDoors.push({ orientation: "v", x: part2X, y: hDoorY, w: dwDouble, variant: "double" });

      zones.push({ kind: "extra_room", x: hExtraX, y: partH.y + wt, w: hExtraW, h: partH.h - wt * 2, theme: cfg.floorTheme });
      addRoom(lotId, "main", leftCellX + wt, partH.y + wt, part1X - (leftCellX + wt), partH.h - wt * 2);
      addRoom(lotId, "extra", hExtraX, partH.y + wt, hExtraW, partH.h - wt * 2);
      addRoom(lotId, "main", part2X + wt, partH.y + wt, partH.x + partH.w - wt - (part2X + wt), partH.h - wt * 2);

      // Internal room dividers inside partV (V-bridge across suppressed horizontal road + vault at outer end)
      const vaultH = 112;
      let vBridgeY, vBridgeH, vDivY, vMainY, vMainH, vaultY, vaultPartY;
      if (isTopBar) {
        vBridgeY = partV.y;
        vDivY = y1 + pad;
        vBridgeH = vDivY - vBridgeY;
        vMainY = vDivY + wt;
        vaultPartY = partV.y + partV.h - wt - vaultH - wt;
        vMainH = vaultPartY - vMainY;
        vaultY = vaultPartY + wt;
      } else {
        vBridgeY = y0 + lotSize - pad;
        vDivY = vBridgeY - wt;
        vBridgeH = partV.y + partV.h - vBridgeY;
        vaultY = partV.y + wt;
        vaultPartY = vaultY + vaultH;
        vMainY = vaultPartY + wt;
        vMainH = vDivY - vMainY;
      }
      addHorizontalWallWithDoor(walls, vDivY, partV.x + wt, partV.x + partV.w - wt, wt, vCx, dwDouble);
      interiorDoors.push({ orientation: "h", x: vCx, y: vDivY, w: dwDouble, variant: "double" });
      zones.push({ kind: "extra_room", x: partV.x + wt, y: vBridgeY, w: partV.w - wt * 2, h: vBridgeH, theme: cfg.floorTheme });
      addRoom(lotId, "extra", partV.x + wt, vBridgeY, partV.w - wt * 2, vBridgeH);
      addRoom(lotId, "main", partV.x + wt, vMainY, partV.w - wt * 2, vMainH);

      zones.push({ kind: "vault", x: partV.x + wt, y: vaultY, w: partV.w - wt * 2, h: vaultH });
      addRoom(lotId, "vault", partV.x + wt, vaultY, partV.w - wt * 2, vaultH);
      addLockedDoor(lotId, vCx - dwSingle / 2, endWallY, dwSingle, wt, "h", cfg.pickTime, "Back Vault Access", "single");
      addPartitionWithLockedDoor(lotId, partV.x, partV.w, wt, vaultPartY, wt, vCx, vaultDoorW, cfg.pickTime, "Vault Door", vaultDoorVariant);

      // Populate Entry (pivot) cell inside partH
      const entryDeskY = isTopBar ? partH.y + 118 : partH.y + partH.h - 140;
      const entryCivY = isTopBar ? entryDeskY - 24 : entryDeskY + 46;
      const entryCivFace = isTopBar ? Math.PI / 2 : -Math.PI / 2;
      addDesk(lotId, pivotCx - 56, entryDeskY, 112, 22, "h", cfg.deskStyle, true);
      addCiv(lotId, pivotCx, entryCivY, cfg.civRole, entryCivFace);
      addLoot(lotId, pivotCx, entryDeskY + 11, mainDeskLoot, { onDesk: true });
      if (type === "atm_plaza" || type === "bank") {
        addLoot(lotId, isLeftWing ? pivotX + wt + 24 : pivotX + buildingSize - wt - 24, entryDeskY + 56, "atm_cash");
      }
      addThemedLoot(lotId, pivotCx - 110, isTopBar ? partH.y + partH.h - 86 : partH.y + 86, cfg.wing1Loot[0]);
      addThemedLoot(lotId, pivotCx + 110, isTopBar ? partH.y + partH.h - 86 : partH.y + 86, cfg.wing2Loot[0]);
      addCam(lotId, pivotX + (isLeftWing ? 28 : buildingSize - 28), partH.y + (isTopBar ? 28 : partH.h - 28), isLeftWing ? (isTopBar ? Math.PI * 0.25 : -Math.PI * 0.25) : (isTopBar ? Math.PI * 0.75 : -Math.PI * 0.75), 0.55, 220);

      // Populate Main Display (horizontal wing) cell inside partH
      const mainDeskY = isTopBar ? partH.y + 138 : partH.y + partH.h - 160;
      const mainCivY = isTopBar ? mainDeskY - 24 : mainDeskY + 46;
      addDesk(lotId, horizCx - 64, mainDeskY, 128, 22, "h", cfg.deskStyle, true);
      addCiv(lotId, horizCx, mainCivY, cfg.civRole, entryCivFace);
      addLoot(lotId, horizCx, mainDeskY + 11, altDeskLoot, { onDesk: true });
      addThemedLoot(lotId, horizCx - 116, isTopBar ? partH.y + partH.h - 92 : partH.y + 92, cfg.wing2Loot[0]);
      addThemedLoot(lotId, horizCx + 116, isTopBar ? partH.y + partH.h - 92 : partH.y + 92, cfg.wing2Loot[1] || cfg.wing2Loot[0]);
      addThemedLoot(lotId, horizCx, isTopBar ? partH.y + partH.h - 140 : partH.y + 140, cfg.wing1Loot[0]);
      addCam(lotId, horizCx, partH.y + partH.h * 0.5, 0, 0, 180, { mode: "spin", style: "dome", speed: 1.0 });

      // Populate H-bridge extra room (clear of center horizontal doorway)
      const hExtraMidX = hExtraX + hExtraW * 0.5;
      addThemedLoot(lotId, hExtraMidX - 80, partH.y + 84, cfg.extraRoomLoot[0]);
      addThemedLoot(lotId, hExtraMidX + 80, partH.y + partH.h - 84, cfg.extraRoomLoot[1 % cfg.extraRoomLoot.length]);
      addThemedLoot(lotId, hExtraMidX + 80, partH.y + 84, cfg.wing1Loot[0]);

      // Populate V-bridge extra room (clear of center vertical doorway)
      const vBridgeMid = vBridgeY + vBridgeH * 0.5;
      addThemedLoot(lotId, partV.x + 84, vBridgeMid - 72, cfg.extraRoomLoot[1 % cfg.extraRoomLoot.length]);
      addThemedLoot(lotId, partV.x + partV.w - 84, vBridgeMid + 72, cfg.extraRoomLoot[0]);
      addThemedLoot(lotId, partV.x + 84, vBridgeMid + 72, cfg.wing2Loot[0]);

      // Populate Vault ante-room & Vault room inside vertical wing cell
      const anteMidY = vMainY + vMainH * 0.5;
      addThemedLoot(lotId, partV.x + 84, anteMidY, cfg.wing1Loot[0]);
      addThemedLoot(lotId, partV.x + partV.w - 84, anteMidY + 56, cfg.wing2Loot[0]);
      if (type === "atm_plaza") {
        addLoot(lotId, isLeftWing ? partV.x + wt + 24 : partV.x + partV.w - wt - 24, vMainY + 52, "atm_cash");
      }
      const vaultMidY = vaultY + vaultH * 0.5;
      addThemedLoot(lotId, vCx - 130, vaultMidY, cfg.vaultLoot[0]);
      addThemedLoot(lotId, vCx - 58, isTopBar ? vaultY + 40 : vaultY + vaultH - 40, cfg.vaultLoot[1]);
      addThemedLoot(lotId, vCx + 130, vaultMidY, cfg.vaultLoot[2] || cfg.extraRoomLoot[0]);
      addCam(lotId, vCx + (isLeftWing ? -180 : 180), vMainY + (isTopBar ? 28 : vMainH - 28), isTopBar ? Math.PI * 0.45 : -Math.PI * 0.45, 0.55, 225);

      windows.push(...lotWins);
      const extDoors = [...dwH.doors, ...vExtDoors, vaultBackDoor];
      lots.push({
        id: lotId,
        gx: fp.gx,
        gy: fp.gy,
        spanW: 2,
        spanH: 2,
        tileCount: 3,
        clusterShape: fp.clusterShape || `L_${isTopBar ? (isLeftWing ? "NW" : "NE") : (isLeftWing ? "SW" : "SE")}`,
        missingCorner,
        cells: fp.cells || [],
        sidewalkRects,
        gapMode: "merged",
        type,
        variant: variantTag,
        tier: 3,
        rect: { x: x0, y: y0, w: span2, h: span2 },
        buildingRect: partH,
        extraRect: partV,
        buildingParts: [partH, partV],
        doors: extDoors,
        windows: lotWins,
        isIndoor: true,
        label
      });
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

    // 5. Construct each footprint (with deterministic irregular L/T/stepped commercial silhouettes)
    const irregularRng = createRng(`${seed}_irregular`);
    const IRREGULAR_TYPES = new Set(["atm_plaza", "corner_store", "electronics", "jewelry", "pawn_shop", "bank", "restaurant", "liquor_store"]);
    const IRREGULAR_SHAPES = ["L_SW", "T_S", "stepped", "L_SE"];
    let irregularShapeCursor = 0;
    let irregularBuiltCount = 0;

    const computeIrregularParts = (envX, envY, envW, envH, shapeId) => {
      const wingH = Math.round(envH * 0.28);
      const mainH = envH - wingH;
      if (shapeId === "L_SW") {
        const wingW = Math.round(envW * 0.64);
        return {
          shapeId,
          shapeTag: "L",
          partA: { x: envX, y: envY, w: envW, h: mainH },
          partB: { x: envX, y: envY + mainH, w: wingW, h: wingH }
        };
      }
      if (shapeId === "L_SE") {
        const wingW = Math.round(envW * 0.64);
        return {
          shapeId,
          shapeTag: "L",
          partA: { x: envX, y: envY, w: envW, h: mainH },
          partB: { x: envX + envW - wingW, y: envY + mainH, w: wingW, h: wingH }
        };
      }
      if (shapeId === "T_S") {
        const wingW = Math.round(envW * 0.60);
        return {
          shapeId,
          shapeTag: "T",
          partA: { x: envX, y: envY, w: envW, h: mainH },
          partB: { x: envX + Math.round((envW - wingW) / 2), y: envY + mainH, w: wingW, h: wingH }
        };
      }
      // stepped
      const stepW = Math.round(envW * 0.78);
      return {
        shapeId: "stepped",
        shapeTag: "stepped",
        partA: { x: envX, y: envY, w: stepW, h: mainH },
        partB: { x: envX + (envW - stepW), y: envY + mainH, w: stepW, h: wingH }
      };
    };

    const preparePartAForAnnex = (partA, partB, dwRes) => {
      const seamX0 = Math.max(partA.x, partB.x);
      const seamX1 = Math.min(partA.x + partA.w, partB.x + partB.w);
      const seamMidX = Math.round((seamX0 + seamX1) / 2);
      const southY = partA.y + partA.h;

      const filteredWins = (dwRes.windows || []).filter((w) => {
        if (w.side !== "S") return true;
        return (w.x + w.w / 2 <= seamX0 - 4) || (w.x - w.w / 2 >= seamX1 + 4);
      });

      const minDoorX = seamX0 + wt + dwDouble / 2;
      const maxDoorX = seamX1 - wt - dwDouble / 2;
      let seamDoor = null;
      const exteriorDoors = [];
      const perimDoors = [];
      for (const d of (dwRes.doors || [])) {
        if (d.side === "S" && d.x + d.w / 2 > seamX0 - 4 && d.x - d.w / 2 < seamX1 + 4) {
          if (!seamDoor && d.x >= minDoorX && d.x <= maxDoorX) {
            seamDoor = { ...d };
            perimDoors.push(seamDoor);
          }
          // Skip adding seam-overlapping south doors to exteriorDoors
          continue;
        }
        exteriorDoors.push(d);
        perimDoors.push(d);
      }
      if (!seamDoor) {
        seamDoor = { side: "S", x: seamMidX, y: southY, w: dwDouble, variant: "double" };
        perimDoors.push(seamDoor);
      }
      interiorDoors.push({
        orientation: "h",
        x: seamDoor.x,
        y: southY - wt,
        w: seamDoor.w,
        variant: seamDoor.variant || "double"
      });
      return { perimDoors, exteriorDoors, windows: filteredWins };
    };

    const placeMainPerimeter = (bx, by, bw, bh, dwRes, lotWins, lotId, annexSpec) => {
      if (!annexSpec) {
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, dwRes.doors, dwRes.windows, lotWins, lotId);
        return dwRes.doors;
      }
      const pRes = preparePartAForAnnex(annexSpec.partA, annexSpec.partB, dwRes);
      addBuildingPerimeter(walls, bx, by, bw, bh, wt, pRes.perimDoors, pRes.windows, lotWins, lotId);
      return pRes.exteriorDoors;
    };

    const attachSouthAnnexWing = (lotObj, partA, partB, floorTheme, wingLootPool, shapeTag, lotId, lotWins) => {
      const { x, y, w, h } = partB;
      zones.push({ kind: "floor", x, y, w, h, theme: floorTheme });

      const seamX0 = Math.max(partA.x, x);
      const seamX1 = Math.min(partA.x + partA.w, x + w);

      // Split any wall segment on partA's south edge that crosses seamX0/seamX1 so recessed notch faces classify as exterior
      const partASouthY = partA.y + partA.h - wt;
      for (const splitX of [seamX0, seamX1]) {
        for (let wi = walls.length - 1; wi >= 0; wi--) {
          const ww = walls[wi];
          if (ww.kind === "building" && Math.abs(ww.y - partASouthY) < 1 && Math.abs(ww.h - wt) < 1 && ww.x < splitX - 1 && ww.x + ww.w > splitX + 1) {
            const rightW = (ww.x + ww.w) - splitX;
            ww.w = splitX - ww.x;
            walls.push({ x: splitX, y: ww.y, w: rightW, h: ww.h, kind: "building" });
          }
        }
      }

      // Overhanging North wall segments of partB outside the shared seam with partA
      if (x < seamX0) {
        walls.push({ x, y, w: seamX0 - x, h: wt, kind: "building" });
      }
      if (x + w > seamX1) {
        walls.push({ x: seamX1, y, w: x + w - seamX1, h: wt, kind: "building" });
      }

      const southDoor = { side: "S", x: Math.round(x + w / 2), y: y + h, w: dwDouble, variant: "double" };
      const sideWins = [];
      const winW = Math.min(72, Math.max(48, Math.floor((w - dwDouble - 72) * 0.42)));
      if (winW >= 48) {
        const leftWinX = Math.round(x + (southDoor.x - dwDouble / 2 - x) / 2);
        const rightWinX = Math.round((southDoor.x + dwDouble / 2 + x + w) / 2);
        sideWins.push({ side: "S", x: leftWinX, y: y + h, w: winW });
        sideWins.push({ side: "S", x: rightWinX, y: y + h, w: winW });
      }
      const sideWinH = Math.min(68, Math.max(44, h - wt * 2 - 44));
      if (sideWinH >= 44) {
        const midY = Math.round(y + h / 2);
        sideWins.push({ side: "W", x, y: midY, w: sideWinH });
        sideWins.push({ side: "E", x: x + w, y: midY, w: sideWinH });
      }

      // Emit annex windows & carve S, W, E walls (skipping N seam which partA already owns)
      const bySide = { S: [southDoor], W: [], E: [] };
      for (const win of sideWins) {
        bySide[win.side].push(win);
        if (win.side === "S") {
          walls.push({ x: win.x - win.w / 2, y: y + h - wt, w: win.w, h: wt, kind: "window", orientation: "h", side: "S", lotId });
        } else if (win.side === "W") {
          walls.push({ x, y: win.y - win.w / 2, w: wt, h: win.w, kind: "window", orientation: "v", side: "W", lotId });
        } else if (win.side === "E") {
          walls.push({ x: x + w - wt, y: win.y - win.w / 2, w: wt, h: win.w, kind: "window", orientation: "v", side: "E", lotId });
        }
        lotWins.push({ side: win.side, x: win.x, y: win.y, w: win.w, lotId });
      }

      // South wall
      const sGaps = bySide.S.map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((a, b) => a[0] - b[0]);
      let cur = x;
      for (const [gs, ge] of sGaps) {
        if (gs > cur) walls.push({ x: cur, y: y + h - wt, w: gs - cur, h: wt, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < x + w) walls.push({ x: cur, y: y + h - wt, w: x + w - cur, h: wt, kind: "building" });

      // West wall (start below overhanging N wall if present)
      const wStart = x < seamX0 ? y + wt : y;
      const wGaps = bySide.W.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
      cur = wStart;
      for (const [gs, ge] of wGaps) {
        if (gs > cur) walls.push({ x, y: cur, w: wt, h: gs - cur, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < y + h - wt) walls.push({ x, y: cur, w: wt, h: y + h - wt - cur, kind: "building" });

      // East wall (start below overhanging N wall if present)
      const eStart = x + w > seamX1 ? y + wt : y;
      const eGaps = bySide.E.map((d) => [d.y - d.w / 2, d.y + d.w / 2]).sort((a, b) => a[0] - b[0]);
      cur = eStart;
      for (const [gs, ge] of eGaps) {
        if (gs > cur) walls.push({ x: x + w - wt, y: cur, w: wt, h: gs - cur, kind: "building" });
        cur = Math.max(cur, ge);
      }
      if (cur < y + h - wt) walls.push({ x: x + w - wt, y: cur, w: wt, h: y + h - wt - cur, kind: "building" });

      // Register annex extra room & 2 themed loot sockets clear of doorways
      addRoom(lotId, "extra", x + wt, y + wt, w - wt * 2, h - wt * 2);
      const lootY = y + Math.round(h * 0.52);
      const leftLootX = x + wt + 44;
      const rightLootX = x + w - wt - 44;
      if (wingLootPool && wingLootPool.length) {
        addLoot(lotId, leftLootX, lootY, pickByRarity(wingLootPool));
        addLoot(lotId, rightLootX, lootY, pickByRarity(wingLootPool));
      }

      lotObj.doors = [...(lotObj.doors || []), southDoor];
      lotObj.extraRect = { x, y, w, h };
      lotObj.buildingParts = [partA, { x, y, w, h }];
      lotObj.footprintShape = shapeTag;
      irregularBuiltCount++;
    };

    const buildHeroPark2x2 = (fp, lx, ly) => {
      const lotId = `lot_${fp.gx}_${fp.gy}_park`;
      const pw = lotSize * 2 + roadW; // 1568
      const ph = lotSize * 2 + roadW; // 1568
      const cx = lx + pw * 0.5;
      const cy = ly + ph * 0.5;
      const bx = lx + pad;
      const by = ly + pad;
      const bw = pw - pad * 2; // 1376
      const bh = ph - pad * 2; // 1376

      // Outer perimeter sidewalk strips (non-overlapping with inner grass)
      zones.push({ kind: "sidewalk", x: lx, y: ly, w: pw, h: pad });
      zones.push({ kind: "sidewalk", x: lx, y: ly + ph - pad, w: pw, h: pad });
      zones.push({ kind: "sidewalk", x: lx, y: ly + pad, w: pad, h: bh });
      zones.push({ kind: "sidewalk", x: lx + pw - pad, y: ly + pad, w: pad, h: bh });

      // Interior meadow lawn
      zones.push({ kind: "park", x: bx, y: by, w: bw, h: bh, tint: "meadow" });

      // Internal paved cross footpaths linking all 4 outer sidewalk edges + central plaza
      zones.push({ kind: "sidewalk", x: cx - 34, y: by, w: 68, h: bh });
      zones.push({ kind: "sidewalk", x: bx, y: cy - 34, w: bw, h: 68 });
      zones.push({ kind: "sidewalk", x: cx - 120, y: cy - 120, w: 240, h: 240 });

      // Closed-loop jogger footpath (56u wide) at radius 440u around center
      const loopR = 440;
      const loopW = 56;
      const loopHalf = loopW * 0.5;
      zones.push({ kind: "sidewalk", x: cx - loopR - loopHalf, y: cy - loopR - loopHalf, w: loopR * 2 + loopW, h: loopW }); // N
      zones.push({ kind: "sidewalk", x: cx - loopR - loopHalf, y: cy + loopR - loopHalf, w: loopR * 2 + loopW, h: loopW }); // S
      zones.push({ kind: "sidewalk", x: cx - loopR - loopHalf, y: cy - loopR + loopHalf, w: loopW, h: loopR * 2 - loopW }); // W
      zones.push({ kind: "sidewalk", x: cx + loopR - loopHalf, y: cy - loopR + loopHalf, w: loopW, h: loopR * 2 - loopW }); // E

      // Central grand fountain
      props.push({ kind: "fountain", x: cx, y: cy, r: 32, lotId });
      walls.push({ x: cx - 24, y: cy - 24, w: 48, h: 48, kind: "pillar" });

      // NW quadrant reflecting pond (clear of cross paths and jogger loop)
      const pondX = cx - 360;
      const pondY = cy - 318;
      const pondW = 220;
      const pondH = 136;
      zones.push({ kind: "pond", x: pondX, y: pondY, w: pondW, h: pondH });
      walls.push({ x: pondX + 4, y: pondY + 4, w: pondW - 8, h: pondH - 8, kind: "water" });

      // 2 open-sided gazebos (NE & SW quadrants) providing overhead cover
      const gazebos = [
        { gcx: cx + 240, gcy: cy - 240 },
        { gcx: cx - 240, gcy: cy + 240 }
      ];
      for (const g of gazebos) {
        const gSize = 136;
        const gHalf = gSize * 0.5;
        zones.push({ kind: "walkway", x: g.gcx - gHalf, y: g.gcy - gHalf, w: gSize, h: gSize });
        const postOff = 58;
        const postCoords = [
          [g.gcx - postOff, g.gcy - postOff],
          [g.gcx + postOff, g.gcy - postOff],
          [g.gcx - postOff, g.gcy + postOff],
          [g.gcx + postOff, g.gcy + postOff]
        ];
        for (const [px, py] of postCoords) {
          props.push({ kind: "gazebo_post", x: px, y: py, lotId });
        }
        parkCanopies.push({
          lotId,
          x: g.gcx - 72,
          y: g.gcy - 72,
          w: 144,
          h: 144,
          roofY: 88,
          peakY: 118
        });
      }

      // SE quadrant formal flowerbed cluster & ornamental monument
      props.push({ kind: "flowerbed", palette: "royal", x: cx + 196, y: cy + 196, w: 48, h: 24, lotId });
      props.push({ kind: "flowerbed", palette: "pastel", x: cx + 256, y: cy + 256, w: 48, h: 24, lotId });
      props.push({ kind: "statue", style: "sculpture", x: cx + 240, y: cy + 240, r: 15, lotId });
      walls.push({ x: cx + 230, y: cy + 230, w: 20, h: 20, kind: "pillar" });

      // Overhead trees on outer lawn corners & quadrant perimeters (clear of footpaths & loop)
      const treeSpecs = [
        [bx + 92, by + 92, "oak", 34],
        [bx + bw - 92, by + 92, "autumn", 30],
        [bx + 92, by + bh - 92, "willow", 32],
        [bx + bw - 92, by + bh - 92, "oak", 34],
        [cx - 565, cy - 190, "oak", 28],
        [cx + 565, cy - 190, "autumn", 26],
        [cx - 565, cy + 190, "willow", 28],
        [cx + 565, cy + 190, "oak", 28],
        [cx - 210, cy - 565, "oak", 28],
        [cx + 210, cy - 565, "willow", 28],
        [cx - 210, cy + 565, "autumn", 26],
        [cx + 210, cy + 565, "oak", 28]
      ];
      for (const [tx, ty, st, rad] of treeSpecs) {
        walls.push({ x: tx - 9, y: ty - 9, w: 18, h: 18, kind: "hedge" });
        props.push({ kind: "tree", style: st, x: tx, y: ty, r: rad, lotId });
      }

      // Benches flanking central plaza & cross paths (clear of footpaths)
      const benches = [
        { x: cx - 166, y: cy - 140, w: 36, h: 12, orientation: "h" },
        { x: cx + 130, y: cy - 140, w: 36, h: 12, orientation: "h" },
        { x: cx - 166, y: cy + 128, w: 36, h: 12, orientation: "h" },
        { x: cx + 130, y: cy + 128, w: 36, h: 12, orientation: "h" }
      ];
      for (const b of benches) props.push({ kind: "bench", ...b, lotId });

      // Warm park lampposts outside path widths
      const lamps = [
        [cx - 128, cy - 128],
        [cx + 128, cy - 128],
        [cx - 128, cy + 128],
        [cx + 128, cy + 128],
        [cx - 48, cy - loopR - 42],
        [cx + 48, cy + loopR + 42],
        [cx - loopR - 42, cy + 48],
        [cx + loopR + 42, cy - 48]
      ];
      for (const [px, py] of lamps) props.push({ kind: "park_lamp", x: px, y: py, r: 6, lotId });

      // Pastel flowerbeds flanking the pond
      props.push({ kind: "flowerbed", palette: "pastel", x: pondX + 20, y: pondY - 34, w: 40, h: 18, lotId });
      props.push({ kind: "flowerbed", palette: "pastel", x: pondX + pondW - 60, y: pondY + pondH + 16, w: 40, h: 18, lotId });

      // 3 Park ATMs along central plaza outer corners (clear of cross paths & plaza ring)
      const atmSpecs = [
        { ax: cx + 96, ay: cy - 96, facing: Math.PI },
        { ax: cx - 96, ay: cy + 96, facing: 0 },
        { ax: cx + 96, ay: cy + 96, facing: Math.PI }
      ];
      atmSpecs.forEach((a, idx) => {
        props.push({ kind: "park_atm", id: `patm_${lotId}_${idx}`, lotId, x: a.ax - 11, y: a.ay - 8, w: 22, h: 16, facing: a.facing });
        addLoot(lotId, a.ax, a.ay, "atm_cash", { facing: a.facing });
      });

      // 3 Cash-grab vending machines (quiet hold-to-loot, cash bypasses M2 concealed cap)
      const vmRng = createRng(`${seed}_park_vm_${citySize}_${cityShape}`);
      const vmSizeMult = (citySize === "large" || citySize === "xl") ? 1.1 : 1.0;
      const vmSpecs = [
        { vx: cx - 96, vy: cy - 96, facing: Math.PI * 0.5 },
        { vx: cx + 368, vy: cy - 64, facing: Math.PI * 0.5 },
        { vx: cx - 368, vy: cy + 64, facing: -Math.PI * 0.5 }
      ];
      vmSpecs.forEach((v, idx) => {
        const vmId = `vm_${lotId}_${idx}`;
        const cashValue = Math.min(140, Math.round((40 + vmRng.next() * 100) * vmSizeMult));
        props.push({ kind: "vending_machine", id: vmId, lotId, x: v.vx - 14, y: v.vy - 10, w: 28, h: 20, facing: v.facing, floor: 0 });
        vendingMachines.push({
          id: vmId,
          lotId,
          x: v.vx - 14,
          y: v.vy - 10,
          w: 28,
          h: 20,
          cx: v.vx,
          cy: v.vy,
          facing: v.facing,
          floor: 0,
          cashValue,
          looted: false,
          rollSeed: `${seed}_vm_${idx}`
        });
      });

      // Record footpath graph metadata for step 3 integration
      heroParkMeta = {
        lotId,
        gx0: fp.gx,
        gy0: fp.gy,
        cx,
        cy,
        lx,
        ly,
        pw,
        ph,
        loopR,
        entries: {
          N: { x: cx, y: ly + pad * 0.5 },
          S: { x: cx, y: ly + ph - pad * 0.5 },
          W: { x: lx + pad * 0.5, y: cy },
          E: { x: lx + pw - pad * 0.5, y: cy }
        },
        // 8-node closed-loop jogger route (4 cardinal loop junctions + 4 corners)
        loopPts: [
          { x: cx, y: cy - loopR },
          { x: cx + loopR, y: cy - loopR },
          { x: cx + loopR, y: cy },
          { x: cx + loopR, y: cy + loopR },
          { x: cx, y: cy + loopR },
          { x: cx - loopR, y: cy + loopR },
          { x: cx - loopR, y: cy },
          { x: cx - loopR, y: cy - loopR }
        ],
        // 4 plaza corner waypoints around central fountain pillar (so foot cops route around it)
        plazaRingPts: [
          { x: cx, y: cy - 68 },
          { x: cx + 68, y: cy },
          { x: cx, y: cy + 68 },
          { x: cx - 68, y: cy }
        ]
      };

      lots.push({
        id: lotId,
        gx: fp.gx,
        gy: fp.gy,
        spanW: 2,
        spanH: 2,
        tileCount: 4,
        gapMode: "park",
        type: "park",
        variant: "hero_park",
        isHeroPark: true,
        district: "park",
        tier: 1,
        rect: { x: lx, y: ly, w: pw, h: ph },
        sidewalkRects: [{ x: lx, y: ly, w: pw, h: ph }],
        buildingRect: null,
        doors: [],
        isIndoor: false,
        label: "CENTRAL PARK"
      });
    };

    const buildHeroTower2x2 = (fp, lx, ly) => {
      const lotId = `lot_tower_${fp.gx}_${fp.gy}`;
      const pw = lotSize * 2 + roadW;
      const ph = lotSize * 2 + roadW;
      const tType = fp.fixedType || fp.type || "bank";
      const archKey = `${tType}:t4`;
      const arch = resolveArchetype(tType, 4);
      const storyH = 112;
      const curbY = (TUNING && TUNING.sidewalkCurbHeight) || 4.0;
      const wallT = wt || 16;
      const bw = 1088;
      const bh = 1088;
      const bx = lx + Math.round((pw - bw) * 0.5);
      const by = ly + Math.round((ph - bh) * 0.5);
      const br = { x: bx, y: by, w: bw, h: bh };
      const towerRng = createRng(`${seed}_tower_${lotId}`);

      zones.push({ kind: "sidewalk", x: lx, y: ly, w: pw, h: ph });
      zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, lotId, style: tType });

      const coreW = 160;
      const coreH = 276;
      const coreX = bx + bw - 216;
      const coreY = by + 110;
      const shaftWallT = 10;
      const innerX = coreX + shaftWallT;
      const innerY = coreY + shaftWallT;
      const innerW = coreW - shaftWallT * 2; // 140
      const innerH = coreH - shaftWallT * 2; // 256
      const landingD = 52;
      const laneW = 66;
      const divW = 8; // 66 + 8 + 66 = 140
      const flightY = innerY + landingD;
      const flightH = innerH - landingD * 2; // 152
      const shaftRect = { x: coreX, y: coreY, w: coreW, h: coreH };
      const northLandingRect = { x: innerX, y: innerY, w: innerW, h: landingD };
      const southLandingRect = { x: innerX, y: innerY + innerH - landingD, w: innerW, h: landingD };
      const northOpenWellRect = { x: innerX, y: innerY, w: innerW, h: innerH - landingD };
      const southOpenWellRect = { x: innerX, y: innerY + landingD, w: innerW, h: innerH - landingD };

      const elevW = 84;
      const elevH = 84;
      const elevX = coreX - elevW - 36;
      const elevY = coreY;
      const elevRect = { x: elevX, y: elevY, w: elevW, h: elevH };
      const elevId = `elev_${lotId}`;
      elevators.push({
        id: elevId,
        lotId,
        x: elevX,
        y: elevY,
        w: elevW,
        h: elevH,
        cx: elevX + elevW * 0.5,
        cy: elevY + elevH * 0.5,
        doorSide: "S",
        lobbyX: elevX + elevW * 0.5,
        lobbyY: elevY + elevH + 34,
        stops: [0, 1, 4],
        stopYs: { 0: curbY, 1: curbY + storyH, 4: curbY + storyH * 4 }
      });

      // Dedicated Enclosed Switchback Stairwell Core (2 side-by-side lanes, continuous U-turn 1F -> 6F Roof)
      for (let f = 0; f < 5; f++) {
        const isWestLane = f % 2 === 0; // f=0,2,4 ascend N->S on West lane; f=1,3 ascend S->N on East lane
        const dir = isWestLane ? "s" : "n";
        const laneX = isWestLane ? innerX : (innerX + laneW + divW);
        const fBaseY = curbY + f * storyH;
        const fTopY = curbY + (f + 1) * storyH;
        const lowL = isWestLane ? { ...northLandingRect } : { ...southLandingRect };
        const highL = isWestLane ? { ...southLandingRect } : { ...northLandingRect };
        const bApron = f === 0
          ? { x: laneX, y: coreY - 36, w: laneW, h: 36 }
          : (isWestLane
            ? { x: innerX + laneW + divW, y: innerY, w: laneW, h: landingD }
            : { x: innerX, y: innerY + innerH - landingD, w: laneW, h: landingD });
        const tApron = (f === 0 || f === 4)
          ? { x: laneX, y: coreY + coreH, w: laneW, h: 36 }
          : (f === 3
            ? { x: laneX, y: coreY - 36, w: laneW, h: 36 }
            : (isWestLane
              ? { x: innerX + laneW + divW, y: innerY + innerH - landingD, w: laneW, h: landingD }
              : { x: innerX, y: innerY, w: laneW, h: landingD }));
        towerExtras.stairwells.push({
          id: `sw_${lotId}_f${f}`,
          kind: "interior_stair",
          lotId,
          isHeroTowerCore: true,
          lane: isWestLane ? "W" : "E",
          fromFloor: f,
          toFloor: f + 1,
          dir,
          x: laneX,
          y: innerY,
          w: laneW,
          h: innerH,
          fullFootprint: { x: coreX, y: coreY, w: coreW, h: coreH },
          flight: { x: laneX, y: flightY, w: laneW, h: flightH },
          lowLanding: lowL,
          highLanding: highL,
          bottomApron: bApron,
          topApron: tApron,
          baseY: fBaseY,
          topY: fTopY,
          groundColliders: [],
          upperColliders: []
        });
      }

      // Helper to emit 4-sided enclosed stairwell shaft walls + center divider + optional doorway lintel
      const addShaftEnclosure = (arr, floorIdx, baseY, height, doorSide, doorA, doorB) => {
        const doorH = Math.min(82, height - 10);
        // West & East solid shaft walls
        arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX, y: coreY, w: shaftWallT, h: coreH });
        arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX + coreW - shaftWallT, y: coreY, w: shaftWallT, h: coreH });
        // Center divider between West and East stair lanes (flight zone only, leaving landings open for U-turns)
        arr.push({ kind: "interior", isShaftWall: true, lotId, floor: floorIdx, baseY, height: Math.min(height, 44), x: innerX + laneW, y: flightY, w: divW, h: flightH });
        // North wall (with optional doorway; elevated lintels go to upperWalls so 1F nav grid stays 100% clear)
        if (doorSide === "N") {
          if (doorA > 0) arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX, y: coreY, w: doorA, h: shaftWallT });
          if (coreW - doorB > 0) arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX + doorB, y: coreY, w: coreW - doorB, h: shaftWallT });
          if (height > doorH) towerExtras.upperWalls.push({ kind: "building", isShaftWall: true, isLintel: true, lotId, floor: floorIdx, baseY: baseY + doorH, height: height - doorH, x: coreX + doorA, y: coreY, w: doorB - doorA, h: shaftWallT });
        } else {
          arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX, y: coreY, w: coreW, h: shaftWallT });
        }
        // South wall (with optional doorway)
        if (doorSide === "S") {
          if (doorA > 0) arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX, y: coreY + coreH - shaftWallT, w: doorA, h: shaftWallT });
          if (coreW - doorB > 0) arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX + doorB, y: coreY + coreH - shaftWallT, w: coreW - doorB, h: shaftWallT });
          if (height > doorH) towerExtras.upperWalls.push({ kind: "building", isShaftWall: true, isLintel: true, lotId, floor: floorIdx, baseY: baseY + doorH, height: height - doorH, x: coreX + doorA, y: coreY + coreH - shaftWallT, w: doorB - doorA, h: shaftWallT });
        } else {
          arr.push({ kind: "building", isShaftWall: true, lotId, floor: floorIdx, baseY, height, x: coreX, y: coreY + coreH - shaftWallT, w: coreW, h: shaftWallT });
        }
      };

      // Helper to emit elevator surround walls (N, W, E + S header lintel) on playable elevator floors
      const addElevatorSurround = (arr, floorIdx, baseY, height) => {
        arr.push({ kind: "building", lotId, floor: floorIdx, baseY, height, x: elevX - 8, y: elevY - 8, w: elevW + 16, h: 8 });
        arr.push({ kind: "building", lotId, floor: floorIdx, baseY, height, x: elevX - 8, y: elevY, w: 8, h: elevH });
        arr.push({ kind: "building", lotId, floor: floorIdx, baseY, height, x: elevX + elevW, y: elevY, w: 8, h: elevH });
        if (height > 88) {
          towerExtras.upperWalls.push({ kind: "building", isLintel: true, lotId, floor: floorIdx, baseY: baseY + 88, height: height - 88, x: elevX, y: elevY + elevH - 6, w: elevW, h: 6 });
        }
      };

      // Continuous Connected 5-Tier Exterior Fire Escape (aligned North/South shared landings, 1F -> 6F Roof)
      const feD = 44;
      const feX = bx - feD;
      const feStartY = by + 320;
      const feLandH = 48;
      const feFlightH = 132;
      const feTotalH = feLandH * 2 + feFlightH; // 228
      const feLandingN = { x: feX, y: feStartY, w: feD, h: feLandH };
      const feLandingS = { x: feX, y: feStartY + feLandH + feFlightH, w: feD, h: feLandH };
      for (let f = 0; f < 5; f++) {
        const dir = f % 2 === 0 ? "n" : "s";
        const fBaseY = curbY + f * storyH;
        const fTopY = curbY + (f + 1) * storyH;
        const lowL = dir === "n" ? { ...feLandingS } : { ...feLandingN };
        const highL = dir === "n" ? { ...feLandingN } : { ...feLandingS };
        const bApron = f === 0
          ? { x: feX - 28, y: feLandingS.y, w: 28, h: feLandH }
          : { ...lowL };
        const tApron = f === 0
          ? { x: bx + wallT, y: feLandingN.y, w: 28, h: feLandH }
          : f === 3
          ? { x: bx + wallT, y: feLandingS.y, w: 28, h: feLandH }
          : f === 4
          ? { x: bx + wallT, y: feLandingN.y, w: 28, h: feLandH }
          : { ...highL };
        const feEntry = {
          id: `fe_${lotId}_f${f}`,
          kind: "fire_escape",
          lotId,
          isHeroTowerFe: true,
          feTier: f,
          feTotalTiers: 5,
          hasDoorAtTop: f === 0 || f === 3 || f === 4,
          fromFloor: f,
          toFloor: f + 1,
          side: "W",
          dir,
          x: feX,
          y: feStartY,
          w: feD,
          h: feTotalH,
          fullFootprint: { x: feX, y: feStartY, w: feD, h: feTotalH },
          flight: { x: feX + 2, y: feStartY + feLandH, w: feD - 4, h: feFlightH },
          lowLanding: lowL,
          highLanding: highL,
          bottomApron: bApron,
          topApron: tApron,
          baseY: fBaseY,
          topY: fTopY,
          groundColliders: f === 0 ? [{ role: "flank_l", x: feX - 2, y: feStartY, w: 4, h: feTotalH - feLandH }] : [],
          upperColliders: []
        };
        towerExtras.fireEscapes.push(feEntry);
        towerExtras.stairwells.push(feEntry);
      }

      const addWallSegs = (arr, x, y, len, isHoriz, floorIdx, baseY, height, gaps, isWindow = false) => {
        const sorted = [...gaps].sort((a, b) => a.a - b.a);
        let cursor = 0;
        for (const g of sorted) {
          const ga = Math.max(cursor, g.a);
          const gb = Math.min(len, g.b);
          if (ga > cursor + 2) {
            arr.push(isHoriz
              ? { kind: "building", lotId, floor: floorIdx, baseY, height, x: x + cursor, y, w: ga - cursor, h: wallT }
              : { kind: "building", lotId, floor: floorIdx, baseY, height, x, y: y + cursor, w: wallT, h: ga - cursor }
            );
          }
          if (g.kind === "window") {
            if (isWindow) {
              arr.push(isHoriz
                ? { kind: "window", lotId, floor: floorIdx, baseY, height, x: x + ga, y: y + wallT * 0.25, w: gb - ga, h: wallT * 0.5, broken: false, side: g.side || "S" }
                : { kind: "window", lotId, floor: floorIdx, baseY, height, x: x + wallT * 0.25, y: y + ga, w: wallT * 0.5, h: gb - ga, broken: false, side: g.side || "E" }
              );
            } else {
              const winId = `uwin_${lotId}_f${floorIdx}_${g.side}_${Math.round(ga)}`;
              const wr = isHoriz
                ? { id: winId, lotId, floor: floorIdx, baseY, height: 50, sillH: 18, winH: 50, sillY: baseY + 18, x: x + ga, y: y + wallT * 0.25, w: gb - ga, h: wallT * 0.5, broken: false, side: g.side || "S" }
                : { id: winId, lotId, floor: floorIdx, baseY, height: 50, sillH: 18, winH: 50, sillY: baseY + 18, x: x + wallT * 0.25, y: y + ga, w: wallT * 0.5, h: gb - ga, broken: false, side: g.side || "E" };
              towerExtras.upperWindows.push(wr);
              arr.push(isHoriz
                ? { kind: "building", lotId, floor: floorIdx, baseY, height: 18, isWindowSill: true, upperWindowId: winId, side: g.side || "S", x: x + ga, y, w: gb - ga, h: wallT }
                : { kind: "building", lotId, floor: floorIdx, baseY, height: 18, isWindowSill: true, upperWindowId: winId, side: g.side || "E", x, y: y + ga, w: wallT, h: gb - ga }
              );
              arr.push(isHoriz
                ? { kind: "building", lotId, floor: floorIdx, baseY: baseY + 68, height: Math.max(12, height - 68), isLintel: true, side: g.side || "S", x: x + ga, y, w: gb - ga, h: wallT }
                : { kind: "building", lotId, floor: floorIdx, baseY: baseY + 68, height: Math.max(12, height - 68), isLintel: true, side: g.side || "E", x, y: y + ga, w: wallT, h: gb - ga }
              );
            }
          }
          cursor = Math.max(cursor, gb);
        }
        if (cursor < len - 2) {
          arr.push(isHoriz
            ? { kind: "building", lotId, floor: floorIdx, baseY, height, x: x + cursor, y, w: len - cursor, h: wallT }
            : { kind: "building", lotId, floor: floorIdx, baseY, height, x, y: y + cursor, w: wallT, h: len - cursor }
          );
        }
      };

      const southDoorMid = Math.round(bw * 0.5);
      addWallSegs(walls, bx, by, bw, true, 0, curbY, storyH, [
        { a: 180, b: 300, kind: "window", side: "N" },
        { a: 460, b: 580, kind: "window", side: "N" }
      ], true);
      addWallSegs(walls, bx, by + bh - wallT, bw, true, 0, curbY, storyH, [
        { a: 160, b: 320, kind: "window", side: "S" },
        { a: southDoorMid - 44, b: southDoorMid + 44, kind: "door" },
        { a: bw - 320, b: bw - 160, kind: "window", side: "S" }
      ], true);
      walls.push({ kind: "building", lotId, floor: 0, baseY: curbY, height: storyH, x: bx, y: by, w: wallT, h: bh });
      addWallSegs(walls, bx + bw - wallT, by, bh, false, 0, curbY, storyH, [
        { a: 460, b: 600, kind: "window", side: "E" },
        { a: 740, b: 880, kind: "window", side: "E" }
      ], true);

      rooms.push({ id: `room_${lotId}_lobby`, kind: "lobby", floor: 0, lotId, x: bx + wallT, y: by + wallT, w: bw - wallT * 2, h: bh - wallT * 2 });
      const doors = [{ x: bx + southDoorMid, y: by + bh, w: 88, side: "S", locked: false }];

      addElevatorSurround(walls, 0, curbY, storyH);
      addShaftEnclosure(walls, 0, curbY, storyH, "N", shaftWallT, shaftWallT + laneW);

      const counterX = bx + 180, counterY = by + 320, counterW = 240, counterH = 34;
      props.push({ kind: "desk", x: counterX, y: counterY, w: counterW, h: counterH, orientation: "h", style: "bank", hasRegister: true, lotId, floor: 0, baseY: curbY });
      const clerkRole = tType === "bank" ? "teller" : tType === "jewelry" ? "jeweler" : "clerk";
      civilians.push({ id: `civ_${lotId}_1`, lotId, role: clerkRole, x: counterX + counterW * 0.5, y: counterY - 26, angle: Math.PI * 0.5, floor: 0 });
      props.push({ kind: "desk", x: counterX, y: counterY + 260, w: counterW, h: counterH, orientation: "h", style: "bank", hasRegister: false, lotId, floor: 0, baseY: curbY });
      civilians.push({ id: `civ_${lotId}_2`, lotId, role: clerkRole, x: counterX + counterW * 0.5, y: counterY + 260 - 26, angle: Math.PI * 0.5, floor: 0 });

      const towerLootPool = cfg.SAFE_BUILDING_LOOT_POOLS[tType] || ["gold_bar", "diamond_case", "server_blade"];
      const addPopulatedDisplay = (dx, dy, dw, dh, floorIdx, baseY, lootTier = 3) => {
        const unitId = `du_${lotId}_f${floorIdx}_${dx}_${dy}`;
        props.push({ kind: "display_unit", id: unitId, x: dx, y: dy, w: dw, h: dh, lotId, floor: floorIdx, baseY, blocksMovement: true, glassCase: true });
        lootSockets.push({
          id: `ls_${lotId}_f${floorIdx}_${dx}_${dy}`,
          lotId,
          floor: floorIdx,
          baseY,
          x: dx + dw * 0.5,
          y: dy + dh * 0.5,
          tier: lootTier,
          displayUnitId: unitId,
          category: tType === "bank" ? "bullion" : tType === "jewelry" ? "jewelry" : "electronics",
          itemId: towerRng.pick(towerLootPool)
        });
      };
      addPopulatedDisplay(bx + 620, by + 540, 64, 34, 0, curbY, 3);
      addPopulatedDisplay(bx + 620, by + 680, 64, 34, 0, curbY, 3);
      addPopulatedDisplay(bx + 760, by + 540, 64, 34, 0, curbY, 3);
      addPopulatedDisplay(bx + 760, by + 680, 64, 34, 0, curbY, 3);

      props.push({ kind: "park_atm", x: bx + 84, y: by + bh - 120, w: 34, h: 28, lotId, floor: 0, baseY: curbY });
      lootSockets.push({ id: `ls_${lotId}_atm`, lotId, floor: 0, baseY: curbY, x: bx + 101, y: by + bh - 106, tier: 2, itemId: "atm_cash", facing: 0 });
      const srch1 = { kind: "filler_furniture", style: "filing_cabinet", x: bx + 100, y: by + 200, w: 26, h: 26, lotId, floor: 0, baseY: curbY, searchable: true, searchableId: `srch_${lotId}_1` };
      props.push(srch1);
      towerExtras.searchables.push({ id: srch1.searchableId, lotId, archetypeKey: archKey, tier: 4, propKind: srch1.kind, propStyle: srch1.style, x: srch1.x, y: srch1.y, w: srch1.w, h: srch1.h, cx: srch1.x + 13, cy: srch1.y + 13, wallSide: "W", orientation: "h", floor: 0, baseY: curbY, rollSeed: `${seed}_${srch1.searchableId}` });

      towerExtras.securityPanels.push({ id: `sp_${lotId}`, lotId, floor: 0, baseY: curbY, x: bx + southDoorMid + 110, y: by + bh + 7, side: "S", size: 14, disabled: false });
      cameras.push({ id: `cam_${lotId}_1`, lotId, floor: 0, mountY: curbY + storyH - 2, x: bx + 90, y: by + 90, angle: Math.PI * 0.25, range: 260, halfAngle: 0.42, style: "dome", phase: 0 });
      cameras.push({ id: `cam_${lotId}_2`, lotId, floor: 0, mountY: curbY + storyH - 2, x: bx + bw - 90, y: by + bh - 90, angle: -Math.PI * 0.75, range: 260, halfAngle: 0.42, style: "dome", phase: 1.8 });

      const f2BaseY = curbY + storyH;
      addWallSegs(towerExtras.upperWalls, bx, by, bw, true, 1, f2BaseY, storyH, [{ a: 220, b: 360, kind: "window", side: "N" }], false);
      addWallSegs(towerExtras.upperWalls, bx, by + bh - wallT, bw, true, 1, f2BaseY, storyH, [{ a: 220, b: 380, kind: "window", side: "S" }, { a: bw - 380, b: bw - 220, kind: "window", side: "S" }], false);
      addWallSegs(towerExtras.upperWalls, bx, by, bh, false, 1, f2BaseY, storyH, [{ a: feStartY - by, b: feStartY - by + feLandH, kind: "door" }], false);
      addWallSegs(towerExtras.upperWalls, bx + bw - wallT, by, bh, false, 1, f2BaseY, storyH, [{ a: 520, b: 680, kind: "window", side: "E" }], false);
      addElevatorSurround(towerExtras.upperWalls, 1, f2BaseY, storyH);
      addShaftEnclosure(towerExtras.upperWalls, 1, f2BaseY, storyH, "S", shaftWallT, shaftWallT + laneW);
      towerExtras.upperRooms.push({ id: `room_${lotId}_2f`, kind: "office", floor: 1, lotId, x: bx + wallT, y: by + wallT, w: bw - wallT * 2, h: bh - wallT * 2 });
      addPopulatedDisplay(bx + 260, by + 420, 64, 34, 1, f2BaseY, 3);
      addPopulatedDisplay(bx + 420, by + 420, 64, 34, 1, f2BaseY, 3);
      const srch2 = { kind: "filler_furniture", style: "filing_cabinet", x: bx + 160, y: by + 200, w: 26, h: 26, lotId, floor: 1, baseY: f2BaseY, searchable: true, searchableId: `srch_${lotId}_2` };
      props.push(srch2);
      towerExtras.searchables.push({ id: srch2.searchableId, lotId, archetypeKey: archKey, tier: 4, propKind: srch2.kind, propStyle: srch2.style, x: srch2.x, y: srch2.y, w: srch2.w, h: srch2.h, cx: srch2.x + 13, cy: srch2.y + 13, wallSide: "N", orientation: "h", floor: 1, baseY: f2BaseY, rollSeed: `${seed}_${srch2.searchableId}` });
      const safe2fId = `safe_${lotId}_2f`;
      props.push({ kind: "locked_safe", id: safe2fId, safeId: safe2fId, lotId, floor: 1, baseY: f2BaseY, blocksMovement: true, anchorKind: "upper_floor", x: bx + 140, y: by + bh - 140, w: 22, h: 22, wallSide: "S", archetypeKey: archKey, tier: 3 });
      towerExtras.safes.push({ id: safe2fId, lotId, floor: 1, baseY: f2BaseY, archetypeKey: archKey, tier: 3, anchorKind: "upper_floor", inVault: false, x: bx + 140, y: by + bh - 140, w: 22, h: 22, cx: bx + 151, cy: by + bh - 129, wallSide: "S", unlocked: false, openAnim: 0, rollSeed: `${seed}_safe_${lotId}_2f` });

      const sealedStories = [];
      for (const sf of [2, 3]) {
        const sBaseY = curbY + sf * storyH;
        sealedStories.push({ floor: sf, baseY: sBaseY, height: storyH, rect: br });
        // Solid 4-sided stairwell shaft enclosure on sealed 3F/4F (ZERO exits!)
        addShaftEnclosure(towerExtras.upperWalls, sf, sBaseY, storyH, null, 0, 0);
      }

      const f5BaseY = curbY + storyH * 4;
      addWallSegs(towerExtras.upperWalls, bx, by, bw, true, 4, f5BaseY, storyH, [{ a: 220, b: 420, kind: "window", side: "N" }], false);
      addWallSegs(towerExtras.upperWalls, bx, by + bh - wallT, bw, true, 4, f5BaseY, storyH, [{ a: 200, b: 420, kind: "window", side: "S" }, { a: bw - 420, b: bw - 200, kind: "window", side: "S" }], false);
      addWallSegs(towerExtras.upperWalls, bx, by, bh, false, 4, f5BaseY, storyH, [{ a: feLandingS.y - by, b: feLandingS.y - by + feLandH, kind: "door" }], false);
      addWallSegs(towerExtras.upperWalls, bx + bw - wallT, by, bh, false, 4, f5BaseY, storyH, [{ a: 480, b: 700, kind: "window", side: "E" }], false);
      addElevatorSurround(towerExtras.upperWalls, 4, f5BaseY, storyH);
      addShaftEnclosure(towerExtras.upperWalls, 4, f5BaseY, storyH, "N", shaftWallT + laneW + divW, shaftWallT + innerW);
      towerExtras.upperRooms.push({ id: `room_${lotId}_5f`, kind: "office", floor: 4, lotId, x: bx + wallT, y: by + wallT, w: bw - wallT * 2, h: bh - wallT * 2 });

      const vx = bx + 120, vy = by + 120, vw = 340, vh = 280;
      const vRoomId = `vault_${lotId}_5f`;
      rooms.push({ id: vRoomId, kind: "vault", floor: 4, baseY: f5BaseY, lotId, x: vx, y: vy, w: vw, h: vh });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 4, baseY: f5BaseY, height: storyH, x: vx, y: vy, w: vw, h: wallT });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 4, baseY: f5BaseY, height: storyH, x: vx, y: vy, w: wallT, h: vh });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 4, baseY: f5BaseY, height: storyH, x: vx + vw - wallT, y: vy, w: wallT, h: vh });
      const vDoorMid = vx + vw * 0.5;
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 4, baseY: f5BaseY, height: storyH, x: vx, y: vy + vh - wallT, w: vw * 0.5 - 36, h: wallT });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 4, baseY: f5BaseY, height: storyH, x: vDoorMid + 36, y: vy + vh - wallT, w: vw * 0.5 - 36, h: wallT });
      lockedDoors.push({ id: `ld_${lotId}_5f_vault`, lotId, floor: 4, baseY: f5BaseY, roomId: vRoomId, x: vDoorMid - 36, y: vy + vh - wallT, w: 72, h: wallT, locked: true, isExterior: false, variant: "vault", label: "VAULT" });
      const safe5fId = `safe_${lotId}_t4`;
      props.push({
        kind: "locked_safe",
        id: safe5fId,
        safeId: safe5fId,
        lotId,
        floor: 4,
        baseY: f5BaseY,
        blocksMovement: true,
        anchorKind: "vault",
        x: vx + vw * 0.5 - 11,
        y: vy + 40,
        w: 22,
        h: 22,
        wallSide: "N",
        archetypeKey: archKey,
        tier: 4
      });
      towerExtras.safes.push({
        id: safe5fId,
        lotId,
        floor: 4,
        baseY: f5BaseY,
        archetypeKey: archKey,
        tier: 4,
        anchorKind: "vault",
        inVault: true,
        roomId: vRoomId,
        x: vx + vw * 0.5 - 11,
        y: vy + 40,
        w: 22,
        h: 22,
        cx: vx + vw * 0.5,
        cy: vy + 51,
        wallSide: "N",
        unlocked: false,
        openAnim: 0,
        rollSeed: `${seed}_safe_${lotId}_t4`
      });
      addPopulatedDisplay(bx + 540, by + 540, 64, 34, 4, f5BaseY, 3);
      addPopulatedDisplay(bx + 680, by + 540, 64, 34, 4, f5BaseY, 3);
      const srch5 = { kind: "filler_furniture", style: "filing_cabinet", x: bx + 840, y: by + 640, w: 26, h: 26, lotId, floor: 4, baseY: f5BaseY, searchable: true, searchableId: `srch_${lotId}_5` };
      props.push(srch5);
      towerExtras.searchables.push({ id: srch5.searchableId, lotId, archetypeKey: archKey, tier: 4, propKind: srch5.kind, propStyle: srch5.style, x: srch5.x, y: srch5.y, w: srch5.w, h: srch5.h, cx: srch5.x + 13, cy: srch5.y + 13, wallSide: "E", orientation: "h", floor: 4, baseY: f5BaseY, rollSeed: `${seed}_${srch5.searchableId}` });
      cameras.push({ id: `cam_${lotId}_5f`, lotId, floor: 4, mountY: f5BaseY + storyH - 2, x: bx + 520, y: by + 440, angle: Math.PI, range: 280, halfAngle: 0.44, style: "dome", phase: 0.9 });

      const roofBaseY = curbY + storyH * 5;
      const bulkheadH = 96;
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx, y: by, w: bw, h: wallT });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx + bw - wallT, y: by, w: wallT, h: bh });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx, y: by, w: wallT, h: feStartY - by });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx, y: feStartY + feLandH, w: wallT, h: by + bh - (feStartY + feLandH) });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx, y: by + bh - wallT, w: bw * 0.35, h: wallT });
      towerExtras.upperWalls.push({ kind: "building", lotId, floor: 5, baseY: roofBaseY, height: 34, x: bx + bw * 0.65, y: by + bh - wallT, w: bw * 0.35, h: wallT });
      // Enclosed 6F Rooftop Stairwell Bulkhead (4 walls + open South doorway with lintel)
      addShaftEnclosure(towerExtras.upperWalls, 5, roofBaseY, bulkheadH, "S", shaftWallT, shaftWallT + laneW);

      lots.push({
        id: lotId,
        gx: fp.gx,
        gy: fp.gy,
        spanW: 2,
        spanH: 2,
        tileCount: 4,
        gapMode: "tower",
        type: tType,
        tier: 4,
        archetypeKey: archKey,
        category: arch.category,
        variant: "hero_tower",
        isHeroTower: true,
        district: "downtown",
        stories: 6,
        totalStories: 6,
        storyHeight: storyH,
        rect: { x: lx, y: ly, w: pw, h: ph },
        sidewalkRects: [{ x: lx, y: ly, w: pw, h: ph }],
        buildingRect: br,
        buildingParts: [br],
        hasUpperFloor: true,
        upperFloorRect: br,
        upperFloors: [
          { floor: 1, baseY: f2BaseY, rect: br, sealed: false, stairCutout: northOpenWellRect },
          { floor: 2, baseY: curbY + storyH * 2, rect: northLandingRect, sealed: true },
          { floor: 3, baseY: curbY + storyH * 3, rect: southLandingRect, sealed: true },
          { floor: 4, baseY: f5BaseY, rect: br, sealed: false, stairCutout: southOpenWellRect }
        ],
        sealedStories,
        shaftRect,
        roofStairCutout: northOpenWellRect,
        roofBulkhead: { x: coreX, y: coreY, w: coreW, h: coreH, baseY: roofBaseY, height: bulkheadH },
        elevatorRect: elevRect,
        elevatorId: elevId,
        hasFireEscape: true,
        hasSecuritySystem: true,
        doors,
        isIndoor: true,
        label: arch.towerTitle || `${tType.toUpperCase()} TOWER`,
        towerTitle: arch.towerTitle || `${tType.toUpperCase()} TOWER`,
        isTrackedTarget: Boolean(fp.isTrackedTarget)
      });
    };

    for (const fp of footprints) {
      const lx = borderOffset + roadW + fp.gx * (lotSize + roadW);
      const ly = borderOffset + roadW + fp.gy * (lotSize + roadW);
      const variantIdx = fp.forcedVariantIdx != null ? fp.forcedVariantIdx : pickVariantIndex(fp.type, 3);
      const isWild = variantIdx === 1;
      const isExtreme = variantIdx === 2;

      if (fp.isHeroPark) {
        buildHeroPark2x2(fp, lx, ly);
        continue;
      }
      if (fp.isHeroTower) {
        buildHeroTower2x2(fp, lx, ly);
        continue;
      }
      if ((fp.tileCount || (fp.cells && fp.cells.length) || 1) === 3) {
        buildLClusterBuilding(fp, lx, ly, variantIdx);
        continue;
      }
      if (fp.spanW > 1 || fp.spanH > 1) {
        buildMultiTileBuilding(fp, lx, ly, variantIdx);
        continue;
      }

      let cx = lx + lotSize / 2;
      let cy = ly + lotSize / 2;
      const type = fp.type;
      let lotId = `lot_${fp.gx}_${fp.gy}`;
      if (lots.some((l) => l.id === lotId)) lotId = `lot_${fp.gx}_${fp.gy}_s`;

      if (resolveArchetype(type, 1).hasFullLotSidewalk) {
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: lotSize });
      }

      // Select irregular L/T/stepped silhouette on eligible 1x1 commercial lots
      const hasSouthLockedDoor =
        (type === "corner_store" && isWild) ||
        (type === "jewelry" && isExtreme) ||
        (type === "pawn_shop" && isExtreme);
      let annexSpec = null;
      if (!isDebug && buildingSize >= 420 && IRREGULAR_TYPES.has(type) && !hasSouthLockedDoor) {
        const shouldIrregular = irregularBuiltCount === 0 || irregularRng.next() < 0.68;
        if (shouldIrregular) {
          const shapeId = IRREGULAR_SHAPES[irregularShapeCursor % IRREGULAR_SHAPES.length];
          irregularShapeCursor++;
          annexSpec = computeIrregularParts(lx + pad, ly + pad, buildingSize, buildingSize, shapeId);
          cx = annexSpec.partA.x + annexSpec.partA.w / 2;
          cy = annexSpec.partA.y + annexSpec.partA.h / 2;
        }
      }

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
          const bh = lotSize - pad * 2;
          const zw = 204;
          const zh = 148;
          const zx = cx - zw / 2;
          const zy = cy - zh / 2;
          zones.push({ kind: "extract", x: zx, y: zy, w: zw, h: zh });
          extractZone = { x: zx, y: zy, w: zw, h: zh };
          spawn = { x: cx, y: zy + zh + 28 };

          props.push({ kind: "van", x: cx - 78, y: zy + 26, w: 156, h: 66 });
          walls.push({ x: cx - 78, y: zy + 26, w: 156, h: 66, kind: "vehicle" });

          const bayWallH = Math.round(bh * (176 / 360));
          const bayWallY = Math.round(cy - bayWallH * 0.5);
          const hedgeW = Math.round(bw * 0.20);
          const bollardInset = Math.round(bw * (104 / 360));
          walls.push({ x: bx + 8, y: bayWallY, w: 34, h: bayWallH, kind: "building" });
          walls.push({ x: bx + bw - 42, y: bayWallY, w: 34, h: bayWallH, kind: "building" });
          walls.push({ x: bx + 12, y: by + 12, w: hedgeW, h: 20, kind: "hedge" });
          walls.push({ x: bx + bw - 12 - hedgeW, y: by + 12, w: hedgeW, h: 20, kind: "hedge" });
          addBollard(bx + bollardInset, by + 14);
          addBollard(bx + bw - bollardInset - 16, by + 14);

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
          // Extreme: Z-shaped blind-corner Smuggler's Den (scaled proportionally to bw/bh)
          const bx = lx + pad;
          const by = ly + pad;
          const bw = lotSize - pad * 2;
          const bh = lotSize - pad * 2;
          const wingAlleyW = Math.round(bw * 0.32);
          const blkW = bw - wingAlleyW;
          const bandH = Math.round(bh / 3);
          const lowerY = by + bandH * 2;
          const lowerH = bh - bandH * 2;

          zones.push({ kind: "alley", x: bx, y: by, w: wingAlleyW, h: bandH * 2 });
          zones.push({ kind: "alley", x: bx, y: by + bandH, w: bw, h: bandH });
          zones.push({ kind: "alley", x: bx + blkW, y: by + bandH, w: wingAlleyW, h: bh - bandH });

          walls.push({ x: bx + wingAlleyW, y: by, w: blkW, h: bandH, kind: "building" });
          walls.push({ x: bx, y: lowerY, w: blkW, h: lowerH, kind: "building" });

          const fx = cx - 56;
          const fy = cy - 46;
          const fw = 112;
          const fh = 92;
          zones.push({ kind: "fence", x: fx, y: fy, w: fw, h: fh });
          fenceZone = { x: fx, y: fy, w: fw, h: fh };

          addBollard(bx + wingAlleyW + 4, by + bandH + 2);
          addBollard(bx + blkW - 20, lowerY - 18);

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
            buildingRect: { x: bx + wingAlleyW, y: by, w: blkW, h: bandH },
            extraRect: { x: bx, y: lowerY, w: blkW, h: lowerH },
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
          const plazaMargin = Math.round(bw * (68 / 360));
          const plazaW = bw - plazaMargin * 2;
          zones.push({ kind: "sidewalk", x: cx - 32, y: by, w: 64, h: bh });
          zones.push({ kind: "sidewalk", x: bx + plazaMargin, y: by + 20, w: plazaW, h: 52 });
          zones.push({ kind: "sidewalk", x: bx + plazaMargin, y: by + bh - 72, w: plazaW, h: 52 });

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
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwAtm, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwAtm, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwAtm, lotWins, lotId, annexSpec);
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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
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
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "plaza", ["phone_box", "tablet_slate", "laptop_case", "camera_rig"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "corner_store") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwCorner, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwCorner, lotWins, lotId, annexSpec);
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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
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
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "store", ["phone_box", "tablet_slate", "watch_tray", "gold_bracelet"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "electronics") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwElec, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwElec, lotWins, lotId, annexSpec);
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
          const vaultW = bw < 380 ? 64 : 84;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwElec, lotWins, lotId, annexSpec);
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
          addCam(lotId, part2X - 18, by + 30, Math.PI / 2, 0.25, 270, { style: "long", speed: 1.2 });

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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "esports_arena" : isWild ? "cyber_showroom" : "tech_haus",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "SILICON VAULT" : isWild ? "CYBER LAB" : "TECH HAUS"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "tech", ["phone_box", "tablet_slate", "laptop_case", "camera_rig", "vr_headset"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "jewelry") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwJewel, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwJewel, lotWins, lotId, annexSpec);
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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "crown_rotunda" : isWild ? "diamond_gallery" : "jewelers",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "CROWN ROTUNDA" : isWild ? "DIAMOND ATRIUM" : "JEWELERS"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "jewelry", ["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "pawn_shop") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwPawn, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwPawn, lotWins, lotId, annexSpec);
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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "pawn_fortress" : isWild ? "bullion_exchange" : "pawn_shop",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "PAWN FORTRESS" : isWild ? "GOLD & PAWN" : "PAWN SHOP"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "pawn", ["watch_tray", "gold_bracelet", "silver_ingot", "mint_coins"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "bank") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwBank, lotWins, lotId, annexSpec);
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwBank, lotWins, lotId, annexSpec);
          addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, 116);
          addRoom(lotId, "main", bx + wt, by + 132 + 18, bw - wt * 2, bh - 150 - wt);
          addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 3.3, "Armored Rear Door", "single");
          addPartitionWithLockedDoor(lotId, bx, bw, wt, by + 132, 18, cx, dwDouble, 3.5, "Reserve Vault Door", "double");

          if (bh < 360) {
            // Compact annex bank: flank the center South doorway apron with two teller stations
            addDesk(lotId, bx + 36, by + 204, 96, 22, "h", "bank", true);
            addCiv(lotId, bx + 84, by + 180, "teller", Math.PI / 2);
            addLoot(lotId, bx + 84, by + 215, "register_cash", { onDesk: true });
            addDesk(lotId, bx + bw - 132, by + 204, 96, 22, "h", "bank", true);
            addCiv(lotId, bx + bw - 84, by + 180, "teller", Math.PI / 2);
            addLoot(lotId, bx + bw - 84, by + 215, "register_cash", { onDesk: true });
          } else {
            addDesk(lotId, cx - 102, by + 222, 204, 22, "h", "bank", true);
            addCiv(lotId, cx - 66, by + 198, "teller", Math.PI / 2);
            addCiv(lotId, cx, by + 198, "teller", Math.PI / 2);
            addCiv(lotId, cx + 66, by + 198, "teller", Math.PI / 2);
            addLoot(lotId, cx - 40, by + 233, "register_cash", { onDesk: true });
            addLoot(lotId, cx + 40, by + 233, "register_cash", { onDesk: true });
          }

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
          const vaultW = bw < 380 ? 64 : 86;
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
          doors = placeMainPerimeter(bx, by, bw, bh, dwBank, lotWins, lotId, annexSpec);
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

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "twin_vault_citadel" : isWild ? "bullion_reserve" : "metro_bank",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "CITADEL BANK" : isWild ? "FEDERAL RESERVE" : "METRO BANK"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "bank", ["mint_coins", "silver_ingot", "platinum_bar", "gold_bar"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "restaurant") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "diner" });
        const lotWins = [];
        const kitchenH = 98;
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: kitchenH });

        const rawDoors = isExtreme
          ? [
              { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
              { side: "E", x: bx + bw, y: by + 206, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
            ]
          : [
              { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
              { side: "W", x: bx, y: by + 206, w: dwSingle, variant: "single", canBeWindow: true },
              { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
            ];
        const dwRest = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 84, y: by + bh, w: 72 },
          { side: "S", x: bx + bw - 84, y: by + bh, w: 72 },
          { side: isExtreme ? "W" : "E", x: isExtreme ? bx : bx + bw, y: by + 206, w: 72 }
        ]);
        const doors = placeMainPerimeter(bx, by, bw, bh, dwRest, lotWins, lotId, annexSpec);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, kitchenH);
        addRoom(lotId, "main", bx + wt, by + kitchenH + wt * 2, bw - wt * 2, bh - kitchenH - wt * 3);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.2, "Kitchen Back Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + wt + kitchenH, wt, cx, dwSingle, 2.2, "Kitchen Door", "single");

        addDesk(lotId, bx + 44, by + kitchenH + wt * 2 + 24, 112, 22, "h", "restaurant", true);
        addCiv(lotId, bx + 100, by + kitchenH + wt * 2 + 64, "barista_clerk", Math.PI / 2);
        addLoot(lotId, bx + 100, by + kitchenH + wt * 2 + 35, "register_cash", { onDesk: true });
        addThemedLoot(lotId, bx + 54, by + 54, ["vintage_champagne", "top_shelf_whiskey", "cash_box"]);
        addThemedLoot(lotId, bx + bw - 54, by + 54, ["house_wine", "vintage_champagne", "top_shelf_whiskey"]);
        if (isWild || isExtreme) {
          addThemedLoot(lotId, cx + 68, by + 54, ["rare_scotch", "vintage_champagne"]);
        }
        addThemedLoot(lotId, bx + bw - 56, by + kitchenH + wt * 2 + 34, ["house_wine", "top_shelf_whiskey"]);
        addThemedLoot(lotId, bx + 52, by + bh - 44, ["craft_sixpack", "house_wine"]);
        addCam(lotId, bx + bw - 26, by + kitchenH + wt * 2 + 24, Math.PI * 0.78, 0.7, 210);

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "nocturne_diner" : isWild ? "corner_cafe" : "bistro_44",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "NOCTURNE DINER" : isWild ? "CORNER CAFÉ" : "BISTRO 44"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "diner", ["house_wine", "top_shelf_whiskey", "craft_sixpack"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "gas_station") {
        // Tier 1 1x1: rear convenience mart (448x220) + full-width front concrete forecourt & 2-island canopy
        const bw = buildingSize;
        const bh = 220;
        const bx = lx + Math.round((lotSize - bw) / 2);
        const by = ly + pad;
        const coolerW = 104;
        const partX = bx + wt + coolerW;
        const mainDoorX = bx + 284;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "gas_station" });
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: coolerW, h: bh - wt * 2 });

        const rawDoors = [
          { side: "S", x: mainDoorX, y: by + bh, w: dwDouble, variant: "double" },
          { side: "N", x: mainDoorX, y: by, w: dwSingle, variant: "single" }
        ];
        const dwGas = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 188, y: by + bh, w: 48 },
          { side: "S", x: bx + 378, y: by + bh, w: 52 }
        ]);
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, dwGas.doors, dwGas.windows, lotWins, lotId);
        addRoom(lotId, "vault", bx + wt, by + wt, coolerW, bh - wt * 2);
        addRoom(lotId, "main", partX + wt, by + wt, bx + bw - wt - (partX + wt), bh - wt * 2);
        addLockedDoor(lotId, mainDoorX - dwSingle / 2, by, dwSingle, wt, "h", 2.1, "Back Entrance", "single");
        addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, by + 110, dwSingle, 2.1, "Beer Cooler Door", "single");

        addThemedLoot(lotId, bx + 54, by + 54, ["craft_sixpack", "house_wine", "top_shelf_whiskey"]);
        addThemedLoot(lotId, bx + 54, by + bh - 54, ["craft_sixpack", "house_wine", "cash_box"]);

        addDesk(lotId, bx + 362, by + 56, 22, 92, "v", "gas_station", true);
        addCiv(lotId, bx + 408, by + 102, "attendant_clerk", Math.PI);
        addLoot(lotId, bx + 373, by + 102, "register_cash", { onDesk: true });
        addThemedLoot(lotId, bx + 178, by + 48, ["craft_sixpack", "phone_box"]);
        addThemedLoot(lotId, bx + 178, by + bh - 48, ["tablet_slate", "craft_sixpack", "house_wine"]);
        addCam(lotId, bx + bw - 26, by + 28, Math.PI * 0.78, 0.7, 210);

        // Flush exterior ice chest against solid beer cooler front wall (clear of doors/windows)
        props.push({ kind: "ice_chest", lotId, x: bx + 40, y: by + bh + 1, w: 46, h: 20, orientation: "h" });
        const canopySpec = addGasStationForecourt(lotId, lx, ly, lotSize, lotSize, bx, by, bw, bh, false, false, variantIdx);

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "highway_mart" : isWild ? "apex_fuel" : "route_66",
          tier: 1,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors: dwGas.doors,
          windows: lotWins,
          isIndoor: true,
          fuelCanopies: [canopySpec],
          label: canopySpec.brandName
        });
      } else if (type === "liquor_store") {
        const bx = annexSpec ? annexSpec.partA.x : lx + pad;
        const by = annexSpec ? annexSpec.partA.y : ly + pad;
        const bw = annexSpec ? annexSpec.partA.w : lotSize - pad * 2;
        const bh = annexSpec ? annexSpec.partA.h : lotSize - pad * 2;
        zones.push({ kind: "floor", x: bx, y: by, w: bw, h: bh, theme: "liquor" });
        const lotWins = [];
        const vaultH = 102;
        zones.push({ kind: "vault", x: bx + wt, y: by + wt, w: bw - wt * 2, h: vaultH });

        const rawDoors = [
          { side: "S", x: cx, y: by + bh, w: dwDouble, variant: "double" },
          { side: isWild ? "E" : "W", x: isWild ? bx + bw : bx, y: by + 220, w: dwSingle, variant: "single", canBeWindow: true },
          { side: "N", x: cx, y: by, w: dwSingle, variant: "single" }
        ];
        const dwLiq = prepareDoorsAndWindows(bx, by, bw, bh, wt, rawDoors, [
          { side: "S", x: bx + 84, y: by + bh, w: 64 },
          { side: "S", x: bx + bw - 84, y: by + bh, w: 64 },
          { side: isWild ? "W" : "E", x: isWild ? bx : bx + bw, y: by + 220, w: 64 }
        ]);
        const doors = placeMainPerimeter(bx, by, bw, bh, dwLiq, lotWins, lotId, annexSpec);
        addRoom(lotId, "vault", bx + wt, by + wt, bw - wt * 2, vaultH);
        addRoom(lotId, "main", bx + wt, by + vaultH + wt * 2, bw - wt * 2, bh - vaultH - wt * 3);
        addLockedDoor(lotId, cx - dwSingle / 2, by, dwSingle, wt, "h", 2.7, "Reserve Back Door", "single");
        addPartitionWithLockedDoor(lotId, bx, bw, wt, by + wt + vaultH, wt, cx, dwSingle, 2.7, "Reserve Vault Door", "single");

        addDesk(lotId, cx - 58, by + vaultH + wt * 2 + 46, 116, 22, "h", "liquor", true);
        addCiv(lotId, cx, by + vaultH + wt * 2 + 24, "liquor_clerk", Math.PI / 2);
        addLoot(lotId, cx, by + vaultH + wt * 2 + 57, "register_cash", { onDesk: true });

        // Reserve vault spawns rare_scotch ($680 -> glass-case eligible!) + vintage champagne
        addThemedLoot(lotId, cx - 84, by + 52, ["rare_scotch"]);
        addThemedLoot(lotId, cx + 84, by + 52, ["vintage_champagne", "top_shelf_whiskey"]);
        addThemedLoot(lotId, bx + 54, by + 84, ["rare_scotch", "vintage_champagne"]);

        addThemedLoot(lotId, bx + 52, by + bh - 44, ["craft_sixpack", "house_wine"]);
        addThemedLoot(lotId, bx + bw - 52, by + bh - 44, ["top_shelf_whiskey", "vintage_champagne"]);
        addCam(lotId, bx + bw - 26, by + vaultH + wt * 2 + 24, Math.PI * 0.78, 0.75, 220);

        const lotObj = {
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: isExtreme ? "midnight_liquor" : isWild ? "cellar_9" : "spirits_wine",
          tier: 2,
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "MIDNIGHT LIQUOR" : isWild ? "CELLAR 9" : "SPIRITS & WINE"
        };
        if (annexSpec) attachSouthAnnexWing(lotObj, annexSpec.partA, annexSpec.partB, "liquor", ["house_wine", "top_shelf_whiskey", "vintage_champagne"], annexSpec.shapeTag, lotId, lotWins);
        windows.push(...lotWins);
        lots.push(lotObj);
      } else if (type === "residential_home") {
        // Tier 1 1x1 Single-Story Residential Home with front lawn, stoop, side driveway, backyard & bedroom "vault"
        const resVariant = isExtreme ? "brick_ranch" : isWild ? "craftsman_sage" : "cottage_blue";
        const roofStyle = isWild ? "hipped" : "gable";
        const driveOnEast = !isWild;
        const hasFence = !isWild;
        const bw = 336;
        const bh = 256;
        const bx = driveOnEast ? lx + 84 : lx + 220;
        const by = ly + 208;
        const drvX = driveOnEast ? lx + 436 : lx + 80;
        const drvW = 124;
        const swStrip = 56;

        // Narrow street-edge sidewalk strips (patrol nodes sit at ~48u inside lot edge)
        zones.push({ kind: "sidewalk", x: lx, y: ly, w: lotSize, h: swStrip });
        zones.push({ kind: "sidewalk", x: lx, y: ly + lotSize - swStrip, w: lotSize, h: swStrip });
        zones.push({ kind: "sidewalk", x: lx, y: ly + swStrip, w: swStrip, h: lotSize - swStrip * 2 });
        zones.push({ kind: "sidewalk", x: lx + lotSize - swStrip, y: ly + swStrip, w: swStrip, h: lotSize - swStrip * 2 });

        // Full inner lawn
        zones.push({ kind: "lawn", lotId, x: lx + swStrip, y: ly + swStrip, w: lotSize - swStrip * 2, h: lotSize - swStrip * 2 });

        // Side concrete driveway to South street edge
        zones.push({ kind: "driveway", lotId, x: drvX, y: by + 32, w: drvW, h: (ly + lotSize) - (by + 32), side: "S" });

        // Front & back doors + raised front stoop + walkway + mailbox + rear patio
        const frontDoorX = bx + 144;
        const backDoorX = bx + 144;
        const doorW = 44;
        zones.push({ kind: "porch", lotId, x: frontDoorX - 60, y: by + bh, w: 120, h: 52 });
        zones.push({ kind: "driveway", lotId, x: frontDoorX - 24, y: by + bh + 52, w: 48, h: (ly + lotSize - swStrip) - (by + bh + 52), isWalkway: true });
        props.push({ kind: "porch_post", lotId, x: frontDoorX - 54, y: by + bh + 46 });
        props.push({ kind: "porch_post", lotId, x: frontDoorX + 54, y: by + bh + 46 });
        props.push({ kind: "mailbox", lotId, x: frontDoorX + (driveOnEast ? 40 : -40), y: ly + lotSize - swStrip - 16 });
        zones.push({ kind: "porch", lotId, x: backDoorX - 48, y: by - 44, w: 96, h: 44, isPatio: true });

        // Optional wood privacy backyard fence with 100px clear North back gate (76u setback for cop spawn clearance)
        if (hasFence) {
          const fx0 = lx + 76;
          const fx1 = lx + lotSize - 76;
          const fy0 = ly + 76;
          const fy1 = by;
          const ft = 8;
          const gateCx = (fx0 + fx1) / 2;
          walls.push({ x: fx0, y: fy0, w: (gateCx - 50) - fx0, h: ft, kind: "yard_fence", style: "wood_privacy" });
          walls.push({ x: gateCx + 50, y: fy0, w: fx1 - (gateCx + 50), h: ft, kind: "yard_fence", style: "wood_privacy" });
          walls.push({ x: fx0, y: fy0 + ft, w: ft, h: fy1 - (fy0 + ft), kind: "yard_fence", style: "wood_privacy" });
          walls.push({ x: fx1 - ft, y: fy0 + ft, w: ft, h: fy1 - (fy0 + ft), kind: "yard_fence", style: "wood_privacy" });
          if (bx > fx0 + ft) {
            walls.push({ x: fx0 + ft, y: fy1, w: bx - (fx0 + ft), h: ft, kind: "yard_fence", style: "wood_privacy" });
          }
        }
        if (hasFence) {
          props.push({ kind: "grill", lotId, x: backDoorX - 92, y: by - 34, w: 26, h: 18 });
        }
        if (isWild || isExtreme) {
          props.push({ kind: "patio_table", lotId, x: bx + 236, y: by - 68, w: 40, h: 28 });
        }

        // House perimeter walls, sash windows, and painted wood exterior doors
        const rawDoors = [
          { side: "S", x: frontDoorX, y: by + bh, w: doorW, variant: "single" },
          { side: "N", x: backDoorX, y: by, w: doorW, variant: "single" }
        ];
        const rawWins = [
          { side: "S", x: bx + 64, y: by + bh, w: 48 },
          { side: "S", x: bx + 258, y: by + bh, w: 48 },
          { side: "N", x: bx + 224, y: by, w: 40 },
          { side: "W", x: bx, y: by + 104, w: 44 }
        ];
        const lotWins = [];
        addBuildingPerimeter(walls, bx, by, bw, bh, wt, rawDoors, rawWins, lotWins, lotId);
        addLockedDoor(lotId, frontDoorX - doorW / 2, by + bh - wt, doorW, wt, "h", 1.9, "Front Door", "single", true, "residential");
        addLockedDoor(lotId, backDoorX - doorW / 2, by, doorW, wt, "h", 1.9, "Back Patio Door", "single", true, "residential");

        // Interior split: Living Room/Kitchen (main) & Master Bedroom (vault) with 76px clear doorway
        const partX = bx + 180;
        zones.push({ kind: "floor", x: bx + wt, y: by + wt, w: 164, h: 72, theme: "res_tile" });
        zones.push({ kind: "floor", x: bx + wt, y: by + wt + 72, w: 164, h: 152, theme: "res_hardwood" });
        zones.push({ kind: "floor", x: partX + wt, y: by + wt, w: 124, h: 224, theme: "res_carpet" });
        addRoom(lotId, "main", bx + wt, by + wt, 164, 224);
        addRoom(lotId, "vault", partX + wt, by + wt, 124, 224);
        addVerticalPartitionWithLockedDoor(lotId, by, bh, wt, partX, wt, by + 182, 76, 2.0, "Bedroom Door", "double_res", "residential");

        // Living Room / Kitchen furniture & unalarmed surfaceY loot
        props.push({ kind: "kitchen_counter", lotId, x: bx + 18, y: by + 18, w: 82, h: 24, wallSide: "N" });
        addLoot(lotId, bx + 40, by + 30, pickByRarity(["craft_sixpack", "house_wine", "top_shelf_whiskey"]), { surfaceY: 26.0, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "main";
        addLoot(lotId, bx + 78, by + 30, pickByRarity(["cash_box", "phone_box", "house_wine"]), { surfaceY: 26.0, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "main";

        props.push({ kind: "sofa", lotId, x: bx + 18, y: by + 144, w: 26, h: 64, wallSide: "W" });
        props.push({ kind: "coffee_table", lotId, x: bx + 56, y: by + 156, w: 22, h: 40 });
        addLoot(lotId, bx + 67, by + 176, pickByRarity(["phone_box", "tablet_slate", "cash_box", "craft_sixpack", "top_shelf_whiskey"]), { surfaceY: 14.5, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "main";

        props.push({ kind: "tv_stand", lotId, x: bx + 156, y: by + 68, w: 22, h: 52, wallSide: "E" });
        addLoot(lotId, bx + 167, by + 94, pickByRarity(["tablet_slate", "laptop_case", "phone_box", "camera_rig"]), { surfaceY: 18.0, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "main";

        // Master Bedroom ("vault") furniture & high-value unalarmed surfaceY loot
        props.push({ kind: "bed", lotId, x: bx + 256, y: by + 26, w: 62, h: 52, wallSide: "E" });
        props.push({ kind: "nightstand", lotId, x: bx + 294, y: by + 84, w: 24, h: 24, wallSide: "E" });
        addLoot(lotId, bx + 306, by + 96, pickByRarity(["watch_tray", "gold_bracelet", "ruby_ring", "pearl_necklace"]), { surfaceY: 19.5, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "vault";

        props.push({ kind: "dresser", lotId, x: bx + 294, y: by + 132, w: 24, h: 58, wallSide: "E" });
        addLoot(lotId, bx + 306, by + 148, pickByRarity(["diamond_case", "emerald_brooch", "vr_headset", "drone_pack", "laptop_case"]), { surfaceY: 27.0, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "vault";
        addLoot(lotId, bx + 306, by + 174, pickByRarity(["armored_bag", "cash_box", "vintage_champagne", "camera_rig"]), { surfaceY: 27.0, alarmed: false });
        lootSockets[lootSockets.length - 1].roomKind = "vault";

        // Unoccupied home (0 clerks, 0 guards, 0 civilians) with exterior porch cam + interior living room cam
        addCam(lotId, frontDoorX + 50, by + bh + 4, driveOnEast ? Math.PI * 0.35 : Math.PI * 0.65, 0.72, 195, { isExterior: true, mountY: 73 });
        addCam(lotId, bx + wt + 12, by + bh - wt - 12, -Math.PI * 0.25, 0.65, 180);

        windows.push(...lotWins);
        lots.push({
          id: lotId,
          gx: fp.gx,
          gy: fp.gy,
          spanW: 1,
          spanH: 1,
          tileCount: 1,
          clusterShape: "1x1",
          missingCorner: null,
          cells: fp.cells || [],
          sidewalkRects: [{ x: lx, y: ly, w: lotSize, h: lotSize }],
          gapMode: null,
          type,
          variant: resVariant,
          roofStyle,
          driveOnEast,
          tier: 1,
          archetypeKey: "residential_home:t1",
          rect: { x: lx, y: ly, w: lotSize, h: lotSize },
          buildingRect: { x: bx, y: by, w: bw, h: bh },
          doors: rawDoors,
          windows: lotWins,
          isIndoor: true,
          label: isExtreme ? "OAK RANCH" : isWild ? "CEDAR HOUSE" : "MAPLE COTTAGE"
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

    // Normalize every lot to expose buildingParts, sidewalkRects, and tileCount
    for (const lot of lots) {
      if (!Array.isArray(lot.buildingParts)) {
        const parts = [];
        if (lot.buildingRect) parts.push(lot.buildingRect);
        if (lot.extraRect) parts.push(lot.extraRect);
        lot.buildingParts = parts;
      }
      if (!Array.isArray(lot.sidewalkRects) || !lot.sidewalkRects.length) {
        lot.sidewalkRects = lot.rect ? [lot.rect] : [];
      }
      if (!lot.tileCount) {
        lot.tileCount = Array.isArray(lot.cells) && lot.cells.length ? lot.cells.length : 1;
      }
      const arch = resolveArchetype(lot.type, lot.tier);
      lot.archetypeKey = arch.archetypeKey;
      lot.category = arch.category;
      lot.hasSecuritySystem = Boolean(arch.defaultAlarmed || arch.hasSecurityPanel);
      if (!lot.district) {
        if (lot.isHeroPark) lot.district = "park";
        else if (lot.isHeroTower) lot.district = "downtown";
        else {
          const fpMatch = footprints.find((fp) => fp.gx === lot.gx && fp.gy === lot.gy && fp.type === lot.type);
          if (citySize === "small") {
            if (lot.type === "park") lot.district = "park";
            else if (lot.type === "residential_home") lot.district = "residential";
            else if (fpMatch && fpMatch.district) lot.district = fpMatch.district;
            else lot.district = lot.type === "bank" ? "downtown" : "commercial";
          } else {
            lot.district = (fpMatch && fpMatch.district) || (lot.type === "residential_home" ? "residential" : lot.type === "park" ? "park" : lot.type === "bank" ? "downtown" : "commercial");
          }
        }
      }
      if (forcedTargetFp && lot.gx === forcedTargetFp.gx && lot.gy === forcedTargetFp.gy && lot.type === forcedTargetFp.type) {
        lot.isTrackedTarget = true;
        trackedTargetLotId = lot.id;
      } else {
        lot.isTrackedTarget = false;
      }
    }
    if (trackedTarget && !trackedTargetLotId) {
      const matchLot = lots.find((l) => l.isIndoor && l.archetypeKey === trackedTarget);
      if (matchLot) {
        matchLot.isTrackedTarget = true;
        trackedTargetLotId = matchLot.id;
      }
    }

    // Place one exterior security panel flush against a solid outside wall of every indoor structure
    const securityPanels = [];
    const panelRng = createRng(`${seed}_panels`);
    let panelId = 0;
    const panelSize = 14;
    const panelHalf = panelSize / 2;

    for (const lot of lots) {
      if (lot.isHeroTower) continue;
      const arch = resolveArchetype(lot.type, lot.tier);
      if (!lot.isIndoor || !arch.hasSecurityPanel) continue;
      const rects = lot.buildingParts && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);

      // Group adjacent/overlapping buildingParts into connected components (1 exterior panel per building shell)
      const rectsTouch = (a, b) =>
        a.x <= b.x + b.w + 2 && a.x + a.w + 2 >= b.x &&
        a.y <= b.y + b.h + 2 && a.y + a.h + 2 >= b.y;
      const seenComp = new Array(rects.length).fill(false);
      const rectComps = [];
      for (let i = 0; i < rects.length; i++) {
        if (seenComp[i]) continue;
        const q = [i];
        seenComp[i] = true;
        const comp = [];
        while (q.length) {
          const u = q.shift();
          comp.push(rects[u]);
          for (let v = 0; v < rects.length; v++) {
            if (!seenComp[v] && rectsTouch(rects[u], rects[v])) {
              seenComp[v] = true;
              q.push(v);
            }
          }
        }
        rectComps.push(comp);
      }

      const pointInsideOtherRect = (px, py, selfRect) => {
        for (let i = 0; i < rects.length; i++) {
          const o = rects[i];
          if (o === selfRect) continue;
          if (px > o.x && px < o.x + o.w && py > o.y && py < o.y + o.h) return true;
        }
        return false;
      };

      for (const comp of rectComps) {
        const segsBySide = { N: [], S: [], W: [], E: [] };
        for (const rect of comp) {
          const bx = rect.x;
          const by = rect.y;
          const bw = rect.w;
          const bh = rect.h;
          for (const w of walls) {
            if (w.kind !== "building") continue;
            if (Math.abs(w.y - by) < 1 && Math.abs(w.h - wt) < 1 && w.x >= bx - 1 && w.x + w.w <= bx + bw + 1) {
              const mid = w.x + w.w / 2;
              if (!pointInsideOtherRect(mid, by - 8, rect)) {
                segsBySide.N.push({ side: "N", start: w.x, end: w.x + w.w, len: w.w, rect });
              }
            } else if (Math.abs(w.y - (by + bh - wt)) < 1 && Math.abs(w.h - wt) < 1 && w.x >= bx - 1 && w.x + w.w <= bx + bw + 1) {
              const mid = w.x + w.w / 2;
              if (!pointInsideOtherRect(mid, by + bh + 8, rect)) {
                segsBySide.S.push({ side: "S", start: w.x, end: w.x + w.w, len: w.w, rect });
              }
            } else if (Math.abs(w.x - bx) < 1 && Math.abs(w.w - wt) < 1 && w.y >= by - 1 && w.y + w.h <= by + bh + 1) {
              const mid = w.y + w.h / 2;
              if (!pointInsideOtherRect(bx - 8, mid, rect)) {
                segsBySide.W.push({ side: "W", start: w.y, end: w.y + w.h, len: w.h, rect });
              }
            } else if (Math.abs(w.x - (bx + bw - wt)) < 1 && Math.abs(w.w - wt) < 1 && w.y >= by - 1 && w.y + w.h <= by + bh + 1) {
              const mid = w.y + w.h / 2;
              if (!pointInsideOtherRect(bx + bw + 8, mid, rect)) {
                segsBySide.E.push({ side: "E", start: w.y, end: w.y + w.h, len: w.h, rect });
              }
            }
          }
        }

        const isResHome = lot.type === "residential_home";
        const preferredSides = isResHome ? ["S"] : ["N", "W", "E"];
        const fallbackSides = isResHome ? ["E", "W", "N"] : ["S"];
        const minPrefLen = isResHome ? 32 : 40;
        let candidates = preferredSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= minPrefLen);
        if (!candidates.length) {
          candidates = fallbackSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= minPrefLen);
        }
        if (!candidates.length) {
          candidates = preferredSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= 24);
        }
        if (!candidates.length) {
          candidates = fallbackSides.flatMap((s) => segsBySide[s]).filter((seg) => seg.len >= 24);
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
        const cr = chosen.rect;
        const bx = cr.x;
        const by = cr.y;
        const bw = cr.w;
        const bh = cr.h;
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
    const camLotsById = new Map();
    for (const l of lots) camLotsById.set(l.id, l);
    const camInRect = (c, r, padM = 0) => c.x >= r.x - padM && c.x <= r.x + r.w + padM && c.y >= r.y - padM && c.y <= r.y + r.h + padM;
    const camMatchesPanel = (c, sp, spLot) => {
      if (c.lotId !== sp.lotId) return false;
      if (camInRect(c, sp.structureRect, 0)) return true;
      if (spLot && spLot.type === "residential_home" && c.isExterior && camInRect(c, sp.structureRect, 28)) return true;
      return false;
    };
    for (const sp of securityPanels) {
      const spLot = camLotsById.get(sp.lotId);
      if (!spLot || !resolveArchetype(spLot.type, spLot.tier).hasCameras) continue;
      const r = sp.structureRect;
      const hasCam = cameras.some((c) => camMatchesPanel(c, sp, spLot));
      if (!hasCam) {
        addCam(sp.lotId, r.x + r.w - wt - 12, r.y + r.h - wt - 12, Math.PI * 1.25, 0.6, 195);
      }
    }

    // Keep ALL cameras in Debug City; in normal runs guarantee >= 1 camera per security panel, then fill up to half
    const eligibleCameras = cameras.filter((c) => {
      const cLot = camLotsById.get(c.lotId);
      return !cLot || resolveArchetype(cLot.type, cLot.tier).hasCameras;
    });
    let keptCameras;
    if (isDebug) {
      keptCameras = eligibleCameras.slice();
    } else {
      keptCameras = [];
      const keptSet = new Set();
      for (const sp of securityPanels) {
        const spLot = camLotsById.get(sp.lotId);
        const structCams = eligibleCameras.filter((c) => camMatchesPanel(c, sp, spLot));
        if (structCams.length > 0) {
          const extCams = spLot && spLot.type === "residential_home" ? structCams.filter((c) => c.isExterior) : [];
          const picked = rng.pick(extCams.length ? extCams : structCams);
          if (!keptSet.has(picked)) {
            keptSet.add(picked);
            keptCameras.push(picked);
          }
        }
      }
      const targetCamCount = Math.max(keptCameras.length, Math.floor(eligibleCameras.length / 2));
      const remainingPool = rng.shuffle(eligibleCameras.filter((c) => !keptSet.has(c)));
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
      allDoorCenters.push({
        x: idoor.orientation === "v" ? idoor.x + wt / 2 : idoor.x,
        y: idoor.orientation === "h" ? idoor.y + wt / 2 : idoor.y
      });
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

    // --- Shared Doorway Clearance Apron Helper (exterior, locked, interior doors) ---
    const APRON_LAT = 12;
    const APRON_DEPTH = 68;
    const apronWt = wt || 16;
    const buildDoorwayAprons = () => {
      const aprons = [];
      for (let i = 0; i < lots.length; i++) {
        const lot = lots[i];
        if (!lot || !lot.isIndoor || !lot.doors) continue;
        for (let j = 0; j < lot.doors.length; j++) {
          const d = lot.doors[j];
          const dw = d.w || 68;
          if (d.side === "N") {
            aprons.push({ lotId: lot.id, src: "door:N", x: d.x - dw * 0.5 - APRON_LAT, y: d.y, w: dw + APRON_LAT * 2, h: apronWt + APRON_DEPTH });
          } else if (d.side === "S") {
            aprons.push({ lotId: lot.id, src: "door:S", x: d.x - dw * 0.5 - APRON_LAT, y: d.y - apronWt - APRON_DEPTH, w: dw + APRON_LAT * 2, h: apronWt + APRON_DEPTH });
          } else if (d.side === "W") {
            aprons.push({ lotId: lot.id, src: "door:W", x: d.x, y: d.y - dw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH, h: dw + APRON_LAT * 2 });
          } else if (d.side === "E") {
            aprons.push({ lotId: lot.id, src: "door:E", x: d.x - apronWt - APRON_DEPTH, y: d.y - dw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH, h: dw + APRON_LAT * 2 });
          }
        }
      }
      for (let i = 0; i < lockedDoors.length; i++) {
        const ld = lockedDoors[i];
        if (ld.orientation === "h") {
          aprons.push({ lotId: ld.lotId, src: "locked:h", x: ld.x - APRON_LAT, y: ld.y - APRON_DEPTH, w: ld.w + APRON_LAT * 2, h: ld.h + APRON_DEPTH * 2 });
        } else {
          aprons.push({ lotId: ld.lotId, src: "locked:v", x: ld.x - APRON_DEPTH, y: ld.y - APRON_LAT, w: ld.w + APRON_DEPTH * 2, h: ld.h + APRON_LAT * 2 });
        }
      }
      for (let i = 0; i < interiorDoors.length; i++) {
        const id = interiorDoors[i];
        const iw = id.w || 68;
        if (id.orientation === "h") {
          aprons.push({ lotId: id.lotId || null, src: "int:h", x: id.x - iw * 0.5 - APRON_LAT, y: id.y - APRON_DEPTH, w: iw + APRON_LAT * 2, h: apronWt + APRON_DEPTH * 2 });
        } else {
          aprons.push({ lotId: id.lotId || null, src: "int:v", x: id.x - APRON_DEPTH, y: id.y - iw * 0.5 - APRON_LAT, w: apronWt + APRON_DEPTH * 2, h: iw + APRON_LAT * 2 });
        }
      }
      return aprons;
    };
    const doorwayAprons = buildDoorwayAprons();
    const rectHitsAnyApron = (rx, ry, rw, rh) => {
      for (let i = 0; i < doorwayAprons.length; i++) {
        const a = doorwayAprons[i];
        if (rx < a.x + a.w && rx + rw > a.x && ry < a.y + a.h && ry + rh > a.y) return true;
      }
      return false;
    };

    // Two-zone wall/window clearance helper (shared by counter pass & display unit pass)
    const rectBlocksAnyWindow = (rx, ry, rw, rh) => {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.kind !== "window") continue;
        if (w.w >= w.h) {
          if (rx < w.x + w.w + 2 && rx + rw > w.x - 2) {
            const gap = Math.max(0, w.y - (ry + rh), ry - (w.y + w.h));
            if (gap < 48) return true;
          }
        } else {
          if (ry < w.y + w.h + 2 && ry + rh > w.y - 2) {
            const gap = Math.max(0, w.x - (rx + rw), rx - (w.x + w.w));
            if (gap < 48) return true;
          }
        }
      }
      return false;
    };

    // --- Deterministic Counter Variant Upgrade Pass (L, U, bank_teller, wall_service) ---
    {
      const findDeskRoom = (pr) => {
        const cx = pr.x + pr.w * 0.5;
        const cy = pr.y + pr.h * 0.5;
        return rooms.find((r) => r.lotId === pr.lotId && cx >= r.x - 4 && cx <= r.x + r.w + 4 && cy >= r.y - 4 && cy <= r.y + r.h + 4)
          || rooms.find((r) => cx >= r.x - 4 && cx <= r.x + r.w + 4 && cy >= r.y - 4 && cy <= r.y + r.h + 4)
          || null;
      };
      const findCounterWall = (pr) => {
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w.kind === "counter" && Math.abs(w.x - pr.x) < 1 && Math.abs(w.y - pr.y) < 1 && Math.abs(w.w - pr.w) < 1 && Math.abs(w.h - pr.h) < 1) {
            return w;
          }
        }
        return null;
      };
      const isPrimaryClear = (rx, ry, rw, rh, room, selfWall, ownLootSet, ownCivSet) => {
        if (room && (rx < room.x + 4 || ry < room.y + 4 || rx + rw > room.x + room.w - 4 || ry + rh > room.y + room.h - 4)) return false;
        if (rectHitsAnyApron(rx, ry, rw, rh)) return false;
        if (rectBlocksAnyWindow(rx, ry, rw, rh)) return false;
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w === selfWall) continue;
          if (rx < w.x + w.w + 2 && rx + rw > w.x - 2 && ry < w.y + w.h + 2 && ry + rh > w.y - 2) return false;
        }
        for (let i = 0; i < lootSockets.length; i++) {
          const ls = lootSockets[i];
          if (ownLootSet && ownLootSet.has(ls)) continue;
          if (ls.x >= rx - 10 && ls.x <= rx + rw + 10 && ls.y >= ry - 10 && ls.y <= ry + rh + 10) return false;
        }
        for (let i = 0; i < civilians.length; i++) {
          const civ = civilians[i];
          if (ownCivSet && ownCivSet.has(civ)) continue;
          if (civ.x >= rx - 10 && civ.x <= rx + rw + 10 && civ.y >= ry - 10 && civ.y <= ry + rh + 10) return false;
        }
        return true;
      };
      const CLERK_ROLE_SET = new Set(["teller", "clerk", "jeweler", "pawnbroker", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk"]);
      const STRUCT_WALL_KINDS = new Set(["building", "interior", "vault", "window"]);
      const isStaffSpotClear = (cx, cy, room) => {
        if (room && (cx < room.x + 12 || cy < room.y + 12 || cx > room.x + room.w - 12 || cy > room.y + room.h - 12)) return false;
        if (rectHitsAnyApron(cx - 8, cy - 8, 16, 16)) return false;
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          const pad = w.kind === "counter" ? 10 : 12.5;
          if (cx >= w.x - pad && cx <= w.x + w.w + pad && cy >= w.y - pad && cy <= w.y + w.h + pad) return false;
        }
        return true;
      };
      const getSideClearance = (rx, ry, rw, rh, dir, room, selfWall) => {
        const isH = rw >= rh;
        let gap = Infinity;
        if (room) {
          if (isH) gap = Math.min(gap, dir < 0 ? (ry - room.y) : ((room.y + room.h) - (ry + rh)));
          else gap = Math.min(gap, dir < 0 ? (rx - room.x) : ((room.x + room.w) - (rx + rw)));
        }
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w === selfWall || !STRUCT_WALL_KINDS.has(w.kind)) continue;
          if (isH) {
            if (w.x < rx + rw - 2 && w.x + w.w > rx + 2) {
              if (dir < 0 && w.y + w.h <= ry + 1) gap = Math.min(gap, ry - (w.y + w.h));
              if (dir > 0 && w.y >= ry + rh - 1) gap = Math.min(gap, w.y - (ry + rh));
            }
          } else {
            if (w.y < ry + rh - 2 && w.y + w.h > ry + 2) {
              if (dir < 0 && w.x + w.w <= rx + 1) gap = Math.min(gap, rx - (w.x + w.w));
              if (dir > 0 && w.x >= rx + rw - 1) gap = Math.min(gap, w.x - (rx + rw));
            }
          }
        }
        return gap;
      };
      const hasStaffAisle = (rx, ry, rw, rh, dir, room, selfWall) => {
        const isH = rw >= rh;
        const staffGap = getSideClearance(rx, ry, rw, rh, dir, room, selfWall);
        const frontGap = getSideClearance(rx, ry, rw, rh, -dir, room, selfWall);
        if (staffGap < 28) return false;
        if (frontGap < staffGap - 16 && frontGap < 80) return false;
        for (const distOff of [14, 15, 16, 18, 20]) {
          for (const t of [0.5, 0.3, 0.7, 0.2, 0.8]) {
            const cx = isH ? rx + rw * t : (dir < 0 ? rx - distOff : rx + rw + distOff);
            const cy = isH ? (dir < 0 ? ry - distOff : ry + rh + distOff) : ry + rh * t;
            if (room && (cx < room.x + 12 || cy < room.y + 12 || cx > room.x + room.w - 12 || cy > room.y + room.h - 12)) continue;
            if (rectHitsAnyApron(cx - 8, cy - 8, 16, 16)) continue;
            let hit = false;
            for (let i = 0; i < walls.length; i++) {
              const w = walls[i];
              if (w === selfWall) continue;
              const pad = w.kind === "counter" ? 10 : 12.5;
              if (cx >= w.x - pad && cx <= w.x + w.w + pad && cy >= w.y - pad && cy <= w.y + w.h + pad) { hit = true; break; }
            }
            if (!hit) return true;
          }
        }
        return false;
      };
      const findClearSpotInRoom = (room, pad = 12, selfWall = null) => {
        if (!room) return null;
        for (let yy = room.y + pad + 4; yy <= room.y + room.h - pad - 4; yy += 14) {
          for (let xx = room.x + pad + 4; xx <= room.x + room.w - pad - 4; xx += 14) {
            if (rectHitsAnyApron(xx - pad, yy - pad, pad * 2, pad * 2)) continue;
            let hit = false;
            for (let i = 0; i < walls.length; i++) {
              const w = walls[i];
              if (w === selfWall) continue;
              if (xx >= w.x - pad && xx <= w.x + w.w + pad && yy >= w.y - pad && yy <= w.y + w.h + pad) {
                hit = true;
                break;
              }
            }
            if (!hit) return { x: xx, y: yy };
          }
        }
        return null;
      };
      const alignCivsToCounter = (civList, pr, prefDir, room) => {
        if (!civList || !civList.length) return;
        const isH = pr.orientation !== "v" && pr.w >= pr.h;
        const faceAng = isH ? (prefDir < 0 ? Math.PI / 2 : -Math.PI / 2) : (prefDir < 0 ? 0 : Math.PI);
        const count = civList.length;
        const fracs = count === 1 ? [0.5] : count === 2 ? [0.28, 0.72] : [0.22, 0.5, 0.78];
        const used = [];
        const isFree = (cx, cy) => {
          if (!isStaffSpotClear(cx, cy, room)) return false;
          for (let i = 0; i < used.length; i++) {
            if (Math.hypot(used[i].x - cx, used[i].y - cy) < 18) return false;
          }
          return true;
        };
        for (let ci = 0; ci < count; ci++) {
          const civ = civList[ci];
          const baseT = fracs[ci % fracs.length];
          const tOrder = [baseT, 0.5, 0.3, 0.7, 0.18, 0.82, 0.1, 0.9];
          let placed = null;
          for (const distOff of [14, 15, 16, 18, 22, 26]) {
            for (const t of tOrder) {
              const cx = isH ? pr.x + pr.w * t : (prefDir < 0 ? pr.x - distOff : pr.x + pr.w + distOff);
              const cy = isH ? (prefDir < 0 ? pr.y - distOff : pr.y + pr.h + distOff) : pr.y + pr.h * t;
              if (isFree(cx, cy)) { placed = { x: cx, y: cy }; break; }
            }
            if (placed) break;
          }
          if (placed) {
            civ.x = placed.x;
            civ.y = placed.y;
            civ.facing = faceAng;
            used.push(placed);
          }
        }
      };

      // --- Primary Counter Clearance Pass (Shift -> Shorten+Shift -> Rotate 90 -> Fallback Remove) ---
      const initialDesks = props.filter((pr) => pr.kind === "desk");
      for (const pr of initialDesks) {
        if (!rectHitsAnyApron(pr.x, pr.y, pr.w, pr.h)) continue;
        const room = findDeskRoom(pr);
        const cw = findCounterWall(pr);
        const origCx = pr.x + pr.w * 0.5;
        const origCy = pr.y + pr.h * 0.5;
        const isH = pr.orientation !== "v" && pr.w >= pr.h;

        const ownLoot = [];
        for (let i = 0; i < lootSockets.length; i++) {
          const ls = lootSockets[i];
          if (ls.onDesk && ls.lotId === pr.lotId && ls.x >= pr.x - 6 && ls.x <= pr.x + pr.w + 6 && ls.y >= pr.y - 6 && ls.y <= pr.y + pr.h + 6) {
            ownLoot.push(ls);
          }
        }
        const ownLootSet = new Set(ownLoot);
        const ownCivs = [];
        const maxSpan = Math.max(pr.w, pr.h) * 0.55 + 34;
        for (let i = 0; i < civilians.length; i++) {
          const civ = civilians[i];
          if (civ.lotId !== pr.lotId) continue;
          const d = Math.hypot(civ.x - origCx, civ.y - origCy);
          if (d <= maxSpan) ownCivs.push(civ);
        }
        const ownCivSet = new Set(ownCivs);
        let dirSum = 0;
        for (const civ of ownCivs) {
          dirSum += isH ? (civ.y <= origCy ? -1 : 1) : (civ.x <= origCx ? -1 : 1);
        }
        const prefDir = dirSum > 0 ? 1 : -1;

        const pickBest = (candidates, isRotated = false) => {
          let best = null;
          let bestScore = Infinity;
          let bestDir = prefDir;
          for (let i = 0; i < candidates.length; i++) {
            const c = candidates[i];
            if (!isPrimaryClear(c.x, c.y, c.w, c.h, room, cw, ownLootSet, ownCivSet)) continue;
            const wantDir = isRotated
              ? (getSideClearance(c.x, c.y, c.w, c.h, -1, room, cw) <= getSideClearance(c.x, c.y, c.w, c.h, 1, room, cw) ? -1 : 1)
              : prefDir;
            if (ownCivs.length && !hasStaffAisle(c.x, c.y, c.w, c.h, wantDir, room, cw)) continue;
            const d = Math.hypot((c.x + c.w * 0.5) - origCx, (c.y + c.h * 0.5) - origCy);
            if (d < bestScore) { bestScore = d; best = c; bestDir = wantDir; }
          }
          return best ? { rect: best, dir: bestDir } : null;
        };

        let chosen = null;
        let chosenDir = prefDir;

        // 1. Shift (perpendicular, parallel, then 2D grid)
        if (room) {
          const shiftCands = [];
          for (let off = 8; off <= 120; off += 8) {
            if (isH) {
              shiftCands.push({ x: pr.x, y: pr.y + off, w: pr.w, h: pr.h });
              shiftCands.push({ x: pr.x, y: pr.y - off, w: pr.w, h: pr.h });
            } else {
              shiftCands.push({ x: pr.x + off, y: pr.y, w: pr.w, h: pr.h });
              shiftCands.push({ x: pr.x - off, y: pr.y, w: pr.w, h: pr.h });
            }
          }
          for (let off = 16; off <= 128; off += 16) {
            if (isH) {
              shiftCands.push({ x: pr.x + off, y: pr.y, w: pr.w, h: pr.h });
              shiftCands.push({ x: pr.x - off, y: pr.y, w: pr.w, h: pr.h });
            } else {
              shiftCands.push({ x: pr.x, y: pr.y + off, w: pr.w, h: pr.h });
              shiftCands.push({ x: pr.x, y: pr.y - off, w: pr.w, h: pr.h });
            }
          }
          for (let dy = -112; dy <= 112; dy += 16) {
            for (let dx = -112; dx <= 112; dx += 16) {
              if (dx === 0 && dy === 0) continue;
              shiftCands.push({ x: pr.x + dx, y: pr.y + dy, w: pr.w, h: pr.h });
            }
          }
          const r1 = pickBest(shiftCands);
          if (r1) { chosen = r1.rect; chosenDir = r1.dir; }

          // 2. Shorten + Shift
          if (!chosen) {
            const origLen = isH ? pr.w : pr.h;
            const lens = [...new Set([Math.max(64, origLen - 16), Math.max(52, origLen - 32), Math.max(44, origLen - 48)])].filter((l) => l < origLen);
            const shortCands = [];
            for (const nl of lens) {
              for (const anchor of [0, 0.5, 1]) {
                const bx = isH ? pr.x + (pr.w - nl) * anchor : pr.x;
                const by = isH ? pr.y : pr.y + (pr.h - nl) * anchor;
                const nw = isH ? nl : pr.w;
                const nh = isH ? pr.h : nl;
                shortCands.push({ x: bx, y: by, w: nw, h: nh });
                for (let off = 16; off <= 96; off += 16) {
                  shortCands.push({ x: bx + off, y: by, w: nw, h: nh });
                  shortCands.push({ x: bx - off, y: by, w: nw, h: nh });
                  shortCands.push({ x: bx, y: by + off, w: nw, h: nh });
                  shortCands.push({ x: bx, y: by - off, w: nw, h: nh });
                }
              }
            }
            const r2 = pickBest(shortCands);
            if (r2) { chosen = r2.rect; chosenDir = r2.dir; }
          }

          // 3. Rotate 90 degrees + Scan room
          if (!chosen) {
            const rw = pr.h;
            const rh = pr.w;
            const rotCands = [];
            for (let yy = room.y + 4; yy <= room.y + room.h - rh - 4; yy += 16) {
              for (let xx = room.x + 4; xx <= room.x + room.w - rw - 4; xx += 16) {
                rotCands.push({ x: xx, y: yy, w: rw, h: rh });
              }
            }
            const r3 = pickBest(rotCands, true);
            if (r3) { chosen = r3.rect; chosenDir = r3.dir; }
          }
        }

        if (chosen) {
          pr.x = chosen.x;
          pr.y = chosen.y;
          pr.w = chosen.w;
          pr.h = chosen.h;
          pr.orientation = pr.w >= pr.h ? "h" : "v";
          if (cw) {
            cw.x = chosen.x;
            cw.y = chosen.y;
            cw.w = chosen.w;
            cw.h = chosen.h;
          }
          for (const ls of ownLoot) {
            const minX = pr.w >= 28 ? pr.x + 14 : pr.x + pr.w * 0.5;
            const maxX = pr.w >= 28 ? pr.x + pr.w - 14 : pr.x + pr.w * 0.5;
            const minY = pr.h >= 16 ? pr.y + 8 : pr.y + pr.h * 0.5;
            const maxY = pr.h >= 16 ? pr.y + pr.h - 8 : pr.y + pr.h * 0.5;
            ls.x = Math.max(minX, Math.min(maxX, ls.x));
            ls.y = Math.max(minY, Math.min(maxY, ls.y));
          }
          alignCivsToCounter(ownCivs, pr, chosenDir, room);
        } else {
          // 4. Fallback remove counter & release onDesk loot sockets for display_unit pass
          const pIdx = props.indexOf(pr);
          if (pIdx >= 0) props.splice(pIdx, 1);
          if (cw) {
            const wIdx = walls.indexOf(cw);
            if (wIdx >= 0) walls.splice(wIdx, 1);
          }
          for (const ls of ownLoot) {
            ls.onDesk = false;
            const spot = findClearSpotInRoom(room, 14, null);
            if (spot) { ls.x = spot.x; ls.y = spot.y; }
          }
          // ownCivs are re-homed to surviving counters by the post-pass below
        }
      }

      // --- Standalone Counter Wall Clearance Pass (register_cash mini-counters) ---
      const deskPropsNow = props.filter((pr) => pr.kind === "desk");
      const standaloneWalls = walls.filter((w) => {
        if (w.kind !== "counter") return false;
        return !deskPropsNow.some((pr) => Math.abs(pr.x - w.x) < 1 && Math.abs(pr.y - w.y) < 1 && Math.abs(pr.w - w.w) < 1 && Math.abs(pr.h - w.h) < 1);
      });
      for (const cw of standaloneWalls) {
        if (!rectHitsAnyApron(cw.x, cw.y, cw.w, cw.h)) continue;
        const ccx = cw.x + cw.w * 0.5;
        const ccy = cw.y + cw.h * 0.5;
        const room = rooms.find((r) => ccx >= r.x - 4 && ccx <= r.x + r.w + 4 && ccy >= r.y - 4 && ccy <= r.y + r.h + 4) || null;
        let ownLoot = null;
        let bestLD = 16;
        for (let i = 0; i < lootSockets.length; i++) {
          const ls = lootSockets[i];
          const d = Math.hypot(ls.x - ccx, ls.y - ccy);
          if (d < bestLD) { bestLD = d; ownLoot = ls; }
        }
        const ownLootSet = ownLoot ? new Set([ownLoot]) : null;
        let chosen = null;
        let bestDist = Infinity;
        if (room) {
          for (let dy = -144; dy <= 144; dy += 16) {
            for (let dx = -144; dx <= 144; dx += 16) {
              if (dx === 0 && dy === 0) continue;
              const nx = cw.x + dx;
              const ny = cw.y + dy;
              if (!isPrimaryClear(nx, ny, cw.w, cw.h, room, cw, ownLootSet, null)) continue;
              const d = Math.hypot(dx, dy);
              if (d < bestDist) { bestDist = d; chosen = { x: nx, y: ny }; }
            }
          }
          if (!chosen) {
            for (let yy = room.y + 4; yy <= room.y + room.h - cw.h - 4; yy += 16) {
              for (let xx = room.x + 4; xx <= room.x + room.w - cw.w - 4; xx += 16) {
                if (!isPrimaryClear(xx, yy, cw.w, cw.h, room, cw, ownLootSet, null)) continue;
                const d = Math.hypot(xx - cw.x, yy - cw.y);
                if (d < bestDist) { bestDist = d; chosen = { x: xx, y: yy }; }
              }
            }
          }
        }
        if (chosen) {
          cw.x = chosen.x;
          cw.y = chosen.y;
          if (ownLoot) {
            ownLoot.x = chosen.x + cw.w * 0.5;
            ownLoot.y = chosen.y + cw.h * 0.5;
          }
        } else {
          const wIdx = walls.indexOf(cw);
          if (wIdx >= 0) walls.splice(wIdx, 1);
          if (ownLoot) {
            const spot = findClearSpotInRoom(room, 14, null);
            if (spot) { ownLoot.x = spot.x; ownLoot.y = spot.y; }
          }
        }
      }

      const baseDesks = props.filter((pr) => pr.kind === "desk");

      // --- Post-Pass Clerk-to-Counter Alignment Guarantee ---
      for (let ci = 0; ci < civilians.length; ci++) {
        const civ = civilians[ci];
        if (!CLERK_ROLE_SET.has(civ.role)) continue;
        const lotDesks = baseDesks.filter((d) => d.floor !== 1 && d.lotId === civ.lotId);
        if (!lotDesks.length) continue;
        let bestD = null, bestDist = Infinity;
        for (let di = 0; di < lotDesks.length; di++) {
          const d = lotDesks[di];
          const nx = Math.max(d.x, Math.min(civ.x, d.x + d.w));
          const ny = Math.max(d.y, Math.min(civ.y, d.y + d.h));
          const dist = Math.hypot(civ.x - nx, civ.y - ny);
          if (dist < bestDist) { bestDist = dist; bestD = d; }
        }
        if (!bestD) continue;
        const isH = bestD.orientation !== "v" && bestD.w >= bestD.h;
        const dcx = bestD.x + bestD.w * 0.5;
        const dcy = bestD.y + bestD.h * 0.5;
        const civDir = isH ? (civ.y <= dcy ? -1 : 1) : (civ.x <= dcx ? -1 : 1);
        const fx = Math.cos(civ.facing || 0);
        const fy = Math.sin(civ.facing || 0);
        const room = findDeskRoom(bestD);
        const cw = findCounterWall(bestD);
        const negGap = getSideClearance(bestD.x, bestD.y, bestD.w, bestD.h, -1, room, cw);
        const posGap = getSideClearance(bestD.x, bestD.y, bestD.w, bestD.h, 1, room, cw);
        let trueStaffDir;
        if (negGap < posGap - 16 && negGap < 80) trueStaffDir = -1;
        else if (posGap < negGap - 16 && posGap < 80) trueStaffDir = 1;
        else trueStaffDir = isH ? (Math.sin(civ.facing || 0) >= 0 ? -1 : 1) : (Math.cos(civ.facing || 0) >= 0 ? -1 : 1);
        const custNormX = isH ? 0 : -trueStaffDir;
        const custNormY = isH ? -trueStaffDir : 0;
        const dotNorm = fx * custNormX + fy * custNormY;
        const aisleOk = hasStaffAisle(bestD.x, bestD.y, bestD.w, bestD.h, trueStaffDir, room, cw);
        if (bestDist <= 42 && civDir === trueStaffDir && dotNorm >= 0.7 && aisleOk && isStaffSpotClear(civ.x, civ.y, room)) continue;
        // If trueStaffDir lacks a clear staff aisle (e.g. falls inside doorway apron), shift the counter into the open lobby
        if (!aisleOk && room) {
          const ownLoot = lootSockets.filter((ls) => ls.onDesk && ls.lotId === bestD.lotId && ls.x >= bestD.x - 6 && ls.x <= bestD.x + bestD.w + 6 && ls.y >= bestD.y - 6 && ls.y <= bestD.y + bestD.h + 6);
          const ownLootSet = new Set(ownLoot);
          const sibSet = new Set(civilians.filter((c) => c.lotId === bestD.lotId && Math.hypot(c.x - dcx, c.y - dcy) <= Math.max(bestD.w, bestD.h) * 0.55 + 34));
          let moved = null;
          const tryOffsets = [];
          for (const off of [8, 16, 24, 32, 40, 48, 56, 64]) {
            tryOffsets.push(isH ? [0, -trueStaffDir * off] : [-trueStaffDir * off, 0]);
          }
          for (const off of [8, 16, 24, 32, 40, 48]) {
            for (const par of [16, -16, 32, -32]) {
              tryOffsets.push(isH ? [par, -trueStaffDir * off] : [-trueStaffDir * off, par]);
            }
          }
          for (const [dx, dy] of tryOffsets) {
            const nx = bestD.x + dx, ny = bestD.y + dy;
            if (!isPrimaryClear(nx, ny, bestD.w, bestD.h, room, cw, ownLootSet, sibSet)) continue;
            if (hasStaffAisle(nx, ny, bestD.w, bestD.h, trueStaffDir, room, cw)) { moved = { x: nx, y: ny, dx, dy }; break; }
          }
          if (moved) {
            bestD.x = moved.x; bestD.y = moved.y;
            if (cw) { cw.x = moved.x; cw.y = moved.y; }
            for (const ls of ownLoot) { ls.x += moved.dx; ls.y += moved.dy; }
          }
        }
        // Re-anchor strictly on trueStaffDir facing outward into the open customer lobby (NEVER flip to lobby side)
        const faceAng = isH ? (trueStaffDir < 0 ? Math.PI / 2 : -Math.PI / 2) : (trueStaffDir < 0 ? 0 : Math.PI);
        const tOrder = [0.5, 0.25, 0.75, 0.35, 0.65, 0.15, 0.85, 0.1, 0.9];
        let placed = null;
        for (const distOff of [14, 15, 16, 18, 22, 26]) {
          for (const t of tOrder) {
            const cx = isH ? bestD.x + bestD.w * t : (trueStaffDir < 0 ? bestD.x - distOff : bestD.x + bestD.w + distOff);
            const cy = isH ? (trueStaffDir < 0 ? bestD.y - distOff : bestD.y + bestD.h + distOff) : bestD.y + bestD.h * t;
            if (!isStaffSpotClear(cx, cy, room)) continue;
            const stacked = civilians.some((other) => other !== civ && Math.hypot(other.x - cx, other.y - cy) < 16);
            if (!stacked) { placed = { x: cx, y: cy }; break; }
          }
          if (placed) break;
        }
        if (!placed) {
          for (const distOff of [14, 15, 16, 18, 22, 26]) {
            for (const t of tOrder) {
              const cx = isH ? bestD.x + bestD.w * t : (trueStaffDir < 0 ? bestD.x - distOff : bestD.x + bestD.w + distOff);
              const cy = isH ? (trueStaffDir < 0 ? bestD.y - distOff : bestD.y + bestD.h + distOff) : bestD.y + bestD.h * t;
              if (isStaffSpotClear(cx, cy, room)) { placed = { x: cx, y: cy }; break; }
            }
            if (placed) break;
          }
        }
        if (placed) {
          civ.x = placed.x;
          civ.y = placed.y;
          civ.facing = faceAng;
        }
      }
      const wingClear = (wx, wy, ww, wh, room, parentPr) => {
        if (wx < room.x + 2 || wy < room.y + 2 || wx + ww > room.x + room.w - 2 || wy + wh > room.y + room.h - 2) return false;
        if (rectHitsAnyApron(wx, wy, ww, wh)) return false;
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w.kind === "counter" && Math.abs(w.x - parentPr.x) < 1 && Math.abs(w.y - parentPr.y) < 1 && Math.abs(w.w - parentPr.w) < 1 && Math.abs(w.h - parentPr.h) < 1) {
            continue;
          }
          if (wx < w.x + w.w + 2 && wx + ww > w.x - 2 && wy < w.y + w.h + 2 && wy + wh > w.y - 2) return false;
        }
        for (let i = 0; i < civilians.length; i++) {
          const civ = civilians[i];
          if (civ.x >= wx - 12 && civ.x <= wx + ww + 12 && civ.y >= wy - 12 && civ.y <= wy + wh + 12) return false;
        }
        for (let i = 0; i < lootSockets.length; i++) {
          const ls = lootSockets[i];
          if (ls.x >= wx - 12 && ls.x <= wx + ww + 12 && ls.y >= wy - 12 && ls.y <= wy + wh + 12) return false;
        }
        return true;
      };
      const getClerkDir = (pr) => {
        const dcx = pr.x + pr.w * 0.5;
        const dcy = pr.y + pr.h * 0.5;
        const isH = pr.orientation !== "v" && pr.w >= pr.h;
        let best = null;
        let bestD = 90;
        for (let i = 0; i < civilians.length; i++) {
          const civ = civilians[i];
          if (civ.lotId !== pr.lotId) continue;
          const d = Math.hypot(civ.x - dcx, civ.y - dcy);
          if (d < bestD) { bestD = d; best = civ; }
        }
        if (best) return isH ? (best.y <= dcy ? -1 : 1) : (best.x <= dcx ? -1 : 1);
        return -1;
      };
      const addWing = (parentPr, wx, wy, ww, wh, variant, joinSide) => {
        walls.push({ x: wx, y: wy, w: ww, h: wh, kind: "counter" });
        props.push({
          kind: "desk",
          x: wx,
          y: wy,
          w: ww,
          h: wh,
          orientation: ww >= wh ? "h" : "v",
          style: parentPr.style,
          hasRegister: false,
          lotId: parentPr.lotId,
          counterVariant: variant,
          counterRole: "wing",
          joinSide
        });
      };

      for (const pr of baseDesks) {
        const lot = lotsByIdMap.get(pr.lotId);
        const room = findDeskRoom(pr);
        const arch = lot ? resolveArchetype(lot.type, lot.tier) : null;
        if (!lot || !lot.isIndoor || !room || !arch || !arch.hasCommercialCounters) {
          pr.counterVariant = "wall_service";
          pr.counterRole = "main";
          continue;
        }
        const isH = pr.orientation !== "v" && pr.w >= pr.h;
        const prefDir = getClerkDir(pr);

        if (lot.type === "bank" || (lot.type === "liquor_store" && (lot.tier >= 2 || lot.variant === "cellar_9" || lot.variant === "midnight_liquor"))) {
          pr.counterVariant = "bank_teller";
          pr.counterRole = "main";
          pr.tellerBays = Math.max(2, Math.min(4, Math.floor(Math.max(pr.w, pr.h) / 42)));
          continue;
        }

        const tryU =
          lot.type === "jewelry" ||
          lot.type === "liquor_store" ||
          (lot.type === "gas_station" && lot.tier >= 2 && room.w >= 260 && room.h >= 180) ||
          (lot.type === "electronics" && Math.max(pr.w, pr.h) >= 110 && room.w >= 260 && room.h >= 240);

        let placed = false;
        if (tryU) {
          const wThick = 20;
          outerU: for (const wLen of [46, 36, 28]) {
            for (const dir of [prefDir, -prefDir]) {
              if (isH) {
                const wy = dir < 0 ? pr.y - wLen : pr.y + pr.h;
                const jSide = dir < 0 ? "S" : "N";
                const leftW = { x: pr.x, y: wy, w: wThick, h: wLen };
                const rightW = { x: pr.x + pr.w - wThick, y: wy, w: wThick, h: wLen };
                if (wingClear(leftW.x, leftW.y, leftW.w, leftW.h, room, pr) && wingClear(rightW.x, rightW.y, rightW.w, rightW.h, room, pr)) {
                  addWing(pr, leftW.x, leftW.y, leftW.w, leftW.h, "U", jSide);
                  addWing(pr, rightW.x, rightW.y, rightW.w, rightW.h, "U", jSide);
                  pr.counterVariant = "U";
                  pr.counterRole = "main";
                  placed = true;
                  break outerU;
                }
              } else {
                const wx = dir < 0 ? pr.x - wLen : pr.x + pr.w;
                const jSide = dir < 0 ? "E" : "W";
                const topW = { x: wx, y: pr.y, w: wLen, h: wThick };
                const botW = { x: wx, y: pr.y + pr.h - wThick, w: wLen, h: wThick };
                if (wingClear(topW.x, topW.y, topW.w, topW.h, room, pr) && wingClear(botW.x, botW.y, botW.w, botW.h, room, pr)) {
                  addWing(pr, topW.x, topW.y, topW.w, topW.h, "U", jSide);
                  addWing(pr, botW.x, botW.y, botW.w, botW.h, "U", jSide);
                  pr.counterVariant = "U";
                  pr.counterRole = "main";
                  placed = true;
                  break outerU;
                }
              }
            }
          }
        }

        if (!placed && (lot.type === "corner_store" || lot.type === "pawn_shop" || lot.type === "electronics" || lot.type === "restaurant" || lot.type === "gas_station" || tryU)) {
          const wThick = 22;
          outerL: for (const wLen of [52, 38, 28]) {
            for (const dir of [prefDir, -prefDir]) {
              for (const end of [0, 1]) {
                if (isH) {
                  const wy = dir < 0 ? pr.y - wLen : pr.y + pr.h;
                  const wx = end === 0 ? pr.x : pr.x + pr.w - wThick;
                  const jSide = dir < 0 ? "S" : "N";
                  if (wingClear(wx, wy, wThick, wLen, room, pr)) {
                    addWing(pr, wx, wy, wThick, wLen, "L", jSide);
                    pr.counterVariant = "L";
                    pr.counterRole = "main";
                    placed = true;
                    break outerL;
                  }
                } else {
                  const wx = dir < 0 ? pr.x - wLen : pr.x + pr.w;
                  const wy = end === 0 ? pr.y : pr.y + pr.h - wThick;
                  const jSide = dir < 0 ? "E" : "W";
                  if (wingClear(wx, wy, wLen, wThick, room, pr)) {
                    addWing(pr, wx, wy, wLen, wThick, "L", jSide);
                    pr.counterVariant = "L";
                    pr.counterRole = "main";
                    placed = true;
                    break outerL;
                  }
                }
              }
            }
          }
        }

        if (!placed) {
          pr.counterVariant = "wall_service";
          pr.counterRole = "main";
        }
      }
    }

    // --- Intentional Countertop Loot Displays on Eligible L / U Counter Wings ---
    {
      const WING_LOOT_POOLS = {
        jewelry: ["watch_tray", "gold_bracelet", "pearl_necklace", "ruby_ring", "diamond_case"],
        electronics: ["phone_box", "tablet_slate", "camera_rig", "vr_headset", "laptop_case"],
        pawn_shop: ["watch_tray", "gold_bracelet", "camera_rig", "silver_ingot", "mint_coins"],
        corner_store: ["phone_box", "watch_tray", "cash_box", "tablet_slate"],
        restaurant: ["house_wine", "top_shelf_whiskey", "vintage_champagne", "cash_box"],
        gas_station: ["craft_sixpack", "phone_box", "cash_box", "house_wine"],
        liquor_store: ["house_wine", "top_shelf_whiskey", "vintage_champagne", "craft_sixpack"]
      };
      const wingProps = props.filter(
        (pr) => pr.kind === "desk" && pr.counterRole === "wing" && (pr.counterVariant === "L" || pr.counterVariant === "U")
      );
      for (const wg of wingProps) {
        const lot = lotsByIdMap.get(wg.lotId);
        const arch = lot ? resolveArchetype(lot.type, lot.tier) : null;
        if (!lot || !lot.isIndoor || !arch || !arch.hasCommercialCounters) continue;
        const rawPool = WING_LOOT_POOLS[lot.type];
        if (!rawPool) continue;
        const span = Math.max(wg.w, wg.h);
        if (span < 28) continue;
        const validPool = rawPool.filter((id) => ITEMS[id] && id !== "register_cash" && id !== "atm_cash");
        const pool = validPool.length ? validPool : getLootPoolForRoom(lot, "main");
        if (!pool.length) continue;

        const horiz = wg.w >= wg.h;
        const cx = wg.x + wg.w * 0.5;
        const cy = wg.y + wg.h * 0.5;
        const cands = span >= 46 && (lot.type === "jewelry" || lot.type === "electronics")
          ? (horiz ? [{ x: cx - 11, y: cy }, { x: cx + 11, y: cy }] : [{ x: cx, y: cy - 11 }, { x: cx, y: cy + 11 }])
          : [{ x: cx, y: cy }];

        for (const c of cands) {
          let blocked = false;
          for (let i = 0; i < lootSockets.length; i++) {
            const s = lootSockets[i];
            if (Math.hypot(s.x - c.x, s.y - c.y) < 26) { blocked = true; break; }
          }
          if (blocked) continue;
          for (let i = 0; i < civilians.length; i++) {
            const civ = civilians[i];
            if (Math.hypot(civ.x - c.x, civ.y - c.y) < 26) { blocked = true; break; }
          }
          if (blocked) continue;
          const itemId = pool[Math.floor(rng.next() * pool.length)];
          addLoot(wg.lotId, c.x, c.y, itemId, { onDesk: true });
          const sock = lootSockets[lootSockets.length - 1];
          sock.onCounterWing = true;
          sock.roomKind = "main";
        }
      }
    }

    // Boost loot density using structured multi-slot display units (2-3 items) + single fallbacks
    const displayUnits = [];
    let displayUnitCounter = 0;

    // Two-zone wall/window clearance helpers (flush <= 4 on solid non-window walls OR freestanding >= 48)
    const nearestBuildingWallGap = (rx, ry, rw, rh) => {
      let minGap = Infinity;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.kind !== "building") continue;
        if (w.w >= w.h) {
          if (rx < w.x + w.w && rx + rw > w.x) {
            const gap = Math.max(0, w.y - (ry + rh), ry - (w.y + w.h));
            if (gap < minGap) minGap = gap;
          }
        } else {
          if (ry < w.y + w.h && ry + rh > w.y) {
            const gap = Math.max(0, w.x - (rx + rw), rx - (w.x + w.w));
            if (gap < minGap) minGap = gap;
          }
        }
      }
      return minGap;
    };

    const isInWallDeadZone = (rx, ry, rw, rh) => {
      if (rectBlocksAnyWindow(rx, ry, rw, rh)) return true;
      const g = nearestBuildingWallGap(rx, ry, rw, rh);
      return g > 4 && g < 48;
    };

    const COUNTER_DISPLAY_CLEAR = 44;
    const rectEdgeDist = (ax, ay, aw, ah, bx, by, bw, bh) =>
      Math.max(
        Math.max(0, bx - (ax + aw), ax - (bx + bw)),
        Math.max(0, by - (ay + ah), ay - (by + bh))
      );
    const rectNearAnyCounter = (rx, ry, rw, rh, minDist = COUNTER_DISPLAY_CLEAR) => {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.kind !== "counter") continue;
        if (rectEdgeDist(rx, ry, rw, rh, w.x, w.y, w.w, w.h) < minDist) return true;
      }
      return false;
    };

    const unitHitsObstacle = (cx, cy, uw, uh, doorPad = 46, corrs = null, ignoreUnitId = null) => {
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
      // Reject if overlapping any wall/pillar or within walkable clearance of any counter
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.kind === "counter") {
          if (rectEdgeDist(cx - halfW, cy - halfH, uw, uh, w.x, w.y, w.w, w.h) < COUNTER_DISPLAY_CLEAR) return true;
          continue;
        }
        if (cx + halfW + 0.5 > w.x && cx - halfW - 0.5 < w.x + w.w && cy + halfH + 0.5 > w.y && cy - halfH - 0.5 < w.y + w.h) return true;
      }
      // Reject if overlapping any civilian
      for (let i = 0; i < civilians.length; i++) {
        const civ = civilians[i];
        if (cx + halfW + 14 > civ.x && cx - halfW - 14 < civ.x + 1 && cy + halfH + 14 > civ.y && cy - halfH - 14 < civ.y + 1) return true;
      }
      // Reject if overlapping any existing loot socket (not belonging to ignored unit)
      for (let i = 0; i < lootSockets.length; i++) {
        const s = lootSockets[i];
        if (ignoreUnitId && s.displayUnitId === ignoreUnitId) continue;
        if (Math.abs(s.x - cx) < halfW + 14 && Math.abs(s.y - cy) < halfH + 14) return true;
      }
      // Reject if overlapping another display unit
      for (let i = 0; i < displayUnits.length; i++) {
        const u = displayUnits[i];
        if (ignoreUnitId && u.id === ignoreUnitId) continue;
        if (cx + halfW + 10 > u.x && cx - halfW - 10 < u.x + u.w && cy + halfH + 10 > u.y && cy - halfH - 10 < u.y + u.h) return true;
      }
      return false;
    };

    const roomCorridorsMap = new Map();
    for (const room of rooms) {
      const lot = lotsByIdMap.get(room.lotId);
      const arch = lot ? resolveArchetype(lot.type, lot.tier) : null;
      if (!lot || !lot.isIndoor || !arch || !arch.hasDisplayUnits) continue;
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

      // 1. Prefer structured multi-slot (2-3 item) display units flush against solid non-window walls OR freestanding with full >= 48 aisles
      const unitSpots = [];
      const unitStep = 88;
      const tryPushSpot = (cx, cy, slots, horiz, isFreestanding = false) => {
        const longSpan = slots === 3 ? 82 : 56;
        const uw = horiz ? longSpan : 20;
        const uh = horiz ? 20 : longSpan;
        if (cx - uw / 2 < room.x + 0.5 || cx + uw / 2 > room.x + room.w - 0.5) return;
        if (cy - uh / 2 < room.y + 0.5 || cy + uh / 2 > room.y + room.h - 0.5) return;
        if (isInWallDeadZone(cx - uw / 2, cy - uh / 2, uw, uh)) return;
        unitSpots.push({ cx, cy, uw, uh, slots, horiz, isFreestanding });
      };

      const prefSlots = room.kind === "vault" ? [3, 2] : [2, 3];
      for (const slots of prefSlots) {
        if (!isNarrow || room.h < 160) {
          for (let x = room.x + 56; x <= room.x + room.w - 56; x += unitStep) {
            tryPushSpot(x, room.y + 11, slots, true, false);
            tryPushSpot(x, room.y + room.h - 11, slots, true, false);
          }
        }
        if (!isNarrow || room.w < 160) {
          for (let y = room.y + 56; y <= room.y + room.h - 56; y += unitStep) {
            tryPushSpot(room.x + 11, y, slots, false, false);
            tryPushSpot(room.x + room.w - 11, y, slots, false, false);
          }
        }
      }
      // Freestanding central gondola / showcase islands in spacious non-vault rooms
      if (room.kind !== "vault" && room.w >= 180 && room.h >= 180) {
        const islandSlots = 2;
        for (const horiz of [true, false]) {
          const uw = horiz ? 56 : 20;
          const uh = horiz ? 20 : 56;
          const xMin = room.x + 52 + uw / 2;
          const xMax = room.x + room.w - 52 - uw / 2;
          const yMin = room.y + 52 + uh / 2;
          const yMax = room.y + room.h - 52 - uh / 2;
          if (xMax < xMin || yMax < yMin) continue;
          const midX = (xMin + xMax) * 0.5;
          const midY = (yMin + yMax) * 0.5;
          tryPushSpot(midX, midY, islandSlots, horiz, true);
          if (xMax - xMin >= 110) {
            tryPushSpot(midX - 52, midY, islandSlots, horiz, true);
            tryPushSpot(midX + 52, midY, islandSlots, horiz, true);
          }
          if (yMax - yMin >= 110) {
            tryPushSpot(midX, midY - 52, islandSlots, horiz, true);
            tryPushSpot(midX, midY + 52, islandSlots, horiz, true);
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
        if (isInWallDeadZone(sp.cx - uw / 2, sp.cy - uh / 2, uw, uh)) continue;
        if (unitHitsObstacle(sp.cx, sp.cy, uw, uh, 46, corrs)) continue;
        if (sp.isFreestanding) {
          // Ensure full walkable aisle around freestanding islands
          let tooClose = false;
          for (let ui = 0; ui < displayUnits.length; ui++) {
            const u = displayUnits[ui];
            const gx = Math.max(0, u.x - (sp.cx + uw / 2), (sp.cx - uw / 2) - (u.x + u.w));
            const gy = Math.max(0, u.y - (sp.cy + uh / 2), (sp.cy - uh / 2) - (u.y + u.h));
            if (Math.hypot(gx, gy) < 42) { tooClose = true; break; }
          }
          if (tooClose) continue;
        }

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
          placementZone: sp.isFreestanding ? "freestanding" : "wall_flush",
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

      // 2. Fallback: place any remaining needed items strictly wall-flush (gap <= 4) OR freestanding (gap >= 48)
      if (need > 0 && !isNarrow) {
        const candidates = [];
        // Wall-flush single candidates
        for (let x = room.x + 36; x <= room.x + room.w - 36; x += 38) {
          candidates.push({ x, y: room.y + 11 });
          candidates.push({ x, y: room.y + room.h - 11 });
        }
        for (let y = room.y + 36; y <= room.y + room.h - 36; y += 38) {
          candidates.push({ x: room.x + 12, y });
          candidates.push({ x: room.x + room.w - 12, y });
        }
        // Freestanding single candidates (well clear of walls & windows)
        const pad = 62;
        const step = 36;
        for (let cy = room.y + pad; cy <= room.y + room.h - pad; cy += step) {
          for (let cx = room.x + pad; cx <= room.x + room.w - pad; cx += step) {
            candidates.push({ x: cx, y: cy });
          }
        }
        const filteredCands = candidates.filter((c) => {
          if (isInWallDeadZone(c.x - 11, c.y - 10, 22, 20)) return false;
          if (rectHitsCorridors(c.x, c.y, 24, 24, corrs)) return false;
          if (nearAnyDoor(c.x, c.y, 44)) return false;
          if (hitsAnyWall(c.x, c.y, 12)) return false;
          if (nearAnyCiv(c.x, c.y, 28)) return false;
          if (nearAnyLoot(c.x, c.y, LOOT_DENSITY_CONFIG.minLootSpacing)) return false;
          return true;
        });
        shuffleArr(filteredCands);
        for (const c of filteredCands) {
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
      if (!lot || !lot.isIndoor || room.kind === "vault" || !resolveArchetype(lot.type, lot.tier).hasDisplayUnits) continue;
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
    const standalone = lootSockets.filter((s) => {
      if (s.onDesk || s.itemId === "atm_cash" || s.displayUnitId) return false;
      const lLot = lotsByIdMap.get(s.lotId);
      return Boolean(lLot && resolveArchetype(lLot.type, lLot.tier).hasDisplayUnits);
    });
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

    // Post-Wrap Dead-Zone Resolution Pass: ensure ZERO display_units sit in the 5..47 wall/window dead-zone or block a window
    {
      const socketsByDu = new Map();
      for (const s of lootSockets) {
        if (!s.displayUnitId) continue;
        let arr = socketsByDu.get(s.displayUnitId);
        if (!arr) { arr = []; socketsByDu.set(s.displayUnitId, arr); }
        arr.push(s);
      }
      const overlapsSolidWall = (rx, ry, rw, rh) => {
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (rx < w.x + w.w && rx + rw > w.x && ry < w.y + w.h && ry + rh > w.y) return true;
        }
        return false;
      };
      const overlapsAnyCiv = (rx, ry, rw, rh, pad = 13) => {
        const pad2 = pad * pad;
        for (let i = 0; i < civilians.length; i++) {
          const civ = civilians[i];
          const clx = Math.max(rx, Math.min(civ.x, rx + rw));
          const cly = Math.max(ry, Math.min(civ.y, ry + rh));
          const dx = civ.x - clx;
          const dy = civ.y - cly;
          if (dx * dx + dy * dy < pad2) return true;
        }
        return false;
      };
      for (const unit of [...displayUnits]) {
        const ucx = unit.x + unit.w * 0.5;
        const ucy = unit.y + unit.h * 0.5;
        const room = rooms.find((r) => r.lotId === unit.lotId && ucx >= r.x && ucx <= r.x + r.w && ucy >= r.y && ucy <= r.y + r.h)
          || rooms.find((r) => r.lotId === unit.lotId && r.kind === unit.roomKind)
          || null;
        const corrs = room ? (roomCorridorsMap.get(room.id) || []) : [];

        const needsFix =
          isInWallDeadZone(unit.x, unit.y, unit.w, unit.h) ||
          overlapsSolidWall(unit.x, unit.y, unit.w, unit.h) ||
          rectNearAnyCounter(unit.x, unit.y, unit.w, unit.h, COUNTER_DISPLAY_CLEAR) ||
          overlapsAnyCiv(unit.x, unit.y, unit.w, unit.h, 13);
        if (needsFix && room) {
          let resolved = null;
          const uw = unit.w;
          const uh = unit.h;
          // 1) Try wall-flush snap along all 4 room walls ordered by distance
          const wallEdges = [
            { side: "N", dist: Math.abs(unit.y - room.y) },
            { side: "S", dist: Math.abs((room.y + room.h) - (unit.y + uh)) },
            { side: "W", dist: Math.abs(unit.x - room.x) },
            { side: "E", dist: Math.abs((room.x + room.w) - (unit.x + uw)) }
          ].sort((a, b) => a.dist - b.dist);
          const slideOffsets = [0, 22, -22, 44, -44, 66, -66, 88, -88, 110, -110, 132, -132, 160, -160];
          const tryCandidate = (nx, ny) => {
            if (nx < room.x + 0.5 || ny < room.y + 0.5 || nx + uw > room.x + room.w - 0.5 || ny + uh > room.y + room.h - 0.5) return false;
            if (isInWallDeadZone(nx, ny, uw, uh)) return false;
            if (overlapsSolidWall(nx, ny, uw, uh)) return false;
            if (unitHitsObstacle(nx + uw * 0.5, ny + uh * 0.5, uw, uh, 44, corrs, unit.id)) return false;
            return true;
          };
          outerWall: for (const edge of wallEdges) {
            for (const off of slideOffsets) {
              let nx = unit.x;
              let ny = unit.y;
              if (edge.side === "N") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - uw - 1, unit.x + off)); ny = room.y + 1; }
              else if (edge.side === "S") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - uw - 1, unit.x + off)); ny = room.y + room.h - uh - 1; }
              else if (edge.side === "W") { nx = room.x + 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - uh - 1, unit.y + off)); }
              else { nx = room.x + room.w - uw - 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - uh - 1, unit.y + off)); }
              if (tryCandidate(nx, ny)) {
                resolved = { x: nx, y: ny };
                break outerWall;
              }
            }
          }
          // 1b) Try relaxed door clearance wall-flush (down to 34px) in tight vaults/narrow rooms
          if (!resolved) {
            outerRelax: for (const edge of wallEdges) {
              for (const off of slideOffsets) {
                let nx = unit.x;
                let ny = unit.y;
                if (edge.side === "N") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - uw - 1, unit.x + off)); ny = room.y + 1; }
                else if (edge.side === "S") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - uw - 1, unit.x + off)); ny = room.y + room.h - uh - 1; }
                else if (edge.side === "W") { nx = room.x + 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - uh - 1, unit.y + off)); }
                else { nx = room.x + room.w - uw - 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - uh - 1, unit.y + off)); }
                if (nx < room.x + 0.5 || ny < room.y + 0.5 || nx + uw > room.x + room.w - 0.5 || ny + uh > room.y + room.h - 0.5) continue;
                if (isInWallDeadZone(nx, ny, uw, uh) || overlapsSolidWall(nx, ny, uw, uh)) continue;
                if (!unitHitsObstacle(nx + uw * 0.5, ny + uh * 0.5, uw, uh, 30, null, unit.id)) {
                  resolved = { x: nx, y: ny };
                  break outerRelax;
                }
              }
            }
          }
          // 2) Try freestanding aisle grid (>= 50 from room edges)
          if (!resolved) {
            const freeSpots = [];
            for (let ny = room.y + 50; ny <= room.y + room.h - 50 - uh; ny += 18) {
              for (let nx = room.x + 50; nx <= room.x + room.w - 50 - uw; nx += 18) {
                freeSpots.push({ x: nx, y: ny, d: Math.hypot(nx - unit.x, ny - unit.y) });
              }
            }
            freeSpots.sort((a, b) => a.d - b.d);
            for (const fs of freeSpots) {
              if (tryCandidate(fs.x, fs.y)) {
                resolved = { x: fs.x, y: fs.y };
                break;
              }
            }
          }
          // 3) Final fallback: rotate orientation if needed to fit flush along a solid wall
          if (!resolved && room.w > 24 && room.h > 24) {
            const rW = uh;
            const rH = uw;
            const uSocks = socketsByDu.get(unit.id) || [];
            outerRot: for (const edge of wallEdges) {
              for (const off of slideOffsets) {
                let nx = unit.x;
                let ny = unit.y;
                if (edge.side === "N") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - rW - 1, unit.x + off)); ny = room.y + 1; }
                else if (edge.side === "S") { nx = Math.max(room.x + 1, Math.min(room.x + room.w - rW - 1, unit.x + off)); ny = room.y + room.h - rH - 1; }
                else if (edge.side === "W") { nx = room.x + 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - rH - 1, unit.y + off)); }
                else { nx = room.x + room.w - rW - 1; ny = Math.max(room.y + 1, Math.min(room.y + room.h - rH - 1, unit.y + off)); }
                if (nx < room.x + 0.5 || ny < room.y + 0.5 || nx + rW > room.x + room.w - 0.5 || ny + rH > room.y + room.h - 0.5) continue;
                if (isInWallDeadZone(nx, ny, rW, rH) || overlapsSolidWall(nx, ny, rW, rH)) continue;
                if (!unitHitsObstacle(nx + rW * 0.5, ny + rH * 0.5, rW, rH, 28, null, unit.id)) {
                  unit.x = nx;
                  unit.y = ny;
                  unit.w = rW;
                  unit.h = rH;
                  unit.orientation = rW >= rH ? "h" : "v";
                  const spacing = 26;
                  for (let k = 0; k < uSocks.length; k++) {
                    const o = (k - (uSocks.length - 1) / 2) * spacing;
                    uSocks[k].x = nx + rW * 0.5 + (unit.orientation === "h" ? o : 0);
                    uSocks[k].y = ny + rH * 0.5 + (unit.orientation === "v" ? o : 0);
                  }
                  resolved = { x: nx, y: ny, alreadyMoved: true };
                  break outerRot;
                }
              }
            }
          }
          // 3b) Final fallback: full-wall-span scan with original/rotated and compact sizes
          if (!resolved && room.w > 24 && room.h > 24) {
            const uSocks = socketsByDu.get(unit.id) || [];
            const compLong = Math.max(22, uSocks.length <= 1 ? 22 : uSocks.length * 26 + 4);
            const compShort = Math.min(unit.w, unit.h);
            const sizes = [
              { w: unit.w, h: unit.h },
              { w: unit.h, h: unit.w },
              { w: compShort, h: compLong },
              { w: compLong, h: compShort }
            ];
            outerCompact: for (const sz of sizes) {
              const cw = sz.w;
              const ch = sz.h;
              if (cw > room.w - 2 || ch > room.h - 2) continue;
              const buildRange = (lo, hi) => {
                const arr = [];
                if (hi <= lo) { arr.push(lo); return arr; }
                for (let v = lo; v < hi; v += 12) arr.push(v);
                arr.push(hi);
                return arr;
              };
              const xs = buildRange(room.x + 1, room.x + room.w - cw - 1);
              const ys = buildRange(room.y + 1, room.y + room.h - ch - 1);
              const cands = [];
              for (const nx of xs) {
                cands.push({ x: nx, y: room.y + 1 });
                cands.push({ x: nx, y: room.y + room.h - ch - 1 });
              }
              for (const ny of ys) {
                cands.push({ x: room.x + 1, y: ny });
                cands.push({ x: room.x + room.w - cw - 1, y: ny });
              }
              for (const c of cands) {
                if (isInWallDeadZone(c.x, c.y, cw, ch) || overlapsSolidWall(c.x, c.y, cw, ch)) continue;
                if (!unitHitsObstacle(c.x + cw * 0.5, c.y + ch * 0.5, cw, ch, 24, null, unit.id)) {
                  unit.x = c.x;
                  unit.y = c.y;
                  unit.w = cw;
                  unit.h = ch;
                  unit.orientation = cw >= ch ? "h" : "v";
                  const spacing = uSocks.length > 1 ? Math.min(26, (Math.max(cw, ch) - 16) / (uSocks.length - 1)) : 0;
                  for (let k = 0; k < uSocks.length; k++) {
                    const o = (k - (uSocks.length - 1) / 2) * spacing;
                    uSocks[k].x = c.x + cw * 0.5 + (unit.orientation === "h" ? o : 0);
                    uSocks[k].y = c.y + ch * 0.5 + (unit.orientation === "v" ? o : 0);
                  }
                  resolved = { x: c.x, y: c.y, alreadyMoved: true };
                  break outerCompact;
                }
              }
            }
          }
          // 3c) Final Counter-Conflict Fallback: remove conflicting wing -> try sibling lot room -> remove unit+sockets
          if (!resolved && rectNearAnyCounter(unit.x, unit.y, unit.w, unit.h, COUNTER_DISPLAY_CLEAR)) {
            const conflictingWings = props.filter(
              (pr) => pr.kind === "desk" && pr.counterRole === "wing" && rectEdgeDist(unit.x, unit.y, unit.w, unit.h, pr.x, pr.y, pr.w, pr.h) < COUNTER_DISPLAY_CLEAR
            );
            if (conflictingWings.length > 0 && !isInWallDeadZone(unit.x, unit.y, unit.w, unit.h)) {
              const wingWallSet = new Set();
              for (const wg of conflictingWings) {
                for (let i = 0; i < walls.length; i++) {
                  const w = walls[i];
                  if (w.kind === "counter" && Math.abs(w.x - wg.x) < 1 && Math.abs(w.y - wg.y) < 1 && Math.abs(w.w - wg.w) < 1 && Math.abs(w.h - wg.h) < 1) {
                    wingWallSet.add(w);
                  }
                }
              }
              let stillNear = false;
              for (let i = 0; i < walls.length; i++) {
                const w = walls[i];
                if (w.kind !== "counter" || wingWallSet.has(w)) continue;
                if (rectEdgeDist(unit.x, unit.y, unit.w, unit.h, w.x, w.y, w.w, w.h) < COUNTER_DISPLAY_CLEAR) {
                  stillNear = true;
                  break;
                }
              }
              if (!stillNear) {
                const affectedParents = new Set();
                for (const wg of conflictingWings) {
                  for (const p of props) {
                    if (p.kind === "desk" && p.counterRole === "main" && p.lotId === wg.lotId && rectEdgeDist(p.x, p.y, p.w, p.h, wg.x, wg.y, wg.w, wg.h) <= 1) {
                      affectedParents.add(p);
                    }
                  }
                  const pIdx = props.indexOf(wg);
                  if (pIdx >= 0) props.splice(pIdx, 1);
                  for (let i = lootSockets.length - 1; i >= 0; i--) {
                    const ls = lootSockets[i];
                    if (ls.onCounterWing && ls.lotId === wg.lotId && ls.x >= wg.x - 4 && ls.x <= wg.x + wg.w + 4 && ls.y >= wg.y - 4 && ls.y <= wg.y + wg.h + 4) {
                      lootSockets.splice(i, 1);
                    }
                  }
                }
                for (let i = walls.length - 1; i >= 0; i--) {
                  if (wingWallSet.has(walls[i])) walls.splice(i, 1);
                }
                for (const parent of affectedParents) {
                  let remWings = 0;
                  for (const p of props) {
                    if (p.kind === "desk" && p.counterRole === "wing" && p.lotId === parent.lotId && rectEdgeDist(parent.x, parent.y, parent.w, parent.h, p.x, p.y, p.w, p.h) <= 1) {
                      remWings++;
                    }
                  }
                  parent.counterVariant = remWings >= 2 ? "U" : (remWings === 1 ? "L" : "wall_service");
                }
                resolved = { x: unit.x, y: unit.y, alreadyMoved: true };
              }
            }
            // Try sibling rooms in the same lot via full-wall scan
            if (!resolved) {
              const siblingRooms = rooms.filter((r) => r.lotId === unit.lotId && r !== room && r.w > 24 && r.h > 24);
              const uSocks = socketsByDu.get(unit.id) || [];
              const compLong = Math.max(22, uSocks.length <= 1 ? 22 : uSocks.length * 26 + 4);
              const compShort = Math.min(unit.w, unit.h);
              const sizes = [
                { w: unit.w, h: unit.h },
                { w: unit.h, h: unit.w },
                { w: compShort, h: compLong },
                { w: compLong, h: compShort }
              ];
              outerSibling: for (const sr of siblingRooms) {
                for (const sz of sizes) {
                  const cw = sz.w;
                  const ch = sz.h;
                  if (cw > sr.w - 2 || ch > sr.h - 2) continue;
                  const buildRange = (lo, hi) => {
                    const arr = [];
                    if (hi <= lo) { arr.push(lo); return arr; }
                    for (let v = lo; v < hi; v += 12) arr.push(v);
                    arr.push(hi);
                    return arr;
                  };
                  const xs = buildRange(sr.x + 1, sr.x + sr.w - cw - 1);
                  const ys = buildRange(sr.y + 1, sr.y + sr.h - ch - 1);
                  const cands = [];
                  for (const nx of xs) { cands.push({ x: nx, y: sr.y + 1 }); cands.push({ x: nx, y: sr.y + sr.h - ch - 1 }); }
                  for (const ny of ys) { cands.push({ x: sr.x + 1, y: ny }); cands.push({ x: sr.x + sr.w - cw - 1, y: ny }); }
                  for (const c of cands) {
                    if (isInWallDeadZone(c.x, c.y, cw, ch) || overlapsSolidWall(c.x, c.y, cw, ch)) continue;
                    if (!unitHitsObstacle(c.x + cw * 0.5, c.y + ch * 0.5, cw, ch, 24, null, unit.id)) {
                      unit.x = c.x;
                      unit.y = c.y;
                      unit.w = cw;
                      unit.h = ch;
                      unit.orientation = cw >= ch ? "h" : "v";
                      unit.roomKind = sr.kind;
                      const spacing = uSocks.length > 1 ? Math.min(26, (Math.max(cw, ch) - 16) / (uSocks.length - 1)) : 0;
                      for (let k = 0; k < uSocks.length; k++) {
                        const o = (k - (uSocks.length - 1) / 2) * spacing;
                        uSocks[k].x = c.x + cw * 0.5 + (unit.orientation === "h" ? o : 0);
                        uSocks[k].y = c.y + ch * 0.5 + (unit.orientation === "v" ? o : 0);
                        uSocks[k].roomKind = sr.kind;
                      }
                      resolved = { x: c.x, y: c.y, alreadyMoved: true };
                      break outerSibling;
                    }
                  }
                }
              }
            }
            // Final fallback: remove unit + its loot sockets so invariants stay 0
            if (!resolved) {
              const uSocks = socketsByDu.get(unit.id) || [];
              for (const s of uSocks) {
                const sIdx = lootSockets.indexOf(s);
                if (sIdx >= 0) lootSockets.splice(sIdx, 1);
              }
              const duIdx = displayUnits.indexOf(unit);
              if (duIdx >= 0) displayUnits.splice(duIdx, 1);
              const prIdx = props.indexOf(unit);
              if (prIdx >= 0) props.splice(prIdx, 1);
              continue;
            }
          }
          if (resolved && !resolved.alreadyMoved) {
            const dx = resolved.x - unit.x;
            const dy = resolved.y - unit.y;
            unit.x = resolved.x;
            unit.y = resolved.y;
            const uSocks = socketsByDu.get(unit.id) || [];
            for (const s of uSocks) {
              s.x += dx;
              s.y += dy;
            }
          }
        }
        unit.placementZone = nearestBuildingWallGap(unit.x, unit.y, unit.w, unit.h) <= 4 ? "wall_flush" : "freestanding";
      }
    }

    // Restaurant Dining Furniture Post-Pass (wall-flush booths & freestanding tables)
    const placedDining = [];
    {
      const nearAnyDining = (px, py, radius) => {
        for (let i = 0; i < placedDining.length; i++) {
          if (Math.hypot(placedDining[i].x - px, placedDining[i].y - py) < radius) return true;
        }
        return false;
      };
      const nearAnyDisplayForDining = (rx, ry, rw, rh, pad = 20) => {
        for (let i = 0; i < displayUnits.length; i++) {
          const u = displayUnits[i];
          if (rx < u.x + u.w + pad && rx + rw > u.x - pad && ry < u.y + u.h + pad && ry + rh > u.y - pad) return true;
        }
        return false;
      };
      for (const room of rooms) {
        const lot = lotsByIdMap.get(room.lotId);
        if (!lot || !lot.isIndoor || lot.type !== "restaurant") continue;
        if (room.kind === "vault" || room.w < 120 || room.h < 120) continue;
        const corrs = roomCorridorsMap.get(room.id) || [];

        // 1) Wall-flush dining booths (only on solid non-window wall segments)
        const boothSpots = [];
        for (let x = room.x + 42; x <= room.x + room.w - 42; x += 68) {
          boothSpots.push({ cx: x, cy: room.y + 13, w: 44, h: 24, orientation: "h", wallSide: "N" });
          boothSpots.push({ cx: x, cy: room.y + room.h - 13, w: 44, h: 24, orientation: "h", wallSide: "S" });
        }
        for (let y = room.y + 42; y <= room.y + room.h - 42; y += 68) {
          boothSpots.push({ cx: room.x + 13, cy: y, w: 24, h: 44, orientation: "v", wallSide: "W" });
          boothSpots.push({ cx: room.x + room.w - 13, cy: y, w: 24, h: 44, orientation: "v", wallSide: "E" });
        }
        shuffleArr(boothSpots);
        let boothsPlaced = 0;
        const maxBooths = room.w * room.h > 60000 ? 4 : 3;
        for (const sp of boothSpots) {
          if (boothsPlaced >= maxBooths) break;
          const rx = sp.cx - sp.w / 2;
          const ry = sp.cy - sp.h / 2;
          if (rx < room.x + 1 || ry < room.y + 1 || rx + sp.w > room.x + room.w - 1 || ry + sp.h > room.y + room.h - 1) continue;
          if (rectBlocksAnyWindow(rx, ry, sp.w, sp.h)) continue;
          if (nearAnyDoor(sp.cx, sp.cy, 56)) continue;
          if (rectNearAnyCounter(rx, ry, sp.w, sp.h, 40)) continue;
          if (nearAnyDisplayForDining(rx, ry, sp.w, sp.h, 24)) continue;
          if (nearAnyCiv(sp.cx, sp.cy, 36)) continue;
          if (nearAnyLoot(sp.cx, sp.cy, 34)) continue;
          if (hitsAnyWall(sp.cx, sp.cy, 12)) continue;
          if (nearAnyDining(sp.cx, sp.cy, 52)) continue;
          props.push({
            kind: "dining_booth",
            x: rx,
            y: ry,
            w: sp.w,
            h: sp.h,
            orientation: sp.orientation,
            wallSide: sp.wallSide,
            lotId: room.lotId,
            roomKind: room.kind
          });
          placedDining.push({ x: sp.cx, y: sp.cy });
          boothsPlaced++;
        }

        // 2) Freestanding dining tables (32x32, >= 48px from room walls/windows)
        const tableSpots = [];
        const tW = 32, tH = 32;
        for (let ty = room.y + 68; ty <= room.y + room.h - 68; ty += 66) {
          for (let tx = room.x + 68; tx <= room.x + room.w - 68; tx += 66) {
            tableSpots.push({ cx: tx, cy: ty });
          }
        }
        shuffleArr(tableSpots);
        let tablesPlaced = 0;
        const maxTables = room.w * room.h > 60000 ? 4 : 2;
        for (const sp of tableSpots) {
          if (tablesPlaced >= maxTables) break;
          const rx = sp.cx - tW / 2;
          const ry = sp.cy - tH / 2;
          if (isInWallDeadZone(rx, ry, tW, tH)) continue;
          if (rectHitsCorridors(sp.cx, sp.cy, tW + 8, tH + 8, corrs)) continue;
          if (nearAnyDoor(sp.cx, sp.cy, 56)) continue;
          if (rectNearAnyCounter(rx, ry, tW, tH, 46)) continue;
          if (nearAnyDisplayForDining(rx, ry, tW, tH, 34)) continue;
          if (nearAnyCiv(sp.cx, sp.cy, 38)) continue;
          if (nearAnyLoot(sp.cx, sp.cy, 34)) continue;
          if (hitsAnyWall(sp.cx, sp.cy, 16)) continue;
          if (nearAnyDining(sp.cx, sp.cy, 52)) continue;
          props.push({
            kind: "dining_table",
            x: rx,
            y: ry,
            w: tW,
            h: tH,
            orientation: "h",
            lotId: room.lotId,
            roomKind: room.kind
          });
          placedDining.push({ x: sp.cx, y: sp.cy });
          tablesPlaced++;
        }
      }
    }

    // Strict Non-Loot Filler Furniture Pool (ZERO empty display stands, shelves, cabinets, or tables)
    const placedFurniture = [];
    const nearAnyFurniture = (px, py, radius) => {
      for (let i = 0; i < placedFurniture.length; i++) {
        if (Math.hypot(placedFurniture[i].x - px, placedFurniture[i].y - py) < radius) return true;
      }
      for (let i = 0; i < placedDining.length; i++) {
        if (Math.hypot(placedDining[i].x - px, placedDining[i].y - py) < 40) return true;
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
      const arch = lot ? resolveArchetype(lot.type, lot.tier) : null;
      if (!lot || !lot.isIndoor || !arch || !arch.hasFillerFurniture) continue;
      if (room.w < 70 || room.h < 70) continue;

      const maxItems = room.kind === "vault" ? 2 : (room.w * room.h > 45000 ? 4 : 3);
      const fStyles = getFillerStyles(lot, room.kind);
      const wallSpots = [];
      const step = 48;
      for (let x = room.x + 28; x <= room.x + room.w - 28; x += step) {
        wallSpots.push({ cx: x, cy: room.y + 8, w: 20, h: 14, orientation: "h", wallSide: "N" });
        wallSpots.push({ cx: x, cy: room.y + room.h - 8, w: 20, h: 14, orientation: "h", wallSide: "S" });
      }
      for (let y = room.y + 28; y <= room.y + room.h - 28; y += step) {
        wallSpots.push({ cx: room.x + 8, cy: y, w: 14, h: 20, orientation: "v", wallSide: "W" });
        wallSpots.push({ cx: room.x + room.w - 8, cy: y, w: 14, h: 20, orientation: "v", wallSide: "E" });
      }
      shuffleArr(wallSpots);

      let placed = 0;
      for (const sp of wallSpots) {
        if (placed >= maxItems) break;
        if (rectBlocksAnyWindow(sp.cx - sp.w / 2, sp.cy - sp.h / 2, sp.w, sp.h)) continue;
        if (nearAnyDoor(sp.cx, sp.cy, LOOT_DENSITY_CONFIG.doorClearance)) continue;
        if (nearAnyLoot(sp.cx, sp.cy, 34)) continue;
        if (nearAnyDisplayUnit(sp.cx, sp.cy, 18)) continue;
        if (rectNearAnyCounter(sp.cx - sp.w / 2, sp.cy - sp.h / 2, sp.w, sp.h, 32)) continue;
        if (nearAnyCiv(sp.cx, sp.cy, 28)) continue;
        if (hitsAnyWall(sp.cx, sp.cy, 0.5)) continue;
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

    for (const tsp of towerExtras.securityPanels) securityPanels.push(tsp);

    // --- Priority 3: Tag Searchable Cabinets (distinct from display_units) ---
    const searchables = [...towerExtras.searchables];
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (!pr || !pr.lotId || pr.searchable) continue;
      if (pr.kind === "display_unit") continue;
      const isEligible =
        (pr.kind === "filler_furniture" && pr.style === "filing_cabinet") ||
        pr.kind === "locker" ||
        pr.kind === "dresser" ||
        pr.kind === "nightstand" ||
        (pr.kind === "desk" && pr.counterRole !== "wing");
      if (!isEligible) continue;
      const lot = lotsByIdMap.get(pr.lotId);
      if (!lot || !lot.isIndoor) continue;
      const sId = `srch_${searchables.length}`;
      pr.searchable = true;
      pr.searchableId = sId;
      const pw = pr.w != null ? pr.w : 18;
      const ph = pr.h != null ? pr.h : 18;
      searchables.push({
        id: sId,
        lotId: pr.lotId,
        archetypeKey: lot.archetypeKey,
        tier: lot.tier || 1,
        propKind: pr.kind,
        propStyle: pr.style || null,
        x: pr.x,
        y: pr.y,
        w: pw,
        h: ph,
        cx: pr.x + pw * 0.5,
        cy: pr.y + ph * 0.5,
        wallSide: pr.wallSide || null,
        orientation: pr.orientation || "h",
        rollSeed: `${seed}_srch_${searchables.length}`
      });
    }

    // --- Priority 3: Locked Safes (vault + public anchors, deterministic trackedTarget guarantee) ---
    const safes = [...towerExtras.safes];
    const safeRng = createRng(`${seed}_safes`);
    const safeChances = cfg.SAFE_SPAWN_CHANCES || {
      1: { vault: 0.35, public: 0.10 },
      2: { vault: 0.55, public: 0.20 },
      3: { vault: 0.75, public: 0.30 }
    };
    const SAFE_SZ = 22;
    const SAFE_SOLID_PROPS = new Set([
      "display_unit", "filler_furniture", "desk", "dining_table", "dining_booth",
      "bed", "nightstand", "dresser", "sofa", "coffee_table", "tv_stand",
      "kitchen_counter", "locker", "locked_safe"
    ]);
    const rectEdgeDistSafe = (a, b) =>
      Math.max(
        Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)),
        Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h))
      );
    const rectOverlapsAnySafeWall = (r, padW) => {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.shape === "diagonal") continue;
        if (
          r.x - padW < w.x + w.w &&
          r.x + r.w + padW > w.x &&
          r.y - padW < w.y + w.h &&
          r.y + r.h + padW > w.y
        ) return true;
      }
      return false;
    };
    const safeSpotValid = (rect, cx, cy, relax) => {
      const doorDist = relax ? 34 : 46;
      const duDist = relax ? 16 : 24;
      const counterDist = relax ? 10 : 16;
      const propPad = relax ? 2 : 5;
      const lootDist = relax ? 18 : 26;
      const civDist = relax ? 18 : 26;
      if (rectBlocksAnyWindow(rect.x, rect.y, rect.w, rect.h)) return false;
      if (rectOverlapsAnySafeWall(rect, 1)) return false;
      if (nearAnyDoor(cx, cy, doorDist)) return false;
      for (let i = 0; i < lockedDoors.length; i++) {
        const ld = lockedDoors[i];
        if (rectEdgeDistSafe(rect, ld) < doorDist * 0.65) return false;
      }
      for (let i = 0; i < interiorDoors.length; i++) {
        const id = interiorDoors[i];
        const iw = id.w || 68;
        const ir = id.orientation === "h"
          ? { x: id.x - iw / 2, y: id.y - 8, w: iw, h: 16 }
          : { x: id.x - 8, y: id.y - iw / 2, w: 16, h: iw };
        if (rectEdgeDistSafe(rect, ir) < doorDist * 0.65) return false;
      }
      for (let i = 0; i < displayUnits.length; i++) {
        if (rectEdgeDistSafe(rect, displayUnits[i]) < duDist) return false;
      }
      if (rectNearAnyCounter(rect.x, rect.y, rect.w, rect.h, counterDist)) return false;
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!SAFE_SOLID_PROPS.has(pr.kind)) continue;
        const prRect = { x: pr.x, y: pr.y, w: pr.w != null ? pr.w : 18, h: pr.h != null ? pr.h : 18 };
        if (
          rect.x - propPad < prRect.x + prRect.w &&
          rect.x + rect.w + propPad > prRect.x &&
          rect.y - propPad < prRect.y + prRect.h &&
          rect.y + rect.h + propPad > prRect.y
        ) return false;
      }
      if (nearAnyLoot(cx, cy, lootDist)) return false;
      if (nearAnyCiv(cx, cy, civDist)) return false;
      // Ensure at least one clear front approach point in front of the safe
      return true;
    };
    const buildSafeCandidatesForRoom = (room) => {
      const cands = [];
      const padWall = 2;
      const step = 20;
      for (let x = room.x + 10; x + SAFE_SZ <= room.x + room.w - 10; x += step) {
        cands.push({ x, y: room.y + padWall, wallSide: "N" });
        cands.push({ x, y: room.y + room.h - SAFE_SZ - padWall, wallSide: "S" });
      }
      for (let y = room.y + 10; y + SAFE_SZ <= room.y + room.h - 10; y += step) {
        cands.push({ x: room.x + padWall, y, wallSide: "W" });
        cands.push({ x: room.x + room.w - SAFE_SZ - padWall, y, wallSide: "E" });
      }
      return cands;
    };
    const pickSafeAnchorInRooms = (candidateRooms, relax) => {
      for (const room of candidateRooms) {
        if (!room || room.w < SAFE_SZ + 24 || room.h < SAFE_SZ + 24) continue;
        const cands = buildSafeCandidatesForRoom(room);
        shuffleArr(cands);
        for (const c of cands) {
          const rect = { x: c.x, y: c.y, w: SAFE_SZ, h: SAFE_SZ };
          const cx = c.x + SAFE_SZ * 0.5;
          const cy = c.y + SAFE_SZ * 0.5;
          if (!safeSpotValid(rect, cx, cy, relax)) continue;
          const nx = c.wallSide === "W" ? 1 : c.wallSide === "E" ? -1 : 0;
          const ny = c.wallSide === "N" ? 1 : c.wallSide === "S" ? -1 : 0;
          const ax = cx + nx * (SAFE_SZ * 0.5 + 14);
          const ay = cy + ny * (SAFE_SZ * 0.5 + 14);
          if (ax < room.x + 6 || ax > room.x + room.w - 6 || ay < room.y + 6 || ay > room.y + room.h - 6) continue;
          if (hitsAnyWall(ax, ay, 8)) continue;
          return { x: c.x, y: c.y, cx, cy, wallSide: c.wallSide, room };
        }
      }
      return null;
    };
    const roomsByLot = new Map();
    for (const r of rooms) {
      let arr = roomsByLot.get(r.lotId);
      if (!arr) { arr = []; roomsByLot.set(r.lotId, arr); }
      arr.push(r);
    }
    for (const lot of lots) {
      if (lot.isHeroTower) continue;
      if (!lot || !lot.isIndoor || !lot.archetypeKey) continue;
      if (cfg.isValidKeyArchetype && !cfg.isValidKeyArchetype(lot.archetypeKey)) continue;
      const tier = Math.max(1, Math.min(3, lot.tier || 1));
      const rates = safeChances[tier] || safeChances[1];
      const lotRooms = roomsByLot.get(lot.id) || [];
      if (!lotRooms.length) continue;
      const vaultRooms = lotRooms.filter((r) => r.kind === "vault" || r.kind === "bedroom");
      const publicRooms = lotRooms.filter((r) => r.kind !== "vault" && r.kind !== "bedroom");
      const anchors = [
        { kind: "vault", rooms: vaultRooms.length ? vaultRooms : lotRooms.slice(-1), chance: rates.vault },
        { kind: "public", rooms: publicRooms.length ? publicRooms : [], chance: rates.public }
      ];
      for (const a of anchors) {
        const forceThis = Boolean(lot.isTrackedTarget && a.kind === "vault");
        const roll = safeRng.next();
        if (!forceThis && roll >= a.chance) continue;
        if (!a.rooms.length) continue;
        let spot = pickSafeAnchorInRooms(a.rooms, false);
        if (!spot && forceThis) {
          spot = pickSafeAnchorInRooms(a.rooms, true) || pickSafeAnchorInRooms(lotRooms, true);
        }
        if (!spot) continue;
        const safeId = `safe_${safes.length}`;
        props.push({
          kind: "locked_safe",
          id: safeId,
          safeId,
          lotId: lot.id,
          anchorKind: a.kind,
          x: spot.x,
          y: spot.y,
          w: SAFE_SZ,
          h: SAFE_SZ,
          wallSide: spot.wallSide,
          archetypeKey: lot.archetypeKey,
          tier
        });
        safes.push({
          id: safeId,
          lotId: lot.id,
          archetypeKey: lot.archetypeKey,
          buildingType: lot.type,
          tier,
          anchorKind: a.kind,
          roomId: spot.room ? spot.room.id : null,
          roomKind: spot.room ? spot.room.kind : null,
          x: spot.x,
          y: spot.y,
          w: SAFE_SZ,
          h: SAFE_SZ,
          cx: spot.cx,
          cy: spot.cy,
          wallSide: spot.wallSide,
          rollSeed: `${seed}_safe_${safes.length}`
        });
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
      const arch = lot ? resolveArchetype(lot.type, lot.tier) : null;
      const tier = lot ? (lot.tier || 1) : 1;
      const highValue = unitSockets.some((s) => ITEMS[s.itemId] && ITEMS[s.itemId].value >= 600);
      const encased = Boolean(lot && arch && arch.hasDisplayUnits && (tier === 3 || (unit.roomKind === "vault" && tier >= 2) || highValue));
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
    for (const z of zones.filter((z) => z.kind === "gas_forecourt")) {
      driveAprons.push({ x: z.x, y: z.y, w: z.w, h: z.h + pad + 24 });
    }
    for (const z of zones.filter((z) => z.kind === "driveway" && !z.isWalkway)) {
      driveAprons.push({ x: z.x - 8, y: z.y, w: z.w + 16, h: z.h + pad + 24 });
    }
    // Enforce unalarmed loot on every lot whose archetype sets defaultAlarmed === false
    for (const sock of lootSockets) {
      const sLot = camLotsById.get(sock.lotId);
      if (!sLot) continue;
      const sArch = resolveArchetype(sLot.type, sLot.tier);
      if (sArch && sArch.defaultAlarmed === false) {
        sock.alarmed = false;
      }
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

    // 3b) 2x2 Hero Park internal footpaths & closed-loop jogger track (connects all 4 outer sidewalk edges)
    let rawParkJoggerLoop = [];
    if (heroParkMeta) {
      const hm = heroParkMeta;
      const gx0 = hm.gx0;
      const gy0 = hm.gy0;
      const addNode = (x, y, kind = "park_path") => {
        const id = rawSidewalkNodes.length;
        rawSidewalkNodes.push({ id, x, y, isPerimeterSidewalk: false, kind });
        return id;
      };
      // 4 outer perimeter entry nodes connecting straight onto the T-junction sidewalk bends
      const nEntry = addNode(hm.entries.N.x, hm.entries.N.y, "park_entry");
      const sEntry = addNode(hm.entries.S.x, hm.entries.S.y, "park_entry");
      const wEntry = addNode(hm.entries.W.x, hm.entries.W.y, "park_entry");
      const eEntry = addNode(hm.entries.E.x, hm.entries.E.y, "park_entry");
      for (const c of [swIdx(gx0 + 1, gy0, 3), swIdx(gx0 + 1, gy0, 2)].filter(isActiveSw)) baseEdges.push([nEntry, c]);
      for (const c of [swIdx(gx0 + 1, gy0 + 2, 0), swIdx(gx0 + 1, gy0 + 2, 1)].filter(isActiveSw)) baseEdges.push([sEntry, c]);
      for (const c of [swIdx(gx0, gy0 + 1, 1), swIdx(gx0, gy0 + 1, 2)].filter(isActiveSw)) baseEdges.push([wEntry, c]);
      for (const c of [swIdx(gx0 + 2, gy0 + 1, 0), swIdx(gx0 + 2, gy0 + 1, 3)].filter(isActiveSw)) baseEdges.push([eEntry, c]);

      // 8-node closed-loop jogger track
      const loopIds = hm.loopPts.map((pt) => addNode(pt.x, pt.y, "park_loop"));
      for (let i = 0; i < loopIds.length; i++) {
        baseEdges.push([loopIds[i], loopIds[(i + 1) % loopIds.length]]);
      }
      rawParkJoggerLoop = loopIds;

      // 4 plaza corner waypoints around central fountain pillar
      const prIds = hm.plazaRingPts.map((pt) => addNode(pt.x, pt.y, "park_path"));
      for (let i = 0; i < prIds.length; i++) {
        baseEdges.push([prIds[i], prIds[(i + 1) % prIds.length]]);
      }

      // Connect entries -> cardinal loop junctions (0=N, 2=E, 4=S, 6=W) -> plaza ring (0=N, 1=E, 2=S, 3=W)
      baseEdges.push([nEntry, loopIds[0]]);
      baseEdges.push([eEntry, loopIds[2]]);
      baseEdges.push([sEntry, loopIds[4]]);
      baseEdges.push([wEntry, loopIds[6]]);
      baseEdges.push([loopIds[0], prIds[0]]);
      baseEdges.push([loopIds[2], prIds[1]]);
      baseEdges.push([loopIds[4], prIds[2]]);
      baseEdges.push([loopIds[6], prIds[3]]);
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
    parkJoggerLoop = rawParkJoggerLoop.map((id) => swRemap.get(id)).filter((id) => id != null);

    // Local adjacency list over compacted sidewalkEdges
    const swAdj = sidewalkNodes.map(() => []);
    for (const [a, b] of sidewalkEdges) {
      if (a == null || b == null) continue;
      swAdj[a].push(b);
      swAdj[b].push(a);
    }
    const findNearestSidewalkId = (px, py, skipPerimeter = false) => {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < sidewalkNodes.length; i++) {
        const sn = sidewalkNodes[i];
        if (skipPerimeter && sn.isPerimeterSidewalk) continue;
        const d = Math.hypot(px - sn.x, py - sn.y);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) return best;
      if (skipPerimeter) return findNearestSidewalkId(px, py, false);
      return 0;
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
      const cap = citySize === "small" ? Math.min(10, dedupRoam.length) : citySize === "medium" ? Math.min(12, dedupRoam.length) : citySize === "xl" ? Math.min(24, dedupRoam.length) : Math.min(16, dedupRoam.length);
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
      const nodeId = findNearestSidewalkId(d0 ? d0.x : cxLot, d0 ? d0.y : cyLot, true);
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
    const flankOff = cwWidth / 2 + 10;
    const flankCandidates = [flankOff, cwWidth / 2 + 6, cwWidth / 2 + 14, -(cwWidth / 2 - 2)];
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
    const placeSignalEnd = (baseX, baseY, outDx, outDy) => {
      let fallback = null;
      for (let i = 0; i < flankCandidates.length; i++) {
        const off = flankCandidates[i];
        const cand = nudgeFromStreetlight(baseX + outDx * off, baseY + outDy * off, outDx, outDy);
        if (i === 0) fallback = cand;
        if (hitsAnyWall(cand.x, cand.y, 8)) continue;
        if (nearAnyDoor(cand.x, cand.y, 28)) continue;
        if (driveAprons.some((r) => pointInApron(cand.x, cand.y, r, 6))) continue;
        if (alleyZones.some((z) => pointInApron(cand.x, cand.y, z, 6))) continue;
        return cand;
      }
      return fallback;
    };
    for (const cw of crosswalks) {
      const sig = interSignals.get(cw.nodeId) || { phase: 0, cycle: 20 };
      const nx = roadCentersX[cw.ix];
      const ny = roadCentersY[cw.iy];
      const ends =
        cw.axis === "h"
          ? (() => {
              const outY = cw.arm === "N" ? -1 : 1;
              return [
                { end: "A", ...placeSignalEnd(nx - curbOff, cw.cy, 0, outY), angle: 0 },
                { end: "B", ...placeSignalEnd(nx + curbOff, cw.cy, 0, outY), angle: Math.PI }
              ];
            })()
          : (() => {
              const outX = cw.arm === "W" ? -1 : 1;
              return [
                { end: "A", ...placeSignalEnd(cw.cx, ny - curbOff, outX, 0), angle: Math.PI / 2 },
                { end: "B", ...placeSignalEnd(cw.cx, ny + curbOff, outX, 0), angle: -Math.PI / 2 }
              ];
            })();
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
      if (!resolveArchetype(lot.type, lot.tier).hasStreetClutter) continue;
      const sRects = Array.isArray(lot.sidewalkRects) && lot.sidewalkRects.length
        ? lot.sidewalkRects
        : (lot.rect ? [lot.rect] : []);
      if (!sRects.length) continue;
      const spots = [];
      const curbOff = 10;
      const edgeMargin = Math.max(88, cwWidth + 20);
      const step = 108;
      const isInternalSeam = (px, py, selfR) => {
        for (let si = 0; si < sRects.length; si++) {
          const o = sRects[si];
          if (o === selfR) continue;
          if (px >= o.x - 2 && px <= o.x + o.w + 2 && py >= o.y - 2 && py <= o.y + o.h + 2) return true;
        }
        return false;
      };
      for (const lr of sRects) {
        for (let x = lr.x + edgeMargin; x <= lr.x + lr.w - edgeMargin; x += step) {
          if (!isInternalSeam(x, lr.y - 2, lr)) spots.push({ x, y: lr.y + curbOff, facing: -Math.PI / 2 });
          if (!isInternalSeam(x, lr.y + lr.h + 2, lr)) spots.push({ x, y: lr.y + lr.h - curbOff, facing: Math.PI / 2 });
        }
        for (let y = lr.y + edgeMargin; y <= lr.y + lr.h - edgeMargin; y += step) {
          if (!isInternalSeam(lr.x - 2, y, lr)) spots.push({ x: lr.x + curbOff, y, facing: Math.PI });
          if (!isInternalSeam(lr.x + lr.w + 2, y, lr)) spots.push({ x: lr.x + lr.w - curbOff, y, facing: 0 });
        }
      }
      shuffleArr(spots);
      let lotPlaced = 0;
      const lotCap = (lot.tileCount || 1) >= 3 ? 4 : ((lot.tileCount || 1) >= 2 ? 3 : 2);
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

    // Emit unified movement-only (non-vision, non-bullet) colliders for solid interior and exterior props
    {
      const getPropColliderRect = window.TF.config && window.TF.config.getPropColliderRect;
      const baseWalls = walls.slice();
      if (getPropColliderRect) {
        for (let i = 0; i < props.length; i++) {
          const pr = props[i];
          if ((pr.floor || 0) > 0) continue; // Upper-floor props collide in floor-gated moveEntityWithCollisions, never on 1F!
          const pcx = pr.w != null ? pr.x + pr.w * 0.5 : pr.x;
          const pcy = pr.h != null ? pr.y + pr.h * 0.5 : pr.y;
          let covered = false;
          for (let j = 0; j < baseWalls.length; j++) {
            const w = baseWalls[j];
            if (w.shape === "diagonal") continue;
            if (pcx >= w.x - 1 && pcx <= w.x + w.w + 1 && pcy >= w.y - 1 && pcy <= w.y + w.h + 1) {
              covered = true;
              break;
            }
          }
          if (covered) continue;
          const col = getPropColliderRect(pr);
          if (!col) continue;
          walls.push({
            x: col.x,
            y: col.y,
            w: col.w,
            h: col.h,
            kind: "prop_collider",
            moveOnly: true,
            blocksVision: false,
            blocksBullets: false,
            navBlock: col.navBlock !== false,
            navInflate: col.navInflate,
            heightZ: col.heightZ != null ? col.heightZ : 96,
            standable: Boolean(col.standable),
            propKind: pr.kind,
            propStyle: pr.style || null,
            propId: pr.id || null,
            lotId: pr.lotId || null
          });
        }
      }

      // Final Spawn / Civilian Clearance Safety Pass against all walls & newly emitted prop_colliders
      const circleClearOfWalls = (cx, cy, rProp, rCounter) => {
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w.shape === "diagonal") continue;
          const rad = w.kind === "counter" ? rCounter : rProp;
          const clx = Math.max(w.x, Math.min(cx, w.x + w.w));
          const cly = Math.max(w.y, Math.min(cy, w.y + w.h));
          const dx = cx - clx;
          const dy = cy - cly;
          if (dx * dx + dy * dy < rad * rad) return false;
        }
        return true;
      };
      const circleHitsPropCollider = (cx, cy, r) => {
        const r2 = r * r;
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w.kind !== "prop_collider") continue;
          const clx = Math.max(w.x, Math.min(cx, w.x + w.w));
          const cly = Math.max(w.y, Math.min(cy, w.y + w.h));
          const dx = cx - clx;
          const dy = cy - cly;
          if (dx * dx + dy * dy < r2) return true;
        }
        return false;
      };
      for (let i = 0; i < civilians.length; i++) {
        const civ = civilians[i];
        if (!circleHitsPropCollider(civ.x, civ.y, 13) && circleClearOfWalls(civ.x, civ.y, 12, 9)) continue;
        const rm = rooms.find((r) => r.lotId === civ.lotId && civ.x >= r.x && civ.x <= r.x + r.w && civ.y >= r.y && civ.y <= r.y + r.h)
          || rooms.find((r) => r.lotId === civ.lotId)
          || null;
        let moved = false;
        for (let d = 14; d <= 42 && !moved; d += 4) {
          const steps = d <= 20 ? 8 : 16;
          for (let k = 0; k < steps; k++) {
            const ang = (k / steps) * Math.PI * 2;
            const nx = civ.x + Math.cos(ang) * d;
            const ny = civ.y + Math.sin(ang) * d;
            if (rm && (nx < rm.x + 12 || nx > rm.x + rm.w - 12 || ny < rm.y + 12 || ny > rm.y + rm.h - 12)) continue;
            if (circleClearOfWalls(nx, ny, 13, 10)) {
              civ.x = nx;
              civ.y = ny;
              moved = true;
              break;
            }
          }
        }
        if (!moved) {
          for (let d = 14; d <= 56 && !moved; d += 4) {
            for (let k = 0; k < 16; k++) {
              const ang = (k / 16) * Math.PI * 2;
              const nx = civ.x + Math.cos(ang) * d;
              const ny = civ.y + Math.sin(ang) * d;
              if (circleClearOfWalls(nx, ny, 13, 9.5)) {
                civ.x = nx;
                civ.y = ny;
                moved = true;
                break;
              }
            }
          }
        }
      }
    }

    // Priority 4: Emit deterministic roamingCivSpawns (interior sidewalk graph) and shopBrowseAnchors (unlocked commercial shops only)
    const roamingCivSpawns = [];
    const shopBrowseAnchors = [];
    {
      const clearOfAllWalls = (cx, cy, rProp, rCounter) => {
        for (let i = 0; i < walls.length; i++) {
          const w = walls[i];
          if (w.shape === "diagonal") continue;
          const rad = w.kind === "counter" ? rCounter : rProp;
          const clx = Math.max(w.x, Math.min(cx, w.x + w.w));
          const cly = Math.max(w.y, Math.min(cy, w.y + w.h));
          const dx = cx - clx;
          const dy = cy - cly;
          if (dx * dx + dy * dy < rad * rad) return false;
        }
        for (let i = 0; i < lockedDoors.length; i++) {
          const d = lockedDoors[i];
          const clx = Math.max(d.x, Math.min(cx, d.x + d.w));
          const cly = Math.max(d.y, Math.min(cy, d.y + d.h));
          const dx = cx - clx;
          const dy = cy - cly;
          if (dx * dx + dy * dy < rProp * rProp) return false;
        }
        return true;
      };
      const isInsideAnyBuilding = (px, py, padB = 6) => {
        for (let i = 0; i < lots.length; i++) {
          const lot = lots[i];
          if (!lot || !lot.isIndoor) continue;
          const parts = Array.isArray(lot.buildingParts) && lot.buildingParts.length
            ? lot.buildingParts
            : [lot.buildingRect, lot.extraRect].filter(Boolean);
          for (let j = 0; j < parts.length; j++) {
            const br = parts[j];
            if (!br) continue;
            if (px >= br.x - padB && px <= br.x + br.w + padB && py >= br.y - padB && py <= br.y + br.h + padB) return true;
          }
        }
        return false;
      };
      const isInAnyVaultRoom = (px, py, padV = 4) => {
        for (let i = 0; i < rooms.length; i++) {
          const r = rooms[i];
          if (r.kind !== "vault") continue;
          if (px >= r.x - padV && px <= r.x + r.w + padV && py >= r.y - padV && py <= r.y + r.h + padV) return true;
        }
        return false;
      };

      // 1. Roaming civilian spawn points on interior (non-perimeter) connected sidewalk nodes
      const spawnCandidates = [];
      for (let i = 0; i < sidewalkNodes.length; i++) {
        const sn = sidewalkNodes[i];
        if (!sn || sn.isPerimeterSidewalk) continue;
        if (!swAdj[sn.id] || swAdj[sn.id].length === 0) continue;
        if (Math.hypot(sn.x - spawn.x, sn.y - spawn.y) < 90) continue;
        if (nearAnyDoor(sn.x, sn.y, 24)) continue;
        let sx = sn.x;
        let sy = sn.y;
        let ok = clearOfAllWalls(sx, sy, 13, 10) && !isInsideAnyBuilding(sx, sy, 6);
        if (!ok) {
          for (let d = 6; d <= 20 && !ok; d += 4) {
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              const nx = sn.x + Math.cos(ang) * d;
              const ny = sn.y + Math.sin(ang) * d;
              if (nearAnyDoor(nx, ny, 22)) continue;
              if (clearOfAllWalls(nx, ny, 13, 10) && !isInsideAnyBuilding(nx, ny, 6)) {
                sx = nx;
                sy = ny;
                ok = true;
                break;
              }
            }
          }
        }
        if (ok) spawnCandidates.push({ nodeId: sn.id, x: sx, y: sy });
      }
      const rcSpawnRng = createRng(`${seed}_roaming_civ_spawns_${citySize}_${cityShape}`);
      for (let i = spawnCandidates.length - 1; i > 0; i--) {
        const j = Math.floor(rcSpawnRng.next() * (i + 1));
        const tmp = spawnCandidates[i];
        spawnCandidates[i] = spawnCandidates[j];
        spawnCandidates[j] = tmp;
      }
      const maxRcSpawns = citySize === "xl" ? 36 : 24;
      const pickWithSpacing = (minDist) => {
        for (let i = 0; i < spawnCandidates.length && roamingCivSpawns.length < maxRcSpawns; i++) {
          const c = spawnCandidates[i];
          if (roamingCivSpawns.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < minDist)) continue;
          roamingCivSpawns.push({ id: `rcsp_${roamingCivSpawns.length}`, nodeId: c.nodeId, x: c.x, y: c.y });
        }
      };
      pickWithSpacing(90);
      if (roamingCivSpawns.length < (citySize === "xl" ? 24 : 16)) pickWithSpacing(45);

      // 2. Shop browse anchors strictly inside unlocked commercial main public rooms (never residential_home, never vault)
      const allowedShopTypes = new Set(
        (TUNING.civilians && TUNING.civilians.shopBrowse && TUNING.civilians.shopBrowse.commercialTypes) ||
        ["restaurant", "corner_store", "gas_station", "liquor_store", "electronics", "pawn_shop"]
      );
      const shopRng = createRng(`${seed}_shop_browse_${citySize}_${cityShape}`);
      const isDoorLocked = (dx, dy) => {
        for (let i = 0; i < lockedDoors.length; i++) {
          const ld = lockedDoors[i];
          if (Math.hypot((ld.x + ld.w * 0.5) - dx, (ld.y + ld.h * 0.5) - dy) < 24) return true;
        }
        return false;
      };
      const nearLotDoor = (lot, px, py, rad) => {
        for (const d of lot.doors || []) {
          if (Math.hypot(d.x - px, d.y - py) < rad) return true;
        }
        for (const ld of lockedDoors) {
          if (Math.hypot((ld.x + ld.w * 0.5) - px, (ld.y + ld.h * 0.5) - py) < rad) return true;
        }
        for (const idr of interiorDoors) {
          if (Math.hypot(idr.x - px, idr.y - py) < rad) return true;
        }
        return false;
      };
      for (let li = 0; li < lots.length; li++) {
        const lot = lots[li];
        if (!lot || !lot.isIndoor || !allowedShopTypes.has(lot.type)) continue;
        const mainRoom = rooms.find((r) => r.lotId === lot.id && r.kind === "main");
        if (!mainRoom) continue;
        const doors = (lot.doors || []).filter((d) => !isDoorLocked(d.x, d.y));
        if (!doors.length) continue;

        let chosenEntry = null;
        for (let di = 0; di < doors.length; di++) {
          const door = doors[di];
          let nx = 0;
          let ny = 1;
          if (door.side === "N") { nx = 0; ny = -1; }
          else if (door.side === "S") { nx = 0; ny = 1; }
          else if (door.side === "W") { nx = -1; ny = 0; }
          else if (door.side === "E") { nx = 1; ny = 0; }
          const tx = -ny;
          const ty = nx;
          for (const lat of [0, 10, -10]) {
            const ex = door.x + nx * 36 + tx * lat;
            const ey = door.y + ny * 36 + ty * lat;
            const ix = door.x - nx * 34 + tx * lat;
            const iy = door.y - ny * 34 + ty * lat;
            if (clearOfAllWalls(ex, ey, 13, 12) && clearOfAllWalls(ix, iy, 13, 12) && !isInAnyVaultRoom(ix, iy, 4)) {
              chosenEntry = {
                doorX: door.x,
                doorY: door.y,
                entryX: ex,
                entryY: ey,
                insideX: ix,
                insideY: iy,
                doorNodeId: findNearestSidewalkId(ex, ey, true)
              };
              break;
            }
          }
          if (chosenEntry) break;
        }
        if (!chosenEntry) continue;

        const cands = [];
        for (let py = mainRoom.y + 28; py <= mainRoom.y + mainRoom.h - 28; py += 28) {
          for (let px = mainRoom.x + 28; px <= mainRoom.x + mainRoom.w - 28; px += 28) {
            if (isInAnyVaultRoom(px, py, 6)) continue;
            if (!clearOfAllWalls(px, py, 16, 16)) continue;
            if (nearLotDoor(lot, px, py, 44)) continue;
            if (civilians.some((cv) => Math.hypot(cv.x - px, cv.y - py) < 40)) continue;
            cands.push({ x: px, y: py });
          }
        }
        for (let i = cands.length - 1; i > 0; i--) {
          const j = Math.floor(shopRng.next() * (i + 1));
          const tmp = cands[i];
          cands[i] = cands[j];
          cands[j] = tmp;
        }
        const lotPicked = [];
        for (let i = 0; i < cands.length && lotPicked.length < 2; i++) {
          const c = cands[i];
          if (lotPicked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 56)) continue;
          lotPicked.push(c);
          shopBrowseAnchors.push({
            id: `sba_${shopBrowseAnchors.length}`,
            lotId: lot.id,
            lotType: lot.type,
            roomId: mainRoom.id,
            x: c.x,
            y: c.y,
            entryX: chosenEntry.entryX,
            entryY: chosenEntry.entryY,
            insideX: chosenEntry.insideX,
            insideY: chosenEntry.insideY,
            doorX: chosenEntry.doorX,
            doorY: chosenEntry.doorY,
            doorNodeId: chosenEntry.doorNodeId,
            facing: Math.atan2(mainRoom.y + mainRoom.h * 0.5 - c.y, mainRoom.x + mainRoom.w * 0.5 - c.x)
          });
        }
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
    for (const lot of lots) {
      const sRects = Array.isArray(lot.sidewalkRects) && lot.sidewalkRects.length
        ? lot.sidewalkRects
        : (lot.rect ? [lot.rect] : []);
      for (const sr of sRects) expandBounds(sr);
    }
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

    // --- Directed 2-Lane Road Graph (bp.roadLaneGraph) & Deterministic Cruiser Spawns ---
    const cruiserCfg = TUNING.cruisers || {};
    const laneOff = cruiserCfg.laneOffset != null ? cruiserCfg.laneOffset : (roadW * 0.25);
    const intHalf = roadW * 0.5;
    let roadLaneGraph = null;
    const cruiserSpawns = [];

    if (!isDebug && patrolEdges.length > 0) {
      const rlNodes = [];
      const rlEdges = [];
      const straightEdgeIds = [];
      const inPortsByInt = new Map();
      const outPortsByInt = new Map();
      const revAdj = [];

      const addRlNode = (x, y, fx, fy, rx, ry, intersectionId, portKind) => {
        const id = rlNodes.length;
        rlNodes.push({
          id,
          x,
          y,
          fx,
          fy,
          rx,
          ry,
          intersectionId,
          portKind,
          outEdges: []
        });
        revAdj.push([]);
        if (portKind === "in") {
          if (!inPortsByInt.has(intersectionId)) inPortsByInt.set(intersectionId, []);
          inPortsByInt.get(intersectionId).push(id);
        } else {
          if (!outPortsByInt.has(intersectionId)) outPortsByInt.set(intersectionId, []);
          outPortsByInt.get(intersectionId).push(id);
        }
        return id;
      };

      const addRlEdge = (edgeObj) => {
        const id = rlEdges.length;
        edgeObj.id = id;
        rlEdges.push(edgeObj);
        rlNodes[edgeObj.from].outEdges.push(id);
        revAdj[edgeObj.to].push(id);
        if (edgeObj.kind === "straight") straightEdgeIds.push(id);
        return id;
      };

      // Emit bidirectional straight 2-lane corridors over every active (non-suppressed) road edge
      for (const [u, v] of patrolEdges) {
        const A = patrolNodes[u];
        const B = patrolNodes[v];
        if (!A || !B || A.kind !== "road" || B.kind !== "road") continue;
        const dirs = [[u, v, A, B], [v, u, B, A]];
        for (const [iFrom, iTo, nFrom, nTo] of dirs) {
          const dx = nTo.x - nFrom.x;
          const dy = nTo.y - nFrom.y;
          const segLen = Math.hypot(dx, dy);
          if (segLen <= roadW + 8) continue;
          const fx = Math.round(dx / segLen);
          const fy = Math.round(dy / segLen);
          if (Math.abs(fx) + Math.abs(fy) !== 1) continue;
          // +X East, +Y South => right-hand normal R = (-fy, fx)
          const rx = -fy;
          const ry = fx;
          const p0 = {
            x: nFrom.x + fx * intHalf + rx * laneOff,
            y: nFrom.y + fy * intHalf + ry * laneOff
          };
          const p3 = {
            x: nTo.x - fx * intHalf + rx * laneOff,
            y: nTo.y - fy * intHalf + ry * laneOff
          };
          const fromId = addRlNode(p0.x, p0.y, fx, fy, rx, ry, iFrom, "out");
          const toId = addRlNode(p3.x, p3.y, fx, fy, rx, ry, iTo, "in");
          const len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
          addRlEdge({
            from: fromId,
            to: toId,
            kind: "straight",
            isCurved: false,
            p0,
            p3,
            length: len,
            fx,
            fy,
            rx,
            ry,
            axis: fx !== 0 ? "h" : "v",
            centerLine: fx !== 0 ? nFrom.y : nFrom.x,
            laneOffset: laneOff,
            roadNodes: [iFrom, iTo],
            speedFactor: 1.0,
            cost: len
          });
        }
      }

      const addUturnEdge = (inId, outId, costMult) => {
        const inN = rlNodes[inId];
        const outN = rlNodes[outId];
        const arcCenter = { x: (inN.x + outN.x) * 0.5, y: (inN.y + outN.y) * 0.5 };
        const radius = Math.max(24, Math.hypot(inN.x - arcCenter.x, inN.y - arcCenter.y));
        const startAngle = Math.atan2(inN.y - arcCenter.y, inN.x - arcCenter.x);
        const len = Math.PI * radius;
        addRlEdge({
          from: inId,
          to: outId,
          kind: "uturn",
          isCurved: true,
          p0: { x: inN.x, y: inN.y },
          p3: { x: outN.x, y: outN.y },
          arcCenter,
          radius,
          startAngle,
          deltaAngle: -Math.PI,
          length: len,
          fx: inN.fx,
          fy: inN.fy,
          rx: inN.rx,
          ry: inN.ry,
          roadNodes: [inN.intersectionId],
          speedFactor: cruiserCfg.uturnSpeedMul != null ? cruiserCfg.uturnSpeedMul : 0.42,
          cost: len * costMult
        });
      };

      // Emit intersection connectors (straight-through, 90° right/left circular arcs, dead-end U-turns)
      const allIntIds = new Set([...inPortsByInt.keys(), ...outPortsByInt.keys()]);
      const turnSpeedMul = cruiserCfg.turnSpeedMul != null ? cruiserCfg.turnSpeedMul : 0.56;
      for (const intId of allIntIds) {
        const ins = inPortsByInt.get(intId) || [];
        const outs = outPortsByInt.get(intId) || [];
        for (const inId of ins) {
          const inN = rlNodes[inId];
          for (const outId of outs) {
            const outN = rlNodes[outId];
            const dot = inN.fx * outN.fx + inN.fy * outN.fy;
            const cross = inN.fx * outN.fy - inN.fy * outN.fx;
            if (dot > 0.5) {
              const len = Math.hypot(outN.x - inN.x, outN.y - inN.y);
              addRlEdge({
                from: inId,
                to: outId,
                kind: "intersection_straight",
                isCurved: false,
                p0: { x: inN.x, y: inN.y },
                p3: { x: outN.x, y: outN.y },
                length: len,
                fx: inN.fx,
                fy: inN.fy,
                rx: inN.rx,
                ry: inN.ry,
                axis: inN.fx !== 0 ? "h" : "v",
                centerLine: inN.fx !== 0 ? patrolNodes[intId].y : patrolNodes[intId].x,
                laneOffset: laneOff,
                roadNodes: [intId],
                speedFactor: 0.95,
                cost: len
              });
            } else if (Math.abs(cross) > 0.5) {
              const isRight = cross > 0;
              const radius = isRight ? laneOff : (roadW - laneOff);
              const arcCenter = {
                x: inN.x + outN.fx * radius,
                y: inN.y + outN.fy * radius
              };
              const startAngle = Math.atan2(inN.y - arcCenter.y, inN.x - arcCenter.x);
              const deltaAngle = isRight ? (Math.PI * 0.5) : (-Math.PI * 0.5);
              const len = Math.PI * 0.5 * radius;
              addRlEdge({
                from: inId,
                to: outId,
                kind: isRight ? "turn_right" : "turn_left",
                isCurved: true,
                p0: { x: inN.x, y: inN.y },
                p3: { x: outN.x, y: outN.y },
                arcCenter,
                radius,
                startAngle,
                deltaAngle,
                length: len,
                fx: inN.fx,
                fy: inN.fy,
                rx: inN.rx,
                ry: inN.ry,
                roadNodes: [intId],
                speedFactor: turnSpeedMul,
                cost: len * (isRight ? 1.15 : 1.3)
              });
            } else if (dot < -0.5 && outs.length === 1) {
              addUturnEdge(inId, outId, 3.0);
            }
          }
        }
      }

      const checkStrongConnectivity = () => {
        if (!rlNodes.length) return false;
        const fwd = new Set([0]);
        const fq = [0];
        while (fq.length) {
          const u = fq.shift();
          for (const eid of rlNodes[u].outEdges) {
            const v = rlEdges[eid].to;
            if (!fwd.has(v)) {
              fwd.add(v);
              fq.push(v);
            }
          }
        }
        if (fwd.size !== rlNodes.length) return false;
        const rev = new Set([0]);
        const rq = [0];
        while (rq.length) {
          const u = rq.shift();
          for (const eid of revAdj[u]) {
            const v = rlEdges[eid].from;
            if (!rev.has(v)) {
              rev.add(v);
              rq.push(v);
            }
          }
        }
        return rev.size === rlNodes.length;
      };

      let stronglyConnected = checkStrongConnectivity();
      if (!stronglyConnected) {
        for (const intId of allIntIds) {
          const ins = inPortsByInt.get(intId) || [];
          const outs = outPortsByInt.get(intId) || [];
          if (outs.length > 2) continue;
          for (const inId of ins) {
            const inN = rlNodes[inId];
            for (const outId of outs) {
              const outN = rlNodes[outId];
              const dot = inN.fx * outN.fx + inN.fy * outN.fy;
              if (dot < -0.5) {
                const exists = inN.outEdges.some((eid) => rlEdges[eid].to === outId);
                if (!exists) addUturnEdge(inId, outId, 5.0);
              }
            }
          }
        }
        stronglyConnected = checkStrongConnectivity();
      }

      roadLaneGraph = {
        laneOffset: laneOff,
        roadWidth: roadW,
        nodes: rlNodes,
        edges: rlEdges,
        straightEdgeIds,
        stronglyConnected
      };

      // Deterministic cruiser spawn selection on clear straight lane midpoints
      const targetCruisers = preset.cruiserCount || 0;
      if (targetCruisers > 0 && straightEdgeIds.length > 0) {
        const obbHitsRect = (cx, cy, fx, fy, rx, ry, hL, hW, rect) => {
          const rcx = rect.x + rect.w * 0.5;
          const rcy = rect.y + rect.h * 0.5;
          const rhx = rect.w * 0.5;
          const rhy = rect.h * 0.5;
          const dx = rcx - cx;
          const dy = rcy - cy;
          // Separating axes: world X, world Y, OBB F, OBB R
          if (Math.abs(dx) > rhx + Math.abs(fx) * hL + Math.abs(rx) * hW) return false;
          if (Math.abs(dy) > rhy + Math.abs(fy) * hL + Math.abs(ry) * hW) return false;
          if (Math.abs(dx * fx + dy * fy) > hL + Math.abs(fx) * rhx + Math.abs(fy) * rhy) return false;
          if (Math.abs(dx * rx + dy * ry) > hW + Math.abs(rx) * rhx + Math.abs(ry) * rhy) return false;
          return true;
        };
        const getSpecRect = cfg.getPropColliderRect;
        const propObstacles = [];
        for (let i = 0; i < props.length; i++) {
          const pr = props[i];
          if (pr.kind === "van") {
            propObstacles.push({ x: pr.x, y: pr.y, w: pr.w || 156, h: pr.h || 66 });
          } else if (getSpecRect) {
            const sr = getSpecRect(pr);
            if (sr) propObstacles.push(sr);
          }
        }
        const cwExpanded = crosswalks.map((cw) => {
          const cr = cw.rect || cw;
          return { x: cr.x - 40, y: cr.y - 40, w: (cr.w || 0) + 80, h: (cr.h || 0) + 80 };
        });

        const isCruiserSpotClear = (cx, cy, fx, fy, rx, ry, hL, hW, checkCw) => {
          for (let i = 0; i < walls.length; i++) {
            const w = walls[i];
            if (w.shape === "diagonal") continue;
            if (obbHitsRect(cx, cy, fx, fy, rx, ry, hL, hW, w)) return false;
          }
          for (let i = 0; i < propObstacles.length; i++) {
            if (obbHitsRect(cx, cy, fx, fy, rx, ry, hL, hW, propObstacles[i])) return false;
          }
          if (checkCw) {
            for (let i = 0; i < cwExpanded.length; i++) {
              if (obbHitsRect(cx, cy, fx, fy, rx, ry, hL, hW, cwExpanded[i])) return false;
            }
          }
          return true;
        };

        const cands = [];
        for (const eid of straightEdgeIds) {
          const e = rlEdges[eid];
          if (e.length < 180) continue;
          const sMid = e.length * 0.5;
          const cx = (e.p0.x + e.p3.x) * 0.5;
          const cy = (e.p0.y + e.p3.y) * 0.5;
          const dSpawn = Math.hypot(cx - spawn.x, cy - spawn.y);
          if (dSpawn < 240) continue;
          if (!isCruiserSpotClear(cx, cy, e.fx, e.fy, e.rx, e.ry, 76, 35, true)) continue;
          cands.push({ edgeId: eid, s: sMid, x: cx, y: cy, angle: Math.atan2(e.fy, e.fx), fromNode: e.from, toNode: e.to, dSpawn });
        }
        // Fallback relaxing crosswalk margin / player distance if map is tight
        if (cands.length < targetCruisers) {
          for (const eid of straightEdgeIds) {
            if (cands.some((c) => c.edgeId === eid)) continue;
            const e = rlEdges[eid];
            if (e.length < 150) continue;
            const cx = (e.p0.x + e.p3.x) * 0.5;
            const cy = (e.p0.y + e.p3.y) * 0.5;
            if (!isCruiserSpotClear(cx, cy, e.fx, e.fy, e.rx, e.ry, 72, 31, false)) continue;
            cands.push({ edgeId: eid, s: e.length * 0.5, x: cx, y: cy, angle: Math.atan2(e.fy, e.fx), fromNode: e.from, toNode: e.to, dSpawn: Math.hypot(cx - spawn.x, cy - spawn.y) });
          }
        }

        const picked = [];
        while (picked.length < targetCruisers && cands.length > 0) {
          let bestIdx = 0;
          let bestScore = -Infinity;
          let bestEdgeId = Infinity;
          for (let i = 0; i < cands.length; i++) {
            const c = cands[i];
            let minSel = 900;
            if (picked.length > 0) {
              minSel = Infinity;
              for (const pk of picked) {
                minSel = Math.min(minSel, Math.hypot(c.x - pk.x, c.y - pk.y));
              }
            }
            const score = c.dSpawn + 0.4 * Math.min(minSel, 1200);
            if (score > bestScore + 1e-4 || (Math.abs(score - bestScore) <= 1e-4 && c.edgeId < bestEdgeId)) {
              bestScore = score;
              bestIdx = i;
              bestEdgeId = c.edgeId;
            }
          }
          const chosen = cands.splice(bestIdx, 1)[0];
          picked.push(chosen);
          cruiserSpawns.push({
            edgeId: chosen.edgeId,
            s: chosen.s,
            x: chosen.x,
            y: chosen.y,
            angle: chosen.angle,
            fromNode: chosen.fromNode,
            toNode: chosen.toNode
          });
        }
      }
    }

    // --- Phase 2: Multi-Story Upper Floors, Interior Stairwells, Fire Escapes & Skyline Fillers ---
    const msRng = createRng(`${seed}_multistory`);
    const msCfg = (TUNING && window.TF.config.MULTI_STORY_CONFIG) || window.TF.config.MULTI_STORY_CONFIG || {
      maxTotalStories: 4,
      fireEscape: { depth: 42, lowLen: 20, flightLen: 64, highLen: 46, doorW: 42, doorH: 78 },
      skylineTierRules: { 1: [[1, 0.85], [2, 0.15]], 2: [[2, 0.5], [3, 0.5]], 3: [[2, 0.2], [3, 0.4], [4, 0.4]] }
    };
    const stairwells = [...towerExtras.stairwells];
    const fireEscapes = [...towerExtras.fireEscapes];
    const upperWalls = [...towerExtras.upperWalls];
    const upperWindows = [...towerExtras.upperWindows];
    const upperRooms = [...towerExtras.upperRooms];
    const skylineFillers = [];
    const curbBaseY = (TUNING && TUNING.sidewalkCurbHeight) || 4.0;
    const msWallT = wt || 16;

    const hashLotSeedMs = (lotObj) => {
      const s = `${lotObj ? (lotObj.id || "") : ""}|${lotObj ? (lotObj.label || "") : ""}`;
      let h = 2166136261 >>> 0;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      return h;
    };
    const isLotBrickExterior = (lotObj) => {
      if (!lotObj) return false;
      if (lotObj.type === "residential_home") return lotObj.variant === "brick_ranch";
      const t = (lotObj.tier === 1 || lotObj.tier === 2 || lotObj.tier === 3)
        ? lotObj.tier
        : lotObj.type === "bank" ? 3
        : (lotObj.type === "electronics" || lotObj.type === "jewelry" || lotObj.type === "pawn_shop" || lotObj.type === "liquor_store") ? 2
        : 1;
      const idx = hashLotSeedMs(lotObj) % 3;
      return (t === 1 && idx === 1) || (t === 3 && idx === 2);
    };

    const UPPER_LOOT_BY_TYPE = {
      bank: ["bearer_bonds", "gold_bar", "mint_coins", "bullion_medals", "platinum_bar", "cash_box"],
      electronics: ["laptop_case", "tablet_slate", "vr_headset", "drone_pack", "gpu_crate", "server_blade"],
      restaurant: ["vintage_champagne", "top_shelf_whiskey", "cash_box", "rare_scotch", "phone_box"],
      liquor_store: ["rare_scotch", "vintage_champagne", "top_shelf_whiskey", "cash_box", "house_wine"],
      default: ["cash_box", "laptop_case", "watch_tray", "tablet_slate"]
    };

    const rectsOverlap = (a, b, pad = 0) =>
      a.x < b.x + b.w + pad &&
      a.x + a.w + pad > b.x &&
      a.y < b.y + b.h + pad &&
      a.y + a.h + pad > b.y;

    const rectInside = (inner, outer, margin = 0) =>
      inner.x >= outer.x + margin &&
      inner.y >= outer.y + margin &&
      inner.x + inner.w <= outer.x + outer.w - margin &&
      inner.y + inner.h <= outer.y + outer.h - margin;

    const otherLotBuildingRects = [];
    for (const l of lots) {
      const parts = Array.isArray(l.buildingParts) && l.buildingParts.length
        ? l.buildingParts
        : [l.buildingRect, l.extraRect].filter(Boolean);
      for (const p of parts) {
        if (p) otherLotBuildingRects.push({ lotId: l.id, x: p.x, y: p.y, w: p.w, h: p.h });
      }
    }

    const collectWallDoorGaps = (br) => {
      const gaps = [];
      const edgeTol = msWallT + 4;
      const bw = br.w;
      const bh = br.h;
      const segs = { N: [], S: [], W: [], E: [] };
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.kind !== "building" && w.kind !== "window") continue;
        if (Math.abs(w.y - br.y) <= edgeTol && w.x >= br.x - 4 && w.x + w.w <= br.x + bw + 4 && w.w > w.h) {
          segs.N.push([w.x, w.x + w.w]);
        } else if (Math.abs((w.y + w.h) - (br.y + bh)) <= edgeTol && w.x >= br.x - 4 && w.x + w.w <= br.x + bw + 4 && w.w > w.h) {
          segs.S.push([w.x, w.x + w.w]);
        } else if (Math.abs(w.x - br.x) <= edgeTol && w.y >= br.y - 4 && w.y + w.h <= br.y + bh + 4 && w.h > w.w) {
          segs.W.push([w.y, w.y + w.h]);
        } else if (Math.abs((w.x + w.w) - (br.x + bw)) <= edgeTol && w.y >= br.y - 4 && w.y + w.h <= br.y + bh + 4 && w.h > w.w) {
          segs.E.push([w.y, w.y + w.h]);
        }
      }
      const findGaps = (list, start, end, side) => {
        const sorted = list.slice().sort((a, b) => a[0] - b[0]);
        let cur = start + msWallT;
        const limit = end - msWallT;
        for (const [a, b] of sorted) {
          if (a - cur >= 28) {
            const c = (cur + a) * 0.5;
            const gw = a - cur;
            if (side === "N") gaps.push({ side, x: cur, y: br.y - 26, w: gw, h: 66, cx: c, cy: br.y });
            else if (side === "S") gaps.push({ side, x: cur, y: br.y + bh - 40, w: gw, h: 66, cx: c, cy: br.y + bh });
            else if (side === "W") gaps.push({ side, x: br.x - 26, y: cur, w: 66, h: gw, cx: br.x, cy: c });
            else if (side === "E") gaps.push({ side, x: br.x + bw - 40, y: cur, w: 66, h: gw, cx: br.x + bw, cy: c });
          }
          if (b > cur) cur = b;
        }
        if (limit - cur >= 28) {
          const c = (cur + limit) * 0.5;
          const gw = limit - cur;
          if (side === "N") gaps.push({ side, x: cur, y: br.y - 26, w: gw, h: 66, cx: c, cy: br.y });
          else if (side === "S") gaps.push({ side, x: cur, y: br.y + bh - 40, w: gw, h: 66, cx: c, cy: br.y + bh });
          else if (side === "W") gaps.push({ side, x: br.x - 26, y: cur, w: 66, h: gw, cx: br.x, cy: c });
          else if (side === "E") gaps.push({ side, x: br.x + bw - 40, y: cur, w: 66, h: gw, cx: br.x + bw, cy: c });
        }
      };
      findGaps(segs.N, br.x, br.x + bw, "N");
      findGaps(segs.S, br.x, br.x + bw, "S");
      findGaps(segs.W, br.y, br.y + bh, "W");
      findGaps(segs.E, br.y, br.y + bh, "E");
      return gaps;
    };

    const addUpperPerimeter = (lotId, br, topY, storyH, upperDoor, lotUpperWins) => {
      const t = msWallT;
      const pushSeg = (x, y, w, h, extra) => {
        if (w < 2 || h < 2) return;
        const seg = { kind: "building", lotId, floor: 1, x, y, w, h, baseY: topY, height: storyH };
        if (extra) Object.assign(seg, extra);
        upperWalls.push(seg);
      };
      const pushLintel = (ud) => {
        const dH = ud.doorH || 78;
        const lintelH = storyH - dH;
        if (lintelH > 1) {
          pushSeg(ud.x, ud.y, ud.w, ud.h, { isLintel: true, blocksMovement: false, baseY: topY + dH, height: lintelH });
        }
      };
      const emitEdgeWithGaps = (side, startCoord, endCoord, fixedCoord, isHoriz) => {
        const cuts = [];
        if (upperDoor && upperDoor.side === side) {
          cuts.push({
            s: isHoriz ? upperDoor.x : upperDoor.y,
            e: isHoriz ? (upperDoor.x + upperDoor.w) : (upperDoor.y + upperDoor.h),
            kind: "door",
            ref: upperDoor
          });
        }
        if (lotUpperWins && lotUpperWins.length) {
          for (const uw of lotUpperWins) {
            if (uw.side !== side) continue;
            cuts.push({
              s: isHoriz ? uw.x : uw.y,
              e: isHoriz ? (uw.x + uw.w) : (uw.y + uw.h),
              kind: "window",
              ref: uw
            });
          }
        }
        cuts.sort((a, b) => a.s - b.s);
        let cur = startCoord;
        for (const c of cuts) {
          const cs = Math.max(startCoord, c.s);
          const ce = Math.min(endCoord, c.e);
          if (cs > cur) {
            if (isHoriz) pushSeg(cur, fixedCoord, cs - cur, t);
            else pushSeg(fixedCoord, cur, t, cs - cur);
          }
          if (c.kind === "door") {
            pushLintel(c.ref);
          } else {
            const win = c.ref;
            const sillH = win.sillH || 24;
            const winTop = sillH + (win.winH || 44);
            // Solid sill prevents falling through intact 2F windows; tagged with upperWindowId for vaulting once broken
            pushSeg(win.x, win.y, win.w, win.h, {
              isWindowSill: true,
              upperWindowId: win.id,
              blocksMovement: true,
              baseY: topY,
              height: sillH
            });
            if (storyH > winTop + 1) {
              pushSeg(win.x, win.y, win.w, win.h, {
                isLintel: true,
                blocksMovement: false,
                baseY: topY + winTop,
                height: storyH - winTop
              });
            }
          }
          if (ce > cur) cur = ce;
        }
        if (cur < endCoord) {
          if (isHoriz) pushSeg(cur, fixedCoord, endCoord - cur, t);
          else pushSeg(fixedCoord, cur, t, endCoord - cur);
        }
      };

      emitEdgeWithGaps("N", br.x, br.x + br.w, br.y, true);
      emitEdgeWithGaps("S", br.x, br.x + br.w, br.y + br.h - t, true);
      emitEdgeWithGaps("W", br.y + t, br.y + br.h - t, br.x, false);
      emitEdgeWithGaps("E", br.y + t, br.y + br.h - t, br.x + br.w - t, false);
    };

    const buildStairColliders = (sw) => {
      const th = 4;
      const d = String(sw.dir || "s").toLowerCase();
      const isHoriz = d === "e" || d === "w";
      const groundColliders = [];
      const upperColliders = [];
      if (sw.kind === "fire_escape" && sw.flight && sw.highLanding && sw.lowLanding) {
        const fl = sw.flight;
        const hl = sw.highLanding;
        const ll = sw.lowLanding;
        const nonHighLen = (!isHoriz ? (ll.h + fl.h) : (ll.w + fl.w));
        if (!isHoriz) {
          const wallOnEast = sw.side === "W"; // W building wall touches east edge of fire escape
          const wallX = wallOnEast ? (sw.x + sw.w - th) : sw.x;
          const outerX = wallOnEast ? sw.x : (sw.x + sw.w - th);
          // Outer flank runs full length (lowLanding + flight + highLanding)
          groundColliders.push({ x: outerX, y: sw.y, w: th, h: sw.h, role: wallOnEast ? "flank_l" : "flank_r" });
          // Wall-side flank STOPS at highLanding edge so upperDoor re-entry is 100% open!
          groundColliders.push({ x: wallX, y: sw.y, w: th, h: nonHighLen, role: wallOnEast ? "flank_r" : "flank_l" });
          // Far-end guardrail at back of highLanding
          groundColliders.push({ x: sw.x, y: sw.y + sw.h - th, w: sw.w, h: th, role: "high_end" });
          // Floor-0 anti-teleport underside covers flight + highLanding (only lowLanding mouth is open)
          groundColliders.push({ x: sw.x + th, y: fl.y, w: sw.w - th * 2, h: fl.h + hl.h, role: "back_base" });
          // Floor-1 balcony guardrails (outer edge + far end + wall-side flight edge; upperDoor stays open!)
          upperColliders.push({ x: outerX, y: sw.y, w: th, h: sw.h, role: "outer_flank" });
          upperColliders.push({ x: sw.x, y: sw.y + sw.h - th, w: sw.w, h: th, role: "high_end" });
          upperColliders.push({ x: wallX, y: sw.y, w: th, h: nonHighLen, role: "wall_flight_flank" });
        } else {
          const wallOnSouth = sw.side === "N"; // N building wall touches south edge of fire escape
          const wallY = wallOnSouth ? (sw.y + sw.h - th) : sw.y;
          const outerY = wallOnSouth ? sw.y : (sw.y + sw.h - th);
          groundColliders.push({ x: sw.x, y: outerY, w: sw.w, h: th, role: wallOnSouth ? "flank_l" : "flank_r" });
          groundColliders.push({ x: sw.x, y: wallY, w: nonHighLen, h: th, role: wallOnSouth ? "flank_r" : "flank_l" });
          groundColliders.push({ x: sw.x + sw.w - th, y: sw.y, w: th, h: sw.h, role: "high_end" });
          groundColliders.push({ x: fl.x, y: sw.y + th, w: fl.w + hl.w, h: sw.h - th * 2, role: "back_base" });
          upperColliders.push({ x: sw.x, y: outerY, w: sw.w, h: th, role: "outer_flank" });
          upperColliders.push({ x: sw.x + sw.w - th, y: sw.y, w: th, h: sw.h, role: "high_end" });
          upperColliders.push({ x: sw.x, y: wallY, w: nonHighLen, h: th, role: "wall_flight_flank" });
        }
      } else if (!isHoriz) {
        groundColliders.push({ x: sw.x, y: sw.y, w: th, h: sw.h, role: "flank_l" });
        groundColliders.push({ x: sw.x + sw.w - th, y: sw.y, w: th, h: sw.h, role: "flank_r" });
        const bbH = Math.round(sw.h * 0.70);
        const bbY = d === "s" ? (sw.y + sw.h - bbH) : sw.y;
        groundColliders.push({ x: sw.x + th, y: bbY, w: sw.w - th * 2, h: bbH, role: "back_base" });
        if (sw.kind === "interior_stair") {
          upperColliders.push({ x: sw.x, y: sw.y, w: th, h: sw.h, role: "rail_l" });
          upperColliders.push({ x: sw.x + sw.w - th, y: sw.y, w: th, h: sw.h, role: "rail_r" });
          const endY = d === "s" ? sw.y : (sw.y + sw.h - th);
          upperColliders.push({ x: sw.x, y: endY, w: sw.w, h: th, role: "rail_end" });
        }
      } else {
        groundColliders.push({ x: sw.x, y: sw.y, w: sw.w, h: th, role: "flank_l" });
        groundColliders.push({ x: sw.x, y: sw.y + sw.h - th, w: sw.w, h: th, role: "flank_r" });
        const bbW = Math.round(sw.w * 0.70);
        const bbX = d === "e" ? (sw.x + sw.w - bbW) : sw.x;
        groundColliders.push({ x: bbX, y: sw.y + th, w: bbW, h: sw.h - th * 2, role: "back_base" });
        if (sw.kind === "interior_stair") {
          upperColliders.push({ x: sw.x, y: sw.y, w: sw.w, h: th, role: "rail_l" });
          upperColliders.push({ x: sw.x, y: sw.y + sw.h - th, w: sw.w, h: th, role: "rail_r" });
          const endX = d === "e" ? sw.x : (sw.x + sw.w - th);
          upperColliders.push({ x: endX, y: sw.y, w: th, h: sw.h, role: "rail_end" });
        }
      }
      sw.groundColliders = groundColliders;
      sw.upperColliders = upperColliders;
      sw.fullFootprint = { x: sw.x, y: sw.y, w: sw.w, h: sw.h };
    };

    const STAIR_BLOCK_PROP_KINDS = new Set(["desk", "display_unit", "filler_furniture", "dining_table", "dining_booth", "counter", "shelf"]);
    const STAIR_BLOCK_WALL_KINDS = new Set(["building", "interior", "vault", "counter", "window", "pillar", "prop_collider"]);

    for (const lot of lots) {
      if (lot.isHeroTower) continue;
      const arch = resolveArchetype(lot.type, lot.tier);
      const isMulti = (lot.tileCount || 1) >= 2 || (lot.spanW || 1) > 1 || (lot.spanH || 1) > 1;
      const tileCountForTier = lot.tileCount || (lot.footprintShape === "L" ? 3 : ((lot.spanW || 1) * (lot.spanH || 1))) || 1;
      const buildingTier = tileCountForTier >= 3 ? 3 : tileCountForTier >= 2 ? 2 : 1;
      lot.storyHeight =
        lot.type === "residential_home" ? 78 :
        (lot.type === "bank" || isMulti) ? 112 : 92;
      lot.buildingTier = buildingTier;
      lot.totalStories = 1;
      lot.isBrickExterior = isLotBrickExterior(lot);
      lot.hasUpperFloor = false;
      lot.hasFireEscape = false;
      lot.skylineFillers = [];
      lot.upperFloorRect = null;

      const br = lot.buildingRect || (lot.buildingParts && lot.buildingParts[0]);
      if (!br || !lot.isIndoor) continue;

      const tier = lot.tier || 1;
      const canUpper =
        arch.hasUpperFloor === true &&
        tier >= 2 &&
        br.w >= 200 &&
        br.h >= 200;

      if (canUpper) {
        const baseY = curbBaseY;
        const topY = baseY + lot.storyHeight;
        const doorGaps = collectWallDoorGaps(br);
        const lotLocked = lockedDoors.filter((d) => d.lotId === lot.id);
        const lotIntDoors = interiorDoors.filter((d) => d.lotId === lot.id);
        const lotProps = props.filter((p) => p.lotId === lot.id);
        const lotVaults = rooms.filter((r) => r.lotId === lot.id && r.kind === "vault");
        const lotSafes = safes.filter((s) => s.lotId === lot.id && !s.floor);
        const lotSearchables = searchables.filter((s) => s.lotId === lot.id && !s.floor);
        const lotLoot = lootSockets.filter((l) => l.lotId === lot.id && !l.floor);
        const lotPanels = securityPanels.filter((sp) => sp.lotId === lot.id);
        const lotWalls = walls.filter((w) => STAIR_BLOCK_WALL_KINDS.has(w.kind) && rectsOverlap(w, br, 28));

        // 1. Strict interior stairwell candidate search with >= 60u landing aprons
        const innerX = br.x + msWallT + 4;
        const innerY = br.y + msWallT + 4;
        const innerR = br.x + br.w - msWallT - 4;
        const innerB = br.y + br.h - msWallT - 4;
        const innerBounds = { x: br.x + msWallT + 2, y: br.y + msWallT + 2, w: br.w - (msWallT + 2) * 2, h: br.h - (msWallT + 2) * 2 };
        const swShort = 44;
        const swLong = 112;
        const apronD = 60;
        const stairCands = [];
        const addVertRun = (sx, sy) => {
          if (sx < innerX || sx + swShort > innerR || sy < innerY || sy + swLong > innerB) return;
          stairCands.push({ x: sx, y: sy, w: swShort, h: swLong, dir: "s" });
          stairCands.push({ x: sx, y: sy, w: swShort, h: swLong, dir: "n" });
        };
        const addHorizRun = (sx, sy) => {
          if (sx < innerX || sx + swLong > innerR || sy < innerY || sy + swShort > innerB) return;
          stairCands.push({ x: sx, y: sy, w: swLong, h: swShort, dir: "e" });
          stairCands.push({ x: sx, y: sy, w: swLong, h: swShort, dir: "w" });
        };
        const xOffsets = [0, 36, 72, 112, Math.round((innerR - innerX) * 0.5) - swShort * 0.5];
        const yFracs = [0.18, 0.35, 0.5, 0.65, 0.82];
        for (const xo of xOffsets) {
          for (const yf of yFracs) {
            const sy = Math.round(innerY + (innerB - innerY - swLong) * yf);
            addVertRun(Math.round(innerX + xo), sy);
            addVertRun(Math.round(innerR - swShort - xo), sy);
          }
        }
        const yOffsets = [0, 36, 72, 112, Math.round((innerB - innerY) * 0.5) - swShort * 0.5];
        const xFracs = [0.18, 0.35, 0.5, 0.65, 0.82];
        for (const yo of yOffsets) {
          for (const xf of xFracs) {
            const sx = Math.round(innerX + (innerR - innerX - swLong) * xf);
            addHorizRun(sx, Math.round(innerY + yo));
            addHorizRun(sx, Math.round(innerB - swShort - yo));
          }
        }

        const makeAprons = (cand) => {
          if (cand.dir === "s") {
            return {
              bottomApron: { x: cand.x, y: cand.y - apronD, w: cand.w, h: apronD },
              topApron: { x: cand.x, y: cand.y + cand.h, w: cand.w, h: apronD }
            };
          }
          if (cand.dir === "n") {
            return {
              bottomApron: { x: cand.x, y: cand.y + cand.h, w: cand.w, h: apronD },
              topApron: { x: cand.x, y: cand.y - apronD, w: cand.w, h: apronD }
            };
          }
          if (cand.dir === "e") {
            return {
              bottomApron: { x: cand.x - apronD, y: cand.y, w: apronD, h: cand.h },
              topApron: { x: cand.x + cand.w, y: cand.y, w: apronD, h: cand.h }
            };
          }
          return {
            bottomApron: { x: cand.x + cand.w, y: cand.y, w: apronD, h: cand.h },
            topApron: { x: cand.x - apronD, y: cand.y, w: apronD, h: cand.h }
          };
        };

        const isRectClearForStair = (r) => {
          if (!rectInside(r, innerBounds, 0)) return false;
          for (const w of lotWalls) {
            const pad = w.kind === "window" ? 24 : 2;
            if (rectsOverlap(r, w, pad)) return false;
          }
          for (const g of doorGaps) { if (rectsOverlap(r, g, 4)) return false; }
          for (const d of lotLocked) { if (rectsOverlap(r, d, 8)) return false; }
          for (const id of lotIntDoors) {
            if (rectsOverlap(r, { x: id.x - 16, y: id.y - 16, w: 32, h: 32 }, 4)) return false;
          }
          for (const vr of lotVaults) { if (rectsOverlap(r, vr, 6)) return false; }
          for (const sf of lotSafes) { if (rectsOverlap(r, sf, 6)) return false; }
          for (const sr of lotSearchables) { if (rectsOverlap(r, sr, 4)) return false; }
          for (const lk of lotLoot) {
            if (rectsOverlap(r, { x: lk.x - 10, y: lk.y - 10, w: 20, h: 20 }, 2)) return false;
          }
          for (const pr of lotProps) {
            if (STAIR_BLOCK_PROP_KINDS.has(pr.kind)) {
              const prR = { x: pr.x, y: pr.y, w: pr.w || 18, h: pr.h || 18 };
              if (rectsOverlap(r, prR, 2)) return false;
            }
          }
          return true;
        };

        let bestStair = null;
        let bestAprons = null;
        for (const cand of stairCands) {
          const ap = makeAprons(cand);
          if (isRectClearForStair(cand) && isRectClearForStair(ap.bottomApron) && isRectClearForStair(ap.topApron)) {
            bestStair = cand;
            bestAprons = ap;
            break;
          }
        }

        // Strict policy: if NO zero-conflict stairwell + aprons exist, skip accessible 2F (still run skyline fillers below!)
        if (bestStair) {
        lot.hasUpperFloor = true;
        lot.upperFloorRect = { x: br.x, y: br.y, w: br.w, h: br.h };

        const isHoriz = bestStair.w > bestStair.h;
        let lowLanding;
        let highLanding;
        if (bestStair.dir === "s") {
          lowLanding = { x: bestStair.x, y: bestStair.y, w: bestStair.w, h: 24 };
          highLanding = { x: bestStair.x, y: bestStair.y + bestStair.h - 24, w: bestStair.w, h: 24 };
        } else if (bestStair.dir === "n") {
          lowLanding = { x: bestStair.x, y: bestStair.y + bestStair.h - 24, w: bestStair.w, h: 24 };
          highLanding = { x: bestStair.x, y: bestStair.y, w: bestStair.w, h: 24 };
        } else if (bestStair.dir === "e") {
          lowLanding = { x: bestStair.x, y: bestStair.y, w: 24, h: bestStair.h };
          highLanding = { x: bestStair.x + bestStair.w - 24, y: bestStair.y, w: 24, h: bestStair.h };
        } else {
          lowLanding = { x: bestStair.x + bestStair.w - 24, y: bestStair.y, w: 24, h: bestStair.h };
          highLanding = { x: bestStair.x, y: bestStair.y, w: 24, h: bestStair.h };
        }
        const intSwEntry = {
          id: `stair_${lot.id}`,
          lotId: lot.id,
          kind: "interior_stair",
          x: bestStair.x,
          y: bestStair.y,
          w: bestStair.w,
          h: bestStair.h,
          dir: bestStair.dir,
          horizontal: isHoriz,
          lowLanding,
          highLanding,
          bottomApron: bestAprons.bottomApron,
          topApron: bestAprons.topApron,
          floorLow: 0,
          floorHigh: 1,
          baseY,
          topY,
          storyHeight: lot.storyHeight
        };
        buildStairColliders(intSwEntry);
        stairwells.push(intSwEntry);

        // 2. External fire escape (contiguous non-overlapping lowLanding + flight + highLanding)
        let upperDoor = null;
        const feCfg = msCfg.fireEscape || { depth: 42, lowLen: 20, flightLen: 64, highLen: 46, doorW: 42, doorH: 78 };
        const feDoorH = feCfg.doorH || 78;
        if (arch.hasFireEscape === true && lot.rect) {
          const feDepth = feCfg.depth || 42;
          const lowLen = feCfg.lowLen || 20;
          const flightLen = feCfg.flightLen || 64;
          const highLen = feCfg.highLen || 46;
          const feLen = lowLen + flightLen + highLen; // 130u
          const udW = feCfg.doorW || 42;
          const sidesOrder = ["W", "E", "N", "S"];
          const rot = Math.floor(msRng.next() * 4) % 4;
          const lot1fWins = walls.filter((w) => w.kind === "window" && w.lotId === lot.id);
          const sideHasWin = (s) => {
            for (let wi = 0; wi < lot1fWins.length; wi++) {
              const w = lot1fWins[wi];
              if (w.side === s) return true;
            }
            return false;
          };
          const baseOrdered = sidesOrder.slice(rot).concat(sidesOrder.slice(0, rot));
          const orderedSides = [
            ...baseOrdered.filter((s) => !sideHasWin(s)),
            ...baseOrdered.filter((s) => sideHasWin(s))
          ];
          for (const side of orderedSides) {
            const offsets = [0.5, 0.25, 0.75, 0.1, 0.9, 0.0, 1.0];
            let placedFe = false;
            for (const frac of offsets) {
              let feX;
              let feY;
              let feW;
              let feH;
              let feDir;
              if (side === "W") {
                feW = feDepth; feH = feLen; feX = br.x - feDepth; feY = Math.round(br.y + (br.h - feLen) * frac); feDir = "s";
              } else if (side === "E") {
                feW = feDepth; feH = feLen; feX = br.x + br.w; feY = Math.round(br.y + (br.h - feLen) * frac); feDir = "s";
              } else if (side === "N") {
                feW = feLen; feH = feDepth; feX = Math.round(br.x + (br.w - feLen) * frac); feY = br.y - feDepth; feDir = "e";
              } else {
                feW = feLen; feH = feDepth; feX = Math.round(br.x + (br.w - feLen) * frac); feY = br.y + br.h; feDir = "e";
              }
              const feRect = { x: feX, y: feY, w: feW, h: feH };
              if (!rectInside(feRect, lot.rect, 8)) continue;
              let blocked = false;
              // Never cross or obstruct 1F display/storefront windows on the host wall (12u inward test)
              const wx0 = feX - (side === "E" ? 12 : 0);
              const wx1 = feX + feW + (side === "W" ? 12 : 0);
              const wy0 = feY - (side === "S" ? 12 : 0);
              const wy1 = feY + feH + (side === "N" ? 12 : 0);
              for (let wi = 0; wi < lot1fWins.length; wi++) {
                const w = lot1fWins[wi];
                if (wx0 < w.x + w.w && wx1 > w.x && wy0 < w.y + w.h && wy1 > w.y) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) continue;
              for (const ob of otherLotBuildingRects) {
                if (ob.lotId === lot.id && ob.x === br.x && ob.y === br.y && ob.w === br.w && ob.h === br.h) continue;
                if (rectsOverlap(feRect, ob, 2)) { blocked = true; break; }
              }
              if (blocked) continue;
              for (const g of doorGaps) {
                if (rectsOverlap(feRect, { x: g.cx - 20, y: g.cy - 20, w: 40, h: 40 }, 24)) { blocked = true; break; }
              }
              if (blocked) continue;
              for (const sp of lotPanels) {
                if (rectsOverlap(feRect, { x: sp.x - 7, y: sp.y - 7, w: 14, h: 14 }, 20)) { blocked = true; break; }
              }
              if (blocked) continue;
              // Keep fire escape clear of sidewalk pedestrian nodes (26u)
              for (let sni = 0; sni < sidewalkNodes.length; sni++) {
                const sn = sidewalkNodes[sni];
                if (sn.x >= feRect.x - 26 && sn.x <= feRect.x + feRect.w + 26 && sn.y >= feRect.y - 26 && sn.y <= feRect.y + feRect.h + 26) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) continue;

              lot.hasFireEscape = true;
              let feLow;
              let feFlight;
              let feHigh;
              let feBottomApron;
              let feTopApron;
              const doorMargin = Math.floor((highLen - udW) * 0.5);
              if (side === "W" || side === "E") {
                feLow = { x: feX, y: feY, w: feW, h: lowLen };
                feFlight = { x: feX, y: feY + lowLen, w: feW, h: flightLen };
                feHigh = { x: feX, y: feY + lowLen + flightLen, w: feW, h: highLen };
                feBottomApron = { x: feX, y: feY - 24, w: feW, h: 24 };
                feTopApron = {
                  x: side === "W" ? (br.x + msWallT) : (br.x + br.w - msWallT - 28),
                  y: feHigh.y,
                  w: 28,
                  h: highLen
                };
                upperDoor = {
                  side,
                  x: side === "W" ? br.x : br.x + br.w - msWallT,
                  y: feHigh.y + doorMargin,
                  w: msWallT,
                  h: udW,
                  doorH: feDoorH
                };
              } else {
                feLow = { x: feX, y: feY, w: lowLen, h: feH };
                feFlight = { x: feX + lowLen, y: feY, w: flightLen, h: feH };
                feHigh = { x: feX + lowLen + flightLen, y: feY, w: highLen, h: feH };
                feBottomApron = { x: feX - 24, y: feY, w: 24, h: feH };
                feTopApron = {
                  x: feHigh.x,
                  y: side === "N" ? (br.y + msWallT) : (br.y + br.h - msWallT - 28),
                  w: highLen,
                  h: 28
                };
                upperDoor = {
                  side,
                  x: feHigh.x + doorMargin,
                  y: side === "N" ? br.y : br.y + br.h - msWallT,
                  w: udW,
                  h: msWallT,
                  doorH: feDoorH
                };
              }
              const weatherSeed = msRng.next();
              const metalVariant = (lot.isBrickExterior && weatherSeed < 0.55) ? "rust_red" : "charcoal";
              const feEntry = {
                id: `fe_${lot.id}`,
                lotId: lot.id,
                kind: "fire_escape",
                side,
                x: feX,
                y: feY,
                w: feW,
                h: feH,
                dir: feDir,
                lowLanding: feLow,
                flight: feFlight,
                highLanding: feHigh,
                bottomApron: feBottomApron,
                topApron: feTopApron,
                upperDoor,
                metalVariant,
                weatherSeed,
                floorLow: 0,
                floorHigh: 1,
                baseY,
                topY,
                storyHeight: lot.storyHeight
              };
              buildStairColliders(feEntry);
              fireEscapes.push(feEntry);
              stairwells.push(feEntry);
              placedFe = true;
              break;
            }
            if (placedFe) break;
          }
        }

        // 3. Optional interior partition wall on 2F
        const lotPartRects = [];
        if (br.w >= 260 && br.h >= 240) {
          const partY = Math.round(br.y + br.h * 0.48);
          const doorCX = Math.round(br.x + br.w * 0.5);
          const doorW = 56;
          const partRect = { x: br.x + msWallT, y: partY - 6, w: br.w - msWallT * 2, h: 12 };
          const stairClear = !bestStair || (!rectsOverlap(partRect, bestStair, 8) && !rectsOverlap(partRect, bestAprons.topApron, 6));
          const udoorClear = !upperDoor || !rectsOverlap(partRect, upperDoor, 56);
          if (stairClear && udoorClear) {
            const leftW = (doorCX - doorW * 0.5) - (br.x + msWallT);
            const rightX = doorCX + doorW * 0.5;
            const rightW = (br.x + br.w - msWallT) - rightX;
            if (leftW >= 24) {
              const seg = { kind: "interior", lotId: lot.id, floor: 1, x: br.x + msWallT, y: partY - 6, w: leftW, h: 12, baseY: topY, height: lot.storyHeight };
              upperWalls.push(seg);
              lotPartRects.push(seg);
            }
            if (rightW >= 24) {
              const seg = { kind: "interior", lotId: lot.id, floor: 1, x: rightX, y: partY - 6, w: rightW, h: 12, baseY: topY, height: lot.storyHeight };
              upperWalls.push(seg);
              lotPartRects.push(seg);
            }
          }
        }

        // 4. Upper-floor room entry
        upperRooms.push({
          id: `ufloor_${lot.id}`,
          lotId: lot.id,
          floor: 1,
          x: br.x + msWallT,
          y: br.y + msWallT,
          w: br.w - msWallT * 2,
          h: br.h - msWallT * 2,
          label: `${lot.label || lot.type} 2F`,
          floorTheme: lot.floorTheme || "store",
          baseY: topY
        });

        // 5. Upper-floor loot, safe & searchables (with real 2F solid props underneath every anchor!)
        const uPad = msWallT + 22;
        const ux0 = br.x + uPad;
        const uy0 = br.y + uPad;
        const ux1 = br.x + br.w - uPad;
        const uy1 = br.y + br.h - uPad;
        const placedUpperSpots = [];
        const lotUpperPropBoxes = [];
        const isUpperSpotClear = (sx, sy, halfW = 16, halfH = 16) => {
          const r = { x: sx - halfW, y: sy - halfH, w: halfW * 2, h: halfH * 2 };
          if (sx - halfW < ux0 || sx + halfW > ux1 || sy - halfH < uy0 || sy + halfH > uy1) return false;
          if (bestStair && rectsOverlap(r, bestStair, 14)) return false;
          if (bestAprons && rectsOverlap(r, bestAprons.topApron, 6)) return false;
          if (upperDoor && rectsOverlap(r, upperDoor, 56)) return false;
          for (const pr of lotPartRects) {
            if (rectsOverlap(r, pr, 12)) return false;
          }
          for (const ps of placedUpperSpots) {
            if (rectsOverlap(r, ps, 14)) return false;
          }
          return true;
        };
        const pickUpperSpot = (preferred, halfW = 16, halfH = 16) => {
          for (const pt of preferred) {
            if (isUpperSpotClear(pt.x, pt.y, halfW, halfH)) {
              const box = { x: pt.x - halfW, y: pt.y - halfH, w: halfW * 2, h: halfH * 2 };
              placedUpperSpots.push(box);
              return pt;
            }
          }
          for (let tries = 0; tries < 28; tries++) {
            const sx = Math.round(msRng.range(ux0 + halfW + 4, ux1 - halfW - 4));
            const sy = Math.round(msRng.range(uy0 + halfH + 4, uy1 - halfH - 4));
            if (isUpperSpotClear(sx, sy, halfW, halfH)) {
              const box = { x: sx - halfW, y: sy - halfH, w: halfW * 2, h: halfH * 2 };
              placedUpperSpots.push(box);
              return { x: sx, y: sy };
            }
          }
          return null;
        };

        const corners = [
          { x: ux0 + 24, y: uy0 + 24 },
          { x: ux1 - 24, y: uy0 + 24 },
          { x: ux0 + 24, y: uy1 - 24 },
          { x: ux1 - 24, y: uy1 - 24 },
          { x: Math.round((ux0 + ux1) * 0.5), y: uy0 + 28 },
          { x: Math.round((ux0 + ux1) * 0.5), y: uy1 - 28 }
        ];
        const upperDeskStyle =
          lot.type === "electronics" ? "tech"
          : lot.type === "bank" ? "reception"
          : lot.type === "restaurant" ? "restaurant"
          : lot.type === "liquor_store" ? "liquor"
          : "register";

        // 1 upper-floor safe (with id === safeId so orphanSafeIds === 0)
        const safeSz = 26;
        const safePt = pickUpperSpot(corners, safeSz * 0.5 + 1, safeSz * 0.5 + 1);
        if (safePt) {
          const uSafeId = `safe_2f_${safes.length}`;
          const safeProp = {
            id: uSafeId,
            kind: "locked_safe",
            safeId: uSafeId,
            lotId: lot.id,
            floor: 1,
            baseY: topY,
            blocksMovement: true,
            anchorKind: "upper_floor",
            x: safePt.x - safeSz * 0.5,
            y: safePt.y - safeSz * 0.5,
            w: safeSz,
            h: safeSz,
            wallSide: "N",
            archetypeKey: lot.archetypeKey,
            tier
          };
          props.push(safeProp);
          lotUpperPropBoxes.push(safeProp);
          safes.push({
            id: uSafeId,
            lotId: lot.id,
            floor: 1,
            archetypeKey: lot.archetypeKey,
            buildingType: lot.type,
            tier,
            anchorKind: "upper_floor",
            roomId: `ufloor_${lot.id}`,
            roomKind: "upper_office",
            x: safePt.x - safeSz * 0.5,
            y: safePt.y - safeSz * 0.5,
            w: safeSz,
            h: safeSz,
            cx: safePt.x,
            cy: safePt.y,
            baseY: topY,
            wallSide: "N",
            rollSeed: `${seed}_safe_2f_${lot.id}`
          });
        }

        // 2-3 upper-floor lootSockets, each supported by a solid 2F desk prop (surfaceY = topY + 26)
        const lootPool = UPPER_LOOT_BY_TYPE[lot.type] || UPPER_LOOT_BY_TYPE.default;
        const lootCount = 2 + (msRng.next() < 0.5 ? 1 : 0);
        const lDeskW = 32;
        const lDeskH = 20;
        for (let li = 0; li < lootCount; li++) {
          const lPt = pickUpperSpot(corners.slice(li).concat(corners.slice(0, li)), lDeskW * 0.5 + 1, lDeskH * 0.5 + 1);
          if (!lPt) continue;
          const itemId = lootPool[Math.floor(msRng.next() * lootPool.length) % lootPool.length];
          const lDeskProp = {
            kind: "desk",
            style: upperDeskStyle,
            lotId: lot.id,
            floor: 1,
            baseY: topY,
            surfaceH: 26,
            blocksMovement: true,
            x: lPt.x - lDeskW * 0.5,
            y: lPt.y - lDeskH * 0.5,
            w: lDeskW,
            h: lDeskH,
            wallSide: null,
            orientation: "h"
          };
          props.push(lDeskProp);
          lotUpperPropBoxes.push(lDeskProp);
          lootSockets.push({
            id: `l_2f_${lootId++}`,
            lotId: lot.id,
            floor: 1,
            archetypeKey: lot.archetypeKey,
            x: lPt.x,
            y: lPt.y,
            itemId,
            onDesk: true,
            surfaceY: topY + 26
          });
        }

        // 1-2 upper-floor searchables, each backed by a matching solid 2F desk prop
        const srchCount = 1 + (msRng.next() < 0.5 ? 1 : 0);
        for (let si = 0; si < srchCount; si++) {
          const srchW = 36;
          const srchH = 18;
          const sPt = pickUpperSpot([
            { x: Math.round((ux0 + ux1) * 0.5), y: Math.round((uy0 + uy1) * 0.5) + (si === 0 ? -36 : 36) },
            { x: ux0 + 64, y: Math.round((uy0 + uy1) * 0.5) },
            { x: ux1 - 64, y: Math.round((uy0 + uy1) * 0.5) }
          ], srchW * 0.5 + 1, srchH * 0.5 + 1);
          if (!sPt) continue;
          const sId = `srch_2f_${searchables.length}`;
          const srchDeskProp = {
            kind: "desk",
            style: upperDeskStyle,
            lotId: lot.id,
            floor: 1,
            baseY: topY,
            surfaceH: 26,
            blocksMovement: true,
            searchable: true,
            searchableId: sId,
            x: sPt.x - srchW * 0.5,
            y: sPt.y - srchH * 0.5,
            w: srchW,
            h: srchH,
            wallSide: null,
            orientation: "h"
          };
          props.push(srchDeskProp);
          lotUpperPropBoxes.push(srchDeskProp);
          searchables.push({
            id: sId,
            lotId: lot.id,
            floor: 1,
            archetypeKey: lot.archetypeKey,
            tier,
            propKind: "desk",
            propStyle: upperDeskStyle,
            x: sPt.x - srchW * 0.5,
            y: sPt.y - srchH * 0.5,
            w: srchW,
            h: srchH,
            cx: sPt.x,
            cy: sPt.y,
            baseY: topY,
            wallSide: null,
            orientation: "h",
            rollSeed: `${seed}_srch_2f_${searchables.length}`
          });
        }

        // 5b. Clearance-checked 2F exterior windows (NEVER clip upperDoor, stairwell, topApron, partitions, or 2F props!)
        const lotUpperWindows = [];
        const winW = 36;
        const winH = 44;
        const sillH = 24;
        const cornerClear = 28;
        const tryPlaceSideWindows = (side) => {
          const isHoriz = side === "N" || side === "S";
          const startC = isHoriz ? (br.x + cornerClear) : (br.y + cornerClear);
          const endC = isHoriz ? (br.x + br.w - cornerClear) : (br.y + br.h - cornerClear);
          const usable = endC - startC;
          if (usable < winW + 8) return;
          const targetCount = usable >= 320 ? 3 : usable >= 180 ? 2 : 1;
          for (let wi = 0; wi < targetCount; wi++) {
            const frac = (wi + 1) / (targetCount + 1);
            const center = Math.round(startC + usable * frac);
            const c0 = center - Math.floor(winW * 0.5);
            if (c0 < startC || c0 + winW > endC) continue;
            let wr;
            let checkRect;
            if (side === "N") {
              wr = { x: c0, y: br.y, w: winW, h: msWallT };
              checkRect = { x: c0 - 14, y: br.y, w: winW + 28, h: msWallT + 28 };
            } else if (side === "S") {
              wr = { x: c0, y: br.y + br.h - msWallT, w: winW, h: msWallT };
              checkRect = { x: c0 - 14, y: br.y + br.h - msWallT - 28, w: winW + 28, h: msWallT + 28 };
            } else if (side === "W") {
              wr = { x: br.x, y: c0, w: msWallT, h: winW };
              checkRect = { x: br.x, y: c0 - 14, w: msWallT + 28, h: winW + 28 };
            } else {
              wr = { x: br.x + br.w - msWallT, y: c0, w: msWallT, h: winW };
              checkRect = { x: br.x + br.w - msWallT - 28, y: c0 - 14, w: msWallT + 28, h: winW + 28 };
            }
            if (upperDoor && rectsOverlap(wr, upperDoor, 16)) continue;
            if (upperDoor && rectsOverlap(checkRect, upperDoor, 8)) continue;
            if (bestStair && rectsOverlap(checkRect, bestStair, 8)) continue;
            if (bestAprons && rectsOverlap(checkRect, bestAprons.topApron, 4)) continue;
            let blocked = false;
            for (const pr of lotPartRects) {
              if (rectsOverlap(checkRect, pr, 14)) { blocked = true; break; }
            }
            if (blocked) continue;
            for (const pr of lotUpperPropBoxes) {
              if (rectsOverlap(checkRect, pr, 2)) { blocked = true; break; }
            }
            if (blocked) continue;
            for (const existing of lotUpperWindows) {
              if (existing.side === side && rectsOverlap(wr, existing, 18)) { blocked = true; break; }
            }
            if (blocked) continue;
            const uwEntry = {
              id: `uwin_${lot.id}_${upperWindows.length}`,
              lotId: lot.id,
              side,
              orientation: (side === "N" || side === "S") ? "h" : "v",
              x: wr.x,
              y: wr.y,
              w: wr.w,
              h: wr.h,
              baseY: topY,
              sillH,
              winH,
              storyH: lot.storyHeight,
              broken: false,
              isUpperWindow: true
            };
            lotUpperWindows.push(uwEntry);
            upperWindows.push(uwEntry);
          }
        };
        tryPlaceSideWindows("N");
        tryPlaceSideWindows("S");
        tryPlaceSideWindows("W");
        tryPlaceSideWindows("E");

        // 5c. Emit upper-floor perimeter walls split cleanly around upperDoor & upperWindows
        addUpperPerimeter(lot.id, br, topY, lot.storyHeight, upperDoor, lotUpperWindows);
        }
      }

      // 6. Full-Height Tier-Distributed Skyline-Filler Massing (story height >= lot.storyHeight, max 4 stories total)
      const baseStories = lot.hasUpperFloor ? 2 : 1;
      const isFillerEligible =
        arch.skylineFillerFloors > 0 &&
        lot.type !== "gas_station" &&
        lot.type !== "residential_home" &&
        lot.type !== "park" &&
        lot.type !== "extract_lot" &&
        lot.type !== "fence_alley" &&
        !String(lot.type || "").startsWith("hideout_");
      let totalStories = baseStories;
      if (isFillerEligible) {
        const tierRules = (msCfg.skylineTierRules && msCfg.skylineTierRules[buildingTier]) || [[1, 0.85], [2, 0.15]];
        const pick = msRng.next();
        let acc = 0;
        let rolled = tierRules[tierRules.length - 1][0];
        for (const [cnt, prob] of tierRules) {
          acc += prob;
          if (pick <= acc) { rolled = cnt; break; }
        }
        const maxStories = msCfg.maxTotalStories || 4;
        totalStories = Math.max(baseStories, Math.min(maxStories, rolled));
        const fillerCount = totalStories - baseStories;
        let curBaseY = curbBaseY + baseStories * lot.storyHeight;
        let curInset = 0;
        const styles = ["setback", "stepped", "tower", "parapet"];
        const lotStyle = styles[Math.floor(msRng.next() * styles.length) % styles.length];
        const roofSeed = msRng.next();
        let actualFillers = 0;
        for (let fi = 0; fi < fillerCount; fi++) {
          const stepInset = fi === 0
            ? Math.round(msRng.range(0, 6))
            : (msRng.next() < 0.45 ? Math.round(msRng.range(4, 8)) : 0);
          const nextInset = curInset + stepInset;
          let fw = br.w - nextInset * 2;
          let fh = br.h - nextInset * 2;
          if (fw < 72 || fh < 72) {
            // Keep footprint flush if setback would shrink below 72u
            fw = br.w - curInset * 2;
            fh = br.h - curInset * 2;
          } else {
            curInset = nextInset;
          }
          const h = lot.storyHeight; // Exact story-height parity (>= baseFloorHeight)
          const filler = {
            id: `sky_${lot.id}_${fi}`,
            lotId: lot.id,
            tier: buildingTier,
            storyIndex: baseStories + fi,
            totalStories,
            style: lotStyle,
            x: br.x + curInset,
            y: br.y + curInset,
            w: fw,
            h: fh,
            baseY: curBaseY,
            height: h,
            baseFloorHeight: lot.storyHeight,
            isTopStory: fi === fillerCount - 1,
            roofSeed: roofSeed + fi * 0.13
          };
          lot.skylineFillers.push(filler);
          skylineFillers.push(filler);
          curBaseY += h;
          actualFillers++;
        }
        lot.totalStories = baseStories + actualFillers;
      } else {
        lot.totalStories = baseStories;
      }
    }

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
        cruiserCount: isDebug ? 0 : (preset.cruiserCount || 0),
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
      fuelCanopies,
      parkCanopies,
      vendingMachines,
      parkJoggerLoop,
      elevators,
      lootSockets,
      cameras: keptCameras,
      securityPanels,
      civilians,
      roamingCivSpawns,
      shopBrowseAnchors,
      lockedDoors,
      interiorDoors,
      rooms,
      windows,
      searchables,
      safes,
      stairwells,
      fireEscapes,
      upperWalls,
      upperWindows,
      upperRooms,
      skylineFillers,
      trackedTarget,
      trackedTargetLotId,
      patrolNodes,
      patrolEdges,
      sidewalkNodes,
      sidewalkEdges,
      innerPerimeterLoop,
      freeRoamWaypoints,
      buildingCircuits,
      roadCentersX,
      roadCentersY,
      roadLaneGraph,
      cruiserSpawns,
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
    const { TUNING, sanitizeHideoutUpgrades, HIDEOUT_SHED_DEF, resolveArchetype } = window.TF.config;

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
    const fuelCanopies = [];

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

    for (const lot of lots) {
      const arch = resolveArchetype(lot.type, lot.tier);
      lot.archetypeKey = arch.archetypeKey;
      lot.category = arch.category;
      lot.hasSecuritySystem = Boolean(arch.defaultAlarmed || arch.hasSecurityPanel);
    }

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
        cruiserCount: 0,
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
      roamingCivSpawns: [],
      shopBrowseAnchors: [],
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
      roadLaneGraph: null,
      cruiserSpawns: [],
      stairwells: [],
      fireEscapes: [],
      elevators: [],
      upperWalls: [],
      upperWindows: [],
      upperRooms: [],
      skylineFillers: [],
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
        tileCount: l.tileCount || (Array.isArray(l.cells) && l.cells.length) || 1,
        clusterShape: l.clusterShape || null,
        missingCorner: l.missingCorner || null,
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
        roamingCivSpawns: (bp.roamingCivSpawns || []).length,
        shopBrowseAnchors: (bp.shopBrowseAnchors || []).length,
        lockedDoors: (bp.lockedDoors || []).length,
        rooms: (bp.rooms || []).length,
        windows: (bp.windows || []).length,
        searchables: (bp.searchables || []).length,
        safes: (bp.safes || []).length,
        trackedTarget: bp.trackedTarget || null,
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