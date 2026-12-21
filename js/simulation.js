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

  function resolveCircleRect(entity, rect) {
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

  function castVisionRay(ox, oy, angle, maxDist, walls, smokeClouds, lockedDoors) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let best = maxDist;

    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.kind === "counter" || w.kind === "window" || w.kind === "water") continue; // counters, windows & water don't block sight
      const t = rayRectIntersect(ox, oy, dx, dy, best, w);
      if (t !== null && t < best) best = t;
    }

    if (lockedDoors && lockedDoors.length) {
      for (let i = 0; i < lockedDoors.length; i++) {
        const d = lockedDoors[i];
        if (!d.locked) continue;
        // Pad by 1px so vision rays never leak through sub-pixel seams beside locked doors
        const padRect = { x: d.x - 1, y: d.y - 1, w: d.w + 2, h: d.h + 2 };
        const t = rayRectIntersect(ox, oy, dx, dy, best, padRect);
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

  function hasLineOfSight(ax, ay, bx, by, walls, smokeClouds, lockedDoors) {
    const d = dist(ax, ay, bx, by);
    if (d < 1) return true;
    const dx = (bx - ax) / d;
    const dy = (by - ay) / d;

    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.kind === "counter" || w.kind === "window" || w.kind === "water") continue;
      if (rayRectIntersect(ax, ay, dx, dy, d, w) !== null) return false;
    }

    if (lockedDoors && lockedDoors.length) {
      for (let i = 0; i < lockedDoors.length; i++) {
        const door = lockedDoors[i];
        if (!door.locked) continue;
        // Pad by 1px so LOS checks never leak through sub-pixel seams beside locked doors
        const padRect = { x: door.x - 1, y: door.y - 1, w: door.w + 2, h: door.h + 2 };
        if (rayRectIntersect(ax, ay, dx, dy, d, padRect) !== null) return false;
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

  window.TF.geom = {
    clamp,
    dist,
    angleDiff,
    pointInRect,
    resolveCircleRect,
    rayRectIntersect,
    rayCircleIntersect,
    castVisionRay,
    hasLineOfSight
  };

  // --- Simulation ---
  function computePlayerStats(upgrades) {
    const { TUNING } = window.TF.config;
    const u = upgrades || {};
    return {
      bagSlots: TUNING.baseBagSlots + (u.bag || 0) * 2,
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

  function createAdjacency(bp) {
    const adj = bp.patrolNodes.map(() => []);
    for (const [a, b] of bp.patrolEdges) {
      adj[a].push(b);
      adj[b].push(a);
    }
    return adj;
  }

  function nearestPatrolNode(bp, x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < bp.patrolNodes.length; i++) {
      const n = bp.patrolNodes[i];
      if (n.kind !== "road") continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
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

  function spawnCop(state, id, nodeIdx, isReinforcement) {
    const bp = state.blueprint;
    const nodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
    const node = nodes[nodeIdx % nodes.length];
    return {
      id,
      x: node.x,
      y: node.y,
      angle: 0,
      radius: window.TF.config.TUNING.copRadius,
      state: isReinforcement ? "investigate" : "patrol",
      targetNode: nodeIdx,
      prevNode: -1,
      lastSeenX: node.x,
      lastSeenY: node.y,
      suspicion: 0,
      searchTimer: 0,
      viewRange: isReinforcement ? 255 : 230,
      viewHalfAngle: 0.56,
      captureProgress: 0,
      isReinforcement: !!isReinforcement,
      stuckTimer: 0,
      prevX: node.x,
      prevY: node.y,
      sirenPhase: Math.random() * Math.PI * 2,
      scanPhase: Math.random() * Math.PI * 2,
      scanSpeed: 1.55 + Math.random() * 0.45,
      scanAmp: 0.48
    };
  }

  function createRunState(blueprint, save) {
    const { ITEMS, TUNING } = window.TF.config;
    const { createRng } = window.TF.rng;
    const rng = createRng(`${blueprint.seed}_run`);
    const stats = computePlayerStats(save.upgrades);

    // Co-op-ready: array of player entities even though M1 controls players[0]
    const players = [
      {
        id: "p1",
        x: blueprint.spawn.x,
        y: blueprint.spawn.y,
        angle: -Math.PI / 2,
        radius: TUNING.playerRadius,
        stamina: 100,
        maxStamina: 100,
        sprinting: false,
        sneaking: false,
        dashTimer: 0,
        dashCooldown: 0,
        dashDirX: 0,
        dashDirY: -1,
        smokes: stats.smokeCharges,
        bag: [], // [{ id, name, kind, category, value }]
        fencedCash: 0,
        cashCollected: 0,
        fenceBonusEarned: 0,
        itemsFenced: 0,
        activeAction: null, // { kind, label, progress, targetId }
        aiming: false,
        aimTimer: 0,
        gunCooldown: 0,
        stepTimer: 0,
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
        onDesk: !!s.onDesk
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

    const civilians = (blueprint.civilians || []).map((civ) => ({
      ...civ,
      angle: civ.facing != null ? civ.facing : Math.PI / 2,
      radius: 12,
      dead: false,
      scaredTimer: 0,
      calling: false,
      callProgress: 0,
      callCooldown: 0
    }));

    const lockedDoors = (blueprint.lockedDoors || []).map((ld) => ({
      ...ld,
      locked: true
    }));

    // Choose well-distributed sidewalk patrol starting nodes far from player spawn
    const swList =
      blueprint.sidewalkNodes && blueprint.sidewalkNodes.length
        ? blueprint.sidewalkNodes
        : blueprint.patrolNodes.filter((n) => n.kind === "road");
    const farNodes = swList
      .map((n) => ({ id: n.id, d: dist(n.x, n.y, blueprint.spawn.x, blueprint.spawn.y) }))
      .sort((a, b) => b.d - a.d);

    const cops = [];
    const startingCount = TUNING.startingCops;
    for (let i = 0; i < startingCount; i++) {
      const pick = farNodes[i * 8] || farNodes[i * 2] || farNodes[i] || { id: i };
      cops.push(spawnCop({ blueprint }, `cop_${i}`, pick.id, false));
    }

    const state = {
      mode: "playing", // "playing" | "extracted" | "busted"
      blueprint,
      adj: createAdjacency(blueprint),
      sidewalkAdj: createSidewalkAdjacency(blueprint),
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
      cameras,
      civilians,
      lockedDoors,
      cops,
      nextCopId: startingCount,
      revealedRooms: blueprint.isDebug
        ? new Set((blueprint.rooms || []).map((r) => r.id))
        : new Set(),
      roomRevealAlpha: blueprint.isDebug
        ? Object.fromEntries((blueprint.rooms || []).map((r) => [r.id, 1]))
        : {},
      smokeClouds: [],
      noiseRings: [],
      tracers: [],
      popups: [],
      events: [], // consumed by main/audio each frame
      prompt: null,
      result: null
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

  function emitNoise(state, x, y, radius, alertCops = true) {
    state.noiseRings.push({ x, y, r: 8, maxR: radius, life: 0.55, maxLife: 0.55 });
    if (!alertCops) return;
    for (const cop of state.cops) {
      if (dist(cop.x, cop.y, x, y) <= radius + 45) {
        if (cop.state !== "chase") {
          cop.state = "investigate";
          cop.lastSeenX = x;
          cop.lastSeenY = y;
          cop.searchTimer = 4.2;
        }
      }
    }
  }

  function addHeat(state, amount, alertX, alertY) {
    const { TUNING } = window.TF.config;
    state.committedCrime = true;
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
      } else {
        hotRaw += item.value;
        hotCount++;
        const demandMult = item.category === blueprint.hotCategory ? 1 + window.TF.config.TUNING.hotCategoryBonus : 1;
        hotAtFence += Math.round(item.value * demandMult * player.stats.fenceMult);
      }
    }

    return { cash, hotRaw, hotAtFence, hotCount };
  }

  function moveEntityWithCollisions(entity, vx, vy, dt, blueprint, lockedDoors) {
    entity.x += vx * dt;
    entity.y += vy * dt;

    const r = entity.radius;
    entity.x = clamp(entity.x, r, blueprint.world.width - r);
    entity.y = clamp(entity.y, r, blueprint.world.height - r);

    for (let i = 0; i < blueprint.walls.length; i++) {
      resolveCircleRect(entity, blueprint.walls[i]);
    }
    if (lockedDoors && lockedDoors.length) {
      for (let i = 0; i < lockedDoors.length; i++) {
        if (lockedDoors[i].locked) {
          resolveCircleRect(entity, lockedDoors[i]);
        }
      }
    }
  }

  function findObserverOfPlayer(state, p) {
    const bp = state.blueprint;
    // Cops
    for (const cop of state.cops) {
      const d = dist(cop.x, cop.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cop.y, p.x - cop.x);
      if (d <= cop.viewRange && Math.abs(angleDiff(cop.angle, angToP)) <= cop.viewHalfAngle) {
        if (hasLineOfSight(cop.x, cop.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
          return { kind: "cop", entity: cop };
        }
      }
    }
    // Active cameras
    for (const cam of state.cameras) {
      if (cam.disabled) continue;
      const d = dist(cam.x, cam.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cam.y, p.x - cam.x);
      if (d <= cam.range && Math.abs(angleDiff(cam.angle, angToP)) <= 0.34) {
        if (hasLineOfSight(cam.x, cam.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
          return { kind: "camera", entity: cam };
        }
      }
    }
    return null;
  }

  function intimidateCiviliansInSight(state, p, range, halfAngle) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    for (const civ of state.civilians) {
      if (civ.dead) continue;
      const d = dist(p.x, p.y, civ.x, civ.y);
      if (d > range) continue;
      const angToCiv = Math.atan2(civ.y - p.y, civ.x - p.x);
      if (Math.abs(angleDiff(p.angle, angToCiv)) > halfAngle) continue;
      if (!hasLineOfSight(p.x, p.y, civ.x, civ.y, bp.walls, state.smokeClouds, state.lockedDoors)) continue;

      const wasCalm = civ.scaredTimer <= 0;
      const wasCalling = civ.calling;
      civ.scaredTimer = TUNING.civScaredDuration;
      civ.calling = false;
      civ.callProgress = 0;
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

  function alertCiviliansOnTheft(state, lotId, thiefX, thiefY) {
    for (const civ of state.civilians) {
      if (civ.dead) continue;
      if (civ.scaredTimer > 0) continue; // Intimidated -> stays quiet for 10s cooldown
      if (civ.callCooldown > 0 || civ.calling) continue;
      const d = dist(civ.x, civ.y, thiefX, thiefY);
      if (d > 340) continue;
      // Must have unobstructed line of sight (blocked by walls, smoke, and locked doors)
      if (!hasLineOfSight(civ.x, civ.y, thiefX, thiefY, state.blueprint.walls, state.smokeClouds, state.lockedDoors)) continue;
      if (civ.lotId !== lotId && d > 220) continue;
      civ.calling = true;
      civ.angle = Math.atan2(thiefY - civ.y, thiefX - civ.x);
      addPopup(state, civ.x, civ.y - 20, "CALLING COPS!", "#fb923c");
    }
  }

  function fireGun(state, p) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    state.committedCrime = true;
    p.gunCooldown = TUNING.gunshotCooldown;
    p.aimTimer = 0.28;

    const dx = Math.cos(p.angle);
    const dy = Math.sin(p.angle);
    let endDist = TUNING.gunRange;

    // Stop bullet at first solid wall (counters don't block shots)
    for (let i = 0; i < bp.walls.length; i++) {
      const w = bp.walls[i];
      if (w.kind === "counter" || w.kind === "water") continue;
      const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, w);
      if (t !== null && t < endDist) endDist = t;
    }
    for (let i = 0; i < state.lockedDoors.length; i++) {
      if (!state.lockedDoors[i].locked) continue;
      const t = rayRectIntersect(p.x, p.y, dx, dy, endDist, state.lockedDoors[i]);
      if (t !== null && t < endDist) endDist = t;
    }

    // Check active cameras and alive civilians along ray
    let hitCam = null;
    let hitCiv = null;
    let bestHitT = endDist;
    for (const cam of state.cameras) {
      if (cam.disabled) continue;
      const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, cam.x, cam.y, TUNING.cameraHitRadius);
      if (t !== null && t < bestHitT) {
        bestHitT = t;
        hitCam = cam;
        hitCiv = null;
      }
    }
    for (const civ of state.civilians) {
      if (civ.dead) continue;
      const t = rayCircleIntersect(p.x, p.y, dx, dy, bestHitT, civ.x, civ.y, TUNING.civHitRadius);
      if (t !== null && t < bestHitT) {
        bestHitT = t;
        hitCiv = civ;
        hitCam = null;
      }
    }

    if (hitCiv) {
      endDist = bestHitT;
      hitCiv.dead = true;
      hitCiv.scaredTimer = 0;
      hitCiv.calling = false;
      hitCiv.callProgress = 0;
      hitCiv.callCooldown = 0;
      state.permanentHeatStars = Math.min(4, (state.permanentHeatStars || 0) + 1);
      const targetLevel = Math.min(4, Math.max(state.permanentHeatStars, state.heatLevel + 1));
      const targetHeat = minHeatForStars(targetLevel);
      addHeat(state, Math.max(0, targetHeat - state.heat), hitCiv.x, hitCiv.y);
      addPopup(state, hitCiv.x, hitCiv.y - 20, "NPC KILLED! +1 RED ★", "#ef4444");
      state.events.push({ type: "civ_kill" });
    } else if (hitCam) {
      hitCam.disabled = true;
      hitCam.alertTimer = 0;
      endDist = bestHitT;
      addPopup(state, hitCam.x, hitCam.y - 16, "CAM DISABLED!", "#34d399");
      state.events.push({ type: "cam_break" });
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
      hit: !!(hitCam || hitCiv),
      hitKind: hitCiv ? "civ" : hitCam ? "cam" : null,
      life: 0.14,
      maxLife: 0.14
    });

    // Gunfire scares surviving civilians inside the line of fire
    intimidateCiviliansInSight(state, p, endDist + 16, 0.2);

    // Mild gunshot sound alert radius
    emitNoise(state, p.x, p.y, TUNING.gunshotNoiseRadius * p.stats.noiseMult, true);
    state.events.push({ type: "gunshot" });
  }

  function updatePlayer(state, p, input, dt) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;

    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.gunCooldown = Math.max(0, p.gunCooldown - dt);
    p.aimTimer = Math.max(0, p.aimTimer - dt);

    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;

    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      p.dashDirX = mx;
      p.dashDirY = my;
    }

    // Face mouse aim when available, otherwise movement direction
    if (input.hasAim && Number.isFinite(input.aimAngle)) {
      p.angle = input.aimAngle;
    } else if (moving) {
      p.angle = Math.atan2(my, mx);
    }

    // Aim gun (right-click or F key) -> intimidates civilians silently
    p.aiming = !!input.aim || p.aimTimer > 0;
    if (input.aim) {
      intimidateCiviliansInSight(state, p, TUNING.aimRange, TUNING.aimHalfAngle);
    }

    // Fire gunshot (left-click or G key) -> disables cameras, mild noise
    if (input.firePressed && p.gunCooldown <= 0) {
      fireGun(state, p);
    }

    // Dash trigger
    if (input.dashPressed && p.dashCooldown <= 0 && p.stamina >= 18) {
      p.dashTimer = TUNING.dashDuration;
      p.dashCooldown = TUNING.dashCooldown;
      p.stamina = Math.max(0, p.stamina - 18);
      state.events.push({ type: "dash" });
      emitNoise(state, p.x, p.y, 115 * p.stats.noiseMult, state.committedCrime);
    }

    // Smoke bomb trigger
    if (input.smokePressed && p.smokes > 0) {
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

    p.sneaking = !!input.sneak && p.dashTimer <= 0;
    const wantsSprint = !!input.sprint && moving && !p.sneaking && (bp.isDebug || p.stamina > 2);
    p.sprinting = wantsSprint;

    if (p.sprinting && !bp.isDebug) {
      p.stamina = Math.max(0, p.stamina - 32 * dt);
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + p.stats.staminaRegen * dt);
    }

    let speed = p.stats.moveSpeed;
    if (p.dashTimer > 0) speed *= TUNING.dashSpeedMult;
    else if (p.sprinting) speed *= bp.isDebug ? p.stats.sprintMult * 1.85 : p.stats.sprintMult;
    else if (p.sneaking) speed *= 0.6;

    // Slight slowdown while actively holding E to loot/sell
    if (p.activeAction) speed *= 0.35;

    moveEntityWithCollisions(p, mx * speed, my * speed, dt, bp, state.lockedDoors);

    // Footstep noise rings when sprinting (cops ignore them while clean/scoping!)
    if (p.sprinting && moving) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.36;
        emitNoise(state, p.x, p.y, 155 * p.stats.noiseMult, state.committedCrime);
      }
    } else {
      p.stepTimer = Math.min(p.stepTimer, 0.1);
    }

    // Contextual interactions (Loot, Locked Back Door, Fence, Extract)
    state.prompt = null;
    const inFence = bp.fenceZone && pointInRect(p.x, p.y, bp.fenceZone);
    const inExtract = bp.extractZone && pointInRect(p.x, p.y, bp.extractZone);
    const totals = calcBagTotals(p, bp);

    let bestLoot = null;
    let bestLootD = 54;
    for (const item of state.loot) {
      if (item.taken) continue;
      const d = dist(p.x, p.y, item.x, item.y);
      if (d < bestLootD) {
        bestLootD = d;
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

    // Priority: Loot -> Locked Back Door -> Fence -> Extract
    if (bestLoot) {
      const isCash = bestLoot.def.kind === "cash";
      const full = !isCash && p.bag.length >= p.stats.bagSlots;
      if (full) {
        state.prompt = { key: "!", text: "Bag full! Sell at Fence or Extract" };
        p.activeAction = null;
      } else {
        state.prompt = {
          key: "E",
          text: `${bestLoot.def.name} · R${bestLoot.def.rarity || 1} ($${bestLoot.def.value}${isCash ? " · CASH" : " · HOT"})`
        };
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
            if (isCash) {
              p.cashCollected += bestLoot.def.value;
            } else {
              p.bag.push({ ...bestLoot.def });
            }
            state.committedCrime = true;
            addHeat(state, bestLoot.def.heatGain * (p.sneaking ? 0.72 : 1), bestLoot.x, bestLoot.y);
            alertCiviliansOnTheft(state, bestLoot.lotId, bestLoot.x, bestLoot.y);
            if (bestLoot.def.value >= 680) {
              emitNoise(state, bestLoot.x, bestLoot.y, 260, true);
              addPopup(state, bestLoot.x, bestLoot.y - 30, "ALARM!", "#f87171");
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
    } else if (bestDoor) {
      const observer = findObserverOfPlayer(state, p);
      state.prompt = {
        key: "E",
        text: observer
          ? `Can't pick unseen! (${observer.kind} has sight!)`
          : `Hold to pick ${bestDoor.label} (stay unseen)`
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
          const duration = bestDoor.pickTime / p.stats.lootSpeedMult;
          if (!p.activeAction || p.activeAction.kind !== "lockpick" || p.activeAction.targetId !== bestDoor.id) {
            p.activeAction = { kind: "lockpick", targetId: bestDoor.id, label: "Picking Lock...", progress: 0, duration };
          }
          p.activeAction.progress += dt / p.activeAction.duration;
          alertCiviliansOnTheft(state, bestDoor.lotId, p.x, p.y);
          if (p.activeAction.progress >= 1) {
            bestDoor.locked = false;
            addPopup(state, bestDoor.x + bestDoor.w / 2, bestDoor.y - 10, "UNLOCKED!", "#34d399");
            state.events.push({ type: "unlock" });
            p.activeAction = null;
          }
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
          p.bag = p.bag.filter((it) => it.kind === "cash");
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
      state.prompt = {
        key: "E",
        text: state.heatLevel > 0 ? `Hold to Extract (${duration.toFixed(1)}s · HOT!)` : "Hold to Extract to Hideout"
      };
      if (input.interact) {
        if (!p.activeAction || p.activeAction.kind !== "extract") {
          p.activeAction = { kind: "extract", targetId: "extract", label: "Extracting...", progress: 0, duration };
        }
        p.activeAction.progress += dt / p.activeAction.duration;
        if (p.activeAction.progress >= 1) {
          finishExtraction(state, p);
          return;
        }
      } else {
        p.activeAction = null;
      }
    } else {
      p.activeAction = null;
    }
  }

  function finishExtraction(state, p) {
    const { TUNING } = window.TF.config;
    const totals = calcBagTotals(p, state.blueprint);
    const fencedCash = p.fencedCash;
    const cleanCash = totals.cash;
    const rawHotPayout = Math.round(totals.hotRaw * TUNING.rawHotPenalty);
    const totalPayout = fencedCash + cleanCash + rawHotPayout;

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
      durationSec: Math.round(state.time)
    };
    state.events.push({ type: "extract" });
  }

  function finishBusted(state, p) {
    const totals = calcBagTotals(p, state.blueprint);
    const lost = p.fencedCash + totals.cash + totals.hotRaw;
    state.mode = "busted";
    state.result = {
      status: "busted",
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
          if (hasLineOfSight(cam.x, cam.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors)) {
            const activeCrime =
              state.committedCrime ||
              p.aiming ||
              (p.activeAction && (p.activeAction.kind === "loot" || p.activeAction.kind === "lockpick"));
            if (!activeCrime) continue; // cameras only trigger once you're doing/have done a crime!
            state.spottedThisTick = true;
            if (cam.alertTimer <= 0) {
              cam.alertTimer = 2.6;
              addHeat(state, 16, cam.x, cam.y);
              emitNoise(state, p.x, p.y, 340, true);
              addPopup(state, cam.x, cam.y - 16, "CAMERA!", "#fb923c");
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
    for (const civ of state.civilians) {
      if (civ.dead) continue;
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
      if (playerFlagged && !civ.calling && civ.callCooldown <= 0) {
        if (
          dist(civ.x, civ.y, p.x, p.y) <= TUNING.civDetectRange &&
          hasLineOfSight(civ.x, civ.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors)
        ) {
          civ.calling = true;
          civ.callProgress = 0;
          civ.angle = Math.atan2(p.y - civ.y, p.x - civ.x);
          addPopup(state, civ.x, civ.y - 20, "CALLING COPS!", "#fb923c");
        }
      }
      if (civ.calling) {
        civ.callProgress += dt / TUNING.civCallTime;
        if (civ.callProgress >= 1) {
          civ.calling = false;
          civ.callProgress = 0;
          civ.callCooldown = 6.0;
          addHeat(state, 24, civ.x, civ.y);
          emitNoise(state, civ.x, civ.y, 380, true);
          addPopup(state, civ.x, civ.y - 24, "COPS CALLED!", "#f87171");
          if (dist(civ.x, civ.y, p.x, p.y) > 350) {
            addPopup(state, p.x, p.y - 30, "WITNESS CALLED COPS!", "#f87171");
          }
          state.events.push({ type: "alert" });
        }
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

  function updateCops(state, dt) {
    const { TUNING } = window.TF.config;
    const bp = state.blueprint;
    const p = state.players[0];

    // Spawn reinforcement officers based on heat level
    const desiredCops =
      TUNING.startingCops +
      (state.heatLevel >= 2 ? 1 : 0) +
      (state.heatLevel >= 3 ? 1 : 0) +
      (state.heatLevel >= 4 ? 1 : 0);
    if (state.cops.length < desiredCops) {
      const swNodes =
        bp.sidewalkNodes && bp.sidewalkNodes.length
          ? bp.sidewalkNodes
          : bp.patrolNodes.filter((n) => n.kind === "road");
      const farNode = [...swNodes]
        .sort((a, b) => dist(b.x, b.y, p.x, p.y) - dist(a.x, a.y, p.x, p.y))[0];
      const newCop = spawnCop(state, `cop_${state.nextCopId++}`, farNode.id, true);
      newCop.lastSeenX = p.x;
      newCop.lastSeenY = p.y;
      state.cops.push(newCop);
      addPopup(state, newCop.x, newCop.y - 18, "BACKUP!", "#60a5fa");
    }

    for (const cop of state.cops) {
      cop.sirenPhase += dt * (cop.state === "chase" ? 10 : 3);
      const dToP = dist(cop.x, cop.y, p.x, p.y);
      const angToP = Math.atan2(p.y - cop.y, p.x - cop.x);
      const effectiveRange = cop.viewRange * (p.sneaking ? 0.78 : 1) * (state.heatLevel >= 3 ? 1.12 : 1);
      const inCone = dToP <= effectiveRange && Math.abs(angleDiff(cop.angle, angToP)) <= cop.viewHalfAngle;
      const closeBump = dToP <= 32 && hasLineOfSight(cop.x, cop.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors);
      const seesPlayer = (inCone || closeBump) && hasLineOfSight(cop.x, cop.y, p.x, p.y, bp.walls, state.smokeClouds, state.lockedDoors);

      // Doing a visible crime in front of a cop flags you immediately; otherwise clean players can walk right past!
      const caughtRedHanded =
        seesPlayer &&
        (p.aiming || (p.activeAction && (p.activeAction.kind === "loot" || p.activeAction.kind === "lockpick")));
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

        if (cop.suspicion >= 0.99 || state.heatLevel >= 2) {
          if (cop.state !== "chase") {
            cop.state = "chase";
            addHeat(state, state.heatLevel === 0 ? 18 : 10, cop.x, cop.y);
            state.events.push({ type: "alert" });
            addPopup(state, cop.x, cop.y - 20, "STOP!", "#f87171");
          }
          cop.searchTimer = 4.5;
        } else if (cop.suspicion > 0.35 && cop.state === "patrol") {
          cop.state = "investigate";
          cop.searchTimer = 3.5;
        }
      } else {
        cop.suspicion = Math.max(0, cop.suspicion - dt * 0.45);
      }

      // Movement target & speed by AI state
      let targetX = cop.x;
      let targetY = cop.y;
      let speed = 96;

      if (cop.state === "patrol") {
        const swNodes = bp.sidewalkNodes && bp.sidewalkNodes.length ? bp.sidewalkNodes : bp.patrolNodes;
        const node = swNodes[cop.targetNode];
        cop.scanPhase += dt * cop.scanSpeed;
        if (node) {
          targetX = node.x;
          targetY = node.y;
          if (dist(cop.x, cop.y, node.x, node.y) < 14) {
            const next = pickNextPatrolNode(state, cop);
            cop.prevNode = cop.targetNode;
            cop.targetNode = next;
          }
        }
        speed = 96 + state.heatLevel * 6;
      } else if (cop.state === "investigate") {
        targetX = cop.lastSeenX;
        targetY = cop.lastSeenY;
        speed = 132 + state.heatLevel * 8;
        if (dist(cop.x, cop.y, targetX, targetY) < 22) {
          cop.state = "search";
          cop.searchTimer = 3.2;
        }
      } else if (cop.state === "chase") {
        targetX = canSee ? p.x : cop.lastSeenX;
        targetY = canSee ? p.y : cop.lastSeenY;
        speed = 158 + state.heatLevel * 9;
        if (!canSee) {
          cop.searchTimer -= dt;
          if (dist(cop.x, cop.y, cop.lastSeenX, cop.lastSeenY) < 24 || cop.searchTimer <= 0) {
            cop.state = "search";
            cop.searchTimer = 3.6;
          }
        }
      } else if (cop.state === "search") {
        cop.searchTimer -= dt;
        cop.angle += dt * 1.9;
        speed = 0;
        if (cop.searchTimer <= 0) {
          cop.state = "patrol";
          cop.targetNode = nearestSidewalkNode(bp, cop.x, cop.y);
          cop.prevNode = -1;
        }
      }

      if (speed > 0) {
        const dx = targetX - cop.x;
        const dy = targetY - cop.y;
        const d = Math.hypot(dx, dy);
        if (d > 2) {
          const scanOffset = cop.state === "patrol" ? Math.sin(cop.scanPhase) * cop.scanAmp : 0;
          const desiredAng = Math.atan2(dy, dx) + scanOffset;
          cop.angle += angleDiff(cop.angle, desiredAng) * clamp(dt * 8, 0, 1);
          moveEntityWithCollisions(cop, (dx / d) * speed, (dy / d) * speed, dt, bp, state.lockedDoors);
        }
      }

      // Simple unstuck nudge if a wall corner catches an investigating/chasing cop
      const moved = dist(cop.x, cop.y, cop.prevX, cop.prevY);
      if (speed > 0 && moved < speed * dt * 0.18) {
        cop.stuckTimer += dt;
        if (cop.stuckTimer > 0.65) {
          cop.stuckTimer = 0;
          if (cop.state === "patrol") {
            cop.targetNode = pickNextPatrolNode(state, cop);
          } else {
            // Sidestep perpendicular
            const side = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
            moveEntityWithCollisions(
              cop,
              Math.cos(cop.angle + side) * speed * 1.4,
              Math.sin(cop.angle + side) * speed * 1.4,
              0.2,
              bp,
              state.lockedDoors
            );
          }
        }
      } else {
        cop.stuckTimer = 0;
      }
      cop.prevX = cop.x;
      cop.prevY = cop.y;

      // Capture mechanic when officer closes right onto player
      if (cop.state === "chase" && dToP <= cop.radius + p.radius + 14 && canSee) {
        cop.captureProgress += dt / TUNING.captureTime;
        if (cop.captureProgress >= 1) {
          finishBusted(state, p);
          return;
        }
      } else {
        cop.captureProgress = Math.max(0, cop.captureProgress - dt * 1.2);
      }
    }
  }

  function stepSimulation(state, input, dt) {
    if (state.mode !== "playing") return;
    const { TUNING } = window.TF.config;
    const stepDt = Math.min(dt, 0.05);
    state.time += stepDt;
    state.spottedThisTick = false;

    const p = state.players[0];
    updatePlayer(state, p, input, stepDt);
    if (state.mode !== "playing") return;

    updateRoomVisibility(state, p, stepDt);
    updateCameras(state, stepDt);
    updateCivilians(state, stepDt);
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

    // Update ephemeral FX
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
    heatLabel
  };
})();
