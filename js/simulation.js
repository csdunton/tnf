(function () {
  window.TF = window.TF || {};

  // Shared geometry helpers used by both simulation and renderer
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const sx = x2 - x1;
    const sy = y2 - y1;
    const len2 = sx * sx + sy * sy;
    if (len2 < 1e-8) return { d: Math.hypot(px - x1, py - y1), cx: x1, cy: y1 };
    const t = clamp(((px - x1) * sx + (py - y1) * sy) / len2, 0, 1);
    const cx = x1 + sx * t;
    const cy = y1 + sy * t;
    return { d: Math.hypot(px - cx, py - cy), cx, cy };
  }

  function resolveCircleRect(entity, rect) {
    if (rect && rect.shape === "diagonal") {
      const halfT = (rect.thickness || 20) * 0.5;
      const minD = entity.radius + halfT;
      const { d, cx, cy } = pointToSegmentDist(entity.x, entity.y, rect.x1, rect.y1, rect.x2, rect.y2);
      if (d >= minD) return false;
      if (d > 0.00001) {
        const push = minD - d;
        entity.x += ((entity.x - cx) / d) * push;
        entity.y += ((entity.y - cy) / d) * push;
      } else {
        const nx = rect.inwardNx != null ? rect.inwardNx : 0;
        const ny = rect.inwardNy != null ? rect.inwardNy : -1;
        entity.x += nx * minD;
        entity.y += ny * minD;
      }
      return true;
    }

    const closestX = clamp(entity.x, rect.x, rect.x + rect.w);
    const closestY = clamp(entity.y, rect.y, rect.y + rect.h);
    const dx = entity.x - closestX;
    const dy = entity.y - closestY;
    const d2 = dx * dx + dy * dy;
    const r = entity.radius;
    if (d2 >= r * r) return false;

    if (d2 > 0.00001) {
      const d = Math.sqrt(d2);
      const push = r - d;
      entity.x += (dx / d) * push;
      entity.y += (dy / d) * push;
    } else {
      // Center is inside rect — push out via shallowest axis
      const left = entity.x - rect.x;
      const right = rect.x + rect.w - entity.x;
      const top = entity.y - rect.y;
      const bottom = rect.y + rect.h - entity.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) entity.x = rect.x - r;
      else if (m === right) entity.x = rect.x + rect.w + r;
      else if (m === top) entity.y = rect.y - r;
      else entity.y = rect.y + rect.h + r;
    }
    return true;
  }

  // Ray vs AABB slab intersection (returns t in [0, maxDist] or null)
  function rayRectIntersect(ox, oy, dx, dy, maxDist, r) {
    if (r && r.shape === "diagonal") {
      const sx = r.x2 - r.x1;
      const sy = r.y2 - r.y1;
      const len = Math.hypot(sx, sy);
      if (len < 1e-6) return null;
      const ux = sx / len;
      const uy = sy / len;
      const vx = -uy;
      const vy = ux;
      const rx = ox - r.x1;
      const ry = oy - r.y1;
      const lox = rx * ux + ry * uy;
      const loy = rx * vx + ry * vy;
      const ldx = dx * ux + dy * uy;
      const ldy = dx * vx + dy * vy;
      const halfT = (r.thickness || 20) * 0.5;
      return rayRectIntersect(lox, loy, ldx, ldy, maxDist, { x: 0, y: -halfT, w: len, h: halfT * 2 });
    }

    let tmin = 0;
    let tmax = maxDist;

    if (Math.abs(dx) < 1e-8) {
      if (ox < r.x || ox > r.x + r.w) return null;
    } else {
      const inv = 1 / dx;
      let t1 = (r.x - ox) * inv;
      let t2 = (r.x + r.w - ox) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < r.y || oy > r.y + r.h) return null;
    } else {
      const inv = 1 / dy;
      let t1 = (r.y - oy) * inv;
      let t2 = (r.y + r.h - oy) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }

    return tmin >= 0 && tmin <= maxDist ? tmin : null;
  }

  function rayCircleIntersect(ox, oy, dx, dy, maxDist, cx, cy, cr) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - cr * cr;
    let disc = b * b - 4 * c;
    if (disc < 0) return null;
    disc = Math.sqrt(disc);
    const t1 = (-b - disc) / 2;
    const t2 = (-b + disc) / 2;
    if (t1 >= 0 && t1 <= maxDist) return t1;
    if (t2 >= 0 && t2 <= maxDist) return t2;
    if (c < 0) return 0; // ray starts inside smoke
    return null;
  }

  // ---- Spatial grid over rect arrays (walls / locked doors), cached per array ----
  const GRID_CELL = 128;
  const rectGridCache = new WeakMap();
  const paddedRectCache = new WeakMap();

  function getRectGrid(rects) {
    let g = rectGridCache.get(rects);
    if (g && g.count === rects.length) return g;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.x < minX) minX = r.x;
      if (r.y < minY) minY = r.y;
      if (r.x + r.w > maxX) maxX = r.x + r.w;
      if (r.y + r.h > maxY) maxY = r.y + r.h;
    }
    if (!rects.length) { minX = 0; minY = 0; maxX = 1; maxY = 1; }
    minX -= 2; minY -= 2; maxX += 2; maxY += 2;
    const cols = Math.max(1, Math.ceil((maxX - minX) / GRID_CELL));
    const rows = Math.max(1, Math.ceil((maxY - minY) / GRID_CELL));
    const cells = new Array(cols * rows);
    for (let i = 0; i < cells.length; i++) cells[i] = [];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const c0 = clamp(Math.floor((r.x - 1 - minX) / GRID_CELL), 0, cols - 1);
      const c1 = clamp(Math.floor((r.x + r.w + 1 - minX) / GRID_CELL), 0, cols - 1);
      const r0 = clamp(Math.floor((r.y - 1 - minY) / GRID_CELL), 0, rows - 1);
      const r1 = clamp(Math.floor((r.y + r.h + 1 - minY) / GRID_CELL), 0, rows - 1);
      for (let rr = r0; rr <= r1; rr++) {
        for (let cc = c0; cc <= c1; cc++) cells[rr * cols + cc].push(i);
      }
    }
    g = { count: rects.length, minX, minY, cols, rows, cells, stamp: new Uint32Array(Math.max(1, rects.length)), q: 0, out: [] };
    rectGridCache.set(rects, g);
    return g;
  }

  // 1px-padded copies (used so rays never leak through seams beside locked doors)
  function getPaddedRects(rects) {
    let p = paddedRectCache.get(rects);
    if (p && p.length === rects.length) return p;
    p = rects.map((r) => ({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }));
    paddedRectCache.set(rects, p);
    return p;
  }

  function nextQuery(g) {
    g.out.length = 0;
    g.q = (g.q + 1) >>> 0;
    if (g.q === 0) { g.stamp.fill(0); g.q = 1; }
    return g.q;
  }

  // Unique rect indices in cells crossed by segment (ox,oy) -> (ox+dx*len, oy+dy*len). Returns reused g.out.
  function queryRayCells(g, ox, oy, dx, dy, len) {
    const q = nextQuery(g);
    const out = g.out;
    const C = GRID_CELL;
    const gx0 = g.minX, gy0 = g.minY;
    const gx1 = gx0 + g.cols * C, gy1 = gy0 + g.rows * C;
    let t0 = 0, t1 = len;
    const adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx < 1e-9) { if (ox < gx0 || ox > gx1) return out; }
    else {
      let a = (gx0 - ox) / dx, b = (gx1 - ox) / dx;
      if (a > b) { const tt = a; a = b; b = tt; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
    }
    if (ady < 1e-9) { if (oy < gy0 || oy > gy1) return out; }
    else {
      let a = (gy0 - oy) / dy, b = (gy1 - oy) / dy;
      if (a > b) { const tt = a; a = b; b = tt; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
    }
    if (t0 > t1) return out;
    const sx = ox + dx * t0 - gx0;
    const sy = oy + dy * t0 - gy0;
    let cx = clamp(Math.floor(sx / C), 0, g.cols - 1);
    let cy = clamp(Math.floor(sy / C), 0, g.rows - 1);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const tDeltaX = adx < 1e-9 ? Infinity : C / adx;
    const tDeltaY = ady < 1e-9 ? Infinity : C / ady;
    let tMaxX = adx < 1e-9 ? Infinity : t0 + (dx > 0 ? (cx + 1) * C - sx : sx - cx * C) / adx;
    let tMaxY = ady < 1e-9 ? Infinity : t0 + (dy > 0 ? (cy + 1) * C - sy : sy - cy * C) / ady;
    const stamp = g.stamp;
    for (let guard = 0; guard < 8192; guard++) {
      const cell = g.cells[cy * g.cols + cx];
      for (let k = 0; k < cell.length; k++) {
        const i = cell[k];
        if (stamp[i] !== q) { stamp[i] = q; out.push(i); }
      }
      if (tMaxX > t1 && tMaxY > t1) break;
      if (tMaxX < tMaxY) {
        cx += stepX;
        if (cx < 0 || cx >= g.cols) break;
        tMaxX += tDeltaX;
      } else {
        cy += stepY;
        if (cy < 0 || cy >= g.rows) break;
        tMaxY += tDeltaY;
      }
    }
    return out;
  }

  // Unique rect indices in cells overlapping an AABB, sorted ascending (preserves original array order). Returns reused g.out.
  function queryRectCells(g, x0, y0, x1, y1) {
    const q = nextQuery(g);
    const out = g.out;
    const c0 = clamp(Math.floor((x0 - g.minX) / GRID_CELL), 0, g.cols - 1);
    const c1 = clamp(Math.floor((x1 - g.minX) / GRID_CELL), 0, g.cols - 1);
    const r0 = clamp(Math.floor((y0 - g.minY) / GRID_CELL), 0, g.rows - 1);
    const r1 = clamp(Math.floor((y1 - g.minY) / GRID_CELL), 0, g.rows - 1);
    const stamp = g.stamp;
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const cell = g.cells[rr * g.cols + cc];
        for (let k = 0; k < cell.length; k++) {
          const i = cell[k];
          if (stamp[i] !== q) { stamp[i] = q; out.push(i); }
        }
      }
    }
    out.sort((a, b) => a - b);
    return out;
  }

  function castVisionRay(ox, oy, angle, maxDist, walls, smokeClouds, lockedDoors) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let best = maxDist;

    const wg = getRectGrid(walls);
    const cand = queryRayCells(wg, ox, oy, dx, dy, maxDist);
    for (let k = 0; k < cand.length; k++) {
      const w = walls[cand[k]];
      if (w.kind === "counter" || w.kind === "window" || w.kind === "water" || w.kind === "yard_fence" || w.kind === "prop_collider" || w.blocksVision === false) continue; // counters, windows, water, fences & low props don't block sight
      const t = rayRectIntersect(ox, oy, dx, dy, best, w);
      if (t !== null && t < best) best = t;
    }

    if (lockedDoors && lockedDoors.length) {
      const dg = getRectGrid(lockedDoors);
      const pads = getPaddedRects(lockedDoors);
      const dc = queryRayCells(dg, ox, oy, dx, dy, maxDist);
      for (let k = 0; k < dc.length; k++) {
        const i = dc[k];
        if (!lockedDoors[i].locked) continue;
        // Pad by 1px so vision rays never leak through sub-pixel seams beside locked doors
        const t = rayRectIntersect(ox, oy, dx, dy, best, pads[i]);
        if (t !== null && t < best) best = t;
      }
    }

    if (smokeClouds && smokeClouds.length) {
      for (let i = 0; i < smokeClouds.length; i++) {
        const s = smokeClouds[i];
        const t = rayCircleIntersect(ox, oy, dx, dy, best, s.x, s.y, s.r * 0.92);
        if (t !== null && t < best) best = t;
      }
    }

    return best;
  }

  function hasLineOfSight(ax, ay, bx, by, walls, smokeClouds, lockedDoors, upperWinById = null) {
    const d = dist(ax, ay, bx, by);
    if (d < 1) return true;
    const dx = (bx - ax) / d;
    const dy = (by - ay) / d;

    const wg = getRectGrid(walls);
    const cand = queryRayCells(wg, ax, ay, dx, dy, d);
    for (let k = 0; k < cand.length; k++) {
      const w = walls[cand[k]];
      if (w.kind === "counter" || w.kind === "window" || w.kind === "water" || w.kind === "yard_fence" || w.kind === "prop_collider" || w.blocksVision === false) continue;
      if (w.isLintel) continue;
      if (w.isWindowSill && w.upperWindowId && upperWinById) {
        const uw = upperWinById.get(w.upperWindowId);
        if (uw && uw.broken) continue;
      }
      if (rayRectIntersect(ax, ay, dx, dy, d, w) !== null) return false;
    }

    if (lockedDoors && lockedDoors.length) {
      const dg = getRectGrid(lockedDoors);
      const pads = getPaddedRects(lockedDoors);
      const dc = queryRayCells(dg, ax, ay, dx, dy, d);
      for (let k = 0; k < dc.length; k++) {
        const i = dc[k];
        if (!lockedDoors[i].locked) continue;
        // Pad by 1px so LOS checks never leak through sub-pixel seams beside locked doors
        if (rayRectIntersect(ax, ay, dx, dy, d, pads[i]) !== null) return false;
      }
    }

    if (smokeClouds && smokeClouds.length) {
      for (let i = 0; i < smokeClouds.length; i++) {
        const s = smokeClouds[i];
        if (rayCircleIntersect(ax, ay, dx, dy, d, s.x, s.y, s.r * 0.9) !== null) return false;
      }
    }

    return true;
  }

  function getStairwellProgress(sw, x, y) {
    if (!sw) return 0;
    const d = String(sw.dir || "s").toLowerCase();
    const region = sw.flight || sw;
    let t = 0;
    if (d === "s") {
      t = (y - region.y) / Math.max(1, region.h);
    } else if (d === "n") {
      t = ((region.y + region.h) - y) / Math.max(1, region.h);
    } else if (d === "e") {
      t = (x - region.x) / Math.max(1, region.w);
    } else if (d === "w") {
      t = ((region.x + region.w) - x) / Math.max(1, region.w);
    }
    return clamp(t, 0, 1);
  }

  function findContainingStairwell(bp, x, y, pad = 0, entityFloor = null, vx = 0, vy = 0) {
    const list = bp && bp.stairwells;
    if (!list || !list.length) return null;
    const speed = Math.hypot(vx, vy);
    let bestSw = null;
    let bestScore = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const sw = list[i];
      if (x >= sw.x - pad && x <= sw.x + sw.w + pad && y >= sw.y - pad && y <= sw.y + sw.h + pad) {
        if (entityFloor == null) return sw;
        const f0 = sw.fromFloor || 0;
        const f1 = sw.toFloor != null ? sw.toFloor : 1;
        if (entityFloor !== f0 && entityFloor !== f1) continue;
        const t = getStairwellProgress(sw, x, y);
        let score = 0;
        if (entityFloor === f0 && t <= 0.35) score += 10;
        else if (entityFloor === f1 && t >= 0.65) score += 10;
        else score -= 5;
        if (speed > 1 && sw.lowLanding && sw.highLanding) {
          const target = entityFloor === f0 ? sw.highLanding : sw.lowLanding;
          const entry = entityFloor === f0 ? sw.lowLanding : sw.highLanding;
          const tx = (target.x + target.w * 0.5) - (entry.x + entry.w * 0.5);
          const ty = (target.y + target.h * 0.5) - (entry.y + entry.h * 0.5);
          const tLen = Math.hypot(tx, ty) || 1;
          const dot = (vx * tx + vy * ty) / (speed * tLen);
          score += dot * 8;
        }
        // Slight preference for ascending flight when ambiguous
        if (entityFloor === f0) score += 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestSw = sw;
        }
      }
    }
    return bestSw;
  }

  function isNearFloorTransition(bp, x, y, pad = 72) {
    return Boolean(findContainingStairwell(bp, x, y, pad));
  }

  function findContainingUpperLot(bp, x, y, pad = 0) {
    const lots = bp && bp.lots;
    if (!lots || !lots.length) return null;
    for (let i = 0; i < lots.length; i++) {
      const l = lots[i];
      const ur = l && l.hasUpperFloor && l.upperFloorRect;
      if (!ur) continue;
      if (x >= ur.x - pad && x <= ur.x + ur.w + pad && y >= ur.y - pad && y <= ur.y + ur.h + pad) {
        return l;
      }
    }
    return null;
  }

  function findContainingFloorSlab(bp, x, y, floor, pad = 0) {
    const lots = bp && bp.lots;
    if (!lots || !lots.length || floor < 1) return null;
    for (let i = 0; i < lots.length; i++) {
      const l = lots[i];
      if (!l || !l.hasUpperFloor) continue;
      if (Array.isArray(l.upperFloors) && l.upperFloors.length) {
        for (let fi = 0; fi < l.upperFloors.length; fi++) {
          const uf = l.upperFloors[fi];
          if (uf.floor !== floor || !uf.rect) continue;
          const r = uf.rect;
          if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
            return { lot: l, slab: uf };
          }
        }
      } else if (floor === 1 && l.upperFloorRect) {
        const r = l.upperFloorRect;
        if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
          const curbH = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 4.0;
          return { lot: l, slab: { floor: 1, baseY: curbH + (l.storyHeight || 92), rect: r, sealed: false } };
        }
      }
    }
    return null;
  }

  function getEntityFloorElevation(bp, entity) {
    if (!bp || !entity) return null;
    const ef = entity.floor || 0;
    const sw = findContainingStairwell(bp, entity.x, entity.y, 4, ef);
    if (sw) {
      const t = getStairwellProgress(sw, entity.x, entity.y);
      return sw.baseY + (sw.topY - sw.baseY) * t;
    }
    if (ef >= 1) {
      const curbH = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 4.0;
      const fs = findContainingFloorSlab(bp, entity.x, entity.y, ef, 4);
      if (fs && fs.slab && fs.slab.baseY != null) return fs.slab.baseY;
      const lot = findContainingUpperLot(bp, entity.x, entity.y, 4);
      if (lot) {
        if (lot.isHeroTower && ef === 5) return curbH + (lot.storyHeight || 112) * 5;
        return curbH + (lot.storyHeight || 92) * (ef >= 4 ? ef : 1);
      }
      return curbH + 92;
    }
    return null;
  }

  const SIM_RAISED_ZONE_KINDS = new Set([
    "sidewalk", "perimeter_sidewalk", "walkway", "alley", "parking_pad",
    "service_yard", "park", "pond", "water", "wood_bridge", "dead_grass",
    "blank_concrete", "extract", "fence", "floor", "extra_room", "vault"
  ]);

  function simPointInPoly2D(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function getSimCurbHeight(bp) {
    if (!bp || bp.isHideout) return 0;
    return (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 0;
  }

  function getSimGroundHeightAt(bp, x, y) {
    const curbH = getSimCurbHeight(bp);
    if (curbH <= 0) return 0;
    let raised = bp._raisedZones;
    if (!raised) {
      raised = [];
      const zones = bp.zones || [];
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (z && SIM_RAISED_ZONE_KINDS.has(z.kind)) raised.push(z);
      }
      bp._raisedZones = raised;
    }
    for (let i = 0; i < raised.length; i++) {
      const z = raised[i];
      if (Array.isArray(z.polygon) && z.polygon.length >= 3) {
        if (simPointInPoly2D(x, y, z.polygon)) return curbH;
      } else if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        return curbH;
      }
    }
    return 0;
  }

  function getLotAwnings(bp) {
    if (!bp) return [];
    if (bp._simAwnings) return bp._simAwnings;
    const out = [];
    const curbH = getSimCurbHeight(bp);
    const awningDepth = 22;
    const awningTopY = curbH + 71;
    const eligible = new Set(["corner_store", "jewelry", "pawn_shop", "electronics", "atm_plaza", "bank", "restaurant", "liquor_store"]);
    for (const lot of bp.lots || []) {
      if (!lot || !lot.label || !lot.doors || !lot.doors.length) continue;
      if (!eligible.has(lot.type)) continue;
      const r = lot.buildingRect;
      if (!r) continue;
      for (const d of lot.doors) {
        if (d.locked) continue;
        const dw = d.w || 38;
        const faceSpan = (d.side === "N" || d.side === "S") ? r.w : r.h;
        const awW = Math.min(faceSpan - 12, dw + 26);
        if (awW < 18) continue;
        const halfAw = awW / 2 + 6;
        const acx = (d.side === "N" || d.side === "S")
          ? Math.max(r.x + halfAw, Math.min(r.x + r.w - halfAw, d.x))
          : d.x;
        const acz = (d.side === "W" || d.side === "E")
          ? Math.max(r.y + halfAw, Math.min(r.y + r.h - halfAw, d.y))
          : d.y;
        const depth = lot.type === "bank" ? 24 : (lot.type === "electronics" || lot.type === "atm_plaza") ? 20 : awningDepth;
        if (d.side === "N") out.push({ x: acx - awW / 2, y: d.y - depth, w: awW, h: depth, topY: awningTopY, kind: "awning" });
        else if (d.side === "S") out.push({ x: acx - awW / 2, y: d.y, w: awW, h: depth, topY: awningTopY, kind: "awning" });
        else if (d.side === "W") out.push({ x: d.x - depth, y: acz - awW / 2, w: depth, h: awW, topY: awningTopY, kind: "awning" });
        else out.push({ x: d.x, y: acz - awW / 2, w: depth, h: awW, topY: awningTopY, kind: "awning" });
      }
    }
    bp._simAwnings = out;
    return out;
  }

  function getObstacleHeightSpec(w) {
    if (!w) return null;
    if (w.kind === "counter") return { heightZ: 28.5, standable: true };
    if (w.kind === "hedge") return { heightZ: 44, standable: false };
    if (w.kind === "yard_fence") {
      return {
        heightZ: w.style === "wood_privacy" ? 46 : (w.style === "industrial" ? 44 : 38),
        standable: false
      };
    }
    if (w.kind === "prop_collider") {
      return {
        heightZ: w.heightZ != null ? w.heightZ : 96,
        standable: Boolean(w.standable)
      };
    }
    return null;
  }

  function getUpperPropHeightSpec(pr) {
    if (!pr || !pr.kind) return null;
    if (pr.kind === "desk") return { heightZ: pr.surfaceH != null ? pr.surfaceH : 28.5, standable: true };
    const getCol = window.TF.config && window.TF.config.getPropColliderRect;
    if (getCol) {
      const col = getCol(pr);
      if (col) return { heightZ: col.heightZ != null ? col.heightZ : 96, standable: Boolean(col.standable) };
    }
    return { heightZ: 96, standable: false };
  }

  function getSimLotBuildingRects(lot) {
    if (!lot) return [];
    if (Array.isArray(lot.buildingParts) && lot.buildingParts.length) {
      return lot.buildingParts;
    }
    const out = [];
    if (lot.buildingRect) out.push(lot.buildingRect);
    if (lot.extraRect) out.push(lot.extraRect);
    return out;
  }

  function getSimLotWallHeight(lot) {
    if (!lot) return 92;
    if (lot.type === "hideout_tent") return 58;
    if (lot.type === "hideout_rv") return lot.variant === "luxury_rv" ? 84 : 74;
    if (lot.type === "hideout_shed") return 84;
    if (lot.type === "residential_home") return 78;
    if (lot.storyHeight != null) return lot.storyHeight;
    if (lot.type === "bank" || (lot.tileCount || 1) >= 2 || (lot.spanW || 1) > 1 || (lot.spanH || 1) > 1) return 112;
    return 92;
  }

  function getRoofSlabs(bp) {
    if (!bp) return [];
    if (bp._simRoofSlabs) return bp._simRoofSlabs;
    const out = [];
    const curbH = getSimCurbHeight(bp);
    for (const lot of bp.lots || []) {
      if (!lot || !lot.isIndoor || lot.type === "hideout_tent") continue;
      if (lot.isHeroTower && lot.buildingRect) {
        const br = lot.buildingRect;
        const sh = lot.storyHeight || 112;
        out.push({
          x: br.x - 1,
          y: br.y - 1,
          w: br.w + 2,
          h: br.h + 2,
          topY: curbH + sh * 5,
          pitched: false,
          kind: "roof_tower",
          floor: 5,
          storyHeight: sh,
          lotId: lot.id,
          stairCutout: lot.roofStairCutout || null
        });
        continue;
      }
      const baseWallH = getSimLotWallHeight(lot);
      const storyH = lot.storyHeight || baseWallH;
      const ur0 = lot.hasUpperFloor && lot.upperFloorRect;
      for (const br of getSimLotBuildingRects(lot)) {
        if (!br) continue;
        const isUpperPart = Boolean(
          ur0 &&
          Math.abs(br.x - ur0.x) < 1 &&
          Math.abs(br.y - ur0.y) < 1 &&
          Math.abs(br.w - ur0.w) < 1 &&
          Math.abs(br.h - ur0.h) < 1
        );
        if (lot.type === "residential_home") {
          out.push({
            x: br.x - 10,
            y: br.y - 10,
            w: br.w + 20,
            h: br.h + 20,
            eaveY: curbH + baseWallH - 1,
            ridgeH: 44,
            pitched: true,
            topY: curbH + baseWallH - 1,
            kind: "roof_1f",
            storyHeight: storyH,
            lotId: lot.id
          });
        } else {
          const wallH = isUpperPart ? (baseWallH + storyH) : baseWallH;
          out.push({
            x: br.x - 1,
            y: br.y - 1,
            w: br.w + 2,
            h: br.h + 2,
            topY: curbH + wallH + 8,
            pitched: false,
            kind: isUpperPart ? "roof_2f" : "roof_1f",
            storyHeight: storyH,
            lotId: lot.id
          });
        }
      }
    }
    for (const sf of bp.skylineFillers || []) {
      if (sf && sf.isTopStory) {
        out.push({
          x: sf.x,
          y: sf.y,
          w: sf.w,
          h: sf.h,
          topY: sf.baseY + sf.height + 1.5,
          pitched: false,
          kind: "roof_filler",
          storyHeight: sf.baseFloorHeight || sf.height || 92,
          lotId: sf.lotId
        });
      }
    }
    bp._simRoofSlabs = out;
    return out;
  }

  function getSimLotWallTopMap(bp) {
    if (!bp) return new Map();
    if (bp._simLotWallTop) return bp._simLotWallTop;
    const mp = new Map();
    const curbH = getSimCurbHeight(bp);
    for (const lot of bp.lots || []) {
      if (!lot) continue;
      const top = lot.type === "residential_home"
        ? (curbH + getSimLotWallHeight(lot) - 1)
        : (curbH + getSimLotWallHeight(lot) + 8);
      mp.set(lot.id, top);
    }
    bp._simLotWallTop = mp;
    return mp;
  }

  function getSupportElevationAt(bp, x, y, currentZ, radius, activeSw, entityFloor) {
    const curbH = getSimCurbHeight(bp);
    const groundY = getSimGroundHeightAt(bp, x, y);
    let bestY = groundY;
    let bestKind = groundY > 0.5 ? "curb" : "ground";
    let bestFloor = 0;
    let storyH = 92;
    const pad = Math.max(0, (radius || 0) * 0.45);
    const footGrace = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.jumpFootGrace != null)
      ? window.TF.config.TUNING.jumpFootGrace
      : 6;

    // Punch out interior stairwell openings matching the current floor so slab never creates an invisible floor
    const ef = entityFloor || 0;
    let inInteriorStairCutout = false;
    if (bp && bp.stairwells && bp.stairwells.length) {
      for (let i = 0; i < bp.stairwells.length; i++) {
        const sw = bp.stairwells[i];
        if (sw.kind !== "interior_stair") continue;
        const swTo = sw.toFloor != null ? sw.toFloor : 1;
        const swFrom = sw.fromFloor || 0;
        if (ef !== swTo && ef !== swFrom) continue;
        const fp = sw.isHeroTowerCore ? (sw.flight || sw) : (sw.fullFootprint || sw);
        if (x >= fp.x && x <= fp.x + fp.w && y >= fp.y && y <= fp.y + fp.h) {
          inInteriorStairCutout = true;
          break;
        }
      }
    }

    if (activeSw) {
      const t = getStairwellProgress(activeSw, x, y);
      const swY = activeSw.baseY + (activeSw.topY - activeSw.baseY) * t;
      if (swY > bestY) {
        bestY = swY;
        bestKind = activeSw.kind === "fire_escape" ? "fire_escape" : "stair";
        storyH = Math.max(60, (activeSw.topY - activeSw.baseY) || 92);
      }
    } else if (bp && bp.stairwells && bp.stairwells.length) {
      for (let i = 0; i < bp.stairwells.length; i++) {
        const sw = bp.stairwells[i];
        const swFrom = sw.fromFloor || 0;
        const swTo = sw.toFloor != null ? sw.toFloor : 1;
        if (sw.kind === "interior_stair" && (ef === swFrom || ef === swTo)) {
          const fp = sw.fullFootprint || sw;
          if (x >= fp.x && x <= fp.x + fp.w && y >= fp.y && y <= fp.y + fp.h) {
            const t = getStairwellProgress(sw, x, y);
            const swY = sw.baseY + (sw.topY - sw.baseY) * t;
            if (currentZ >= swY - 16 && swY > bestY) {
              bestY = swY;
              bestKind = "stair";
              storyH = Math.max(60, (sw.topY - sw.baseY) || 92);
            }
          }
        }
        if (sw.highLanding && x >= sw.highLanding.x - pad && x <= sw.highLanding.x + sw.highLanding.w + pad && y >= sw.highLanding.y - pad && y <= sw.highLanding.y + sw.highLanding.h + pad) {
          if (currentZ >= sw.topY - 16 && sw.topY > bestY) {
            bestY = sw.topY;
            bestKind = sw.kind === "fire_escape" ? "fire_escape_high" : "stair_high";
            bestFloor = sw.toFloor != null ? sw.toFloor : 1;
            storyH = Math.max(60, (sw.topY - sw.baseY) || 92);
          }
        }
        if (sw.lowLanding && x >= sw.lowLanding.x - pad && x <= sw.lowLanding.x + sw.lowLanding.w + pad && y >= sw.lowLanding.y - pad && y <= sw.lowLanding.y + sw.lowLanding.h + pad) {
          if (currentZ >= sw.baseY - 12 && sw.baseY >= bestY) {
            bestY = sw.baseY;
            bestKind = sw.kind === "fire_escape" ? "fire_escape_low" : "stair_low";
            bestFloor = sw.fromFloor || 0;
            storyH = Math.max(60, (sw.topY - sw.baseY) || 92);
          }
        }
      }
    }

    // Playable upper floor slabs (2F + Hero Tower 3F/4F shaft landings + 5F Penthouse, excluding stairwell cutouts)
    if (!inInteriorStairCutout && bp && bp.lots && bp.lots.length) {
      for (let i = 0; i < bp.lots.length; i++) {
        const lot = bp.lots[i];
        if (!lot.hasUpperFloor) continue;
        if (Array.isArray(lot.upperFloors) && lot.upperFloors.length) {
          for (let fi = 0; fi < lot.upperFloors.length; fi++) {
            const uf = lot.upperFloors[fi];
            const r = uf.rect;
            if (!r) continue;
            const sc = uf.stairCutout;
            if (sc && x >= sc.x && x <= sc.x + sc.w && y >= sc.y && y <= sc.y + sc.h) continue;
            if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
              storyH = lot.storyHeight || 112;
              const topY = uf.baseY;
              if (currentZ >= topY - 16 && topY > bestY) {
                bestY = topY;
                bestKind = "upper_floor";
                bestFloor = uf.floor;
              }
            }
          }
        } else {
          const ur = lot.upperFloorRect;
          if (!ur) continue;
          if (x >= ur.x && x <= ur.x + ur.w && y >= ur.y && y <= ur.y + ur.h) {
            storyH = lot.storyHeight || 92;
            const topY = curbH + storyH;
            if (currentZ >= topY - 16 && topY > bestY) {
              bestY = topY;
              bestKind = "upper_floor";
              bestFloor = 1;
            }
          }
        }
      }
    }

    // Walkable roof slabs (1F roofs, 2F roofs, 6F Hero Tower roofs, and skyline-filler roof caps) with indoor snap guard
    const roofSlabs = getRoofSlabs(bp);
    if (roofSlabs.length) {
      const inUpperNow = ef >= 1 && Boolean(findContainingUpperLot(bp, x, y, 0));
      for (let i = 0; i < roofSlabs.length; i++) {
        const rs = roofSlabs[i];
        if (rs.kind === "roof_1f" && inUpperNow) continue;
        if (rs.kind === "roof_tower" && ef <= 5) {
          const rsc = rs.stairCutout;
          if (rsc && x >= rsc.x && x <= rsc.x + rsc.w && y >= rsc.y && y <= rsc.y + rsc.h) continue;
          if (!rsc && inInteriorStairCutout) continue;
        }
        if (x >= rs.x - pad && x <= rs.x + rs.w + pad && y >= rs.y - pad && y <= rs.y + rs.h + pad) {
          const rTopY = rs.pitched
            ? (rs.eaveY + rs.ridgeH * clamp(1 - Math.abs(y - (rs.y + rs.h * 0.5)) / Math.max(1, rs.h * 0.5), 0, 1))
            : rs.topY;
          if (currentZ + footGrace >= rTopY && rTopY > bestY) {
            bestY = rTopY;
            bestKind = rs.kind;
            storyH = rs.storyHeight || 92;
          }
        }
      }
    }

    // Gas station canopies (roof top = 76 + 16 = 92)
    if (bp && bp.fuelCanopies && bp.fuelCanopies.length) {
      for (let i = 0; i < bp.fuelCanopies.length; i++) {
        const c = bp.fuelCanopies[i];
        if (x >= c.x - pad && x <= c.x + c.w + pad && y >= c.y - pad && y <= c.y + c.h + pad) {
          const topY = curbH + 92;
          if (currentZ >= topY - 16 && topY > bestY) {
            bestY = topY;
            bestKind = "canopy";
          }
        }
      }
    }

    // Storefront awnings
    const awnings = getLotAwnings(bp);
    for (let i = 0; i < awnings.length; i++) {
      const a = awnings[i];
      if (x >= a.x - pad && x <= a.x + a.w + pad && y >= a.y - pad && y <= a.y + a.h + pad) {
        if (currentZ >= a.topY - 16 && a.topY > bestY) {
          bestY = a.topY;
          bestKind = "awning";
        }
      }
    }

    // Low yard fences, counters & solid low props (per-obstacle visual heights)
    const propPad = Math.max(pad, (radius || 0) * 0.6);
    if (bp && bp.walls && (entityFloor || 0) === 0 && currentZ >= groundY + 8) {
      const wg = getRectGrid(bp.walls);
      const wc = queryRectCells(wg, x - propPad, y - propPad, x + propPad, y + propPad);
      for (let i = 0; i < wc.length; i++) {
        const w = bp.walls[wc[i]];
        const obs = getObstacleHeightSpec(w);
        if (!obs || !obs.standable) continue;
        const propTop = groundY + obs.heightZ;
        if (currentZ >= propTop - 10 && propTop > bestY) {
          if (x >= w.x - propPad && x <= w.x + w.w + propPad && y >= w.y - propPad && y <= w.y + w.h + propPad) {
            bestY = propTop;
            bestKind = "prop_top";
          }
        }
      }
    }

    // Standable Floor 1+ props matching entity's floor (desks, display units, filler furniture)
    if (bp && bp.props && ef >= 1) {
      const allProps = bp.props;
      for (let i = 0; i < allProps.length; i++) {
        const pr = allProps[i];
        if ((pr.floor || 0) !== ef || pr.blocksMovement === false) continue;
        if (pr.w == null || pr.h == null) continue;
        const obs = getUpperPropHeightSpec(pr);
        if (!obs || !obs.standable) continue;
        const prBaseY = pr.baseY != null ? pr.baseY : (curbH + storyH);
        const propTop = prBaseY + obs.heightZ;
        if (currentZ >= propTop - 10 && propTop > bestY) {
          if (x >= pr.x - propPad && x <= pr.x + pr.w + propPad && y >= pr.y - propPad && y <= pr.y + pr.h + propPad) {
            bestY = propTop;
            bestKind = "prop_top";
          }
        }
      }
    }

    return { y: bestY, kind: bestKind, storyHeight: storyH, floor: bestFloor };
  }

  function getRoofFloorIndex(support, bp) {
    if (!support) return null;
    if (support.kind === "roof_tower") return 5;
    if (support.kind === "roof_1f") return 1;
    if (support.kind === "roof_2f") return 2;
    if (support.kind === "roof_filler") {
      const curbH = getSimCurbHeight(bp);
      const sh = Math.max(60, support.storyHeight || 92);
      return Math.max(2, Math.round((support.y - curbH) / sh));
    }
    return null;
  }

  function getUpperWinById(bp) {
    if (!bp) return null;
    return bp._upperWinById || (bp._upperWinById = (() => {
      const mp = new Map();
      for (const uwi of bp.upperWindows || []) mp.set(uwi.id, uwi);
      return mp;
    })());
  }

  function hasFloorAwareLOS(bp, obsX, obsY, obsFloor, tgtX, tgtY, tgtFloor, walls, smokeClouds, lockedDoors) {
    const fA = obsFloor || 0;
    const fB = tgtFloor || 0;
    if (fA === fB) {
      const dList = (lockedDoors || []).filter((d) => (d.floor || 0) === fA);
      if (fA === 0) {
        return hasLineOfSight(obsX, obsY, tgtX, tgtY, walls, smokeClouds, dList);
      }
      const d = dist(obsX, obsY, tgtX, tgtY);
      const dx = d >= 1 ? (tgtX - obsX) / d : 0;
      const dy = d >= 1 ? (tgtY - obsY) / d : 0;
      const curbH = getSimCurbHeight(bp);
      const uwAll = (bp && bp.upperWalls) ? bp.upperWalls : [];
      const wList = uwAll.filter((w) => (w.floor != null ? w.floor : 1) === fA);
      if (wList.length > 0 || fA === 1) {
        if (!hasLineOfSight(obsX, obsY, tgtX, tgtY, wList, smokeClouds, dList, getUpperWinById(bp))) return false;
      } else if (smokeClouds && smokeClouds.length && d >= 1) {
        for (let i = 0; i < smokeClouds.length; i++) {
          const s = smokeClouds[i];
          if (rayCircleIntersect(obsX, obsY, dx, dy, d, s.x, s.y, s.r * 0.9) !== null) return false;
        }
      }
      if (d >= 1 && bp && bp.skylineFillers && bp.skylineFillers.length) {
        const checkY = curbH + fA * 108;
        for (let i = 0; i < bp.skylineFillers.length; i++) {
          const sf = bp.skylineFillers[i];
          if (sf.baseY <= checkY + 20 && sf.baseY + sf.height > checkY) {
            if (rayRectIntersect(obsX, obsY, dx, dy, d, sf) !== null) return false;
          }
        }
      }
      return true;
    }
    // Cross-floor LOS: ONLY bridge adjacent floors |fA - fB| === 1 through the EXACT SAME stairwell/FE flight
    if (Math.abs(fA - fB) === 1 && dist(obsX, obsY, tgtX, tgtY) <= 150 && bp && bp.stairwells && bp.stairwells.length) {
      const fLo = Math.min(fA, fB);
      const fHi = Math.max(fA, fB);
      for (let i = 0; i < bp.stairwells.length; i++) {
        const sw = bp.stairwells[i];
        const swFrom = sw.fromFloor || 0;
        const swTo = sw.toFloor != null ? sw.toFloor : 1;
        if (swFrom !== fLo || swTo !== fHi) continue;
        const aIn = obsX >= sw.x - 8 && obsX <= sw.x + sw.w + 8 && obsY >= sw.y - 8 && obsY <= sw.y + sw.h + 8;
        const bIn = tgtX >= sw.x - 8 && tgtX <= sw.x + sw.w + 8 && tgtY >= sw.y - 8 && tgtY <= sw.y + sw.h + 8;
        const aNear = obsX >= sw.x - 36 && obsX <= sw.x + sw.w + 36 && obsY >= sw.y - 36 && obsY <= sw.y + sw.h + 36;
        const bNear = tgtX >= sw.x - 36 && tgtX <= sw.x + sw.w + 36 && tgtY >= sw.y - 36 && tgtY <= sw.y + sw.h + 36;
        if ((aIn && bNear) || (bIn && aNear)) {
          const dList = (lockedDoors || []).filter((d) => (d.floor || 0) === fLo);
          const wFloor = fLo === 0 ? walls : ((bp && bp.upperWalls) ? bp.upperWalls.filter((w) => (w.floor != null ? w.floor : 1) === fLo) : []);
          return hasLineOfSight(obsX, obsY, tgtX, tgtY, wFloor, smokeClouds, dList, fLo > 0 ? getUpperWinById(bp) : null);
        }
      }
    }
    return false;
  }

  window.TF.geom = {
    clamp,
    dist,
    angleDiff,
    pointInRect,
    resolveCircleRect,
    rayRectIntersect,
    rayCircleIntersect,
    getRectGrid,
    castVisionRay,
    hasLineOfSight,
    getStairwellProgress,
    findContainingStairwell,
    isNearFloorTransition,
    getEntityFloorElevation,
    hasFloorAwareLOS,
    breakUpperWindow,
    getSupportElevationAt,
    getRoofSlabs,
    getRoofFloorIndex,
    getLotAwnings
  };

  // --- Simulation ---
  function computePlayerStats(upgrades) {
    const { TUNING, maxToolBeltSlots, safeGridSize, maxSafeSlots, baseConcealLimit, maxGearSlots } = window.TF.config;
    const u = upgrades || {};
    return {
      bagSlots: TUNING.baseBagSlots + (u.bag || 0) * 2,
      toolBeltSlots: maxToolBeltSlots(u),
      gearSlots: maxGearSlots ? maxGearSlots(u) : 1,
      baseConcealLimit: baseConcealLimit ? baseConcealLimit(u) : 2,
      safeGridSize: safeGridSize(u),
      safeSlots: maxSafeSlots(u),
      lootSpeedMult: 1 + (u.lockpick || 0) * 0.16,
      moveSpeed: 185 + (u.shoes || 0) * 14,
      sprintMult: 1.56 + (u.shoes || 0) * 0.04,
      staminaRegen: 26 + (u.shoes || 0) * 5,
      noiseMult: Math.max(0.48, 1 - (u.stealth || 0) * 0.1),
      detectSpeedMult: Math.max(0.5, 1 - (u.stealth || 0) * 0.1),
      smokeCharges: 2 + (u.smoke || 0),
      fenceMult: 1 + (u.fence || 0) * 0.12
    };
  }

  function hasToolBeltItem(p, itemId) {
    if (!p || !Array.isArray(p.toolBelt)) return false;
    for (let i = 0; i < p.toolBelt.length; i++) {
      if (p.toolBelt[i].id === itemId && p.toolBelt[i].count > 0) return true;
    }
    return false;
  }

  function consumeToolBeltItem(p, itemId) {
    if (!p || !Array.isArray(p.toolBelt)) return false;
    for (let i = p.toolBelt.length - 1; i >= 0; i--) {
      const slot = p.toolBelt[i];
      if (slot.id === itemId && slot.count > 0) {
        slot.count -= 1;
        if (slot.count <= 0) {
          p.toolBelt.splice(i, 1);
        }
        p.toolBeltDirty = true;
        return true;
      }
    }
    return false;
  }

  const HEAT_THRESHOLDS = [0, 10, 30, 55, 80];

  function minHeatForStars(stars) {
    return HEAT_THRESHOLDS[clamp(Math.floor(stars || 0), 0, 4)] || 0;
  }

  function heatLevelFromValue(heat) {
    if (heat >= 80) return 4;
    if (heat >= 55) return 3;
    if (heat >= 30) return 2;
    if (heat >= 10) return 1;
    return 0;
  }

  function heatLabel(level) {
    return ["CLEAN", "SUSPICIOUS", "WANTED", "LOCKDOWN", "MANHUNT"][level] || "CLEAN";
  }

  function createSidewalkAdjacency(bp) {
    const nodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
    const edges = bp.sidewalkEdges && bp.sidewalkEdges.length ? bp.sidewalkEdges : bp.patrolEdges;
    const adj = nodes.map(() => []);
    for (const [a, b] of edges) {
      adj[a].push(b);
      adj[b].push(a);
    }
    return adj;
  }

  function nearestSidewalkNode(bp, x, y) {
    const nodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n) continue;
      if (nodes === bp.patrolNodes && n.kind !== "road") continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function ensureClearSpawn(bp, x, y, radius, lockedDoors) {
    const walls = bp.walls || [];
    const swNodes = bp.sidewalkNodes || [];
    const lDoors = lockedDoors || bp.lockedDoors || [];
    const hitsWall = (cx, cy, r) => {
      const r2 = r * r;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.shape === "diagonal") continue;
        const clx = Math.max(w.x, Math.min(cx, w.x + w.w));
        const cly = Math.max(w.y, Math.min(cy, w.y + w.h));
        const dx = cx - clx;
        const dy = cy - cly;
        if (dx * dx + dy * dy < r2) return true;
      }
      for (let i = 0; i < lDoors.length; i++) {
        const d = lDoors[i];
        if (d.locked === false) continue;
        const clx = Math.max(d.x, Math.min(cx, d.x + d.w));
        const cly = Math.max(d.y, Math.min(cy, d.y + d.h));
        const dx = cx - clx;
        const dy = cy - cly;
        if (dx * dx + dy * dy < r2) return true;
      }
      return false;
    };
    const nearPerimNode = (cx, cy) => {
      for (let i = 0; i < swNodes.length; i++) {
        const n = swNodes[i];
        if (n && n.isPerimeterSidewalk && Math.hypot(n.x - cx, n.y - cy) < 16) return true;
      }
      return false;
    };
    if (!hitsWall(x, y, radius) && !isPointInsideBuilding(bp, x, y, 2) && !nearPerimNode(x, y)) {
      return { x, y };
    }
    const bw = (bp.world && bp.world.borderWall) || 20;
    for (let d = 6; d <= 36; d += 6) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const nx = clamp(x + Math.cos(ang) * d, bw + radius, bp.world.width - bw - radius);
        const ny = clamp(y + Math.sin(ang) * d, bw + radius, bp.world.height - bw - radius);
        if (!hitsWall(nx, ny, radius) && !isPointInsideBuilding(bp, nx, ny, 2) && !nearPerimNode(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
    for (let d = 6; d <= 56; d += 6) {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const nx = clamp(x + Math.cos(ang) * d, bw + radius, bp.world.width - bw - radius);
        const ny = clamp(y + Math.sin(ang) * d, bw + radius, bp.world.height - bw - radius);
        if (!hitsWall(nx, ny, radius) && !nearPerimNode(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
    return { x, y };
  }

  function spawnCop(state, id, nodeIdx, isReinforcement, roleOpts) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    const nodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
    const node = nodes[nodeIdx % nodes.length] || { x: 0, y: 0 };
    const opts = roleOpts || {};
    const rawSpawnX = opts.spawnPos ? opts.spawnPos.x : node.x;
    const rawSpawnY = opts.spawnPos ? opts.spawnPos.y : node.y;
    const clearPos = ensureClearSpawn(bp, rawSpawnX, rawSpawnY, TUNING.copRadius || 14, state.lockedDoors);
    const spawnX = clearPos.x;
    const spawnY = clearPos.y;
    const idStr = String(id == null ? nodeIdx : id);
    let variantHash = 0;
    for (let i = 0; i < idStr.length; i++) {
      variantHash = ((variantHash * 31) + idStr.charCodeAt(i)) | 0;
    }
    const scanBaseSpeed = TUNING.copScanSpeed != null ? TUNING.copScanSpeed : 1.75;
    const scanBaseAmp = TUNING.copScanAmp != null ? TUNING.copScanAmp : 0.58;
    return {
      id,
      variantIdx: Math.abs(variantHash),
      role: opts.role || (isReinforcement ? "reinforcement" : "patrol"),
      patrolRoute: opts.patrolRoute || null,
      routeIndex: opts.routeIndex != null ? opts.routeIndex : 0,
      roamWaypoints: opts.roamWaypoints || null,
      roamIndex: opts.roamIndex != null ? opts.roamIndex : 0,
      assignedLotIds: opts.assignedLotIds || [],
      x: spawnX,
      y: spawnY,
      floor: 0,
      elevation: null,
      activeStairId: null,
      stairProgress: 0,
      canUseStairs: true,
      angle: 0,
      radius: TUNING.copRadius,
      state: isReinforcement ? "investigate" : "patrol",
      targetNode: opts.targetNode != null ? opts.targetNode : nodeIdx,
      prevNode: -1,
      lastSeenX: spawnX,
      lastSeenY: spawnY,
      suspicion: 0,
      searchTimer: 0,
      viewRange: isReinforcement
        ? (TUNING.copReinforcementVisionRange || 375)
        : (TUNING.copVisionRange || 340),
      viewHalfAngle: TUNING.copVisionHalfAngle || 0.68,
      captureProgress: 0,
      isReinforcement: !!isReinforcement,
      dead: false,
      knockoutTimer: 0,
      hasNightstickDrawn: false,
      nightstickState: "idle",
      nightstickTimer: 0,
      nightstickCooldown: 0,
      fireCooldown: 0,
      aimWindup: 0,
      muzzleTimer: 0,
      aiming: false,
      openedFire: false,
      breachDoorId: null,
      breachProgress: 0,
      path: null,
      pathIndex: 0,
      pathTimer: 0,
      pathGoalX: 0,
      pathGoalY: 0,
      stuckTimer: 0,
      stuckCount: 0,
      detourTimer: 0,
      detourDirX: 0,
      detourDirY: 0,
      detourSide: 0,
      detourActivations: 0,
      progressTimer: 0,
      progressAnchorX: spawnX,
      progressAnchorY: spawnY,
      progressStartDist: 0,
      progressTargetKey: "",
      prevX: spawnX,
      prevY: spawnY,
      sirenPhase: Math.random() * Math.PI * 2,
      scanPhase: Math.random() * Math.PI * 2,
      scanSpeed: scanBaseSpeed + ((Math.abs(variantHash) % 10) / 10) * 0.35,
      scanAmp: scanBaseAmp,
      curScanAmp: scanBaseAmp,
      walkPhase: Math.random() * Math.PI * 2,
      strideAmp: 0
    };
  }

  // --- Deterministic Atmosphere (Time-of-Day + Weather) State Machine ---
  function smoothstep01(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function recomputeAtmosphereDerived(atmo) {
    const { TUNING, TIME_OF_DAY_STATES, WEATHER_STATES } = window.TF.config;
    const todPresets = TUNING.timeOfDayPresets;
    const weatherPresets = TUNING.weatherPresets;

    const todWeights = atmo.weights.tod;
    for (let i = 0; i < TIME_OF_DAY_STATES.length; i++) {
      todWeights[TIME_OF_DAY_STATES[i]] = 0;
    }
    const ts = smoothstep01(atmo.tod.blend);
    if (atmo.tod.current === atmo.tod.next || ts <= 0) {
      todWeights[atmo.tod.current] = 1;
    } else if (ts >= 1) {
      todWeights[atmo.tod.next] = 1;
    } else {
      todWeights[atmo.tod.current] = 1 - ts;
      todWeights[atmo.tod.next] = ts;
    }

    const weatherWeights = atmo.weights.weather;
    for (let i = 0; i < WEATHER_STATES.length; i++) {
      weatherWeights[WEATHER_STATES[i]] = 0;
    }
    const ws = smoothstep01(atmo.weather.blend);
    if (atmo.weather.current === atmo.weather.next || ws <= 0) {
      weatherWeights[atmo.weather.current] = 1;
    } else if (ws >= 1) {
      weatherWeights[atmo.weather.next] = 1;
    } else {
      weatherWeights[atmo.weather.current] = 1 - ws;
      weatherWeights[atmo.weather.next] = ws;
    }

    let nightFactor = 0;
    for (let i = 0; i < TIME_OF_DAY_STATES.length; i++) {
      const k = TIME_OF_DAY_STATES[i];
      nightFactor += todWeights[k] * todPresets[k].nightFactor;
    }
    let rainDensity = 0;
    let snowDensity = 0;
    let wetness = 0;
    let snowCover = 0;
    let windSpeed = 0;
    for (let i = 0; i < WEATHER_STATES.length; i++) {
      const k = WEATHER_STATES[i];
      const w = weatherWeights[k];
      const p = weatherPresets[k];
      rainDensity += w * p.rainDensity;
      snowDensity += w * p.snowDensity;
      wetness += w * p.wetness;
      snowCover += w * p.snowCover;
      windSpeed += w * p.windSpeed;
    }
    atmo.nightFactor = nightFactor;
    atmo.rainDensity = rainDensity;
    atmo.snowDensity = snowDensity;
    atmo.wetness = wetness;
    atmo.snowCover = snowCover;
    atmo.windSpeed = windSpeed;
    return atmo;
  }

  function nextWeatherCandidate(current, atmoRng) {
    const { WEATHER_STATES } = window.TF.config;
    if (WEATHER_STATES.length <= 1) return current;
    let pick = atmoRng.pick(WEATHER_STATES);
    if (pick === current) {
      const idx = WEATHER_STATES.indexOf(current);
      pick = WEATHER_STATES[(idx + 1) % WEATHER_STATES.length];
    }
    return pick;
  }

  function isPointInsideBuilding(bp, x, y, pad = 2) {
    if (!bp || !Array.isArray(bp.lots)) return false;
    for (let i = 0; i < bp.lots.length; i++) {
      const lot = bp.lots[i];
      if (!lot) continue;
      const isShelter = lot.type === "hideout_rv" || lot.type === "hideout_tent" || lot.type === "hideout_shed";
      if (!lot.isIndoor && !isShelter) continue;
      const parts = (Array.isArray(lot.buildingParts) && lot.buildingParts.length)
        ? lot.buildingParts
        : null;
      if (parts) {
        for (let j = 0; j < parts.length; j++) {
          const r = parts[j];
          if (r && x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
            return true;
          }
        }
      } else {
        const br = lot.buildingRect;
        if (br && x >= br.x - pad && x <= br.x + br.w + pad && y >= br.y - pad && y <= br.y + br.h + pad) {
          return true;
        }
        const er = lot.extraRect;
        if (er && x >= er.x - pad && x <= er.x + er.w + pad && y >= er.y - pad && y <= er.y + er.h + pad) {
          return true;
        }
      }
    }
    return false;
  }

  function createAtmosphereState(seed, atmoRng) {
    const { TIME_OF_DAY_STATES, WEATHER_STATES, TUNING } = window.TF.config;
    const cfg = TUNING.atmosphere;
    const initTod = atmoRng.pick(TIME_OF_DAY_STATES);
    const initWeather = atmoRng.pick(WEATHER_STATES);
    const thunderBase = TUNING.weatherPresets.thunderstorm.lightningCadence || 6.5;

    const atmo = {
      seed: String(seed || "48219"),
      tod: { current: initTod, next: initTod, blend: 0, timer: 0, locked: true },
      weather: { current: initWeather, next: initWeather, blend: 0, timer: 0, locked: true },
      weights: {
        tod: { dawn: 0, day: 0, dusk: 0, night: 0 },
        weather: { sunny: 0, clouds: 0, rain: 0, thunderstorm: 0, snow: 0 }
      },
      nightFactor: 0,
      rainDensity: 0,
      snowDensity: 0,
      wetness: 0,
      snowCover: 0,
      windSpeed: 1,
      windGust: 0,
      gustPhase: atmoRng.range(0, Math.PI * 2),
      lightningFlash: 0,
      lightningCooldown: thunderBase * atmoRng.range(0.55, 1.25),
      pendingThunder: [],
      _rngState: atmoRng.int(1, 0x7fffffff),
      _cfg: cfg
    };
    return recomputeAtmosphereDerived(atmo);
  }

  function atmoNextRand(atmo) {
    let s = (atmo._rngState >>> 0) || 13579;
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    atmo._rngState = s;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function triggerLightning(state, intensity = 1) {
    const atmo = state && state.atmosphere;
    if (!atmo) return false;
    const cfg = window.TF.config.TUNING.atmosphere;
    const clamped = clamp(intensity, 0.25, 1.25);
    atmo.lightningFlash = Math.max(atmo.lightningFlash || 0, clamped);
    const delay = cfg.thunderDelayMin + atmoNextRand(atmo) * (cfg.thunderDelayMax - cfg.thunderDelayMin);
    atmo.pendingThunder.push({ delay, intensity: clamped });
    return true;
  }

  function updateAtmosphere(state, dt) {
    const atmo = state && state.atmosphere;
    if (!atmo) return;
    const { TUNING } = window.TF.config;
    const cfg = TUNING.atmosphere;

    // Session atmosphere is static: no automatic mid-session TOD or weather cycling.
    atmo.tod.blend = 0;
    atmo.tod.next = atmo.tod.current;
    atmo.tod.locked = true;
    atmo.weather.blend = 0;
    atmo.weather.next = atmo.weather.current;
    atmo.weather.locked = true;

    recomputeAtmosphereDerived(atmo);

    // Storm wind gusts (only active during thunderstorms; calm rain has gust = 0)
    const stormWeight = atmo.weights.weather.thunderstorm || 0;
    if (stormWeight > 0.15) {
      atmo.gustPhase = (atmo.gustPhase || 0) + dt * 1.15;
      atmo.windGust = clamp(
        0.35 + 0.45 * Math.sin(atmo.gustPhase) + 0.25 * Math.sin(atmo.gustPhase * 2.3 + 1.1),
        0,
        1
      );
    } else {
      atmo.windGust = 0;
    }

    // Decay lightning flash impulse
    if (atmo.lightningFlash > 0) {
      atmo.lightningFlash = Math.max(0, atmo.lightningFlash - dt / Math.max(0.05, cfg.lightningFlashDuration));
    }

    // Schedule lightning impulses when storm weight > 0.25
    if (stormWeight > 0.25) {
      atmo.lightningCooldown -= dt;
      if (atmo.lightningCooldown <= 0) {
        const intensity = (0.72 + atmoNextRand(atmo) * 0.35) * Math.min(1, stormWeight * 1.15);
        triggerLightning(state, intensity);
        const cadence = TUNING.weatherPresets.thunderstorm.lightningCadence || 6.5;
        atmo.lightningCooldown = cadence * (0.55 + atmoNextRand(atmo) * 0.95);
      }
    }

    // Dispatch delayed thunder audio events
    for (let i = atmo.pendingThunder.length - 1; i >= 0; i--) {
      const pt = atmo.pendingThunder[i];
      pt.delay -= dt;
      if (pt.delay <= 0) {
        atmo.pendingThunder.splice(i, 1);
        if (state.events) {
          state.events.push({ type: "thunder", intensity: pt.intensity });
        }
      }
    }
  }

  function setAtmosphereOverride(state, opts = {}) {
    const atmo = state && state.atmosphere;
    if (!atmo) return null;
    const { sanitizeTimeOfDay, sanitizeWeather } = window.TF.config;
    const hasTod = Object.prototype.hasOwnProperty.call(opts, "tod");
    const hasWeather = Object.prototype.hasOwnProperty.call(opts, "weather");

    if (hasTod && opts.tod !== null) {
      const tod = sanitizeTimeOfDay(opts.tod);
      if (tod) {
        atmo.tod.current = tod;
        atmo.tod.next = tod;
        atmo.tod.blend = 0;
        atmo.tod.timer = 0;
        atmo.tod.locked = true;
      }
    }

    if (hasWeather && opts.weather !== null) {
      const weather = sanitizeWeather(opts.weather);
      if (weather) {
        atmo.weather.current = weather;
        atmo.weather.next = weather;
        atmo.weather.blend = 0;
        atmo.weather.timer = 0;
        atmo.weather.locked = true;
        if (weather === "thunderstorm") {
          const cadence = window.TF.config.TUNING.weatherPresets.thunderstorm.lightningCadence || 6.5;
          atmo.lightningCooldown = Math.min(atmo.lightningCooldown, cadence * 0.45);
        } else {
          atmo.lightningFlash = 0;
          atmo.windGust = 0;
          atmo.pendingThunder.length = 0;
        }
      }
    }

    // Keep atmosphere locked static for the session even if an override is cleared
    atmo.tod.locked = true;
    atmo.tod.next = atmo.tod.current;
    atmo.tod.blend = 0;
    atmo.weather.locked = true;
    atmo.weather.next = atmo.weather.current;
    atmo.weather.blend = 0;

    recomputeAtmosphereDerived(atmo);
    if (!state.blueprint.isHideout && (hasTod || hasWeather)) {
      state.roamingCivs = createRoamingCivilians(state.blueprint, atmo, state.cops);
      state.witnessAlert = {
        active: false,
        civId: null,
        progress: 0,
        remainingSec: 0,
        feedback: null,
        feedbackTimer: 0
      };
    }
    return getAtmosphereSnapshot(state);
  }

  function getAtmosphereSnapshot(state) {
    const atmo = state && state.atmosphere;
    if (!atmo) return null;
    return {
      seed: atmo.seed,
      tod: { ...atmo.tod },
      weather: { ...atmo.weather },
      weights: {
        tod: { ...atmo.weights.tod },
        weather: { ...atmo.weights.weather }
      },
      nightFactor: Number(atmo.nightFactor.toFixed(4)),
      rainDensity: Number(atmo.rainDensity.toFixed(4)),
      snowDensity: Number(atmo.snowDensity.toFixed(4)),
      wetness: Number(atmo.wetness.toFixed(4)),
      snowCover: Number(atmo.snowCover.toFixed(4)),
      windSpeed: Number(atmo.windSpeed.toFixed(4)),
      windGust: Number((atmo.windGust || 0).toFixed(4)),
      lightningFlash: Number((atmo.lightningFlash || 0).toFixed(4))
    };
  }

  const MAX_GLASS_SHARDS = 64;
  const GLASS_SHARD_TTL = 14.0;

  function pushGlassShard(state, shard) {
    if (!state.glassShards) state.glassShards = [];
    shard.life = GLASS_SHARD_TTL;
    while (state.glassShards.length >= MAX_GLASS_SHARDS) {
      state.glassShards.shift();
    }
    state.glassShards.push(shard);
  }

  function findRoomIdAt(bp, x, y) {
    const rooms = (bp && bp.rooms) || [];
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    }
    return null;
  }

  function getResidentialRects(bp) {
    if (bp._residentialRects) return bp._residentialRects;
    const out = [];
    for (const lot of bp.lots || []) {
      if (!lot || lot.type !== "residential_home") continue;
      const parts = Array.isArray(lot.buildingParts) && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);
      for (const r of parts) {
        if (r) out.push(r);
      }
    }
    bp._residentialRects = out;
    return out;
  }

  function isInsideResidentialBuilding(bp, x, y, pad = 0) {
    const rects = getResidentialRects(bp);
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) return true;
    }
    return false;
  }

  function computeRoamingCivCount(bp, atmo) {
    if (!bp || bp.isHideout) return 0;
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const citySize = (bp.world && bp.world.citySize) || "medium";
    const baseCaps = cfg.baseCaps || { small: 5, medium: 9, large: 13, xl: 18 };
    const todMultMap = cfg.todMult || { day: 1.0, dawn: 0.7, dusk: 0.7, night: 0.35 };
    const weatherMultMap = cfg.weatherMult || { sunny: 1.0, clouds: 1.0, rain: 0.6, snow: 0.6, thunderstorm: 0.35 };
    const tod = (atmo && atmo.tod && atmo.tod.current) || "day";
    const weather = (atmo && atmo.weather && atmo.weather.current) || "sunny";
    const base = baseCaps[citySize] != null ? baseCaps[citySize] : (baseCaps.medium || 9);
    const todMult = todMultMap[tod] != null ? todMultMap[tod] : 1.0;
    const weatherMult = weatherMultMap[weather] != null ? weatherMultMap[weather] : 1.0;
    let count = Math.round(base * todMult * weatherMult);
    if (tod === "night" && (citySize === "medium" || citySize === "large" || citySize === "xl")) {
      count = Math.max(cfg.nightMinMediumLarge || 2, count);
    }
    return Math.max(1, count);
  }

  function createRoamingCivilians(bp, atmo, avoidEntities = null) {
    if (!bp || bp.isHideout) return [];
    const { createRng } = window.TF.rng;
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const citySize = (bp.world && bp.world.citySize) || "medium";
    const tod = (atmo && atmo.tod && atmo.tod.current) || "day";
    const weather = (atmo && atmo.weather && atmo.weather.current) || "sunny";
    const count = computeRoamingCivCount(bp, atmo);
    const rng = createRng(`${bp.seed}_civilians_${citySize}_${tod}_${weather}`);
    const noJogger = Array.isArray(cfg.noJoggerWeathers) ? cfg.noJoggerWeathers : ["rain", "snow", "thunderstorm"];
    const allowJoggers = !noJogger.includes(weather);
    const weights = cfg.roleWeights || { civ_commuter: 0.44, civ_shopper: 0.34, civ_jogger: 0.22 };
    const wComm = weights.civ_commuter || 0.44;
    const wShop = weights.civ_shopper || 0.34;
    const wJog = allowJoggers ? (weights.civ_jogger || 0.22) : 0;
    const wSum = wComm + wShop + wJog || 1;
    const pickRole = (idx) => {
      if (allowJoggers && count >= 3) {
        if (idx === 0) return "civ_commuter";
        if (idx === 1) return "civ_shopper";
        if (idx === 2) return "civ_jogger";
      } else if (count >= 2 && !allowJoggers) {
        if (idx === 0) return "civ_commuter";
        if (idx === 1) return "civ_shopper";
      }
      const r = rng.next() * wSum;
      if (r < wComm) return "civ_commuter";
      if (r < wComm + wShop) return "civ_shopper";
      return allowJoggers ? "civ_jogger" : "civ_commuter";
    };

    const swNodes = bp.sidewalkNodes || [];
    const adj = createSidewalkAdjacency(bp);
    let spawnPool = (bp.roamingCivSpawns && bp.roamingCivSpawns.length)
      ? bp.roamingCivSpawns.slice()
      : swNodes
          .filter((n) => n && !n.isPerimeterSidewalk && (!bp.spawn || dist(n.x, n.y, bp.spawn.x, bp.spawn.y) >= 80))
          .map((n) => ({ nodeId: n.id, x: n.x, y: n.y }));
    if (Array.isArray(avoidEntities) && avoidEntities.length && spawnPool.length) {
      const clearPool = spawnPool.filter((sp) => {
        for (let a = 0; a < avoidEntities.length; a++) {
          const ent = avoidEntities[a];
          if (!ent || ent.dead) continue;
          if (dist(sp.x, sp.y, ent.x, ent.y) < 56) return false;
        }
        return true;
      });
      if (clearPool.length >= Math.min(count, 1)) spawnPool = clearPool;
    }
    if (!spawnPool.length) return [];

    // Deterministic shuffle so subsets stay spread around the city
    for (let i = spawnPool.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = spawnPool[i];
      spawnPool[i] = spawnPool[j];
      spawnPool[j] = tmp;
    }

    const radius = cfg.radius || 12;
    const parkLoop = Array.isArray(bp.parkJoggerLoop) && bp.parkJoggerLoop.length >= 4 ? bp.parkJoggerLoop : null;
    let parkJoggerPlaced = false;
    const out = [];
    for (let i = 0; i < count; i++) {
      const role = pickRole(i);
      const sp = spawnPool[i % spawnPool.length];
      let sxBase = sp.x;
      let syBase = sp.y;
      let curNode = sp.nodeId != null ? sp.nodeId : nearestSidewalkNode(bp, sxBase, syBase);
      let joggerLoopIdx = null;
      if (allowJoggers && role === "civ_jogger" && parkLoop && !parkJoggerPlaced) {
        const li = Math.floor(rng.next() * parkLoop.length) % parkLoop.length;
        const ln = swNodes[parkLoop[li]];
        if (ln) {
          sxBase = ln.x;
          syBase = ln.y;
          curNode = ln.id;
          joggerLoopIdx = li;
          parkJoggerPlaced = true;
        }
      }
      const clear = ensureClearSpawn(bp, sxBase, syBase, radius, bp.lockedDoors);
      const sx = clear.x;
      const sy = clear.y;
      let tgtNode;
      if (joggerLoopIdx != null && parkLoop) {
        tgtNode = parkLoop[(joggerLoopIdx + 1) % parkLoop.length];
      } else {
        const nbrs = (adj[curNode] || []).filter((nid) => swNodes[nid] && !swNodes[nid].isPerimeterSidewalk);
        const fallbackNbrs = nbrs.length ? nbrs : (adj[curNode] || []);
        tgtNode = fallbackNbrs.length ? fallbackNbrs[Math.floor(rng.next() * fallbackNbrs.length)] : curNode;
      }
      const tPos = swNodes[tgtNode] || { x: sx, y: sy };
      out.push({
        id: `rciv_${i}`,
        isRoaming: true,
        canUseStairs: false,
        floor: 0,
        elevation: null,
        activeStairId: null,
        stairProgress: 0,
        role,
        joggerLoopIdx,
        variantIdx: Math.floor(rng.next() * 1000) + i,
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        angle: Math.atan2(tPos.y - sy, tPos.x - sx),
        radius,
        dead: false,
        knockoutTimer: 0,
        scaredTimer: 0,
        calling: false,
        callProgress: 0,
        callCooldown: 0,
        aiState: "routine", // "routine" | "startled" | "calling" | "fleeing" | "dead"
        stateTimer: 0,
        dialBeepTimer: 0,
        currentNode: curNode,
        targetNode: tgtNode,
        prevNode: curNode,
        shopPhase: "sidewalk", // "sidewalk" | "to_door" | "entering" | "browsing" | "exiting"
        shopAnchor: null,
        shopStep: 0,
        shopTimer: 0,
        shopCooldown: rng.range(4, 14),
        path: null,
        pathIndex: 0,
        pathTimer: 0,
        pathGoalX: 0,
        pathGoalY: 0,
        detourTimer: 0,
        detourDirX: 0,
        detourDirY: 0,
        detourSide: 0,
        detourActivations: 0,
        progressTimer: 0,
        progressAnchorX: sx,
        progressAnchorY: sy,
        progressStartDist: 0,
        progressTargetKey: "",
        stuckCount: 0,
        lastKnownCrimeX: 0,
        lastKnownCrimeY: 0,
        walkPhase: rng.range(0, Math.PI * 2),
        strideAmp: 0,
        sprinting: false,
        roomId: null,
        _roomX: sx,
        _roomY: sy,
        _rngState: rng.int(1, 0x7fffffff)
      });
    }
    return out;
  }

  function civNextRand(civ) {
    let s = (civ._rngState >>> 0) || 24681;
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    civ._rngState = s;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function getStolenPhysicalCount(p) {
    if (!p || !Array.isArray(p.bag)) return 0;
    let count = 0;
    for (let i = 0; i < p.bag.length; i++) {
      const it = p.bag[i];
      if (it && it.kind !== "cash" && it.kind !== "tool") count++;
    }
    return count;
  }

  function getEffectiveConcealLimitForPlayer(p) {
    const cfg = window.TF.config;
    if (!p) return 2;
    const base = (p.stats && p.stats.baseConcealLimit) || 2;
    const gear = Array.isArray(p.runGear) ? p.runGear : [];
    return cfg.getEffectiveConcealLimit
      ? cfg.getEffectiveConcealLimit({ concealment: Math.max(0, base - 2) }, gear)
      : base;
  }

  function isPlayerLootExposed(p) {
    return getStolenPhysicalCount(p) > getEffectiveConcealLimitForPlayer(p);
  }

  function getZoneTierAt(bp, x, y, floor = 0) {
    if (!bp || bp.isHideout) return "public";
    const ef = floor || 0;
    if (ef >= 1) {
      // Check floor-matching vault rooms (e.g., 5F Hero Tower master vault)
      const rooms = bp.rooms || [];
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (r && r.kind === "vault" && (r.floor || 0) === ef && pointInRect(x, y, r)) return "high_security";
      }
      return "restricted";
    }
    if (findVaultRoomAt(bp, x, y, 0)) return "high_security";
    let zc = bp._zoneCache;
    if (!zc) {
      const resLots = [];
      const lots = bp.lots || [];
      for (let i = 0; i < lots.length; i++) {
        const lot = lots[i];
        if (lot.type === "residential_home") resLots.push(lot);
      }
      const restrictedRooms = [];
      const rooms = bp.rooms || [];
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (!r) continue;
        const rFloor = r.floor || 0;
        if (r.kind === "vault") restrictedRooms.push({ r, floor: rFloor, tier: "high_security" });
        else if (r.kind === "extra_room" || r.kind === "backroom" || r.kind === "office" || r.kind === "storage" || r.kind === "staff") {
          restrictedRooms.push({ r, floor: rFloor, tier: "restricted" });
        }
      }
      const clerkRoles = bp._clerkRolesSet || (bp._clerkRolesSet = new Set(["teller", "clerk", "jeweler", "pawnbroker", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk"]));
      const props = bp.props || [];
      const civs = bp.civilians || [];
      const deskZones = [];
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (pr.kind !== "desk" || pr.floor === 1 || pr.counterRole === "wing") continue;
        const dcx = pr.x + pr.w * 0.5;
        const dcy = pr.y + pr.h * 0.5;
        const isH = pr.w >= pr.h;
        let staffSide = 0;
        for (let ci = 0; ci < civs.length; ci++) {
          const c = civs[ci];
          if (c.lotId !== pr.lotId || !clerkRoles.has(c.role)) continue;
          const dCiv = Math.hypot(c.x - dcx, c.y - dcy);
          if (dCiv <= Math.max(pr.w, pr.h) * 0.65 + 48) {
            staffSide = isH ? (c.y <= dcy ? -1 : 1) : (c.x <= dcx ? -1 : 1);
            break;
          }
        }
        if (!staffSide) continue;
        if (isH) {
          deskZones.push({
            minX: pr.x - 4,
            maxX: pr.x + pr.w + 4,
            minY: staffSide < 0 ? pr.y - 44 : pr.y + pr.h,
            maxY: staffSide < 0 ? pr.y : pr.y + pr.h + 44,
            strictMinY: staffSide > 0,
            strictMaxY: staffSide < 0
          });
        } else {
          deskZones.push({
            minY: pr.y - 4,
            maxY: pr.y + pr.h + 4,
            minX: staffSide < 0 ? pr.x - 44 : pr.x + pr.w,
            maxX: staffSide < 0 ? pr.x : pr.x + pr.w + 44,
            strictMinX: staffSide > 0,
            strictMaxX: staffSide < 0
          });
        }
      }
      zc = { resLots, restrictedRooms, deskZones };
      bp._zoneCache = zc;
    }
    for (let i = 0; i < zc.resLots.length; i++) {
      const lot = zc.resLots[i];
      const rr = lot.rect || lot.buildingRect;
      if (rr && pointInRect(x, y, rr)) return "high_security";
      const parts = lot.buildingParts || [];
      for (let j = 0; j < parts.length; j++) {
        if (parts[j] && pointInRect(x, y, parts[j])) return "high_security";
      }
    }
    const sw = findContainingStairwell(bp, x, y, 2);
    if (sw && sw.kind === "fire_escape") return "restricted";
    for (let i = 0; i < zc.restrictedRooms.length; i++) {
      const rr = zc.restrictedRooms[i];
      if ((rr.floor || 0) !== 0) continue;
      if (pointInRect(x, y, rr.r)) return rr.tier;
    }
    // Staff side behind commercial 1F counters/desks
    for (let i = 0; i < zc.deskZones.length; i++) {
      const dz = zc.deskZones[i];
      if (x < dz.minX || x > dz.maxX || y < dz.minY || y > dz.maxY) continue;
      if (dz.strictMinY && y <= dz.minY) continue;
      if (dz.strictMaxY && y >= dz.maxY) continue;
      if (dz.strictMinX && x <= dz.minX) continue;
      if (dz.strictMaxX && x >= dz.maxX) continue;
      return "restricted";
    }
    return "public";
  }

  function updateMinimapRecon(state, p) {
    const bp = state.blueprint;
    if (!bp || bp.isHideout || !p) return 0;
    if (!state.reconDiscovered) state.reconDiscovered = new Set();
    const reconR = (window.TF.config.TUNING && window.TF.config.TUNING.reconRange) || 420;
    let added = 0;
    const tryDiscover = (key, tx, ty, tFloor = 0) => {
      if (state.reconDiscovered.has(key)) return;
      if (dist(p.x, p.y, tx, ty) > reconR) return;
      // Floor-gated recon LOS (prevents seeing through solid ceilings onto/from roofs)
      if (hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, tx, ty, tFloor, bp.walls, state.smokeClouds, state.lockedDoors)) {
        state.reconDiscovered.add(key);
        added++;
      }
    };
    for (const cam of state.cameras || []) {
      if (cam.disabled) continue;
      tryDiscover(`cam_${cam.id}`, cam.x, cam.y, cam.floor || 0);
    }
    for (const sp of bp.securityPanels || []) {
      tryDiscover(`panel_${sp.id}`, sp.x, sp.y, sp.floor || 0);
    }
    for (const sw of bp.stairwells || []) {
      const scx = sw.x + sw.w * 0.5;
      const scy = sw.y + sw.h * 0.5;
      tryDiscover(`stair_${sw.id}`, scx, scy, (p.floor || 0) === 1 ? 1 : 0);
    }
    for (const sf of state.safes || []) {
      if (sf.unlocked) continue;
      tryDiscover(`safe_${sf.id}`, sf.cx, sf.cy, sf.floor || 0);
    }
    if (added > 0) {
      state.events.push({ type: "recon_ping" });
    }
    return added;
  }

  function updateClerkCheckIns(state, dt) {
    const bp = state.blueprint;
    if (!bp || bp.isHideout) return;
    if (!state.lotCheckIns) state.lotCheckIns = {};
    const delaySec = (window.TF.config.TUNING && window.TF.config.TUNING.clerkCheckInDelaySec) || 5.5;
    const clerkRoles = bp._clerkRolesSet || (bp._clerkRolesSet = new Set(["teller", "clerk", "jeweler", "pawnbroker", "attendant", "barista_clerk", "attendant_clerk", "liquor_clerk"]));

    // Group visible disturbances by lotId (emptied display_unit/glassCase or unlocked locked_safe ONLY; ajar searched cabinets explicitly ignored!)
    const activeLots = new Set();
    const seenDisturbancePoint = {};
    for (const civ of state.civilians || []) {
      if (civ.dead || civ.knockoutTimer > 0 || civ.scaredTimer > 0 || civ.calling) continue;
      if (!civ.lotId || !clerkRoles.has(civ.role)) continue;
      if (state.lotCheckIns[civ.lotId] && state.lotCheckIns[civ.lotId].dispatched) continue;
      let hitPt = null;
      // 1) Emptied 1F display_unit / glass case loot
      for (const it of state.loot || []) {
        if (!it.taken || it.lotId !== civ.lotId || (it.floor || 0) !== 0) continue;
        if (!it.inGlassCase && !it.onDisplayUnit && it.roomKind === "vault") continue;
        if (!it.inGlassCase && !it.onDisplayUnit && !(it.def && it.def.kind === "hot")) continue;
        if (dist(civ.x, civ.y, it.x, it.y) <= 280 && hasLineOfSight(civ.x, civ.y, it.x, it.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
          hitPt = { x: it.x, y: it.y };
          break;
        }
      }
      // 2) Unlocked/open 1F locked_safe
      if (!hitPt) {
        for (const sf of state.safes || []) {
          if (!sf.unlocked || sf.lotId !== civ.lotId || (sf.floor || 0) !== 0) continue;
          if (dist(civ.x, civ.y, sf.cx, sf.cy) <= 280 && hasLineOfSight(civ.x, civ.y, sf.cx, sf.cy, bp.walls, state.smokeClouds, state.lockedDoors)) {
            hitPt = { x: sf.cx, y: sf.cy };
            break;
          }
        }
      }
      if (hitPt) {
        activeLots.add(civ.lotId);
        seenDisturbancePoint[civ.lotId] = hitPt;
      }
    }

    for (const lotId of activeLots) {
      let rec = state.lotCheckIns[lotId];
      if (!rec) {
        rec = { timer: delaySec, dispatched: false };
        state.lotCheckIns[lotId] = rec;
      }
      if (rec.dispatched) continue;
      rec.timer -= dt;
      if (rec.timer <= 0) {
        rec.dispatched = true;
        const pt = seenDisturbancePoint[lotId];
        // Unconditional 1/lot police check-in: 0 Heat added unless player is caught nearby/exposed
        dispatchNearestCop(state, pt.x, pt.y, 700, 18.0);
        dispatchNearestCruiser(state, pt.x, pt.y, "shop_checkin");
        addPopup(state, pt.x, pt.y - 24, "CLERK CHECK-IN CALLED", "#fbbf24");
        state.events.push({ type: "soft_bounce" });
      }
    }
  }

  function createRunState(blueprint, save) {
    const { ITEMS, TUNING } = window.TF.config;
    const { createRng } = window.TF.rng;
    const rng = createRng(`${blueprint.seed}_run`);
    const atmoRng = createRng(`${blueprint.seed}_atmosphere`);
    const stats = computePlayerStats(save.upgrades);
    if (!blueprint._solidWalls) {
      blueprint._solidWalls = (blueprint.walls || []).filter((w) => w.kind === "building" || w.kind === "perimeter");
    }

    // Co-op-ready: array of player entities even though M1 controls players[0]
    const initialKeyLoadout = !blueprint.isHideout
      ? window.TF.config.sanitizeKeyLoadout(save.keyLoadout, save.keyStash)
      : [];
    const initialGearLoadout = window.TF.config.sanitizeGearLoadout
      ? window.TF.config.sanitizeGearLoadout(save.gearLoadout, stats.gearSlots)
      : [];
    const players = [
      {
        id: "p1",
        x: blueprint.spawn.x,
        y: blueprint.spawn.y,
        floor: 0,
        elevation: null,
        activeStairId: null,
        stairProgress: 0,
        canUseStairs: true,
        angle: -Math.PI / 2,
        radius: TUNING.playerRadius,
        hp: TUNING.playerMaxHp,
        maxHp: TUNING.playerMaxHp,
        hitFlashTimer: 0,
        cameraPunch: 0,
        cameraPunchDir: 1,
        chopAnimTimer: 0,
        chopAnimDuration: 0.38,
        stealAnimActive: false,
        stealAnimPhase: 0,
        stamina: 100,
        maxStamina: 100,
        sprinting: false,
        crouched: false,
        sneaking: false,
        z: 0,
        vz: 0,
        grounded: true,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        fallStartY: 0,
        fallStoryHeight: 92,
        landingDip: 0,
        smokes: stats.smokeCharges,
        toolBelt: window.TF.config.sanitizeToolBelt(save.toolBelt, stats.toolBeltSlots),
        toolBeltDirty: false,
        bag: window.TF.config.sanitizeBag(save.bag, stats.bagSlots), // [{ id, name, kind, category, value }] or tool entries
        runKeys: initialKeyLoadout.slice(),
        runGear: initialGearLoadout.slice(),
        keysFoundThisRun: [],
        keysUsedThisRun: 0,
        fencedCash: 0,
        cashCollected: 0,
        fenceBonusEarned: 0,
        itemsFenced: 0,
        activeAction: null, // { kind, label, progress, targetId }
        aiming: false,
        aimTimer: 0,
        gunCooldown: 0,
        stepTimer: 0,
        walkPhase: 0,
        strideAmp: 0,
        appearance: window.TF.config.cloneAppearance(save.appearance),
        stats
      }
    ];

    const loot = blueprint.lootSockets.map((s) => {
      const def = ITEMS[s.itemId];
      return {
        id: s.id,
        lotId: s.lotId,
        x: s.x,
        y: s.y,
        def,
        taken: false,
        onDesk: !!s.onDesk,
        roomKind: s.roomKind || "main",
        roomId: findRoomIdAt(blueprint, s.x, s.y),
        inGlassCase: !!s.inGlassCase,
        onDisplayUnit: Boolean(s.onDisplayUnit || s.inGlassCase),
        glassCaseId: s.glassCaseId || null,
        caseBroken: false,
        facing: s.facing != null ? s.facing : null,
        floor: s.floor || 0,
        baseY: s.baseY != null ? s.baseY : null,
        surfaceY: s.surfaceY != null ? s.surfaceY : (s.baseY != null && (s.floor || 0) >= 1 ? s.baseY + 26 : null),
      baseY: s.baseY != null ? s.baseY : null,
        alarmed: s.alarmed != null ? Boolean(s.alarmed) : null
      };
    });

    const cameras = blueprint.cameras.map((c) => ({
      ...c,
      angle: c.baseAngle,
      phase: rng.range(0, Math.PI * 2),
      alertTimer: 0,
      disabled: false,
      range: c.range,
      mode: c.mode || "sweep",
      style: c.style || "standard",
      halfAngle: c.halfAngle || 0.34
    }));

    const securityPanels = (blueprint.securityPanels || []).map((sp) => ({
      ...sp,
      disabled: false
    }));

    const civilians = (blueprint.civilians || []).map((civ, idx) => ({
      ...civ,
      variantIdx: idx,
      angle: civ.facing != null ? civ.facing : Math.PI / 2,
      radius: 12,
      dead: false,
      knockoutTimer: 0,
      wakeUpCall: false,
      scaredTimer: 0,
      calling: false,
      callProgress: 0,
      callCooldown: 0,
      walkPhase: 0,
      strideAmp: 0,
      roomId: findRoomIdAt(blueprint, civ.x, civ.y),
      _roomX: civ.x,
      _roomY: civ.y
    }));

    const lockedDoors = (blueprint.lockedDoors || []).map((ld) => {
      const vaultRoomIds = [];
      for (const room of blueprint.rooms || []) {
        if (room.kind === "vault" && room.lotId === ld.lotId && rectGap(ld, room) <= 16) {
          vaultRoomIds.push(room.id);
        }
      }
      return {
        ...ld,
        vaultRoomIds,
        locked: true
      };
    });

    // Assign deterministic patrol archetypes (inner_perimeter, free_roam, building_circuit) far from spawn
    const cops = [];
    const cruisers = [];
    const copDelta = (blueprint.world && typeof blueprint.world.copDelta === "number")
      ? blueprint.world.copDelta
      : 0;
    const startingCount = blueprint.isHideout ? 0 : Math.max(0, (TUNING.startingCops || 0) + copDelta);
    const cruiserSpawns = (!blueprint.isHideout && !blueprint.isDebug && Array.isArray(blueprint.cruiserSpawns))
      ? blueprint.cruiserSpawns
      : [];
    const desiredCruisers = (blueprint.isHideout || blueprint.isDebug)
      ? 0
      : Math.min(startingCount, (blueprint.world && blueprint.world.cruiserCount) || 0, cruiserSpawns.length);
    const footCopCount = Math.max(0, startingCount - desiredCruisers);
    const cruiserCfg = TUNING.cruisers || {};
    const pickFarthestIdx = (pts, getXY, avoidPts) => {
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const pt = getXY(pts[i]);
        if (!pt) continue;
        let score = dist(pt.x, pt.y, blueprint.spawn.x, blueprint.spawn.y);
        if (avoidPts && avoidPts.length) {
          let minAvoid = Infinity;
          for (const ap of avoidPts) {
            minAvoid = Math.min(minAvoid, dist(pt.x, pt.y, ap.x, ap.y));
          }
          score += Math.min(minAvoid, 900) * 0.35;
        }
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      }
      return bestIdx;
    };

    if (!blueprint.isHideout) {
      const swListRaw =
        blueprint.sidewalkNodes && blueprint.sidewalkNodes.length
          ? blueprint.sidewalkNodes
          : blueprint.patrolNodes.filter((n) => n.kind === "road");
      const swList = swListRaw.filter((n) => !n.isPerimeterSidewalk);
      const validSw = swList.length ? swList : swListRaw;
      const placedPos = [];

      // 1) Inner-perimeter cop (always cop_0 when footCopCount >= 1)
      if (footCopCount >= 1) {
        const loop = blueprint.innerPerimeterLoop && blueprint.innerPerimeterLoop.length >= 2
          ? blueprint.innerPerimeterLoop
          : null;
        if (loop) {
          const sIdx = pickFarthestIdx(loop, (nid) => swListRaw[nid], placedPos);
          const nextIdx = (sIdx + 1) % loop.length;
          const cop0 = spawnCop({ blueprint }, `cop_0`, loop[sIdx], false, {
            role: "inner_perimeter",
            patrolRoute: loop,
            routeIndex: nextIdx,
            targetNode: loop[nextIdx]
          });
          cops.push(cop0);
          placedPos.push({ x: cop0.x, y: cop0.y });
        } else {
          const sIdx = pickFarthestIdx(validSw, (n) => n, placedPos);
          const cop0 = spawnCop({ blueprint }, `cop_0`, validSw[sIdx].id, false, { role: "inner_perimeter" });
          cops.push(cop0);
          placedPos.push({ x: cop0.x, y: cop0.y });
        }
      }

      // 2) Free-roam / jaywalker cop (always cop_1 when footCopCount >= 2)
      if (footCopCount >= 2) {
        const wps = blueprint.freeRoamWaypoints && blueprint.freeRoamWaypoints.length >= 2
          ? blueprint.freeRoamWaypoints
          : null;
        if (wps) {
          const sIdx = pickFarthestIdx(wps, (pt) => pt, placedPos);
          const nextIdx = (sIdx + 1) % wps.length;
          const cop1 = spawnCop({ blueprint }, `cop_1`, validSw[0] ? validSw[0].id : 0, false, {
            role: "free_roam",
            roamWaypoints: wps,
            roamIndex: nextIdx,
            spawnPos: wps[sIdx]
          });
          cops.push(cop1);
          placedPos.push({ x: cop1.x, y: cop1.y });
        } else {
          const sIdx = pickFarthestIdx(validSw, (n) => n, placedPos);
          const cop1 = spawnCop({ blueprint }, `cop_1`, validSw[sIdx].id, false, { role: "free_roam" });
          cops.push(cop1);
          placedPos.push({ x: cop1.x, y: cop1.y });
        }
      }

      // 3) Building-circuit cops (all remaining foot cops)
      const circuits = blueprint.buildingCircuits || [];
      for (let i = 2; i < footCopCount; i++) {
        const circ = circuits[i - 2];
        if (circ && circ.routeNodes && circ.routeNodes.length >= 2) {
          const rNodes = circ.routeNodes;
          const sIdx = pickFarthestIdx(rNodes, (nid) => swListRaw[nid], placedPos);
          const nextIdx = (sIdx + 1) % rNodes.length;
          const copC = spawnCop({ blueprint }, `cop_${i}`, rNodes[sIdx], false, {
            role: "building_circuit",
            patrolRoute: rNodes,
            routeIndex: nextIdx,
            targetNode: rNodes[nextIdx],
            assignedLotIds: circ.lotIds || []
          });
          cops.push(copC);
          placedPos.push({ x: copC.x, y: copC.y });
        } else {
          const sIdx = pickFarthestIdx(validSw, (n) => n, placedPos);
          const copC = spawnCop({ blueprint }, `cop_${i}`, validSw[sIdx].id, false, {
            role: "building_circuit"
          });
          cops.push(copC);
          placedPos.push({ x: copC.x, y: copC.y });
        }
      }

      // 4) Police patrol cruisers (replacing foot cops, keeping total force at startingCount)
      const baseWalk = cruiserCfg.basePlayerWalkSpeed || 185;
      const initialPatrolSpd = baseWalk * (cruiserCfg.patrolSpeedMul != null ? cruiserCfg.patrolSpeedMul : 1.0);
      for (let i = 0; i < desiredCruisers; i++) {
        const cs = cruiserSpawns[i];
        cruisers.push({
          id: `cruiser_${i}`,
          variantIdx: i,
          x: cs.x,
          y: cs.y,
          angle: cs.angle,
          vx: Math.cos(cs.angle) * initialPatrolSpd * 0.5,
          vy: Math.sin(cs.angle) * initialPatrolSpd * 0.5,
          speed: initialPatrolSpd * 0.5,
          targetSpeed: initialPatrolSpd,
          braking: false,
          wheelSpin: 0,
          steerAngle: 0,
          length: cruiserCfg.length || 144,
          width: cruiserCfg.width || 62,
          edgeId: cs.edgeId,
          edgeS: cs.s,
          lateralOffset: 0,
          targetLateralOffset: 0,
          state: "patrol", // "patrol" | "responding" | "pulling_over" | "parked_alert"
          routeEdgeIds: [],
          routeIndex: 0,
          targetEdgeId: -1,
          targetEdgeS: 0,
          incidentX: 0,
          incidentY: 0,
          incidentReason: null,
          lightbarActive: false,
          sirenActive: false,
          sirenExitTimer: 0,
          lightbarPhase: i * 1.7,
          officerOut: false,
          officerCopId: null,
          officerDead: false,
          blockTimer: 0,
          waitTimer: 0,
          rngState: ((i + 1) * 2654435761) >>> 0
        });
      }
    } else {
      players[0].angle = Math.PI / 2;
    }

    // Precompute street-scanning hotspots (intersections, alley mouths, indoor storefronts)
    const scanHotspots = [];
    if (!blueprint.isHideout) {
      for (const pn of blueprint.patrolNodes || []) {
        if (pn.kind === "road") scanHotspots.push({ x: pn.x, y: pn.y });
      }
      for (const al of blueprint.alleyLinks || []) {
        scanHotspots.push({ x: al.x1, y: al.y1 });
        scanHotspots.push({ x: al.x2, y: al.y2 });
      }
      for (const lot of blueprint.lots || []) {
        if (!lot.isIndoor) continue;
        for (const d of lot.doors || []) {
          scanHotspots.push({ x: d.x, y: d.y });
        }
      }
    }

    const preRevealRooms = Boolean(blueprint.isDebug || blueprint.isHideout);
    for (let i = 0; i < (blueprint.walls || []).length; i++) {
      if (blueprint.walls[i].kind === "window") blueprint.walls[i].broken = false;
    }
    const searchables = (blueprint.searchables || []).map((s) => ({
      ...s,
      floor: s.floor || 0,
      baseY: s.baseY != null ? s.baseY : null,
      searched: false
    }));
    const safes = (blueprint.safes || []).map((s) => ({
      ...s,
      floor: s.floor || 0,
      baseY: s.baseY != null ? s.baseY : null,
      unlocked: false,
      openAnim: 0
    }));
    const vendingMachines = (blueprint.vendingMachines || []).map((vm) => ({
      ...vm,
      floor: vm.floor || 0,
      looted: false
    }));
    const elevators = (blueprint.elevators || []).map((el) => ({
      ...el,
      currentFloor: 0,
      targetFloor: 0,
      z: (el.stopYs && el.stopYs[0]) != null ? el.stopYs[0] : 4,
      state: "idle", // "idle" | "closing" | "moving"
      doorOpen: 1,
      doorTimer: 0,
      riderCopIds: []
    }));
    const initialAtmosphere = createAtmosphereState(blueprint.seed, atmoRng);
    const roamingCivs = blueprint.isHideout ? [] : createRoamingCivilians(blueprint, initialAtmosphere, cops);

    const state = {
      mode: "playing", // "playing" | "extracted" | "busted"
      blueprint,
      sidewalkAdj: createSidewalkAdjacency(blueprint),
      nav: blueprint.isHideout ? null : buildNavGrid(blueprint),
      alarmedVaultRooms: new Set(),
      time: 0,
      committedCrime: false, // cops ignore player until a criminal action occurs
      heat: 0,
      heatLevel: 0,
      permanentHeatStars: 0,
      peakHeatLevel: 0,
      spottedThisTick: false,
      evadeTimer: 0,
      players,
      loot,
      searchables,
      safes,
      vendingMachines,
      elevators,
      lastElevatorDing: null,
      deployedLoadout: initialKeyLoadout.slice(),
      cameras,
      securityPanels,
      civilians,
      roamingCivs,
      witnessAlert: {
        active: false,
        civId: null,
        progress: 0,
        remainingSec: 0,
        feedback: null,
        feedbackTimer: 0
      },
      recentCrimeEvent: null,
      lockedDoors,
      cops,
      cruisers,
      nextCopId: footCopCount + desiredCruisers,
      scanHotspots,
      revealedRooms: preRevealRooms
        ? new Set((blueprint.rooms || []).map((r) => r.id))
        : new Set(),
      reconDiscovered: new Set(),
      reconTimer: 0,
      playerZoneTier: "public",
      softBounceUsed: false,
      softBounceGraceTimer: 0,
      softBounceCivId: null,
      softBounceToastTimer: 0,
      lotCheckIns: {},
      roomRevealAlpha: preRevealRooms
        ? Object.fromEntries((blueprint.rooms || []).map((r) => [r.id, 1]))
        : {},
      hideoutItems: blueprint.isHideout
        ? window.TF.config.cloneHideoutItems(save.hideoutItems).map((it) => ({
            ...it,
            hitFlash: 0,
            wobble: 0,
            hitCount: 0
          }))
        : [],
      placement: null,
      hideoutItemsDirty: false,
      shedPlacementResult: null,
      smokeClouds: [],
      noiseRings: [],
      tracers: [],
      glassShards: [],
      popups: [],
      events: [], // consumed by main/audio each frame
      prompt: null,
      result: null,
      atmosphere: initialAtmosphere
    };
    updateRoomVisibility(state, players[0], 1);
    return state;
  }

  function updateRoomVisibility(state, p, dt) {
    const bp = state.blueprint;
    if (bp && bp.isDebug) return;
    const rooms = bp.rooms || [];
    if (!rooms.length || !state.revealedRooms) return;
    const nearRange = 215;
    const lookRange = 370;

    for (let i = 0; i < rooms.length; i++) {
      const room = rooms[i];
      if (state.revealedRooms.has(room.id)) {
        state.roomRevealAlpha[room.id] = Math.min(1, (state.roomRevealAlpha[room.id] || 0) + dt * 3.8);
        continue;
      }

      const cx = clamp(p.x, room.x, room.x + room.w);
      const cy = clamp(p.y, room.y, room.y + room.h);
      const dRect = dist(p.x, p.y, cx, cy);
      if (dRect === 0) {
        state.revealedRooms.add(room.id);
        state.roomRevealAlpha[room.id] = Math.max(state.roomRevealAlpha[room.id] || 0, 0.02);
        continue;
      }
      if (dRect > lookRange) continue;

      const probes = room.probes || [];
      for (let j = 0; j < probes.length; j++) {
        const pr = probes[j];
        const d = dist(p.x, p.y, pr.x, pr.y);
        if (d > lookRange) continue;
        if (d > nearRange) {
          const ang = Math.atan2(pr.y - p.y, pr.x - p.x);
          if (Math.abs(angleDiff(p.angle, ang)) > 1.22) continue;
        }
        if (hasLineOfSight(p.x, p.y, pr.x, pr.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
          state.revealedRooms.add(room.id);
          state.roomRevealAlpha[room.id] = 0.02;
          break;
        }
      }
    }
  }

  function addPopup(state, x, y, text, color = "#fff") {
    state.popups.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
  }

  function rectGap(a, b) {
    const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
    const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
    return Math.hypot(dx, dy);
  }

  function findVaultRoomAt(bp, x, y, floor = 0) {
    const ef = floor || 0;
    for (const room of bp.rooms || []) {
      if (room.kind === "vault" && (room.floor || 0) === ef && pointInRect(x, y, room)) return room;
    }
    return null;
  }

  function isLockedDoorBreachable(state, door) {
    if (!door || !door.locked) return false;
    if (!state.alarmedVaultRooms || state.alarmedVaultRooms.size === 0) return false;
    const ids = door.vaultRoomIds || [];
    for (let i = 0; i < ids.length; i++) {
      if (state.alarmedVaultRooms.has(ids[i])) return true;
    }
    return false;
  }

  function buildNavGrid(bp) {
    const cell = 20;
    const cols = Math.ceil(bp.world.width / cell);
    const rows = Math.ceil(bp.world.height / cell);
    const size = cols * rows;
    const solid = new Uint8Array(size);
    const doorGrid = new Int16Array(size);
    doorGrid.fill(-1);
    const doorSnap = new Map();
    const inflate = 15;

    // Mark outer world border margin as solid
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * cell;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * cell;
        if (cx < 14 || cy < 14 || cx > bp.world.width - 14 || cy > bp.world.height - 14) {
          solid[r * cols + c] = 1;
        }
      }
    }

    // Mark all solid walls expanded by cop clearance radius (respecting per-wall navBlock & navInflate)
    for (let i = 0; i < bp.walls.length; i++) {
      const w = bp.walls[i];
      if (w.navBlock === false) continue;
      const wallInflate = w.navInflate != null ? w.navInflate : inflate;
      const c0 = clamp(Math.floor((w.x - wallInflate) / cell), 0, cols - 1);
      const c1 = clamp(Math.floor((w.x + w.w + wallInflate) / cell), 0, cols - 1);
      const r0 = clamp(Math.floor((w.y - wallInflate) / cell), 0, rows - 1);
      const r1 = clamp(Math.floor((w.y + w.h + wallInflate) / cell), 0, rows - 1);
      if (w.shape === "diagonal") {
        const maxD = (w.thickness || 20) * 0.5 + wallInflate;
        for (let r = r0; r <= r1; r++) {
          const wy = (r + 0.5) * cell;
          for (let c = c0; c <= c1; c++) {
            const wx = (c + 0.5) * cell;
            if (pointToSegmentDist(wx, wy, w.x1, w.y1, w.x2, w.y2).d <= maxD) {
              solid[r * cols + c] = 1;
            }
          }
        }
        continue;
      }
      for (let r = r0; r <= r1; r++) {
        const wy = (r + 0.5) * cell;
        if (wy < w.y - wallInflate || wy > w.y + w.h + wallInflate) continue;
        for (let c = c0; c <= c1; c++) {
          const wx = (c + 0.5) * cell;
          if (wx < w.x - wallInflate || wx > w.x + w.w + wallInflate) continue;
          solid[r * cols + c] = 1;
        }
      }
    }

    // Mark external fire-escape footprints (padded by 6u) so roaming civs route cleanly around them
    if (bp.fireEscapes && bp.fireEscapes.length) {
      for (let i = 0; i < bp.fireEscapes.length; i++) {
        const fe = bp.fireEscapes[i];
        const pad = 6;
        const c0 = clamp(Math.floor((fe.x - pad) / cell), 0, cols - 1);
        const c1 = clamp(Math.floor((fe.x + fe.w + pad) / cell), 0, cols - 1);
        const r0 = clamp(Math.floor((fe.y - pad) / cell), 0, rows - 1);
        const r1 = clamp(Math.floor((fe.y + fe.h + pad) / cell), 0, rows - 1);
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            solid[r * cols + c] = 1;
          }
        }
      }
    }

    const carveDoorway = (cx, cy, isHorizontalWall, doorIdx, doorRect) => {
      if (isHorizontalWall) {
        const col = clamp(Math.floor(cx / cell), 0, cols - 1);
        const r0 = clamp(Math.floor((cy - 24) / cell), 0, rows - 1);
        const r1 = clamp(Math.floor((cy + 24) / cell), 0, rows - 1);
        for (let r = r0; r <= r1; r++) {
          const idx = r * cols + col;
          solid[idx] = 0;
          doorSnap.set(idx, { x: cx, y: (r + 0.5) * cell });
        }
      } else {
        const row = clamp(Math.floor(cy / cell), 0, rows - 1);
        const c0 = clamp(Math.floor((cx - 24) / cell), 0, cols - 1);
        const c1 = clamp(Math.floor((cx + 24) / cell), 0, cols - 1);
        for (let c = c0; c <= c1; c++) {
          const idx = row * cols + c;
          solid[idx] = 0;
          doorSnap.set(idx, { x: (c + 0.5) * cell, y: cy });
        }
      }

      if (doorIdx >= 0 && doorRect) {
        const padX = isHorizontalWall ? 10 : 6;
        const padY = isHorizontalWall ? 6 : 10;
        const c0 = clamp(Math.floor((doorRect.x - padX) / cell), 0, cols - 1);
        const c1 = clamp(Math.floor((doorRect.x + doorRect.w + padX) / cell), 0, cols - 1);
        const r0 = clamp(Math.floor((doorRect.y - padY) / cell), 0, rows - 1);
        const r1 = clamp(Math.floor((doorRect.y + doorRect.h + padY) / cell), 0, rows - 1);
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const idx = r * cols + c;
            if (solid[idx] === 0) doorGrid[idx] = doorIdx;
          }
        }
      }
    };

    const wt = (bp.world && bp.world.wallThickness) || 16;

    // 1. Perimeter building entrances
    for (const lot of bp.lots || []) {
      for (const d of lot.doors || []) {
        let cx = d.x;
        let cy = d.y;
        let horiz = true;
        if (d.side === "N") { cy = d.y + wt / 2; horiz = true; }
        else if (d.side === "S") { cy = d.y - wt / 2; horiz = true; }
        else if (d.side === "W") { cx = d.x + wt / 2; horiz = false; }
        else if (d.side === "E") { cx = d.x - wt / 2; horiz = false; }
        carveDoorway(cx, cy, horiz, -1, null);
      }
    }

    // 2. Interior unlocked doorways
    for (const d of bp.interiorDoors || []) {
      if (d.orientation === "v") {
        carveDoorway(d.x + wt / 2, d.y, false, -1, null);
      } else {
        carveDoorway(d.x, d.y + wt / 2, true, -1, null);
      }
    }

    // 3. Locked doors (tagged with doorGrid index so A* respects vault-alarm gating)
    for (let i = 0; i < (bp.lockedDoors || []).length; i++) {
      const d = bp.lockedDoors[i];
      carveDoorway(d.x + d.w / 2, d.y + d.h / 2, d.orientation !== "v", i, d);
    }

    return {
      cell,
      cols,
      rows,
      solid,
      doorGrid,
      doorSnap,
      gScore: new Float32Array(size),
      parent: new Int32Array(size),
      stamp: new Int32Array(size),
      curStamp: 0
    };
  }

  function carveNavOpening(nav, cx, cy, isHorizontalWall) {
    if (!nav) return;
    const { cell, cols, rows, solid, doorSnap } = nav;
    if (isHorizontalWall) {
      const col = clamp(Math.floor(cx / cell), 0, cols - 1);
      const r0 = clamp(Math.floor((cy - 24) / cell), 0, rows - 1);
      const r1 = clamp(Math.floor((cy + 24) / cell), 0, rows - 1);
      for (let r = r0; r <= r1; r++) {
        const idx = r * cols + col;
        solid[idx] = 0;
        doorSnap.set(idx, { x: cx, y: (r + 0.5) * cell });
      }
    } else {
      const row = clamp(Math.floor(cy / cell), 0, rows - 1);
      const c0 = clamp(Math.floor((cx - 24) / cell), 0, cols - 1);
      const c1 = clamp(Math.floor((cx + 24) / cell), 0, cols - 1);
      for (let c = c0; c <= c1; c++) {
        const idx = row * cols + c;
        solid[idx] = 0;
        doorSnap.set(idx, { x: (c + 0.5) * cell, y: cy });
      }
    }
  }

  function breakWindow(state, win, impactX, impactY, dirX, dirY) {
    if (!win || win.broken) return;
    win.broken = true;
    const cx = win.x + win.w / 2;
    const cy = win.y + win.h / 2;
    const isHorizontal = win.orientation !== "v";
    carveNavOpening(state.nav, cx, cy, isHorizontal);

    emitNoise(state, cx, cy, window.TF.config.TUNING.windowBreakNoiseRadius, true);
    state.recentCrimeEvent = { x: cx, y: cy, time: state.time, kind: "glass" };
    addPopup(state, cx, cy - 16, "GLASS SHATTERED!", "#7dd3fc");
    state.events.push({ type: "window_break" });

    if (!state.glassShards) state.glassShards = [];
    const tints = ["#e0f2fe", "#bae6fd", "#7dd3fc"];
    const shardCount = 22;
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < shardCount; i++) {
      const t = (i + 0.5 + (Math.random() - 0.5) * 0.6) / shardCount;
      const sx = isHorizontal
        ? win.x + 4 + Math.max(0, win.w - 8) * clamp(t, 0, 1)
        : cx + (Math.random() - 0.5) * 6;
      const sy = isHorizontal
        ? cy + (Math.random() - 0.5) * 6
        : win.y + 4 + Math.max(0, win.h - 8) * clamp(t, 0, 1);

      const forward = Math.random() < 0.7;
      const spread = forward ? (Math.random() - 0.5) * 1.45 : Math.PI + (Math.random() - 0.5) * 1.7;
      const ang = baseAngle + spread;
      const speed = forward ? 95 + Math.random() * 190 : 40 + Math.random() * 95;
      const vx = Math.cos(ang) * speed + (sx - impactX) * 0.4;
      const vy = Math.sin(ang) * speed + (sy - impactY) * 0.4;

      const sides = Math.random() < 0.6 ? 3 : 4;
      const baseR = 2.5 + Math.random() * 5.0;
      const pts = [];
      for (let v = 0; v < sides; v++) {
        const va = (v / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const vr = baseR * (0.55 + Math.random() * 0.6);
        pts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }

      pushGlassShard(state, {
        x: sx,
        y: sy,
        vx,
        vy,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        pts,
        alpha: 0.55 + Math.random() * 0.3,
        tint: tints[i % tints.length],
        settleTime: 0.18 + Math.random() * 0.1
      });
    }
  }

  function findNearbyUpperWindow(bp, x, y, maxDist, requireIntact = false) {
    if (!bp || !bp.upperWindows || !bp.upperWindows.length) return null;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < bp.upperWindows.length; i++) {
      const uw = bp.upperWindows[i];
      if (requireIntact && uw.broken) continue;
      const cx = uw.x + uw.w * 0.5;
      const cy = uw.y + uw.h * 0.5;
      const d = dist(x, y, cx, cy);
      if (d <= bestD) {
        bestD = d;
        best = uw;
      }
    }
    return best;
  }

  function isPointInBrokenUpperWindowAperture(bp, x, y, radius, z) {
    if (!bp || !bp.upperWindows || !bp.upperWindows.length) return null;
    for (let i = 0; i < bp.upperWindows.length; i++) {
      const uw = bp.upperWindows[i];
      if (!uw.broken) continue;
      const baseY = uw.baseY != null ? uw.baseY : 96;
      if (z != null && z < baseY - 14) continue;
      const padX = uw.orientation === "h" ? 2 : (radius + 14);
      const padY = uw.orientation === "h" ? (radius + 14) : 2;
      if (x >= uw.x - padX && x <= uw.x + uw.w + padX && y >= uw.y - padY && y <= uw.y + uw.h + padY) {
        return uw;
      }
    }
    return null;
  }

  function breakUpperWindow(state, win, impactX, impactY, dirX, dirY) {
    if (!win || win.broken) return false;
    win.broken = true;
    const cx = win.x + win.w * 0.5;
    const cy = win.y + win.h * 0.5;
    const baseY = win.baseY != null ? win.baseY : 96;
    const isHorizontal = win.orientation !== "v";
    const noiseR = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.upperWindowShatterNoiseRadius) || 360;

    // Cross-floor shatter noise alerts downstairs cops to climb interior stairs or exterior fire escapes
    emitNoise(state, cx, cy, noiseR, true, 1);
    state.recentCrimeEvent = { x: cx, y: cy, time: state.time, kind: "glass" };
    addPopup(state, cx, cy - 16, "WINDOW BREACHED!", "#7dd3fc");
    state.events.push({ type: "window_break" });

    if (!state.glassShards) state.glassShards = [];
    const tints = ["#e0f2fe", "#bae6fd", "#7dd3fc"];
    const shardCount = 20;
    const baseAngle = Math.atan2(dirY || 0, dirX || 1);
    for (let i = 0; i < shardCount; i++) {
      const t = (i + 0.5 + (Math.random() - 0.5) * 0.6) / shardCount;
      const sx = isHorizontal
        ? win.x + 4 + Math.max(0, win.w - 8) * clamp(t, 0, 1)
        : cx + (Math.random() - 0.5) * 6;
      const sy = isHorizontal
        ? cy + (Math.random() - 0.5) * 6
        : win.y + 4 + Math.max(0, win.h - 8) * clamp(t, 0, 1);
      const forward = Math.random() < 0.65;
      const spread = forward ? (Math.random() - 0.5) * 1.45 : Math.PI + (Math.random() - 0.5) * 1.6;
      const ang = baseAngle + spread;
      const speed = forward ? 90 + Math.random() * 175 : 35 + Math.random() * 85;
      const vx = Math.cos(ang) * speed + (sx - (impactX != null ? impactX : cx)) * 0.35;
      const vy = Math.sin(ang) * speed + (sy - (impactY != null ? impactY : cy)) * 0.35;
      const sides = Math.random() < 0.6 ? 3 : 4;
      const baseR = 2.4 + Math.random() * 4.6;
      const pts = [];
      for (let v = 0; v < sides; v++) {
        const va = (v / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const vr = baseR * (0.55 + Math.random() * 0.6);
        pts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }
      pushGlassShard(state, {
        x: sx,
        y: sy,
        baseY,
        floor: 1,
        vx,
        vy,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        pts,
        alpha: 0.55 + Math.random() * 0.3,
        tint: tints[i % tints.length],
        settleTime: 0.18 + Math.random() * 0.1
      });
    }
    return true;
  }

  function hasClearWalkLine(state, ax, ay, bx, by, clearance) {
    const bp = state.blueprint;
    const d = dist(ax, ay, bx, by);
    if (d < 1) return true;
    const dx = (bx - ax) / d;
    const dy = (by - ay) / d;
    const clr = clearance != null ? clearance : 15;
    const px = -dy * clr;
    const py = dx * clr;
    const offsets = [0, 1, -1];
    const walls = bp.walls;
    const lockedDoors = state.lockedDoors;
    const wg = getRectGrid(walls);
    const hasDoors = lockedDoors && lockedDoors.length > 0;
    const dg = hasDoors ? getRectGrid(lockedDoors) : null;
    const pads = hasDoors ? getPaddedRects(lockedDoors) : null;

    for (let k = 0; k < offsets.length; k++) {
      const ox = ax + px * offsets[k];
      const oy = ay + py * offsets[k];
      const wc = queryRayCells(wg, ox, oy, dx, dy, d);
      for (let i = 0; i < wc.length; i++) {
        const w = walls[wc[i]];
        if (w.kind === "window" && w.broken) continue;
        if (rayRectIntersect(ox, oy, dx, dy, d, w) !== null) return false;
      }
      if (hasDoors) {
        const dc = queryRayCells(dg, ox, oy, dx, dy, d);
        for (let i = 0; i < dc.length; i++) {
          const di = dc[i];
          if (!lockedDoors[di].locked) continue;
          if (rayRectIntersect(ox, oy, dx, dy, d, pads[di]) !== null) return false;
        }
      }
    }
    return true;
  }

  function navCellPassable(nav, state, idx, allowVaultBreach) {
    if (nav.solid[idx] !== 0) return 0; // 0 = blocked
    const di = nav.doorGrid[idx];
    if (di < 0) return 1; // 1 = open
    const door = state.lockedDoors[di];
    if (!door || !door.locked) return 1;
    if (allowVaultBreach && isLockedDoorBreachable(state, door)) return 2; // 2 = breachable vault door
    return 0;
  }

  function findNearestWalkableCell(nav, state, x, y, allowVaultBreach, maxR = 4) {
    const cx0 = clamp(Math.floor(x / nav.cell), 0, nav.cols - 1);
    const cy0 = clamp(Math.floor(y / nav.cell), 0, nav.rows - 1);
    const startIdx = cy0 * nav.cols + cx0;
    if (navCellPassable(nav, state, startIdx, allowVaultBreach) > 0) return startIdx;

    let bestIdx = -1;
    let bestD2 = Infinity;
    for (let rad = 1; rad <= maxR; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        const r = cy0 + dy;
        if (r < 0 || r >= nav.rows) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const c = cx0 + dx;
          if (c < 0 || c >= nav.cols) continue;
          const idx = r * nav.cols + c;
          if (navCellPassable(nav, state, idx, allowVaultBreach) === 0) continue;
          const wx = (c + 0.5) * nav.cell;
          const wy = (r + 0.5) * nav.cell;
          const d2 = (wx - x) * (wx - x) + (wy - y) * (wy - y);
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
          }
        }
      }
      if (bestIdx >= 0) return bestIdx;
    }
    return -1;
  }

  function findNearestWalkableInRect(nav, state, cx, cy, rect, allowVaultBreach, maxR = 6) {
    const cx0 = clamp(Math.floor(cx / nav.cell), 0, nav.cols - 1);
    const cy0 = clamp(Math.floor(cy / nav.cell), 0, nav.rows - 1);
    const bp = state.blueprint;

    for (let rad = 0; rad <= maxR; rad++) {
      let best = null;
      let bestD2 = Infinity;
      for (let dy = -rad; dy <= rad; dy++) {
        const r = cy0 + dy;
        if (r < 0 || r >= nav.rows) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad > 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const c = cx0 + dx;
          if (c < 0 || c >= nav.cols) continue;
          const idx = r * nav.cols + c;
          if (navCellPassable(nav, state, idx, allowVaultBreach) === 0) continue;
          const wx = (c + 0.5) * nav.cell;
          const wy = (r + 0.5) * nav.cell;
          if (!pointInRect(wx, wy, rect)) continue;
          if (!allowVaultBreach) {
            const vr = findVaultRoomAt(bp, wx, wy);
            if (vr && !(state.alarmedVaultRooms && state.alarmedVaultRooms.has(vr.id))) continue;
          }
          const d2 = (wx - cx) * (wx - cx) + (wy - cy) * (wy - cy);
          if (d2 < bestD2) {
            bestD2 = d2;
            best = { x: wx, y: wy };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  // Cheap walkability test on the nav grid (cells already encode wall clearance + locked-door gating).
  // Samples the segment every 6px at center and ±8px perpendicular offsets.
  function navLineClear(nav, state, ax, ay, bx, by, allowVaultBreach) {
    const d = Math.hypot(bx - ax, by - ay);
    if (d < 1) return true;
    const ux = (bx - ax) / d;
    const uy = (by - ay) / d;
    const px = -uy * 8;
    const py = ux * 8;
    const steps = Math.ceil(d / 6);
    const { cell, cols, rows } = nav;
    for (let k = -1; k <= 1; k++) {
      const ox = ax + px * k;
      const oy = ay + py * k;
      for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * d;
        const c = Math.floor((ox + ux * t) / cell);
        const r = Math.floor((oy + uy * t) / cell);
        if (c < 0 || r < 0 || c >= cols || r >= rows) return false;
        if (navCellPassable(nav, state, r * cols + c, allowVaultBreach) === 0) return false;
      }
    }
    return true;
  }

  function findPathOnNav(state, startX, startY, goalX, goalY, allowVaultBreach) {
    const nav = state.nav;
    if (!nav) return null;
    const startIdx = findNearestWalkableCell(nav, state, startX, startY, allowVaultBreach, 4);
    const goalIdx = findNearestWalkableCell(nav, state, goalX, goalY, allowVaultBreach, 4);
    if (startIdx < 0 || goalIdx < 0) return null;
    if (startIdx === goalIdx) return [{ x: goalX, y: goalY }];

    const cols = nav.cols;
    const rows = nav.rows;
    const gCol = goalIdx % cols;
    const gRow = (goalIdx / cols) | 0;

    nav.curStamp += 1;
    const stampVal = nav.curStamp;
    if (stampVal >= 0x7ffffff0) {
      nav.stamp.fill(0);
      nav.curStamp = 1;
    }
    const s = nav.curStamp;
    const gScore = nav.gScore;
    const parent = nav.parent;
    const stamp = nav.stamp;

    // Minimal binary min-heap storing packed [f, idx] via parallel arrays
    const heapF = [0];
    const heapI = [startIdx];
    const pushHeap = (f, idx) => {
      let i = heapF.length;
      heapF.push(f);
      heapI.push(idx);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapF[i] = heapF[p];
        heapI[i] = heapI[p];
        i = p;
      }
      heapF[i] = f;
      heapI[i] = idx;
    };
    const popHeap = () => {
      const top = heapI[0];
      const lastF = heapF.pop();
      const lastI = heapI.pop();
      const len = heapF.length;
      if (len > 0) {
        let i = 0;
        while (true) {
          let l = (i << 1) + 1;
          if (l >= len) break;
          let r = l + 1;
          let small = r < len && heapF[r] < heapF[l] ? r : l;
          if (lastF <= heapF[small]) break;
          heapF[i] = heapF[small];
          heapI[i] = heapI[small];
          i = small;
        }
        heapF[i] = lastF;
        heapI[i] = lastI;
      }
      return top;
    };

    stamp[startIdx] = s;
    gScore[startIdx] = 0;
    parent[startIdx] = -1;

    const dirs = [
      [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
      [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]
    ];

    let found = false;
    let expansions = 0;
    // Scale search budget with nav grid size so cross-city paths on larger maps (6x6+) don't fail
    const maxExpansions = Math.min(20000, Math.max(4500, Math.round(cols * rows * 0.4)));

    while (heapF.length > 0 && expansions < maxExpansions) {
      const cur = popHeap();
      if (cur === goalIdx) {
        found = true;
        break;
      }
      expansions++;
      const curG = gScore[cur];
      const c = cur % cols;
      const r = (cur / cols) | 0;

      for (let k = 0; k < 8; k++) {
        const dc = dirs[k][0];
        const dr = dirs[k][1];
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        const pass = navCellPassable(nav, state, nIdx, allowVaultBreach);
        if (pass === 0) continue;
        if (dc !== 0 && dr !== 0) {
          if (navCellPassable(nav, state, r * cols + nc, allowVaultBreach) === 0) continue;
          if (navCellPassable(nav, state, nr * cols + c, allowVaultBreach) === 0) continue;
        }

        const stepCost = dirs[k][2] + (pass === 2 ? 30 : 0);
        const ng = curG + stepCost;
        if (stamp[nIdx] !== s || ng < gScore[nIdx]) {
          stamp[nIdx] = s;
          gScore[nIdx] = ng;
          parent[nIdx] = cur;
          const ac = Math.abs(gCol - nc);
          const ar = Math.abs(gRow - nr);
          const h = 10 * (ac + ar) + (14 - 20) * Math.min(ac, ar);
          pushHeap(ng + h, nIdx);
        }
      }
    }

    if (!found) return null;

    // Reconstruct raw cell waypoints (snapped to doorway centerlines)
    const raw = [];
    let cur = goalIdx;
    while (cur !== -1) {
      const snap = nav.doorSnap.get(cur);
      const isDoor = !!snap || nav.doorGrid[cur] >= 0;
      if (snap) {
        raw.push({ x: snap.x, y: snap.y, isDoor });
      } else {
        const c = cur % cols;
        const r = (cur / cols) | 0;
        raw.push({ x: (c + 0.5) * nav.cell, y: (r + 0.5) * nav.cell, isDoor });
      }
      cur = parent[cur];
    }
    raw.reverse();

    // Simplify consecutive non-door waypoints while keeping every doorway waypoint intact
    const out = [];
    if (raw.length > 0) {
      let anchor = raw[0];
      let i = 1;
      while (i < raw.length) {
        const pt = raw[i];
        if (pt.isDoor) {
          out.push({ x: pt.x, y: pt.y });
          anchor = pt;
          i++;
          continue;
        }
        let farthest = i;
        for (let j = i + 1; j < raw.length && j <= i + 40; j++) {
          if (raw[j].isDoor) break;
          if (navLineClear(nav, state, anchor.x, anchor.y, raw[j].x, raw[j].y, allowVaultBreach)) {
            farthest = j;
          } else {
            break;
          }
        }
        out.push({ x: raw[farthest].x, y: raw[farthest].y });
        anchor = raw[farthest];
        i = farthest + 1;
      }
    }

    const last = out[out.length - 1];
    if (!last || (dist(last.x, last.y, goalX, goalY) > 6 && hasClearWalkLine(state, last.x, last.y, goalX, goalY))) {
      out.push({ x: goalX, y: goalY });
    }
    return out;
  }

  function findNearestUnlockedEntrance(state, targetX, targetY, copX, copY) {
    const bp = state.blueprint;
    const wt = (bp.world && bp.world.wallThickness) || 16;
    let targetLot = null;
    for (const lot of bp.lots || []) {
      const parts = lot.buildingParts && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.buildingRect, lot.extraRect].filter(Boolean);
      if (parts.some((r) => pointInRect(targetX, targetY, r))) {
        targetLot = lot;
        break;
      }
    }
    if (!targetLot) {
      for (const lot of bp.lots || []) {
        const sRects = Array.isArray(lot.sidewalkRects) && lot.sidewalkRects.length
          ? lot.sidewalkRects
          : (lot.rect ? [lot.rect] : []);
        if (lot.doors && lot.doors.length && sRects.some((r) => pointInRect(targetX, targetY, r))) {
          targetLot = lot;
          break;
        }
      }
    }
    if (!targetLot || !targetLot.doors || !targetLot.doors.length) return null;

    let best = null;
    let bestD = Infinity;
    for (const d of targetLot.doors) {
      let cx = d.x;
      let cy = d.y;
      let inX = cx;
      let inY = cy;
      if (d.side === "N") { cy = d.y + wt / 2; inY = d.y + wt + 22; }
      else if (d.side === "S") { cy = d.y - wt / 2; inY = d.y - wt - 22; }
      else if (d.side === "W") { cx = d.x + wt / 2; inX = d.x + wt + 22; }
      else if (d.side === "E") { cx = d.x - wt / 2; inX = d.x - wt - 22; }

      let isLocked = false;
      for (const ld of state.lockedDoors || []) {
        if (!ld.locked) continue;
        if (
          cx >= ld.x - 10 && cx <= ld.x + ld.w + 10 &&
          cy >= ld.y - 10 && cy <= ld.y + ld.h + 10
        ) {
          isLocked = true;
          break;
        }
      }
      if (isLocked) continue;

      const dd = dist(copX, copY, cx, cy);
      if (dd < bestD) {
        bestD = dd;
        best = { x: inX, y: inY };
      }
    }
    return best;
  }

  function resolveAlertTarget(state, x, y) {
    const bp = state.blueprint;

    // 1. Alarmed vault room priority (preserves vault-alarm door breaching)
    const vr = findVaultRoomAt(bp, x, y);
    if (vr && state.alarmedVaultRooms && state.alarmedVaultRooms.has(vr.id)) {
      const vx = vr.x + vr.w / 2;
      const vy = vr.y + vr.h / 2;
      if (state.nav) {
        return findNearestWalkableInRect(state.nav, state, vx, vy, vr, true, 4) || { x, y };
      }
      return { x: vx, y: vy };
    }

    // 2. Indoor building alert -> go to the middle of that location
    let targetLot = null;
    let targetRect = null;
    for (const lot of bp.lots || []) {
      const parts = lot.buildingParts && lot.buildingParts.length
        ? lot.buildingParts
        : [lot.extraRect, lot.buildingRect].filter(Boolean);
      const hitPart = parts.find((r) => pointInRect(x, y, r));
      if (hitPart) {
        targetLot = lot;
        targetRect = hitPart;
        break;
      }
    }

    if (targetRect) {
      let candX = targetRect.x + targetRect.w / 2;
      let candY = targetRect.y + targetRect.h / 2;
      const vrMid = findVaultRoomAt(bp, candX, candY);
      if (vrMid && !(state.alarmedVaultRooms && state.alarmedVaultRooms.has(vrMid.id))) {
        let bestRoom = null;
        let bestContainsAlert = false;
        let bestArea = -1;
        for (const room of bp.rooms || []) {
          if (room.lotId !== targetLot.id || room.kind === "vault") continue;
          const rx = room.x + room.w / 2;
          const ry = room.y + room.h / 2;
          if (!pointInRect(rx, ry, targetRect)) continue;
          const containsAlert = pointInRect(x, y, room);
          const area = room.w * room.h;
          if (
            (containsAlert && !bestContainsAlert) ||
            (containsAlert === bestContainsAlert && area > bestArea)
          ) {
            bestContainsAlert = containsAlert;
            bestArea = area;
            bestRoom = room;
          }
        }
        if (bestRoom) {
          candX = bestRoom.x + bestRoom.w / 2;
          candY = bestRoom.y + bestRoom.h / 2;
        }
      }

      if (state.nav) {
        const walkable = findNearestWalkableInRect(state.nav, state, candX, candY, targetRect, false, 6);
        if (walkable) return walkable;
        return findNearestUnlockedEntrance(state, candX, candY, candX, candY) || { x, y };
      }
      return { x: candX, y: candY };
    }

    // 3. Outdoor / street alert
    if (state.nav) {
      const cx0 = clamp(Math.floor(x / state.nav.cell), 0, state.nav.cols - 1);
      const cy0 = clamp(Math.floor(y / state.nav.cell), 0, state.nav.rows - 1);
      if (navCellPassable(state.nav, state, cy0 * state.nav.cols + cx0, false) === 0) {
        const idx = findNearestWalkableCell(state.nav, state, x, y, false, 4);
        if (idx >= 0) {
          return {
            x: ((idx % state.nav.cols) + 0.5) * state.nav.cell,
            y: (((idx / state.nav.cols) | 0) + 0.5) * state.nav.cell
          };
        }
      }
    }
    return { x, y };
  }

  function setCopInvestigate(state, cop, x, y, searchTimer = 14.0, useLocationCenter = true, targetFloor = 0) {
    const target = useLocationCenter ? resolveAlertTarget(state, x, y) : { x, y };
    if (cop.state !== "investigate" || dist(cop.lastSeenX, cop.lastSeenY, target.x, target.y) > 24 || (cop.lastSeenFloor || 0) !== (targetFloor || 0)) {
      cop.pathTimer = 0;
    }
    cop.state = "investigate";
    cop.lastSeenX = target.x;
    cop.lastSeenY = target.y;
    cop.lastSeenFloor = targetFloor || 0;
    cop.searchTimer = Math.max(cop.searchTimer || 0, searchTimer);
  }

  function dispatchNearestCop(state, x, y, radiusThreshold = 425, searchTimer = 18.0) {
    let hasResponder = false;
    for (const cop of state.cops) {
      if (cop.dead) continue;
      if (dist(cop.x, cop.y, x, y) <= radiusThreshold) {
        hasResponder = true;
        break;
      }
    }
    if (hasResponder) return null;
    let nearest = null;
    let bestD = Infinity;
    for (const cop of state.cops) {
      if (cop.dead || cop.state === "chase") continue;
      const d = dist(cop.x, cop.y, x, y);
      if (d < bestD) {
        bestD = d;
        nearest = cop;
      }
    }
    if (nearest) {
      setCopInvestigate(state, nearest, x, y, searchTimer, true);
    }
    return nearest;
  }

  function triggerVaultAlarm(state, vaultRoom, x, y) {
    if (vaultRoom && state.alarmedVaultRooms) {
      state.alarmedVaultRooms.add(vaultRoom.id);
    }
    addHeat(state, 20, x, y);
    emitNoise(state, x, y, 420, true);
    dispatchNearestCop(state, x, y, 465, 18.0);
    dispatchNearestCruiser(state, x, y, "vault_alarm");
    addPopup(state, x, y - 30, "VAULT ALARM!", "#ef4444");
    state.events.push({ type: "alert" });
  }

  function triggerDoorAlarm(state, door, x, y) {
    addHeat(state, 16, x, y);
    if (door && door.vaultRoomIds && state.alarmedVaultRooms) {
      for (const vid of door.vaultRoomIds) {
        state.alarmedVaultRooms.add(vid);
      }
    }
    emitNoise(state, x, y, 420, true);
    dispatchNearestCop(state, x, y, 465, 18.0);
    dispatchNearestCruiser(state, x, y, "door_alarm");
    addPopup(state, x, y - 26, "DOOR ALARM!", "#ef4444");
    state.events.push({ type: "alert" });
  }

  function panelCoversPoint(panel, lot, x, y) {
    if (!lot) return true;
    const parts = lot.buildingParts && lot.buildingParts.length
      ? lot.buildingParts
      : [lot.buildingRect, lot.extraRect].filter(Boolean);
    if (parts.length < 2) return true;
    if (panel.structureRect && pointInRect(x, y, panel.structureRect)) return true;
    if (!parts.some((r) => pointInRect(x, y, r))) {
      return true;
    }
    return false;
  }

  function lotHasSecuritySystem(bp, lotId) {
    if (!bp || !lotId) return false;
    if (!bp._lotsById) {
      bp._lotsById = new Map();
      for (const l of bp.lots || []) bp._lotsById.set(l.id, l);
    }
    const lot = bp._lotsById.get(lotId);
    if (!lot) return false;
    if (lot.hasSecuritySystem != null) return Boolean(lot.hasSecuritySystem);
    const resolveArch = window.TF.config && window.TF.config.resolveArchetype;
    const arch = resolveArch ? resolveArch(lot.type, lot.tier) : null;
    return Boolean(arch && (arch.defaultAlarmed || arch.hasSecurityPanel));
  }

  function isBuildingSecurityDisabled(state, lotId, x, y) {
    const bp = state.blueprint;
    const lot = (bp.lots || []).find((l) => l.id === lotId);
    for (const sp of state.securityPanels || []) {
      if (sp.disabled && sp.lotId === lotId && panelCoversPoint(sp, lot, x, y)) {
        return true;
      }
    }
    return false;
  }

  function disableSecurityPanel(state, panel, unlockDoors = false) {
    panel.disabled = true;
    const bp = state.blueprint;
    const lot = (bp.lots || []).find((l) => l.id === panel.lotId);
    for (const cam of state.cameras || []) {
      if (cam.lotId === panel.lotId && panelCoversPoint(panel, lot, cam.x, cam.y)) {
        cam.disabled = true;
        cam.alertTimer = 0;
      }
    }
    if (state.alarmedVaultRooms) {
      for (const room of bp.rooms || []) {
        if (
          room.kind === "vault" &&
          room.lotId === panel.lotId &&
          panelCoversPoint(panel, lot, room.x + room.w / 2, room.y + room.h / 2)
        ) {
          state.alarmedVaultRooms.delete(room.id);
        }
      }
    }
    if (unlockDoors) {
      let unlockedCount = 0;
      for (const door of state.lockedDoors || []) {
        if (!door.locked || door.lotId !== panel.lotId) continue;
        const dcx = door.x + door.w / 2;
        const dcy = door.y + door.h / 2;
        if (panelCoversPoint(panel, lot, dcx, dcy)) {
          door.locked = false;
          unlockedCount += 1;
        }
      }
      addPopup(
        state,
        panel.x,
        panel.y - 14,
        unlockedCount > 0 ? "ZAPPED! DOORS OPENED!" : "ZAPPED! SECURITY OFF!",
        "#22d3ee"
      );
      if (unlockedCount > 0) {
        state.events.push({ type: "unlock" });
      }
    } else {
      addPopup(state, panel.x, panel.y - 14, "SECURITY DISABLED!", "#34d399");
    }
    state.events.push({ type: "panel_disable" });
  }

  function emitNoise(state, x, y, radius, alertCops = true, noiseFloor = 0) {
    state.noiseRings.push({ x, y, r: 8, maxR: radius, life: 0.55, maxLife: 0.55, floor: noiseFloor || 0 });
    if (!alertCops) return;
    for (const cop of state.cops) {
      if (cop.dead || cop.knockoutTimer > 0) continue;
      if (dist(cop.x, cop.y, x, y) <= radius + 45) {
        if (cop.state !== "chase") {
          setCopInvestigate(state, cop, x, y, 14.0, true, noiseFloor || 0);
        }
      }
    }
  }

  function addHeat(state, amount, alertX, alertY) {
    const { TUNING } = window.TF.config;
    const prevLevel = state.heatLevel;
    const minHeat = minHeatForStars(state.permanentHeatStars);
    state.heat = clamp(state.heat + amount, minHeat, TUNING.heatMax);
    state.heatLevel = Math.max(state.permanentHeatStars || 0, heatLevelFromValue(state.heat));
    state.peakHeatLevel = Math.max(state.peakHeatLevel, state.heatLevel);
    state.evadeTimer = 0;

    if (state.heatLevel > prevLevel) {
      state.events.push({ type: "heat_up", level: state.heatLevel });
      if (alertX !== undefined && alertY !== undefined) {
        addPopup(state, alertX, alertY - 26, `HEAT ${state.heatLevel}!`, "#f87171");
      }
    }
  }

  function calcBagTotals(player, blueprint) {
    let cash = player.cashCollected || 0;
    let hotRaw = 0;
    let hotAtFence = 0;
    let hotCount = 0;

    for (const item of player.bag) {
      if (item.kind === "cash") {
        cash += item.value;
      } else if (item.kind === "hot") {
        hotRaw += item.value;
        hotCount++;
        const demandMult = item.category === blueprint.hotCategory ? 1 + window.TF.config.TUNING.hotCategoryBonus : 1;
        hotAtFence += Math.round(item.value * demandMult * player.stats.fenceMult);
      }
    }

    return { cash, hotRaw, hotAtFence, hotCount };
  }

  function moveEntityWithCollisions(entity, vx, vy, dt, blueprint, lockedDoors) {
    const prevX = entity.x;
    const prevY = entity.y;
    entity.x += vx * dt;
    entity.y += vy * dt;

    const r = entity.radius;
    entity.x = clamp(entity.x, r, blueprint.world.width - r);
    entity.y = clamp(entity.y, r, blueprint.world.height - r);

    const floor = entity.floor || 0;
    const m = r * 2 + 2;
    const canStairs = entity.canUseStairs !== false && !entity.isRoaming;
    const swList = blueprint.stairwells || [];
    const activeSw = (canStairs && entity.activeStairId)
      ? swList.find((s) => s.id === entity.activeStairId) || null
      : null;

    if (!canStairs) {
      // Roaming civilians & non-stair ground actors stay locked to Floor 0 and walk around stairs/fire escapes
      entity.floor = 0;
      entity.elevation = null;
      entity.activeStairId = null;
      entity.stairProgress = 0;
      const walls = blueprint.walls;
      const wc = queryRectCells(getRectGrid(walls), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
      for (let k = 0; k < wc.length; k++) {
        const w = walls[wc[k]];
        if ((w.floor || 0) !== 0 || w.isLintel) continue;
        if (w.kind === "window" && w.broken) continue;
        resolveCircleRect(entity, w);
      }
      if (lockedDoors && lockedDoors.length) {
        const dc = queryRectCells(getRectGrid(lockedDoors), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
        for (let k = 0; k < dc.length; k++) {
          const d = lockedDoors[dc[k]];
          if (d.locked && (d.floor || 0) === 0) resolveCircleRect(entity, d);
        }
      }
      for (let si = 0; si < swList.length; si++) {
        const sw = swList[si];
        resolveCircleRect(entity, sw.fullFootprint || sw);
      }
      return;
    }

    const groundYHere = getSimGroundHeightAt(blueprint, entity.x, entity.y);
    const canPlayerJump = Boolean(entity.canUseStairs !== false && !entity.isRoaming);
    const footGrace = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.jumpFootGrace != null)
      ? window.TF.config.TUNING.jumpFootGrace
      : 6;
    const wasIn2fInterior =
      floor >= 1 &&
      floor <= 4 &&
      !entity.onRoof &&
      (Boolean(activeSw) || Boolean(findContainingFloorSlab(blueprint, prevX, prevY, floor, 2)) || Boolean(findContainingStairwell(blueprint, prevX, prevY, 4, floor)));
    if (wasIn2fInterior && blueprint.upperWalls && blueprint.upperWalls.length) {
      // Constrain upper-floor entities to union of current floor slab, connected stairwells/fire escapes,
      // and broken windows on this floor.
      const inUpper = Boolean(findContainingFloorSlab(blueprint, entity.x, entity.y, floor, 2));
      const inStair = Boolean(findContainingStairwell(blueprint, entity.x, entity.y, 4, floor));
      const vaultWin = (entity.canUseStairs !== false && !entity.isRoaming && floor === 1)
        ? isPointInBrokenUpperWindowAperture(blueprint, entity.x, entity.y, r, entity.z)
        : null;
      if (!inUpper && !inStair && vaultWin) {
        const pastOut =
          (vaultWin.side === "N" && entity.y < vaultWin.y - 2) ||
          (vaultWin.side === "S" && entity.y > vaultWin.y + vaultWin.h + 2) ||
          (vaultWin.side === "W" && entity.x < vaultWin.x - 2) ||
          (vaultWin.side === "E" && entity.x > vaultWin.x + vaultWin.w + 2);
        if (pastOut && !findContainingUpperLot(blueprint, entity.x, entity.y, 0)) {
          entity.floor = 0;
          entity.elevation = entity.z != null ? entity.z : (vaultWin.baseY || 96);
          if (entity.grounded) {
            entity.grounded = false;
            entity.fallStartY = entity.elevation;
          }
        }
      } else if (!inUpper && !inStair && !vaultWin) {
        const tryX = Boolean(findContainingFloorSlab(blueprint, entity.x, prevY, floor, 2)) || Boolean(findContainingStairwell(blueprint, entity.x, prevY, 4, floor));
        const tryY = Boolean(findContainingFloorSlab(blueprint, prevX, entity.y, floor, 2)) || Boolean(findContainingStairwell(blueprint, prevX, entity.y, 4, floor));
        if (tryX && !tryY) entity.y = prevY;
        else if (tryY && !tryX) entity.x = prevX;
        else { entity.x = prevX; entity.y = prevY; }
      }
      if (!activeSw) {
        const uw = blueprint.upperWalls;
        const uwc = queryRectCells(getRectGrid(uw), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
        const upperWinById = blueprint._upperWinById || (blueprint._upperWinById = (() => {
          const mp = new Map();
          for (const uwi of blueprint.upperWindows || []) mp.set(uwi.id, uwi);
          return mp;
        })());
        for (let k = 0; k < uwc.length; k++) {
          const w = uw[uwc[k]];
          if ((w.floor != null ? w.floor : 1) !== floor) continue;
          if (w.isLintel || w.blocksMovement === false) continue;
          if (w.isWindowSill && w.upperWindowId) {
            const winRef = upperWinById.get(w.upperWindowId);
            if (winRef && winRef.broken && (!entity.grounded || (entity.z || 0) >= (winRef.baseY || 96) + 8)) {
              continue;
            }
          }
          resolveCircleRect(entity, w);
        }
        // Guardrail colliders along the non-exit edges of interior stairwell cutouts
        for (let si = 0; si < swList.length; si++) {
          const sw = swList[si];
          const swTo = sw.toFloor != null ? sw.toFloor : 1;
          if (swTo !== floor && (sw.fromFloor || 0) !== floor) continue;
          const uc = sw.upperColliders;
          if (!uc) continue;
          for (let ci = 0; ci < uc.length; ci++) resolveCircleRect(entity, uc[ci]);
        }
      } else {
        const gc = activeSw.groundColliders;
        if (gc) {
          for (let ci = 0; ci < gc.length; ci++) {
            const role = gc[ci].role;
            if (role === "flank_l" || role === "flank_r" || role === "high_end") resolveCircleRect(entity, gc[ci]);
          }
        }
        if (activeSw.kind === "fire_escape" || activeSw.isHeroTowerCore) {
          const uw = blueprint.upperWalls;
          const uwc = queryRectCells(getRectGrid(uw), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
          for (let k = 0; k < uwc.length; k++) {
            const w = uw[uwc[k]];
            const wf = w.floor != null ? w.floor : 1;
            if (activeSw.isHeroTowerCore) {
              if (!w.isShaftWall) continue;
              if (wf !== floor && wf !== (activeSw.fromFloor || 0) && wf !== (activeSw.toFloor != null ? activeSw.toFloor : 1)) continue;
            } else if (wf !== floor) {
              continue;
            }
            if (w.isLintel || w.blocksMovement === false) continue;
            resolveCircleRect(entity, w);
          }
        }
      }
      // Solid props colliding only on the entity's current floor
      const allProps = blueprint.props;
      if (allProps && allProps.length) {
        for (let pi = 0; pi < allProps.length; pi++) {
          const pr = allProps[pi];
          if ((pr.floor || 0) !== floor || pr.blocksMovement === false) continue;
          if (pr.w == null || pr.h == null) continue;
          if (canPlayerJump) {
            const obs = getUpperPropHeightSpec(pr);
            const prBaseY = pr.baseY != null ? pr.baseY : (groundYHere + 92);
            if (obs && obs.heightZ <= 54 && (entity.z || 0) + footGrace >= prBaseY + obs.heightZ) {
              continue;
            }
          }
          resolveCircleRect(entity, pr);
        }
      }
      if (lockedDoors && lockedDoors.length) {
        for (let k = 0; k < lockedDoors.length; k++) {
          const d = lockedDoors[k];
          if (d.locked && (d.floor || 0) === floor) resolveCircleRect(entity, d);
        }
      }
    } else {
      const walls = blueprint.walls;
      const lotWallTopMap = getSimLotWallTopMap(blueprint);
      const wc = queryRectCells(getRectGrid(walls), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
      for (let k = 0; k < wc.length; k++) {
        const w = walls[wc[k]];
        if ((w.floor || 0) !== 0 || w.isLintel) continue;
        if (w.kind === "window" && w.broken) continue;
        if (canPlayerJump) {
          const obs = getObstacleHeightSpec(w);
          if (obs && obs.heightZ <= 54 && (entity.z || 0) + footGrace >= groundYHere + obs.heightZ) continue;
        }
        if (w.kind !== "perimeter") {
          const wTop = (w.lotId != null && lotWallTopMap.get(w.lotId)) || 84;
          if ((entity.z || 0) + footGrace >= wTop) continue;
        }
        resolveCircleRect(entity, w);
      }
      if (lockedDoors && lockedDoors.length && (entity.z || 0) < 84) {
        const dc = queryRectCells(getRectGrid(lockedDoors), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
        for (let k = 0; k < dc.length; k++) {
          const d = lockedDoors[dc[k]];
          if (d.locked && (d.floor || 0) === 0) resolveCircleRect(entity, d);
        }
      }
      if (!activeSw) {
        // Solid flank & back/underside base colliders block wrong-side entry on Floor 0
        for (let si = 0; si < swList.length; si++) {
          const sw = swList[si];
          if ((sw.fromFloor || 0) !== 0) continue;
          if ((entity.z || 0) >= (sw.topY || 96) + 4) continue;
          const gc = sw.groundColliders;
          if (!gc) continue;
          for (let ci = 0; ci < gc.length; ci++) resolveCircleRect(entity, gc[ci]);
        }
      } else {
        const gc = activeSw.groundColliders;
        if (gc) {
          for (let ci = 0; ci < gc.length; ci++) {
            if (gc[ci].role === "flank_l" || gc[ci].role === "flank_r") resolveCircleRect(entity, gc[ci]);
          }
        }
      }
      // Airborne 2F exterior facade blocking when jumping out of a 2F window near an adjacent 2F building
      if ((entity.z || 0) >= 70 && blueprint.upperWalls && blueprint.upperWalls.length) {
        const uw = blueprint.upperWalls;
        const uwc = queryRectCells(getRectGrid(uw), entity.x - m, entity.y - m, entity.x + m, entity.y + m);
        const upperWinById = blueprint._upperWinById || (blueprint._upperWinById = (() => {
          const mp = new Map();
          for (const uwi of blueprint.upperWindows || []) mp.set(uwi.id, uwi);
          return mp;
        })());
        for (let k = 0; k < uwc.length; k++) {
          const w = uw[uwc[k]];
          if (w.isLintel || w.blocksMovement === false) continue;
          if (w.isWindowSill && w.upperWindowId) {
            const winRef = upperWinById.get(w.upperWindowId);
            if (winRef && winRef.broken && (entity.z || 0) >= (winRef.baseY || 96) + 8) continue;
          }
          const wBase = w.baseY != null ? w.baseY : 96;
          const wTop = wBase + (w.height || 92) + 8;
          if ((entity.z || 0) + 48 > wBase && (entity.z || 0) + footGrace < wTop) {
            resolveCircleRect(entity, w);
          }
        }
      }
    }

    // Airborne skyline-filler solid-volume blocking (both Floor 0 & Floor 1+)
    if ((entity.z || 0) >= 70 && blueprint.skylineFillers && blueprint.skylineFillers.length) {
      const ez = entity.z || 0;
      const fillers = blueprint.skylineFillers;
      for (let fi = 0; fi < fillers.length; fi++) {
        const sf = fillers[fi];
        if (ez + 48 > sf.baseY && ez + footGrace < sf.baseY + sf.height) {
          resolveCircleRect(entity, sf);
        }
      }
    }

    // Directional mouth-entry & continuous multi-floor stairwell progression (ZERO outer padding)
    if (swList.length) {
      if (activeSw) {
        const f0 = activeSw.fromFloor || 0;
        const f1 = activeSw.toFloor != null ? activeSw.toFloor : 1;
        const stillIn =
          entity.x >= activeSw.x - 4 && entity.x <= activeSw.x + activeSw.w + 4 &&
          entity.y >= activeSw.y - 4 && entity.y <= activeSw.y + activeSw.h + 4;
        if (stillIn) {
          const t = getStairwellProgress(activeSw, entity.x, entity.y);
          // Multi-tier fire escape handoff: when at top/bottom shared landing and moving onto the next/prev stacked flight, switch seamlessly
          let handedOff = false;
          if (activeSw.isHeroTowerFe && (Math.abs(vx) > 1 || Math.abs(vy) > 1)) {
            const spd = Math.hypot(vx, vy) || 1;
            if (t >= 0.95 && entity._stairEnteredFrom !== "high") {
              const nextSw = swList.find((s) => s.isHeroTowerFe && s.lotId === activeSw.lotId && (s.fromFloor || 0) === f1);
              if (nextSw && nextSw.lowLanding && nextSw.highLanding) {
                const tx = (nextSw.highLanding.x + nextSw.highLanding.w * 0.5) - (nextSw.lowLanding.x + nextSw.lowLanding.w * 0.5);
                const ty = (nextSw.highLanding.y + nextSw.highLanding.h * 0.5) - (nextSw.lowLanding.y + nextSw.lowLanding.h * 0.5);
                const tLen = Math.hypot(tx, ty) || 1;
                if ((vx * tx + vy * ty) / (spd * tLen) > 0.35) {
                  entity.activeStairId = nextSw.id;
                  const nt = getStairwellProgress(nextSw, entity.x, entity.y);
                  entity.stairProgress = nt;
                  entity._stairEnteredFrom = "low";
                  entity.elevation = nextSw.baseY + (nextSw.topY - nextSw.baseY) * nt;
                  entity.floor = f1;
                  handedOff = true;
                }
              }
            } else if (t <= 0.05 && f0 > 0 && entity._stairEnteredFrom !== "low") {
              const prevSw = swList.find((s) => s.isHeroTowerFe && s.lotId === activeSw.lotId && (s.toFloor != null ? s.toFloor : 1) === f0);
              if (prevSw && prevSw.lowLanding && prevSw.highLanding) {
                const tx = (prevSw.lowLanding.x + prevSw.lowLanding.w * 0.5) - (prevSw.highLanding.x + prevSw.highLanding.w * 0.5);
                const ty = (prevSw.lowLanding.y + prevSw.lowLanding.h * 0.5) - (prevSw.highLanding.y + prevSw.highLanding.h * 0.5);
                const tLen = Math.hypot(tx, ty) || 1;
                if ((vx * tx + vy * ty) / (spd * tLen) > 0.35) {
                  entity.activeStairId = prevSw.id;
                  const pt = getStairwellProgress(prevSw, entity.x, entity.y);
                  entity.stairProgress = pt;
                  entity._stairEnteredFrom = "high";
                  entity.elevation = prevSw.baseY + (prevSw.topY - prevSw.baseY) * pt;
                  entity.floor = f0;
                  handedOff = true;
                }
              }
            }
          }
          if (!handedOff && Math.abs(t - (entity.stairProgress || 0)) <= 0.40) {
            entity.stairProgress = t;
            entity.elevation = activeSw.baseY + (activeSw.topY - activeSw.baseY) * t;
            entity.floor = t >= 0.5 ? f1 : f0;
          }
        } else {
          if ((entity.stairProgress || 0) >= 0.65) {
            entity.floor = f1;
            entity.elevation = activeSw.topY;
          } else {
            entity.floor = f0;
            entity.elevation = f0 === 0 ? null : activeSw.baseY;
          }
          entity.activeStairId = null;
          entity.stairProgress = 0;
        }
      } else {
        const efNow = entity.floor || 0;
        const sw = findContainingStairwell(blueprint, entity.x, entity.y, 0, efNow, vx, vy);
        if (sw) {
          const f0 = sw.fromFloor || 0;
          const f1 = sw.toFloor != null ? sw.toFloor : 1;
          const t = getStairwellProgress(sw, entity.x, entity.y);
          if (efNow === f0 && t <= 0.28) {
            entity.activeStairId = sw.id;
            entity.stairProgress = t;
            entity._stairEnteredFrom = "low";
            entity.elevation = sw.baseY + (sw.topY - sw.baseY) * t;
          } else if (efNow === f1 && t >= 0.72) {
            entity.activeStairId = sw.id;
            entity.stairProgress = t;
            entity._stairEnteredFrom = "high";
            entity.elevation = sw.baseY + (sw.topY - sw.baseY) * t;
          }
        } else if (efNow >= 1 && efNow <= 4) {
          if (!entity.onRoof && entity.grounded !== false) {
            const fs = findContainingFloorSlab(blueprint, entity.x, entity.y, efNow, 4);
            if (fs && fs.slab) {
              entity.elevation = fs.slab.baseY;
            } else if (efNow === 1) {
              const lot = findContainingUpperLot(blueprint, entity.x, entity.y, 4);
              if (lot) {
                const curbH = (window.TF.config && window.TF.config.TUNING && window.TF.config.TUNING.sidewalkCurbHeight) || 4.0;
                entity.elevation = curbH + (lot.storyHeight || 92);
              } else {
                entity.floor = 0;
                entity.elevation = null;
              }
            }
          }
        } else if (efNow === 0) {
          entity.elevation = null;
        }
      }
    }
  }

  function findObserverOfPlayer(state, p) {
    const bp = state.blueprint;
    // Cops
    for (const cop of state.cops) {
      if (cop.dead || cop.knockoutTimer > 0) continue;
      const d = dist(cop.x, cop.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cop.y, p.x - cop.x);
      if (d <= cop.viewRange && Math.abs(angleDiff(cop.angle, angToP)) <= cop.viewHalfAngle) {
        if (hasFloorAwareLOS(bp, cop.x, cop.y, cop.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) {
          return { kind: "cop", entity: cop };
        }
      }
    }
    // Active cameras
    for (const cam of state.cameras) {
      if (cam.disabled) continue;
      const d = dist(cam.x, cam.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cam.y, p.x - cam.x);
      if (d <= cam.range && Math.abs(angleDiff(cam.angle, angToP)) <= (cam.halfAngle || 0.34)) {
        if (hasFloorAwareLOS(bp, cam.x, cam.y, cam.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) {
          return { kind: "camera", entity: cam };
        }
      }
    }
    return null;
  }

  function findWitnessOfPlayer(state, p, excludeCiv = null) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    // Cops
    for (const cop of state.cops) {
      if (cop.dead || cop.knockoutTimer > 0) continue;
      const d = dist(cop.x, cop.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cop.y, p.x - cop.x);
      const effectiveRange = cop.viewRange * (p.sneaking ? 0.78 : 1) * (state.heatLevel >= 3 ? 1.12 : 1);
      const inCone = d <= effectiveRange && Math.abs(angleDiff(cop.angle, angToP)) <= cop.viewHalfAngle;
      const closeBump = d <= 32;
      if ((inCone || closeBump) && hasFloorAwareLOS(bp, cop.x, cop.y, cop.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) {
        return { kind: "cop", entity: cop };
      }
    }
    // Active cameras
    for (const cam of state.cameras) {
      if (cam.disabled) continue;
      const d = dist(cam.x, cam.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cam.y, p.x - cam.x);
      if (d <= cam.range && Math.abs(angleDiff(cam.angle, angToP)) <= (cam.halfAngle || 0.34)) {
        if (hasFloorAwareLOS(bp, cam.x, cam.y, cam.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) {
          return { kind: "camera", entity: cam };
        }
      }
    }
    // Conscious civilians
    for (const civ of state.civilians) {
      if (civ === excludeCiv || civ.dead || civ.knockoutTimer > 0) continue;
      if (
        dist(civ.x, civ.y, p.x, p.y) <= TUNING.civDetectRange &&
        hasFloorAwareLOS(bp, civ.x, civ.y, civ.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)
      ) {
        return { kind: "civilian", entity: civ };
      }
    }
    // Conscious roaming civilians (vision cone + night attenuation)
    if (state.roamingCivs && state.roamingCivs.length) {
      for (const rc of state.roamingCivs) {
        if (rc === excludeCiv || rc.dead || rc.knockoutTimer > 0) continue;
        if (canRoamingCivSeePlayer(state, rc, p, 1.0)) {
          return { kind: "roaming_civilian", entity: rc };
        }
      }
    }
    return null;
  }

  function intimidateCiviliansInSight(state, p, range, halfAngle) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    for (const civ of state.civilians) {
      if (civ.dead || civ.knockoutTimer > 0) continue;
      const d = dist(p.x, p.y, civ.x, civ.y);
      if (d > range) continue;
      const angToCiv = Math.atan2(civ.y - p.y, civ.x - p.x);
      if (Math.abs(angleDiff(p.angle, angToCiv)) > halfAngle) continue;
      if (!hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, civ.x, civ.y, civ.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) continue;

      const wasCalm = civ.scaredTimer <= 0;
      const wasCalling = civ.calling;
      civ.scaredTimer = TUNING.civScaredDuration;
      civ.calling = false;
      civ.callProgress = 0;
      civ.wakeUpCall = false;
      civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);

      if (wasCalm || wasCalling) {
        state.committedCrime = true;
        addPopup(
          state,
          civ.x,
          civ.y - 20,
          wasCalling ? "CALL STOPPED! (10s)" : "HANDS UP! (10s)",
          "#fde68a"
        );
        state.events.push({ type: "intimidate" });
      }
    }
  }

  function alertCiviliansOnTheft(state, lotId, thiefX, thiefY, thiefFloor) {
    const tFloor = thiefFloor != null ? thiefFloor : ((state.players && state.players[0] && state.players[0].floor) || 0);
    for (const civ of state.civilians) {
      if (civ.dead || civ.knockoutTimer > 0) continue;
      if (civ.scaredTimer > 0) continue; // Intimidated -> stays quiet for 10s cooldown
      if (civ.callCooldown > 0 || civ.calling) continue;
      const d = dist(civ.x, civ.y, thiefX, thiefY);
      if (d > 340) continue;
      // Must have unobstructed floor-aware line of sight (blocked by ceilings, walls, smoke, and locked doors)
      if (!hasFloorAwareLOS(state.blueprint, civ.x, civ.y, civ.floor || 0, thiefX, thiefY, tFloor, state.blueprint.walls, state.smokeClouds, state.lockedDoors)) continue;
      if (civ.lotId !== lotId && d > 220) continue;
      civ.calling = true;
      state.committedCrime = true;
      civ.angle = Math.atan2(thiefY - civ.y, thiefX - civ.x);
      addPopup(state, civ.x, civ.y - 20, "CALLING COPS!", "#fb923c");
    }
  }

  function circleIntersectsRect(cx, cy, cr, r) {
    const closestX = clamp(cx, r.x, r.x + r.w);
    const closestY = clamp(cy, r.y, r.y + r.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function padRect(r, pad) {
    return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
  }

  function rectIntersectsRect(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function isValidShedPlacement(state, cx, cy) {
    const bp = state && state.blueprint;
    const { HIDEOUT_ITEMS, HIDEOUT_SHED_DEF } = window.TF.config;
    if (!bp || !bp.isHideout || !bp.yardRect || !HIDEOUT_SHED_DEF) return false;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;

    const size = HIDEOUT_SHED_DEF.size || 200;
    const half = size / 2;
    const inset = 28;
    const yRect = bp.yardRect;
    if (
      cx < yRect.x + half + inset ||
      cx > yRect.x + yRect.w - half - inset ||
      cy < yRect.y + half + inset ||
      cy > yRect.y + yRect.h - half - inset
    ) {
      return false;
    }

    const shedRect = { x: cx - half, y: cy - half, w: size, h: size };

    const shelterLot = (bp.lots || []).find((l) => l.type === "hideout_rv" || l.type === "hideout_tent");
    if (shelterLot && shelterLot.buildingRect && rectIntersectsRect(shedRect, padRect(shelterLot.buildingRect, 18))) {
      return false;
    }
    if (rectIntersectsRect(shedRect, { x: 492, y: 534, w: 72, h: 56 })) {
      return false;
    }
    if (bp.leaveZone && rectIntersectsRect(shedRect, padRect(bp.leaveZone, 16))) {
      return false;
    }

    for (const it of state.hideoutItems || []) {
      if (!it.placed) continue;
      const def = HIDEOUT_ITEMS[it.id];
      const r = (def && def.radius) || 16;
      if (circleIntersectsRect(it.x, it.y, r + 8, shedRect)) return false;
    }

    const p = state.players && state.players[0];
    if (p && circleIntersectsRect(p.x, p.y, p.radius + 4, shedRect)) {
      return false;
    }

    return true;
  }

  function startShedPlacement(state, origPos) {
    const { HIDEOUT_SHED_DEF } = window.TF.config;
    if (!state || !state.blueprint || !state.blueprint.isHideout || !HIDEOUT_SHED_DEF) {
      return false;
    }
    const p = state.players && state.players[0];
    const startX = origPos ? origPos.x : p ? p.x + Math.cos(p.angle) * 140 : 240;
    const startY = origPos ? origPos.y : p ? p.y + Math.sin(p.angle) * 140 : 320;
    state.shedPlacementResult = null;
    state.placement = {
      kind: "shed",
      x: startX,
      y: startY,
      size: HIDEOUT_SHED_DEF.size || 200,
      valid: isValidShedPlacement(state, startX, startY),
      origPos: origPos ? { x: origPos.x, y: origPos.y } : null
    };
    return true;
  }

  function isValidHideoutPlacement(state, itemId, x, y, ignoreUid) {
    const bp = state && state.blueprint;
    const { HIDEOUT_ITEMS } = window.TF.config;
    const def = HIDEOUT_ITEMS && HIDEOUT_ITEMS[itemId];
    if (!bp || !bp.isHideout || !bp.yardRect || !def) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

    const r = def.radius || 16;
    const yRect = bp.yardRect;
    const inset = r + 12;
    if (
      x < yRect.x + inset ||
      x > yRect.x + yRect.w - inset ||
      y < yRect.y + inset ||
      y > yRect.y + yRect.h - inset
    ) {
      return false;
    }

    const shelterLot = (bp.lots || []).find((l) => l.type === "hideout_rv" || l.type === "hideout_tent");
    if (shelterLot && shelterLot.buildingRect && circleIntersectsRect(x, y, r + 8, shelterLot.buildingRect)) {
      return false;
    }
    const shedLot = (bp.lots || []).find((l) => l.type === "hideout_shed");
    if (shedLot && shedLot.buildingRect && circleIntersectsRect(x, y, r + 8, shedLot.buildingRect)) {
      return false;
    }
    // Shelter North doorway apron so player can never block the entrance
    if (circleIntersectsRect(x, y, r, { x: 492, y: 534, w: 72, h: 56 })) {
      return false;
    }
    if (bp.leaveZone && circleIntersectsRect(x, y, r + 8, bp.leaveZone)) {
      return false;
    }

    for (const other of state.hideoutItems || []) {
      if (!other.placed || (ignoreUid && other.uid === ignoreUid)) continue;
      const otherDef = HIDEOUT_ITEMS[other.id];
      const minGap = r + ((otherDef && otherDef.radius) || 16) + 10;
      if (dist(x, y, other.x, other.y) < minGap) return false;
    }

    const p = state.players && state.players[0];
    if (p && dist(p.x, p.y, x, y) < p.radius + r + 2) {
      return false;
    }

    return true;
  }

  function startHideoutPlacement(state, targetUidOrId, origPos) {
    const { HIDEOUT_ITEMS, createHideoutItemUid } = window.TF.config;
    if (!state || !state.blueprint || !state.blueprint.isHideout) {
      return false;
    }
    if (!Array.isArray(state.hideoutItems)) state.hideoutItems = [];
    let item = state.hideoutItems.find((it) => it.uid === targetUidOrId);
    if (!item && HIDEOUT_ITEMS[targetUidOrId]) {
      item = state.hideoutItems.find((it) => it.id === targetUidOrId && !it.placed);
      if (!item) {
        item = {
          uid: createHideoutItemUid(state.hideoutItems),
          id: targetUidOrId,
          placed: false,
          x: 0,
          y: 0,
          hitFlash: 0,
          wobble: 0,
          hitCount: 0
        };
        state.hideoutItems.push(item);
      }
    }
    if (!item || !HIDEOUT_ITEMS[item.id]) return false;
    if (origPos) {
      item.placed = false;
    }
    const p = state.players && state.players[0];
    const startX = origPos ? origPos.x : p ? p.x + Math.cos(p.angle) * 56 : 528;
    const startY = origPos ? origPos.y : p ? p.y + Math.sin(p.angle) * 56 : 440;
    state.placement = {
      uid: item.uid,
      itemId: item.id,
      x: startX,
      y: startY,
      valid: isValidHideoutPlacement(state, item.id, startX, startY, item.uid),
      origPos: origPos ? { x: origPos.x, y: origPos.y } : null
    };
    return true;
  }

  function cancelHideoutPlacement(state) {
    if (!state || !state.placement) return;
    const pl = state.placement;
    if (pl.kind === "shed") {
      state.shedPlacementResult = pl.origPos
        ? { placed: true, x: pl.origPos.x, y: pl.origPos.y }
        : { placed: false, x: 0, y: 0 };
      state.placement = null;
      return;
    }
    if (pl.origPos) {
      const items = state.hideoutItems || [];
      const item = items.find((it) => it.uid === pl.uid) || items.find((it) => it.id === pl.itemId);
      if (item) {
        item.placed = true;
        item.x = pl.origPos.x;
        item.y = pl.origPos.y;
      }
    }
    state.placement = null;
  }

  function fireGun(state, p) {
    const { TUNING, HIDEOUT_ITEMS } = window.TF.config;
    const bp = state.blueprint;
    p.gunCooldown = TUNING.gunshotCooldown;
    p.aimTimer = 0.28;

    const dx = Math.cos(p.angle);
    const dy = Math.sin(p.angle);
    let endDist = TUNING.gunRange;

    // Stop bullet at first solid wall (counters, water, movement-only props, and broken windows don't block shots)
    let hitWindow = null;
    let hitUpperWindow = null;
    const pFloor = p.floor || 0;
    if (pFloor >= 1 && bp.upperWindows && bp.upperWindows.length) {
      for (let i = 0; i < (bp.upperWalls || []).length; i++) {
        const w = bp.upperWalls[i];
        if ((w.floor != null ? w.floor : 1) !== pFloor) continue;
        if (w.isLintel || w.isWindowSill || w.blocksBullets === false) continue;
        const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, w);
        if (t !== null && t < endDist) {
          endDist = t;
          hitWindow = null;
          hitUpperWindow = null;
        }
      }
      for (let i = 0; i < bp.upperWindows.length; i++) {
        const uw = bp.upperWindows[i];
        if ((uw.floor != null ? uw.floor : 1) !== pFloor || uw.broken) continue;
        const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, uw);
        if (t !== null && t < endDist) {
          endDist = t;
          hitUpperWindow = uw;
          hitWindow = null;
        }
      }
    } else {
      for (let i = 0; i < bp.walls.length; i++) {
        const w = bp.walls[i];
        if (w.kind === "counter" || w.kind === "water" || w.kind === "prop_collider" || w.blocksBullets === false || (w.kind === "window" && w.broken)) continue;
        if (bp.isHideout && w.kind === "yard_fence") continue;
        const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, w);
        if (t !== null && t < endDist) {
          endDist = t;
          hitWindow = !bp.isHideout && w.kind === "window" ? w : null;
        }
      }
    }
    for (let i = 0; i < state.lockedDoors.length; i++) {
      const ld = state.lockedDoors[i];
      if (!ld.locked || (ld.floor || 0) !== pFloor) continue;
      const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, ld);
      if (t !== null && t < endDist) {
        endDist = t;
        hitWindow = null;
        hitUpperWindow = null;
      }
    }

    const sameOrStairFloor = (ent) => {
      const ef = ent.floor || 0;
      if (ef === pFloor) return true;
      if (Math.abs(ef - pFloor) === 1) {
        const swA = findContainingStairwell(bp, p.x, p.y, 4, pFloor);
        const swB = findContainingStairwell(bp, ent.x, ent.y, 4, ef);
        return Boolean(swA && swB && swA.id === swB.id);
      }
      return false;
    };

    // Check active cameras, alive civilians, alive cops, and hideout shooting targets along ray
    let hitCam = null;
    let hitCiv = null;
    let hitCop = null;
    let hitTarget = null;
    let bestHitT = endDist;
    if (bp.isHideout) {
      for (const it of state.hideoutItems || []) {
        if (!it.placed || it.id !== "shooting_target") continue;
        const def = HIDEOUT_ITEMS[it.id];
        const hitR = (def && def.hitRadius) || 19;
        const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, it.x, it.y, hitR);
        if (t !== null && t < bestHitT) {
          bestHitT = t;
          hitTarget = it;
        }
      }
    } else {
      for (const cam of state.cameras) {
        if (cam.disabled || !sameOrStairFloor(cam)) continue;
        const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, cam.x, cam.y, TUNING.cameraHitRadius);
        if (t !== null && t < bestHitT) {
          bestHitT = t;
          hitCam = cam;
          hitCiv = null;
          hitCop = null;
        }
      }
      for (const civ of state.civilians) {
        if (civ.dead || civ.knockoutTimer > 0 || !sameOrStairFloor(civ)) continue;
        const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, civ.x, civ.y, TUNING.civHitRadius);
        if (t !== null && t < bestHitT) {
          bestHitT = t;
          hitCiv = civ;
          hitCam = null;
          hitCop = null;
        }
      }
      for (const rc of state.roamingCivs || []) {
        if (rc.dead || rc.knockoutTimer > 0 || !sameOrStairFloor(rc)) continue;
        const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, rc.x, rc.y, TUNING.civHitRadius);
        if (t !== null && t < bestHitT) {
          bestHitT = t;
          hitCiv = rc;
          hitCam = null;
          hitCop = null;
        }
      }
      for (const cop of state.cops) {
        if (cop.dead || cop.knockoutTimer > 0 || !sameOrStairFloor(cop)) continue;
        const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, cop.x, cop.y, TUNING.copHitRadius);
        if (t !== null && t < bestHitT) {
          bestHitT = t;
          hitCop = cop;
          hitCiv = null;
          hitCam = null;
        }
      }
    }

    const witnessed = bp.isHideout ? false : Boolean(findWitnessOfPlayer(state, p));
    if (witnessed) {
      state.committedCrime = true;
    }

    if (hitTarget) {
      endDist = bestHitT;
      hitTarget.hitFlash = 0.35;
      hitTarget.wobble = 1.0;
      hitTarget.hitCount = (hitTarget.hitCount || 0) + 1;
      addPopup(state, hitTarget.x, hitTarget.y - 22, "DING!", "#fde68a");
      state.events.push({ type: "target_bell" });
    } else if (hitCop) {
      endDist = bestHitT;
      hitCop.dead = true;
      hitCop.state = "dead";
      hitCop.knockoutTimer = 0;
      hitCop.hasNightstickDrawn = false;
      hitCop.nightstickState = "idle";
      hitCop.nightstickTimer = 0;
      hitCop.captureProgress = 0;
      hitCop.breachDoorId = null;
      hitCop.breachProgress = 0;
      hitCop.aiming = false;
      hitCop.aimWindup = 0;
      state.committedCrime = true;
      const killHeatBase = TUNING.copKillHeat != null ? TUNING.copKillHeat : 50;
      if (witnessed) {
        state.permanentHeatStars = Math.min(4, (state.permanentHeatStars || 0) + 2);
        const targetLevel = Math.min(4, Math.max(state.permanentHeatStars, state.heatLevel + 2));
        const targetHeat = minHeatForStars(targetLevel);
        addHeat(state, Math.max(killHeatBase, targetHeat - state.heat), hitCop.x, hitCop.y);
        addPopup(state, hitCop.x, hitCop.y - 22, "COP KILLED! +2 RED ★", "#ef4444");
      } else {
        addHeat(state, killHeatBase, hitCop.x, hitCop.y);
        addPopup(state, hitCop.x, hitCop.y - 22, "COP KILLED!", "#ef4444");
      }
      emitNoise(state, hitCop.x, hitCop.y, 420, true);
      state.events.push({ type: "cop_kill" });
    } else if (hitCiv) {
      endDist = bestHitT;
      hitCiv.dead = true;
      hitCiv.knockoutTimer = 0;
      hitCiv.wakeUpCall = false;
      hitCiv.scaredTimer = 0;
      hitCiv.calling = false;
      hitCiv.callProgress = 0;
      hitCiv.callCooldown = 0;
      if (hitCiv.isRoaming) {
        const civCfg = (TUNING.civilians) || {};
        hitCiv.aiState = "dead";
        hitCiv.sprinting = false;
        state.committedCrime = true;
        const spikeStars = witnessed ? 2 : 1;
        if (witnessed) {
          state.permanentHeatStars = Math.min(4, (state.permanentHeatStars || 0) + 1);
        }
        const targetLevel = Math.min(4, Math.max(state.permanentHeatStars || 0, state.heatLevel + spikeStars));
        const targetHeat = minHeatForStars(targetLevel);
        addHeat(state, Math.max(24, targetHeat - state.heat), hitCiv.x, hitCiv.y);
        emitNoise(state, hitCiv.x, hitCiv.y, civCfg.lethalNoiseRadius || 460, true);
        dispatchNearestCop(state, hitCiv.x, hitCiv.y, 560, 20.0);
        addPopup(state, hitCiv.x, hitCiv.y - 20, witnessed ? "CIVILIAN KILLED! +2 ★" : "CIVILIAN KILLED! +1 ★", "#ef4444");
        const panicR = civCfg.lethalPanicRadius || 340;
        let panickedAny = false;
        for (const other of state.roamingCivs || []) {
          if (other === hitCiv || other.dead || other.knockoutTimer > 0) continue;
          if (dist(other.x, other.y, hitCiv.x, hitCiv.y) <= panicR) {
            other.aiState = "fleeing";
            other.calling = false;
            other.callProgress = 0;
            other.stateTimer = civCfg.fleeDurationSec || 12.0;
            other.sprinting = true;
            other.lastKnownCrimeX = hitCiv.x;
            other.lastKnownCrimeY = hitCiv.y;
            panickedAny = true;
          }
        }
        if (panickedAny) {
          state.events.push({ type: "civ_panic" });
        }
        state.recentCrimeEvent = { x: hitCiv.x, y: hitCiv.y, time: state.time, kind: "lethal" };
      } else if (witnessed) {
        state.permanentHeatStars = Math.min(4, (state.permanentHeatStars || 0) + 1);
        const targetLevel = Math.min(4, Math.max(state.permanentHeatStars, state.heatLevel + 1));
        const targetHeat = minHeatForStars(targetLevel);
        addHeat(state, Math.max(0, targetHeat - state.heat), hitCiv.x, hitCiv.y);
        addPopup(state, hitCiv.x, hitCiv.y - 20, "NPC KILLED! +1 RED ★", "#ef4444");
      } else {
        addPopup(state, hitCiv.x, hitCiv.y - 20, "NPC KILLED!", "#ef4444");
      }
      state.events.push({ type: "civ_kill" });
    } else if (hitCam) {
      hitCam.disabled = true;
      hitCam.alertTimer = 0;
      endDist = bestHitT;
      addPopup(state, hitCam.x, hitCam.y - 16, "CAM DISABLED!", "#34d399");
      state.events.push({ type: "cam_break" });
    } else if (hitUpperWindow) {
      breakUpperWindow(state, hitUpperWindow, p.x + dx * endDist, p.y + dy * endDist, dx, dy);
    } else if (hitWindow) {
      breakWindow(state, hitWindow, p.x + dx * endDist, p.y + dy * endDist, dx, dy);
    }

    const startX = p.x + dx * (p.radius + 8);
    const startY = p.y + dy * (p.radius + 8);
    const endX = p.x + dx * endDist;
    const endY = p.y + dy * endDist;

    state.tracers.push({
      x1: startX,
      y1: startY,
      x2: endX,
      y2: endY,
      fromPlayer: true,
      hit: !!(hitTarget || hitCam || hitCiv || hitCop || hitWindow),
      hitKind: hitTarget ? "target" : hitCop ? "cop" : hitCiv ? "civ" : hitCam ? "cam" : hitWindow ? "window" : null,
      life: 0.14,
      maxLife: 0.14
    });

    // Gunfire scares surviving civilians inside the line of fire
    if (!bp.isHideout) {
      intimidateCiviliansInSight(state, p, endDist + 16, 0.2);
    }

    // Mild gunshot sound alert radius (never alerts cops in Hideout)
    emitNoise(state, p.x, p.y, TUNING.gunshotNoiseRadius * p.stats.noiseMult, !bp.isHideout);
    state.events.push({ type: "gunshot" });
  }

  function updatePlayer(state, p, input, dt) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;

    p.gunCooldown = Math.max(0, p.gunCooldown - dt);
    p.aimTimer = Math.max(0, p.aimTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.chopAnimTimer = Math.max(0, (p.chopAnimTimer || 0) - dt);
    p.cameraPunch = Math.max(0, (p.cameraPunch || 0) - dt * 4.6);
    p.landingDip = Math.max(0, (p.landingDip || 0) - dt * 28);

    let mx = 0;
    let my = 0;
    if (input.fpsMode) {
      const fwd = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const cosA = Math.cos(p.angle);
      const sinA = Math.sin(p.angle);
      mx = cosA * fwd + (-sinA) * strafe;
      my = sinA * fwd + cosA * strafe;
    } else {
      if (input.left) mx -= 1;
      if (input.right) mx += 1;
      if (input.up) my -= 1;
      if (input.down) my += 1;
    }

    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    }

    // Face mouse aim when available, otherwise movement direction
    if (input.hasAim && Number.isFinite(input.aimAngle)) {
      p.angle = input.aimAngle;
    } else if (moving) {
      p.angle = Math.atan2(my, mx);
    }

    // Aim gun (right-click or F key) & shoot (left-click or G key); suppressed while placing hideout props
    if (!state.placement) {
      p.aiming = !!input.aim || p.aimTimer > 0;
      if (!bp.isHideout && input.aim) {
        intimidateCiviliansInSight(state, p, TUNING.aimRange, TUNING.aimHalfAngle);
      }
      if (input.aim && input.firePressed && p.gunCooldown <= 0) {
        fireGun(state, p);
      }
    } else {
      p.aiming = false;
    }

    // Toggle Crouch (C)
    if (input.crouchTogglePressed) {
      p.crouched = !p.crouched;
    }

    const unlimitedStamina = Boolean(bp.isDebug || bp.isHideout);
    if (input.jumpPressed) {
      p.jumpBufferTimer = TUNING.jumpBufferSec != null ? TUNING.jumpBufferSec : 0.12;
    } else {
      p.jumpBufferTimer = Math.max(0, (p.jumpBufferTimer || 0) - dt);
    }
    p.coyoteTimer = p.grounded ? (TUNING.coyoteTimeSec != null ? TUNING.coyoteTimeSec : 0.10) : Math.max(0, (p.coyoteTimer || 0) - dt);

    // Jump trigger (replaces Dash; pops upright from crouch)
    const jumpCost = TUNING.jumpStaminaCost != null ? TUNING.jumpStaminaCost : 12;
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && (unlimitedStamina || p.stamina >= jumpCost)) {
      p.vz = TUNING.jumpVelocity != null ? TUNING.jumpVelocity : 175;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.crouched = false;
      p.sneaking = false;
      p.fallStartY = p.z != null ? p.z : getSimGroundHeightAt(bp, p.x, p.y);
      const takeoffSup = getSupportElevationAt(bp, p.x, p.y, p.fallStartY, p.radius, null, p.floor || 0);
      p.fallStoryHeight = takeoffSup.storyHeight || 92;
      if (!unlimitedStamina) p.stamina = Math.max(0, p.stamina - jumpCost);
      state.events.push({ type: "jump" });
    }

    // Smoke bomb trigger (disabled in Hideout)
    if (!bp.isHideout && input.smokePressed && p.smokes > 0) {
      p.smokes -= 1;
      state.smokeClouds.push({
        x: p.x,
        y: p.y,
        r: TUNING.smokeRadius,
        life: TUNING.smokeDuration,
        maxLife: TUNING.smokeDuration
      });
      state.events.push({ type: "smoke" });
      addPopup(state, p.x, p.y - 22, "SMOKE!", "#cbd5e1");
    }

    // Sprint pops player upright out of toggle crouch
    const wantsSprint = !!input.sprint && moving && (unlimitedStamina || p.stamina > 2);
    if (wantsSprint && p.crouched) {
      p.crouched = false;
    }
    p.sneaking = Boolean(p.crouched);
    p.sprinting = wantsSprint;

    if (p.sprinting && !unlimitedStamina) {
      p.stamina = Math.max(0, p.stamina - 32 * dt);
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + p.stats.staminaRegen * dt);
    }

    let speed = p.stats.moveSpeed;
    if (p.sprinting) speed *= bp.isDebug ? p.stats.sprintMult * 1.85 : p.stats.sprintMult;
    else if (p.sneaking) speed *= 0.6;

    // Slight slowdown while actively holding E to loot/sell (not while standing in auto zones)
    if (p.activeAction && p.activeAction.kind !== "extract" && p.activeAction.kind !== "leave_hideout") {
      speed *= 0.35;
    }

    const prevX = p.x;
    const prevY = p.y;
    moveEntityWithCollisions(p, mx * speed, my * speed, dt, bp, state.lockedDoors);
    if (state.cruisers && state.cruisers.length) {
      for (let ci = 0; ci < state.cruisers.length; ci++) {
        const cr = state.cruisers[ci];
        if (resolveCircleOBB(p, cr.x, cr.y, cr.angle, (cr.length || 144) * 0.5, (cr.width || 62) * 0.5, true)) {
          moveEntityWithCollisions(p, 0, 0, 0, bp, state.lockedDoors);
        }
      }
    }
    if (bp.isHideout && state.hideoutItems && state.hideoutItems.length) {
      const { HIDEOUT_ITEMS } = window.TF.config;
      for (const it of state.hideoutItems) {
        if (!it.placed) continue;
        const def = HIDEOUT_ITEMS[it.id];
        const minR = p.radius + ((def && def.radius) || 16) * 0.85;
        const dx = p.x - it.x;
        const dy = p.y - it.y;
        const d = Math.hypot(dx, dy);
        if (d < minR) {
          if (d > 0.001) {
            p.x = it.x + (dx / d) * minR;
            p.y = it.y + (dy / d) * minR;
          } else {
            p.y = it.y + minR;
          }
        }
      }
    }
    const moved = dist(p.x, p.y, prevX, prevY);
    if (moved > 0.15) {
      const targetAmp = p.sneaking ? 0.45 : p.sprinting ? 1.15 : 0.85;
      p.walkPhase += moved * (p.sneaking ? 0.17 : p.sprinting ? 0.135 : 0.155);
      p.strideAmp += (targetAmp - p.strideAmp) * clamp(dt * 14, 0, 1);
    } else {
      p.strideAmp += (0 - p.strideAmp) * clamp(dt * 12, 0, 1);
    }

    // Jump-through smash on intact accessible 2F windows
    if (!p.grounded && ((p.floor || 0) >= 1 || (p.z || 0) >= 70) && moved > 0.05) {
      const hitUw = findNearbyUpperWindow(bp, p.x, p.y, p.radius + 24, true);
      if (hitUw && (p.z || 0) >= (hitUw.baseY || 96) + 8) {
        breakUpperWindow(state, hitUw, p.x, p.y, mx || Math.cos(p.angle), my || Math.sin(p.angle));
      }
    }

    // Continuous Vertical Physics & Fall Damage
    const activeSwAfter = (p.activeStairId && bp.stairwells)
      ? bp.stairwells.find((s) => s.id === p.activeStairId) || null
      : null;
    if (p.z == null || !Number.isFinite(p.z)) {
      const initY = p.elevation != null ? p.elevation : getSimGroundHeightAt(bp, p.x, p.y);
      p.z = initY;
      p.fallStartY = initY;
    } else if (p.grounded && (p.floor || 0) >= 1 && p.elevation != null && Math.abs(p.elevation - p.z) > 20) {
      p.z = p.elevation;
      p.fallStartY = p.elevation;
      p.vz = 0;
    }
    const baseGroundY = getSimGroundHeightAt(bp, p.x, p.y);
    const support = getSupportElevationAt(bp, p.x, p.y, p.z, p.radius, activeSwAfter, p.floor || 0);
    const syncPlayerFloorFromSupport = (sup) => {
      const roofF = getRoofFloorIndex(sup, bp);
      if (roofF !== null) {
        p.floor = roofF;
        p.onRoof = true;
      } else if (sup.kind === "upper_floor" || sup.kind === "stair_high" || sup.kind === "fire_escape_high") {
        p.floor = sup.floor != null ? sup.floor : 1;
        p.onRoof = false;
      } else if (sup.kind === "ground" || sup.kind === "curb" || sup.kind === "stair_low" || sup.kind === "fire_escape_low") {
        p.floor = sup.floor != null ? sup.floor : 0;
        p.onRoof = false;
      }
    };
    if (p.grounded) {
      if (activeSwAfter) {
        p.z = support.y;
        p.fallStartY = support.y;
        p.vz = 0;
        p.onRoof = false;
      } else if (support.y < p.z - 6) {
        // Walked off a ledge: start falling cleanly from current elevation
        p.grounded = false;
        p.onRoof = false;
        p.fallStartY = p.z;
        p.fallStoryHeight = Math.max(p.fallStoryHeight || 92, support.storyHeight || 92);
      } else {
        p.z = support.y;
        p.fallStartY = support.y;
        p.fallStoryHeight = support.storyHeight || 92;
        p.vz = 0;
        syncPlayerFloorFromSupport(support);
      }
    }
    if (!p.grounded) {
      const grav = TUNING.gravity != null ? TUNING.gravity : 480;
      p.vz = (p.vz || 0) - grav * dt;
      p.z += p.vz * dt;
      if (p.z <= support.y && p.vz <= 0) {
        const dropDelta = (p.fallStartY != null ? p.fallStartY : support.y) - support.y;
        const storyH = Math.max(support.storyHeight || 92, p.fallStoryHeight || 92);
        const oneStoryMin = storyH * (TUNING.oneStoryDropFactor != null ? TUNING.oneStoryDropFactor : 0.80);
        const fatalMin = storyH * (TUNING.fatalDropFactor != null ? TUNING.fatalDropFactor : 1.35);
        p.z = support.y;
        p.vz = 0;
        p.grounded = true;
        p.fallStartY = support.y;
        p.fallStoryHeight = support.storyHeight || 92;
        if (!activeSwAfter && support.kind === "stair") {
          const landSw = findContainingStairwell(bp, p.x, p.y, 0, p.floor || 0);
          if (landSw && landSw.kind === "interior_stair") {
            p.activeStairId = landSw.id;
            p.stairProgress = getStairwellProgress(landSw, p.x, p.y);
            p.floor = p.stairProgress >= 0.5 ? (landSw.toFloor != null ? landSw.toFloor : 1) : (landSw.fromFloor || 0);
            p.onRoof = false;
          }
        } else {
          syncPlayerFloorFromSupport(support);
        }
        if (!bp.isHideout && dropDelta > fatalMin) {
          p.hp = 0;
          p.elevation = support.y > baseGroundY + 0.5 || (p.floor || 0) >= 1 ? support.y : null;
          p.landingDip = 12;
          state.events.push({ type: "land_hard" });
          addPopup(state, p.x, p.y - 24, "FATAL FALL!", "#ef4444");
          finishBusted(state, p, "fall");
          return;
        } else if (!bp.isHideout && dropDelta >= oneStoryMin) {
          const dmg = Math.round(p.maxHp * (TUNING.fallDamagePct != null ? TUNING.fallDamagePct : 0.10));
          p.hp = Math.max(0, p.hp - dmg);
          p.hitFlashTimer = 0.25;
          p.landingDip = 8.5;
          // Loud landing noise — UNAFFECTED by crouched/sneaking state
          emitNoise(state, p.x, p.y, TUNING.hardLandingNoiseRadius || 310, true, p.floor || 0);
          state.events.push({ type: "land_hard" });
          addPopup(state, p.x, p.y - 24, `-${dmg} HP · HARD LAND`, "#f87171");
          if (p.hp <= 0) {
            p.elevation = support.y > baseGroundY + 0.5 || (p.floor || 0) >= 1 ? support.y : null;
            finishBusted(state, p, "fall");
            return;
          }
        } else if (dropDelta > 10) {
          p.landingDip = 2.5;
          state.events.push({ type: "land_soft" });
        }
      }
    }
    if (!p.grounded || activeSwAfter || (p.floor || 0) >= 1 || p.z > baseGroundY + 0.5) {
      p.elevation = p.z;
    } else {
      p.elevation = null;
    }

    // Footstep noise rings when sprinting (cops ignore them while clean/scoping or in Hideout)
    if (!bp.isHideout && p.sprinting && moving) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.36;
        emitNoise(state, p.x, p.y, 155 * p.stats.noiseMult, state.committedCrime);
      }
    } else {
      p.stepTimer = Math.min(p.stepTimer, 0.1);
    }

    // Hideout contextual interactions (Placement, RV Computer, RV Safe, Leave to Rob zone, Relocate Props)
    if (bp.isHideout) {
      const { HIDEOUT_ITEMS } = window.TF.config;
      state.prompt = null;
      state.targetedLoot = null;

      if (state.placement) {
        const pl = state.placement;
        if (pl.kind === "shed") {
          if (Number.isFinite(input.mouseWorldX) && Number.isFinite(input.mouseWorldY)) {
            pl.x = input.mouseWorldX;
            pl.y = input.mouseWorldY;
          } else {
            pl.x = p.x + Math.cos(p.angle) * 140;
            pl.y = p.y + Math.sin(p.angle) * 140;
          }
          pl.valid = isValidShedPlacement(state, pl.x, pl.y);
          p.activeAction = null;
          if (input.cancelPlacementPressed) {
            cancelHideoutPlacement(state);
            return;
          }
          state.prompt = pl.valid
            ? { key: "LMB / E", text: "Place Hideout Shed · RMB/Esc Cancel" }
            : { key: "!", text: "Place Shed in Open Yard · RMB/Esc Cancel" };
          if ((input.placePressed || input.interactPressed) && pl.valid) {
            const sx = Math.round(pl.x);
            const sy = Math.round(pl.y);
            state.shedPlacementResult = { placed: true, x: sx, y: sy };
            state.placement = null;
            state.events.push({ type: "place_item" });
            addPopup(state, sx, sy - 20, "SHED PLACED!", "#34d399");
          }
          return;
        }
        const def = HIDEOUT_ITEMS[pl.itemId];
        if (Number.isFinite(input.mouseWorldX) && Number.isFinite(input.mouseWorldY)) {
          pl.x = input.mouseWorldX;
          pl.y = input.mouseWorldY;
        } else {
          pl.x = p.x + Math.cos(p.angle) * 56;
          pl.y = p.y + Math.sin(p.angle) * 56;
        }
        pl.valid = isValidHideoutPlacement(state, pl.itemId, pl.x, pl.y, pl.uid);
        p.activeAction = null;
        if (input.cancelPlacementPressed) {
          cancelHideoutPlacement(state);
          return;
        }
        const labelName = def ? def.name : "Item";
        state.prompt = pl.valid
          ? { key: "LMB / E", text: `Place ${labelName} · RMB/Esc Cancel` }
          : { key: "!", text: `Place ${labelName} in Yard · RMB/Esc Cancel` };
        if ((input.placePressed || input.interactPressed) && pl.valid) {
          let item = (state.hideoutItems || []).find((it) => it.uid === pl.uid);
          if (!item) {
            item = { uid: pl.uid, id: pl.itemId, placed: false, x: 0, y: 0, hitFlash: 0, wobble: 0, hitCount: 0 };
            state.hideoutItems.push(item);
          }
          item.placed = true;
          item.x = Math.round(pl.x);
          item.y = Math.round(pl.y);
          state.hideoutItemsDirty = true;
          state.placement = null;
          state.events.push({ type: "place_item" });
          addPopup(state, item.x, item.y - 20, `${labelName.toUpperCase()} PLACED!`, "#34d399");
        }
        return;
      }

      const interiorRect = bp.shelterInteriorRect || bp.rvInteriorRect;
      const insideShelter = interiorRect && pointInRect(p.x, p.y, interiorRect);
      const distComputer =
        insideShelter && bp.computerPoint ? dist(p.x, p.y, bp.computerPoint.x, bp.computerPoint.y) : Infinity;
      const distSafe =
        insideShelter && bp.safePoint ? dist(p.x, p.y, bp.safePoint.x, bp.safePoint.y) : Infinity;
      const distCloset =
        insideShelter && bp.closetPoint ? dist(p.x, p.y, bp.closetPoint.x, bp.closetPoint.y) : Infinity;
      const nearComputer = distComputer <= 64;
      const nearSafe = distSafe <= 58;
      const nearCloset = distCloset <= 56;
      const bestStationD = Math.min(
        nearSafe ? distSafe : Infinity,
        nearComputer ? distComputer : Infinity,
        nearCloset ? distCloset : Infinity
      );
      const useSafe = nearSafe && distSafe === bestStationD;
      const useCloset = !useSafe && nearCloset && distCloset === bestStationD;
      const useComputer = !useSafe && !useCloset && nearComputer && distComputer === bestStationD;
      const inLeaveZone = bp.leaveZone && pointInRect(p.x, p.y, bp.leaveZone);

      let nearestProp = null;
      let nearestPropD = Infinity;
      if (!useSafe && !useCloset && !useComputer && !inLeaveZone) {
        for (const it of state.hideoutItems || []) {
          if (!it.placed) continue;
          const def = HIDEOUT_ITEMS[it.id];
          const reach = ((def && def.radius) || 16) + p.radius + 32;
          const d = dist(p.x, p.y, it.x, it.y);
          if (d <= reach && d < nearestPropD) {
            nearestPropD = d;
            nearestProp = it;
          }
        }
      }

      if (useSafe) {
        const safeLabel =
          bp.shelterType === "luxury_rv"
            ? "Open Coach Vault Safe (Storage)"
            : "Open RV Safe (Storage)";
        state.prompt = { key: "E", text: safeLabel };
        p.activeAction = null;
        if (input.interactPressed) {
          state.events.push({ type: "open_safe" });
        }
      } else if (useCloset) {
        state.prompt = { key: "E", text: "Open Closet (Customize Outfit)" };
        p.activeAction = null;
        if (input.interactPressed) {
          state.events.push({ type: "open_closet" });
        }
      } else if (useComputer) {
        const compLabel =
          bp.shelterType === "tent"
            ? "Use Laptop (Upgrades & Shop)"
            : bp.shelterType === "luxury_rv"
            ? "Use Command Terminal (Upgrades & Shop)"
            : "Use Hideout Computer (Upgrades & Shop)";
        state.prompt = { key: "E", text: compLabel };
        p.activeAction = null;
        if (input.interactPressed) {
          state.events.push({ type: "open_computer" });
        }
      } else if (inLeaveZone) {
        const duration = 0.95;
        if (!p.activeAction || p.activeAction.kind !== "leave_hideout") {
          p.activeAction = {
            kind: "leave_hideout",
            targetId: "leave_hideout",
            label: "Heading Out...",
            progress: 0,
            duration
          };
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        const rem = Math.max(0, (1 - p.activeAction.progress) * p.activeAction.duration);
        state.prompt = { key: "GO", text: `Leaving to Rob (${rem.toFixed(1)}s)` };
        if (p.activeAction.progress >= 1) {
          p.activeAction = null;
          state.events.push({ type: "leave_hideout" });
        }
      } else if (nearestProp) {
        const def = HIDEOUT_ITEMS[nearestProp.id];
        const labelName = def ? def.name : "Prop";
        state.prompt = { key: "Hold E", text: `Move ${labelName}` };
        if (input.interact) {
          if (
            !p.activeAction ||
            p.activeAction.kind !== "pickup_prop" ||
            p.activeAction.targetId !== nearestProp.uid
          ) {
            p.activeAction = {
              kind: "pickup_prop",
              targetId: nearestProp.uid,
              label: `Picking up ${labelName}...`,
              progress: 0,
              duration: 0.65
            };
          }
          p.activeAction.progress += dt / p.activeAction.duration;
          if (p.activeAction.progress >= 1) {
            p.activeAction = null;
            startHideoutPlacement(state, nearestProp.uid, { x: nearestProp.x, y: nearestProp.y });
            state.events.push({ type: "pickup_item" });
            addPopup(state, nearestProp.x, nearestProp.y - 20, `MOVING ${labelName.toUpperCase()}`, "#38bdf8");
          }
        } else {
          p.activeAction = null;
        }
      } else {
        p.activeAction = null;
      }
      return;
    }

    // Contextual interactions (Loot, Locked Back Door, Fence, Extract, Knockout)
    state.prompt = null;
    state.targetedLoot = null;
    state.targetedInteract = null;

    let bestKnockoutCiv = null;
    let bestKnockoutIsCop = false;
    let bestKnockoutD = TUNING.civKnockoutRange;
    for (const civ of state.civilians) {
      if (civ.dead || civ.knockoutTimer > 0) continue;
      const d = dist(p.x, p.y, civ.x, civ.y);
      if (d <= bestKnockoutD && hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, civ.x, civ.y, civ.floor || 0, bp.walls, [], state.lockedDoors)) {
        bestKnockoutD = d;
        bestKnockoutCiv = civ;
        bestKnockoutIsCop = false;
      }
    }
    for (const rc of state.roamingCivs || []) {
      if (rc.dead || rc.knockoutTimer > 0) continue;
      const d = dist(p.x, p.y, rc.x, rc.y);
      if (d <= bestKnockoutD && hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, rc.x, rc.y, rc.floor || 0, bp.walls, [], state.lockedDoors)) {
        bestKnockoutD = d;
        bestKnockoutCiv = rc;
        bestKnockoutIsCop = false;
      }
    }
    for (const cop of state.cops || []) {
      if (cop.dead || cop.knockoutTimer > 0) continue;
      const d = dist(p.x, p.y, cop.x, cop.y);
      if (d <= bestKnockoutD && hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, cop.x, cop.y, cop.floor || 0, bp.walls, [], state.lockedDoors)) {
        bestKnockoutD = d;
        bestKnockoutCiv = cop;
        bestKnockoutIsCop = true;
      }
    }

    if (input.knockoutPressed) {
      p.chopAnimTimer = p.chopAnimDuration || 0.38;
      state.events.push({ type: "chop_whoosh" });
      if (!bestKnockoutCiv && ((p.floor || 0) >= 1 || (p.z || 0) >= 70)) {
        const uw = findNearbyUpperWindow(bp, p.x, p.y, 58, true);
        if (uw) {
          breakUpperWindow(state, uw, p.x, p.y, Math.cos(p.angle), Math.sin(p.angle));
        }
      }
    }

    if (input.knockoutPressed && bestKnockoutCiv) {
      const usedKnuckles = consumeToolBeltItem(p, "brass_knuckles");
      const koDuration = TUNING.civKnockoutDuration + (usedKnuckles ? 30 : 0);
      if (bestKnockoutIsCop) {
        bestKnockoutCiv.knockoutTimer = koDuration;
        bestKnockoutCiv.aiming = false;
        bestKnockoutCiv.aimWindup = 0;
        bestKnockoutCiv.hasNightstickDrawn = false;
        bestKnockoutCiv.nightstickState = "idle";
        bestKnockoutCiv.nightstickTimer = 0;
        bestKnockoutCiv.captureProgress = 0;
        bestKnockoutCiv.breachDoorId = null;
        bestKnockoutCiv.breachProgress = 0;
        const killHeatBase = TUNING.copKillHeat != null ? TUNING.copKillHeat : 50;
        const koHeat = Math.round(killHeatBase * 0.5);
        state.committedCrime = true;
        state.recentCrimeEvent = { x: p.x, y: p.y, time: state.time, kind: "knockout" };
        addHeat(state, koHeat, bestKnockoutCiv.x, bestKnockoutCiv.y);
        addPopup(
          state,
          bestKnockoutCiv.x,
          bestKnockoutCiv.y - 20,
          usedKnuckles ? `COP KNOCKED OUT! (${koDuration}s · KNUCKLES)` : `COP KNOCKED OUT! (${koDuration}s)`,
          usedKnuckles ? "#f59e0b" : "#38bdf8"
        );
        state.events.push({ type: "knockout" });
        bestKnockoutCiv = null;
      } else {
        const wasCalling = Boolean(bestKnockoutCiv.calling);
        bestKnockoutCiv.knockoutTimer = koDuration;
        bestKnockoutCiv.scaredTimer = 0;
        bestKnockoutCiv.calling = false;
        bestKnockoutCiv.callProgress = 0;
        bestKnockoutCiv.callCooldown = 0;
        bestKnockoutCiv.wakeUpCall = false;
        if (bestKnockoutCiv.isRoaming) {
          bestKnockoutCiv.aiState = "routine";
          bestKnockoutCiv.stateTimer = 0;
          bestKnockoutCiv.sprinting = false;
          if (wasCalling) {
            if (state.witnessAlert) {
              state.witnessAlert.feedback = "CALL BROKEN";
              state.witnessAlert.feedbackTimer = 1.8;
            }
            state.events.push({ type: "civ_call_cancel" });
          }
        }
        const witness = findWitnessOfPlayer(state, p, bestKnockoutCiv);
        if (witness) {
          state.committedCrime = true;
          state.recentCrimeEvent = { x: p.x, y: p.y, time: state.time, kind: "knockout" };
          addPopup(state, p.x, p.y - 28, "WITNESSED!", "#fb923c");
        }
        addPopup(
          state,
          bestKnockoutCiv.x,
          bestKnockoutCiv.y - 20,
          usedKnuckles ? `KNOCKED OUT! (${koDuration}s · KNUCKLES)` : `KNOCKED OUT! (${koDuration}s)`,
          usedKnuckles ? "#f59e0b" : "#38bdf8"
        );
        state.events.push({ type: "knockout" });
        bestKnockoutCiv = null;
      }
    }

    const inFence = bp.fenceZone && pointInRect(p.x, p.y, bp.fenceZone);
    const inExtract = bp.extractZone && pointInRect(p.x, p.y, bp.extractZone);
    const totals = calcBagTotals(p, bp);

    const normalizeAng = (a) => {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };
    const solidWalls = bp._solidWalls || (bp._solidWalls = (bp.walls || []).filter((w) => w.kind === "building" || w.kind === "perimeter"));
    let bestLoot = null;
    let bestLootScore = Infinity;
    for (const item of state.loot) {
      if (item.taken) continue;
      if ((item.floor || 0) !== (p.floor || 0)) continue;
      const d = dist(p.x, p.y, item.x, item.y);
      const maxDist = item.onDesk ? 50 : (item.def && item.def.id === "atm_cash" ? 48 : 45);
      if (d > maxDist) continue;
      const angDiff = Math.abs(normalizeAng(Math.atan2(item.y - p.y, item.x - p.x) - p.angle));
      const maxCone = d < 24 ? 1.05 : 0.82;
      if (angDiff > maxCone) continue;
      if (d > 14 && !hasLineOfSight(p.x, p.y, item.x, item.y, solidWalls, [], state.lockedDoors)) continue;
      const score = angDiff * 42 + d * 0.55;
      if (score < bestLootScore) {
        bestLootScore = score;
        bestLoot = item;
      }
    }

    let bestDoor = null;
    let bestDoorD = 56;
    for (const door of state.lockedDoors) {
      if (!door.locked) continue;
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      const d = dist(p.x, p.y, cx, cy);
      if (d < bestDoorD) {
        bestDoorD = d;
        bestDoor = door;
      }
    }

    let bestPanel = null;
    let bestPanelD = 54;
    for (const sp of state.securityPanels || []) {
      if (sp.disabled) continue;
      if (sp.structureRect && pointInRect(p.x, p.y, sp.structureRect)) continue;
      const d = dist(p.x, p.y, sp.x, sp.y);
      if (d < bestPanelD && hasLineOfSight(p.x, p.y, sp.x, sp.y, bp.walls, [], state.lockedDoors)) {
        bestPanelD = d;
        bestPanel = sp;
      }
    }

    let bestSafe = null;
    let bestSafeScore = Infinity;
    for (const sf of state.safes || []) {
      if (sf.unlocked) continue;
      if ((sf.floor || 0) !== (p.floor || 0)) continue;
      const d = dist(p.x, p.y, sf.cx, sf.cy);
      if (d > 56) continue;
      const angDiff = Math.abs(normalizeAng(Math.atan2(sf.cy - p.y, sf.cx - p.x) - p.angle));
      const maxCone = d < 26 ? 1.1 : 0.85;
      if (angDiff > maxCone) continue;
      if (d > 16 && !hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, sf.cx, sf.cy, sf.floor || 0, solidWalls, [], state.lockedDoors)) continue;
      const score = angDiff * 40 + d * 0.55;
      if (score < bestSafeScore) {
        bestSafeScore = score;
        bestSafe = sf;
      }
    }

    let bestSearchable = null;
    let bestSearchableScore = Infinity;
    let bestSearchedFallback = null;
    let bestSearchedScore = Infinity;
    for (const sr of state.searchables || []) {
      if ((sr.floor || 0) !== (p.floor || 0)) continue;
      const d = dist(p.x, p.y, sr.cx, sr.cy);
      if (d > 52) continue;
      const angDiff = Math.abs(normalizeAng(Math.atan2(sr.cy - p.y, sr.cx - p.x) - p.angle));
      const maxCone = d < 26 ? 1.1 : 0.85;
      if (angDiff > maxCone) continue;
      if (d > 16 && !hasFloorAwareLOS(bp, p.x, p.y, p.floor || 0, sr.cx, sr.cy, sr.floor || 0, solidWalls, [], state.lockedDoors)) continue;
      const score = angDiff * 40 + d * 0.55;
      if (!sr.searched) {
        if (score < bestSearchableScore) {
          bestSearchableScore = score;
          bestSearchable = sr;
        }
      } else if (score < bestSearchedScore) {
        bestSearchedScore = score;
        bestSearchedFallback = sr;
      }
    }

    let bestVending = null;
    let bestVendingScore = Infinity;
    for (const vm of state.vendingMachines || []) {
      if (vm.looted) continue;
      if ((vm.floor || 0) !== (p.floor || 0)) continue;
      const d = dist(p.x, p.y, vm.cx, vm.cy);
      if (d > 52) continue;
      const angDiff = Math.abs(normalizeAng(Math.atan2(vm.cy - p.y, vm.cx - p.x) - p.angle));
      const maxCone = d < 26 ? 1.1 : 0.85;
      if (angDiff > maxCone) continue;
      if (d > 16 && !hasLineOfSight(p.x, p.y, vm.cx, vm.cy, solidWalls, [], state.lockedDoors)) continue;
      const score = angDiff * 40 + d * 0.55;
      if (score < bestVendingScore) {
        bestVendingScore = score;
        bestVending = vm;
      }
    }

    // Priority: Loot -> Safe -> closer of (Security Panel, Locked Back Door) -> Unsearched Cabinet -> Fence -> Extract -> Searched Cabinet
    const choosePanel = bestPanel && (!bestDoor || bestPanelD <= bestDoorD);
    const searchableLabel = (sr) => {
      if (!sr) return "Container";
      if (sr.propStyle === "filing_cabinet") return "Filing Cabinet";
      if (sr.propKind === "desk") return "Desk";
      if (sr.propKind === "dresser") return "Dresser";
      if (sr.propKind === "nightstand") return "Nightstand";
      if (sr.propKind === "locker") return "Locker";
      return "Cabinet";
    };
    if (bestLoot) {
      const isCash = bestLoot.def.kind === "cash";
      const full = !isCash && p.bag.length >= p.stats.bagSlots;
      const vaultRoom = findVaultRoomAt(bp, bestLoot.x, bestLoot.y);
      const isVaultLoot = Boolean(vaultRoom) || bestLoot.roomKind === "vault";
      const lootHasSecurity = lotHasSecuritySystem(bp, bestLoot.lotId) || Boolean(bestLoot.def && bestLoot.def.id === "atm_cash");
      const wouldAlarm =
        bestLoot.alarmed === false
          ? false
          : (lootHasSecurity &&
            !isBuildingSecurityDisabled(state, bestLoot.lotId, bestLoot.x, bestLoot.y) &&
            (bestLoot.inGlassCase ? isVaultLoot : (isVaultLoot || bestLoot.def.value >= 680)));
      const rarityLevel = bestLoot.def.rarity || 1;
      const rarityMeta = (window.TF.config.RARITY_INFO && window.TF.config.RARITY_INFO[rarityLevel]) || { name: "Common", color: "#94a3b8" };
      const canSilentPick = wouldAlarm && hasToolBeltItem(p, "silent_lockpick");
      state.targetedLoot = {
        id: bestLoot.id,
        name: bestLoot.def.name,
        value: bestLoot.def.value,
        rarity: rarityLevel,
        rarityName: rarityMeta.name,
        rarityColor: rarityMeta.color,
        kind: bestLoot.def.kind,
        category: bestLoot.def.category,
        isCash,
        isHot: bestLoot.def.kind === "hot",
        inGlassCase: Boolean(bestLoot.inGlassCase),
        caseBroken: Boolean(bestLoot.caseBroken),
        wouldAlarm,
        canSilentPick,
        bagFull: full
      };
      if (full) {
        p.activeAction = null;
      } else {
        if (input.interact) {
          const duration = bestLoot.def.lootTime / p.stats.lootSpeedMult;
          if (!p.activeAction || p.activeAction.kind !== "loot" || p.activeAction.targetId !== bestLoot.id) {
            p.activeAction = { kind: "loot", targetId: bestLoot.id, label: bestLoot.def.name, progress: 0, duration };
          }
          p.activeAction.progress += dt / p.activeAction.duration;
          // Starting to steal in a shop alerts any un-scared civilian inside
          alertCiviliansOnTheft(state, bestLoot.lotId, p.x, p.y);
          if (p.activeAction.progress >= 1) {
            bestLoot.taken = true;
            if (bestLoot.inGlassCase && !bestLoot.caseBroken) {
              bestLoot.caseBroken = true;
              if (bestLoot.glassCaseId) {
                for (let li = 0; li < state.loot.length; li++) {
                  if (state.loot[li].glassCaseId === bestLoot.glassCaseId) {
                    state.loot[li].caseBroken = true;
                  }
                }
              }
              emitNoise(state, bestLoot.x, bestLoot.y, 240, true);
              state.recentCrimeEvent = { x: bestLoot.x, y: bestLoot.y, time: state.time, kind: "glass" };
              addPopup(state, bestLoot.x, bestLoot.y - 22, "CASE SHATTERED!", "#7dd3fc");
              state.events.push({ type: "window_break" });
              if (!state.glassShards) state.glassShards = [];
              const tints = ["#e0f2fe", "#bae6fd", "#7dd3fc"];
              const shardCount = 18;
              for (let si = 0; si < shardCount; si++) {
                const ang = (si / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
                const spd = 48 + Math.random() * 115;
                const sides = Math.random() < 0.6 ? 3 : 4;
                const baseR = 2.0 + Math.random() * 4.2;
                const pts = [];
                for (let v = 0; v < sides; v++) {
                  const va = (v / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
                  const vr = baseR * (0.55 + Math.random() * 0.55);
                  pts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
                }
                pushGlassShard(state, {
                  x: bestLoot.x + Math.cos(ang) * 6,
                  y: bestLoot.y + Math.sin(ang) * 6,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  rot: Math.random() * Math.PI * 2,
                  vrot: (Math.random() - 0.5) * 14,
                  pts,
                  alpha: 0.58 + Math.random() * 0.28,
                  tint: tints[si % tints.length],
                  settleTime: 0.2 + Math.random() * 0.12
                });
              }
            }
            if (isCash) {
              p.cashCollected += bestLoot.def.value;
            } else {
              p.bag.push({ ...bestLoot.def });
            }
            if (findWitnessOfPlayer(state, p)) {
              state.committedCrime = true;
              addHeat(state, bestLoot.def.heatGain * (p.sneaking ? 0.72 : 1), bestLoot.x, bestLoot.y);
            }
            alertCiviliansOnTheft(state, bestLoot.lotId, bestLoot.x, bestLoot.y);
            if (wouldAlarm) {
              if (consumeToolBeltItem(p, "silent_lockpick")) {
                addPopup(state, bestLoot.x, bestLoot.y - 30, "ALARM BYPASSED!", "#38bdf8");
                state.events.push({ type: "unlock" });
              } else if (vaultRoom) {
                triggerVaultAlarm(state, vaultRoom, bestLoot.x, bestLoot.y);
              } else {
                addHeat(state, 16, bestLoot.x, bestLoot.y);
                emitNoise(state, bestLoot.x, bestLoot.y, 260, true);
                dispatchNearestCruiser(state, bestLoot.x, bestLoot.y, bestLoot.inGlassCase ? "glass_case_alarm" : "loot_alarm");
                addPopup(state, bestLoot.x, bestLoot.y - 30, "ALARM!", "#f87171");
                state.events.push({ type: "alert" });
              }
            }
            addPopup(
              state,
              bestLoot.x,
              bestLoot.y - 8,
              isCash ? `+$${bestLoot.def.value}` : `+${bestLoot.def.name}`,
              bestLoot.def.color
            );
            state.events.push({ type: "loot" });
            p.activeAction = null;
          }
        } else {
          p.activeAction = null;
        }
      }
    } else if (bestSafe) {
      const cfgP3 = window.TF.config;
      const keyName = cfgP3.formatKeyName ? cfgP3.formatKeyName(bestSafe.archetypeKey) : bestSafe.archetypeKey;
      const keyIdx = Array.isArray(p.runKeys) ? p.runKeys.indexOf(bestSafe.archetypeKey) : -1;
      if (keyIdx < 0) {
        state.targetedInteract = {
          kind: "safe_locked",
          keyCap: "🔒",
          title: "LOCKED SAFE",
          subtitle: `REQUIRES ${keyName}`,
          accentColor: "#f87171",
          progress: 0
        };
        if (input.interactPressed) {
          addPopup(state, bestSafe.cx, bestSafe.cy - 18, `REQUIRES ${keyName}`, "#f87171");
          state.events.push({ type: "safe_locked" });
        }
        p.activeAction = null;
      } else {
        const curProg =
          p.activeAction && p.activeAction.kind === "unlock_safe" && p.activeAction.targetId === bestSafe.id
            ? p.activeAction.progress
            : 0;
        state.targetedInteract = {
          kind: "safe_unlock",
          keyCap: "E",
          title: "LOCKED SAFE",
          subtitle: `HOLD TO UNLOCK (${keyName})`,
          accentColor: "#f5b942",
          progress: curProg
        };
        if (input.interact) {
          const duration = cfgP3.SAFE_UNLOCK_TIME || 1.5;
          if (!p.activeAction || p.activeAction.kind !== "unlock_safe" || p.activeAction.targetId !== bestSafe.id) {
            p.activeAction = {
              kind: "unlock_safe",
              targetId: bestSafe.id,
              label: "Unlocking Safe...",
              progress: 0,
              duration
            };
          }
          p.activeAction.progress += dt / p.activeAction.duration;
          state.targetedInteract.progress = Math.min(1, p.activeAction.progress);
          if (p.activeAction.progress >= 1) {
            p.runKeys.splice(keyIdx, 1);
            p.keysUsedThisRun = (p.keysUsedThisRun || 0) + 1;
            bestSafe.unlocked = true;
            const sfRng = window.TF.rng.createRng(bestSafe.rollSeed || bestSafe.id);
            const tier = Math.max(1, Math.min(4, bestSafe.tier || 1));
            const payCfg = (cfgP3.SAFE_PAYLOAD_BY_TIER && cfgP3.SAFE_PAYLOAD_BY_TIER[tier]) || { cashRange: [500, 1100], itemCount: 1 };
            const maxCashCap = tier >= 4 ? 3500 : 2000;
            const cashAmt = Math.max(500, Math.min(maxCashCap, Math.round(sfRng.range(payCfg.cashRange[0], payCfg.cashRange[1]))));
            p.cashCollected += cashAmt;
            const bTypeSafe = bestSafe.buildingType || (bestSafe.archetypeKey ? bestSafe.archetypeKey.split(":")[0] : "");
            const rawPool = (cfgP3.SAFE_BUILDING_LOOT_POOLS && cfgP3.SAFE_BUILDING_LOOT_POOLS[bTypeSafe]) || [];
            let validPool = rawPool.filter((id) => cfgP3.ITEMS[id] && (cfgP3.ITEMS[id].rarity || 0) >= 3);
            if (!validPool.length) {
              validPool = (cfgP3.SAFE_T3_GLOBAL_POOL && cfgP3.SAFE_T3_GLOBAL_POOL.length)
                ? cfgP3.SAFE_T3_GLOBAL_POOL
                : Object.values(cfgP3.ITEMS).filter((it) => it && it.kind !== "cash" && (it.rarity || 0) >= 3).map((it) => it.id);
            }
            const itemId = sfRng.pick(validPool);
            const def = cfgP3.ITEMS[itemId];
            const gainedNames = [];
            if (def) {
              if (def.kind === "cash") {
                p.cashCollected += def.value;
                gainedNames.push(`+$${def.value}`);
              } else if (p.bag.length < p.stats.bagSlots) {
                p.bag.push({ ...def });
                gainedNames.push(def.name);
              } else {
                p.cashCollected += def.value;
                gainedNames.push(`+$${def.value}`);
              }
            }
            const bonusChance = payCfg.bonusKeyChance != null
              ? payCfg.bonusKeyChance
              : (cfgP3.SAFE_BONUS_KEY_CHANCE != null ? cfgP3.SAFE_BONUS_KEY_CHANCE : 0.05);
            const bonusKey = sfRng.next() < bonusChance ? cfgP3.rollKeyDrop(sfRng, tier) : null;
            if (bonusKey) {
              if (!Array.isArray(p.runKeys)) p.runKeys = [];
              if (!Array.isArray(p.keysFoundThisRun)) p.keysFoundThisRun = [];
              p.runKeys.push(bonusKey);
              p.keysFoundThisRun.push(bonusKey);
              state.events.push({ type: "key_found" });
              addPopup(state, bestSafe.cx, bestSafe.cy - 34, `+BONUS ${cfgP3.formatKeyName(bonusKey)}`, "#fde047");
            }
            bestSafe.lastReward = {
              cash: cashAmt,
              itemId: def ? def.id : null,
              itemRarity: def ? (def.rarity || 0) : 0,
              bonusKey
            };
            const summary = gainedNames.length ? `+$${cashAmt} & ${gainedNames.join(", ")}` : `+$${cashAmt}`;
            addPopup(state, bestSafe.cx, bestSafe.cy - 20, `SAFE OPENED! ${summary}`, "#f5b942");
            state.events.push({ type: "safe_unlock" });
            p.activeAction = null;
          }
        } else {
          p.activeAction = null;
        }
      }
    } else if (choosePanel) {
      const { ITEMS } = window.TF.config;
      const hasZapper = hasToolBeltItem(p, "zapper");
      state.prompt = {
        key: "E",
        text: hasZapper ? "Hold to hack Security Panel (2× Zapper · Opens Doors)" : "Hold to disable Security Panel"
      };
      if (input.interact) {
        const duration = ITEMS.atm_cash.lootTime / (p.stats.lootSpeedMult * (hasZapper ? 2 : 1));
        if (!p.activeAction || p.activeAction.kind !== "panel" || p.activeAction.targetId !== bestPanel.id) {
          p.activeAction = {
            kind: "panel",
            targetId: bestPanel.id,
            label: "Disabling Panel...",
            progress: 0,
            duration
          };
        } else {
          p.activeAction.duration = duration;
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        alertCiviliansOnTheft(state, bestPanel.lotId, p.x, p.y);
        if (p.activeAction.progress >= 1) {
          if (findWitnessOfPlayer(state, p)) {
            state.committedCrime = true;
          }
          const usedZapper = hasZapper && consumeToolBeltItem(p, "zapper");
          disableSecurityPanel(state, bestPanel, usedZapper);
          p.activeAction = null;
        }
      } else {
        p.activeAction = null;
      }
    } else if (bestDoor) {
      const observer = findObserverOfPlayer(state, p);
      const dcx = bestDoor.x + bestDoor.w / 2;
      const dcy = bestDoor.y + bestDoor.h / 2;
      const doorAlarmed = Boolean(
        bestDoor.isExterior &&
        lotHasSecuritySystem(bp, bestDoor.lotId) &&
        !isBuildingSecurityDisabled(state, bestDoor.lotId, dcx, dcy)
      );
      const hasSpeedPick = hasToolBeltItem(p, "speed_lockpick");
      const speedHint = !observer && hasSpeedPick ? " · 2× Speed Pick" : "";
      state.prompt = {
        key: "E",
        text: observer
          ? `Can't pick unseen! (${observer.kind} has sight!)`
          : doorAlarmed
          ? `Hold to pick ${bestDoor.label} (ALARMED!)${speedHint}`
          : `Hold to pick ${bestDoor.label} (stay unseen)${speedHint}`
      };
      if (input.interact) {
        if (observer) {
          // Caught trying to pick a lock in plain sight!
          state.committedCrime = true;
          addHeat(state, 20, p.x, p.y);
          emitNoise(state, p.x, p.y, 300, true);
          addPopup(state, p.x, p.y - 24, "CAUGHT PICKING!", "#f87171");
          state.events.push({ type: "alert" });
          if (observer.kind === "cop") {
            observer.entity.state = "chase";
            observer.entity.lastSeenX = p.x;
            observer.entity.lastSeenY = p.y;
            observer.entity.searchTimer = 5;
          }
          p.activeAction = null;
        } else {
          const duration = bestDoor.pickTime / (p.stats.lootSpeedMult * (hasSpeedPick ? 2 : 1));
          if (!p.activeAction || p.activeAction.kind !== "lockpick" || p.activeAction.targetId !== bestDoor.id) {
            p.activeAction = { kind: "lockpick", targetId: bestDoor.id, label: "Picking Lock...", progress: 0, duration };
          } else {
            p.activeAction.duration = duration;
          }
          p.activeAction.progress += dt / p.activeAction.duration;
          alertCiviliansOnTheft(state, bestDoor.lotId, p.x, p.y);
          if (p.activeAction.progress >= 1) {
            if (findWitnessOfPlayer(state, p)) {
              state.committedCrime = true;
            }
            bestDoor.locked = false;
            if (hasSpeedPick && consumeToolBeltItem(p, "speed_lockpick")) {
              addPopup(state, dcx, bestDoor.y - 24, "2× SPEED PICK!", "#f5b942");
            }
            if (doorAlarmed) {
              triggerDoorAlarm(state, bestDoor, dcx, dcy);
            } else {
              addPopup(state, dcx, bestDoor.y - 10, "UNLOCKED!", "#34d399");
              state.events.push({ type: "unlock" });
            }
            p.activeAction = null;
          }
        }
      } else {
        p.activeAction = null;
      }
    } else if (bestVending) {
      const curProg =
        p.activeAction && p.activeAction.kind === "vending" && p.activeAction.targetId === bestVending.id
          ? p.activeAction.progress
          : 0;
      state.targetedInteract = {
        kind: "vending",
        keyCap: "E",
        title: "VENDING MACHINE",
        subtitle: "HOLD TO PRY CASH",
        accentColor: "#34d399",
        progress: curProg
      };
      if (input.interact) {
        const duration = 1.2 / (p.stats.lootSpeedMult || 1);
        if (!p.activeAction || p.activeAction.kind !== "vending" || p.activeAction.targetId !== bestVending.id) {
          p.activeAction = {
            kind: "vending",
            targetId: bestVending.id,
            label: "Prying Vending Machine...",
            progress: 0,
            duration
          };
        } else {
          p.activeAction.duration = duration;
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        state.targetedInteract.progress = Math.min(1, p.activeAction.progress);
        if (p.activeAction.progress >= 1) {
          bestVending.looted = true;
          const cashAmt = bestVending.cashValue || 60;
          p.cashCollected += cashAmt;
          addPopup(state, bestVending.cx, bestVending.cy - 18, `+$${cashAmt}`, "#4ade80");
          state.events.push({ type: "loot" });
          p.activeAction = null;
        }
      } else {
        p.activeAction = null;
      }
    } else if (bestSearchable) {
      const cfgP3 = window.TF.config;
      const sCfg = cfgP3.SEARCHABLE_CONFIG || {
        searchTime: 1.3,
        cashRangeByTier: { 1: [15, 40], 2: [25, 60], 3: [40, 80] },
        smallLootPool: ["phone_box", "watch_tray", "cash_box"]
      };
      const curProg =
        p.activeAction && p.activeAction.kind === "search" && p.activeAction.targetId === bestSearchable.id
          ? p.activeAction.progress
          : 0;
      state.targetedInteract = {
        kind: "searchable",
        keyCap: "E",
        title: searchableLabel(bestSearchable).toUpperCase(),
        subtitle: "HOLD TO SEARCH",
        accentColor: "#38bdf8",
        progress: curProg
      };
      if (input.interact) {
        const duration = sCfg.searchTime || 1.3;
        if (!p.activeAction || p.activeAction.kind !== "search" || p.activeAction.targetId !== bestSearchable.id) {
          p.activeAction = {
            kind: "search",
            targetId: bestSearchable.id,
            label: "Searching...",
            progress: 0,
            duration
          };
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        state.targetedInteract.progress = Math.min(1, p.activeAction.progress);
        if (p.activeAction.progress >= 1) {
          bestSearchable.searched = true;
          const sRng = window.TF.rng.createRng(bestSearchable.rollSeed || bestSearchable.id);
          const r = sRng.next();
          const tier = Math.max(1, Math.min(3, bestSearchable.tier || 1));
          if (r < 0.45) {
            const cr = (sCfg.cashRangeByTier && sCfg.cashRangeByTier[tier]) || [15, 40];
            const amt = Math.round(sRng.range(cr[0], cr[1]));
            p.cashCollected += amt;
            addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, `+$${amt}`, "#4ade80");
            state.events.push({ type: "search_done" });
          } else if (r < 0.70) {
            const pool = sCfg.smallLootPool || ["phone_box"];
            const itemId = sRng.pick(pool);
            const def = cfgP3.ITEMS[itemId];
            if (!def) {
              p.cashCollected += 25;
              addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, `+$25`, "#4ade80");
              state.events.push({ type: "search_done" });
            } else if (def.kind === "cash") {
              p.cashCollected += def.value;
              addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, `+$${def.value}`, def.color);
              state.events.push({ type: "loot" });
            } else if (p.bag.length < p.stats.bagSlots) {
              p.bag.push({ ...def });
              addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, `+${def.name}`, def.color);
              state.events.push({ type: "loot" });
            } else {
              p.cashCollected += def.value;
              addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, `Bag Full — +$${def.value}`, "#fbbf24");
              state.events.push({ type: "loot" });
            }
          } else if (r < 0.90) {
            const keyId = cfgP3.rollKeyDrop(sRng, tier);
            if (!Array.isArray(p.runKeys)) p.runKeys = [];
            if (!Array.isArray(p.keysFoundThisRun)) p.keysFoundThisRun = [];
            p.runKeys.push(keyId);
            p.keysFoundThisRun.push(keyId);
            const kName = cfgP3.formatKeyName(keyId);
            addPopup(state, bestSearchable.cx, bestSearchable.cy - 16, `+${kName}`, "#f5b942");
            state.events.push({ type: "key_found" });
          } else {
            addPopup(state, bestSearchable.cx, bestSearchable.cy - 14, "Nothing useful", "#94a3b8");
            state.events.push({ type: "search_done" });
          }
          p.activeAction = null;
        }
      } else {
        p.activeAction = null;
      }
    } else if (inFence && totals.hotCount > 0) {
      state.prompt = {
        key: "E",
        text: `Sell ${totals.hotCount} hot item${totals.hotCount > 1 ? "s" : ""} for $${totals.hotAtFence}`
      };
      if (input.interact) {
        if (!p.activeAction || p.activeAction.kind !== "fence") {
          p.activeAction = { kind: "fence", targetId: "fence", label: "Fencing...", progress: 0, duration: TUNING.fenceSellTime };
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        if (p.activeAction.progress >= 1) {
          const baseHot = totals.hotRaw;
          const payout = totals.hotAtFence;
          p.fencedCash += payout;
          p.fenceBonusEarned += Math.max(0, payout - baseHot);
          p.itemsFenced += totals.hotCount;
          p.bag = p.bag.filter((it) => it.kind !== "hot");
          addPopup(state, p.x, p.y - 18, `FENCED +$${payout}!`, "#34d399");
          state.events.push({ type: "fence_sell" });
          // Small risk of drawing attention while stopped at fence
          if (state.heatLevel >= 1) {
            emitNoise(state, p.x, p.y, 175, true);
          }
          p.activeAction = null;
        }
      } else {
        p.activeAction = null;
      }
    } else if (inFence && totals.hotCount === 0) {
      state.prompt = { key: "F", text: "Fence: bring hot goods (phones, watches, gold) here!" };
      p.activeAction = null;
    } else if (inExtract) {
      const heatPenaltyTime = state.heatLevel * 0.45;
      const duration = TUNING.baseExtractTime + heatPenaltyTime;
      if (!p.activeAction || p.activeAction.kind !== "extract") {
        p.activeAction = { kind: "extract", targetId: "extract", label: "Extracting...", progress: 0, duration };
      } else {
        p.activeAction.duration = duration;
      }
      p.activeAction.progress += dt / p.activeAction.duration;
      const rem = Math.max(0, (1 - p.activeAction.progress) * p.activeAction.duration);
      state.prompt = {
        key: "GO",
        text:
          state.heatLevel > 0
            ? `Extracting (${rem.toFixed(1)}s · HOT!)`
            : `Extracting to Hideout (${rem.toFixed(1)}s)`
      };
      if (p.activeAction.progress >= 1) {
        finishExtraction(state, p);
        return;
      }
    } else if (bestSearchedFallback) {
      state.targetedInteract = {
        kind: "searched",
        keyCap: "✓",
        title: searchableLabel(bestSearchedFallback).toUpperCase(),
        subtitle: "SEARCHED",
        accentColor: "#94a3b8",
        progress: 0
      };
      p.activeAction = null;
    } else {
      p.activeAction = null;
    }

    const actKind = p.activeAction && p.activeAction.kind;
    p.stealAnimActive = Boolean(
      p.activeAction &&
      p.activeAction.progress > 0 &&
      (actKind === "loot" || actKind === "search" || actKind === "unlock_safe" || actKind === "lockpick")
    );
    if (p.stealAnimActive) {
      p.stealAnimPhase = (p.stealAnimPhase || 0) + dt * 11.5;
    } else {
      p.stealAnimPhase = 0;
    }

    if (!state.prompt && !state.targetedLoot && bestKnockoutCiv) {
      const hasKnuckles = hasToolBeltItem(p, "brass_knuckles");
      const tgtWord = bestKnockoutIsCop ? "officer" : "civilian";
      state.prompt = {
        key: "V",
        text: hasKnuckles ? `Knock out ${tgtWord} (60s · Brass Knuckles)` : `Knock out ${tgtWord}`
      };
    } else if (!state.prompt && !state.targetedLoot && !p.activeAction && ((p.floor || 0) >= 1 || (p.z || 0) >= 70)) {
      const nearbyUw = findNearbyUpperWindow(bp, p.x, p.y, 50, true);
      if (nearbyUw) {
        state.prompt = { key: "E / V", text: "Breach 2F Window" };
        if (input.interactPressed) {
          breakUpperWindow(state, nearbyUw, p.x, p.y, Math.cos(p.angle), Math.sin(p.angle));
        }
      }
    }
  }

  function finishExtraction(state, p) {
    const { TUNING } = window.TF.config;
    const totals = calcBagTotals(p, state.blueprint);
    const fencedCash = p.fencedCash;
    const cleanCash = totals.cash;
    const rawHotPayout = 0;
    const totalPayout = fencedCash + cleanCash;

    state.mode = "extracted";
    state.result = {
      status: "extracted",
      seed: state.blueprint.seed,
      fencedCash,
      fenceBonusEarned: p.fenceBonusEarned,
      itemsFenced: p.itemsFenced,
      cleanCash,
      rawHotValue: totals.hotRaw,
      rawHotPayout,
      hotLeftUnfenced: totals.hotCount,
      totalPayout,
      peakHeat: state.peakHeatLevel,
      durationSec: Math.round(state.time),
      keysFound: (p.keysFoundThisRun || []).length,
      keysUsed: p.keysUsedThisRun || 0,
      keysExtracted: (p.runKeys || []).length
    };
    state.events.push({ type: "extract" });
  }

  function finishBusted(state, p, cause = "captured") {
    const totals = calcBagTotals(p, state.blueprint);
    const lost = p.fencedCash + totals.cash + totals.hotRaw;
    p.runKeys = [];
    p.runGear = [];
    state.mode = "busted";
    state.result = {
      status: "busted",
      cause,
      seed: state.blueprint.seed,
      fencedCash: p.fencedCash,
      cleanCash: totals.cash,
      rawHotValue: totals.hotRaw,
      totalLost: lost,
      totalPayout: 0,
      peakHeat: state.peakHeatLevel,
      durationSec: Math.round(state.time)
    };
    state.events.push({ type: "busted" });
  }

  function updateCameras(state, dt) {
    const p = state.players[0];
    const bp = state.blueprint;

    for (const cam of state.cameras) {
      if (cam.disabled) continue;
      cam.phase += dt * cam.speed;
      cam.angle = cam.mode === "spin"
        ? cam.baseAngle + cam.phase
        : cam.baseAngle + Math.sin(cam.phase) * cam.sweep;
      cam.alertTimer = Math.max(0, cam.alertTimer - dt);

      const d = dist(cam.x, cam.y, p.x, p.y);
      if (d <= cam.range) {
        const angToP = Math.atan2(p.y - cam.y, p.x - cam.x);
        const halfAng = cam.halfAngle || 0.34;
        if (Math.abs(angleDiff(cam.angle, angToP)) <= halfAng) {
          if (hasFloorAwareLOS(bp, cam.x, cam.y, cam.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)) {
            const activeCrime =
              state.committedCrime ||
              p.aiming ||
              (p.activeAction && (p.activeAction.kind === "loot" || p.activeAction.kind === "lockpick" || p.activeAction.kind === "panel" || p.activeAction.kind === "unlock_safe"));
            if (!activeCrime) continue; // cameras only trigger once you're doing/have done a crime!
            state.spottedThisTick = true;
            if (cam.alertTimer <= 0) {
              cam.alertTimer = 2.6;
              state.committedCrime = true;
              addHeat(state, 16, cam.x, cam.y);
              emitNoise(state, p.x, p.y, 340, true);
              const vaultRoom = findVaultRoomAt(bp, p.x, p.y) || findVaultRoomAt(bp, cam.x, cam.y);
              if (vaultRoom && state.alarmedVaultRooms) {
                state.alarmedVaultRooms.add(vaultRoom.id);
                dispatchNearestCop(state, p.x, p.y, 385, 18.0);
                dispatchNearestCruiser(state, p.x, p.y, "vault_camera");
                addPopup(state, cam.x, cam.y - 16, "VAULT CAMERA!", "#ef4444");
              } else {
                dispatchNearestCruiser(state, p.x, p.y, "camera_alarm");
                addPopup(state, cam.x, cam.y - 16, "CAMERA!", "#fb923c");
              }
              state.events.push({ type: "alert" });
            }
          }
        }
      }
    }
  }

  function updateCivilians(state, dt) {
    const { TUNING } = window.TF.config;
    const p = state.players[0];
    const bp = state.blueprint;
    const playerFlagged = state.committedCrime || state.heat > 0;
    const playerZone = state.playerZoneTier || "public";
    const lootExposed = isPlayerLootExposed(p);
    const hardAlert = playerFlagged || lootExposed || p.aiming || playerZone === "high_security";
    const graceSec = (TUNING && TUNING.softBounceGraceSec) || 3.8;
    if (state.softBounceToastTimer > 0) state.softBounceToastTimer = Math.max(0, state.softBounceToastTimer - dt);
    if (state.softBounceGraceTimer > 0) {
      if (playerZone === "public" && !hardAlert) {
        state.softBounceGraceTimer = 0;
        state.softBounceCivId = null;
      } else {
        state.softBounceGraceTimer = Math.max(0, state.softBounceGraceTimer - dt);
      }
    }
    for (const civ of state.civilians) {
      if (civ.dead) continue;
      if (civ.x !== civ._roomX || civ.y !== civ._roomY) {
        civ.roomId = findRoomIdAt(bp, civ.x, civ.y);
        civ._roomX = civ.x;
        civ._roomY = civ.y;
      }
      if (civ.knockoutTimer > 0) {
        civ.knockoutTimer = Math.max(0, civ.knockoutTimer - dt);
        civ.calling = false;
        civ.callProgress = 0;
        if (civ.knockoutTimer <= 0) {
          civ.calling = true;
          civ.callProgress = 0;
          civ.callCooldown = 0;
          civ.wakeUpCall = true;
          addPopup(state, civ.x, civ.y - 20, "WOKE UP! CALLING COPS!", "#fb923c");
        }
        continue;
      }
      if (civ.scaredTimer > 0) {
        civ.scaredTimer = Math.max(0, civ.scaredTimer - dt);
        civ.calling = false;
        civ.callProgress = 0;
        if (civ.scaredTimer <= 0) {
          civ.calling = true;
          civ.callProgress = 0;
          civ.callCooldown = 0;
          addPopup(state, civ.x, civ.y - 20, "CALLING COPS!", "#fb923c");
        }
        continue;
      }
      if (civ.callCooldown > 0) {
        civ.callCooldown = Math.max(0, civ.callCooldown - dt);
      }
      if (!civ.calling && civ.callCooldown <= 0) {
        const seesP =
          dist(civ.x, civ.y, p.x, p.y) <= TUNING.civDetectRange &&
          hasFloorAwareLOS(bp, civ.x, civ.y, civ.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors);
        if (seesP) {
          if (hardAlert) {
            // Exposed loot (even in Public), active crime, drawn weapon, or High-Security trespass skips soft bounce!
            state.softBounceGraceTimer = 0;
            civ.calling = true;
            civ.callProgress = 0;
            civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);
            addPopup(state, civ.x, civ.y - 20, lootExposed ? "EXPOSED LOOT! CALLING COPS!" : "CALLING COPS!", "#fb923c");
          } else if (playerZone === "restricted" && (civ.floor || 0) === (p.floor || 0)) {
            if (!state.softBounceUsed) {
              state.softBounceUsed = true;
              state.softBounceGraceTimer = graceSec;
              state.softBounceCivId = civ.id;
              state.softBounceToastTimer = graceSec;
              civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);
              addPopup(state, civ.x, civ.y - 22, "STAFF ONLY! STEP BACK!", "#fbbf24");
              state.events.push({ type: "soft_bounce" });
            } else if (state.softBounceGraceTimer <= 0) {
              civ.calling = true;
              civ.callProgress = 0;
              civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);
              addPopup(state, civ.x, civ.y - 20, "TRESPASSING! CALLING COPS!", "#fb923c");
            }
          }
        }
      }
      if (civ.calling) {
        civ.callProgress += dt / TUNING.civCallTime;
        if (civ.callProgress >= 1) {
          const isWakeUpCall = Boolean(civ.wakeUpCall);
          civ.calling = false;
          civ.callProgress = 0;
          civ.callCooldown = 6.0;
          civ.wakeUpCall = false;
          if (!isWakeUpCall) {
            state.committedCrime = true;
            addHeat(state, 24, civ.x, civ.y);
          }
          emitNoise(state, civ.x, civ.y, 380, true);
          dispatchNearestCop(state, civ.x, civ.y, 425, 18.0);
          dispatchNearestCruiser(state, civ.x, civ.y, "civ_call");
          addPopup(state, civ.x, civ.y - 24, "COPS CALLED!", "#f87171");
          if (dist(civ.x, civ.y, p.x, p.y) > 350) {
            addPopup(state, p.x, p.y - 30, "WITNESS CALLED COPS!", "#f87171");
          }
          state.events.push({ type: "alert" });
        }
      }
    }
  }

  function getRoamingVisionRange(state, rangeMult = 1.0) {
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const vCfg = cfg.vision || { range: 260, nightRangeMult: 0.65 };
    const nightFactor = (state.atmosphere && state.atmosphere.nightFactor) || 0;
    const nightMult = vCfg.nightRangeMult != null ? vCfg.nightRangeMult : 0.65;
    return (vCfg.range || 260) * (1 - nightFactor * (1 - nightMult)) * rangeMult;
  }

  function canRoamingCivSeePlayer(state, civ, p, rangeMult = 1.0) {
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const vCfg = cfg.vision || { range: 260, halfAngle: 0.96, peripheralRange: 44 };
    const effRange = getRoamingVisionRange(state, rangeMult);
    const d = dist(civ.x, civ.y, p.x, p.y);
    if (d > effRange) return false;
    const angToP = Math.atan2(p.y - civ.y, p.x - civ.x);
    const inCone = Math.abs(angleDiff(civ.angle, angToP)) <= (vCfg.halfAngle || 0.96) || d <= (vCfg.peripheralRange || 44);
    if (!inCone) return false;
    return hasFloorAwareLOS(state.blueprint, civ.x, civ.y, civ.floor || 0, p.x, p.y, p.floor || 0, state.blueprint.walls, state.smokeClouds, state.lockedDoors);
  }

  function isPlayerCommittingCrimeForWitness(state, p, distToP, effRange) {
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const vCfg = cfg.vision || { closeSprintRange: 135 };
    if (p.aiming || p.gunCooldown > 0.05 || isPlayerLootExposed(p)) return true;
    const act = p.activeAction;
    if (act) {
      if (act.kind === "loot" || act.kind === "vending" || act.kind === "unlock_safe" || act.kind === "lockpick" || act.kind === "panel") return true;
      if (act.kind === "search") {
        const bp = state.blueprint;
        if (findVaultRoomAt(bp, p.x, p.y)) return true;
        if (isInsideResidentialBuilding(bp, p.x, p.y, 0)) return true;
        const rId = findRoomIdAt(bp, p.x, p.y);
        if (rId) {
          const rm = (bp.rooms || []).find((r) => r.id === rId);
          if (rm && rm.kind !== "main") return true;
        }
      }
    }
    const rce = state.recentCrimeEvent;
    if (rce && (state.time - rce.time) <= 2.5 && dist(p.x, p.y, rce.x, rce.y) <= (effRange + 80)) {
      return true;
    }
    if (p.sprinting && state.heatLevel >= 1 && distToP <= (vCfg.closeSprintRange || 135)) {
      return true;
    }
    return false;
  }

  function isShopDoorwayLocked(state, anchor) {
    if (!anchor) return true;
    const lDoors = state.lockedDoors || [];
    for (let i = 0; i < lDoors.length; i++) {
      const ld = lDoors[i];
      if (!ld.locked) continue;
      if (Math.hypot((ld.x + ld.w * 0.5) - anchor.doorX, (ld.y + ld.h * 0.5) - anchor.doorY) < 28) return true;
    }
    return false;
  }

  function pickNextSidewalkNode(state, civ, fleeFromX, fleeFromY) {
    const bp = state.blueprint;
    const swNodes = bp.sidewalkNodes || [];
    const cur = civ.currentNode != null ? civ.currentNode : nearestSidewalkNode(bp, civ.x, civ.y);
    const rawNbrs = state.sidewalkAdj[cur] || [];
    if (!rawNbrs.length) return cur;
    if (
      fleeFromX == null &&
      civ.role === "civ_jogger" &&
      civ.joggerLoopIdx != null &&
      Array.isArray(bp.parkJoggerLoop) &&
      bp.parkJoggerLoop.length >= 4
    ) {
      const nextIdx = (civ.joggerLoopIdx + 1) % bp.parkJoggerLoop.length;
      const nextId = bp.parkJoggerLoop[nextIdx];
      if (swNodes[nextId]) {
        civ.joggerLoopIdx = nextIdx;
        return nextId;
      }
    }
    const nonPerim = rawNbrs.filter((nid) => swNodes[nid] && !swNodes[nid].isPerimeterSidewalk);
    const poolBase = nonPerim.length ? nonPerim : rawNbrs;

    if (fleeFromX != null && fleeFromY != null) {
      let best = poolBase[0];
      let bestD = -Infinity;
      for (let i = 0; i < poolBase.length; i++) {
        const nid = poolBase[i];
        const sn = swNodes[nid];
        if (!sn) continue;
        let dScore = dist(sn.x, sn.y, fleeFromX, fleeFromY);
        if (nid === civ.prevNode && poolBase.length > 1) dScore -= 40;
        if (dScore > bestD) { bestD = dScore; best = nid; }
      }
      return best;
    }

    const noBack = poolBase.filter((nid) => nid !== civ.prevNode);
    const choices = noBack.length ? noBack : poolBase;
    return choices[Math.floor(civNextRand(civ) * choices.length) % choices.length];
  }

  function moveRoamingCivWithStuckDetour(state, civ, targetX, targetY, speed, dt) {
    const bp = state.blueprint;
    let moveAng = civ.angle;
    if (civ.detourTimer > 0) {
      civ.detourTimer = Math.max(0, civ.detourTimer - dt);
      moveAng = Math.atan2(civ.detourDirY, civ.detourDirX);
      civ.angle += angleDiff(civ.angle, moveAng) * clamp(dt * 9, 0, 1);
      moveEntityWithCollisions(civ, civ.detourDirX * speed, civ.detourDirY * speed, dt, bp, state.lockedDoors);
      if (isInsideResidentialBuilding(bp, civ.x, civ.y, 1)) {
        civ.x = civ.prevX;
        civ.y = civ.prevY;
        civ.detourTimer = 0;
        civ.targetNode = pickNextSidewalkNode(state, civ);
        return;
      }
      if (civ.detourTimer < 0.30 && hasClearWalkLine(state, civ.x, civ.y, targetX, targetY, civ.radius)) {
        civ.detourTimer = 0;
      }
      if (civ.detourTimer === 0) {
        civ.path = null;
        civ.pathTimer = 0;
        civ.progressTimer = 0;
        civ.progressAnchorX = civ.x;
        civ.progressAnchorY = civ.y;
        civ.progressStartDist = dist(civ.x, civ.y, targetX, targetY);
      }
      return;
    }

    let moveX = targetX;
    let moveY = targetY;
    const isInShopMove = civ.shopPhase === "entering" || civ.shopPhase === "exiting";
    if (isInShopMove && state.nav && !hasClearWalkLine(state, civ.x, civ.y, targetX, targetY, civ.radius)) {
      const needReplan =
        !civ.path ||
        civ.pathIndex >= civ.path.length ||
        civ.pathTimer <= 0 ||
        dist(targetX, targetY, civ.pathGoalX, civ.pathGoalY) > 28;
      if (needReplan) {
        civ.path = findPathOnNav(state, civ.x, civ.y, targetX, targetY, false);
        civ.pathIndex = 0;
        civ.pathGoalX = targetX;
        civ.pathGoalY = targetY;
        civ.pathTimer = 0.75;
      }
      if (civ.path && civ.path.length > 0) {
        while (
          civ.pathIndex < civ.path.length - 1 &&
          dist(civ.x, civ.y, civ.path[civ.pathIndex].x, civ.path[civ.pathIndex].y) < 16
        ) {
          civ.pathIndex++;
        }
        if (civ.pathIndex < civ.path.length) {
          moveX = civ.path[civ.pathIndex].x;
          moveY = civ.path[civ.pathIndex].y;
        }
      }
    } else if (!isInShopMove) {
      civ.path = null;
    }

    const dx = moveX - civ.x;
    const dy = moveY - civ.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      moveAng = Math.atan2(dy, dx);
      civ.angle += angleDiff(civ.angle, moveAng) * clamp(dt * 9, 0, 1);
      moveEntityWithCollisions(civ, (dx / d) * speed, (dy / d) * speed, dt, bp, state.lockedDoors);
      if (isInsideResidentialBuilding(bp, civ.x, civ.y, 1)) {
        civ.x = civ.prevX;
        civ.y = civ.prevY;
        civ.targetNode = pickNextSidewalkNode(state, civ);
        civ.shopPhase = "sidewalk";
        civ.shopAnchor = null;
        return;
      }
    }

    const targetKey = `${Math.round(targetX)}_${Math.round(targetY)}`;
    if (civ.progressTargetKey !== targetKey) {
      civ.progressTargetKey = targetKey;
      civ.progressTimer = 0;
      civ.progressAnchorX = civ.x;
      civ.progressAnchorY = civ.y;
      civ.progressStartDist = dist(civ.x, civ.y, targetX, targetY);
    }
    civ.progressTimer = (civ.progressTimer || 0) + dt;
    if (civ.progressTimer >= 0.5) {
      const netDisp = dist(civ.x, civ.y, civ.progressAnchorX, civ.progressAnchorY);
      const curTargetDist = dist(civ.x, civ.y, targetX, targetY);
      const forwardProgress = civ.progressStartDist - curTargetDist;
      if (netDisp < speed * 0.5 * 0.28 || forwardProgress < speed * 0.5 * 0.18) {
        civ.stuckCount = (civ.stuckCount || 0) + 1;
        civ.detourActivations = (civ.detourActivations || 0) + 1;
        const fdx = targetX - civ.x;
        const fdy = targetY - civ.y;
        const fd = Math.hypot(fdx, fdy);
        const fx = fd > 1 ? fdx / fd : Math.cos(moveAng);
        const fy = fd > 1 ? fdy / fd : Math.sin(moveAng);
        const lx = -fy;
        const ly = fx;

        const scoreSide = (s) => {
          const perpOk = hasClearWalkLine(state, civ.x, civ.y, civ.x + lx * s * 30, civ.y + ly * s * 30, civ.radius);
          const diagLen = Math.hypot(lx * s * 0.85 + fx * 0.52, ly * s * 0.85 + fy * 0.52) || 1;
          const ddx = (lx * s * 0.85 + fx * 0.52) / diagLen;
          const ddy = (ly * s * 0.85 + fy * 0.52) / diagLen;
          const diagOk = hasClearWalkLine(state, civ.x, civ.y, civ.x + ddx * 34, civ.y + ddy * 34, civ.radius);
          return { perpOk, diagOk, score: (perpOk ? 1 : 0) + (diagOk ? 2 : 0) };
        };
        const leftEval = scoreSide(1);
        const rightEval = scoreSide(-1);
        let sideSign;
        if (leftEval.score > rightEval.score) sideSign = 1;
        else if (rightEval.score > leftEval.score) sideSign = -1;
        else sideSign = civ.detourSide ? -civ.detourSide : ((civ.variantIdx & 1) ? 1 : -1);
        civ.detourSide = sideSign;
        const chosenEval = sideSign === 1 ? leftEval : rightEval;
        const rx = chosenEval.diagOk ? (lx * sideSign * 0.88 + fx * 0.47) : (lx * sideSign * 0.92 - fx * 0.39);
        const ry = chosenEval.diagOk ? (ly * sideSign * 0.88 + fy * 0.47) : (ly * sideSign * 0.92 - fy * 0.39);
        const rLen = Math.hypot(rx, ry) || 1;
        civ.detourDirX = rx / rLen;
        civ.detourDirY = ry / rLen;
        civ.detourTimer = 0.45;
        civ.path = null;
        civ.pathTimer = 0;

        if (civ.stuckCount >= 3) {
          civ.stuckCount = 0;
          civ.detourTimer = 0;
          civ.path = null;
          civ.pathTimer = 0;
          if (civ.shopPhase !== "sidewalk") {
            civ.shopPhase = "sidewalk";
            civ.shopAnchor = null;
            civ.shopCooldown = 14.0;
          }
          civ.currentNode = nearestSidewalkNode(bp, civ.x, civ.y);
          civ.prevNode = civ.targetNode;
          civ.targetNode = pickNextSidewalkNode(state, civ);
        }
      } else {
        civ.stuckCount = 0;
      }
      civ.progressTimer = 0;
      civ.progressAnchorX = civ.x;
      civ.progressAnchorY = civ.y;
      civ.progressStartDist = dist(civ.x, civ.y, targetX, targetY);
    }
  }

  function updateRoamingCivilians(state, dt) {
    const list = state.roamingCivs;
    if (!list || !list.length) {
      if (state.witnessAlert) {
        state.witnessAlert.active = false;
        if (state.witnessAlert.feedbackTimer > 0) {
          state.witnessAlert.feedbackTimer = Math.max(0, state.witnessAlert.feedbackTimer - dt);
          if (state.witnessAlert.feedbackTimer <= 0) state.witnessAlert.feedback = null;
        }
      }
      return;
    }

    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.civilians) || {};
    const speeds = cfg.speeds || {
      civ_commuter: 68,
      civ_shopper: 56,
      civ_jogger: 108,
      rainHurryMult: 1.22,
      stormHurryMult: 1.38,
      flee: 148,
      callingBackpedal: 22
    };
    const browseCfg = cfg.shopBrowse || { minSec: 6.0, maxSec: 12.0, visitChanceAtNode: 0.38, cooldownSec: 22.0, maxAnchorDist: 380 };
    const startledDur = cfg.startledDuration != null ? cfg.startledDuration : 0.6;
    const callDur = cfg.callDuration != null ? cfg.callDuration : 2.8;
    const callCooldownSec = cfg.callCooldownSec != null ? cfg.callCooldownSec : 8.0;
    const fleeDur = cfg.fleeDurationSec != null ? cfg.fleeDurationSec : 12.0;

    const bp = state.blueprint;
    const p = state.players[0];
    const swNodes = bp.sidewalkNodes || [];
    const weather = (state.atmosphere && state.atmosphere.weather && state.atmosphere.weather.current) || "sunny";
    const weatherSpeedMult =
      weather === "thunderstorm"
        ? (speeds.stormHurryMult || 1.38)
        : (weather === "rain" || weather === "snow")
        ? (speeds.rainHurryMult || 1.22)
        : 1.0;

    let urgentCallingCiv = null;

    for (let i = 0; i < list.length; i++) {
      const civ = list[i];
      if (civ.dead) continue;
      civ.prevX = civ.x;
      civ.prevY = civ.y;
      civ.pathTimer = Math.max(0, (civ.pathTimer || 0) - dt);
      civ.shopCooldown = Math.max(0, (civ.shopCooldown || 0) - dt);
      civ.callCooldown = Math.max(0, (civ.callCooldown || 0) - dt);

      if (civ.knockoutTimer > 0) {
        civ.knockoutTimer = Math.max(0, civ.knockoutTimer - dt);
        civ.calling = false;
        civ.callProgress = 0;
        civ.sprinting = false;
        civ.strideAmp = 0;
        if (civ.knockoutTimer <= 0) {
          civ.aiState = "routine";
          civ.callCooldown = 4.0;
        }
        continue;
      }

      const dToP = dist(civ.x, civ.y, p.x, p.y);
      const effRange = getRoamingVisionRange(state, 1.0);

      // --- 4-State Witness Machine ---
      if (civ.aiState === "routine") {
        civ.sprinting = false;
        civ.calling = false;
        civ.callProgress = 0;
        if (
          civ.callCooldown <= 0 &&
          canRoamingCivSeePlayer(state, civ, p, 1.0) &&
          isPlayerCommittingCrimeForWitness(state, p, dToP, effRange)
        ) {
          civ.aiState = "startled";
          civ.stateTimer = startledDur;
          civ.lastKnownCrimeX = p.x;
          civ.lastKnownCrimeY = p.y;
          civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);
          if (civ.shopPhase === "browsing") {
            civ.shopPhase = "exiting";
            civ.shopStep = 0;
          }
          addPopup(state, civ.x, civ.y - 20, "!", "#fde047");
          state.events.push({ type: "civ_gasp" });
        }
      } else if (civ.aiState === "startled") {
        civ.sprinting = false;
        civ.calling = false;
        civ.angle += angleDiff(civ.angle, Math.atan2(p.y - civ.y, p.x - civ.x)) * clamp(dt * 14, 0, 1);
        civ.stateTimer -= dt;
        if (civ.stateTimer <= 0) {
          const stillSees = dToP <= effRange * 1.1 && hasFloorAwareLOS(bp, civ.x, civ.y, civ.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors);
          if (stillSees) {
            civ.aiState = "calling";
            civ.calling = true;
            civ.callProgress = 0;
            civ.stateTimer = callDur;
            civ.dialBeepTimer = 0.85;
            civ.lastKnownCrimeX = p.x;
            civ.lastKnownCrimeY = p.y;
            state.events.push({ type: "civ_dial" });
          } else {
            civ.aiState = "fleeing";
            civ.calling = false;
            civ.callProgress = 0;
            civ.callCooldown = callCooldownSec;
            civ.stateTimer = 8.0;
            civ.sprinting = true;
          }
        }
      } else if (civ.aiState === "calling") {
        civ.sprinting = false;
        civ.calling = true;
        const angToP = Math.atan2(p.y - civ.y, p.x - civ.x);
        civ.angle += angleDiff(civ.angle, angToP) * clamp(dt * 12, 0, 1);

        // Slow nervous backpedal away from player while holding phone
        const backSpeed = speeds.callingBackpedal || 22;
        moveEntityWithCollisions(civ, -Math.cos(angToP) * backSpeed, -Math.sin(angToP) * backSpeed, dt, bp, state.lockedDoors);
        if (isInsideResidentialBuilding(bp, civ.x, civ.y, 1)) {
          civ.x = civ.prevX;
          civ.y = civ.prevY;
        }

        civ.dialBeepTimer -= dt;
        if (civ.dialBeepTimer <= 0) {
          civ.dialBeepTimer = 0.9;
          state.events.push({ type: "civ_dial" });
        }

        // LOS-break / smoke counterplay: cancel call immediately with zero Heat & zero dispatch!
        const hasLosNow =
          dToP <= effRange * 1.15 &&
          hasFloorAwareLOS(bp, civ.x, civ.y, civ.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors);
        if (!hasLosNow) {
          civ.aiState = "fleeing";
          civ.calling = false;
          civ.callProgress = 0;
          civ.callCooldown = callCooldownSec;
          civ.stateTimer = 10.0;
          civ.sprinting = true;
          if (state.witnessAlert) {
            state.witnessAlert.feedback = "CALL BROKEN";
            state.witnessAlert.feedbackTimer = 2.0;
          }
          addPopup(state, civ.x, civ.y - 22, "CALL BROKEN!", "#34d399");
          state.events.push({ type: "civ_call_cancel" });
        } else {
          civ.lastKnownCrimeX = p.x;
          civ.lastKnownCrimeY = p.y;
          civ.callProgress += dt / callDur;
          civ.stateTimer = Math.max(0, callDur * (1 - civ.callProgress));
          if (civ.callProgress >= 1) {
            civ.aiState = "fleeing";
            civ.calling = false;
            civ.callProgress = 0;
            civ.callCooldown = 14.0;
            civ.stateTimer = fleeDur;
            civ.sprinting = true;
            state.committedCrime = true;
            const targetLevel = Math.min(4, Math.max(1, state.heatLevel + 1));
            const deltaHeat = Math.max(cfg.callHeatAmount || 24, minHeatForStars(targetLevel) - state.heat);
            addHeat(state, deltaHeat, civ.lastKnownCrimeX, civ.lastKnownCrimeY);
            dispatchNearestCop(state, civ.lastKnownCrimeX, civ.lastKnownCrimeY, cfg.callDispatchRadius || 520, 18.0);
            dispatchNearestCruiser(state, civ.lastKnownCrimeX, civ.lastKnownCrimeY, "witness_call");
            emitNoise(state, civ.lastKnownCrimeX, civ.lastKnownCrimeY, 380, true);
            if (state.witnessAlert) {
              state.witnessAlert.feedback = "WITNESS REPORTED!";
              state.witnessAlert.feedbackTimer = 2.4;
            }
            addPopup(state, civ.x, civ.y - 24, "WITNESS REPORTED!", "#ef4444");
            state.events.push({ type: "civ_report" });
          } else if (!urgentCallingCiv || civ.callProgress > urgentCallingCiv.callProgress) {
            urgentCallingCiv = civ;
          }
        }
      } else if (civ.aiState === "fleeing") {
        civ.sprinting = true;
        civ.calling = false;
        civ.callProgress = 0;
        civ.stateTimer -= dt;
        if (civ.stateTimer <= 0 && dToP > 260) {
          civ.aiState = "routine";
          civ.sprinting = false;
        }
      }

      // --- Movement Execution ---
      const baseSpeed = speeds[civ.role] || speeds.civ_commuter || 68;
      if (civ.aiState === "startled" || civ.aiState === "calling") {
        // Already positioned / backpedaled above
      } else if (civ.aiState === "fleeing") {
        const fleeSpeed = speeds.flee || 148;
        if (civ.shopPhase !== "sidewalk" && civ.shopAnchor) {
          const sa = civ.shopAnchor;
          const pt = civ.shopStep === 0 ? { x: sa.insideX, y: sa.insideY } : { x: sa.entryX, y: sa.entryY };
          moveRoamingCivWithStuckDetour(state, civ, pt.x, pt.y, fleeSpeed, dt);
          if (dist(civ.x, civ.y, pt.x, pt.y) < 18) {
            if (civ.shopStep === 0) {
              civ.shopStep = 1;
            } else {
              civ.shopPhase = "sidewalk";
              civ.currentNode = sa.doorNodeId != null ? sa.doorNodeId : nearestSidewalkNode(bp, civ.x, civ.y);
              civ.shopAnchor = null;
              civ.targetNode = pickNextSidewalkNode(state, civ, p.x, p.y);
            }
          }
        } else {
          const tn = swNodes[civ.targetNode];
          if (!tn) {
            civ.currentNode = nearestSidewalkNode(bp, civ.x, civ.y);
            civ.targetNode = pickNextSidewalkNode(state, civ, p.x, p.y);
          } else {
            moveRoamingCivWithStuckDetour(state, civ, tn.x, tn.y, fleeSpeed, dt);
            if (dist(civ.x, civ.y, tn.x, tn.y) < 22) {
              civ.prevNode = civ.currentNode;
              civ.currentNode = civ.targetNode;
              civ.targetNode = pickNextSidewalkNode(state, civ, p.x, p.y);
            }
          }
        }
      } else if (civ.aiState === "routine") {
        const walkSpeed = baseSpeed * weatherSpeedMult;
        if (civ.shopPhase === "sidewalk") {
          const tn = swNodes[civ.targetNode];
          if (!tn) {
            civ.currentNode = nearestSidewalkNode(bp, civ.x, civ.y);
            civ.targetNode = pickNextSidewalkNode(state, civ);
          } else {
            const yieldNow = shouldCivYieldAtCrosswalk(state, civ, tn);
            if (yieldNow) {
              civ.yieldingToCruiser = true;
            } else {
              civ.yieldingToCruiser = false;
              moveRoamingCivWithStuckDetour(state, civ, tn.x, tn.y, walkSpeed, dt);
            }
            if (!yieldNow && dist(civ.x, civ.y, tn.x, tn.y) < 22) {
              civ.prevNode = civ.currentNode;
              civ.currentNode = civ.targetNode;
              let startedShop = false;
              if (
                civ.role === "civ_shopper" &&
                civ.shopCooldown <= 0 &&
                bp.shopBrowseAnchors &&
                bp.shopBrowseAnchors.length > 0 &&
                civNextRand(civ) < (browseCfg.visitChanceAtNode || 0.38)
              ) {
                const maxD = browseCfg.maxAnchorDist || 380;
                const nearAnchors = bp.shopBrowseAnchors.filter(
                  (a) => (a.doorNodeId === civ.currentNode || dist(civ.x, civ.y, a.entryX, a.entryY) <= maxD * 0.45) && !isShopDoorwayLocked(state, a)
                );
                if (nearAnchors.length > 0) {
                  civ.shopAnchor = nearAnchors[Math.floor(civNextRand(civ) * nearAnchors.length) % nearAnchors.length];
                  civ.shopPhase = "to_door";
                  civ.shopStep = 0;
                  startedShop = true;
                }
              }
              if (!startedShop) {
                civ.targetNode = pickNextSidewalkNode(state, civ);
              }
            }
          }
        } else if (civ.shopPhase === "to_door" && civ.shopAnchor) {
          const sa = civ.shopAnchor;
          moveRoamingCivWithStuckDetour(state, civ, sa.entryX, sa.entryY, walkSpeed, dt);
          if (dist(civ.x, civ.y, sa.entryX, sa.entryY) < 16) {
            if (isShopDoorwayLocked(state, sa)) {
              civ.shopPhase = "sidewalk";
              civ.shopAnchor = null;
              civ.shopCooldown = 12.0;
              civ.targetNode = pickNextSidewalkNode(state, civ);
            } else {
              civ.shopPhase = "entering";
              civ.shopStep = 0;
            }
          }
        } else if (civ.shopPhase === "entering" && civ.shopAnchor) {
          const sa = civ.shopAnchor;
          const pt = civ.shopStep === 0 ? { x: sa.insideX, y: sa.insideY } : { x: sa.x, y: sa.y };
          moveRoamingCivWithStuckDetour(state, civ, pt.x, pt.y, walkSpeed * 0.85, dt);
          if (dist(civ.x, civ.y, pt.x, pt.y) < 16) {
            if (civ.shopStep === 0) {
              civ.shopStep = 1;
              civ.path = null;
            } else {
              civ.shopPhase = "browsing";
              const minS = browseCfg.minSec != null ? browseCfg.minSec : 6.0;
              const maxS = browseCfg.maxSec != null ? browseCfg.maxSec : 12.0;
              civ.shopTimer = minS + civNextRand(civ) * (maxS - minS);
              civ.path = null;
            }
          }
        } else if (civ.shopPhase === "browsing" && civ.shopAnchor) {
          const sa = civ.shopAnchor;
          const lookAng = (sa.facing != null ? sa.facing : 0) + Math.sin(state.time * 0.9 + (civ.variantIdx || 0)) * 0.45;
          civ.angle += angleDiff(civ.angle, lookAng) * clamp(dt * 3.2, 0, 1);
          civ.shopTimer -= dt;
          if (civ.shopTimer <= 0) {
            civ.shopPhase = "exiting";
            civ.shopStep = 0;
            civ.path = null;
          }
        } else if (civ.shopPhase === "exiting" && civ.shopAnchor) {
          const sa = civ.shopAnchor;
          const pt =
            civ.shopStep === 0
              ? { x: sa.insideX, y: sa.insideY }
              : civ.shopStep === 1
              ? { x: sa.entryX, y: sa.entryY }
              : (swNodes[sa.doorNodeId] || { x: sa.entryX, y: sa.entryY });
          moveRoamingCivWithStuckDetour(state, civ, pt.x, pt.y, walkSpeed * 0.9, dt);
          if (dist(civ.x, civ.y, pt.x, pt.y) < 18) {
            if (civ.shopStep < 2) {
              civ.shopStep++;
              civ.path = null;
            } else {
              civ.currentNode = sa.doorNodeId != null ? sa.doorNodeId : nearestSidewalkNode(bp, civ.x, civ.y);
              civ.shopPhase = "sidewalk";
              civ.shopAnchor = null;
              civ.shopCooldown = browseCfg.cooldownSec != null ? browseCfg.cooldownSec : 22.0;
              civ.targetNode = pickNextSidewalkNode(state, civ);
              civ.path = null;
            }
          }
        } else {
          civ.shopPhase = "sidewalk";
          civ.shopAnchor = null;
          civ.targetNode = pickNextSidewalkNode(state, civ);
        }
      }

      if (civ.x !== civ._roomX || civ.y !== civ._roomY) {
        civ.roomId = findRoomIdAt(bp, civ.x, civ.y);
        civ._roomX = civ.x;
        civ._roomY = civ.y;
      }

      const moved = dist(civ.x, civ.y, civ.prevX, civ.prevY);
      if (moved > 0.08 && civ.aiState !== "calling") {
        const targetAmp = civ.aiState === "fleeing" ? 1.15 : civ.role === "civ_jogger" ? 1.0 : 0.72;
        civ.walkPhase += moved * (civ.role === "civ_jogger" || civ.aiState === "fleeing" ? 0.165 : 0.14);
        civ.strideAmp += (targetAmp - civ.strideAmp) * clamp(dt * 14, 0, 1);
      } else {
        civ.strideAmp += (0 - civ.strideAmp) * clamp(dt * 12, 0, 1);
      }
    }

    // Update global HUD witness alert state
    if (state.witnessAlert) {
      if (urgentCallingCiv) {
        state.witnessAlert.active = true;
        state.witnessAlert.civId = urgentCallingCiv.id;
        state.witnessAlert.progress = clamp(urgentCallingCiv.callProgress, 0, 1);
        state.witnessAlert.remainingSec = Math.max(0, callDur * (1 - state.witnessAlert.progress));
      } else {
        state.witnessAlert.active = false;
        state.witnessAlert.civId = null;
        state.witnessAlert.progress = 0;
        state.witnessAlert.remainingSec = 0;
      }
      if (state.witnessAlert.feedbackTimer > 0) {
        state.witnessAlert.feedbackTimer = Math.max(0, state.witnessAlert.feedbackTimer - dt);
        if (state.witnessAlert.feedbackTimer <= 0) state.witnessAlert.feedback = null;
      }
    }
  }

  function pickNextPatrolNode(state, cop) {
    const neighbors = state.sidewalkAdj[cop.targetNode] || [];
    if (!neighbors.length) return cop.targetNode;
    const candidates = neighbors.filter((n) => n !== cop.prevNode);
    const list = candidates.length ? candidates : neighbors;
    return list[Math.floor(Math.random() * list.length)];
  }

  function findBlockingLockedDoorForCop(state, cop, targetX, targetY) {
    if (!state.lockedDoors || !state.lockedDoors.length) return null;
    const dx = targetX - cop.x;
    const dy = targetY - cop.y;
    const dToTarget = Math.hypot(dx, dy);
    if (dToTarget < 1) return null;
    const ndx = dx / dToTarget;
    const ndy = dy / dToTarget;
    let bestDoor = null;
    let bestD = Infinity;
    for (let i = 0; i < state.lockedDoors.length; i++) {
      const door = state.lockedDoors[i];
      if (!door.locked || !isLockedDoorBreachable(state, door)) continue;
      const closestX = clamp(cop.x, door.x, door.x + door.w);
      const closestY = clamp(cop.y, door.y, door.y + door.h);
      const dEdge = dist(cop.x, cop.y, closestX, closestY);
      if (dEdge > cop.radius + 18) continue;
      const padRect = { x: door.x - 6, y: door.y - 6, w: door.w + 12, h: door.h + 12 };
      const inPath = rayRectIntersect(cop.x, cop.y, ndx, ndy, dToTarget, padRect) !== null;
      const touching = dEdge <= cop.radius + 6;
      if ((inPath || touching) && dEdge < bestD) {
        bestD = dEdge;
        bestDoor = door;
      }
    }
    return bestDoor;
  }

  function copFireGun(state, cop, p, angToP) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    cop.fireCooldown = state.heatLevel >= 4 ? TUNING.copFireCooldown * 0.82 : TUNING.copFireCooldown;
    cop.muzzleTimer = 0.18;

    const spread = TUNING.copAimSpread * (p.dashTimer > 0 ? 1.8 : 1);
    const shotAngle = angToP + (Math.random() * 2 - 1) * spread;
    const sdx = Math.cos(shotAngle);
    const sdy = Math.sin(shotAngle);
    let endDist = TUNING.copGunRange;

    let hitWindow = null;
    let hitUpperWindow = null;
    const copFloor = cop.floor || 0;
    const pFloor = p.floor || 0;
    if (copFloor >= 1 && bp.upperWindows && bp.upperWindows.length) {
      for (let i = 0; i < (bp.upperWalls || []).length; i++) {
        const w = bp.upperWalls[i];
        if ((w.floor != null ? w.floor : 1) !== copFloor) continue;
        if (w.isLintel || w.isWindowSill || w.blocksBullets === false) continue;
        const t = rayRectIntersect(cop.x, cop.y, sdx, sdy, endDist, w);
        if (t !== null && t < endDist) {
          endDist = t;
          hitWindow = null;
          hitUpperWindow = null;
        }
      }
      for (let i = 0; i < bp.upperWindows.length; i++) {
        const uw = bp.upperWindows[i];
        if ((uw.floor != null ? uw.floor : 1) !== copFloor || uw.broken) continue;
        const t = rayRectIntersect(cop.x, cop.y, sdx, sdy, endDist, uw);
        if (t !== null && t < endDist) {
          endDist = t;
          hitUpperWindow = uw;
          hitWindow = null;
        }
      }
    } else {
      for (let i = 0; i < bp.walls.length; i++) {
        const w = bp.walls[i];
        if (w.kind === "counter" || w.kind === "water" || w.kind === "prop_collider" || w.blocksBullets === false || (w.kind === "window" && w.broken)) continue;
        const t = rayRectIntersect(cop.x, cop.y, sdx, sdy, endDist, w);
        if (t !== null && t < endDist) {
          endDist = t;
          hitWindow = w.kind === "window" ? w : null;
        }
      }
    }
    for (let i = 0; i < state.lockedDoors.length; i++) {
      const ld = state.lockedDoors[i];
      if (!ld.locked || (ld.floor || 0) !== copFloor) continue;
      const t = rayRectIntersect(cop.x, cop.y, sdx, sdy, endDist, ld);
      if (t !== null && t < endDist) {
        endDist = t;
        hitWindow = null;
        hitUpperWindow = null;
      }
    }

    const canHitPlayerFloor =
      copFloor === pFloor ||
      (Math.abs(copFloor - pFloor) === 1 &&
        Math.min(copFloor, pFloor) === 0 &&
        (() => {
          const swA = findContainingStairwell(bp, cop.x, cop.y, 4);
          const swB = findContainingStairwell(bp, p.x, p.y, 4);
          return Boolean(swA && swB && swA.id === swB.id);
        })());
    let hitPlayer = false;
    const hitT = canHitPlayerFloor ? rayCircleIntersect(cop.x, cop.y, sdx, sdy, endDist, p.x, p.y, p.radius + 2) : null;
    if (hitT !== null && hitT < endDist) {
      endDist = hitT;
      hitPlayer = true;
      if (consumeToolBeltItem(p, "armor_plate")) {
        p.hitFlashTimer = 0.14;
        addPopup(state, p.x, p.y - 24, "ARMOR BLOCKED!", "#60a5fa");
        state.events.push({ type: "armor_block" });
      } else {
        p.hp = Math.max(0, p.hp - TUNING.copBulletDamage);
        p.hitFlashTimer = 0.24;
        addPopup(state, p.x, p.y - 24, `-${TUNING.copBulletDamage} HP`, "#ef4444");
        state.events.push({ type: "player_hit" });
      }
    } else if (hitUpperWindow) {
      breakUpperWindow(state, hitUpperWindow, cop.x + sdx * endDist, cop.y + sdy * endDist, sdx, sdy);
    } else if (hitWindow) {
      breakWindow(state, hitWindow, cop.x + sdx * endDist, cop.y + sdy * endDist, sdx, sdy);
    }

    state.tracers.push({
      x1: cop.x + sdx * (cop.radius + 8),
      y1: cop.y + sdy * (cop.radius + 8),
      x2: cop.x + sdx * endDist,
      y2: cop.y + sdy * endDist,
      hit: hitPlayer || !!hitWindow || !!hitUpperWindow,
      hitKind: hitPlayer ? "player" : (hitWindow || hitUpperWindow) ? "window" : "cop_shot",
      life: 0.16,
      maxLife: 0.16
    });
    state.events.push({ type: "cop_gunshot" });

    if (p.hp <= 0) {
      finishBusted(state, p, "shot");
      return true;
    }
    return false;
  }

  function getCopSpeed(state, copState) {
    const { TUNING } = window.TF.config;
    const hl = state.heatLevel || 0;
    if (copState === "patrol") return TUNING.copPatrolSpeed + hl * TUNING.copPatrolHeatSpeed;
    if (copState === "investigate") return TUNING.copInvestigateSpeed + hl * TUNING.copInvestigateHeatSpeed;
    if (copState === "chase") return TUNING.copChaseSpeed + hl * TUNING.copChaseHeatSpeed;
    return 0;
  }

  function updateCops(state, dt) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    const p = state.players[0];

    // Spawn reinforcement officers based on heat level (matching map copDelta, counting parked/patrolling cruiser officers)
    const baseCops = Math.max(
      0,
      (TUNING.startingCops || 0) +
        ((bp.world && typeof bp.world.copDelta === "number") ? bp.world.copDelta : 0)
    );
    const desiredCops =
      baseCops +
      (state.heatLevel >= 2 ? 1 : 0) +
      (state.heatLevel >= 3 ? 1 : 0) +
      (state.heatLevel >= 4 ? 1 : 0);
    const activeCruiserOfficers = (state.cruisers || []).filter((c) => !c.officerOut && !c.officerDead).length;
    if (state.cops.length + activeCruiserOfficers < desiredCops) {
      const swNodesRaw =
        bp.sidewalkNodes && bp.sidewalkNodes.length
          ? bp.sidewalkNodes
          : bp.patrolNodes.filter((n) => n.kind === "road");
      const swNodes = swNodesRaw.filter((n) => !n.isPerimeterSidewalk);
      const validSw = swNodes.length ? swNodes : swNodesRaw;
      const farNode = [...validSw]
        .sort((a, b) => dist(b.x, b.y, p.x, p.y) - dist(a.x, a.y, p.x, p.y))[0];
      const newCop = spawnCop(state, `cop_${state.nextCopId++}`, farNode.id, true);
      setCopInvestigate(state, newCop, p.x, p.y, 18.0, true);
      state.cops.push(newCop);
      addPopup(state, newCop.x, newCop.y - 18, "BACKUP!", "#60a5fa");
    }

    const peripheralR = TUNING.copPeripheralRadius || 54;
    const scanBaseAmp = TUNING.copScanAmp != null ? TUNING.copScanAmp : 0.58;
    const scanJunctionAmp = TUNING.copScanJunctionAmp != null ? TUNING.copScanJunctionAmp : 0.88;
    const scanJunctionMult = TUNING.copScanJunctionSpeedMult != null ? TUNING.copScanJunctionSpeedMult : 1.35;
    const hotspots = state.scanHotspots || [];
    const advancePatrolRoute = (cop) => {
      if (cop.role === "free_roam" && cop.roamWaypoints && cop.roamWaypoints.length >= 2) {
        cop.roamIndex = (cop.roamIndex + 1) % cop.roamWaypoints.length;
        return;
      }
      if (
        (cop.role === "inner_perimeter" || cop.role === "building_circuit") &&
        cop.patrolRoute &&
        cop.patrolRoute.length >= 2
      ) {
        cop.prevNode = cop.targetNode;
        cop.routeIndex = (cop.routeIndex + 1) % cop.patrolRoute.length;
        cop.targetNode = cop.patrolRoute[cop.routeIndex];
        return;
      }
      const next = pickNextPatrolNode(state, cop);
      cop.prevNode = cop.targetNode;
      cop.targetNode = next;
    };

    for (const cop of state.cops) {
      if (cop.dead) continue;
      if (cop.knockoutTimer > 0) {
        cop.knockoutTimer = Math.max(0, cop.knockoutTimer - dt);
        cop.aiming = false;
        cop.aimWindup = 0;
        cop.hasNightstickDrawn = false;
        cop.nightstickState = "idle";
        cop.nightstickTimer = 0;
        cop.captureProgress = 0;
        cop.strideAmp = 0;
        if (cop.knockoutTimer <= 0) {
          setCopInvestigate(state, cop, p.x, p.y, 14.0, false);
          addPopup(state, cop.x, cop.y - 22, "OFFICER RECOVERED!", "#fb923c");
        }
        continue;
      }
      cop.fireCooldown = Math.max(0, cop.fireCooldown - dt);
      cop.nightstickCooldown = Math.max(0, (cop.nightstickCooldown || 0) - dt);
      cop.muzzleTimer = Math.max(0, cop.muzzleTimer - dt);
      cop.pathTimer = Math.max(0, cop.pathTimer - dt);
      cop.sirenPhase += dt * (cop.state === "chase" ? 10 : 3);
      const dToP = dist(cop.x, cop.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cop.y, p.x - cop.x);
      const effectiveRange = cop.viewRange * (p.sneaking ? 0.78 : 1) * (state.heatLevel >= 3 ? 1.12 : 1);
      const inCone = dToP <= effectiveRange && Math.abs(angleDiff(cop.angle, angToP)) <= cop.viewHalfAngle;
      const seesPlayer = (inCone || dToP <= peripheralR) && hasFloorAwareLOS(bp, cop.x, cop.y, cop.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors);

      // Doing a visible crime or carrying exposed loot in front of a cop flags you immediately; otherwise clean players blend in!
      const caughtRedHanded =
        seesPlayer &&
        (p.aiming || isPlayerLootExposed(p) || (p.activeAction && (p.activeAction.kind === "loot" || p.activeAction.kind === "lockpick" || p.activeAction.kind === "panel")));
      if (caughtRedHanded) {
        state.committedCrime = true;
      }

      const canSee = seesPlayer && (state.committedCrime || state.heat > 0);

      if (canSee) {
        state.spottedThisTick = true;
        const distFactor = 1.35 - clamp(dToP / effectiveRange, 0, 1) * 0.65;
        const heatFactor = state.heatLevel >= 2 ? 1.9 : 1;
        cop.suspicion = Math.min(1, cop.suspicion + dt * 1.45 * distFactor * heatFactor * p.stats.detectSpeedMult);
        cop.lastSeenX = p.x;
        cop.lastSeenY = p.y;

        if (cop.suspicion >= 0.99 || state.heatLevel >= 2 || cop.state === "investigate" || cop.state === "search") {
          if (cop.state !== "chase") {
            cop.state = "chase";
            cop.suspicion = 1;
            cop.path = null;
            cop.pathTimer = 0;
            addHeat(state, state.heatLevel === 0 ? 18 : 10, cop.x, cop.y);
            state.events.push({ type: "alert" });
            addPopup(state, cop.x, cop.y - 20, "STOP!", "#f87171");
          }
          cop.searchTimer = 4.5;
        } else if (cop.suspicion > 0.35 && cop.state === "patrol") {
          setCopInvestigate(state, cop, p.x, p.y, 6.0, false);
        }
      } else {
        cop.suspicion = Math.max(0, cop.suspicion - dt * 0.45);
      }

      // Movement target & speed by AI state
      let targetX = cop.x;
      let targetY = cop.y;
      let speed = getCopSpeed(state, "patrol");

      if (cop.state === "patrol") {
        // Cruiser officer whose alert/pursuit cleared walks back to re-board their cruiser
        if (cop.role === "cruiser_officer" && cop.cruiserId) {
          const homeCr = (state.cruisers || []).find((cr) => cr.id === cop.cruiserId);
          if (homeCr && homeCr.officerOut && !homeCr.officerDead) {
            const crFx = Math.cos(homeCr.angle);
            const crFy = Math.sin(homeCr.angle);
            const crRx = -crFy;
            const crRy = crFx;
            targetX = homeCr.x + crRx * ((homeCr.width || 62) * 0.5 + 16);
            targetY = homeCr.y + crRy * ((homeCr.width || 62) * 0.5 + 16);
            speed = getCopSpeed(state, "patrol") * 1.1;
            if (dist(cop.x, cop.y, targetX, targetY) < 26 || dist(cop.x, cop.y, homeCr.x, homeCr.y) < 54) {
              cop._reboarded = true;
              homeCr.officerOut = false;
              homeCr.officerCopId = null;
              homeCr.sirenActive = false;
              homeCr.sirenExitTimer = 0;
              homeCr.lightbarActive = false;
              homeCr.state = "patrol";
              homeCr.targetLateralOffset = 0;
              homeCr.routeEdgeIds = [];
              homeCr.routeIndex = 0;
              homeCr.blockTimer = 0;
              homeCr.incidentReason = null;
              addPopup(state, homeCr.x, homeCr.y - 34, "UNIT RESUMING PATROL", "#60a5fa");
              continue;
            }
          } else {
            cop.role = "free_roam";
            cop.cruiserId = null;
          }
        }
        if (cop.role !== "cruiser_officer") {
        const swNodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
        let nearHotspot = false;
        for (let hi = 0; hi < hotspots.length; hi++) {
          const hs = hotspots[hi];
          if (Math.abs(cop.x - hs.x) < 140 && Math.abs(cop.y - hs.y) < 140 && dist(cop.x, cop.y, hs.x, hs.y) < 140) {
            nearHotspot = true;
            break;
          }
        }
        const targetScanAmp = nearHotspot ? scanJunctionAmp : scanBaseAmp;
        const curAmp = cop.curScanAmp != null ? cop.curScanAmp : scanBaseAmp;
        cop.curScanAmp = curAmp + (targetScanAmp - curAmp) * clamp(dt * 4, 0, 1);
        cop.scanPhase += dt * cop.scanSpeed * (nearHotspot ? scanJunctionMult : 1);

        if (cop.role === "free_roam" && cop.roamWaypoints && cop.roamWaypoints.length >= 2) {
          const wp = cop.roamWaypoints[cop.roamIndex % cop.roamWaypoints.length];
          if (wp) {
            targetX = wp.x;
            targetY = wp.y;
            if (dist(cop.x, cop.y, wp.x, wp.y) < 28) {
              advancePatrolRoute(cop);
              const nextWp = cop.roamWaypoints[cop.roamIndex % cop.roamWaypoints.length];
              if (nextWp) {
                targetX = nextWp.x;
                targetY = nextWp.y;
              }
            }
          }
        } else if (
          (cop.role === "inner_perimeter" || cop.role === "building_circuit") &&
          cop.patrolRoute &&
          cop.patrolRoute.length >= 2
        ) {
          const rIdx = cop.routeIndex % cop.patrolRoute.length;
          const nodeId = cop.patrolRoute[rIdx];
          const node = swNodes[nodeId];
          if (node) {
            targetX = node.x;
            targetY = node.y;
            const nextNodeId = cop.patrolRoute[(rIdx + 1) % cop.patrolRoute.length];
            const nextNode = swNodes[nextNodeId];
            let arrivalR = 24;
            if (nextNode) {
              const a1 = Math.atan2(node.y - cop.y, node.x - cop.x);
              const a2 = Math.atan2(nextNode.y - node.y, nextNode.x - node.x);
              if (Math.abs(angleDiff(a1, a2)) > 0.61) arrivalR = 28;
            }
            if (dist(cop.x, cop.y, node.x, node.y) < arrivalR) {
              advancePatrolRoute(cop);
              const n2 = swNodes[cop.patrolRoute[cop.routeIndex % cop.patrolRoute.length]];
              if (n2) {
                targetX = n2.x;
                targetY = n2.y;
              }
            }
          }
        } else {
          const node = swNodes[cop.targetNode];
          if (node) {
            targetX = node.x;
            targetY = node.y;
            if (dist(cop.x, cop.y, node.x, node.y) < 24) {
              advancePatrolRoute(cop);
            }
          }
        }
        speed = getCopSpeed(state, "patrol");
        }
      } else if (cop.state === "investigate") {
        targetX = cop.lastSeenX;
        targetY = cop.lastSeenY;
        speed = getCopSpeed(state, "investigate");
        cop.searchTimer -= dt;
        if (dist(cop.x, cop.y, targetX, targetY) < 28 || cop.searchTimer <= 0) {
          cop.state = "search";
          cop.searchTimer = TUNING.copSearchDuration;
          cop.path = null;
        }
      } else if (cop.state === "chase") {
        targetX = canSee ? p.x : cop.lastSeenX;
        targetY = canSee ? p.y : cop.lastSeenY;
        speed = getCopSpeed(state, "chase");
        if (!canSee) {
          cop.searchTimer -= dt;
          if (dist(cop.x, cop.y, cop.lastSeenX, cop.lastSeenY) < 24 || cop.searchTimer <= 0) {
            cop.state = "search";
            cop.searchTimer = TUNING.copSearchDuration;
            cop.path = null;
          }
        }
      } else if (cop.state === "search") {
        cop.searchTimer -= dt;
        cop.angle += dt * (Math.PI * 2);
        speed = 0;
        cop.path = null;
        if (cop.searchTimer <= 0) {
          cop.state = "patrol";
          cop.openedFire = false;
          cop.prevNode = -1;
          cop.pathTimer = 0;
          cop.stuckTimer = 0;
          cop.stuckCount = 0;
          cop.detourTimer = 0;
          cop.progressTimer = 0;
          cop.progressAnchorX = cop.x;
          cop.progressAnchorY = cop.y;
          cop.progressTargetKey = "";
          if (cop.role === "free_roam" && cop.roamWaypoints && cop.roamWaypoints.length >= 2) {
            let bestI = 0;
            let bestD = Infinity;
            for (let ri = 0; ri < cop.roamWaypoints.length; ri++) {
              const d = dist(cop.x, cop.y, cop.roamWaypoints[ri].x, cop.roamWaypoints[ri].y);
              if (d < bestD) { bestD = d; bestI = ri; }
            }
            cop.roamIndex = bestI;
          } else if (
            (cop.role === "inner_perimeter" || cop.role === "building_circuit") &&
            cop.patrolRoute &&
            cop.patrolRoute.length >= 2
          ) {
            const swNodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
            let bestI = 0;
            let bestD = Infinity;
            for (let ri = 0; ri < cop.patrolRoute.length; ri++) {
              const sn = swNodes[cop.patrolRoute[ri]];
              if (!sn) continue;
              const d = dist(cop.x, cop.y, sn.x, sn.y);
              if (d < bestD) { bestD = d; bestI = ri; }
            }
            cop.routeIndex = bestI;
            cop.targetNode = cop.patrolRoute[bestI];
          } else {
            cop.targetNode = nearestSidewalkNode(bp, cop.x, cop.y);
          }
        }
      }

      if (cop.state === "patrol") {
        cop.openedFire = false;
      }

      const allowVaultBreach =
        (cop.state === "investigate" || cop.state === "chase") &&
        Boolean(state.alarmedVaultRooms && state.alarmedVaultRooms.size > 0);

      // Multi-story & Hero Tower cop routing: ride elevators or climb stairwells/fire escapes across floors 0..5
      const copDesiredFloor = cop.state === "chase" ? (p.floor || 0) : cop.state === "investigate" ? (cop.lastSeenFloor || 0) : (cop.floor || 0);
      const copF = cop.floor || 0;
      if (
        (cop.state === "chase" || cop.state === "investigate") &&
        copF !== copDesiredFloor
      ) {
        let handledByElev = false;
        const elevTargetStop = copDesiredFloor >= 4 ? 4 : copDesiredFloor >= 1 ? 1 : 0;
        if (state.elevators && state.elevators.length && Math.abs(elevTargetStop - copF) >= 1) {
          const elev = state.elevators.find((el) => Math.abs(cop.x - el.cx) < 620 && Math.abs(cop.y - el.cy) < 620);
          if (elev && elev.stops.includes(copF) && elev.stops.includes(elevTargetStop) && Math.abs(copDesiredFloor - copF) >= 2) {
            handledByElev = true;
            const dLobby = dist(cop.x, cop.y, elev.lobbyX, elev.lobbyY);
            const nearCab = dist(cop.x, cop.y, elev.cx, elev.cy) <= Math.max(elev.w, elev.h) + 46;
            const inCab = Math.abs(cop.x - elev.cx) < elev.w * 0.45 && Math.abs(cop.y - elev.cy) < elev.h * 0.45;
            if (inCab) {
              targetX = elev.cx;
              targetY = elev.cy;
              speed = 0;
              if (elev.state === "idle" && elev.currentFloor === copF) {
                dispatchElevator(state, elev, elevTargetStop);
              }
            } else if (nearCab && elev.state === "idle" && elev.currentFloor === copF && elev.doorOpen > 0.7) {
              targetX = elev.cx;
              targetY = elev.cy;
              speed = Math.max(speed, TUNING.copPatrolSpeed || 95);
            } else {
              targetX = elev.lobbyX;
              targetY = elev.lobbyY;
              if (dLobby < 56 && elev.state === "idle" && elev.currentFloor !== copF) {
                dispatchElevator(state, elev, copF);
              }
            }
          }
        }
        if (!handledByElev && bp.stairwells && bp.stairwells.length) {
          const goingUp = copDesiredFloor > copF;
          let bestSw = null;
          let bestSwD = Infinity;
          for (let si = 0; si < bp.stairwells.length; si++) {
            const sw = bp.stairwells[si];
            const f0 = sw.fromFloor || 0;
            const f1 = sw.toFloor != null ? sw.toFloor : 1;
            const matches = goingUp ? (f0 === copF) : (f1 === copF);
            if (!matches) continue;
            const scx = sw.x + sw.w * 0.5;
            const scy = sw.y + sw.h * 0.5;
            const d = dist(targetX, targetY, scx, scy) + dist(cop.x, cop.y, scx, scy) * 0.4;
            if (d < bestSwD) {
              bestSwD = d;
              bestSw = sw;
            }
          }
          if (bestSw) {
            const entry = goingUp ? bestSw.lowLanding : bestSw.highLanding;
            const exit = goingUp ? bestSw.highLanding : bestSw.lowLanding;
            const apron = goingUp ? bestSw.bottomApron : bestSw.topApron;
            const entryX = (bestSw.isHeroTowerCore ? (bestSw.x + bestSw.w * 0.5) : (entry ? entry.x + entry.w * 0.5 : bestSw.x + bestSw.w * 0.5));
            const entryY = entry ? (entry.y + entry.h * 0.5) : (bestSw.y + bestSw.h * 0.5);
            const exitX = (bestSw.isHeroTowerCore ? (bestSw.x + bestSw.w * 0.5) : (exit ? exit.x + exit.w * 0.5 : bestSw.x + bestSw.w * 0.5));
            const exitY = exit ? (exit.y + exit.h * 0.5) : (bestSw.y + bestSw.h * 0.5);
            const inSw = cop.activeStairId === bestSw.id || findContainingStairwell(bp, cop.x, cop.y, 4, copF) === bestSw;
            if (inSw && exit) {
              targetX = exitX;
              targetY = exitY;
            } else if (apron && entry && dist(cop.x, cop.y, entryX, entryY) > 64) {
              targetX = apron.x + apron.w * 0.5;
              targetY = apron.y + apron.h * 0.5;
            } else if (entry) {
              targetX = entryX;
              targetY = entryY;
            }
          }
        }
      }

      // Compute path-steered waypoint so cops enter/exit via unlocked entrances instead of pushing into walls
      let moveX = targetX;
      let moveY = targetY;
      if (speed > 0 && state.nav) {
        if (hasClearWalkLine(state, cop.x, cop.y, targetX, targetY)) {
          cop.path = null;
        } else {
          const pathFailedRecently = cop.pathFailed && cop.pathTimer > 0;
          const needReplan =
            !pathFailedRecently &&
            (!cop.path ||
              cop.pathIndex >= cop.path.length ||
              cop.pathTimer <= 0 ||
              dist(targetX, targetY, cop.pathGoalX, cop.pathGoalY) > 36);
          if (needReplan) {
            let path = findPathOnNav(state, cop.x, cop.y, targetX, targetY, allowVaultBreach);
            if (!path && cop.state === "investigate") {
              const entrance = findNearestUnlockedEntrance(state, targetX, targetY, cop.x, cop.y);
              if (entrance) {
                path = findPathOnNav(state, cop.x, cop.y, entrance.x, entrance.y, false);
                if (path) {
                  cop.lastSeenX = entrance.x;
                  cop.lastSeenY = entrance.y;
                }
              }
            }
            cop.path = path;
            cop.pathIndex = 0;
            cop.pathGoalX = targetX;
            cop.pathGoalY = targetY;
            cop.pathFailed = !path;
            cop.pathTimer = path ? (cop.state === "chase" ? 0.35 : 0.85) : 0.75;
          }
          if (cop.path && cop.path.length > 0) {
            while (
              cop.pathIndex < cop.path.length - 1 &&
              dist(cop.x, cop.y, cop.path[cop.pathIndex].x, cop.path[cop.pathIndex].y) < 18
            ) {
              cop.pathIndex++;
            }
            if (dist(cop.x, cop.y, cop.path[cop.pathIndex].x, cop.path[cop.pathIndex].y) < 18 && cop.pathIndex < cop.path.length) {
              cop.pathIndex++;
            }
            if (cop.pathIndex < cop.path.length) {
              moveX = cop.path[cop.pathIndex].x;
              moveY = cop.path[cop.pathIndex].y;
            }
          }
        }
      }

      // Responding/chasing cops ONLY breach locked doors belonging to an alarmed vault room
      const blockingDoor = allowVaultBreach
        ? findBlockingLockedDoorForCop(state, cop, moveX, moveY)
        : null;
      if (blockingDoor) {
        if (cop.breachDoorId !== blockingDoor.id) {
          cop.breachDoorId = blockingDoor.id;
          cop.breachProgress = 0;
        }
        const dcx = blockingDoor.x + blockingDoor.w / 2;
        const dcy = blockingDoor.y + blockingDoor.h / 2;
        const doorAng = Math.atan2(dcy - cop.y, dcx - cop.x);
        cop.angle += angleDiff(cop.angle, doorAng) * clamp(dt * 12, 0, 1);
        speed = 0;
        cop.stuckTimer = 0;
        cop.breachProgress += dt / TUNING.copDoorOpenTime;
        if (cop.breachProgress >= 1) {
          blockingDoor.locked = false;
          cop.breachDoorId = null;
          cop.breachProgress = 0;
          cop.pathTimer = 0;
          addPopup(state, dcx, dcy - 12, "DOOR BREACHED!", "#60a5fa");
          state.events.push({ type: "unlock" });
        }
      } else {
        cop.breachDoorId = null;
        cop.breachProgress = 0;
      }

      // Below lethal-fire Heat threshold: nightstick melee (no instant proximity arrest, zero movement slow on hit).
      // At or above lethal-fire Heat threshold: switch cleanly to pistol and open fire.
      const lethalHeat = TUNING.copLethalHeatLevel != null ? TUNING.copLethalHeatLevel : 3;
      const ns = TUNING.copNightstick || {
        range: 46,
        strikeReach: 56,
        damage: 24,
        windupSec: 0.35,
        swingVisualSec: 0.22,
        cooldownSec: 0.95,
        hitSlow: 0
      };
      const canShootPlayer =
        state.heatLevel >= lethalHeat &&
        cop.state === "chase" &&
        canSee &&
        dToP <= TUNING.copGunRange &&
        !cop.breachDoorId;
      if (canShootPlayer) {
        if ((cop.floor || 0) >= 1) speed = 0;
        cop.hasNightstickDrawn = false;
        cop.nightstickState = "idle";
        cop.nightstickTimer = 0;
        cop.aiming = true;
        cop.angle += angleDiff(cop.angle, angToP) * clamp(dt * 14, 0, 1);
        if (!cop.openedFire) {
          cop.openedFire = true;
          addPopup(state, cop.x, cop.y - 22, "OPEN FIRE!", "#ef4444");
        }
        cop.aimWindup += dt;
        if (cop.aimWindup >= TUNING.copAimWindup && cop.fireCooldown <= 0) {
          if (copFireGun(state, cop, p, angToP)) return;
        }
      } else {
        cop.aiming = cop.muzzleTimer > 0;
        cop.aimWindup = Math.max(0, cop.aimWindup - dt * 1.5);
        if (state.heatLevel < lethalHeat && cop.state === "chase" && !cop.breachDoorId) {
          cop.hasNightstickDrawn = true;
          if (cop.nightstickState === "windup") {
            cop.angle += angleDiff(cop.angle, angToP) * clamp(dt * 14, 0, 1);
            speed *= 0.45;
            cop.nightstickTimer -= dt;
            if (cop.nightstickTimer <= 0) {
              cop.nightstickState = "swing";
              cop.nightstickTimer = ns.swingVisualSec != null ? ns.swingVisualSec : 0.22;
              cop.nightstickCooldown = ns.cooldownSec != null ? ns.cooldownSec : 0.95;
              state.events.push({ type: "nightstick_whoosh" });
              if (
                dToP <= (ns.strikeReach != null ? ns.strikeReach : 56) &&
                hasFloorAwareLOS(bp, cop.x, cop.y, cop.floor || 0, p.x, p.y, p.floor || 0, bp.walls, state.smokeClouds, state.lockedDoors)
              ) {
                const dmg = ns.damage != null ? ns.damage : 24;
                p.hp = Math.max(0, p.hp - dmg);
                p.hitFlashTimer = 0.24;
                p.cameraPunch = 1.0;
                p.cameraPunchDir = (p.cameraPunchDir || 1) * -1;
                addPopup(state, p.x, p.y - 24, `-${dmg} HP`, "#f87171");
                state.events.push({ type: "nightstick_hit" });
                if (p.hp <= 0) {
                  finishBusted(state, p, "knocked_out");
                  return;
                }
              }
            }
          } else if (cop.nightstickState === "swing") {
            cop.nightstickTimer -= dt;
            if (cop.nightstickTimer <= 0) {
              cop.nightstickState = "idle";
              cop.nightstickTimer = 0;
            }
          } else if (canSee && dToP <= (ns.range != null ? ns.range : 46) && (cop.nightstickCooldown || 0) <= 0) {
            cop.nightstickState = "windup";
            cop.nightstickTimer = ns.windupSec != null ? ns.windupSec : 0.35;
          }
        } else {
          cop.hasNightstickDrawn = false;
          cop.nightstickState = "idle";
          cop.nightstickTimer = 0;
        }
      }

      let moveAng = cop.angle;
      let moved = 0;
      if (cop.state === "patrol" && speed > 0) {
        if (cop.detourTimer > 0) {
          cop.detourTimer = Math.max(0, cop.detourTimer - dt);
          moveAng = Math.atan2(cop.detourDirY, cop.detourDirX);
          const scanAmp = cop.curScanAmp != null ? cop.curScanAmp : scanBaseAmp;
          const desiredAng = moveAng + Math.sin(cop.scanPhase) * scanAmp;
          cop.angle += angleDiff(cop.angle, desiredAng) * clamp(dt * 8, 0, 1);
          moveEntityWithCollisions(cop, cop.detourDirX * speed, cop.detourDirY * speed, dt, bp, state.lockedDoors);
          if (cop.detourTimer < 0.30 && hasClearWalkLine(state, cop.x, cop.y, targetX, targetY, cop.radius)) {
            cop.detourTimer = 0;
          }
          if (cop.detourTimer === 0) {
            cop.path = null;
            cop.pathTimer = 0;
            cop.progressTimer = 0;
            cop.progressAnchorX = cop.x;
            cop.progressAnchorY = cop.y;
            cop.progressStartDist = dist(cop.x, cop.y, targetX, targetY);
          }
        } else {
          const dx = moveX - cop.x;
          const dy = moveY - cop.y;
          const d = Math.hypot(dx, dy);
          if (d > 2) {
            moveAng = Math.atan2(dy, dx);
            const scanAmp = cop.curScanAmp != null ? cop.curScanAmp : scanBaseAmp;
            const scanOffset = Math.sin(cop.scanPhase) * scanAmp;
            const desiredAng = moveAng + scanOffset;
            cop.angle += angleDiff(cop.angle, desiredAng) * clamp(dt * 8, 0, 1);
            moveEntityWithCollisions(cop, (dx / d) * speed, (dy / d) * speed, dt, bp, state.lockedDoors);
          }

          const targetKey = `${Math.round(targetX)}_${Math.round(targetY)}`;
          if (cop.progressTargetKey !== targetKey) {
            cop.progressTargetKey = targetKey;
            cop.progressTimer = 0;
            cop.progressAnchorX = cop.x;
            cop.progressAnchorY = cop.y;
            cop.progressStartDist = dist(cop.x, cop.y, targetX, targetY);
          }
          cop.progressTimer = (cop.progressTimer || 0) + dt;
          if (cop.progressTimer >= 0.5) {
            const netDisp = dist(cop.x, cop.y, cop.progressAnchorX, cop.progressAnchorY);
            const curTargetDist = dist(cop.x, cop.y, targetX, targetY);
            const forwardProgress = cop.progressStartDist - curTargetDist;
            if (netDisp < speed * 0.5 * 0.28 || forwardProgress < speed * 0.5 * 0.18) {
              cop.stuckCount = (cop.stuckCount || 0) + 1;
              cop.detourActivations = (cop.detourActivations || 0) + 1;
              const fdx = targetX - cop.x;
              const fdy = targetY - cop.y;
              const fd = Math.hypot(fdx, fdy);
              const fx = fd > 1 ? fdx / fd : Math.cos(moveAng);
              const fy = fd > 1 ? fdy / fd : Math.sin(moveAng);
              const lx = -fy;
              const ly = fx;

              const scoreSide = (s) => {
                const perpOk = hasClearWalkLine(state, cop.x, cop.y, cop.x + lx * s * 34, cop.y + ly * s * 34, cop.radius);
                const diagLen = Math.hypot(lx * s * 0.85 + fx * 0.52, ly * s * 0.85 + fy * 0.52) || 1;
                const ddx = (lx * s * 0.85 + fx * 0.52) / diagLen;
                const ddy = (ly * s * 0.85 + fy * 0.52) / diagLen;
                const diagOk = hasClearWalkLine(state, cop.x, cop.y, cop.x + ddx * 38, cop.y + ddy * 38, cop.radius);
                return { perpOk, diagOk, score: (perpOk ? 1 : 0) + (diagOk ? 2 : 0) };
              };
              const leftEval = scoreSide(1);
              const rightEval = scoreSide(-1);
              let sideSign;
              if (leftEval.score > rightEval.score) {
                sideSign = 1;
              } else if (rightEval.score > leftEval.score) {
                sideSign = -1;
              } else {
                sideSign = cop.detourSide ? -cop.detourSide : ((cop.variantIdx & 1) ? 1 : -1);
              }
              cop.detourSide = sideSign;
              const chosenEval = sideSign === 1 ? leftEval : rightEval;
              let rx;
              let ry;
              if (chosenEval.diagOk) {
                rx = lx * sideSign * 0.88 + fx * 0.47;
                ry = ly * sideSign * 0.88 + fy * 0.47;
              } else {
                rx = lx * sideSign * 0.92 - fx * 0.39;
                ry = ly * sideSign * 0.92 - fy * 0.39;
              }
              const rLen = Math.hypot(rx, ry) || 1;
              cop.detourDirX = rx / rLen;
              cop.detourDirY = ry / rLen;
              cop.detourTimer = 0.45;
              cop.path = null;
              cop.pathTimer = 0;

              if (cop.stuckCount >= 3) {
                advancePatrolRoute(cop);
                cop.stuckCount = 0;
                cop.detourTimer = 0;
                cop.path = null;
                cop.pathTimer = 0;
              }
            } else {
              cop.stuckCount = 0;
            }
            cop.progressTimer = 0;
            cop.progressAnchorX = cop.x;
            cop.progressAnchorY = cop.y;
            cop.progressStartDist = dist(cop.x, cop.y, targetX, targetY);
          }
        }
        moved = dist(cop.x, cop.y, cop.prevX, cop.prevY);
      } else {
        cop.detourTimer = 0;
        cop.progressTimer = 0;
        if (speed > 0) {
          const dx = moveX - cop.x;
          const dy = moveY - cop.y;
          const d = Math.hypot(dx, dy);
          if (d > 2) {
            moveAng = Math.atan2(dy, dx);
            const desiredAng = moveAng;
            cop.angle += angleDiff(cop.angle, desiredAng) * clamp(dt * 8, 0, 1);
            moveEntityWithCollisions(cop, (dx / d) * speed, (dy / d) * speed, dt, bp, state.lockedDoors);
          }
        }

        // Corner-clearance slide nudge + stuck recovery fallback so cops never stall on corners
        moved = dist(cop.x, cop.y, cop.prevX, cop.prevY);
        if (speed > 0 && moved < speed * dt * 0.45) {
          const lx = -Math.sin(moveAng);
          const ly = Math.cos(moveAng);
          const leftClear = hasClearWalkLine(state, cop.x, cop.y, cop.x + lx * 26, cop.y + ly * 26, cop.radius);
          const rightClear = hasClearWalkLine(state, cop.x, cop.y, cop.x - lx * 26, cop.y - ly * 26, cop.radius);
          const sign = leftClear && !rightClear ? 1 : !leftClear && rightClear ? -1 : ((cop.variantIdx & 1) ? 1 : -1);
          moveEntityWithCollisions(cop, lx * sign * speed * 0.65, ly * sign * speed * 0.65, dt, bp, state.lockedDoors);
          moved = dist(cop.x, cop.y, cop.prevX, cop.prevY);
        }

        if (speed > 0 && moved < speed * dt * 0.18) {
          cop.stuckTimer += dt;
          if (cop.stuckTimer > 0.5) {
            cop.stuckTimer = 0;
            cop.path = null;
            cop.pathTimer = 0;
            cop.stuckCount = (cop.stuckCount || 0) + 1;
            const lx = -Math.sin(moveAng);
            const ly = Math.cos(moveAng);
            const sideSign = cop.stuckCount % 2 === 1 ? 1 : -1;
            moveEntityWithCollisions(
              cop,
              lx * sideSign * speed * 1.4,
              ly * sideSign * speed * 1.4,
              0.2,
              bp,
              state.lockedDoors
            );
            if (cop.stuckCount >= 2 && cop.state === "patrol") {
              advancePatrolRoute(cop);
              cop.stuckCount = 0;
            }
          }
        } else if (moved >= speed * dt * 0.35) {
          cop.stuckTimer = 0;
          cop.stuckCount = 0;
        }
      }
      cop.prevX = cop.x;
      cop.prevY = cop.y;
      if (moved > 0.12) {
        const targetAmp =
          cop.state === "chase" ? 1.1 : (cop.state === "investigate" || cop.state === "search") ? 0.9 : 0.72;
        cop.walkPhase += moved * 0.145;
        cop.strideAmp += (targetAmp - cop.strideAmp) * clamp(dt * 14, 0, 1);
      } else {
        cop.strideAmp += (0 - cop.strideAmp) * clamp(dt * 12, 0, 1);
      }

      // Proximity arrest removed below lethal-fire Heat (replaced by nightstick melee above)
      cop.captureProgress = 0;
    }
    if (state.cops.some((c) => c._reboarded)) {
      state.cops = state.cops.filter((c) => !c._reboarded);
    }
  }

  // --- Police Patrol Cruisers: Directed 2-Lane Road Driving, Dispatch, Disembark, 120s Siren & Collisions ---
  function cruiserNextRand(cr) {
    let x = cr.rngState >>> 0;
    if (x === 0) x = 2654435761;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    cr.rngState = x >>> 0;
    return (cr.rngState >>> 0) / 4294967296;
  }

  function obbHitsAabb(cx, cy, fx, fy, rx, ry, hL, hW, rect) {
    const rcx = rect.x + (rect.w || 0) * 0.5;
    const rcy = rect.y + (rect.h || 0) * 0.5;
    const rhx = (rect.w || 0) * 0.5;
    const rhy = (rect.h || 0) * 0.5;
    const dx = rcx - cx;
    const dy = rcy - cy;
    if (Math.abs(dx) > rhx + Math.abs(fx) * hL + Math.abs(rx) * hW) return false;
    if (Math.abs(dy) > rhy + Math.abs(fy) * hL + Math.abs(ry) * hW) return false;
    if (Math.abs(dx * fx + dy * fy) > hL + Math.abs(fx) * rhx + Math.abs(fy) * rhy) return false;
    if (Math.abs(dx * rx + dy * ry) > hW + Math.abs(rx) * rhx + Math.abs(ry) * rhy) return false;
    return true;
  }

  function resolveCircleOBB(entity, cx, cy, angle, halfLen, halfWid, preferLateralPush = true) {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const dx = entity.x - cx;
    const dy = entity.y - cy;
    const lx = dx * cosA + dy * sinA;
    const ly = -dx * sinA + dy * cosA;
    const r = entity.radius || 13;
    const clampedX = clamp(lx, -halfLen, halfLen);
    const clampedY = clamp(ly, -halfWid, halfWid);
    const diffX = lx - clampedX;
    const diffY = ly - clampedY;
    const dSq = diffX * diffX + diffY * diffY;
    if (dSq >= r * r) return false;

    let outLx = lx;
    let outLy = ly;
    if (dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      outLx = clampedX + (diffX / d) * (r + 0.5);
      outLy = clampedY + (diffY / d) * (r + 0.5);
    } else if (preferLateralPush) {
      const signY = ly >= 0 ? 1 : -1;
      outLy = signY * (halfWid + r + 1);
    } else {
      const penX = halfLen - Math.abs(lx);
      const penY = halfWid - Math.abs(ly);
      if (penX < penY) outLx = (lx >= 0 ? 1 : -1) * (halfLen + r + 1);
      else outLy = (ly >= 0 ? 1 : -1) * (halfWid + r + 1);
    }
    entity.x = cx + outLx * cosA - outLy * sinA;
    entity.y = cy + outLx * sinA + outLy * cosA;
    return true;
  }

  function sampleRoadEdge(edge, s, lateralOffset = 0) {
    const len = Math.max(1e-4, edge.length);
    const t = clamp(s / len, 0, 1);
    if (!edge.isCurved) {
      return {
        x: edge.p0.x + (edge.p3.x - edge.p0.x) * t + edge.rx * lateralOffset,
        y: edge.p0.y + (edge.p3.y - edge.p0.y) * t + edge.ry * lateralOffset,
        angle: Math.atan2(edge.fy, edge.fx)
      };
    }
    const theta = edge.startAngle + edge.deltaAngle * t;
    const effR = edge.radius + (edge.deltaAngle > 0 ? -lateralOffset : lateralOffset);
    return {
      x: edge.arcCenter.x + Math.cos(theta) * effR,
      y: edge.arcCenter.y + Math.sin(theta) * effR,
      angle: theta + (edge.deltaAngle >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5)
    };
  }

  function findCruiserRoadPath(graph, startEdgeId, startS, destEdgeId, destS) {
    if (!graph || !graph.edges || !graph.nodes) return [];
    if (startEdgeId === destEdgeId && startS <= destS + 16) return [];
    const startEdge = graph.edges[startEdgeId];
    const destEdge = graph.edges[destEdgeId];
    if (!startEdge || !destEdge) return [];
    const startNode = startEdge.to;
    const goalNode = destEdge.from;
    if (startNode === goalNode) return [destEdgeId];

    const n = graph.nodes.length;
    const distArr = new Float64Array(n);
    const prevNode = new Int32Array(n);
    const prevEdge = new Int32Array(n);
    const visited = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      distArr[i] = Infinity;
      prevNode[i] = -1;
      prevEdge[i] = -1;
    }
    distArr[startNode] = 0;
    const pq = [{ id: startNode, d: 0 }];
    while (pq.length > 0) {
      let bestI = 0;
      for (let i = 1; i < pq.length; i++) {
        if (pq[i].d < pq[bestI].d) bestI = i;
      }
      const cur = pq.splice(bestI, 1)[0];
      const u = cur.id;
      if (visited[u]) continue;
      visited[u] = 1;
      if (u === goalNode) break;
      const outEdges = graph.nodes[u].outEdges || [];
      for (let i = 0; i < outEdges.length; i++) {
        const eid = outEdges[i];
        const e = graph.edges[eid];
        if (!e) continue;
        const v = e.to;
        const nd = distArr[u] + e.cost;
        if (nd < distArr[v]) {
          distArr[v] = nd;
          prevNode[v] = u;
          prevEdge[v] = eid;
          pq.push({ id: v, d: nd });
        }
      }
    }
    if (!visited[goalNode]) return [];
    const route = [];
    let cur = goalNode;
    while (cur !== startNode && cur !== -1) {
      const pe = prevEdge[cur];
      if (pe >= 0) route.push(pe);
      cur = prevNode[cur];
    }
    route.reverse();
    route.push(destEdgeId);
    return route;
  }

  function findNearestCurbsideDropoff(state, targetX, targetY, excludeCruiserId = null) {
    const bp = state.blueprint;
    const graph = bp && bp.roadLaneGraph;
    if (!graph || !graph.straightEdgeIds || !graph.straightEdgeIds.length) return null;
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.cruisers) || {};
    const laneOff = graph.laneOffset != null ? graph.laneOffset : (cfg.laneOffset || 72);
    const curbOff = cfg.curbsideOffset != null ? cfg.curbsideOffset : 98;
    const latPull = curbOff - laneOff;
    const hL = (cfg.length || 144) * 0.5;
    const hW = (cfg.width || 62) * 0.5;

    const cws = (bp.crosswalks || []).map((cw) => cw.rect || cw);
    const walls = bp.walls || [];
    const others = (state.cruisers || []).filter((c) => c.id !== excludeCruiserId);

    const isClear = (cx, cy, fx, fy, rx, ry, strictCw) => {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.shape === "diagonal") continue;
        if (obbHitsAabb(cx, cy, fx, fy, rx, ry, hL + 2, hW + 2, w)) return false;
      }
      if (strictCw) {
        for (let i = 0; i < cws.length; i++) {
          if (obbHitsAabb(cx, cy, fx, fy, rx, ry, hL + 6, hW + 2, cws[i])) return false;
        }
      }
      for (let i = 0; i < others.length; i++) {
        const o = others[i];
        if (o.state === "parked_alert" && dist(cx, cy, o.x, o.y) < 170) return false;
        if (o.state === "responding" && o.targetEdgeId >= 0) {
          const oe = graph.edges[o.targetEdgeId];
          if (oe) {
            const op = sampleRoadEdge(oe, o.targetEdgeS, latPull);
            if (dist(cx, cy, op.x, op.y) < 170) return false;
          }
        }
      }
      return true;
    };

    let best = null;
    let bestD = Infinity;
    for (let pass = 0; pass < 2 && !best; pass++) {
      const strictCw = pass === 0;
      for (let i = 0; i < graph.straightEdgeIds.length; i++) {
        const eid = graph.straightEdgeIds[i];
        const e = graph.edges[eid];
        if (!e || e.length < 150) continue;
        const proj = (targetX - e.p0.x) * e.fx + (targetY - e.p0.y) * e.fy;
        const margin = Math.min(82, e.length * 0.42);
        const s = clamp(proj, margin, e.length - margin);
        const pt = sampleRoadEdge(e, s, latPull);
        const d = dist(pt.x, pt.y, targetX, targetY);
        if (d < bestD && isClear(pt.x, pt.y, e.fx, e.fy, e.rx, e.ry, strictCw)) {
          bestD = d;
          best = {
            edgeId: eid,
            s,
            x: pt.x,
            y: pt.y,
            angle: pt.angle,
            curbX: pt.x + e.rx * (hW + 18),
            curbY: pt.y + e.ry * (hW + 18)
          };
        }
      }
    }
    if (!best) {
      const eid = graph.straightEdgeIds[0];
      const e = graph.edges[eid];
      const s = e.length * 0.5;
      const pt = sampleRoadEdge(e, s, latPull);
      best = { edgeId: eid, s, x: pt.x, y: pt.y, angle: pt.angle, curbX: pt.x + e.rx * (hW + 18), curbY: pt.y + e.ry * (hW + 18) };
    }
    return best;
  }

  function dispatchNearestCruiser(state, x, y, reason = "alarm") {
    const bp = state.blueprint;
    const graph = bp && bp.roadLaneGraph;
    const list = state.cruisers;
    if (!graph || !list || !list.length) return null;

    let best = null;
    let bestDrop = null;
    let bestRoute = null;
    let bestCost = Infinity;

    for (let i = 0; i < list.length; i++) {
      const cr = list[i];
      if (cr.state !== "patrol" || cr.officerOut || cr.officerDead) continue;
      const drop = findNearestCurbsideDropoff(state, x, y, cr.id);
      if (!drop) continue;
      const route = findCruiserRoadPath(graph, cr.edgeId, cr.edgeS, drop.edgeId, drop.s);
      let cost = dist(cr.x, cr.y, drop.x, drop.y);
      if (route.length > 0) {
        cost = 0;
        for (let r = 0; r < route.length; r++) {
          cost += graph.edges[route[r]] ? graph.edges[route[r]].cost : 0;
        }
      } else if (cr.edgeId === drop.edgeId && cr.edgeS <= drop.s + 16) {
        cost = Math.max(0, drop.s - cr.edgeS);
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = cr;
        bestDrop = drop;
        bestRoute = route;
      }
    }
    if (!best) return null;

    best.state = "responding";
    best.lightbarActive = true;
    best.sirenActive = true;
    best.sirenExitTimer = 0;
    best.incidentX = x;
    best.incidentY = y;
    best.incidentReason = reason;
    best.targetEdgeId = bestDrop.edgeId;
    best.targetEdgeS = bestDrop.s;
    best.routeEdgeIds = bestRoute || [];
    best.routeIndex = 0;
    if (best.edgeId === bestDrop.edgeId && best.edgeS <= bestDrop.s + 16) {
      best.state = "pulling_over";
    }
    addPopup(state, best.x, best.y - 36, "UNIT DISPATCHED!", "#f87171");
    return best;
  }

  function disembarkCruiserOfficer(state, cr) {
    if (cr.officerOut || cr.officerDead) return null;
    const bp = state.blueprint;
    const { TUNING } = window.TF.config;
    const cfg = TUNING.cruisers || {};
    const crFx = Math.cos(cr.angle);
    const crFy = Math.sin(cr.angle);
    const crRx = -crFy;
    const crRy = crFx;
    const hL = (cr.length || 144) * 0.5;
    const hW = (cr.width || 62) * 0.5;
    const copR = TUNING.copRadius || 14;

    const rawExitX = cr.x + crRx * (hW + 20);
    const rawExitY = cr.y + crRy * (hW + 20);
    const clearPos = ensureClearSpawn(bp, rawExitX, rawExitY, copR, state.lockedDoors);
    const probe = { x: clearPos.x, y: clearPos.y, radius: copR };
    if (resolveCircleOBB(probe, cr.x, cr.y, cr.angle, hL, hW, true)) {
      moveEntityWithCollisions(probe, 0, 0, 0, bp, state.lockedDoors);
    }

    const swId = nearestSidewalkNode(bp, probe.x, probe.y);
    const copId = `cop_cr_${cr.id}_${state.nextCopId++}`;
    const cop = spawnCop(state, copId, swId, false, {
      role: "cruiser_officer",
      spawnPos: { x: probe.x, y: probe.y }
    });
    cop.cruiserId = cr.id;
    cop.disembarkGrace = 0.65;
    const p = state.players[0];
    if (cr.incidentReason === "street_sighting" || (cr.incidentReason === "blocking" && (state.heat > 0 || state.committedCrime))) {
      cop.state = "chase";
      cop.suspicion = 1;
      cop.lastSeenX = p.x;
      cop.lastSeenY = p.y;
      cop.searchTimer = 6.0;
    } else {
      setCopInvestigate(state, cop, cr.incidentX || p.x, cr.incidentY || p.y, 20.0, true);
    }
    state.cops.push(cop);

    cr.state = "parked_alert";
    cr.speed = 0;
    cr.vx = 0;
    cr.vy = 0;
    cr.braking = false;
    cr.lightbarActive = true;
    cr.sirenActive = true;
    cr.sirenExitTimer = cfg.sirenPostExitDuration != null ? cfg.sirenPostExitDuration : 120;
    cr.officerOut = true;
    cr.officerCopId = cop.id;
    cr.blockTimer = 0;
    addPopup(state, probe.x, probe.y - 24, "OFFICER DEPLOYED!", "#60a5fa");
    return cop;
  }

  function shouldCivYieldAtCrosswalk(state, civ, targetNode) {
    const cruisers = state.cruisers;
    if (!cruisers || !cruisers.length || !targetNode) return false;
    const cws = state.blueprint.crosswalks;
    if (!cws || !cws.length) return false;
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.cruisers) || {};
    const yieldDist = cfg.crosswalkYieldDist != null ? cfg.crosswalkYieldDist : 180;

    const dx = targetNode.x - civ.x;
    const dy = targetNode.y - civ.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return false;
    const probeX = civ.x + (dx / d) * Math.min(24, d);
    const probeY = civ.y + (dy / d) * Math.min(24, d);

    for (let i = 0; i < cws.length; i++) {
      const cr = cws[i].rect || cws[i];
      // Only pause if civilian is still outside the crosswalk (don't freeze mid-road!)
      if (pointInRect(civ.x, civ.y, cr)) return false;
      const expanded = { x: cr.x - 16, y: cr.y - 16, w: cr.w + 32, h: cr.h + 32 };
      if (!pointInRect(probeX, probeY, expanded)) continue;
      const cwCx = cr.x + cr.w * 0.5;
      const cwCy = cr.y + cr.h * 0.5;
      for (let j = 0; j < cruisers.length; j++) {
        const veh = cruisers[j];
        if (veh.speed <= 10 || veh.state === "parked_alert") continue;
        const vd = dist(veh.x, veh.y, cwCx, cwCy);
        if (vd > yieldDist) continue;
        const vx = Math.cos(veh.angle);
        const vy = Math.sin(veh.angle);
        const dirX = (cwCx - veh.x) / Math.max(1, vd);
        const dirY = (cwCy - veh.y) / Math.max(1, vd);
        if (vx * dirX + vy * dirY > 0.25) return true;
      }
    }
    return false;
  }

  function pickNextCruiserPatrolEdge(graph, cr, curEdge) {
    const out = graph.nodes[curEdge.to].outEdges || [];
    if (!out.length) return -1;
    if (out.length === 1) return out[0];
    const nonUturn = out.filter((eid) => graph.edges[eid] && graph.edges[eid].kind !== "uturn");
    const pool = nonUturn.length ? nonUturn : out;
    // Slight preference for straight-through on patrol, with natural turns
    const weights = pool.map((eid) => {
      const e = graph.edges[eid];
      return e && e.kind === "intersection_straight" ? 1.8 : 1.0;
    });
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i];
    let r = cruiserNextRand(cr) * sum;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  function initiateCurbsidePullover(cr, graph, targetX, targetY, reason) {
    const curEdge = graph.edges[cr.edgeId];
    cr.state = "pulling_over";
    cr.lightbarActive = true;
    cr.sirenActive = true;
    cr.sirenExitTimer = 0;
    cr.incidentX = targetX;
    cr.incidentY = targetY;
    cr.incidentReason = reason;
    cr.routeEdgeIds = [];
    cr.routeIndex = 0;
    if (curEdge && curEdge.kind === "straight") {
      cr.targetEdgeId = curEdge.id;
      const stopLead = Math.max(60, Math.min(130, (cr.speed * cr.speed) / (2 * 440) + 36));
      cr.targetEdgeS = clamp(cr.edgeS + stopLead, cr.edgeS + 20, Math.max(cr.edgeS + 20, curEdge.length - 65));
    } else {
      const nextOut = curEdge ? (graph.nodes[curEdge.to].outEdges || []) : [];
      const nextStraight = nextOut.find((eid) => graph.edges[eid] && graph.edges[eid].kind === "straight");
      if (nextStraight != null) {
        const ne = graph.edges[nextStraight];
        cr.targetEdgeId = nextStraight;
        cr.targetEdgeS = Math.min(ne.length - 65, 110);
        cr.routeEdgeIds = [nextStraight];
        cr.routeIndex = 0;
      } else {
        cr.targetEdgeId = cr.edgeId;
        cr.targetEdgeS = curEdge ? curEdge.length : cr.edgeS;
      }
    }
  }

  function updateCruisers(state, dt) {
    const list = state.cruisers;
    const bp = state.blueprint;
    const graph = bp && bp.roadLaneGraph;
    if (!list || !list.length || !graph || !graph.edges) return;

    const { TUNING } = window.TF.config;
    const cfg = TUNING.cruisers || {};
    const baseWalk = cfg.basePlayerWalkSpeed || 185;
    const baseSprint = baseWalk * (cfg.basePlayerSprintMult || 1.56);
    const patrolSpd = baseWalk * (cfg.patrolSpeedMul != null ? cfg.patrolSpeedMul : 1.0);
    const responseSpd = baseSprint * (cfg.responseSpeedMul != null ? cfg.responseSpeedMul : 1.2);
    const laneOff = graph.laneOffset != null ? graph.laneOffset : (cfg.laneOffset || 72);
    const curbPullLat = (cfg.curbsideOffset != null ? cfg.curbsideOffset : 98) - laneOff;
    const accelN = cfg.accel || 260;
    const decelN = cfg.brakeDecel || 440;
    const accelE = cfg.emergencyAccel || 420;
    const decelE = cfg.emergencyBrakeDecel || 560;
    const pedBrakeDist = cfg.pedBrakeDist || 145;
    const blockDisembarkSec = cfg.blockDisembarkSec || 1.35;
    const nightFactor = (state.atmosphere && state.atmosphere.nightFactor) || 0;
    const visionRangeBase = (cfg.visionRange || 250) * (1 - nightFactor * (1 - (cfg.visionNightMult != null ? cfg.visionNightMult : 0.68)));
    const visionHalf = cfg.visionHalfAngle != null ? cfg.visionHalfAngle : 0.83;

    const p = state.players[0];
    const rCivs = state.roamingCivs || [];
    const sCivs = state.civilians || [];
    const cops = state.cops || [];

    for (let i = 0; i < list.length; i++) {
      const cr = list[i];
      const hL = (cr.length || 144) * 0.5;
      const hW = (cr.width || 62) * 0.5;
      if (cr.lightbarActive) {
        cr.lightbarPhase += dt * (cr.state === "responding" ? 13 : 9.5);
      } else {
        cr.lightbarPhase = 0;
      }

      if (cr.state === "parked_alert") {
        cr.speed = 0;
        cr.vx = 0;
        cr.vy = 0;
        cr.braking = false;
        cr.steerAngle += (0 - cr.steerAngle) * clamp(dt * 8, 0, 1);
        cr.lightbarActive = true;
        if (cr.sirenActive) {
          cr.sirenExitTimer = Math.max(0, cr.sirenExitTimer - dt);
          if (cr.sirenExitTimer <= 0) {
            cr.sirenActive = false;
          }
        }
        const linked = cops.find((o) => o.id === cr.officerCopId);
        if (!linked || linked.dead) {
          cr.officerDead = true;
          cr.officerOut = false;
          cr.officerCopId = null;
          cr.sirenActive = false;
          cr.lightbarActive = false;
          cr.state = "idle_abandoned";
        }
        continue;
      }
      if (cr.state === "idle_abandoned") {
        cr.speed = 0;
        cr.vx = 0;
        cr.vy = 0;
        cr.braking = false;
        continue;
      }

      const curEdge = graph.edges[cr.edgeId];
      if (!curEdge) continue;

      // Patrol windshield vision (night- & smoke-attenuated, blocked by walls/doors)
      if (cr.state === "patrol" && !cr.officerOut && !cr.officerDead) {
        const fx = Math.cos(cr.angle);
        const fy = Math.sin(cr.angle);
        const wx = cr.x + fx * 34;
        const wy = cr.y + fy * 34;
        const dToP = dist(wx, wy, p.x, p.y);
        const effRange = visionRangeBase * (p.sneaking ? 0.8 : 1.0);
        if (dToP <= effRange) {
          const angToP = Math.atan2(p.y - wy, p.x - wx);
          if (Math.abs(angleDiff(cr.angle, angToP)) <= visionHalf) {
            const hasHeat = state.heatLevel >= 1 || state.heat > 0 || state.committedCrime;
            const streetCrime =
              p.aiming ||
              p.gunCooldown > 0.05 ||
              (p.activeAction && (p.activeAction.kind === "loot" || p.activeAction.kind === "lockpick" || p.activeAction.kind === "panel" || p.activeAction.kind === "unlock_safe")) ||
              (state.recentCrimeEvent && (state.time - state.recentCrimeEvent.time) <= 2.5 && dist(p.x, p.y, state.recentCrimeEvent.x, state.recentCrimeEvent.y) <= effRange + 80);
            if ((hasHeat || streetCrime) && hasLineOfSight(wx, wy, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
              state.spottedThisTick = true;
              state.committedCrime = true;
              if (state.heatLevel < 1) addHeat(state, 12, p.x, p.y);
              initiateCurbsidePullover(cr, graph, p.x, p.y, "street_sighting");
              addPopup(state, cr.x, cr.y - 36, "SPOTTED!", "#f87171");
              state.events.push({ type: "alert" });
            }
          }
        }
      }

      const isEmergency = cr.state === "responding" || cr.state === "pulling_over";
      const cruiseBase = isEmergency ? responseSpd : patrolSpd;
      let targetSpd = cruiseBase * (curEdge.speedFactor != null ? curEdge.speedFactor : 1.0);

      // Peek upcoming edge for smooth turn pre-braking
      let nextEdgeId = -1;
      if ((cr.state === "responding" || cr.state === "pulling_over") && cr.routeIndex < cr.routeEdgeIds.length) {
        nextEdgeId = cr.routeEdgeIds[cr.routeIndex];
      } else {
        const out = graph.nodes[curEdge.to].outEdges || [];
        if (out.length === 1) nextEdgeId = out[0];
        else if (cr._plannedNextEdge >= 0 && out.includes(cr._plannedNextEdge)) nextEdgeId = cr._plannedNextEdge;
        else {
          cr._plannedNextEdge = pickNextCruiserPatrolEdge(graph, cr, curEdge);
          nextEdgeId = cr._plannedNextEdge;
        }
      }
      const distToEdgeEnd = Math.max(0, curEdge.length - cr.edgeS);
      if (nextEdgeId >= 0 && graph.edges[nextEdgeId] && distToEdgeEnd < 160) {
        const nextSpd = cruiseBase * (graph.edges[nextEdgeId].speedFactor != null ? graph.edges[nextEdgeId].speedFactor : 1.0);
        if (nextSpd < targetSpd) {
          const decelUse = isEmergency ? decelE : decelN;
          const allowed = Math.sqrt(Math.max(0, nextSpd * nextSpd + 2 * decelUse * Math.max(0, distToEdgeEnd - 12)));
          targetSpd = Math.min(targetSpd, allowed);
        }
      }

      // Pull-over curbside braking & lateral lane pull
      if ((cr.state === "responding" || cr.state === "pulling_over") && curEdge.id === cr.targetEdgeId) {
        const rem = cr.targetEdgeS - cr.edgeS;
        if (rem <= 180) {
          cr.targetLateralOffset = curbPullLat;
          cr.state = "pulling_over";
          const allowed = Math.sqrt(Math.max(0, 2 * decelE * Math.max(0, rem - 8)));
          targetSpd = Math.min(targetSpd, allowed);
          if (rem <= 16 && cr.speed <= 18) {
            cr.edgeS = Math.min(curEdge.length - 48, cr.targetEdgeS);
            cr.lateralOffset = cr.targetLateralOffset;
            const fp = sampleRoadEdge(curEdge, cr.edgeS, cr.lateralOffset);
            cr.x = fp.x;
            cr.y = fp.y;
            cr.angle = fp.angle;
            disembarkCruiserOfficer(state, cr);
            continue;
          }
        } else {
          cr.targetLateralOffset = 0;
        }
      } else {
        cr.targetLateralOffset = 0;
      }

      // Pedestrian, officer, and other-cruiser safety braking
      const cosA = Math.cos(cr.angle);
      const sinA = Math.sin(cr.angle);
      let obstacleBraking = false;
      const checkActorAhead = (ax, ay, extraPad) => {
        const dx = ax - cr.x;
        const dy = ay - cr.y;
        const lf = dx * cosA + dy * sinA;
        const lr = -dx * sinA + dy * cosA;
        if (lf > hL - 6 && lf < hL + pedBrakeDist && Math.abs(lr) <= hW + extraPad) {
          const gap = Math.max(0, lf - (hL + extraPad + 14));
          const allowed = gap <= 2 ? 0 : Math.sqrt(2 * decelE * gap);
          if (allowed < targetSpd) {
            targetSpd = allowed;
            obstacleBraking = true;
          }
        }
      };
      for (let j = 0; j < rCivs.length; j++) {
        const rc = rCivs[j];
        if (!rc.dead && !(rc.knockoutTimer > 0)) checkActorAhead(rc.x, rc.y, 20);
      }
      for (let j = 0; j < sCivs.length; j++) {
        const sc = sCivs[j];
        if (!sc.dead && !(sc.knockoutTimer > 0)) checkActorAhead(sc.x, sc.y, 20);
      }
      for (let j = 0; j < cops.length; j++) {
        const cp = cops[j];
        if (!cp.dead && cp.cruiserId !== cr.id) checkActorAhead(cp.x, cp.y, 20);
      }
      let waitingOnCruiser = false;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const o = list[j];
        const dx = o.x - cr.x;
        const dy = o.y - cr.y;
        const lf = dx * cosA + dy * sinA;
        const lr = -dx * sinA + dy * cosA;
        if (lf > 0 && lf < (cr.length || 144) + 75 && Math.abs(lr) <= (cr.width || 62) + 18) {
          if (i < j && cr.waitTimer > 1.5 && o.speed < 12) continue; // deterministic deadlock breaker
          const gap = Math.max(0, lf - ((cr.length || 144) + 28));
          const allowed = gap <= 2 ? 0 : Math.sqrt(2 * decelE * gap);
          if (allowed < targetSpd) {
            targetSpd = allowed;
            obstacleBraking = true;
            waitingOnCruiser = true;
          }
        }
      }
      cr.waitTimer = waitingOnCruiser && cr.speed < 15 ? (cr.waitTimer || 0) + dt : 0;

      // Player ahead braking check (push handled in resolvePlayerCruiserCollisions)
      {
        const dx = p.x - cr.x;
        const dy = p.y - cr.y;
        const lf = dx * cosA + dy * sinA;
        const lr = -dx * sinA + dy * cosA;
        if (lf > hL - 6 && lf < hL + 92 && Math.abs(lr) <= hW + (p.radius || 13) + 10) {
          const gap = Math.max(0, lf - (hL + (p.radius || 13) + 4));
          const allowed = gap <= 2 ? 0 : Math.sqrt(2 * decelE * gap);
          if (allowed < targetSpd) {
            targetSpd = allowed;
            obstacleBraking = true;
          }
          cr.blockTimer = (cr.blockTimer || 0) + dt;
        } else {
          cr.blockTimer = Math.max(0, (cr.blockTimer || 0) - dt * 0.6);
        }
        // 0-Heat blocking stays non-hostile (brake + non-lethal lateral push only).
        // Escalate to pullover/disembark only when player has Heat or committed a crime.
        if (
          cr.state === "patrol" &&
          !cr.officerOut &&
          cr.blockTimer > 0.25 &&
          (state.heat > 0 || state.heatLevel >= 1 || state.committedCrime)
        ) {
          initiateCurbsidePullover(cr, graph, p.x, p.y, "blocking");
        }
      }

      // Smooth speed integration
      const prevSpd = cr.speed;
      if (targetSpd > cr.speed) {
        cr.speed = Math.min(targetSpd, cr.speed + (isEmergency ? accelE : accelN) * dt);
        cr.braking = false;
      } else {
        cr.speed = Math.max(targetSpd, cr.speed - (isEmergency ? decelE : decelN) * dt);
        cr.braking = obstacleBraking || (prevSpd - cr.speed) > 4;
      }

      // Smooth lateral lane / curbside merge (zero snapping)
      const latDelta = cr.targetLateralOffset - cr.lateralOffset;
      const maxLatStep = Math.max(20, cr.speed * 0.45) * dt;
      if (Math.abs(latDelta) <= maxLatStep) cr.lateralOffset = cr.targetLateralOffset;
      else cr.lateralOffset += Math.sign(latDelta) * maxLatStep;

      // Advance along road lane graph (preserving leftover distance across seamless arcs)
      let adv = cr.speed * dt;
      cr.wheelSpin = (cr.wheelSpin || 0) + adv / 10.2;
      let edgeRef = curEdge;
      let safety = 0;
      while (adv > 0 && safety++ < 4) {
        const rem = edgeRef.length - cr.edgeS;
        if (adv < rem) {
          cr.edgeS += adv;
          adv = 0;
        } else {
          adv -= rem;
          cr.edgeS = 0;
          let pickedNext = -1;
          if ((cr.state === "responding" || cr.state === "pulling_over") && cr.routeIndex < cr.routeEdgeIds.length) {
            pickedNext = cr.routeEdgeIds[cr.routeIndex++];
          } else if (cr._plannedNextEdge >= 0 && (graph.nodes[edgeRef.to].outEdges || []).includes(cr._plannedNextEdge)) {
            pickedNext = cr._plannedNextEdge;
            cr._plannedNextEdge = -1;
          } else {
            pickedNext = pickNextCruiserPatrolEdge(graph, cr, edgeRef);
          }
          if (pickedNext < 0 || !graph.edges[pickedNext]) {
            cr.edgeS = edgeRef.length;
            cr.speed = 0;
            break;
          }
          cr.edgeId = pickedNext;
          edgeRef = graph.edges[pickedNext];
          if (cr.state === "pulling_over" && edgeRef.id === cr.targetEdgeId && cr.targetEdgeS <= 0) {
            cr.targetEdgeS = Math.min(edgeRef.length - 65, 110);
          }
        }
      }

      const prevX = cr.x;
      const prevY = cr.y;
      const sample = sampleRoadEdge(edgeRef, cr.edgeS, edgeRef.isCurved ? 0 : cr.lateralOffset);
      const steerErr = angleDiff(cr.angle, sample.angle);
      cr.steerAngle = clamp(edgeRef.isCurved ? (edgeRef.deltaAngle > 0 ? 0.34 : -0.34) : steerErr * 1.4, -0.45, 0.45);
      cr.x = sample.x;
      cr.y = sample.y;
      cr.angle = sample.angle;
      cr.vx = dt > 1e-4 ? (cr.x - prevX) / dt : Math.cos(cr.angle) * cr.speed;
      cr.vy = dt > 1e-4 ? (cr.y - prevY) / dt : Math.sin(cr.angle) * cr.speed;
    }
  }

  function resolvePlayerCruiserCollisions(state, dt) {
    const list = state.cruisers;
    if (!list || !list.length) return;
    const p = state.players[0];
    const bp = state.blueprint;
    const cfg = (window.TF.config.TUNING && window.TF.config.TUNING.cruisers) || {};
    const pushSpd = cfg.blockPushSpeed || 165;
    for (let i = 0; i < list.length; i++) {
      const cr = list[i];
      const hL = (cr.length || 144) * 0.5;
      const hW = (cr.width || 62) * 0.5;
      const hit = resolveCircleOBB(p, cr.x, cr.y, cr.angle, hL, hW, true);
      if (hit) {
        if (cr.speed > 10) {
          const cosA = Math.cos(cr.angle);
          const sinA = Math.sin(cr.angle);
          const lr = -(p.x - cr.x) * sinA + (p.y - cr.y) * cosA;
          const sideSign = lr >= 0 ? 1 : -1;
          // Gentle non-lethal lateral push out of the traffic lane (never deals damage)
          moveEntityWithCollisions(p, -sinA * sideSign * pushSpd, cosA * sideSign * pushSpd, dt, bp, state.lockedDoors);
          cr.blockTimer = (cr.blockTimer || 0) + dt * 1.5;
        } else {
          moveEntityWithCollisions(p, 0, 0, 0, bp, state.lockedDoors);
        }
      }
    }
  }

  function dispatchElevator(state, elev, targetFloor) {
    if (!elev || !Array.isArray(elev.stops) || !elev.stops.includes(targetFloor)) return false;
    if (elev.state !== "idle") return false;
    if (elev.currentFloor === targetFloor) {
      elev.doorOpen = 1;
      return false;
    }
    elev.targetFloor = targetFloor;
    elev.state = "closing";
    elev.doorTimer = 0.35;
    return true;
  }

  function updateElevators(state, dt) {
    const list = state.elevators;
    if (!list || !list.length) return;
    const p = state.players && state.players[0];
    const audio = window.TF && window.TF.audio;
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (el.state === "idle") {
        el.doorOpen = Math.min(1, (el.doorOpen || 0) + dt * 3.0);
        // Check player prompt if standing near lobby or inside cab
        if (p && state.mode === "playing" && !state.targetedLoot && !state.targetedInteract) {
          const inCab = Math.abs(p.x - el.cx) < el.w * 0.5 && Math.abs(p.y - el.cy) < el.h * 0.5 && (p.floor || 0) === el.currentFloor;
          const atLobby = dist(p.x, p.y, el.lobbyX, el.lobbyY) <= 50 && el.stops.includes(p.floor || 0);
          if (inCab) {
            const nextStop = el.currentFloor === 0 ? 4 : el.currentFloor === 1 ? 4 : 0;
            state.targetedInteract = {
              kind: "elevator",
              keyCap: "E",
              title: `ELEVATOR (${el.currentFloor + 1}F)`,
              subtitle: `RIDE TO ${nextStop + 1}F`,
              accentColor: "#38bdf8",
              progress: 0
            };
          } else if (atLobby && el.currentFloor !== (p.floor || 0)) {
            state.targetedInteract = {
              kind: "elevator_call",
              keyCap: "E",
              title: `CALL ELEVATOR`,
              subtitle: `CURRENT: ${el.currentFloor + 1}F`,
              accentColor: "#38bdf8",
              progress: 0
            };
          }
        }
        continue;
      }
      if (el.state === "closing") {
        el.doorTimer -= dt;
        el.doorOpen = Math.max(0, el.doorTimer / 0.35);
        if (el.doorTimer <= 0) {
          el.doorOpen = 0;
          el.state = "moving";
        }
        continue;
      }
      if (el.state === "moving") {
        const destZ = (el.stopYs && el.stopYs[el.targetFloor] != null) ? el.stopYs[el.targetFloor] : (4 + el.targetFloor * 112);
        const speed = 185;
        const delta = destZ - el.z;
        const step = Math.sign(delta) * Math.min(Math.abs(delta), speed * dt);
        el.z += step;
        // Carry player smoothly if inside cab
        if (p && Math.abs(p.x - el.cx) < el.w * 0.5 && Math.abs(p.y - el.cy) < el.h * 0.5) {
          p.z = el.z;
          p.elevation = el.z;
          p.grounded = true;
          p.fallStartY = el.z;
          p.floor = el.targetFloor;
          p.ridingElevatorId = el.id;
        }
        // Carry cops smoothly if inside cab
        for (let ci = 0; ci < (state.cops || []).length; ci++) {
          const cop = state.cops[ci];
          if (Math.abs(cop.x - el.cx) < el.w * 0.5 && Math.abs(cop.y - el.cy) < el.h * 0.5) {
            cop.z = el.z;
            cop.elevation = el.z;
            cop.floor = el.targetFloor;
          }
        }
        if (Math.abs(destZ - el.z) <= 0.5) {
          el.z = destZ;
          el.currentFloor = el.targetFloor;
          el.state = "idle";
          el.doorOpen = 0.05;
          if (p && p.ridingElevatorId === el.id) {
            p.z = destZ;
            p.elevation = destZ;
            p.fallStartY = destZ;
            p.floor = el.currentFloor;
            p.ridingElevatorId = null;
          }
          for (let ci = 0; ci < (state.cops || []).length; ci++) {
            const cop = state.cops[ci];
            if (Math.abs(cop.x - el.cx) < el.w * 0.5 && Math.abs(cop.y - el.cy) < el.h * 0.5) {
              cop.z = destZ;
              cop.elevation = destZ;
              cop.floor = el.currentFloor;
            }
          }
          if (audio && audio.elevatorDing) audio.elevatorDing();
          emitNoise(state, el.cx, el.cy, 420, true, el.currentFloor);
          state.lastElevatorDing = {
            time: state.time,
            floor: el.currentFloor,
            x: el.cx,
            y: el.cy,
            radius: 420,
            elevatorId: el.id
          };
          addPopup(state, el.cx, el.cy - 22, `DING! ${el.currentFloor + 1}F`, "#38bdf8");
        }
      }
    }
  }

  function stepSimulation(state, input, dt) {
    if (state.mode !== "playing") return;
    const { TUNING } = window.TF.config;
    const stepDt = Math.max(0, Math.min(dt || 0, 0.05));
    state.time += stepDt;
    state.spottedThisTick = false;
    updateAtmosphere(state, stepDt);

    const p = state.players[0];
    updatePlayer(state, p, input, stepDt);
    if (state.mode !== "playing") return;
    if (state.elevators && state.elevators.length) {
      if (input && input.interact && !p.activeAction) {
        for (let ei = 0; ei < state.elevators.length; ei++) {
          const el = state.elevators[ei];
          if (el.state !== "idle") continue;
          const inCab = Math.abs(p.x - el.cx) < el.w * 0.5 && Math.abs(p.y - el.cy) < el.h * 0.5 && (p.floor || 0) === el.currentFloor;
          const atLobby = dist(p.x, p.y, el.lobbyX, el.lobbyY) <= 50 && el.stops.includes(p.floor || 0);
          if (inCab) {
            const nextStop = el.currentFloor === 0 ? 4 : el.currentFloor === 1 ? 4 : 0;
            dispatchElevator(state, el, nextStop);
            break;
          } else if (atLobby && el.currentFloor !== (p.floor || 0)) {
            dispatchElevator(state, el, p.floor || 0);
            break;
          }
        }
      }
      updateElevators(state, stepDt);
    }

    updateRoomVisibility(state, p, stepDt);
    state.playerZoneTier = getZoneTierAt(state.blueprint, p.x, p.y, p.floor || 0);
    if (!state.blueprint.isHideout) {
      state.reconTimer = (state.reconTimer || 0) - stepDt;
      if (state.reconTimer <= 0) {
        state.reconTimer = 0.1;
        updateMinimapRecon(state, p);
      }
      updateCameras(state, stepDt);
      updateCivilians(state, stepDt);
      updateClerkCheckIns(state, stepDt);
      updateRoamingCivilians(state, stepDt);
      updateCruisers(state, stepDt);
      resolvePlayerCruiserCollisions(state, stepDt);
      updateCops(state, stepDt);
      if (state.mode !== "playing") return;

      // Heat decay when completely unseen (never decays below permanent heat stars)
      const minHeat = minHeatForStars(state.permanentHeatStars);
      if (state.heat > minHeat) {
        if (state.spottedThisTick) {
          state.evadeTimer = 0;
        } else {
          state.evadeTimer += stepDt;
          if (state.evadeTimer >= TUNING.evadeCooldown) {
            const prevLevel = state.heatLevel;
            state.heat = Math.max(minHeat, state.heat - 7 * stepDt);
            state.heatLevel = Math.max(state.permanentHeatStars || 0, heatLevelFromValue(state.heat));
            if (state.heatLevel < prevLevel && state.heatLevel === (state.permanentHeatStars || 0)) {
              if (state.heatLevel === 0) {
                addPopup(state, p.x, p.y - 26, "HEAT CLEARED!", "#34d399");
              } else {
                addPopup(state, p.x, p.y - 26, "HEAT COOLED!", "#fb923c");
              }
            }
          }
        }
      } else {
        state.heat = minHeat;
        state.heatLevel = Math.max(state.permanentHeatStars || 0, heatLevelFromValue(state.heat));
        state.evadeTimer = 0;
      }
    }

    // Update safe door open animations
    if (state.safes && state.safes.length) {
      for (let i = 0; i < state.safes.length; i++) {
        const sf = state.safes[i];
        if (sf.unlocked && sf.openAnim < 1) {
          sf.openAnim = Math.min(1, sf.openAnim + stepDt * 3.5);
        }
      }
    }

    // Update ephemeral FX
    for (const it of state.hideoutItems || []) {
      it.hitFlash = Math.max(0, (it.hitFlash || 0) - stepDt);
      it.wobble = Math.max(0, (it.wobble || 0) - stepDt * 3.4);
    }
    for (let i = state.smokeClouds.length - 1; i >= 0; i--) {
      state.smokeClouds[i].life -= stepDt;
      if (state.smokeClouds[i].life <= 0) state.smokeClouds.splice(i, 1);
    }
    for (let i = state.noiseRings.length - 1; i >= 0; i--) {
      const n = state.noiseRings[i];
      n.life -= stepDt;
      n.r = n.maxR * (1 - n.life / n.maxLife);
      if (n.life <= 0) state.noiseRings.splice(i, 1);
    }
    for (let i = state.tracers.length - 1; i >= 0; i--) {
      state.tracers[i].life -= stepDt;
      if (state.tracers[i].life <= 0) state.tracers.splice(i, 1);
    }
    if (state.glassShards && state.glassShards.length) {
      while (state.glassShards.length > MAX_GLASS_SHARDS) {
        state.glassShards.shift();
      }
      for (let i = state.glassShards.length - 1; i >= 0; i--) {
        const sh = state.glassShards[i];
        if (sh.life != null) {
          sh.life -= stepDt;
          if (sh.life <= 0) {
            state.glassShards.splice(i, 1);
            continue;
          }
        }
        if (sh.settleTime <= 0) continue;
        sh.x += sh.vx * stepDt;
        sh.y += sh.vy * stepDt;
        sh.rot += sh.vrot * stepDt;
        const drag = Math.exp(-12 * stepDt);
        sh.vx *= drag;
        sh.vy *= drag;
        sh.vrot *= drag;
        sh.settleTime -= stepDt;
        if (sh.settleTime <= 0) {
          sh.vx = 0;
          sh.vy = 0;
          sh.vrot = 0;
        }
      }
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= stepDt;
      pop.y -= 28 * stepDt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  window.TF.sim = {
    createRunState,
    stepSimulation,
    calcBagTotals,
    computePlayerStats,
    heatLevelFromValue,
    minHeatForStars,
    heatLabel,
    isLockedDoorBreachable,
    isBuildingSecurityDisabled,
    findPathOnNav,
    hasClearWalkLine,
    moveEntityWithCollisions,
    findVaultRoomAt,
    resolveAlertTarget,
    getCopSpeed,
    hasToolBeltItem,
    consumeToolBeltItem,
    isValidHideoutPlacement,
    startHideoutPlacement,
    isValidShedPlacement,
    startShedPlacement,
    cancelHideoutPlacement,
    setAtmosphereOverride,
    getAtmosphereSnapshot,
    triggerLightning,
    isPointInsideBuilding,
    computeRoamingCivCount,
    createRoamingCivilians,
    dispatchNearestCruiser,
    findNearestCurbsideDropoff,
    findCruiserRoadPath,
    resolveCircleOBB,
    getStairwellProgress,
    findContainingStairwell,
    isNearFloorTransition,
    getEntityFloorElevation,
    hasFloorAwareLOS,
    breakUpperWindow,
    getSupportElevationAt,
    getRoofSlabs,
    getRoofFloorIndex,
    getLotAwnings,
    getZoneTierAt,
    getStolenPhysicalCount,
    getEffectiveConcealLimitForPlayer,
    isPlayerLootExposed,
    updateMinimapRecon,
    updateClerkCheckIns,
    dispatchElevator,
    updateElevators
  };
})();
