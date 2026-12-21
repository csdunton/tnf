(function () {
  window.TF = window.TF || {};

  function createRenderer(canvas) {
    const ctx = canvas.getContext("2d");
    const cam = { x: 0, y: 0, initialized: false };

    function createSidewalkPattern() {
      const tile = document.createElement("canvas");
      tile.width = 64;
      tile.height = 64;
      const tctx = tile.getContext("2d");

      // Base concrete with four subtly varied poured-slab quadrants
      const slabColors = ["#1b212c", "#181d27", "#19202a", "#1c232e"];
      tctx.fillStyle = slabColors[0];
      tctx.fillRect(0, 0, 32, 32);
      tctx.fillStyle = slabColors[1];
      tctx.fillRect(32, 0, 32, 32);
      tctx.fillStyle = slabColors[2];
      tctx.fillRect(0, 32, 32, 32);
      tctx.fillStyle = slabColors[3];
      tctx.fillRect(32, 32, 32, 32);

      // Deterministic pseudo-random concrete aggregate speckles
      let s = 1337;
      const nextRand = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
      for (let i = 0; i < 110; i++) {
        const sx = Math.floor(nextRand() * 64);
        const sy = Math.floor(nextRand() * 64);
        const sz = nextRand() < 0.25 ? 2 : 1;
        tctx.fillStyle = nextRand() < 0.5 ? "#2f394a" : "#131820";
        tctx.globalAlpha = 0.22 + nextRand() * 0.22;
        tctx.fillRect(sx, sy, sz, sz);
      }
      tctx.globalAlpha = 1;

      // Crisp 32px concrete slab expansion joints: dark groove + 1px highlight edge
      tctx.fillStyle = "rgba(5, 8, 14, 0.48)";
      tctx.fillRect(0, 0, 64, 1);
      tctx.fillRect(0, 32, 64, 1);
      tctx.fillRect(0, 0, 1, 64);
      tctx.fillRect(32, 0, 1, 64);

      tctx.fillStyle = "rgba(203, 213, 225, 0.045)";
      tctx.fillRect(0, 1, 64, 1);
      tctx.fillRect(0, 33, 64, 1);
      tctx.fillRect(1, 0, 1, 64);
      tctx.fillRect(33, 0, 1, 64);

      return ctx.createPattern(tile, "repeat");
    }

    const sidewalkPattern = createSidewalkPattern();

    // Half-resolution offscreen lightmap & pre-baked radial light sprites (cheap 2-pass lighting)
    const LIGHT_SCALE = 0.5;
    const lightCanvas = document.createElement("canvas");
    const lightCtx = lightCanvas.getContext("2d");

    function makeLightSprite(stops, size = 128) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const half = size / 2;
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      for (let i = 0; i < stops.length; i++) {
        grad.addColorStop(stops[i][0], stops[i][1]);
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    }

    const LIGHTS = {
      sodium: makeLightSprite([
        [0, "rgba(255, 212, 118, 1)"],
        [0.35, "rgba(245, 158, 11, 0.45)"],
        [0.72, "rgba(217, 119, 6, 0.12)"],
        [1, "rgba(217, 119, 6, 0)"]
      ]),
      warmCore: makeLightSprite([
        [0, "rgba(255, 248, 216, 1)"],
        [0.45, "rgba(254, 240, 138, 0.4)"],
        [1, "rgba(254, 240, 138, 0)"]
      ]),
      warmRoom: makeLightSprite([
        [0, "rgba(255, 246, 224, 1)"],
        [0.5, "rgba(255, 236, 195, 0.45)"],
        [1, "rgba(255, 236, 195, 0)"]
      ]),
      coolRoom: makeLightSprite([
        [0, "rgba(214, 242, 255, 1)"],
        [0.5, "rgba(125, 211, 252, 0.4)"],
        [1, "rgba(125, 211, 252, 0)"]
      ]),
      roseRoom: makeLightSprite([
        [0, "rgba(255, 232, 244, 1)"],
        [0.5, "rgba(244, 114, 182, 0.36)"],
        [1, "rgba(244, 114, 182, 0)"]
      ]),
      pawnRoom: makeLightSprite([
        [0, "rgba(255, 242, 204, 1)"],
        [0.5, "rgba(234, 179, 8, 0.36)"],
        [1, "rgba(234, 179, 8, 0)"]
      ]),
      vaultGold: makeLightSprite([
        [0, "rgba(254, 243, 199, 1)"],
        [0.5, "rgba(245, 158, 11, 0.42)"],
        [1, "rgba(245, 158, 11, 0)"]
      ]),
      cyan: makeLightSprite([
        [0, "rgba(165, 243, 252, 1)"],
        [0.5, "rgba(56, 189, 248, 0.38)"],
        [1, "rgba(56, 189, 248, 0)"]
      ]),
      emerald: makeLightSprite([
        [0, "rgba(110, 231, 183, 1)"],
        [0.48, "rgba(16, 185, 129, 0.42)"],
        [1, "rgba(16, 185, 129, 0)"]
      ]),
      sirenRed: makeLightSprite([
        [0, "rgba(255, 92, 92, 1)"],
        [0.48, "rgba(239, 68, 68, 0.42)"],
        [1, "rgba(239, 68, 68, 0)"]
      ]),
      sirenBlue: makeLightSprite([
        [0, "rgba(96, 175, 255, 1)"],
        [0.48, "rgba(59, 130, 246, 0.42)"],
        [1, "rgba(59, 130, 246, 0)"]
      ]),
      orange: makeLightSprite([
        [0, "rgba(251, 146, 60, 1)"],
        [0.48, "rgba(249, 115, 22, 0.35)"],
        [1, "rgba(249, 115, 22, 0)"]
      ]),
      softWhite: makeLightSprite([
        [0, "rgba(235, 244, 255, 1)"],
        [0.48, "rgba(210, 228, 250, 0.38)"],
        [1, "rgba(210, 228, 250, 0)"]
      ])
    };

    const DOOR_SPILL_RGB = {
      corner_store: "255, 244, 210",
      atm_plaza: "186, 230, 253",
      electronics: "125, 211, 252",
      jewelry: "244, 180, 224",
      pawn_shop: "253, 224, 152",
      bank: "254, 232, 165"
    };

    function stampLight(targetCtx, sprite, x, y, r, alpha = 1) {
      if (alpha <= 0.002) return;
      targetCtx.globalAlpha = alpha;
      targetCtx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      targetCtx.globalAlpha = 1;
    }

    function getViewBounds(w, h, margin = 220) {
      return {
        left: cam.x - w / 2 - margin,
        right: cam.x + w / 2 + margin,
        top: cam.y - h / 2 - margin,
        bottom: cam.y + h / 2 + margin
      };
    }

    function rectInView(x, y, rw, rh, view) {
      return (
        x + rw >= view.left &&
        x <= view.right &&
        y + rh >= view.top &&
        y <= view.bottom
      );
    }

    function circleInView(x, y, r, view) {
      return (
        x + r >= view.left &&
        x - r <= view.right &&
        y + r >= view.top &&
        y - r <= view.bottom
      );
    }

    function computeVisionPoly(ox, oy, angle, halfAngle, range, walls, smokeClouds, lockedDoors, steps = 20) {
      const { castVisionRay } = window.TF.geom;
      const pts = [{ x: ox, y: oy }];
      for (let i = 0; i <= steps; i++) {
        const a = angle - halfAngle + (halfAngle * 2 * i) / steps;
        const d = castVisionRay(ox, oy, a, range, walls, smokeClouds, lockedDoors);
        pts.push({ x: ox + Math.cos(a) * d, y: oy + Math.sin(a) * d });
      }
      return pts;
    }

    function tracePolyPath(targetCtx, pts) {
      if (!pts || pts.length < 3) return;
      targetCtx.beginPath();
      targetCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        targetCtx.lineTo(pts[i].x, pts[i].y);
      }
      targetCtx.closePath();
    }

    function drawDoorWedge(targetCtx, d, len, spread, rgb, startAlpha) {
      const halfW = d.w / 2;
      let grad;
      targetCtx.beginPath();
      if (d.side === "N") {
        grad = targetCtx.createLinearGradient(d.x, d.y, d.x, d.y - len);
        targetCtx.moveTo(d.x - halfW, d.y);
        targetCtx.lineTo(d.x + halfW, d.y);
        targetCtx.lineTo(d.x + halfW + spread, d.y - len);
        targetCtx.lineTo(d.x - halfW - spread, d.y - len);
      } else if (d.side === "S") {
        grad = targetCtx.createLinearGradient(d.x, d.y, d.x, d.y + len);
        targetCtx.moveTo(d.x - halfW, d.y);
        targetCtx.lineTo(d.x + halfW, d.y);
        targetCtx.lineTo(d.x + halfW + spread, d.y + len);
        targetCtx.lineTo(d.x - halfW - spread, d.y + len);
      } else if (d.side === "W") {
        grad = targetCtx.createLinearGradient(d.x, d.y, d.x - len, d.y);
        targetCtx.moveTo(d.x, d.y - halfW);
        targetCtx.lineTo(d.x, d.y + halfW);
        targetCtx.lineTo(d.x - len, d.y + halfW + spread);
        targetCtx.lineTo(d.x - len, d.y - halfW - spread);
      } else {
        grad = targetCtx.createLinearGradient(d.x, d.y, d.x + len, d.y);
        targetCtx.moveTo(d.x, d.y - halfW);
        targetCtx.lineTo(d.x, d.y + halfW);
        targetCtx.lineTo(d.x + len, d.y + halfW + spread);
        targetCtx.lineTo(d.x + len, d.y - halfW - spread);
      }
      targetCtx.closePath();
      grad.addColorStop(0, `rgba(${rgb}, ${startAlpha})`);
      grad.addColorStop(0.55, `rgba(${rgb}, ${(startAlpha * 0.34).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      targetCtx.fillStyle = grad;
      targetCtx.fill();
    }

    function isDoorLocked(d, lockedDoors) {
      for (let i = 0; i < lockedDoors.length; i++) {
        const ld = lockedDoors[i];
        if (!ld.locked) continue;
        if (Math.hypot(ld.x + ld.w / 2 - d.x, ld.y + ld.h / 2 - d.y) < 16) return true;
      }
      return false;
    }

    function isPointInsideIndoorBuilding(bp, x, y) {
      for (let i = 0; i < bp.lots.length; i++) {
        const l = bp.lots[i];
        if (!l.isIndoor) continue;
        if (l.buildingRect) {
          const r = l.buildingRect;
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
        }
        if (l.extraRect) {
          const r = l.extraRect;
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
        }
      }
      return false;
    }

    function isPointHiddenInRoom(state, x, y, isTitleBackdrop) {
      if (isTitleBackdrop || !state.revealedRooms) return false;
      const rooms = state.blueprint.rooms || [];
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          return !state.revealedRooms.has(r.id);
        }
      }
      return false;
    }

    function getSignalState(pr, t) {
      const cycle = pr.signalCycle || 20;
      const half = cycle / 2;
      const phase = pr.signalPhase || 0;
      const localT = (t + phase + (pr.signalAxis === "v" ? half : 0)) % cycle;
      const isWalk = localT < half - 2.2;
      const isFlash = !isWalk && localT < half;
      const flashOn = isFlash && Math.floor(t * 4) % 2 === 0;
      return { isWalk, isFlash, flashOn };
    }

    function strokeWhiteGlow(drawPathFn, t, seedX, isHotDemand) {
      const pulse = Math.sin(t * 4 + seedX * 0.04);
      const alpha = (isHotDemand ? 0.72 : 0.52) + pulse * 0.16;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.28).toFixed(3)})`;
      ctx.lineWidth = isHotDemand ? 5.2 : 4.2;
      drawPathFn();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      drawPathFn();
      ctx.restore();
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    function drawVisionCone(ox, oy, angle, halfAngle, range, walls, smokeClouds, lockedDoors, fillColor, strokeColor) {
      const { castVisionRay } = window.TF.geom;
      const steps = 22;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      for (let i = 0; i <= steps; i++) {
        const a = angle - halfAngle + (halfAngle * 2 * i) / steps;
        const d = castVisionRay(ox, oy, a, range, walls, smokeClouds, lockedDoors);
        ctx.lineTo(ox + Math.cos(a) * d, oy + Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
      if (strokeColor) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function drawRoadMarkings(bp) {
      ctx.save();
      const rw = bp.world.roadWidth;
      const cwLen = bp.world.crosswalkWidth || 68;
      const cwSetback = 6;
      const nodes = bp.patrolNodes || [];
      const edges = bp.patrolEdges || [];

      // Identify true intersections (active horizontal AND vertical road segments meet)
      const hasH = new Array(nodes.length).fill(false);
      const hasV = new Array(nodes.length).fill(false);
      for (const [a, b] of edges) {
        const na = nodes[a];
        const nb = nodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        if (Math.abs(nb.x - na.x) > Math.abs(nb.y - na.y)) {
          hasH[a] = true;
          hasH[b] = true;
        } else {
          hasV[a] = true;
          hasV[b] = true;
        }
      }
      const isIntersection = nodes.map((_, i) => hasH[i] && hasV[i]);

      // Dashed yellow centerlines trimmed clear of intersections & crosswalk corridors
      ctx.strokeStyle = "rgba(245, 185, 66, 0.24)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([16, 18]);

      const trimDist = rw / 2 + cwSetback + cwLen + 10;
      for (const [a, b] of edges) {
        const na = nodes[a];
        const nb = nodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;
        const ux = dx / len;
        const uy = dy / len;
        const trimA = isIntersection[a] ? trimDist : 0;
        const trimB = isIntersection[b] ? trimDist : 0;
        if (len <= trimA + trimB + 4) continue;

        ctx.beginPath();
        ctx.moveTo(na.x + ux * trimA, na.y + uy * trimA);
        ctx.lineTo(nb.x - ux * trimB, nb.y - uy * trimB);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Sidewalk-aligned zebra crosswalk bars at intersection approaches
      ctx.fillStyle = "rgba(226, 232, 240, 0.14)";
      const cwCenter = rw / 2 + cwSetback + cwLen / 2;
      const curbMargin = 10;
      const stripeThick = 7;
      const usableSpan = Math.max(24, rw - curbMargin * 2);
      const stripeCount = Math.max(5, Math.round(usableSpan / 14) | 1);
      const step = stripeCount > 1 ? (usableSpan - stripeThick) / (stripeCount - 1) : 0;
      const startOff = -usableSpan / 2 + stripeThick / 2;
      for (const [a, b] of edges) {
        const na = nodes[a];
        const nb = nodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const len = Math.hypot(dx, dy);
        if (len < cwCenter * 2 + cwLen) continue;

        if (Math.abs(dx) > Math.abs(dy)) {
          // Horizontal road segment
          const dir = dx > 0 ? 1 : -1;
          if (isIntersection[a]) {
            const x = na.x + dir * cwCenter;
            for (let i = 0; i < stripeCount; i++) {
              const off = startOff + i * step;
              ctx.fillRect(x - cwLen / 2, na.y + off - stripeThick / 2, cwLen, stripeThick);
            }
          }
          if (isIntersection[b]) {
            const x = nb.x - dir * cwCenter;
            for (let i = 0; i < stripeCount; i++) {
              const off = startOff + i * step;
              ctx.fillRect(x - cwLen / 2, nb.y + off - stripeThick / 2, cwLen, stripeThick);
            }
          }
        } else {
          // Vertical road segment
          const dir = dy > 0 ? 1 : -1;
          if (isIntersection[a]) {
            const y = na.y + dir * cwCenter;
            for (let i = 0; i < stripeCount; i++) {
              const off = startOff + i * step;
              ctx.fillRect(na.x + off - stripeThick / 2, y - cwLen / 2, stripeThick, cwLen);
            }
          }
          if (isIntersection[b]) {
            const y = nb.y - dir * cwCenter;
            for (let i = 0; i < stripeCount; i++) {
              const off = startOff + i * step;
              ctx.fillRect(nb.x + off - stripeThick / 2, y - cwLen / 2, stripeThick, cwLen);
            }
          }
        }
      }
      ctx.restore();
    }

    function drawExteriorZones(bp, time, view) {
      for (const z of bp.zones) {
        if (z.kind === "floor" || z.kind === "extra_room" || z.kind === "vault") continue;
        if (z.kind !== "perimeter_sidewalk" && z.kind !== "road" && view && !rectInView(z.x, z.y, z.w, z.h, view)) {
          continue;
        }
        if (z.kind === "perimeter_sidewalk") {
          ctx.fillStyle = sidewalkPattern || "#19202a";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          // Subtle inner wall shadow strip around the outer wall perimeter
          ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
          ctx.lineWidth = 6;
          ctx.strokeRect(z.x + 3, z.y + 3, z.w - 6, z.h - 6);
        } else if (z.kind === "road") {
          ctx.fillStyle = "#06080d";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          drawRoadMarkings(bp);

          // Outer sidewalk curb framing the road rectangle
          ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
          ctx.fillRect(z.x, z.y, z.w, 3);
          ctx.fillRect(z.x, z.y, 3, z.h);

          ctx.strokeStyle = "rgba(5, 8, 14, 0.72)";
          ctx.lineWidth = 2;
          ctx.strokeRect(z.x - 1, z.y - 1, z.w + 2, z.h + 2);

          ctx.strokeStyle = "rgba(203, 213, 225, 0.09)";
          ctx.lineWidth = 3;
          ctx.strokeRect(z.x - 3.5, z.y - 3.5, z.w + 7, z.h + 7);

          // Subtle 32px curb expansion ticks extending outward onto the perimeter sidewalk
          ctx.fillStyle = "rgba(5, 8, 14, 0.55)";
          const xStart = view ? z.x + Math.max(1, Math.floor((view.left - z.x) / 32)) * 32 : z.x + 32;
          const xEnd = view ? Math.min(z.x + z.w, view.right + 32) : z.x + z.w;
          for (let cx = xStart; cx < xEnd; cx += 32) {
            ctx.fillRect(cx, z.y - 6, 1, 6);
            ctx.fillRect(cx, z.y + z.h, 1, 6);
          }
          const yStart = view ? z.y + Math.max(1, Math.floor((view.top - z.y) / 32)) * 32 : z.y + 32;
          const yEnd = view ? Math.min(z.y + z.h, view.bottom + 32) : z.y + z.h;
          for (let cy = yStart; cy < yEnd; cy += 32) {
            ctx.fillRect(z.x - 6, cy, 6, 1);
            ctx.fillRect(z.x + z.w, cy, 6, 1);
          }
        } else if (z.kind === "sidewalk") {
          const isFullBlock = z.w >= 200 && z.h >= 200;
          if (isFullBlock) {
            // Soft outer curb drop shadow onto asphalt road
            ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
            ctx.fillRect(z.x + 3, z.y + 3, z.w, z.h);
          }

          ctx.fillStyle = sidewalkPattern || "#19202a";
          ctx.fillRect(z.x, z.y, z.w, z.h);

          // Beveled curb perimeter: dark outer gutter + raised concrete curb lip
          ctx.strokeStyle = "rgba(5, 8, 14, 0.72)";
          ctx.lineWidth = 2;
          ctx.strokeRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2);

          ctx.strokeStyle = "rgba(203, 213, 225, 0.09)";
          ctx.lineWidth = 3;
          ctx.strokeRect(z.x + 3.5, z.y + 3.5, z.w - 7, z.h - 7);

          if (isFullBlock) {
            // Subtle curb expansion seam ticks every 32px
            ctx.fillStyle = "rgba(5, 8, 14, 0.55)";
            for (let cx = z.x + 32; cx < z.x + z.w; cx += 32) {
              ctx.fillRect(cx, z.y, 1, 6);
              ctx.fillRect(cx, z.y + z.h - 6, 1, 6);
            }
            for (let cy = z.y + 32; cy < z.y + z.h; cy += 32) {
              ctx.fillRect(z.x, cy, 6, 1);
              ctx.fillRect(z.x + z.w - 6, cy, 6, 1);
            }
          }
        } else if (z.kind === "walkway") {
          // Warm paved stone promenade replacing the road between twin wings
          ctx.fillStyle = "#232b38";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
          ctx.lineWidth = 1;
          for (let px = z.x + 28; px < z.x + z.w; px += 28) {
            ctx.beginPath();
            ctx.moveTo(px, z.y);
            ctx.lineTo(px, z.y + z.h);
            ctx.stroke();
          }
          for (let py = z.y + 28; py < z.y + z.h; py += 28) {
            ctx.beginPath();
            ctx.moveTo(z.x, py);
            ctx.lineTo(z.x + z.w, py);
            ctx.stroke();
          }
          // Subtle amber curb trim stripes on the road-facing sides
          ctx.fillStyle = "rgba(245, 185, 66, 0.20)";
          if (z.orientation === "h") {
            ctx.fillRect(z.x, z.y + 2, 6, z.h - 4);
            ctx.fillRect(z.x + z.w - 6, z.y + 2, 6, z.h - 4);
          } else {
            ctx.fillRect(z.x + 2, z.y, z.w - 4, 6);
            ctx.fillRect(z.x + 2, z.y + z.h - 6, z.w - 4, 6);
          }
        } else if (z.kind === "alley") {
          ctx.fillStyle = "#05070b";
          ctx.fillRect(z.x, z.y, z.w, z.h);
        } else if (z.kind === "park") {
          ctx.fillStyle = "#152920";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(74, 222, 128, 0.11)";
          ctx.lineWidth = 2;
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
        } else if (z.kind === "fence") {
          const pulse = 0.22 + Math.sin(time * 3.5) * 0.08;
          ctx.fillStyle = `rgba(16, 185, 129, ${pulse})`;
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "#34d399";
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 6]);
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
          ctx.setLineDash([]);
          ctx.fillStyle = "#6ee7b7";
          ctx.font = "800 12px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("FENCE", z.x + z.w / 2, z.y + z.h / 2 - 4);
          ctx.font = "600 9px Segoe UI, sans-serif";
          ctx.fillText("SELL HOT LOOT", z.x + z.w / 2, z.y + z.h / 2 + 10);
        } else if (z.kind === "extract") {
          const pulse = 0.18 + Math.sin(time * 4) * 0.07;
          ctx.fillStyle = `rgba(245, 185, 66, ${pulse})`;
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2.5;
          ctx.setLineDash([12, 8]);
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
          ctx.setLineDash([]);
          ctx.fillStyle = "#fde68a";
          ctx.font = "800 12px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("EXTRACT", z.x + z.w / 2, z.y + z.h - 22);
          ctx.font = "600 9px Segoe UI, sans-serif";
          ctx.fillText("GETAWAY VAN", z.x + z.w / 2, z.y + z.h - 10);
        }
      }
    }

    function drawDoorwaySpills(state, view) {
      const bp = state.blueprint;
      const lockedDoors = state.lockedDoors || [];
      for (const l of bp.lots) {
        if (!l.isIndoor || !l.doors) continue;
        if (view && !rectInView(l.rect.x - 80, l.rect.y - 80, l.rect.w + 160, l.rect.h + 160, view)) continue;
        const rgb = DOOR_SPILL_RGB[l.type] || "254, 243, 199";
        for (const d of l.doors) {
          if (view && !circleInView(d.x, d.y, 90, view)) continue;
          if (isDoorLocked(d, lockedDoors)) continue;
          const isDouble = d.variant === "double";
          drawDoorWedge(ctx, d, isDouble ? 64 : 44, isDouble ? 22 : 14, rgb, 0.22);
        }
        for (const win of l.windows || []) {
          if (view && !circleInView(win.x, win.y, 70, view)) continue;
          drawDoorWedge(ctx, win, 40, 14, rgb, 0.14);
        }
      }
    }

    function drawCeilingLightPool(rect, lights, innerColor, midColor, edgeShadowAlpha) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip();

      // Soft wall-edge ambient shadow falloff on all 4 sides
      const depth = Math.min(42, rect.w * 0.25, rect.h * 0.25);
      const dark = `rgba(5, 8, 14, ${edgeShadowAlpha})`;
      const clear = "rgba(5, 8, 14, 0)";

      const gTop = ctx.createLinearGradient(0, rect.y, 0, rect.y + depth);
      gTop.addColorStop(0, dark);
      gTop.addColorStop(1, clear);
      ctx.fillStyle = gTop;
      ctx.fillRect(rect.x, rect.y, rect.w, depth);

      const gBot = ctx.createLinearGradient(0, rect.y + rect.h, 0, rect.y + rect.h - depth);
      gBot.addColorStop(0, dark);
      gBot.addColorStop(1, clear);
      ctx.fillStyle = gBot;
      ctx.fillRect(rect.x, rect.y + rect.h - depth, rect.w, depth);

      const gLeft = ctx.createLinearGradient(rect.x, 0, rect.x + depth, 0);
      gLeft.addColorStop(0, dark);
      gLeft.addColorStop(1, clear);
      ctx.fillStyle = gLeft;
      ctx.fillRect(rect.x, rect.y, depth, rect.h);

      const gRight = ctx.createLinearGradient(rect.x + rect.w, 0, rect.x + rect.w - depth, 0);
      gRight.addColorStop(0, dark);
      gRight.addColorStop(1, clear);
      ctx.fillStyle = gRight;
      ctx.fillRect(rect.x + rect.w - depth, rect.y, depth, rect.h);

      // Overhead ceiling downlight pools
      for (const l of lights) {
        const gWide = ctx.createRadialGradient(l.cx, l.cy, 4, l.cx, l.cy, l.r);
        gWide.addColorStop(0, innerColor);
        gWide.addColorStop(0.52, midColor);
        gWide.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = gWide;
        ctx.beginPath();
        ctx.arc(l.cx, l.cy, l.r, 0, Math.PI * 2);
        ctx.fill();

        const rHot = l.r * 0.34;
        const gHot = ctx.createRadialGradient(l.cx, l.cy, 2, l.cx, l.cy, rHot);
        gHot.addColorStop(0, "rgba(255, 255, 255, 0.11)");
        gHot.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = gHot;
        ctx.beginPath();
        ctx.arc(l.cx, l.cy, rHot, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawInteriorZones(bp, view) {
      const floorThemes = {
        store: {
          base: "#333944",
          inner: "rgba(255, 248, 225, 0.24)",
          mid: "rgba(255, 244, 210, 0.08)"
        },
        plaza: {
          base: "#333d4c",
          inner: "rgba(224, 242, 254, 0.22)",
          mid: "rgba(186, 230, 253, 0.07)"
        },
        tech: {
          base: "#25374a",
          inner: "rgba(207, 245, 255, 0.24)",
          mid: "rgba(56, 189, 248, 0.08)"
        },
        jewelry: {
          base: "#3b2f47",
          inner: "rgba(255, 240, 248, 0.24)",
          mid: "rgba(244, 114, 182, 0.08)"
        },
        pawn: {
          base: "#383229",
          inner: "rgba(254, 240, 200, 0.24)",
          mid: "rgba(217, 160, 72, 0.08)"
        },
        bank: {
          base: "#343944",
          inner: "rgba(254, 249, 231, 0.24)",
          mid: "rgba(245, 185, 66, 0.08)"
        }
      };
      const defaultTheme = {
        base: "#303744",
        inner: "rgba(255, 248, 225, 0.22)",
        mid: "rgba(255, 244, 210, 0.07)"
      };
      const vaults = bp.zones.filter((z) => z.kind === "vault");
      const extraRooms = bp.zones.filter((z) => z.kind === "extra_room");
      const wt = bp.world.wallThickness || 16;

      for (const z of bp.zones) {
        if (z.kind !== "floor" && z.kind !== "extra_room" && z.kind !== "vault") continue;
        if (view && !rectInView(z.x, z.y, z.w, z.h, view)) continue;
        if (z.kind === "floor") {
          const theme = floorThemes[z.theme] || defaultTheme;
          ctx.fillStyle = theme.base;
          ctx.fillRect(z.x, z.y, z.w, z.h);
          // Subtle interior floor tile grid
          ctx.strokeStyle = "rgba(255,255,255,0.035)";
          ctx.lineWidth = 1;
          for (let tx = z.x + 32; tx < z.x + z.w; tx += 32) {
            ctx.beginPath();
            ctx.moveTo(tx, z.y);
            ctx.lineTo(tx, z.y + z.h);
            ctx.stroke();
          }
          for (let ty = z.y + 32; ty < z.y + z.h; ty += 32) {
            ctx.beginPath();
            ctx.moveTo(z.x, ty);
            ctx.lineTo(z.x + z.w, ty);
            ctx.stroke();
          }

          if (z.w > 600) {
            // 2x1 merged: West Wing + East Wing public floor
            const innerExtra = extraRooms.find(
              (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
            );
            const westW = innerExtra ? Math.max(80, innerExtra.x - wt - z.x) : z.w * 0.36;
            const ex = innerExtra ? innerExtra.x + innerExtra.w + wt : z.x + z.w * 0.6;
            const ey = z.y + 118;
            const ew = z.x + z.w - ex;
            const eh = z.h - 118;
            drawCeilingLightPool(
              { x: z.x, y: z.y, w: westW, h: z.h },
              [{ cx: z.x + westW / 2, cy: z.y + z.h * 0.52, r: 225 }],
              theme.inner,
              theme.mid,
              0.28
            );
            drawCeilingLightPool(
              { x: ex, y: ey, w: ew, h: eh },
              [{ cx: ex + ew / 2, cy: ey + eh * 0.52, r: 205 }],
              theme.inner,
              theme.mid,
              0.28
            );
          } else if (z.h > 600) {
            // 1x2 merged: North Hall + South Showroom
            const innerExtra = extraRooms.find(
              (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
            );
            const nh = innerExtra ? Math.max(80, innerExtra.y - wt - (z.y + 118)) : z.h * 0.28;
            const sy = innerExtra ? innerExtra.y + innerExtra.h + wt : z.y + z.h * 0.6;
            const sh = z.y + z.h - sy;
            drawCeilingLightPool(
              { x: z.x, y: z.y + 118, w: z.w, h: nh },
              [{ cx: z.x + z.w / 2, cy: z.y + 118 + nh / 2, r: 210 }],
              theme.inner,
              theme.mid,
              0.28
            );
            drawCeilingLightPool(
              { x: z.x, y: sy, w: z.w, h: sh },
              [{ cx: z.x + z.w / 2, cy: sy + sh * 0.5, r: 225 }],
              theme.inner,
              theme.mid,
              0.28
            );
          } else {
            // 1x1 or Walkway wing
            const innerVault = vaults.find(
              (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= z.y && v.y < z.y + z.h
            );
            if (innerVault) {
              const ry = innerVault.y + innerVault.h + 16;
              const rh = z.y + z.h - ry;
              drawCeilingLightPool(
                { x: z.x, y: ry, w: z.w, h: rh },
                [{ cx: z.x + z.w / 2, cy: ry + rh * 0.5, r: Math.max(z.w, rh) * 0.64 }],
                theme.inner,
                theme.mid,
                0.28
              );
            } else {
              drawCeilingLightPool(
                z,
                [{ cx: z.x + z.w / 2, cy: z.y + z.h * 0.5, r: Math.max(z.w, z.h) * 0.64 }],
                theme.inner,
                theme.mid,
                0.28
              );
            }
          }
        } else if (z.kind === "extra_room") {
          // Distinct interior room spanning the former road gap
          ctx.fillStyle = "#2c384d";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.fillStyle = "rgba(56, 189, 248, 0.06)";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
          ctx.lineWidth = 1;
          for (let tx = z.x + 28; tx < z.x + z.w; tx += 28) {
            ctx.beginPath();
            ctx.moveTo(tx, z.y);
            ctx.lineTo(tx, z.y + z.h);
            ctx.stroke();
          }
          for (let ty = z.y + 28; ty < z.y + z.h; ty += 28) {
            ctx.beginPath();
            ctx.moveTo(z.x, ty);
            ctx.lineTo(z.x + z.w, ty);
            ctx.stroke();
          }
          ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([7, 5]);
          ctx.strokeRect(z.x + 8, z.y + 8, z.w - 16, z.h - 16);
          ctx.setLineDash([]);

          let lights;
          if (z.h > z.w * 1.4) {
            lights = [
              { cx: z.x + z.w / 2, cy: z.y + z.h * 0.3, r: 145 },
              { cx: z.x + z.w / 2, cy: z.y + z.h * 0.7, r: 145 }
            ];
          } else if (z.w > z.h * 1.4) {
            lights = [
              { cx: z.x + z.w * 0.3, cy: z.y + z.h / 2, r: 145 },
              { cx: z.x + z.w * 0.7, cy: z.y + z.h / 2, r: 145 }
            ];
          } else {
            lights = [{ cx: z.x + z.w / 2, cy: z.y + z.h / 2, r: Math.max(z.w, z.h) * 0.65 }];
          }
          drawCeilingLightPool(z, lights, "rgba(236, 248, 255, 0.22)", "rgba(148, 163, 184, 0.06)", 0.28);
        } else if (z.kind === "vault") {
          ctx.fillStyle = "#383020";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(245, 185, 66, 0.45)";
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.strokeRect(z.x + 3, z.y + 3, z.w - 6, z.h - 6);
          ctx.setLineDash([]);

          const lights =
            z.w > 220
              ? [
                  { cx: z.x + z.w * 0.32, cy: z.y + z.h / 2, r: 120 },
                  { cx: z.x + z.w * 0.68, cy: z.y + z.h / 2, r: 120 }
                ]
              : [{ cx: z.x + z.w / 2, cy: z.y + z.h / 2, r: Math.max(z.w, z.h) * 0.65 }];
          drawCeilingLightPool(z, lights, "rgba(254, 243, 199, 0.22)", "rgba(245, 158, 11, 0.07)", 0.26);
        }
      }
    }

    function drawUnrevealedRoomShrouds(state, view, isTitleBackdrop) {
      if (isTitleBackdrop) return;
      const rooms = state.blueprint.rooms || [];
      for (let i = 0; i < rooms.length; i++) {
        const room = rooms[i];
        const revealed = state.revealedRooms && state.revealedRooms.has(room.id);
        const alpha = state.roomRevealAlpha
          ? state.roomRevealAlpha[room.id] || 0
          : revealed
          ? 1
          : 0;
        if (alpha >= 0.995) continue;
        if (view && !rectInView(room.x, room.y, room.w, room.h, view)) continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - alpha);
        ctx.beginPath();
        ctx.rect(room.x, room.y, room.w, room.h);
        ctx.clip();

        ctx.fillStyle = "#0b0f18";
        ctx.fillRect(room.x, room.y, room.w, room.h);

        // Subtle architectural diagonal hatch
        ctx.strokeStyle = "rgba(148, 163, 184, 0.045)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let d = -room.h; d < room.w + room.h; d += 24) {
          ctx.moveTo(room.x + d, room.y);
          ctx.lineTo(room.x + d - room.h, room.y + room.h);
        }
        ctx.stroke();

        ctx.strokeStyle = "rgba(4, 6, 10, 0.55)";
        ctx.lineWidth = 4;
        ctx.strokeRect(room.x + 2, room.y + 2, room.w - 4, room.h - 4);
        ctx.restore();
      }
    }

    function drawWalls(bp, view, pass) {
      const wantInterior = pass === "interior";
      const wantStructural = pass === "structural";
      const matchesPass = (w) => {
        if (!pass) return true;
        const isInteriorItem =
          w.kind === "counter" ||
          (w.kind === "pillar" && isPointInsideIndoorBuilding(bp, w.x + w.w / 2, w.y + w.h / 2));
        return wantInterior ? isInteriorItem : !isInteriorItem;
      };

      // Soft drop shadows (structural pass only, skipped for counters & windows)
      if (!wantInterior) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
        for (const w of bp.walls) {
          if (w.kind === "counter" || w.kind === "window") continue;
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          ctx.fillRect(w.x + 5, w.y + 7, w.w, w.h);
        }
      }

      // Solid & glass geometry
      for (const w of bp.walls) {
        if (w.kind === "vehicle") continue; // van drawn in props
        if (!matchesPass(w)) continue;
        if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
        if (w.kind === "perimeter") {
          ctx.fillStyle = "#334155";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#475569";
          if (w.w > 6 && w.h > 6) {
            ctx.fillRect(w.x + 3, w.y + 3, w.w - 6, w.h - 6);
          }
          ctx.strokeStyle = "#1e293b";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(w.x + 0.75, w.y + 0.75, w.w - 1.5, w.h - 1.5);
          ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
          if (w.w > w.h) {
            for (let sx = w.x + 64; sx < w.x + w.w; sx += 64) {
              ctx.fillRect(sx, w.y, 1.5, w.h);
            }
          } else {
            for (let sy = w.y + 64; sy < w.y + w.h; sy += 64) {
              ctx.fillRect(w.x, sy, w.w, 1.5);
            }
          }
        } else if (w.kind === "building") {
          ctx.fillStyle = "#4b5568";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#64748b";
          ctx.fillRect(w.x, w.y, w.w, Math.min(4, w.h));
        } else if (w.kind === "window") {
          const isH = w.orientation !== "v";
          // Dark steel frame & outer stone sill
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#475569";
          if (isH) {
            ctx.fillRect(w.x, w.y, w.w, 3);
            ctx.fillRect(w.x, w.y + w.h - 3, w.w, 3);
            // Translucent cyan-blue glass band
            ctx.fillStyle = "rgba(125, 211, 252, 0.34)";
            ctx.fillRect(w.x + 2, w.y + 4, w.w - 4, w.h - 8);
            // Specular glint line
            ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
            ctx.fillRect(w.x + 4, w.y + 5.5, w.w - 8, 1.8);
            // Aluminum mullions
            ctx.fillStyle = "#1e293b";
            const panes = w.w >= 72 ? 3 : 2;
            for (let m = 1; m < panes; m++) {
              const mx = Math.round(w.x + (w.w * m) / panes);
              ctx.fillRect(mx - 1, w.y + 2, 2, w.h - 4);
            }
          } else {
            ctx.fillRect(w.x, w.y, 3, w.h);
            ctx.fillRect(w.x + w.w - 3, w.y, 3, w.h);
            ctx.fillStyle = "rgba(125, 211, 252, 0.34)";
            ctx.fillRect(w.x + 4, w.y + 2, w.w - 8, w.h - 4);
            ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
            ctx.fillRect(w.x + 5.5, w.y + 4, 1.8, w.h - 8);
            ctx.fillStyle = "#1e293b";
            const panes = w.h >= 72 ? 3 : 2;
            for (let m = 1; m < panes; m++) {
              const my = Math.round(w.y + (w.h * m) / panes);
              ctx.fillRect(w.x + 2, my - 1, w.w - 4, 2);
            }
          }
        } else if (w.kind === "counter") {
          ctx.fillStyle = "#6b4f3a";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
        } else if (w.kind === "hedge") {
          ctx.fillStyle = "#1c4d35";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = "#2d704e";
          ctx.lineWidth = 2;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
        } else {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
        }
      }
    }

    function drawProps(bp, time, view) {
      for (const pr of bp.props) {
        if (view) {
          if (pr.kind === "tree" || pr.kind === "fountain" || pr.kind === "bollard") {
            if (!circleInView(pr.x, pr.y, (pr.r || 20) + 12, view)) continue;
          } else if (pr.kind === "desk" || pr.kind === "van") {
            if (!rectInView(pr.x, pr.y, pr.w + 8, pr.h + 8, view)) continue;
          }
        }
        if (pr.kind === "tree") {
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.beginPath();
          ctx.arc(pr.x + 4, pr.y + 5, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#235a3c";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#2f744e";
          ctx.beginPath();
          ctx.arc(pr.x - 5, pr.y - 5, pr.r * 0.62, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "fountain") {
          ctx.fillStyle = "#3b82f6";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 4;
          ctx.stroke();
          const rr = 6 + ((time * 16) % 12);
          ctx.strokeStyle = "rgba(255,255,255,0.4)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pr.kind === "bollard") {
          // Pedestrian stone/steel bollard with warm amber cap
          ctx.fillStyle = "rgba(0,0,0,0.36)";
          ctx.beginPath();
          ctx.arc(pr.x + 2, pr.y + 2.5, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#334155";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.r * 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "desk") {
          // Detailed reception / teller / checkout desk top surface
          const isH = pr.orientation !== "v";
          const cx = pr.x + pr.w / 2;
          const cy = pr.y + pr.h / 2;
          const styleColors = {
            bank: { top: "#5b5563", trim: "#f5b942", mat: "#1e293b" },
            jewelry: { top: "#4c2c42", trim: "#f472b6", mat: "#701a4e" },
            pawn: { top: "#4a3728", trim: "#eab308", mat: "#14532d" },
            tech: { top: "#1e293b", trim: "#38bdf8", mat: "#0f172a" },
            register: { top: "#5c4033", trim: "#a1887f", mat: "#3e2723" },
            reception: { top: "#3b475a", trim: "#94a3b8", mat: "#1e293b" }
          };
          const sc = styleColors[pr.style] || styleColors.reception;
          ctx.fillStyle = sc.top;
          ctx.fillRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);
          ctx.strokeStyle = sc.trim;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);

          if (isH) {
            if (pr.style === "bank") {
              // Brass teller divider bar & dual side terminals
              ctx.fillStyle = "#f5b942";
              ctx.fillRect(pr.x + 8, pr.y + pr.h - 5, pr.w - 16, 2);
              ctx.fillStyle = "#0f172a";
              ctx.fillRect(pr.x + 12, pr.y + 4, 16, 9);
              ctx.fillRect(pr.x + pr.w - 28, pr.y + 4, 16, 9);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(pr.x + 14, pr.y + 6, 12, 4);
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 6, 12, 4);
            } else if (pr.style === "jewelry") {
              // Velvet mat & brass tray on sides
              ctx.fillStyle = sc.mat;
              ctx.fillRect(cx - 26, pr.y + 4, 52, pr.h - 8);
              ctx.strokeStyle = "#f472b6";
              ctx.lineWidth = 0.9;
              ctx.strokeRect(cx - 26, pr.y + 4, 52, pr.h - 8);
              ctx.fillStyle = "#e2e8f0";
              ctx.fillRect(pr.x + 12, pr.y + 6, 12, 8);
            } else if (pr.style === "pawn") {
              if (pr.hasRegister) {
                // Leave center clear for the cash register icon; emerald appraisal mat & ledger on sides
                ctx.fillStyle = sc.mat;
                ctx.fillRect(pr.x + 10, pr.y + 5, 22, pr.h - 10);
                ctx.strokeStyle = "#eab308";
                ctx.lineWidth = 0.9;
                ctx.strokeRect(pr.x + 10, pr.y + 5, 22, pr.h - 10);
                ctx.fillStyle = "#1e293b";
                ctx.fillRect(pr.x + pr.w - 28, pr.y + 5, 18, pr.h - 10);
                ctx.fillStyle = "#eab308";
                ctx.fillRect(pr.x + pr.w - 25, pr.y + 8, 12, 2.5);
              } else {
                // Centered emerald felt appraisal mat, brass tray, and ledger
                ctx.fillStyle = sc.mat;
                ctx.fillRect(cx - 24, pr.y + 4, 48, pr.h - 8);
                ctx.strokeStyle = "#eab308";
                ctx.lineWidth = 0.9;
                ctx.strokeRect(cx - 24, pr.y + 4, 48, pr.h - 8);
                ctx.fillStyle = "#eab308";
                ctx.fillRect(pr.x + 10, pr.y + 6, 12, 8);
                ctx.fillStyle = "#1e293b";
                ctx.fillRect(pr.x + pr.w - 24, pr.y + 5, 14, 10);
              }
            } else if (pr.style === "tech") {
              // Glowing cyan tech terminal & keyboard pad
              ctx.fillStyle = "#0f172a";
              ctx.fillRect(cx - 22, pr.y + 3, 20, 10);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(cx - 20, pr.y + 5, 16, 5);
              ctx.fillStyle = "#334155";
              ctx.fillRect(cx + 6, pr.y + 6, 18, 8);
            } else if (pr.hasRegister) {
              // Leave center clear for the cash register icon; place scanner & notepad on sides
              ctx.fillStyle = "#cbd5e1";
              ctx.fillRect(pr.x + 10, pr.y + 6, 14, 10);
              ctx.fillStyle = "#1e293b";
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 5, 16, 12);
              ctx.fillStyle = "#22c55e";
              ctx.fillRect(pr.x + pr.w - 23, pr.y + 8, 10, 2.5);
            } else {
              // Standard reception mat & small monitor
              ctx.fillStyle = sc.mat;
              ctx.fillRect(pr.x + 12, pr.y + 5, 18, 10);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(pr.x + 14, pr.y + 7, 14, 3);
              ctx.fillStyle = "#e2e8f0";
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 6, 14, 9);
            }
          } else {
            // Vertical attendant desk (e.g. ATM Depot east reception)
            ctx.fillStyle = sc.mat;
            ctx.fillRect(pr.x + 4, pr.y + 12, pr.w - 8, 18);
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(pr.x + 6, pr.y + 14, 4, 14);
            ctx.fillStyle = "#e2e8f0";
            ctx.fillRect(pr.x + 5, pr.y + pr.h - 28, pr.w - 10, 14);
            ctx.fillStyle = "#475569";
            ctx.fillRect(pr.x + 6, cy - 8, pr.w - 12, 16);
          }
        } else if (pr.kind === "van") {
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.fillRect(pr.x + 4, pr.y + 6, pr.w, pr.h);
          ctx.fillStyle = "#1f2937";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 8);
          ctx.fill();
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2;
          ctx.stroke();
          // Windshield & cargo roof stripes
          ctx.fillStyle = "#38bdf8";
          ctx.globalAlpha = 0.35;
          ctx.fillRect(pr.x + pr.w - 22, pr.y + 7, 14, pr.h - 14);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#374151";
          ctx.fillRect(pr.x + 10, pr.y + 7, pr.w - 38, pr.h - 14);
          // Headlight lens strips on front right edge
          ctx.fillStyle = "#fef9c3";
          ctx.fillRect(pr.x + pr.w - 3, pr.y + 8, 3, 8);
          ctx.fillRect(pr.x + pr.w - 3, pr.y + pr.h - 16, 3, 8);
          // Flashing beacon
          const blink = Math.sin(time * 7) > 0;
          ctx.fillStyle = blink ? "#fbbf24" : "#92400e";
          ctx.beginPath();
          ctx.arc(pr.x + pr.w - 34, pr.y + pr.h / 2, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle building labels on lot rooftops / sidewalks
      ctx.textAlign = "center";
      for (const l of bp.lots) {
        if (!l.label || l.type === "extract_lot" || l.type === "fence_alley") continue;
        if (view && !rectInView(l.rect.x, l.rect.y, l.rect.w, 40, view)) continue;
        const cx = l.rect.x + l.rect.w / 2;
        const ty = l.rect.y + 18;
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.fillStyle = l.tier === 3 ? "rgba(245, 185, 66, 0.85)" : "rgba(203, 213, 225, 0.52)";
        ctx.fillText(l.label, cx, ty);
      }
    }

    function drawStreetlightGlows(bp, view) {
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight") continue;
        if (view && !circleInView(pr.lampX, pr.lampY, 140, view)) continue;
        // Subtle warm asphalt ground sheen under each lamp (primary light lives in the lightmap)
        stampLight(ctx, LIGHTS.sodium, pr.lampX, pr.lampY, 130, 0.16);
        stampLight(ctx, LIGHTS.warmCore, pr.lampX, pr.lampY, 48, 0.12);
      }
    }

    function drawStreetlights(bp, time, view) {
      const t = time || 0;
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight" && pr.kind !== "crosswalk_pole") continue;
        if (view && !circleInView(pr.x, pr.y, 50, view)) continue;

        // Pole shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.beginPath();
        ctx.arc(pr.x + 2, pr.y + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Dark steel pole base
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Walk / Don't Walk indicator mounted on every intersection corner pole & streetlight
        if (pr.signalAngle != null) {
          const cycle = pr.signalCycle || 20;
          const half = cycle / 2;
          const phase = pr.signalPhase || 0;
          const localT = (t + phase + (pr.signalAxis === "v" ? half : 0)) % cycle;
          const isWalk = localT < half - 2.2;
          const isFlash = !isWalk && localT < half;
          const flashOn = isFlash && Math.floor(t * 4) % 2 === 0;

          let lensColor = "#f97316";
          let glowInner = "rgba(249, 115, 22, 0.30)";
          let glowOuter = "rgba(249, 115, 22, 0)";
          let showCone = true;
          if (isWalk) {
            lensColor = "#f0f9ff";
            glowInner = "rgba(224, 242, 254, 0.28)";
            glowOuter = "rgba(224, 242, 254, 0)";
          } else if (isFlash) {
            lensColor = flashOn ? "#fb923c" : "#431407";
            glowInner = "rgba(251, 146, 60, 0.24)";
            glowOuter = "rgba(251, 146, 60, 0)";
            showCone = flashOn;
          }

          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.rotate(pr.signalAngle);

          // Directional signal light cone pointing down the crosswalk
          if (showCone) {
            const coneGrad = ctx.createLinearGradient(9.5, 0, 24, 0);
            coneGrad.addColorStop(0, glowInner);
            coneGrad.addColorStop(1, glowOuter);
            ctx.fillStyle = coneGrad;
            ctx.beginPath();
            ctx.moveTo(9.5, -3.5);
            ctx.lineTo(24, -9.5);
            ctx.lineTo(24, 9.5);
            ctx.lineTo(9.5, 3.5);
            ctx.closePath();
            ctx.fill();
          }

          // Short bracket stub connecting pole to signal housing
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.lineTo(6, 0);
          ctx.stroke();

          // Dark signal housing box
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(4.5, -4, 5.2, 8);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 0.9;
          ctx.strokeRect(4.5, -4, 5.2, 8);

          // Illuminated front Walk/Don't Walk lens strip facing down the crosswalk
          ctx.fillStyle = lensColor;
          ctx.fillRect(8.4, -2.7, 1.8, 5.4);
          ctx.restore();
        }

        if (pr.kind === "streetlight") {
          // Slim metallic mast arm overhanging the road
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y);
          ctx.lineTo(pr.lampX, pr.lampY);
          ctx.stroke();

          // Top-down shrouded cobra-head fixture (bulb hidden underneath hood)
          const ang = Math.atan2(pr.lampY - pr.y, pr.lampX - pr.x);
          ctx.save();
          ctx.translate(pr.lampX, pr.lampY);
          ctx.rotate(ang);

          // Subtle warm under-shroud spill halo peeking around the hood edges
          stampLight(ctx, LIGHTS.warmCore, 2, 0, 12, 0.28);

          // Opaque cobra-head metal shroud/hood completely concealing the bulb
          const hoodGrad = ctx.createLinearGradient(-6, 0, 9.2, 0);
          hoodGrad.addColorStop(0, "#1e293b");
          hoodGrad.addColorStop(0.55, "#293548");
          hoodGrad.addColorStop(1, "#475569");
          ctx.fillStyle = hoodGrad;
          ctx.beginPath();
          ctx.moveTo(-6, -2.4);
          ctx.lineTo(3, -4.8);
          ctx.quadraticCurveTo(8, -4.8, 9.2, 0);
          ctx.quadraticCurveTo(8, 4.8, 3, 4.8);
          ctx.lineTo(-6, 2.4);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1;
          ctx.stroke();

          // Subtle top metallic center spine highlight
          ctx.strokeStyle = "rgba(226, 232, 240, 0.26)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-4.5, 0);
          ctx.lineTo(6.8, 0);
          ctx.stroke();

          // Two tiny dark cooling-fin ticks near the mast collar
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-3.5, -2.2);
          ctx.lineTo(-3.5, 2.2);
          ctx.moveTo(-1.5, -2.8);
          ctx.lineTo(-1.5, 2.8);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.lineCap = "butt";
    }

    function drawLootIcon(id, x, y, t, isHotDemand) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
        // Stack of green bills with paper currency band
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-10, -5, 22, 13);
        ctx.fillStyle = "#166534";
        ctx.fillRect(-11, -6, 22, 12);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(-11, -8, 22, 12);
        ctx.strokeStyle = "#86efac";
        ctx.lineWidth = 1;
        ctx.strokeRect(-9, -6, 18, 8);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(-3, -8, 6, 12);
        ctx.fillStyle = "#14532d";
        ctx.font = "900 7px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", 0, -2);
      } else if (id === "atm_cash") {
        // Thick fanned ATM cash bundle
        const angles = [-0.28, 0, 0.28];
        angles.forEach((ang, idx) => {
          ctx.save();
          ctx.rotate(ang);
          ctx.fillStyle = idx === 1 ? "#22c55e" : "#15803d";
          ctx.fillRect(-11, -6, 22, 12);
          ctx.strokeStyle = "#bbf7d0";
          ctx.lineWidth = 0.9;
          ctx.strokeRect(-9, -4, 18, 8);
          ctx.restore();
        });
        ctx.fillStyle = "#fde68a";
        ctx.fillRect(-3.5, -6, 7, 12);
        ctx.fillStyle = "#14532d";
        ctx.font = "900 7px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", 0, 0);
      } else if (id === "phone_box") {
        // Sleek smartphone with glowing screen and camera notch
        ctx.save();
        ctx.rotate(-0.18);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.roundRect(-6, -10, 14, 23, 3);
        ctx.fill();
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-7, -12, 14, 24, 3);
        ctx.fill();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Screen
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(-5.2, -9, 10.4, 17);
        // Diagonal glint
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath();
        ctx.moveTo(-5.2, -4);
        ctx.lineTo(1, -9);
        ctx.lineTo(4, -9);
        ctx.lineTo(-5.2, -1);
        ctx.closePath();
        ctx.fill();
        // Speaker notch & home bar
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-2.2, -10.4, 4.4, 1.4);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-2.5, 9.2, 5, 1.2);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-7, -12, 14, 24, 3);
          ctx.stroke();
        }, t, x, isHotDemand);
        ctx.restore();
      } else if (id === "gpu_crate") {
        // Dual-fan graphics card / tech hardware
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-13, -6, 28, 15);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-14, -8, 28, 16);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-14, -8, 28, 16);
        // Two spinning fan rings
        [-6, 6].forEach((fx) => {
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(fx, 0, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.save();
          ctx.translate(fx, 0);
          ctx.rotate(t * 5);
          ctx.strokeStyle = "#7dd3fc";
          ctx.beginPath();
          ctx.moveTo(-3.5, 0);
          ctx.lineTo(3.5, 0);
          ctx.moveTo(0, -3.5);
          ctx.lineTo(0, 3.5);
          ctx.stroke();
          ctx.restore();
        });
        // Gold PCIe edge connector tab
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-9, 8, 14, 2.5);
        strokeWhiteGlow(() => {
          ctx.strokeRect(-14, -8, 28, 16);
        }, t, x, isHotDemand);
      } else if (id === "watch_tray") {
        // Luxury wristwatch with strap, dial, and hands
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-3.5, -13, 9, 28);
        // Subtle white glowing outline around strap + dial silhouette
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.rect(-4, -14, 8, 28);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
        // Strap
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(-4, -14, 8, 28);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-4, -14, 8, 28);
        // Bezel & dial
        ctx.fillStyle = "#f472b6";
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fdf2f8";
        ctx.beginPath();
        ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
        ctx.fill();
        // Crown nub
        ctx.fillStyle = "#fde68a";
        ctx.fillRect(7.4, -1.5, 2.2, 3);
        // Hands
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -4);
        ctx.moveTo(0, 0);
        ctx.lineTo(3.2, 1.5);
        ctx.stroke();
      } else if (id === "diamond_case") {
        // Faceted diamond on velvet display cushion
        ctx.fillStyle = "#1e1b2e";
        ctx.beginPath();
        ctx.roundRect(-12, -12, 24, 24, 4);
        ctx.fill();
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Diamond silhouette
        ctx.fillStyle = "#e879f9";
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(8.5, -2.5);
        ctx.lineTo(5.2, 7.5);
        ctx.lineTo(-5.2, 7.5);
        ctx.lineTo(-8.5, -2.5);
        ctx.closePath();
        ctx.fill();
        // Inner bright crown facet
        ctx.fillStyle = "#fae8ff";
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(4.5, -2);
        ctx.lineTo(0, 4);
        ctx.lineTo(-4.5, -2);
        ctx.closePath();
        ctx.fill();
        // Sparkle glint
        const sp = 0.65 + Math.sin(t * 7) * 0.35;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(5.5, -7);
        ctx.lineTo(9.5, -7);
        ctx.moveTo(7.5, -9);
        ctx.lineTo(7.5, -5);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-12, -12, 24, 24, 4);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "gold_bar") {
        // Beveled trapezoidal gold bullion ingot
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.moveTo(-12, 7);
        ctx.lineTo(13, 7);
        ctx.lineTo(10, -5);
        ctx.lineTo(-9, -5);
        ctx.closePath();
        ctx.fill();
        // Base side
        ctx.fillStyle = "#b45309";
        ctx.beginPath();
        ctx.moveTo(-13, 6);
        ctx.lineTo(13, 6);
        ctx.lineTo(9.5, -6);
        ctx.lineTo(-9.5, -6);
        ctx.closePath();
        ctx.fill();
        // Shiny top face
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.moveTo(-10.5, 3);
        ctx.lineTo(10.5, 3);
        ctx.lineTo(7.5, -5);
        ctx.lineTo(-7.5, -5);
        ctx.closePath();
        ctx.fill();
        // Specular stripe
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.moveTo(-5, 3);
        ctx.lineTo(-1, 3);
        ctx.lineTo(2.5, -5);
        ctx.lineTo(-1.5, -5);
        ctx.closePath();
        ctx.fill();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.moveTo(-13, 6);
          ctx.lineTo(13, 6);
          ctx.lineTo(9.5, -6);
          ctx.lineTo(-9.5, -6);
          ctx.closePath();
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "bearer_bonds") {
        // Cream bond certificate folded with red wax seal
        ctx.save();
        ctx.rotate(0.12);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-10, -6, 22, 16);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(-11, -8, 22, 16);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-11, -8, 22, 16);
        // Printed bond lines
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-8, -3);
        ctx.lineTo(8, -3);
        ctx.moveTo(-8, 0.5);
        ctx.lineTo(4, 0.5);
        ctx.moveTo(-8, 4);
        ctx.lineTo(2, 4);
        ctx.stroke();
        // Red wax seal
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.arc(6.5, 3.5, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fca5a5";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.strokeRect(-11, -8, 22, 16);
        }, t, x, isHotDemand);
        ctx.restore();
      } else if (id === "cash_box") {
        // Dark slate/emerald metal lockbox with silver latch & peeking green bills
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-11, -6, 24, 16);
        // Peeking bills
        ctx.fillStyle = "#4ade80";
        ctx.fillRect(-8, -10, 10, 5);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(-3, -11, 10, 5);
        // Lockbox body
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-12, -7, 24, 15, 2.5);
        ctx.fill();
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        // Lid seam
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-11, -6, 22, 6);
        // Silver latch
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-3, -1.5, 6, 3.5);
        // $ badge
        ctx.fillStyle = "#86efac";
        ctx.font = "900 6.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", 6.5, 4);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-12, -7, 24, 15, 2.5);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "armored_bag") {
        // Heavy canvas bank deposit sack tied at neck with strap & $ emblem
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(1, 5, 11, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Flared bag neck
        ctx.fillStyle = "#065f46";
        ctx.beginPath();
        ctx.moveTo(-5, -8);
        ctx.lineTo(5, -8);
        ctx.lineTo(3, -13);
        ctx.lineTo(-3, -13);
        ctx.closePath();
        ctx.fill();
        // Main plump sack
        ctx.fillStyle = "#10b981";
        ctx.beginPath();
        ctx.moveTo(-4, -8);
        ctx.quadraticCurveTo(-12, -2, -10.5, 7);
        ctx.quadraticCurveTo(0, 11, 10.5, 7);
        ctx.quadraticCurveTo(12, -2, 4, -8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#a7f3d0";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Tie strap & tag
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-5, -8.8, 10, 2.4);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(5, -7.2, 4.5, 3);
        // Green $ emblem
        ctx.fillStyle = "#064e3b";
        ctx.font = "900 9px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", 0, 2);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.moveTo(-4, -8);
          ctx.quadraticCurveTo(-12, -2, -10.5, 7);
          ctx.quadraticCurveTo(0, 11, 10.5, 7);
          ctx.quadraticCurveTo(12, -2, 4, -8);
          ctx.closePath();
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "laptop_case") {
        // Open ultrabook laptop with glowing cyan screen & keyboard base
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-13, 3, 27, 7);
        // Screen bezel
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.moveTo(-10, -11);
        ctx.lineTo(10, -11);
        ctx.lineTo(11, 2);
        ctx.lineTo(-11, 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#0ea5e9";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Glowing screen
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(-8.5, -9.2);
        ctx.lineTo(8.5, -9.2);
        ctx.lineTo(9.2, 0.5);
        ctx.lineTo(-9.2, 0.5);
        ctx.closePath();
        ctx.fill();
        // Glint stripe
        ctx.fillStyle = "rgba(255,255,255,0.42)";
        ctx.beginPath();
        ctx.moveTo(-8.5, -2);
        ctx.lineTo(0.5, -9.2);
        ctx.lineTo(4, -9.2);
        ctx.lineTo(-6, 0.5);
        ctx.closePath();
        ctx.fill();
        // Keyboard base
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.moveTo(-11, 2);
        ctx.lineTo(11, 2);
        ctx.lineTo(14, 8.5);
        ctx.lineTo(-14, 8.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#475569";
        ctx.fillRect(-9, 3.8, 18, 2);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.moveTo(-10, -11);
          ctx.lineTo(10, -11);
          ctx.lineTo(11, 2);
          ctx.lineTo(14, 8.5);
          ctx.lineTo(-14, 8.5);
          ctx.lineTo(-11, 2);
          ctx.closePath();
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "vr_headset") {
        // Sleek dark VR visor with curved cyan faceplate & side strap arms
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(1, 3, 13, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Side strap arms
        ctx.fillStyle = "#334155";
        ctx.fillRect(-14, -3, 5, 6);
        ctx.fillRect(9, -3, 5, 6);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -1, 11.5, Math.PI, Math.PI * 2);
        ctx.stroke();
        // Main visor shell
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-11.5, -5.5, 23, 13, 5.5);
        ctx.fill();
        ctx.strokeStyle = "#22d3ee";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Curved glowing cyan faceplate
        ctx.fillStyle = "#06b6d4";
        ctx.beginPath();
        ctx.roundRect(-8.8, -3, 17.6, 8, 3.8);
        ctx.fill();
        // Dual optical highlight lenses
        ctx.fillStyle = "rgba(224,242,254,0.65)";
        ctx.beginPath();
        ctx.ellipse(-4, 0.5, 3, 1.5, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(4, 0.5, 2.2, 1.1, -0.25, 0, Math.PI * 2);
        ctx.fill();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-11.5, -5.5, 23, 13, 5.5);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "pearl_necklace") {
        // Curved U-strand of luminous pearlescent beads with a gold clasp
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.arc(1, 0, 10, 0.25, Math.PI - 0.25);
        ctx.strokeStyle = "rgba(0,0,0,0.34)";
        ctx.lineWidth = 5;
        ctx.stroke();
        // Strand cord
        ctx.strokeStyle = "#f9a8d4";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -1, 9.8, -0.25, Math.PI + 0.25);
        ctx.stroke();
        // Pearls along arc
        const pearlCount = 9;
        for (let i = 0; i < pearlCount; i++) {
          const a = -0.15 + ((Math.PI + 0.3) * i) / (pearlCount - 1);
          const px = Math.cos(a) * 9.8;
          const py = -1 + Math.sin(a) * 9.8;
          const r = i === 4 ? 3.2 : 2.5;
          ctx.fillStyle = "#fce7f3";
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#f472b6";
          ctx.lineWidth = 0.7;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(px - 0.8, py - 0.8, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        // Gold clasp at top
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.roundRect(-3, -10.5, 6, 3.6, 1.2);
        ctx.fill();
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.arc(0, -1, 11.4, -0.2, Math.PI + 0.2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "royal_tiara") {
        // Jeweled gold/magenta 3-peak tiara crown with bright gems & sparkle glint
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.moveTo(-11, 8);
        ctx.lineTo(13, 8);
        ctx.lineTo(11, -2);
        ctx.lineTo(-9, -2);
        ctx.closePath();
        ctx.fill();
        // Crown silhouette
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.moveTo(-12, 7);
        ctx.lineTo(-13, -4);
        ctx.lineTo(-5.5, 1.5);
        ctx.lineTo(0, -9.5);
        ctx.lineTo(5.5, 1.5);
        ctx.lineTo(13, -4);
        ctx.lineTo(12, 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Lower band trim
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(-11, 3.6, 22, 2.2);
        // Magenta & pink crown gems
        ctx.fillStyle = "#d946ef";
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(2.8, -1.5);
        ctx.lineTo(0, 2);
        ctx.lineTo(-2.8, -1.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fae8ff";
        ctx.beginPath();
        ctx.arc(0, -1.5, 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e879f9";
        ctx.beginPath();
        ctx.arc(-8.5, 0.5, 1.8, 0, Math.PI * 2);
        ctx.arc(8.5, 0.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        // Animated sparkle
        const sp = 0.6 + Math.sin(t * 7.5) * 0.4;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(5.5, -8);
        ctx.lineTo(9.5, -8);
        ctx.moveTo(7.5, -10);
        ctx.lineTo(7.5, -6);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.moveTo(-12, 7);
          ctx.lineTo(-13, -4);
          ctx.lineTo(-5.5, 1.5);
          ctx.lineTo(0, -9.5);
          ctx.lineTo(5.5, 1.5);
          ctx.lineTo(13, -4);
          ctx.lineTo(12, 7);
          ctx.closePath();
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "silver_ingot") {
        // Stacked pair of beveled silver bullion bars with bright specular stripes
        const drawSilverBar = (ox, oy) => {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.fillStyle = "rgba(0,0,0,0.36)";
          ctx.beginPath();
          ctx.moveTo(-10, 5);
          ctx.lineTo(11, 5);
          ctx.lineTo(8.5, -4);
          ctx.lineTo(-7.5, -4);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#64748b";
          ctx.beginPath();
          ctx.moveTo(-10.5, 4.5);
          ctx.lineTo(10.5, 4.5);
          ctx.lineTo(8, -4.5);
          ctx.lineTo(-8, -4.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.moveTo(-8.5, 2.2);
          ctx.lineTo(8.5, 2.2);
          ctx.lineTo(6.2, -3.6);
          ctx.lineTo(-6.2, -3.6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.moveTo(-4, 2.2);
          ctx.lineTo(-1, 2.2);
          ctx.lineTo(2, -3.6);
          ctx.lineTo(-1, -3.6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };
        drawSilverBar(-2, 4);
        drawSilverBar(2, -4);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-12, -9, 24, 18, 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "mint_coins") {
        // Overlapping stack of stamped gold sovereign coins with sparkle glint
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(1, 7, 11, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        const coins = [
          { cx: -4, cy: 5 },
          { cx: -4, cy: 1.5 },
          { cx: -4, cy: -2 },
          { cx: 4, cy: 3 },
          { cx: 4, cy: -0.5 },
          { cx: 4, cy: -4 }
        ];
        for (const c of coins) {
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.ellipse(c.cx, c.cy + 1.8, 6.2, 3.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#facc15";
          ctx.beginPath();
          ctx.ellipse(c.cx, c.cy, 6.2, 3.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        // Highlight gleam on top coin
        ctx.fillStyle = "#fef9c3";
        ctx.beginPath();
        ctx.ellipse(2.5, -4.6, 2.2, 1.1, -0.2, 0, Math.PI * 2);
        ctx.fill();
        const sp = 0.65 + Math.sin(t * 6.5) * 0.35;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-10, -7);
        ctx.lineTo(-6, -7);
        ctx.moveTo(-8, -9);
        ctx.lineTo(-8, -5);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-11, -8, 22, 17, 4);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else {
        // Fallback crisp diamond badge
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawLootFixture(id, x, y, taken, t) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
        // Checkout counter + cash register body
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-20, -11, 42, 26);
        ctx.fillStyle = "#5c4033";
        ctx.beginPath();
        ctx.roundRect(-21, -13, 42, 26, 3);
        ctx.fill();
        ctx.strokeStyle = "#8d6e63";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Countertop trim
        ctx.fillStyle = "#795548";
        ctx.fillRect(-19, -11, 38, 6);
        // Cash register housing
        ctx.fillStyle = "#1f2937";
        ctx.fillRect(-13, -7, 26, 16);
        ctx.strokeStyle = "#4b5563";
        ctx.lineWidth = 1;
        ctx.strokeRect(-13, -7, 26, 16);
        if (taken) {
          // Popped-open empty cash drawer
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(-10, 6, 20, 8);
          ctx.strokeStyle = "#64748b";
          ctx.strokeRect(-10, 6, 20, 8);
        }
      } else if (id === "atm_cash") {
        // Brushed-steel ATM kiosk bolted to the floor
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-18, -17, 38, 36);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-19, -19, 38, 36, 4);
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Glowing ATM screen header
        ctx.fillStyle = taken ? "#0f172a" : "#0ea5e9";
        ctx.fillRect(-13, -14, 26, 12);
        if (!taken) {
          ctx.fillStyle = "#bae6fd";
          ctx.fillRect(-10, -11, 14, 2);
          ctx.fillRect(-10, -7, 10, 2);
        }
        // Keypad & dispenser slot
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-12, 2, 13, 10);
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(-10, 4, 3, 2);
        ctx.fillRect(-5, 4, 3, 2);
        ctx.fillRect(-10, 8, 3, 2);
        ctx.fillRect(-5, 8, 3, 2);
        // Cash dispenser bay
        ctx.fillStyle = "#090d14";
        ctx.fillRect(4, 3, 9, 8);
        ctx.strokeStyle = taken ? "#475569" : "#22c55e";
        ctx.lineWidth = 1;
        ctx.strokeRect(4, 3, 9, 8);
      } else if (id === "phone_box") {
        // Retail display shelf / rack
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-20, -13, 42, 28);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-21, -15, 42, 28, 3);
        ctx.fill();
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        // Shelf planks / display slots
        ctx.fillStyle = "#334155";
        ctx.fillRect(-18, -11, 36, 7);
        ctx.fillRect(-18, -1, 36, 10);
        // Phone cradle outline
        ctx.strokeStyle = taken ? "rgba(148,163,184,0.28)" : "rgba(56,189,248,0.55)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-7, -10, 14, 18);
      } else if (id === "gpu_crate") {
        // Tech display bench / hardware crate
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-21, -14, 44, 30);
        ctx.fillStyle = "#172033";
        ctx.beginPath();
        ctx.roundRect(-22, -16, 44, 30, 3);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Tech table edge light
        ctx.strokeStyle = taken ? "rgba(100,116,139,0.3)" : "rgba(56,189,248,0.6)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -12, 36, 22);
        // Slatted pallet stripes
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-16, -9, 32, 3);
        ctx.fillRect(-16, 4, 32, 3);
      } else if (id === "watch_tray") {
        // Glass jewelry display case
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-18, -16, 38, 34);
        ctx.fillStyle = "#3b2333";
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 34, 3);
        ctx.fill();
        // Velvet display cushion inside case
        ctx.fillStyle = "#581c3f";
        ctx.fillRect(-14, -13, 28, 24);
        // Glass frame + corner shine
        ctx.strokeStyle = taken ? "rgba(244,114,182,0.28)" : "rgba(244,114,182,0.75)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -17, 36, 32);
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-14, -10);
        ctx.lineTo(-4, -15);
        ctx.stroke();
      } else if (id === "diamond_case") {
        // Marble pedestal vitrine showcase
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-18, -17, 38, 36);
        ctx.fillStyle = "#272338";
        ctx.beginPath();
        ctx.roundRect(-19, -19, 38, 36, 5);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#c084fc";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Inner dark velvet square
        ctx.fillStyle = "#171324";
        ctx.fillRect(-13, -13, 26, 24);
        // Corner glass clips
        ctx.fillStyle = "#e2e8f0";
        [[-14, -14], [11, -14], [-14, 9], [11, 9]].forEach(([cx, cy]) => {
          ctx.fillRect(cx, cy, 3, 3);
        });
      } else if (id === "gold_bar") {
        // Heavy vault bullion rack / steel pallet
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-20, -14, 42, 30);
        ctx.fillStyle = "#292524";
        ctx.beginPath();
        ctx.roundRect(-21, -16, 42, 30, 3);
        ctx.fill();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Steel rack slats
        ctx.fillStyle = "#44403c";
        ctx.fillRect(-17, -11, 34, 4);
        ctx.fillRect(-17, 5, 34, 4);
        if (!taken) {
          ctx.strokeStyle = "rgba(245,185,66,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-18, -13, 36, 24);
        }
      } else if (id === "bearer_bonds") {
        // Heavy steel safe / lockbox desk
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-19, -15, 40, 32);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-20, -17, 40, 32, 4);
        ctx.fill();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Safe door seam
        ctx.fillStyle = taken ? "#0f172a" : "#1e293b";
        ctx.fillRect(-15, -12, 30, 22);
        // Brass safe dial wheel
        ctx.strokeStyle = "#f5b942";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(-10, -1, 4, 0, Math.PI * 2);
        ctx.stroke();
        if (taken) {
          ctx.strokeStyle = "rgba(148,163,184,0.35)";
          ctx.beginPath();
          ctx.moveTo(15, -12);
          ctx.lineTo(22, -6);
          ctx.stroke();
        }
      } else if (id === "cash_box") {
        // Small metal cash cabinet / lockbox stand
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.fillRect(-18, -13, 38, 28);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-19, -15, 38, 28, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#34d399";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-14, -10, 28, 18);
        if (taken) {
          ctx.strokeStyle = "rgba(148,163,184,0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-12, -8);
          ctx.lineTo(12, 6);
          ctx.stroke();
        }
      } else if (id === "armored_bag") {
        // Heavy steel courier drop tray / armored cart pad
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(-20, -15, 42, 32);
        ctx.fillStyle = "#1f2937";
        ctx.beginPath();
        ctx.roundRect(-21, -17, 42, 32, 4);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#10b981";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#334155";
        ctx.fillRect(-16, -12, 32, 3);
        ctx.fillRect(-16, 6, 32, 3);
        ctx.strokeStyle = taken ? "rgba(100,116,139,0.3)" : "rgba(16,185,129,0.5)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-14, -7, 28, 11);
      } else if (id === "laptop_case") {
        // Tech demo display table with cyan accent border
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.fillRect(-20, -13, 42, 28);
        ctx.fillStyle = "#172033";
        ctx.beginPath();
        ctx.roundRect(-21, -15, 42, 28, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#0ea5e9";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#243247";
        ctx.fillRect(-17, -11, 34, 20);
        if (!taken) {
          ctx.strokeStyle = "rgba(14,165,233,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-14, -8, 28, 14);
        }
      } else if (id === "vr_headset") {
        // Rounded dark tech demo plinth with illuminated cyan ring
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.arc(1, 2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#22d3ee";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.strokeStyle = taken ? "rgba(100,116,139,0.25)" : "rgba(34,211,238,0.45)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
      } else if (id === "pearl_necklace") {
        // Velvet jewelry display pedestal with burgundy cushion and glass rim
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.fillRect(-18, -16, 38, 34);
        ctx.fillStyle = "#2e1a28";
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 34, 4);
        ctx.fill();
        ctx.fillStyle = "#6b2149";
        ctx.beginPath();
        ctx.roundRect(-14, -13, 28, 24, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "rgba(249,168,212,0.25)" : "rgba(249,168,212,0.75)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -17, 36, 32);
      } else if (id === "royal_tiara") {
        // Royal purple velvet vitrine showcase with brass corner clips
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-19, -17, 40, 36);
        ctx.fillStyle = "#231433";
        ctx.beginPath();
        ctx.roundRect(-20, -19, 40, 36, 5);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#d946ef";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#3b1757";
        ctx.fillRect(-14, -13, 28, 24);
        ctx.fillStyle = "#fbbf24";
        [[-15, -14], [12, -14], [-15, 9], [12, 9]].forEach(([cx, cy]) => {
          ctx.fillRect(cx, cy, 3, 3);
        });
      } else if (id === "silver_ingot") {
        // Brushed steel bullion rack with cool metallic slats
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-20, -14, 42, 30);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-21, -16, 42, 30, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#94a3b8";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#475569";
        ctx.fillRect(-17, -11, 34, 4);
        ctx.fillRect(-17, 5, 34, 4);
        if (!taken) {
          ctx.strokeStyle = "rgba(226,232,240,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-18, -13, 36, 24);
        }
      } else if (id === "mint_coins") {
        // Brass-trimmed vault coin tray / velvet-lined bullion chest
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-19, -15, 40, 32);
        ctx.fillStyle = "#292018";
        ctx.beginPath();
        ctx.roundRect(-20, -17, 40, 32, 4);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#facc15";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#451a03";
        ctx.fillRect(-14, -11, 28, 20);
        if (!taken) {
          ctx.strokeStyle = "rgba(250,204,21,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-15, -12, 30, 22);
        }
      }

      ctx.restore();
    }

    function drawCashMachineLoot(id, x, y, taken, isHotDemand, t) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
        if (!taken) {
          // Drop shadow
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.fillRect(-13, -9, 28, 20);

          // Intact cash register body (28x20)
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 20, 3);
          ctx.fill();
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // White paper receipt tab sticking out top-left
          ctx.fillStyle = "#f1f5f9";
          ctx.fillRect(-11, -14, 7, 5);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(-9.5, -12.5, 4, 1);

          // Bright green LCD screen showing $
          ctx.fillStyle = "#166534";
          ctx.fillRect(-10, -7, 16, 7);
          ctx.fillStyle = "#86efac";
          ctx.font = "900 7px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("$", -2, -3.5);

          // Crisp keypad button dots
          ctx.fillStyle = "#cbd5e1";
          for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 3; col++) {
              ctx.fillRect(7.5 + col * 2, -6.5 + row * 3, 1.4, 1.8);
            }
          }

          // Closed steel cash drawer strip + green ready LED
          ctx.fillStyle = "#334155";
          ctx.fillRect(-11, 3, 22, 5);
          ctx.fillStyle = "#4ade80";
          ctx.beginPath();
          ctx.arc(8, 5.5, 1.6, 0, Math.PI * 2);
          ctx.fill();

          // Subtle white glowing outline hugging the register silhouette
          strokeWhiteGlow(() => {
            ctx.beginPath();
            ctx.roundRect(-14, -10, 28, 20, 3);
            ctx.stroke();
          }, t, x, isHotDemand);
        } else {
          // Broken/robbed cash register — ZERO glow
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(-13, -9, 28, 20);

          // Crooked pried-open empty cash drawer jutting out front
          ctx.save();
          ctx.rotate(0.08);
          ctx.fillStyle = "#111827";
          ctx.fillRect(-11, 5, 22, 9);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.strokeRect(-11, 5, 22, 9);
          // Empty bill compartments
          ctx.strokeStyle = "#334155";
          ctx.beginPath();
          ctx.moveTo(-4, 5);
          ctx.lineTo(-4, 14);
          ctx.moveTo(4, 5);
          ctx.lineTo(4, 14);
          ctx.stroke();
          ctx.restore();

          // Muted dull charcoal housing
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 18, 3);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.3;
          ctx.stroke();

          // Torn/bent receipt stub
          ctx.save();
          ctx.translate(-8, -11);
          ctx.rotate(-0.35);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(-3, -3, 6, 4);
          ctx.restore();

          // Dead dark LCD screen with jagged crack
          ctx.fillStyle = "#090d14";
          ctx.fillRect(-10, -7, 16, 7);
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-8, -6);
          ctx.lineTo(-3, -3);
          ctx.lineTo(0, -5);
          ctx.lineTo(4, -1);
          ctx.stroke();

          // Missing/dimmed keypad dots
          ctx.fillStyle = "#475569";
          ctx.fillRect(8, -6, 1.4, 1.8);
          ctx.fillRect(10, -3, 1.4, 1.8);
        }
      } else if (id === "atm_cash") {
        if (!taken) {
          // Shadow
          ctx.fillStyle = "rgba(0,0,0,0.42)";
          ctx.fillRect(-16, -14, 34, 32);

          // Intact steel ATM body (34x32)
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-17, -16, 34, 32, 4);
          ctx.fill();
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Cyan/green screen with $
          ctx.fillStyle = "#0ea5e9";
          ctx.fillRect(-12, -12, 24, 11);
          ctx.fillStyle = "#dcfce7";
          ctx.font = "900 8px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("$", -6, -6.5);
          // UI bars on screen
          ctx.fillStyle = "#bae6fd";
          ctx.fillRect(1, -9, 9, 2);
          ctx.fillRect(1, -5.5, 6, 2);

          // Illuminated keypad grid
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(-12, 2, 12, 10);
          ctx.fillStyle = "#cbd5e1";
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
              ctx.fillRect(-10.2 + c * 3.2, 3.6 + r * 2.8, 1.8, 1.6);
            }
          }

          // Green card reader & cash dispenser slot
          ctx.fillStyle = "#090d14";
          ctx.fillRect(3, 2, 9, 3.5);
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 1;
          ctx.strokeRect(3, 2, 9, 3.5);

          ctx.fillStyle = "#090d14";
          ctx.fillRect(3, 8, 9, 4.5);
          ctx.strokeStyle = "#4ade80";
          ctx.strokeRect(3, 8, 9, 4.5);

          // Subtle white glowing outline hugging the ATM silhouette
          strokeWhiteGlow(() => {
            ctx.beginPath();
            ctx.roundRect(-17, -16, 34, 32, 4);
            ctx.stroke();
          }, t, x, isHotDemand);
        } else {
          // Broken/robbed ATM — ZERO glow
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.fillRect(-16, -14, 34, 32);

          // Muted dull steel body
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-17, -16, 34, 32, 4);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Shattered black screen with jagged crack lines
          ctx.fillStyle = "#090d14";
          ctx.fillRect(-12, -12, 24, 11);
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-9, -11);
          ctx.lineTo(-2, -6);
          ctx.lineTo(3, -9);
          ctx.lineTo(10, -2);
          ctx.moveTo(-2, -6);
          ctx.lineTo(-6, -1.5);
          ctx.stroke();

          // Pried-open crooked lower safe hatch showing dark empty cavity
          ctx.fillStyle = "#090d14";
          ctx.fillRect(-12, 2, 24, 11);
          ctx.save();
          ctx.translate(-12, 13);
          ctx.rotate(0.28);
          ctx.fillStyle = "#334155";
          ctx.fillRect(0, -1, 18, 4.5);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.strokeRect(0, -1, 18, 4.5);
          ctx.restore();

          // Loose severed red/yellow spark wire
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(4, 3);
          ctx.quadraticCurveTo(8, 7, 11, 11);
          ctx.stroke();
          ctx.fillStyle = "#facc15";
          ctx.beginPath();
          ctx.arc(11, 11, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!taken && isHotDemand) {
        ctx.fillStyle = "#fde68a";
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("★", 17, -14);
      }

      ctx.restore();
    }

    function drawLoot(state, view, isTitleBackdrop) {
      const bp = state.blueprint;
      const t = state.time;

      for (const item of state.loot) {
        if (view && !circleInView(item.x, item.y, 36, view)) continue;
        if (isPointHiddenInRoom(state, item.x, item.y, isTitleBackdrop)) continue;
        const isHotDemand = item.def.category === bp.hotCategory;

        // Registers and ATMs render as dedicated glowing -> broken machine icons
        // (no separate floating cash stack icon on top).
        if (item.def.id === "register_cash" || item.def.id === "atm_cash") {
          drawCashMachineLoot(item.def.id, item.x, item.y, item.taken, isHotDemand, t);
          continue;
        }

        // Other loot types sit on their matching shop fixture (unless placed directly on a desk)
        if (!item.onDesk) {
          drawLootFixture(item.def.id, item.x, item.y, item.taken, t);
        }

        if (item.taken) continue;

        drawLootIcon(item.def.id, item.x, item.y, t, isHotDemand);

        if (isHotDemand) {
          ctx.fillStyle = "#fde68a";
          ctx.font = "800 10px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("★", item.x + 16, item.y - 13);
        }
      }
    }

    function drawCameras(state, camPolys, isTitleBackdrop) {
      for (const c of state.cameras) {
        if (isPointHiddenInRoom(state, c.x, c.y, isTitleBackdrop)) continue;
        if (c.disabled) {
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.angle);
          ctx.fillStyle = "#334155";
          ctx.fillRect(-5, -4, 12, 8);
          ctx.restore();

          // Disabled X badge
          ctx.strokeStyle = "#f87171";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(c.x - 5, c.y - 5);
          ctx.lineTo(c.x + 5, c.y + 5);
          ctx.moveTo(c.x + 5, c.y - 5);
          ctx.lineTo(c.x - 5, c.y + 5);
          ctx.stroke();
          continue;
        }

        const alert = c.alertTimer > 0;
        const pts = camPolys ? camPolys.get(c) : computeVisionPoly(
          c.x,
          c.y,
          c.angle,
          0.34,
          c.range,
          state.blueprint.walls,
          state.smokeClouds,
          state.lockedDoors,
          20
        );
        if (pts) {
          tracePolyPath(ctx, pts);
          ctx.fillStyle = alert ? "rgba(248, 113, 113, 0.24)" : "rgba(251, 146, 60, 0.13)";
          ctx.fill();
          ctx.strokeStyle = alert ? "rgba(248, 113, 113, 0.45)" : "rgba(251, 146, 60, 0.25)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.fillStyle = alert ? "#f87171" : "#fb923c";
        ctx.fillRect(-5, -4, 12, 8);
        ctx.restore();
      }
    }

    function drawCivilians(state, view, isTitleBackdrop) {
      const { TUNING } = window.TF.config;
      for (const civ of state.civilians) {
        if (view && !circleInView(civ.x, civ.y, 36, view)) continue;
        if (isPointHiddenInRoom(state, civ.x, civ.y, isTitleBackdrop)) continue;
        if (civ.dead) {
          ctx.fillStyle = "rgba(153, 27, 27, 0.55)";
          ctx.beginPath();
          ctx.ellipse(civ.x, civ.y + 1, civ.radius + 5, civ.radius + 1, 0.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(civ.x, civ.y, civ.radius - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#7f1d1d";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(civ.x - 4, civ.y - 4);
          ctx.lineTo(civ.x + 4, civ.y + 4);
          ctx.moveTo(civ.x + 4, civ.y - 4);
          ctx.lineTo(civ.x - 4, civ.y + 4);
          ctx.stroke();
          continue;
        }
        const scared = civ.scaredTimer > 0;
        const calling = civ.calling;

        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.arc(civ.x + 2, civ.y + 3, civ.radius, 0, Math.PI * 2);
        ctx.fill();

        // Scared 10s countdown ring
        if (scared) {
          const pct = Math.max(0, Math.min(1, civ.scaredTimer / TUNING.civScaredDuration));
          ctx.strokeStyle = "rgba(253, 230, 138, 0.28)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(civ.x, civ.y, civ.radius + 7, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(civ.x, civ.y, civ.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.stroke();
        } else if (calling) {
          ctx.strokeStyle = "#f87171";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(
            civ.x,
            civ.y,
            civ.radius + 8,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * Math.min(1, civ.callProgress)
          );
          ctx.stroke();
        }

        // Body
        ctx.save();
        ctx.translate(civ.x, civ.y);
        ctx.rotate(civ.angle);

        // Raised hands when intimidated
        if (scared) {
          ctx.fillStyle = "#fcd34d";
          ctx.beginPath();
          ctx.arc(9, -10, 3.4, 0, Math.PI * 2);
          ctx.arc(9, 10, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = scared ? "#78350f" : calling ? "#991b1b" : "#334155";
        ctx.beginPath();
        ctx.arc(0, 0, civ.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = scared ? "#fde68a" : calling ? "#f87171" : "#94a3b8";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Apron / facing indicator
        ctx.fillStyle = scared ? "#fde68a" : "#e2e8f0";
        ctx.beginPath();
        ctx.arc(5, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Status label above head
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        if (scared) {
          ctx.fillStyle = "#fde68a";
          ctx.fillText(`${Math.ceil(civ.scaredTimer)}s`, civ.x, civ.y - 22);
        } else if (calling) {
          ctx.fillStyle = "#f87171";
          ctx.fillText("CALL!", civ.x, civ.y - 22);
        }
      }
    }

    function drawDoorOpening(x, y, w, h, orientation, variant, inwardDir) {
      const isDouble = variant === "double";
      // Threshold strip across the wall opening
      ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(203, 213, 225, 0.22)";
      ctx.lineWidth = 1;
      if (orientation === "h") {
        ctx.beginPath();
        ctx.moveTo(x, y + 0.5);
        ctx.lineTo(x + w, y + 0.5);
        ctx.moveTo(x, y + h - 0.5);
        ctx.lineTo(x + w, y + h - 0.5);
        ctx.stroke();

        // Dark-steel jamb end-caps
        const capW = 3;
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, capW, h);
        ctx.fillRect(x + w - capW, y, capW, h);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x, y, capW, h);
        ctx.strokeRect(x + w - capW, y, capW, h);

        // Subtle open door leaf indicator(s) tucked inside the jamb edge
        const leafLen = Math.min(18, isDouble ? w * 0.24 : w * 0.42);
        const leafThick = 3.2;
        const leafY = inwardDir < 0 ? y - leafLen : y + h;
        ctx.fillStyle = "#64748b";
        ctx.fillRect(x + 0.5, leafY, leafThick, leafLen);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 0.6;
        ctx.strokeRect(x + 0.5, leafY, leafThick, leafLen);
        if (isDouble) {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(x + w - leafThick - 0.5, leafY, leafThick, leafLen);
          ctx.strokeStyle = "#cbd5e1";
          ctx.strokeRect(x + w - leafThick - 0.5, leafY, leafThick, leafLen);
          // Faint center threshold seam tick
          ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + w / 2, y + 2);
          ctx.lineTo(x + w / 2, y + h - 2);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y);
        ctx.lineTo(x + 0.5, y + h);
        ctx.moveTo(x + w - 0.5, y);
        ctx.lineTo(x + w - 0.5, y + h);
        ctx.stroke();

        // Dark-steel jamb end-caps
        const capH = 3;
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, w, capH);
        ctx.fillRect(x, y + h - capH, w, capH);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x, y, w, capH);
        ctx.strokeRect(x, y + h - capH, w, capH);

        // Subtle open door leaf indicator(s) tucked inside the jamb edge
        const leafLen = Math.min(18, isDouble ? h * 0.24 : h * 0.42);
        const leafThick = 3.2;
        const leafX = inwardDir < 0 ? x - leafLen : x + w;
        ctx.fillStyle = "#64748b";
        ctx.fillRect(leafX, y + 0.5, leafLen, leafThick);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 0.6;
        ctx.strokeRect(leafX, y + 0.5, leafLen, leafThick);
        if (isDouble) {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(leafX, y + h - leafThick - 0.5, leafLen, leafThick);
          ctx.strokeStyle = "#cbd5e1";
          ctx.strokeRect(leafX, y + h - leafThick - 0.5, leafLen, leafThick);
          // Faint center threshold seam tick
          ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + 2, y + h / 2);
          ctx.lineTo(x + w - 2, y + h / 2);
          ctx.stroke();
        }
      }
    }

    function drawDoorways(state, view) {
      const bp = state.blueprint;
      const wt = bp.world.wallThickness || 16;
      const lockedDoors = state.lockedDoors || [];

      for (const l of bp.lots) {
        if (!l.isIndoor || !l.doors) continue;
        if (view && !rectInView(l.rect.x - 40, l.rect.y - 40, l.rect.w + 80, l.rect.h + 80, view)) continue;
        for (const d of l.doors) {
          if (view && !circleInView(d.x, d.y, 90, view)) continue;
          let isLocked = false;
          for (const ld of lockedDoors) {
            if (!ld.locked) continue;
            if (Math.hypot(ld.x + ld.w / 2 - d.x, ld.y + ld.h / 2 - d.y) < 16) {
              isLocked = true;
              break;
            }
          }
          if (isLocked) continue;

          if (d.side === "N") {
            drawDoorOpening(d.x - d.w / 2, d.y, d.w, wt, "h", d.variant, 1);
          } else if (d.side === "S") {
            drawDoorOpening(d.x - d.w / 2, d.y - wt, d.w, wt, "h", d.variant, -1);
          } else if (d.side === "W") {
            drawDoorOpening(d.x, d.y - d.w / 2, wt, d.w, "v", d.variant, 1);
          } else if (d.side === "E") {
            drawDoorOpening(d.x - wt, d.y - d.w / 2, wt, d.w, "v", d.variant, -1);
          }
        }
      }

      for (const id of bp.interiorDoors || []) {
        if (view && !circleInView(id.x, id.y, 90, view)) continue;
        if (id.orientation === "h") {
          drawDoorOpening(id.x - id.w / 2, id.y, id.w, wt, "h", id.variant, 1);
        } else {
          drawDoorOpening(id.x, id.y - id.w / 2, wt, id.w, "v", id.variant, 1);
        }
      }
    }

    function drawLockedDoors(state, view) {
      for (const d of state.lockedDoors || []) {
        if (view && !rectInView(d.x, d.y, d.w, d.h, view)) continue;
        const cx = d.x + d.w / 2;
        const cy = d.y + d.h / 2;
        const isDouble = d.variant === "double";
        if (!d.locked) {
          // Subtle unlocked threshold indicator
          ctx.strokeStyle = "rgba(52, 211, 153, 0.42)";
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.h - 2);
          ctx.setLineDash([]);
          continue;
        }

        // Steel/amber locked door slab
        ctx.fillStyle = "#451a03";
        ctx.fillRect(d.x, d.y, d.w, d.h);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2.2;
        ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.h - 2);

        if (isDouble) {
          // Center split seam dividing the two door panels + twin handle bars
          ctx.strokeStyle = "#92400e";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (d.orientation === "v") {
            ctx.moveTo(d.x + 2, cy);
            ctx.lineTo(d.x + d.w - 2, cy);
          } else {
            ctx.moveTo(cx, d.y + 2);
            ctx.lineTo(cx, d.y + d.h - 2);
          }
          ctx.stroke();

          ctx.fillStyle = "#fcd34d";
          if (d.orientation === "v") {
            ctx.fillRect(cx - 2, cy - 15, 4, 5);
            ctx.fillRect(cx - 2, cy + 10, 4, 5);
          } else {
            ctx.fillRect(cx - 15, cy - 2, 5, 4);
            ctx.fillRect(cx + 10, cy - 2, 5, 4);
          }
        } else {
          // Single-door handle tick on one side
          ctx.fillStyle = "#fcd34d";
          if (d.orientation === "v") {
            ctx.fillRect(cx - 2, cy + 10, 4, 4);
          } else {
            ctx.fillRect(cx + 10, cy - 2, 4, 4);
          }
        }

        // Lock badge sized neatly for single vs double door slabs
        const badgeR = isDouble ? 8 : 6.5;
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.font = isDouble ? "900 8px Segoe UI, sans-serif" : "900 7px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("L", cx, cy + 0.5);
        ctx.textBaseline = "alphabetic";
      }
    }

    function drawCops(state, copPolys, isTitleBackdrop) {
      for (const cop of state.cops) {
        if (isPointHiddenInRoom(state, cop.x, cop.y, isTitleBackdrop)) continue;
        const chasing = cop.state === "chase";
        const inv = cop.state === "investigate" || cop.state === "search";
        const cleanMode = !state.committedCrime && state.heat <= 0;
        const fill = chasing
          ? "rgba(248, 113, 113, 0.24)"
          : inv
          ? "rgba(251, 146, 60, 0.19)"
          : cleanMode
          ? "rgba(148, 163, 184, 0.08)"
          : "rgba(96, 165, 250, 0.13)";
        const stroke = chasing
          ? "rgba(248, 113, 113, 0.45)"
          : inv
          ? "rgba(251, 146, 60, 0.35)"
          : cleanMode
          ? "rgba(148, 163, 184, 0.18)"
          : "rgba(96, 165, 250, 0.25)";

        const range = cop.viewRange * (state.heatLevel >= 3 ? 1.12 : 1);
        const pts = copPolys ? copPolys.get(cop) : computeVisionPoly(
          cop.x,
          cop.y,
          cop.angle,
          cop.viewHalfAngle,
          range,
          state.blueprint.walls,
          state.smokeClouds,
          state.lockedDoors,
          20
        );
        if (pts) {
          tracePolyPath(ctx, pts);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Siren flash aura when chasing
        if (chasing) {
          const redOn = Math.sin(cop.sirenPhase) > 0;
          ctx.fillStyle = redOn ? "rgba(239, 68, 68, 0.26)" : "rgba(59, 130, 246, 0.26)";
          ctx.beginPath();
          ctx.arc(cop.x, cop.y, 26, 0, Math.PI * 2);
          ctx.fill();
        }

        // Body
        ctx.save();
        ctx.translate(cop.x, cop.y);
        ctx.rotate(cop.angle);
        ctx.fillStyle = "#1e3a8a";
        ctx.beginPath();
        ctx.arc(0, 0, cop.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = chasing ? "#f87171" : "#93c5fd";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Cap visor facing forward
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(4, -7, 8, 14);
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Suspicion / state badge
        if (cop.captureProgress > 0.02) {
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cop.x, cop.y, cop.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cop.captureProgress);
          ctx.stroke();
        } else if (cop.suspicion > 0.1 || chasing || inv) {
          ctx.font = "900 13px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = chasing ? "#f87171" : "#fbbf24";
          ctx.fillText(chasing ? "!" : "?", cop.x, cop.y - 20);
        }
      }
    }

    function drawPlayer(state) {
      const p = state.players[0];
      const { TUNING } = window.TF.config;
      const { castVisionRay } = window.TF.geom;

      // Laser sightline when aiming gun
      if (p.aiming) {
        const d = castVisionRay(p.x, p.y, p.angle, TUNING.aimRange, state.blueprint.walls, [], state.lockedDoors);
        ctx.save();
        ctx.strokeStyle = "rgba(248, 113, 113, 0.62)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(p.angle) * (p.radius + 8), p.y + Math.sin(p.angle) * (p.radius + 8));
        ctx.lineTo(p.x + Math.cos(p.angle) * d, p.y + Math.sin(p.angle) * d);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.arc(p.x + 2, p.y + 4, p.radius, 0, Math.PI * 2);
      ctx.fill();

      // Dash afterimage
      if (p.dashTimer > 0) {
        ctx.fillStyle = "rgba(245, 185, 66, 0.3)";
        ctx.beginPath();
        ctx.arc(p.x - p.dashDirX * 14, p.y - p.dashDirY * 14, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      // Duffel bag on back
      if (p.bag.length > 0) {
        ctx.fillStyle = "#92400e";
        ctx.beginPath();
        ctx.roundRect(-p.radius - 4, -8, 10, 16, 4);
        ctx.fill();
        ctx.strokeStyle = "#f5b942";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Gun silhouette when aiming
      if (p.aiming) {
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(p.radius - 2, 3, 13, 3.6);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(p.radius + 4, 3.3, 6, 3);
      }

      // Main silhouette
      ctx.fillStyle = p.sneaking ? "#334155" : "#f5b942";
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.sneaking ? "#60a5fa" : "#fef3c7";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Facing notch
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(7, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Active hold-action progress ring
      if (p.activeAction) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 11, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle =
          p.activeAction.kind === "fence"
            ? "#34d399"
            : p.activeAction.kind === "lockpick"
            ? "#38bdf8"
            : "#f5b942";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          p.x,
          p.y,
          p.radius + 11,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.activeAction.progress)
        );
        ctx.stroke();
      }
    }

    function drawFx(state) {
      // Noise rings
      for (const n of state.noiseRings) {
        const a = Math.max(0, n.life / n.maxLife) * 0.45;
        ctx.strokeStyle = `rgba(226, 232, 240, ${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Smoke clouds
      for (const s of state.smokeClouds) {
        const fade = Math.min(1, s.life / 1.1);
        const grad = ctx.createRadialGradient(s.x, s.y, s.r * 0.15, s.x, s.y, s.r);
        grad.addColorStop(0, `rgba(203, 213, 225, ${0.86 * fade})`);
        grad.addColorStop(0.65, `rgba(148, 163, 184, ${0.68 * fade})`);
        grad.addColorStop(1, `rgba(100, 116, 139, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bullet tracers & sparks
      for (const tr of state.tracers || []) {
        const a = Math.max(0, tr.life / tr.maxLife);
        ctx.strokeStyle =
          tr.hitKind === "civ"
            ? `rgba(239, 68, 68, ${a})`
            : tr.hit
              ? `rgba(52, 211, 153, ${a})`
              : `rgba(253, 224, 71, ${a})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();

        ctx.fillStyle =
          tr.hitKind === "civ"
            ? `rgba(248, 113, 113, ${a})`
            : tr.hit
              ? `rgba(110, 231, 183, ${a})`
              : `rgba(254, 240, 138, ${a})`;
        ctx.beginPath();
        ctx.arc(tr.x2, tr.y2, tr.hit ? 7 * a + 2 : 4 * a + 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Popups
      ctx.textAlign = "center";
      ctx.font = "800 13px Segoe UI, sans-serif";
      for (const pop of state.popups) {
        const a = Math.min(1, (pop.life / pop.maxLife) * 1.6);
        ctx.globalAlpha = a;
        ctx.fillStyle = "#0b0e14";
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawEdgeWaypoints(state, vw, vh) {
      const p = state.players[0];
      const bp = state.blueprint;
      const totals = window.TF.sim.calcBagTotals(p, bp);

      const targets = [];
      if (bp.fenceZone && totals.hotCount > 0) {
        targets.push({
          x: bp.fenceZone.x + bp.fenceZone.w / 2,
          y: bp.fenceZone.y + bp.fenceZone.h / 2,
          label: "FENCE",
          color: "#34d399"
        });
      }
      if (bp.extractZone) {
        targets.push({
          x: bp.extractZone.x + bp.extractZone.w / 2,
          y: bp.extractZone.y + bp.extractZone.h / 2,
          label: "VAN",
          color: "#f5b942"
        });
      }

      for (const t of targets) {
        const sx = t.x - cam.x + vw / 2;
        const sy = t.y - cam.y + vh / 2;
        if (sx >= 30 && sx <= vw - 30 && sy >= 30 && sy <= vh - 30) continue;

        const ang = Math.atan2(sy - vh / 2, sx - vw / 2);
        const pad = 42;
        const ix = Math.max(pad, Math.min(vw - pad, vw / 2 + Math.cos(ang) * (vw * 0.44)));
        const iy = Math.max(pad, Math.min(vh - pad, vh / 2 + Math.sin(ang) * (vh * 0.4)));

        ctx.save();
        ctx.translate(ix, iy);
        ctx.fillStyle = "rgba(11, 15, 23, 0.85)";
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = t.color;
        ctx.font = "800 8px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t.label, 0, 0);
        ctx.restore();
      }
      ctx.textBaseline = "alphabetic";
    }

    function drawMinimap(state, vw) {
      const bp = state.blueprint;
      const size = 160;
      const x0 = vw - size - 16;
      const y0 = 14;
      const scale = size / Math.max(bp.world.width, bp.world.height);

      ctx.save();
      ctx.translate(x0, y0);
      ctx.fillStyle = "rgba(10, 14, 22, 0.88)";
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(2, 2, size - 4, size - 4, 8);
      ctx.clip();

      // Lots & zones
      for (const l of bp.lots) {
        let color = "#273041";
        if (l.type === "park") color = "#1f4733";
        else if (l.type === "bank") color = "#544323";
        else if (l.type === "pawn_shop") color = "#4f3a24";
        else if (l.type === "fence_alley") color = "#144234";
        else if (l.type === "extract_lot") color = "#3b3520";
        ctx.fillStyle = color;
        ctx.fillRect(l.rect.x * scale, l.rect.y * scale, l.rect.w * scale, l.rect.h * scale);
        if (l.walkwayRect) {
          ctx.fillStyle = "#475569";
          ctx.fillRect(
            l.walkwayRect.x * scale,
            l.walkwayRect.y * scale,
            Math.max(2, l.walkwayRect.w * scale),
            Math.max(2, l.walkwayRect.h * scale)
          );
        }
      }

      // Fence marker
      if (bp.fenceZone) {
        ctx.fillStyle = "#34d399";
        ctx.fillRect(
          bp.fenceZone.x * scale,
          bp.fenceZone.y * scale,
          Math.max(5, bp.fenceZone.w * scale),
          Math.max(5, bp.fenceZone.h * scale)
        );
      }
      // Extract marker
      if (bp.extractZone) {
        ctx.fillStyle = "#f5b942";
        ctx.fillRect(
          bp.extractZone.x * scale,
          bp.extractZone.y * scale,
          Math.max(5, bp.extractZone.w * scale),
          Math.max(5, bp.extractZone.h * scale)
        );
      }

      // Remaining loot dots
      for (const it of state.loot) {
        if (it.taken) continue;
        if (isPointHiddenInRoom(state, it.x, it.y, false)) continue;
        ctx.fillStyle = it.def.color;
        ctx.fillRect(it.x * scale - 1.5, it.y * scale - 1.5, 3, 3);
      }

      // Civilians
      for (const civ of state.civilians || []) {
        if (civ.dead) continue;
        if (isPointHiddenInRoom(state, civ.x, civ.y, false)) continue;
        ctx.fillStyle = civ.scaredTimer > 0 ? "#fde68a" : civ.calling ? "#f87171" : "#cbd5e1";
        ctx.fillRect(civ.x * scale - 1.5, civ.y * scale - 1.5, 3, 3);
      }

      // Locked back doors
      for (const d of state.lockedDoors || []) {
        ctx.fillStyle = d.locked ? "#f59e0b" : "#34d399";
        ctx.fillRect(d.x * scale - 1, d.y * scale - 1, Math.max(4, d.w * scale), Math.max(2.5, d.h * scale));
      }

      // Cops
      for (const cop of state.cops) {
        ctx.fillStyle = cop.state === "chase" ? "#ef4444" : "#60a5fa";
        ctx.beginPath();
        ctx.arc(cop.x * scale, cop.y * scale, cop.state === "chase" ? 3.2 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player
      const p = state.players[0];
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x * scale, p.y * scale, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawRoomLightSprites(z, vaults, extraRooms, wt) {
      lightCtx.save();
      lightCtx.beginPath();
      lightCtx.rect(z.x, z.y, z.w, z.h);
      lightCtx.clip();

      if (z.kind === "floor") {
        let sprite = LIGHTS.warmRoom;
        if (z.theme === "tech" || z.theme === "plaza") sprite = LIGHTS.coolRoom;
        else if (z.theme === "jewelry") sprite = LIGHTS.roseRoom;
        else if (z.theme === "pawn") sprite = LIGHTS.pawnRoom;

        if (z.w > 600) {
          const innerExtra = extraRooms.find(
            (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
          );
          const westW = innerExtra ? Math.max(80, innerExtra.x - wt - z.x) : z.w * 0.36;
          const ex = innerExtra ? innerExtra.x + innerExtra.w + wt : z.x + z.w * 0.6;
          const ey = z.y + 118;
          const ew = z.x + z.w - ex;
          const eh = z.h - 118;
          stampLight(lightCtx, sprite, z.x + westW / 2, z.y + z.h * 0.52, Math.max(westW, z.h) * 0.85, 0.86);
          stampLight(lightCtx, sprite, ex + ew / 2, ey + eh * 0.52, Math.max(ew, eh) * 0.88, 0.86);
        } else if (z.h > 600) {
          const innerExtra = extraRooms.find(
            (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
          );
          const nh = innerExtra ? Math.max(80, innerExtra.y - wt - (z.y + 118)) : z.h * 0.28;
          const sy = innerExtra ? innerExtra.y + innerExtra.h + wt : z.y + z.h * 0.6;
          const sh = z.y + z.h - sy;
          stampLight(lightCtx, sprite, z.x + z.w / 2, z.y + 118 + nh / 2, Math.max(z.w, nh) * 0.85, 0.86);
          stampLight(lightCtx, sprite, z.x + z.w / 2, sy + sh * 0.5, Math.max(z.w, sh) * 0.85, 0.86);
        } else {
          const innerVault = vaults.find(
            (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= z.y && v.y < z.y + z.h
          );
          if (innerVault) {
            const ry = innerVault.y + innerVault.h + wt;
            const rh = z.y + z.h - ry;
            stampLight(lightCtx, sprite, z.x + z.w / 2, ry + rh * 0.5, Math.max(z.w, rh) * 0.85, 0.86);
          } else {
            stampLight(lightCtx, sprite, z.x + z.w / 2, z.y + z.h * 0.5, Math.max(z.w, z.h) * 0.85, 0.86);
          }
        }
      } else if (z.kind === "extra_room") {
        if (z.h > z.w * 1.4) {
          stampLight(lightCtx, LIGHTS.coolRoom, z.x + z.w / 2, z.y + z.h * 0.3, 195, 0.78);
          stampLight(lightCtx, LIGHTS.coolRoom, z.x + z.w / 2, z.y + z.h * 0.7, 195, 0.78);
        } else if (z.w > z.h * 1.4) {
          stampLight(lightCtx, LIGHTS.coolRoom, z.x + z.w * 0.3, z.y + z.h / 2, 195, 0.78);
          stampLight(lightCtx, LIGHTS.coolRoom, z.x + z.w * 0.7, z.y + z.h / 2, 195, 0.78);
        } else {
          stampLight(lightCtx, LIGHTS.coolRoom, z.x + z.w / 2, z.y + z.h / 2, Math.max(z.w, z.h) * 0.85, 0.78);
        }
      } else if (z.kind === "vault") {
        if (z.w > 220) {
          stampLight(lightCtx, LIGHTS.vaultGold, z.x + z.w * 0.32, z.y + z.h / 2, 165, 0.88);
          stampLight(lightCtx, LIGHTS.vaultGold, z.x + z.w * 0.68, z.y + z.h / 2, 165, 0.88);
        } else {
          stampLight(lightCtx, LIGHTS.vaultGold, z.x + z.w / 2, z.y + z.h / 2, Math.max(z.w, z.h) * 0.88, 0.88);
        }
      }

      lightCtx.restore();
    }

    function applyLightingPass(state, w, h, camX, camY, view, isTitleBackdrop, copPolys, camPolys) {
      const bp = state.blueprint;
      const t = state.time;
      const wt = bp.world.wallThickness || 16;
      const lockedDoors = state.lockedDoors || [];
      const { TUNING } = window.TF.config;

      const lw = Math.max(1, Math.ceil(w * LIGHT_SCALE));
      const lh = Math.max(1, Math.ceil(h * LIGHT_SCALE));
      if (lightCanvas.width !== lw || lightCanvas.height !== lh) {
        lightCanvas.width = lw;
        lightCanvas.height = lh;
      }

      // 1. Fill offscreen lightmap with cool moonlit-night ambient
      lightCtx.setTransform(1, 0, 0, 1, 0, 0);
      lightCtx.globalCompositeOperation = "source-over";
      lightCtx.fillStyle = "rgb(104, 120, 154)";
      lightCtx.fillRect(0, 0, lw, lh);

      // Exact world-to-lightmap transform (aligns 1:1 with main canvas translate)
      const scaleX = lw / w;
      const scaleY = lh / h;
      const tx = Math.round(w / 2 - camX);
      const ty = Math.round(h / 2 - camY);
      lightCtx.setTransform(scaleX, 0, 0, scaleY, tx * scaleX, ty * scaleY);

      // 2. Exterior lights (additive)
      lightCtx.globalCompositeOperation = "lighter";

      for (const pr of bp.props) {
        if (pr.kind === "streetlight") {
          if (circleInView(pr.lampX, pr.lampY, 200, view)) {
            const flicker = 0.985 + 0.015 * Math.sin(t * 3.1 + pr.x * 0.07);
            stampLight(lightCtx, LIGHTS.sodium, pr.lampX, pr.lampY, 195, 0.72 * flicker);
            stampLight(lightCtx, LIGHTS.warmCore, pr.lampX, pr.lampY, 76, 0.54 * flicker);
          }
        } else if (pr.kind === "fountain") {
          if (circleInView(pr.x, pr.y, 60, view)) {
            stampLight(lightCtx, LIGHTS.cyan, pr.x, pr.y, 56, 0.26);
          }
        } else if (pr.kind === "van") {
          if (rectInView(pr.x - 20, pr.y - 40, pr.w + 170, pr.h + 80, view)) {
            // Twin warm forward headlight beams
            const hx = pr.x + pr.w;
            const beamLen = 135;
            [pr.y + 12, pr.y + pr.h - 12].forEach((hy) => {
              const g = lightCtx.createLinearGradient(hx, hy, hx + beamLen, hy);
              g.addColorStop(0, "rgba(255, 246, 204, 0.62)");
              g.addColorStop(0.55, "rgba(254, 240, 138, 0.22)");
              g.addColorStop(1, "rgba(254, 240, 138, 0)");
              lightCtx.fillStyle = g;
              lightCtx.beginPath();
              lightCtx.moveTo(hx - 1, hy - 4);
              lightCtx.lineTo(hx + beamLen, hy - 34);
              lightCtx.lineTo(hx + beamLen, hy + 34);
              lightCtx.lineTo(hx - 1, hy + 4);
              lightCtx.closePath();
              lightCtx.fill();
            });
            // Pulsing amber roof beacon
            const blink = Math.sin(t * 7) > 0;
            stampLight(lightCtx, LIGHTS.sodium, pr.x + pr.w - 34, pr.y + pr.h / 2, 68, blink ? 0.55 : 0.22);
          }
        }

        // Crosswalk pedestrian signal bounce
        if ((pr.kind === "streetlight" || pr.kind === "crosswalk_pole") && pr.signalAngle != null) {
          if (circleInView(pr.x, pr.y, 44, view)) {
            const sig = getSignalState(pr, t);
            if (sig.isWalk || !sig.isFlash || sig.flashOn) {
              const bx = pr.x + Math.cos(pr.signalAngle) * 16;
              const by = pr.y + Math.sin(pr.signalAngle) * 16;
              stampLight(lightCtx, sig.isWalk ? LIGHTS.softWhite : LIGHTS.orange, bx, by, 34, 0.28);
            }
          }
        }
      }

      // Unlocked exterior doorway light wedges
      for (const l of bp.lots) {
        if (!l.isIndoor || !l.doors) continue;
        if (!rectInView(l.rect.x - 100, l.rect.y - 100, l.rect.w + 200, l.rect.h + 200, view)) continue;
        const rgb = DOOR_SPILL_RGB[l.type] || "254, 243, 199";
        for (const d of l.doors) {
          if (!circleInView(d.x, d.y, 100, view)) continue;
          if (isDoorLocked(d, lockedDoors)) continue;
          const isDouble = d.variant === "double";
          drawDoorWedge(lightCtx, d, isDouble ? 86 : 58, isDouble ? 28 : 18, rgb, 0.68);
        }
        for (const win of l.windows || []) {
          if (!circleInView(win.x, win.y, 80, view)) continue;
          drawDoorWedge(lightCtx, win, 52, 18, rgb, 0.42);
        }
      }

      // Fence Alley neon glow
      if (bp.fenceZone) {
        const fz = bp.fenceZone;
        const fx = fz.x + fz.w / 2;
        const fy = fz.y + fz.h / 2;
        if (circleInView(fx, fy, 130, view)) {
          stampLight(lightCtx, LIGHTS.emerald, fx, fy, 125, 0.65);
        }
      }

      // Intact outdoor ATMs (indoor ones stamped after interior reset)
      const indoorAtms = [];
      for (const item of state.loot) {
        if (item.taken || item.def.id !== "atm_cash") continue;
        if (!circleInView(item.x, item.y, 60, view)) continue;
        if (isPointInsideIndoorBuilding(bp, item.x, item.y)) {
          indoorAtms.push(item);
        } else {
          stampLight(lightCtx, LIGHTS.cyan, item.x, item.y, 52, 0.42);
        }
      }

      // 3. Wall-bounded interior illumination (reset inner floor so streetlights don't bleed through walls)
      lightCtx.globalCompositeOperation = "source-over";
      lightCtx.fillStyle = "rgb(112, 120, 140)";
      for (const l of bp.lots) {
        if (!l.isIndoor) continue;
        if (l.buildingRect && rectInView(l.buildingRect.x, l.buildingRect.y, l.buildingRect.w, l.buildingRect.h, view)) {
          const r = l.buildingRect;
          lightCtx.fillRect(r.x + wt, r.y + wt, r.w - wt * 2, r.h - wt * 2);
        }
        if (l.extraRect && rectInView(l.extraRect.x, l.extraRect.y, l.extraRect.w, l.extraRect.h, view)) {
          const r = l.extraRect;
          lightCtx.fillRect(r.x + wt, r.y + wt, r.w - wt * 2, r.h - wt * 2);
        }
      }

      lightCtx.globalCompositeOperation = "lighter";
      const vaults = bp.zones.filter((z) => z.kind === "vault");
      const extraRooms = bp.zones.filter((z) => z.kind === "extra_room");
      for (const z of bp.zones) {
        if (z.kind !== "floor" && z.kind !== "extra_room" && z.kind !== "vault") continue;
        if (!rectInView(z.x, z.y, z.w, z.h, view)) continue;
        drawRoomLightSprites(z, vaults, extraRooms, wt);
      }

      for (const item of indoorAtms) {
        stampLight(lightCtx, LIGHTS.cyan, item.x, item.y, 46, 0.35);
      }

      if (!isTitleBackdrop) {
        lightCtx.globalCompositeOperation = "source-over";
        const rooms = bp.rooms || [];
        for (let i = 0; i < rooms.length; i++) {
          const room = rooms[i];
          const revealed = state.revealedRooms && state.revealedRooms.has(room.id);
          const alpha = state.roomRevealAlpha
            ? state.roomRevealAlpha[room.id] || 0
            : revealed
            ? 1
            : 0;
          if (alpha >= 0.995) continue;
          if (!rectInView(room.x, room.y, room.w, room.h, view)) continue;
          lightCtx.fillStyle = `rgba(42, 48, 64, ${(1 - alpha).toFixed(3)})`;
          lightCtx.fillRect(room.x, room.y, room.w, room.h);
        }
        lightCtx.globalCompositeOperation = "lighter";
      }

      // 4. Dynamic gameplay lights (cop flashlights, sirens, cameras, player aura/aim cone, muzzle flashes)
      for (const cop of state.cops) {
        if (isPointHiddenInRoom(state, cop.x, cop.y, isTitleBackdrop)) continue;
        const pts = copPolys.get(cop);
        if (pts) {
          const range = cop.viewRange * (state.heatLevel >= 3 ? 1.12 : 1);
          const grad = lightCtx.createRadialGradient(cop.x, cop.y, 4, cop.x, cop.y, range);
          if (cop.state === "chase") {
            grad.addColorStop(0, "rgba(225, 238, 255, 0.68)");
            grad.addColorStop(1, "rgba(225, 238, 255, 0)");
          } else if (cop.state === "investigate" || cop.state === "search") {
            grad.addColorStop(0, "rgba(248, 215, 145, 0.58)");
            grad.addColorStop(1, "rgba(248, 215, 145, 0)");
          } else {
            grad.addColorStop(0, "rgba(165, 200, 248, 0.46)");
            grad.addColorStop(1, "rgba(165, 200, 248, 0)");
          }
          tracePolyPath(lightCtx, pts);
          lightCtx.fillStyle = grad;
          lightCtx.fill();
        }

        if (cop.state === "chase" && circleInView(cop.x, cop.y, 145, view)) {
          const redOn = Math.sin(cop.sirenPhase) > 0;
          stampLight(lightCtx, redOn ? LIGHTS.sirenRed : LIGHTS.sirenBlue, cop.x, cop.y, 140, 0.65);
        }
      }

      for (const c of state.cameras) {
        if (c.disabled) continue;
        const pts = camPolys.get(c);
        if (!pts) continue;
        const alert = c.alertTimer > 0;
        const grad = lightCtx.createRadialGradient(c.x, c.y, 2, c.x, c.y, c.range);
        if (alert) {
          grad.addColorStop(0, "rgba(255, 110, 110, 0.5)");
          grad.addColorStop(1, "rgba(255, 110, 110, 0)");
        } else {
          grad.addColorStop(0, "rgba(251, 166, 86, 0.34)");
          grad.addColorStop(1, "rgba(251, 166, 86, 0)");
        }
        tracePolyPath(lightCtx, pts);
        lightCtx.fillStyle = grad;
        lightCtx.fill();
      }

      if (!isTitleBackdrop) {
        const p = state.players[0];
        stampLight(lightCtx, LIGHTS.softWhite, p.x, p.y, 96, 0.36);

        if (p.aiming) {
          const aimPts = computeVisionPoly(
            p.x,
            p.y,
            p.angle,
            0.28,
            TUNING.aimRange,
            bp.walls,
            state.smokeClouds,
            state.lockedDoors,
            12
          );
          const aimGrad = lightCtx.createRadialGradient(p.x, p.y, 6, p.x, p.y, TUNING.aimRange);
          aimGrad.addColorStop(0, "rgba(255, 248, 224, 0.62)");
          aimGrad.addColorStop(0.65, "rgba(255, 244, 210, 0.2)");
          aimGrad.addColorStop(1, "rgba(255, 244, 210, 0)");
          tracePolyPath(lightCtx, aimPts);
          lightCtx.fillStyle = aimGrad;
          lightCtx.fill();
        }
      }

      for (const tr of state.tracers || []) {
        const a = Math.max(0, tr.life / tr.maxLife);
        stampLight(lightCtx, LIGHTS.warmCore, tr.x1, tr.y1, 145, 0.85 * a);
        stampLight(lightCtx, tr.hitKind === "civ" ? LIGHTS.sirenRed : LIGHTS.warmCore, tr.x2, tr.y2, 75, 0.6 * a);
      }

      // 5. Composite lightmap onto main canvas in screen space via multiply
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(lightCanvas, 0, 0, lw, lh, 0, 0, w, h);
      ctx.restore();
    }

    function drawAtmosphericBloom(state, view) {
      const bp = state.blueprint;
      const t = state.time;

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      for (const pr of bp.props) {
        if (pr.kind === "streetlight") {
          if (circleInView(pr.lampX, pr.lampY, 96, view)) {
            stampLight(ctx, LIGHTS.sodium, pr.lampX, pr.lampY, 92, 0.13);
          }
        } else if (pr.kind === "van") {
          const bx = pr.x + pr.w - 34;
          const by = pr.y + pr.h / 2;
          if (circleInView(bx, by, 50, view)) {
            const blink = Math.sin(t * 7) > 0;
            stampLight(ctx, LIGHTS.sodium, bx, by, 38, blink ? 0.18 : 0.06);
          }
          const hx = pr.x + pr.w;
          if (circleInView(hx, by, 40, view)) {
            stampLight(ctx, LIGHTS.warmCore, hx, pr.y + 12, 22, 0.16);
            stampLight(ctx, LIGHTS.warmCore, hx, pr.y + pr.h - 12, 22, 0.16);
          }
        }
      }

      if (bp.fenceZone) {
        const fcx = bp.fenceZone.x + bp.fenceZone.w / 2;
        const fcy = bp.fenceZone.y + bp.fenceZone.h / 2;
        if (circleInView(fcx, fcy, 92, view)) {
          stampLight(ctx, LIGHTS.emerald, fcx, fcy, 88, 0.13);
        }
      }

      for (const cop of state.cops) {
        if (cop.state !== "chase") continue;
        if (!circleInView(cop.x, cop.y, 86, view)) continue;
        const redOn = Math.sin(cop.sirenPhase) > 0;
        stampLight(ctx, redOn ? LIGHTS.sirenRed : LIGHTS.sirenBlue, cop.x, cop.y, 82, 0.2);
      }

      for (const tr of state.tracers || []) {
        const a = Math.max(0, tr.life / tr.maxLife);
        stampLight(ctx, LIGHTS.warmCore, tr.x1, tr.y1, 70, 0.32 * a);
        stampLight(
          ctx,
          tr.hitKind === "civ" ? LIGHTS.sirenRed : tr.hit ? LIGHTS.emerald : LIGHTS.sodium,
          tr.x2,
          tr.y2,
          42,
          0.28 * a
        );
      }

      ctx.restore();
    }

    function render(state, isTitleBackdrop) {
      const { w, h } = resize();
      const bp = state.blueprint;
      const p = state.players[0];

      // Camera target (gentle slow pan on title screen, smooth follow in play)
      const targetX = isTitleBackdrop
        ? bp.world.width / 2 + Math.sin(state.time * 0.25) * 140
        : p.x;
      const targetY = isTitleBackdrop
        ? bp.world.height / 2 + Math.cos(state.time * 0.2) * 110
        : p.y;

      if (!cam.initialized) {
        cam.x = targetX;
        cam.y = targetY;
        cam.initialized = true;
      } else {
        cam.x += (targetX - cam.x) * 0.14;
        cam.y += (targetY - cam.y) * 0.14;
      }

      // Clamp camera cleanly when viewport is smaller than world
      if (w < bp.world.width) {
        cam.x = Math.max(w / 2 - 40, Math.min(bp.world.width - w / 2 + 40, cam.x));
      } else {
        cam.x = bp.world.width / 2;
      }
      if (h < bp.world.height) {
        cam.y = Math.max(h / 2 - 40, Math.min(bp.world.height - h / 2 + 40, cam.y));
      } else {
        cam.y = bp.world.height / 2;
      }

      const view = getViewBounds(w, h, 240);

      // Compute raycast vision polygons ONCE per visible camera & cop; shared by cone overlay & lightmap
      const camPolys = new Map();
      for (const c of state.cameras) {
        if (c.disabled || !circleInView(c.x, c.y, c.range, view)) continue;
        if (isPointHiddenInRoom(state, c.x, c.y, isTitleBackdrop)) continue;
        camPolys.set(
          c,
          computeVisionPoly(c.x, c.y, c.angle, 0.34, c.range, bp.walls, state.smokeClouds, state.lockedDoors, 20)
        );
      }
      const copPolys = new Map();
      const rangeMult = state.heatLevel >= 3 ? 1.12 : 1;
      for (const cop of state.cops) {
        const range = cop.viewRange * rangeMult;
        if (!circleInView(cop.x, cop.y, range, view)) continue;
        copPolys.set(
          cop,
          computeVisionPoly(
            cop.x,
            cop.y,
            cop.angle,
            cop.viewHalfAngle,
            range,
            bp.walls,
            state.smokeClouds,
            state.lockedDoors,
            20
          )
        );
      }

      ctx.fillStyle = "#04060a";
      ctx.fillRect(0, 0, w, h);

      const tx = Math.round(w / 2 - cam.x);
      const ty = Math.round(h / 2 - cam.y);

      ctx.save();
      ctx.translate(tx, ty);

      drawExteriorZones(bp, state.time, view);
      drawStreetlightGlows(bp, view);
      drawDoorwaySpills(state, view);
      drawInteriorZones(bp, view);
      drawWalls(bp, view, "interior");
      drawProps(bp, state.time, view);
      drawLoot(state, view, isTitleBackdrop);
      drawCameras(state, camPolys, isTitleBackdrop);
      drawCivilians(state, view, isTitleBackdrop);
      drawUnrevealedRoomShrouds(state, view, isTitleBackdrop);
      drawWalls(bp, view, "structural");
      drawDoorways(state, view);
      drawLockedDoors(state, view);
      drawCops(state, copPolys, isTitleBackdrop);
      if (!isTitleBackdrop) drawPlayer(state);
      drawStreetlights(bp, state.time, view);

      ctx.restore();

      // 2-pass lighting: multiply half-res lightmap, then subtle screen atmospheric bloom + crisp FX
      applyLightingPass(state, w, h, cam.x, cam.y, view, isTitleBackdrop, copPolys, camPolys);

      ctx.save();
      ctx.translate(tx, ty);
      drawAtmosphericBloom(state, view);
      drawFx(state);
      ctx.restore();

      // Subtle neo-noir dusk vignette (softened so it complements the night ambient)
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(5,8,14,0.36)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      if (!isTitleBackdrop) {
        drawEdgeWaypoints(state, w, h);
        drawMinimap(state, w);
      }
    }

    function resetCamera() {
      cam.initialized = false;
    }

    function screenToWorld(sx, sy) {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      return {
        x: sx - w / 2 + cam.x,
        y: sy - h / 2 + cam.y
      };
    }

    return { render, resetCamera, screenToWorld };
  }

  window.TF.createRenderer = createRenderer;
})();
