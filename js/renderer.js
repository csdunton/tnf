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
      bank: "254, 232, 165",
      hideout_rv: "255, 236, 190"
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

    function getPublicFloorRect(z, innerVaults, wt) {
      if (!innerVaults || !innerVaults.length) return { x: z.x, y: z.y, w: z.w, h: z.h };
      let left = z.x;
      let top = z.y;
      let right = z.x + z.w;
      let bottom = z.y + z.h;
      for (const v of innerVaults) {
        if (v.h > v.w * 1.15) {
          if (v.x + v.w / 2 < z.x + z.w / 2) left = Math.max(left, v.x + v.w + wt);
          else right = Math.min(right, v.x - wt);
        } else {
          if (v.y + v.h / 2 < z.y + z.h / 2) top = Math.max(top, v.y + v.h + wt);
          else bottom = Math.min(bottom, v.y - wt);
        }
      }
      return { x: left, y: top, w: Math.max(40, right - left), h: Math.max(40, bottom - top) };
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
      if (isTitleBackdrop || !state.revealedRooms || (state.blueprint && state.blueprint.isDebug)) return false;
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
      ctx.lineWidth = isHotDemand ? 3.2 : 2.2;
      drawPathFn();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.0;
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

    function drawSidewalkSlabs(x, y, w, h, view) {
      const isPerimeter = w >= 200 && h >= 200;

      ctx.fillStyle = "#141416";
      ctx.fillRect(x, y, w, h);

      const shades = ["#2b2b2e", "#2e2e31", "#28282b", "#303033", "#2c2c2f"];
      const gap = 1.5;

      function drawFlatTile(tx, ty, tw, th, row, col) {
        if (tw <= 1 || th <= 1) return;
        const hash = ((row * 73 + col * 137) ^ (row * 19)) & 255;
        const base = shades[hash % shades.length];
        const rx = tx + gap * 0.5;
        const ry = ty + gap * 0.5;
        const rw = tw - gap;
        const rh = th - gap;

        ctx.fillStyle = base;
        ctx.fillRect(rx, ry, rw, rh);

        ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
        ctx.fillRect(rx, ry, rw, 1);
        ctx.fillRect(rx, ry, 1, rh);

        ctx.fillStyle = (hash & 1) ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.14)";
        ctx.fillRect(rx + 4 + (hash % Math.max(1, Math.floor(rw - 8))), ry + 4 + ((hash >> 2) % Math.max(1, Math.floor(rh - 8))), 1.5, 1.5);
        ctx.fillRect(rx + 3 + ((hash >> 3) % Math.max(1, Math.floor(rw - 7))), ry + 3 + ((hash >> 1) % Math.max(1, Math.floor(rh - 7))), 1.5, 1.5);
      }

      if (isPerimeter) {
        const curbW = 6;
        const innerCurbW = 6;
        const bandW = 40 - curbW - innerCurbW;

        const mx = x + curbW + bandW;
        const my = y + curbW + bandW;
        const mw = w - (curbW + bandW) * 2;
        const mh = h - (curbW + bandW) * 2;
        ctx.fillStyle = "#3f3f44";
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
        ctx.lineWidth = 1;
        ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
        ctx.lineWidth = 1;
        ctx.strokeRect(mx + innerCurbW - 0.5, my + innerCurbW - 0.5, mw - innerCurbW * 2 + 1, mh - innerCurbW * 2 + 1);

        const tx0 = x + curbW;
        const ty0 = y + curbW;
        const spanW = w - curbW * 2;
        const spanH = h - curbW * 2;
        const nCols = Math.max(1, Math.round(spanW / bandW));
        const nRows = Math.max(1, Math.round(spanH / bandW));
        const cw = spanW / nCols;
        const rh = spanH / nRows;

        const cStart = view ? Math.max(0, Math.floor((view.left - tx0) / cw)) : 0;
        const cEnd = view ? Math.min(nCols - 1, Math.ceil((view.right - tx0) / cw)) : nCols - 1;
        const drawTopRow = !view || (ty0 + bandW >= view.top && ty0 <= view.bottom);
        const botY = ty0 + spanH - bandW;
        const drawBotRow = !view || (botY + bandW >= view.top && botY <= view.bottom);
        if (drawTopRow || drawBotRow) {
          for (let c = cStart; c <= cEnd; c++) {
            if (drawTopRow) drawFlatTile(tx0 + c * cw, ty0, cw, bandW, 0, c);
            if (drawBotRow) drawFlatTile(tx0 + c * cw, botY, cw, bandW, nRows - 1, c);
          }
        }

        const rStart = view ? Math.max(1, Math.floor((view.top - ty0) / rh)) : 1;
        const rEnd = view ? Math.min(nRows - 2, Math.ceil((view.bottom - ty0) / rh)) : nRows - 2;
        const drawLeftCol = !view || (tx0 + bandW >= view.left && tx0 <= view.right);
        const rightX = tx0 + spanW - bandW;
        const drawRightCol = !view || (rightX + bandW >= view.left && rightX <= view.right);
        if (drawLeftCol || drawRightCol) {
          for (let r = rStart; r <= rEnd; r++) {
            if (drawLeftCol) drawFlatTile(tx0, ty0 + r * rh, bandW, rh, r, 0);
            if (drawRightCol) drawFlatTile(rightX, ty0 + r * rh, bandW, rh, r, nCols - 1);
          }
        }

        ctx.strokeStyle = "#3f3f44";
        ctx.lineWidth = curbW;
        ctx.strokeRect(x + curbW / 2, y + curbW / 2, w - curbW, h - curbW);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + curbW - 0.5, y + curbW - 0.5, w - curbW * 2 + 1, h - curbW * 2 + 1);
      } else {
        const mulchW = 4;
        ctx.fillStyle = "#3f2e21";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "rgba(92, 66, 46, 0.55)";
        for (let mx = x + 3; mx < x + w - 2; mx += 7) {
          ctx.fillRect(mx, y + 1, 2, 1.5);
          ctx.fillRect(mx + 2, y + h - 2.5, 2, 1.5);
        }
        for (let my = y + 3; my < y + h - 2; my += 7) {
          ctx.fillRect(x + 1, my, 1.5, 2);
          ctx.fillRect(x + w - 2.5, my + 2, 1.5, 2);
        }

        const ix = x + mulchW;
        const iy = y + mulchW;
        const iw = Math.max(0, w - mulchW * 2);
        const ih = Math.max(0, h - mulchW * 2);
        ctx.fillStyle = "#1a1a1d";
        ctx.fillRect(ix, iy, iw, ih);

        ctx.save();
        ctx.beginPath();
        ctx.rect(ix, iy, iw, ih);
        ctx.clip();

        const brickShades = ["#36363a", "#3a3a3e", "#333337", "#3d3d42", "#38383c"];
        const brickW = 24;
        const brickH = 12;
        const rows = Math.ceil(ih / brickH);
        const cols = Math.ceil(iw / brickW) + 1;
        for (let row = 0; row < rows; row++) {
          const offsetX = (row % 2 === 1) ? -brickW / 2 : 0;
          for (let col = 0; col < cols; col++) {
            const bx = ix + col * brickW + offsetX;
            const by = iy + row * brickH;
            const hash = ((row * 73 + col * 137) ^ (row * 19)) & 255;
            ctx.fillStyle = brickShades[hash % brickShades.length];
            ctx.fillRect(bx + 0.75, by + 0.75, brickW - 1.5, brickH - 1.5);
            ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
            ctx.fillRect(bx + 0.75, by + 0.75, brickW - 1.5, 1);
          }
        }
        ctx.restore();
      }
    }

    function drawExteriorZones(bp, time, view) {
      for (const z of bp.zones) {
        if (z.kind === "floor" || z.kind === "extra_room" || z.kind === "vault") continue;
        if (z.kind !== "perimeter_sidewalk" && z.kind !== "road" && view && !rectInView(z.x, z.y, z.w, z.h, view)) {
          continue;
        }
        if (z.kind === "perimeter_sidewalk") {
          drawSidewalkSlabs(z.x, z.y, z.w, z.h, view);
          ctx.strokeStyle = "rgba(0, 0, 0, 0.32)";
          ctx.lineWidth = 4;
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
        } else if (z.kind === "road") {
          ctx.fillStyle = "#06080d";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          drawRoadMarkings(bp);
        } else if (z.kind === "sidewalk" || z.kind === "walkway") {
          drawSidewalkSlabs(z.x, z.y, z.w, z.h, view);
        } else if (z.kind === "alley") {
          ctx.fillStyle = "#05070b";
          ctx.fillRect(z.x, z.y, z.w, z.h);
        } else if (z.kind === "park") {
          if (z.tint === "meadow") {
            ctx.fillStyle = "#122d22";
            ctx.fillRect(z.x, z.y, z.w, z.h);
            ctx.strokeStyle = "rgba(52, 211, 153, 0.14)";
            ctx.lineWidth = 2;
            ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
          } else if (z.tint === "formal") {
            ctx.fillStyle = "#102421";
            ctx.fillRect(z.x, z.y, z.w, z.h);
            ctx.strokeStyle = "rgba(250, 204, 21, 0.11)";
            ctx.lineWidth = 2;
            ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
            ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
            ctx.lineWidth = 1;
            ctx.strokeRect(z.x + 7, z.y + 7, z.w - 14, z.h - 14);
          } else {
            ctx.fillStyle = "#152920";
            ctx.fillRect(z.x, z.y, z.w, z.h);
            ctx.strokeStyle = "rgba(74, 222, 128, 0.11)";
            ctx.lineWidth = 2;
            ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
          }
        } else if (z.kind === "pond") {
          ctx.fillStyle = "#475569";
          ctx.beginPath();
          ctx.roundRect(z.x - 5, z.y - 5, z.w + 10, z.h + 10, 24);
          ctx.fill();
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = "#0c3b52";
          ctx.beginPath();
          ctx.roundRect(z.x, z.y, z.w, z.h, 20);
          ctx.fill();
          ctx.fillStyle = "#0e4d69";
          ctx.beginPath();
          ctx.roundRect(z.x + 10, z.y + 10, z.w - 20, z.h - 20, 14);
          ctx.fill();

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(z.x + 4, z.y + 4, z.w - 8, z.h - 8, 17);
          ctx.clip();
          const ripplePhase = time * 0.9;
          ctx.strokeStyle = "rgba(186, 230, 253, 0.16)";
          ctx.lineWidth = 1.4;
          const rippleCenters = [
            [z.x + z.w * 0.22, z.y + z.h * 0.36, 0],
            [z.x + z.w * 0.78, z.y + z.h * 0.62, 1.4],
            [z.x + z.w * 0.18, z.y + z.h * 0.74, 2.2]
          ];
          rippleCenters.forEach(([rx, ry, off]) => {
            const rad = 8 + ((ripplePhase * 12 + off * 9) % 18);
            const alpha = Math.max(0, 0.2 - rad / 110);
            ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(rx, ry, rad, rad * 0.65, 0, 0, Math.PI * 2);
            ctx.stroke();
          });

          const pads = [
            { px: z.x + z.w * 0.17, py: z.y + z.h * 0.28, r: 8, flower: "#f9a8d4" },
            { px: z.x + z.w * 0.24, py: z.y + z.h * 0.72, r: 9.5, flower: null },
            { px: z.x + z.w * 0.13, py: z.y + z.h * 0.56, r: 7, flower: "#fef3c7" },
            { px: z.x + z.w * 0.82, py: z.y + z.h * 0.26, r: 9, flower: "#f9a8d4" },
            { px: z.x + z.w * 0.76, py: z.y + z.h * 0.74, r: 7.5, flower: "#fef9c3" }
          ];
          pads.forEach((pad, idx) => {
            ctx.fillStyle = "#15803d";
            ctx.beginPath();
            ctx.arc(pad.px, pad.py, pad.r, 0.35 + idx * 0.5, Math.PI * 2 - 0.15 + idx * 0.5);
            ctx.lineTo(pad.px, pad.py);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "#4ade80";
            ctx.lineWidth = 0.7;
            ctx.stroke();
            if (pad.flower) {
              ctx.fillStyle = pad.flower;
              ctx.beginPath();
              ctx.arc(pad.px + 1, pad.py - 1, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          });
          ctx.restore();
        } else if (z.kind === "wood_bridge") {
          ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
          ctx.fillRect(z.x + 5, z.y + 4, z.w, z.h);
          ctx.fillStyle = "#5c3d28";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(15, 10, 8, 0.45)";
          ctx.lineWidth = 1;
          for (let py = z.y + 10; py < z.y + z.h; py += 10) {
            ctx.beginPath();
            ctx.moveTo(z.x, py);
            ctx.lineTo(z.x + z.w, py);
            ctx.stroke();
          }
          ctx.fillStyle = "rgba(255, 237, 213, 0.06)";
          ctx.fillRect(z.x + 10, z.y, 12, z.h);
          ctx.fillRect(z.x + z.w - 22, z.y, 10, z.h);
          ctx.fillStyle = "#7c5338";
          ctx.fillRect(z.x, z.y, 6, z.h);
          ctx.fillRect(z.x + z.w - 6, z.y, 6, z.h);
          ctx.strokeStyle = "#3e2718";
          ctx.lineWidth = 1;
          ctx.strokeRect(z.x, z.y, 6, z.h);
          ctx.strokeRect(z.x + z.w - 6, z.y, 6, z.h);
          ctx.fillStyle = "#432818";
          [z.y + 2, z.y + z.h / 2 - 4, z.y + z.h - 10].forEach((py) => {
            ctx.fillRect(z.x - 1, py, 8, 8);
            ctx.fillRect(z.x + z.w - 7, py, 8, 8);
          });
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
        } else if (z.kind === "hideout_outer") {
          ctx.fillStyle = "#0e1410";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.fillStyle = "rgba(33, 55, 36, 0.28)";
          for (let ox = 24; ox < z.w; ox += 48) {
            ctx.beginPath();
            ctx.arc(ox, 42, 14, 0, Math.PI * 2);
            ctx.arc(ox + 16, z.h - 38, 16, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (z.kind === "hideout_ground") {
          const grassLevel = bp.grassLevel || 0;
          ctx.fillStyle = grassLevel >= 2 ? "#254c2b" : grassLevel === 1 ? "#244229" : "#213724";
          ctx.fillRect(z.x, z.y, z.w, z.h);

          if (grassLevel >= 2) {
            ctx.fillStyle = "rgba(86, 174, 98, 0.10)";
            for (let sy = z.y; sy < z.y + z.h; sy += 88) {
              ctx.fillRect(z.x, sy, z.w, Math.min(44, z.y + z.h - sy));
            }
          }

          const patches = bp.grassPatches || [];
          for (let i = 0; i < patches.length; i++) {
            const p = patches[i];
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot || 0);
            if (p.kind === "dirt") {
              ctx.fillStyle = p.shade ? "#382f23" : "#423729";
            } else if (p.kind === "grass_mid") {
              ctx.fillStyle = p.shade ? "#26462b" : "#2b4f31";
            } else if (p.kind === "grass_lush") {
              if (grassLevel >= 2) {
                ctx.fillStyle = p.shade ? "rgba(54, 118, 63, 0.32)" : "rgba(68, 138, 76, 0.28)";
              } else if (grassLevel === 1) {
                ctx.fillStyle = p.shade ? "#284c2e" : "#2e5633";
              } else {
                ctx.fillStyle = p.shade ? "#26432a" : "#2b492f";
              }
            } else {
              ctx.fillStyle = p.shade ? "#2b3822" : "#313f26";
            }
            ctx.beginPath();
            ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
            ctx.fill();

            if (p.kind === "dirt") {
              ctx.fillStyle = "rgba(30, 23, 16, 0.35)";
              ctx.beginPath();
              ctx.ellipse(0, 0, p.rx * 0.62, p.ry * 0.62, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            if (p.pebbles && p.pebbles.length) {
              ctx.fillStyle = "#5c5247";
              for (const peb of p.pebbles) {
                ctx.beginPath();
                ctx.arc(peb.ox, peb.oy, peb.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }

            if (p.tufts && p.tufts.length) {
              ctx.strokeStyle =
                grassLevel >= 2
                  ? "rgba(116, 198, 124, 0.45)"
                  : grassLevel === 1
                  ? "rgba(92, 152, 88, 0.52)"
                  : p.kind === "dirt"
                  ? "rgba(74, 108, 62, 0.55)"
                  : "rgba(82, 128, 76, 0.5)";
              ctx.lineWidth = grassLevel >= 1 ? 1.35 : 1.2;
              ctx.lineCap = "round";
              for (const tuft of p.tufts) {
                ctx.beginPath();
                ctx.moveTo(tuft.ox, tuft.oy);
                ctx.lineTo(tuft.ox - 2.5, tuft.oy - tuft.h);
                ctx.moveTo(tuft.ox, tuft.oy);
                ctx.lineTo(tuft.ox + 2.2, tuft.oy - tuft.h * 0.85);
                ctx.stroke();
              }
            }

            if (grassLevel >= 2 && p.flowers && p.flowers.length) {
              for (const fl of p.flowers) {
                ctx.fillStyle = fl.color;
                ctx.beginPath();
                ctx.arc(fl.ox, fl.oy, 1.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }

          ctx.strokeStyle = "rgba(10, 14, 11, 0.38)";
          ctx.lineWidth = 10;
          ctx.strokeRect(z.x + 5, z.y + 5, z.w - 10, z.h - 10);
        } else if (z.kind === "luxury_pad") {
          ctx.fillStyle = "#252a33";
          ctx.beginPath();
          ctx.roundRect(z.x, z.y, z.w, z.h, 12);
          ctx.fill();
          // Architectural brushed-concrete slab seams
          ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
          ctx.lineWidth = 1;
          for (let gx = z.x + 46; gx < z.x + z.w; gx += 46) {
            ctx.beginPath();
            ctx.moveTo(gx, z.y + 4);
            ctx.lineTo(gx, z.y + z.h - 4);
            ctx.stroke();
          }
          for (let gy = z.y + 44; gy < z.y + z.h; gy += 44) {
            ctx.beginPath();
            ctx.moveTo(z.x + 4, gy);
            ctx.lineTo(z.x + z.w - 4, gy);
            ctx.stroke();
          }
          ctx.strokeStyle = "rgba(203, 213, 225, 0.32)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2, 12);
          ctx.stroke();
          // Gold corner accent brackets
          ctx.strokeStyle = "rgba(245, 185, 66, 0.72)";
          ctx.lineWidth = 2.5;
          const b = 16;
          ctx.beginPath();
          ctx.moveTo(z.x + 6, z.y + b); ctx.lineTo(z.x + 6, z.y + 6); ctx.lineTo(z.x + b, z.y + 6);
          ctx.moveTo(z.x + z.w - b, z.y + 6); ctx.lineTo(z.x + z.w - 6, z.y + 6); ctx.lineTo(z.x + z.w - 6, z.y + b);
          ctx.moveTo(z.x + 6, z.y + z.h - b); ctx.lineTo(z.x + 6, z.y + z.h - 6); ctx.lineTo(z.x + b, z.y + z.h - 6);
          ctx.moveTo(z.x + z.w - b, z.y + z.h - 6); ctx.lineTo(z.x + z.w - 6, z.y + z.h - 6); ctx.lineTo(z.x + z.w - 6, z.y + z.h - b);
          ctx.stroke();
        } else if (z.kind === "gravel_pad") {
          ctx.fillStyle = "#2f2b26";
          ctx.beginPath();
          ctx.roundRect(z.x, z.y, z.w, z.h, 12);
          ctx.fill();
          ctx.strokeStyle = "rgba(148, 134, 116, 0.22)";
          ctx.lineWidth = 2;
          ctx.stroke();
          for (let gx = z.x + 12; gx < z.x + z.w - 10; gx += 18) {
            for (let gy = z.y + 12; gy < z.y + z.h - 10; gy += 16) {
              const hash = ((gx * 37 + gy * 17) & 7);
              ctx.fillStyle = hash < 3 ? "rgba(168, 156, 140, 0.2)" : "rgba(20, 17, 14, 0.28)";
              ctx.fillRect(gx + (hash % 5) - 2, gy + ((hash * 3) % 5) - 2, 2.2, 1.8);
            }
          }
        } else if (z.kind === "hideout_path" || z.kind === "dirt_path") {
          const pStyle = z.style || bp.pathStyle || "dirt";
          if (pStyle === "stone") {
            const palette = ["#6d7379", "#7b8187", "#62686e", "#878d93"];
            ctx.save();
            ctx.fillStyle = "#383d42";
            if (z.orientation === "pad") {
              ctx.beginPath();
              ctx.roundRect(z.x, z.y, z.w, z.h, 8);
              ctx.fill();
              ctx.clip();
            } else {
              ctx.fillRect(z.x, z.y, z.w, z.h);
              ctx.beginPath();
              ctx.rect(z.x, z.y, z.w, z.h);
              ctx.clip();
            }
            const slabH = 18;
            let row = 0;
            for (let sy = z.y + 2; sy < z.y + z.h; sy += slabH) {
              const offset = (row % 2) * 14;
              const slabW = 28;
              for (let sx = z.x - offset + 2; sx < z.x + z.w; sx += slabW) {
                const hash = Math.abs((Math.round(sx) * 31 + Math.round(sy) * 17 + row * 13) % palette.length);
                const wSlab = slabW - 3;
                const hSlab = slabH - 3;
                ctx.fillStyle = palette[hash];
                ctx.beginPath();
                ctx.roundRect(sx, sy, wSlab, hSlab, 3);
                ctx.fill();
                ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
                ctx.fillRect(sx + 2, sy + 1, wSlab - 4, 2);
                ctx.strokeStyle = "rgba(20, 24, 28, 0.42)";
                ctx.lineWidth = 1;
                ctx.stroke();
              }
              row++;
            }
            if (z.orientation !== "pad") {
              ctx.fillStyle = "rgba(62, 108, 60, 0.35)";
              for (let my = z.y + 12; my < z.y + z.h - 10; my += 26) {
                ctx.beginPath();
                ctx.arc(z.x + 2, my, 2.5, 0, Math.PI * 2);
                ctx.arc(z.x + z.w - 2, my + 12, 2.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
            ctx.strokeStyle = "rgba(24, 28, 32, 0.55)";
            ctx.lineWidth = 1.5;
            if (z.orientation === "pad") {
              ctx.beginPath();
              ctx.roundRect(z.x + 0.5, z.y + 0.5, z.w - 1, z.h - 1, 8);
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.moveTo(z.x + 1, z.y);
              ctx.lineTo(z.x + 1, z.y + z.h);
              ctx.moveTo(z.x + z.w - 1, z.y);
              ctx.lineTo(z.x + z.w - 1, z.y + z.h);
              ctx.stroke();
            }
          } else if (pStyle === "paved") {
            if (z.orientation === "pad") {
              ctx.fillStyle = "#94a3b8";
              ctx.beginPath();
              ctx.roundRect(z.x, z.y, z.w, z.h, 8);
              ctx.fill();
              ctx.fillStyle = "#262c35";
              ctx.beginPath();
              ctx.roundRect(z.x + 5, z.y + 5, z.w - 10, z.h - 10, 5);
              ctx.fill();
              ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
              for (let px = z.x + 10; px < z.x + z.w - 10; px += 12) {
                for (let py = z.y + 10; py < z.y + z.h - 10; py += 10) {
                  if (((px * 7 + py * 13) & 3) === 0) ctx.fillRect(px, py, 2, 2);
                }
              }
            } else {
              ctx.fillStyle = "#94a3b8";
              ctx.fillRect(z.x, z.y, z.w, z.h);
              ctx.fillStyle = "#262c35";
              ctx.fillRect(z.x + 6, z.y, z.w - 12, z.h);
              ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
              ctx.fillRect(z.x + 8, z.y, 4, z.h);
              ctx.fillRect(z.x + z.w - 12, z.y, 4, z.h);
              for (let py = z.y + 8; py < z.y + z.h - 6; py += 14) {
                const span = Math.max(24, z.w - 28);
                const h1 = ((py * 17) % span) - span / 2;
                const h2 = ((py * 29) % span) - span / 2;
                ctx.fillStyle = "rgba(226, 232, 240, 0.10)";
                ctx.fillRect(z.x + z.w / 2 + h1, py, 1.8, 1.8);
                ctx.fillStyle = "rgba(10, 12, 16, 0.32)";
                ctx.fillRect(z.x + z.w / 2 + h2, py + 6, 1.8, 1.8);
              }
              // Curb expansion seams
              ctx.strokeStyle = "rgba(51, 65, 85, 0.65)";
              ctx.lineWidth = 1;
              for (let cy = z.y + 28; cy < z.y + z.h; cy += 28) {
                ctx.beginPath();
                ctx.moveTo(z.x, cy);
                ctx.lineTo(z.x + 6, cy);
                ctx.moveTo(z.x + z.w - 6, cy);
                ctx.lineTo(z.x + z.w, cy);
                ctx.stroke();
              }
            }
          } else if (z.orientation === "pad") {
            ctx.fillStyle = "#463b2e";
            ctx.beginPath();
            ctx.roundRect(z.x, z.y, z.w, z.h, 10);
            ctx.fill();
            ctx.fillStyle = "#574a3a";
            ctx.beginPath();
            ctx.roundRect(z.x + 8, z.y + 6, z.w - 16, z.h - 12, 8);
            ctx.fill();
          } else {
            ctx.fillStyle = "#463b2e";
            ctx.fillRect(z.x, z.y, z.w, z.h);
            ctx.fillStyle = "#574a3a";
            ctx.fillRect(z.x + 12, z.y, z.w - 24, z.h);
            for (let py = z.y + 10; py < z.y + z.h - 8; py += 16) {
              const span = Math.max(24, z.w - 36);
              const h1 = ((py * 13) % span) - span / 2;
              const h2 = ((py * 29) % span) - span / 2;
              ctx.fillStyle = "rgba(186, 172, 150, 0.22)";
              ctx.fillRect(z.x + z.w / 2 + h1, py, 2.5, 2);
              ctx.fillStyle = "rgba(32, 26, 20, 0.3)";
              ctx.fillRect(z.x + z.w / 2 + h2, py + 7, 2.2, 1.8);
            }
            ctx.strokeStyle = "rgba(28, 23, 17, 0.38)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(z.x + 1, z.y);
            ctx.lineTo(z.x + 1, z.y + z.h);
            ctx.moveTo(z.x + z.w - 1, z.y);
            ctx.lineTo(z.x + z.w - 1, z.y + z.h);
            ctx.stroke();
          }
        } else if (z.kind === "leave_to_rob") {
          const pulse = 0.16 + Math.sin(time * 4) * 0.06;
          ctx.fillStyle = `rgba(245, 185, 66, ${pulse.toFixed(3)})`;
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 7]);
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
          ctx.setLineDash([]);

          const bob = Math.sin(time * 4.5) * 3;
          ctx.fillStyle = "#fde68a";
          ctx.font = "800 11px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("▲  ▲", z.x + z.w / 2, z.y + 22 + bob);
          ctx.font = "800 11.5px Segoe UI, sans-serif";
          ctx.fillText("LEAVE TO ROB", z.x + z.w / 2, z.y + z.h / 2 + 6);
          ctx.font = "700 8.5px Segoe UI, sans-serif";
          ctx.fillStyle = "#f5b942";
          ctx.fillText("START HEIST", z.x + z.w / 2, z.y + z.h / 2 + 20);
        }
      }

      if (bp.isDebug && bp.debugRowLabels && bp.debugRowLabels.length) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const lbl of bp.debugRowLabels) {
          if (view && !rectInView(lbl.x - 80, lbl.y - 30, 160, 60, view)) continue;
          const bw = 132;
          const bh = 42;
          ctx.fillStyle = "rgba(8, 13, 24, 0.88)";
          ctx.beginPath();
          ctx.roundRect(lbl.x - bw / 2, lbl.y - bh / 2, bw, bh, 7);
          ctx.fill();
          ctx.strokeStyle = "rgba(56, 189, 248, 0.62)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = "#e0f2fe";
          ctx.font = "800 9.5px Segoe UI, sans-serif";
          ctx.fillText(lbl.title, lbl.x, lbl.y - 7);
          ctx.fillStyle = "#38bdf8";
          ctx.font = "700 7.5px Segoe UI, sans-serif";
          ctx.fillText(lbl.sub, lbl.x, lbl.y + 8);
        }
        ctx.restore();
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
        },
        rv: {
          base: "#463a2e",
          inner: "rgba(255, 244, 214, 0.28)",
          mid: "rgba(251, 191, 36, 0.10)"
        },
        luxury_rv: {
          base: "#3a291f",
          inner: "rgba(255, 244, 214, 0.30)",
          mid: "rgba(245, 185, 66, 0.12)"
        },
        tent: {
          base: "#2f3c33",
          inner: "rgba(255, 244, 214, 0.18)",
          mid: "rgba(251, 191, 36, 0.06)"
        },
        shed: {
          base: "#433628",
          inner: "rgba(255, 240, 210, 0.22)",
          mid: "rgba(217, 160, 72, 0.08)"
        },
        metal_shed: {
          base: "#2a323d",
          inner: "rgba(224, 242, 254, 0.24)",
          mid: "rgba(56, 189, 248, 0.08)"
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
          if (z.theme === "rv") {
            ctx.strokeStyle = "rgba(20, 14, 8, 0.34)";
            ctx.lineWidth = 1;
            for (let ty = z.y + 14; ty < z.y + z.h; ty += 14) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
            ctx.strokeStyle = "rgba(255, 232, 196, 0.06)";
            for (let ty = z.y + 15; ty < z.y + z.h; ty += 14) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
          } else if (z.theme === "luxury_rv") {
            ctx.strokeStyle = "rgba(16, 10, 6, 0.36)";
            ctx.lineWidth = 1;
            for (let ty = z.y + 14; ty < z.y + z.h; ty += 14) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
            ctx.strokeStyle = "rgba(251, 191, 36, 0.06)";
            for (let ty = z.y + 15; ty < z.y + z.h; ty += 14) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
            // Plush cream-and-gold area rug in the center lounge
            const rx = z.x + 152;
            const ry = z.y + 42;
            const rw = 118;
            const rh = 74;
            ctx.fillStyle = "rgba(241, 231, 208, 0.22)";
            ctx.beginPath();
            ctx.roundRect(rx, ry, rw, rh, 6);
            ctx.fill();
            ctx.strokeStyle = "rgba(245, 185, 66, 0.45)";
            ctx.lineWidth = 2;
            ctx.strokeRect(rx + 4, ry + 4, rw - 8, rh - 8);
            ctx.strokeStyle = "rgba(245, 185, 66, 0.22)";
            ctx.lineWidth = 1;
            ctx.strokeRect(rx + 10, ry + 10, rw - 20, rh - 20);
          } else if (z.theme === "tent") {
            ctx.strokeStyle = "rgba(15, 23, 18, 0.28)";
            ctx.lineWidth = 1;
            for (let tx = z.x + 20; tx < z.x + z.w; tx += 20) {
              ctx.beginPath();
              ctx.moveTo(tx, z.y);
              ctx.lineTo(tx, z.y + z.h);
              ctx.stroke();
            }
            for (let ty = z.y + 20; ty < z.y + z.h; ty += 20) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
          } else if (z.theme === "shed") {
            ctx.strokeStyle = "rgba(22, 15, 8, 0.34)";
            ctx.lineWidth = 1;
            for (let ty = z.y + 16; ty < z.y + z.h; ty += 16) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
            ctx.strokeStyle = "rgba(255, 224, 180, 0.06)";
            for (let ty = z.y + 17; ty < z.y + z.h; ty += 16) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
          } else if (z.theme === "metal_shed") {
            ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
            ctx.lineWidth = 1;
            for (let tx = z.x + 24; tx < z.x + z.w; tx += 24) {
              ctx.beginPath();
              ctx.moveTo(tx, z.y);
              ctx.lineTo(tx, z.y + z.h);
              ctx.stroke();
            }
            for (let ty = z.y + 24; ty < z.y + z.h; ty += 24) {
              ctx.beginPath();
              ctx.moveTo(z.x, ty);
              ctx.lineTo(z.x + z.w, ty);
              ctx.stroke();
            }
            ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
            ctx.lineWidth = 2;
            ctx.strokeRect(z.x + 3, z.y + 3, z.w - 6, z.h - 6);
          } else {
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
          }

          if (z.w > 600) {
            const innerExtra = extraRooms.find(
              (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
            );
            const westW = innerExtra ? Math.max(80, innerExtra.x - wt - z.x) : z.w * 0.36;
            const westVault = vaults.find(
              (v) => v.x >= z.x && v.x < z.x + westW && v.y >= z.y && v.y < z.y + z.h
            );
            const wy = westVault ? z.y + 118 : z.y;
            const wh = westVault ? z.h - 118 : z.h;
            const ex = innerExtra ? innerExtra.x + innerExtra.w + wt : z.x + z.w * 0.6;
            const ey = z.y + 118;
            const ew = z.x + z.w - ex;
            const eh = z.h - 118;
            drawCeilingLightPool(
              { x: z.x, y: wy, w: westW, h: wh },
              [{ cx: z.x + westW / 2, cy: wy + wh * 0.52, r: 225 }],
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
            const innerExtra = extraRooms.find(
              (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
            );
            const nh = innerExtra ? Math.max(80, innerExtra.y - wt - (z.y + 118)) : z.h * 0.28;
            const sy = innerExtra ? innerExtra.y + innerExtra.h + wt : z.y + z.h * 0.6;
            const southVault = vaults.find(
              (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= sy && v.y < z.y + z.h
            );
            const sh = southVault ? Math.max(60, southVault.y - wt - sy) : z.y + z.h - sy;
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
            const innerVaults = vaults.filter(
              (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= z.y && v.y < z.y + z.h
            );
            const pub = getPublicFloorRect(z, innerVaults, wt);
            drawCeilingLightPool(
              pub,
              [{ cx: pub.x + pub.w / 2, cy: pub.y + pub.h * 0.5, r: Math.max(pub.w, pub.h) * 0.64 }],
              theme.inner,
              theme.mid,
              0.28
            );
          }
        } else if (z.kind === "extra_room") {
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
              : z.h > 220
              ? [
                  { cx: z.x + z.w / 2, cy: z.y + z.h * 0.32, r: 120 },
                  { cx: z.x + z.w / 2, cy: z.y + z.h * 0.68, r: 120 }
                ]
              : [{ cx: z.x + z.w / 2, cy: z.y + z.h / 2, r: Math.max(z.w, z.h) * 0.65 }];
          drawCeilingLightPool(z, lights, "rgba(254, 243, 199, 0.22)", "rgba(245, 158, 11, 0.07)", 0.26);
        }
      }
    }

    function drawUnrevealedRoomShrouds(state, view, isTitleBackdrop) {
      if (isTitleBackdrop || (state.blueprint && state.blueprint.isDebug)) return;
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
      const matchesPass = (w) => {
        if (!pass) return true;
        const isInteriorItem =
          w.kind === "counter" ||
          (w.kind === "pillar" && isPointInsideIndoorBuilding(bp, w.x + w.w / 2, w.y + w.h / 2));
        return wantInterior ? isInteriorItem : !isInteriorItem;
      };

      if (!wantInterior) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
        for (const w of bp.walls) {
          if (w.kind === "counter" || w.kind === "window" || w.kind === "water") continue;
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          ctx.fillRect(w.x + 5, w.y + 7, w.w, w.h);
        }

        ctx.fillStyle = "#4b5568";
        for (const w of bp.walls) {
          if (w.kind !== "building") continue;
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          ctx.fillRect(w.x, w.y, w.w, w.h);
        }
        ctx.fillStyle = "#64748b";
        for (const w of bp.walls) {
          if (w.kind !== "building" || w.w < w.h) continue;
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          let hx = w.x;
          let hw = w.w;
          for (const vw of bp.walls) {
            if (vw.kind !== "building" || vw.w >= vw.h) continue;
            if (Math.abs((vw.y + vw.h) - w.y) <= 1) {
              if (vw.x <= hx + 1 && vw.x + vw.w > hx) {
                const cut = (vw.x + vw.w) - hx;
                hx += cut;
                hw -= cut;
              } else if (vw.x < hx + hw && vw.x + vw.w >= hx + hw - 1) {
                hw = vw.x - hx;
              }
            }
          }
          if (hw > 0) ctx.fillRect(hx, w.y, hw, Math.min(4, w.h));
        }

        const isTreeTrunkBox = (w) => {
          if (w.kind !== "hedge" || Math.abs(w.w - w.h) > 4 || w.w > 46) return false;
          const wx = w.x + w.w / 2;
          const wy = w.y + w.h / 2;
          for (const pr of bp.props) {
            if (pr.kind === "tree" && Math.hypot(pr.x - wx, pr.y - wy) <= pr.r * 0.5) {
              return true;
            }
          }
          return false;
        };
        const hedges = bp.walls.filter((w) => w.kind === "hedge" && !isTreeTrunkBox(w));
        ctx.fillStyle = "#2d704e";
        for (const w of hedges) {
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          ctx.fillRect(w.x, w.y, w.w, w.h);
        }
        ctx.fillStyle = "#1c4d35";
        for (const w of hedges) {
          if (!matchesPass(w)) continue;
          if (view && !rectInView(w.x, w.y, w.w + 8, w.h + 10, view)) continue;
          if (w.w <= 4 || w.h <= 4) continue;
          let padL = 2, padR = 2, padT = 2, padB = 2;
          for (const o of hedges) {
            if (o === w) continue;
            if (Math.abs((o.y + o.h) - w.y) <= 1 && o.x < w.x + w.w && o.x + o.w > w.x) padT = 0;
            if (Math.abs((w.y + w.h) - o.y) <= 1 && o.x < w.x + w.w && o.x + o.w > w.x) padB = 0;
            if (Math.abs((o.x + o.w) - w.x) <= 1 && o.y < w.y + w.h && o.y + o.h > w.y) padL = 0;
            if (Math.abs((w.x + w.w) - o.x) <= 1 && o.y < w.y + w.h && o.y + o.h > w.y) padR = 0;
          }
          ctx.fillRect(w.x + padL, w.y + padT, w.w - padL - padR, w.h - padT - padB);
        }
      }

      for (const w of bp.walls) {
        if (w.kind === "vehicle" || w.kind === "water") continue;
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
          continue;
        } else if (w.kind === "window") {
          const isH = w.orientation !== "v";
          if (w.broken) {
            const stub = 5;
            if (isH) {
              ctx.fillStyle = "rgba(71, 85, 105, 0.55)";
              ctx.fillRect(w.x, w.y, w.w, 1.5);
              ctx.fillRect(w.x, w.y + w.h - 1.5, w.w, 1.5);
              ctx.fillStyle = "#1e293b";
              ctx.fillRect(w.x, w.y, stub, w.h);
              ctx.fillRect(w.x + w.w - stub, w.y, stub, w.h);
              ctx.fillStyle = "#475569";
              ctx.fillRect(w.x, w.y, stub, 2.5);
              ctx.fillRect(w.x, w.y + w.h - 2.5, stub, 2.5);
              ctx.fillRect(w.x + w.w - stub, w.y, stub, 2.5);
              ctx.fillRect(w.x + w.w - stub, w.y + w.h - 2.5, stub, 2.5);
              const teeth = [
                { y0: w.y + 2, y1: w.y + 6.5, len: 6 },
                { y0: w.y + w.h * 0.35, y1: w.y + w.h * 0.65, len: 4.5 },
                { y0: w.y + w.h - 6.5, y1: w.y + w.h - 2, len: 7 }
              ];
              ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
              ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
              ctx.lineWidth = 0.8;
              for (const t of teeth) {
                const lx = w.x + stub;
                const ym = (t.y0 + t.y1) / 2;
                ctx.beginPath();
                ctx.moveTo(lx, t.y0);
                ctx.lineTo(lx + t.len, ym);
                ctx.lineTo(lx, t.y1);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                const rx = w.x + w.w - stub;
                ctx.beginPath();
                ctx.moveTo(rx, t.y0);
                ctx.lineTo(rx - t.len * 0.9, ym);
                ctx.lineTo(rx, t.y1);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
            } else {
              ctx.fillStyle = "rgba(71, 85, 105, 0.55)";
              ctx.fillRect(w.x, w.y, 1.5, w.h);
              ctx.fillRect(w.x + w.w - 1.5, w.y, 1.5, w.h);
              ctx.fillStyle = "#1e293b";
              ctx.fillRect(w.x, w.y, w.w, stub);
              ctx.fillRect(w.x, w.y + w.h - stub, w.w, stub);
              ctx.fillStyle = "#475569";
              ctx.fillRect(w.x, w.y, 2.5, stub);
              ctx.fillRect(w.x + w.w - 2.5, w.y, 2.5, stub);
              ctx.fillRect(w.x, w.y + w.h - stub, 2.5, stub);
              ctx.fillRect(w.x + w.w - 2.5, w.y + w.h - stub, 2.5, stub);
              const teeth = [
                { x0: w.x + 2, x1: w.x + 6.5, len: 6 },
                { x0: w.x + w.w * 0.35, x1: w.x + w.w * 0.65, len: 4.5 },
                { x0: w.x + w.w - 6.5, x1: w.x + w.w - 2, len: 7 }
              ];
              ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
              ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
              ctx.lineWidth = 0.8;
              for (const t of teeth) {
                const ty = w.y + stub;
                const xm = (t.x0 + t.x1) / 2;
                ctx.beginPath();
                ctx.moveTo(t.x0, ty);
                ctx.lineTo(xm, ty + t.len);
                ctx.lineTo(t.x1, ty);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                const by = w.y + w.h - stub;
                ctx.beginPath();
                ctx.moveTo(t.x0, by);
                ctx.lineTo(xm, by - t.len * 0.9);
                ctx.lineTo(t.x1, by);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
            }
          } else {
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.fillStyle = "#475569";
            if (isH) {
              ctx.fillRect(w.x, w.y, w.w, 3);
              ctx.fillRect(w.x, w.y + w.h - 3, w.w, 3);
              ctx.fillStyle = "rgba(125, 211, 252, 0.34)";
              ctx.fillRect(w.x + 2, w.y + 4, w.w - 4, w.h - 8);
              ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
              ctx.fillRect(w.x + 4, w.y + 5.5, w.w - 8, 1.8);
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
          }
        } else if (w.kind === "counter") {
          ctx.fillStyle = "#6b4f3a";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
        } else if (w.kind === "hedge") {
          continue;
        } else if (w.kind === "yard_fence") {
          const isH = w.orientation ? w.orientation === "h" : w.w >= w.h;
          ctx.fillStyle = "#2e3946";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.36)";
          ctx.lineWidth = 1;
          if (isH) {
            ctx.fillStyle = "#94a3b8";
            ctx.fillRect(w.x, w.y + w.h / 2 - 1.5, w.w, 3);
            ctx.beginPath();
            for (let mx = w.x + 6; mx < w.x + w.w - 4; mx += 10) {
              ctx.moveTo(mx - 3, w.y + 1);
              ctx.lineTo(mx + 3, w.y + w.h - 1);
              ctx.moveTo(mx + 3, w.y + 1);
              ctx.lineTo(mx - 3, w.y + w.h - 1);
            }
            ctx.stroke();
            for (let px = w.x; px <= w.x + w.w; px += 44) {
              const ex = Math.min(px, w.x + w.w - 4);
              ctx.fillStyle = "#334155";
              ctx.fillRect(ex - 2, w.y - 2, 8, w.h + 4);
              ctx.fillStyle = "#64748b";
              ctx.fillRect(ex - 0.5, w.y - 0.5, 5, w.h + 1);
            }
            ctx.fillStyle = "#334155";
            ctx.fillRect(w.x + w.w - 6, w.y - 2, 8, w.h + 4);
            ctx.fillStyle = "#64748b";
            ctx.fillRect(w.x + w.w - 4.5, w.y - 0.5, 5, w.h + 1);
          } else {
            ctx.fillStyle = "#94a3b8";
            ctx.fillRect(w.x + w.w / 2 - 1.5, w.y, 3, w.h);
            ctx.beginPath();
            for (let my = w.y + 6; my < w.y + w.h - 4; my += 10) {
              ctx.moveTo(w.x + 1, my - 3);
              ctx.lineTo(w.x + w.w - 1, my + 3);
              ctx.moveTo(w.x + w.w - 1, my - 3);
              ctx.lineTo(w.x + 1, my + 3);
            }
            ctx.stroke();
            for (let py = w.y; py <= w.y + w.h; py += 44) {
              const ey = Math.min(py, w.y + w.h - 4);
              ctx.fillStyle = "#334155";
              ctx.fillRect(w.x - 2, ey - 2, w.w + 4, 8);
              ctx.fillStyle = "#64748b";
              ctx.fillRect(w.x - 0.5, ey - 0.5, w.w + 1, 5);
            }
            ctx.fillStyle = "#334155";
            ctx.fillRect(w.x - 2, w.y + w.h - 6, w.w + 4, 8);
            ctx.fillStyle = "#64748b";
            ctx.fillRect(w.x - 0.5, w.y + w.h - 4.5, w.w + 1, 5);
          }
        } else if (w.kind === "rv_luxury_wall") {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(w.x, w.y, w.w, Math.min(3, w.h));
          ctx.fillStyle = "#f5b942";
          if (w.w >= w.h) {
            ctx.fillRect(w.x, w.y + Math.floor(w.h / 2) - 1, w.w, 2.5);
          } else {
            ctx.fillRect(w.x + Math.floor(w.w / 2) - 1, w.y, 2.5, w.h);
          }
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        } else if (w.kind === "rv_wall") {
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#e2e8f0";
          ctx.fillRect(w.x, w.y, w.w, Math.min(4, w.h));
          ctx.fillStyle = "#d97706";
          if (w.w >= w.h) {
            ctx.fillRect(w.x, w.y + Math.floor(w.h / 2) - 1, w.w, 2.5);
          } else {
            ctx.fillRect(w.x + Math.floor(w.w / 2) - 1, w.y, 2.5, w.h);
          }
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        } else if (w.kind === "tent_wall") {
          ctx.fillStyle = "#78866b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#5a684e";
          if (w.w >= w.h) {
            ctx.fillRect(w.x, w.y, w.w, Math.min(3, w.h));
          } else {
            ctx.fillRect(w.x, w.y, Math.min(3, w.w), w.h);
          }
          ctx.strokeStyle = "#3b4634";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        } else if (w.kind === "shed_wall") {
          ctx.fillStyle = "#6e5038";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#8c6747";
          if (w.w >= w.h) {
            ctx.fillRect(w.x, w.y, w.w, Math.min(3, w.h));
          } else {
            ctx.fillRect(w.x, w.y, Math.min(3, w.w), w.h);
          }
          ctx.strokeStyle = "#362417";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        } else if (w.kind === "shed_metal_wall") {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#cbd5e1";
          if (w.w >= w.h) {
            ctx.fillRect(w.x, w.y, w.w, Math.min(3, w.h));
            ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
            ctx.lineWidth = 1;
            for (let rx = w.x + 10; rx < w.x + w.w; rx += 10) {
              ctx.beginPath();
              ctx.moveTo(rx, w.y + 1);
              ctx.lineTo(rx, w.y + w.h - 1);
              ctx.stroke();
            }
          } else {
            ctx.fillRect(w.x, w.y, Math.min(3, w.w), w.h);
            ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
            ctx.lineWidth = 1;
            for (let ry = w.y + 10; ry < w.y + w.h; ry += 10) {
              ctx.beginPath();
              ctx.moveTo(w.x + 1, ry);
              ctx.lineTo(w.x + w.w - 1, ry);
              ctx.stroke();
            }
          }
          ctx.strokeStyle = "#1e293b";
          ctx.lineWidth = 1;
          ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        } else {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(w.x, w.y, w.w, w.h);
        }
      }
    }

    function drawProps(bp, time, view) {
      for (const pr of bp.props) {
        if (view) {
          if (pr.kind === "tree" || pr.kind === "fountain" || pr.kind === "bollard" || pr.kind === "statue" || pr.kind === "park_lamp" || pr.kind === "gate_lamp" || pr.kind === "path_lamp" || pr.kind === "rv_porch_light" || pr.kind === "tent_lantern") {
            if (!circleInView(pr.x, pr.y, (pr.r || 20) + 16, view)) continue;
          } else if (pr.kind === "desk" || pr.kind === "van" || pr.kind === "bench" || pr.kind === "flowerbed" || pr.kind === "rv_exterior" || pr.kind === "rv_computer" || pr.kind === "rv_kitchen" || pr.kind === "rv_bunk" || pr.kind === "rv_safe" || pr.kind === "rv_closet" || pr.kind === "rv_cab" || pr.kind === "rv_luxury_exterior" || pr.kind === "rv_luxury_computer" || pr.kind === "rv_luxury_kitchen" || pr.kind === "rv_luxury_bed" || pr.kind === "rv_luxury_lounge" || pr.kind === "rv_luxury_safe" || pr.kind === "rv_luxury_cab" || pr.kind === "tent_exterior" || pr.kind === "tent_sleeping_bag" || pr.kind === "tent_laptop" || pr.kind === "shed_exterior" || pr.kind === "shed_metal_exterior" || pr.kind === "shed_couch") {
            if (!rectInView(pr.x - 20, pr.y - 24, pr.w + 40, pr.h + 48, view)) continue;
          }
        }
        if (pr.kind === "tree") {
          const r = pr.r;
          const seed = Math.round(pr.x * 13 + pr.y * 7);
          const palettes = {
            willow: { dark: "#164438", mid: "#256653", light: "#3f8e75", hi: "#6ab89b" },
            autumn: { dark: "#692812", mid: "#9e4118", light: "#cf691c", hi: "#eab308" },
            oak:    { dark: "#183f2b", mid: "#235a3c", light: "#2f744e", hi: "#4a9969" }
          };
          const pal = palettes[pr.style] || palettes.oak;

          ctx.fillStyle = "rgba(0, 0, 0, 0.30)";
          ctx.beginPath();
          ctx.arc(pr.x + 5, pr.y + 6, r * 0.96, 0, Math.PI * 2);
          ctx.fill();

          const lobes = pr.style === "willow" ? 9 : 7;
          ctx.fillStyle = pal.dark;
          ctx.beginPath();
          for (let i = 0; i < lobes; i++) {
            const a = (i / lobes) * Math.PI * 2 + (seed % 10) * 0.1;
            const lr = r * (0.42 + ((seed + i * 17) % 10) * 0.012);
            const dist = r * 0.56;
            const lx = pr.x + Math.cos(a) * dist;
            const ly = pr.y + Math.sin(a) * dist;
            ctx.moveTo(lx + lr, ly);
            ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          }
          ctx.fill();

          ctx.fillStyle = pal.mid;
          ctx.beginPath();
          for (let i = 0; i < lobes; i++) {
            const a = (i / lobes) * Math.PI * 2 + (seed % 10) * 0.1 + 0.25;
            const lr = r * 0.38;
            const dist = r * 0.42;
            const lx = pr.x - 2 + Math.cos(a) * dist;
            const ly = pr.y - 2 + Math.sin(a) * dist;
            ctx.moveTo(lx + lr, ly);
            ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          }
          ctx.arc(pr.x - 1, pr.y - 1, r * 0.56, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pal.light;
          ctx.beginPath();
          ctx.arc(pr.x - r * 0.22, pr.y - r * 0.22, r * 0.44, 0, Math.PI * 2);
          ctx.arc(pr.x + r * 0.14, pr.y - r * 0.28, r * 0.28, 0, Math.PI * 2);
          ctx.arc(pr.x - r * 0.30, pr.y + r * 0.12, r * 0.26, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pal.hi;
          ctx.beginPath();
          ctx.arc(pr.x - r * 0.28, pr.y - r * 0.30, r * 0.18, 0, Math.PI * 2);
          ctx.arc(pr.x - r * 0.08, pr.y - r * 0.38, r * 0.12, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "bench") {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(pr.x + 2, pr.y + 3, pr.w, pr.h);
          ctx.fillStyle = "#7c4d2b";
          ctx.fillRect(pr.x + 2, pr.y, pr.w - 4, pr.h);
          ctx.strokeStyle = "#452815";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pr.x + 2, pr.y + pr.h * 0.36);
          ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.36);
          ctx.moveTo(pr.x + 2, pr.y + pr.h * 0.68);
          ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.68);
          ctx.stroke();
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x, pr.y - 1, 3.5, pr.h + 2);
          ctx.fillRect(pr.x + pr.w - 3.5, pr.y - 1, 3.5, pr.h + 2);
        } else if (pr.kind === "flowerbed") {
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(pr.x + 2, pr.y + 2, pr.w, pr.h);
          ctx.fillStyle = "#64748b";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 3);
          ctx.fill();
          ctx.fillStyle = "#1f2421";
          ctx.fillRect(pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6);
          ctx.fillStyle = "#166534";
          const cols = Math.max(3, Math.floor((pr.w - 8) / 8));
          for (let i = 0; i < cols; i++) {
            const fx = pr.x + 7 + (i * (pr.w - 14)) / Math.max(1, cols - 1);
            const fy = pr.y + pr.h / 2 + (i % 2 === 0 ? -2 : 2);
            ctx.beginPath();
            ctx.arc(fx, fy, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
          const colors = pr.palette === "royal"
            ? ["#dc2626", "#f59e0b", "#ef4444", "#fde047"]
            : ["#f472b6", "#c084fc", "#fef3c7", "#fb7185"];
          for (let i = 0; i < cols; i++) {
            const fx = pr.x + 7 + (i * (pr.w - 14)) / Math.max(1, cols - 1);
            const fy = pr.y + pr.h / 2 + (i % 2 === 0 ? -1.5 : 1.5);
            ctx.fillStyle = colors[i % colors.length];
            ctx.beginPath();
            ctx.arc(fx - 1.5, fy - 1, 1.9, 0, Math.PI * 2);
            ctx.arc(fx + 2, fy + 1.2, 1.7, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (pr.kind === "statue") {
          const r = pr.r || 18;
          ctx.fillStyle = "rgba(0,0,0,0.4)";
          ctx.beginPath();
          ctx.arc(pr.x + 3, pr.y + 4, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#94a3b8";
          ctx.beginPath();
          ctx.roundRect(pr.x - r * 0.85, pr.y - r * 0.85, r * 1.7, r * 1.7, 4);
          ctx.fill();
          ctx.fillStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.roundRect(pr.x - r * 0.68, pr.y - r * 0.68, r * 1.36, r * 1.36, 3);
          ctx.fill();
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = "#d97706";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, r * 0.44, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fbbf24";
          ctx.lineWidth = pr.style === "monument" ? 2.4 : 1.8;
          ctx.stroke();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y - r * 0.34);
          ctx.lineTo(pr.x + r * 0.24, pr.y);
          ctx.lineTo(pr.x, pr.y + r * 0.34);
          ctx.lineTo(pr.x - r * 0.24, pr.y);
          ctx.closePath();
          ctx.fill();
        } else if (pr.kind === "park_lamp") {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.beginPath();
          ctx.arc(pr.x + 2, pr.y + 2, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 2.8, 0, Math.PI * 2);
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
          const isH = pr.orientation !== "v";
          const cx = pr.x + pr.w / 2;
          const cy = pr.y + pr.h / 2;
          const styleColors = {
            bank: { top: "#5b5563", trim: "#8a8594", mat: "#1e293b" },
            jewelry: { top: "#4c2c42", trim: "#f472b6", mat: "#701a4e" },
            pawn: { top: "#4a3728", trim: "#8c725e", mat: "#14532d" },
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
              ctx.fillStyle = "#f5b942";
              ctx.fillRect(pr.x + 8, pr.y + pr.h - 5, pr.w - 16, 2);
              ctx.fillStyle = "#0f172a";
              ctx.fillRect(pr.x + 12, pr.y + 4, 16, 9);
              ctx.fillRect(pr.x + pr.w - 28, pr.y + 4, 16, 9);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(pr.x + 14, pr.y + 6, 12, 4);
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 6, 12, 4);
            } else if (pr.style === "jewelry") {
              ctx.fillStyle = sc.mat;
              ctx.fillRect(cx - 26, pr.y + 4, 52, pr.h - 8);
              ctx.strokeStyle = "#f472b6";
              ctx.lineWidth = 0.9;
              ctx.strokeRect(cx - 26, pr.y + 4, 52, pr.h - 8);
              ctx.fillStyle = "#e2e8f0";
              ctx.fillRect(pr.x + 12, pr.y + 6, 12, 8);
            } else if (pr.style === "pawn") {
              if (pr.hasRegister) {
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
              ctx.fillStyle = "#0f172a";
              ctx.fillRect(cx - 22, pr.y + 3, 20, 10);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(cx - 20, pr.y + 5, 16, 5);
              ctx.fillStyle = "#334155";
              ctx.fillRect(cx + 6, pr.y + 6, 18, 8);
            } else if (pr.hasRegister) {
              ctx.fillStyle = "#cbd5e1";
              ctx.fillRect(pr.x + 10, pr.y + 6, 14, 10);
              ctx.fillStyle = "#1e293b";
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 5, 16, 12);
              ctx.fillStyle = "#22c55e";
              ctx.fillRect(pr.x + pr.w - 23, pr.y + 8, 10, 2.5);
            } else {
              ctx.fillStyle = sc.mat;
              ctx.fillRect(pr.x + 12, pr.y + 5, 18, 10);
              ctx.fillStyle = "#38bdf8";
              ctx.fillRect(pr.x + 14, pr.y + 7, 14, 3);
              ctx.fillStyle = "#e2e8f0";
              ctx.fillRect(pr.x + pr.w - 26, pr.y + 6, 14, 9);
            }
          } else {
            ctx.fillStyle = sc.mat;
            ctx.fillRect(pr.x + 4, pr.y + 12, pr.w - 8, 18);
            ctx.strokeStyle = sc.trim;
            ctx.lineWidth = 0.8;
            ctx.strokeRect(pr.x + 4, pr.y + 12, pr.w - 8, 18);
            ctx.fillStyle = sc.trim;
            ctx.fillRect(pr.x + 6, pr.y + 14, 4, 14);
            ctx.fillStyle = sc.mat;
            ctx.fillRect(pr.x + 5, pr.y + pr.h - 28, pr.w - 10, 14);
            ctx.fillStyle = sc.trim;
            ctx.fillRect(pr.x + 7, pr.y + pr.h - 25, pr.w - 14, 3);
            if (!pr.hasRegister) {
              ctx.fillStyle = "#475569";
              ctx.fillRect(pr.x + 6, cy - 8, pr.w - 12, 16);
              ctx.fillStyle = sc.trim;
              ctx.fillRect(pr.x + 8, cy - 5, 3, 10);
            }
          }
        } else if (pr.kind === "van") {
          ctx.save();
          ctx.translate(pr.x + pr.w / 2, pr.y + pr.h / 2);

          // Soft ground contact shadow
          ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
          ctx.beginPath();
          ctx.roundRect(-55, -21, 116, 52, 9);
          ctx.fill();

          // Four tucked rubber tires
          ctx.fillStyle = "#0b0f17";
          [[-34, -29], [28, -29], [-34, 23], [28, 23]].forEach(([wx, wy]) => {
            ctx.beginPath();
            ctx.roundRect(wx - 9, wy, 18, 6, 2.5);
            ctx.fill();
            ctx.fillStyle = "#334155";
            ctx.fillRect(wx - 5, wy + (wy < 0 ? 1 : 3.5), 10, 1.5);
            ctx.fillStyle = "#0b0f17";
          });

          // Side mirrors
          ctx.fillStyle = "#1e293b";
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.roundRect(31, -31, 6, 6, 1.5);
          ctx.roundRect(31, 25, 6, 6, 1.5);
          ctx.fill();
          ctx.stroke();

          // Main chassis body with muted slate-steel border
          ctx.fillStyle = "#1f2937";
          ctx.beginPath();
          ctx.roundRect(-58, -26, 116, 52, 8);
          ctx.fill();
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Hood panel & recessed seam
          ctx.fillStyle = "#273244";
          ctx.beginPath();
          ctx.roundRect(41, -22, 13, 44, [2, 6, 6, 2]);
          ctx.fill();
          ctx.strokeStyle = "#111827";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(41, -22);
          ctx.lineTo(41, 22);
          ctx.stroke();
          // Hood vent slats
          ctx.fillStyle = "#111827";
          ctx.fillRect(46, -12, 2.5, 24);
          ctx.fillRect(50, -9, 2, 18);

          // Tinted windshield with glare & wiper lines
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(29, -20, 12, 40, 2.5);
          ctx.fill();
          ctx.fillStyle = "rgba(125, 211, 252, 0.24)";
          ctx.beginPath();
          ctx.roundRect(30.5, -18.5, 9, 37, 2);
          ctx.fill();
          ctx.fillStyle = "rgba(224, 242, 254, 0.22)";
          ctx.beginPath();
          ctx.moveTo(31, -16);
          ctx.lineTo(39, -8);
          ctx.lineTo(39, -3);
          ctx.lineTo(31, -11);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(39, -15);
          ctx.lineTo(35, -3);
          ctx.moveTo(39, 3);
          ctx.lineTo(35, 15);
          ctx.stroke();

          // Cargo roof panel with longitudinal stiffening ribs
          ctx.fillStyle = "#2d3748";
          ctx.beginPath();
          ctx.roundRect(-50, -21, 76, 42, 4);
          ctx.fill();
          ctx.strokeStyle = "#1e293b";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
          for (let ry = -15; ry <= 15; ry += 7.5) {
            ctx.fillRect(-46, ry - 1, 68, 2);
          }

          // Subtle matte cargo side-trim
          ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
          ctx.fillRect(-48, -24, 72, 2);
          ctx.fillRect(-48, 22, 72, 2);

          // Roof AC / vent unit
          ctx.fillStyle = "#1e293b";
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(-24, -10, 18, 20, 3);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "#334155";
          ctx.beginPath();
          ctx.moveTo(-20, -6); ctx.lineTo(-10, -6);
          ctx.moveTo(-20, -2); ctx.lineTo(-10, -2);
          ctx.moveTo(-20, 2);  ctx.lineTo(-10, 2);
          ctx.moveTo(-20, 6);  ctx.lineTo(-10, 6);
          ctx.stroke();

          // Rear double-door seam & bumpers
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-58, 0);
          ctx.lineTo(-50, 0);
          ctx.stroke();
          ctx.fillStyle = "#111827";
          ctx.fillRect(-60, -19, 3, 38);
          ctx.fillRect(57, -18, 3, 36);

          // Rear red taillights & front warm headlights
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(-58.5, -21, 2.2, 7);
          ctx.fillRect(-58.5, 14, 2.2, 7);
          ctx.fillStyle = "#fef9c3";
          ctx.fillRect(56.5, -20, 2.5, 7);
          ctx.fillRect(56.5, 13, 2.5, 7);

          // Subtle pulsing amber roof beacon
          const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);
          const glow = ctx.createRadialGradient(18, 0, 1, 18, 0, 14);
          glow.addColorStop(0, `rgba(245, 158, 11, ${(0.28 + pulse * 0.28).toFixed(3)})`);
          glow.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(18, 0, 14, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(18, 0, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.35 + pulse * 0.55).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(18, 0, 3.1, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        } else if (pr.kind === "rv_luxury_exterior") {
          // 3 pairs of heavy coach wheels (tandem rear + front axle)
          const wheelXs = [pr.x + 62, pr.x + 104, pr.x + pr.w - 72];
          for (const wx of wheelXs) {
            ctx.fillStyle = "#0b0f17";
            ctx.beginPath();
            ctx.roundRect(wx - 16, pr.y - 8, 32, 9, 3);
            ctx.roundRect(wx - 16, pr.y + pr.h - 1, 32, 9, 3);
            ctx.fill();
            ctx.fillStyle = "#f5b942";
            ctx.fillRect(wx - 8, pr.y - 7, 16, 2);
            ctx.fillRect(wx - 8, pr.y + pr.h + 5, 16, 2);
          }

          // Rear chrome bumper & LED taillight bar
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(pr.x - 8, pr.y + 8, 8, pr.h - 16);
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(pr.x - 4, pr.y + 14, 4, 24);
          ctx.fillRect(pr.x - 4, pr.y + pr.h - 38, 4, 24);
          ctx.fillStyle = "#fbbf24";
          ctx.fillRect(pr.x - 4, pr.y + 42, 4, 10);
          ctx.fillRect(pr.x - 4, pr.y + pr.h - 52, 4, 10);

          // Front chrome bumper, LED headlights & side mirrors
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(pr.x + pr.w, pr.y + 6, 9, pr.h - 12);
          ctx.fillStyle = "#e0f2fe";
          ctx.fillRect(pr.x + pr.w + 4, pr.y + 18, 5, 22);
          ctx.fillRect(pr.x + pr.w + 4, pr.y + pr.h - 40, 5, 22);
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(pr.x + pr.w + 4, pr.y + 10, 5, 6);
          ctx.fillRect(pr.x + pr.w + 4, pr.y + pr.h - 16, 5, 6);
          ctx.fillStyle = "#475569";
          ctx.fillRect(pr.x + pr.w - 32, pr.y - 14, 7, 14);
          ctx.fillRect(pr.x + pr.w - 32, pr.y + pr.h, 7, 14);

          // Wide obsidian-and-gold patio awning over North door
          const awX = pr.doorX - 82;
          const awW = 164;
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(awX, pr.y - 10, awW, 10, 3);
          ctx.fill();
          ctx.fillStyle = "#f5b942";
          for (let sx = awX + 6; sx < awX + awW - 6; sx += 18) {
            ctx.fillRect(sx, pr.y - 8, 8, 6);
          }

          // Illuminated chrome entry steps
          const stepX = pr.doorX - pr.doorW / 2 + 2;
          const stepW = pr.doorW - 4;
          ctx.fillStyle = "rgba(0,0,0,0.4)";
          ctx.fillRect(stepX + 2, pr.y - 13, stepW, 15);
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(stepX, pr.y - 14, stepW, 14);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(stepX + 3, pr.y - 11, stepW - 6, 2);
          ctx.fillRect(stepX + 3, pr.y - 6, stepW - 6, 2);
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(stepX, pr.y - 14, stepW, 14);

          ctx.textAlign = "center";
          ctx.font = "800 10.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(253, 230, 138, 0.85)";
          ctx.fillText("LUXURY COACH RV", pr.x + pr.w / 2, pr.y + pr.h + 26);
        } else if (pr.kind === "rv_luxury_computer") {
          ctx.fillStyle = "#3f2416";
          ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 1;
          ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);

          const pulse = 0.78 + Math.sin(time * 3.5) * 0.14;
          const monYs = [pr.y + 8, pr.y + 34, pr.y + 60];
          const monCols = [
            `rgba(56, 189, 248, ${pulse.toFixed(2)})`,
            `rgba(52, 211, 153, ${pulse.toFixed(2)})`,
            `rgba(56, 189, 248, ${pulse.toFixed(2)})`
          ];
          const scanY = Math.floor(time * 8) % 14;
          for (let i = 0; i < 3; i++) {
            const my = monYs[i];
            ctx.fillStyle = "#0f172a";
            ctx.fillRect(pr.x + 5, my, 10, 22);
            ctx.fillStyle = monCols[i];
            ctx.fillRect(pr.x + 11, my + 2, 3.5, 18);
            ctx.fillStyle = "#e0f2fe";
            ctx.fillRect(pr.x + 12, my + 4 + ((scanY + i * 4) % 12), 1.5, 3);
          }

          // Keyboard & mouse pad
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 21, pr.y + 28, 9, 28);
          ctx.fillStyle = "#64748b";
          ctx.fillRect(pr.x + 23, pr.y + 30, 5, 24);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 22, pr.y + 62, 7, 8);
          // Gold coffee mug
          ctx.fillStyle = "#f5b942";
          ctx.beginPath();
          ctx.arc(pr.x + 24, pr.y + 14, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#451a03";
          ctx.beginPath();
          ctx.arc(pr.x + 24, pr.y + 14, 2, 0, Math.PI * 2);
          ctx.fill();

          // Executive leather swivel chair
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(pr.x + pr.w + 15, pr.y + pr.h / 2, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.font = "800 8px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(125, 211, 252, 0.9)";
          ctx.fillText("CMD", pr.x + pr.w / 2, pr.y - 4);
        } else if (pr.kind === "rv_luxury_kitchen") {
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 1;
          ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);
          // Double stainless sink
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 8, pr.y + 4, 15, pr.h - 8);
          ctx.fillRect(pr.x + 26, pr.y + 4, 15, pr.h - 8);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(pr.x + 22, pr.y + 2, 5, 5);
          // Induction cooktop
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 48, pr.y + 3, 28, pr.h - 6);
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(pr.x + 56, pr.y + pr.h / 2, 4, 0, Math.PI * 2);
          ctx.arc(pr.x + 68, pr.y + pr.h / 2, 4, 0, Math.PI * 2);
          ctx.stroke();
          // Espresso machine
          ctx.fillStyle = "#334155";
          ctx.fillRect(pr.x + 81, pr.y + 4, 11, pr.h - 8);
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(pr.x + 83, pr.y + 6, 7, 3);
        } else if (pr.kind === "rv_luxury_bed") {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.beginPath();
          ctx.roundRect(pr.x + 2, pr.y + 3, pr.w, pr.h, 4);
          ctx.fill();
          ctx.fillStyle = "#2b1d14";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 4);
          ctx.fill();
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.roundRect(pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6, 3);
          ctx.fill();
          // Charcoal & gold comforter
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(pr.x + 24, pr.y + 3, pr.w - 27, pr.h - 6, 2);
          ctx.fill();
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(pr.x + pr.w - 22, pr.y + 3, 14, pr.h - 6);
          // Two plush pillows
          ctx.fillStyle = "#e2e8f0";
          ctx.beginPath();
          ctx.roundRect(pr.x + 5, pr.y + 5, 16, 14, 3);
          ctx.roundRect(pr.x + 5, pr.y + pr.h - 19, 16, 14, 3);
          ctx.fill();
        } else if (pr.kind === "rv_luxury_lounge") {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.beginPath();
          ctx.roundRect(pr.x + 2, pr.y + 3, pr.w, pr.h, 4);
          ctx.fill();
          ctx.fillStyle = "#3f2718";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 4);
          ctx.fill();
          // Cream leather backrest (south side) & armrests
          ctx.fillStyle = "#d6d3d1";
          ctx.beginPath();
          ctx.roundRect(pr.x + 1, pr.y + pr.h - 11, pr.w - 2, 10, 3);
          ctx.roundRect(pr.x + 1, pr.y + 1, 8, pr.h - 2, 3);
          ctx.roundRect(pr.x + pr.w - 9, pr.y + 1, 8, pr.h - 2, 3);
          ctx.fill();
          // 3 stitched cream cushions
          const cw = (pr.w - 20) / 3;
          ctx.fillStyle = "#f5f5f4";
          ctx.strokeStyle = "#a8a29e";
          ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.roundRect(pr.x + 10 + i * cw, pr.y + 2, cw - 1, pr.h - 12, 2.5);
            ctx.fill();
            ctx.stroke();
          }
          // Gold accent pillows
          ctx.fillStyle = "#f5b942";
          ctx.beginPath();
          ctx.roundRect(pr.x + 11, pr.y + 10, 10, 8, 2);
          ctx.roundRect(pr.x + pr.w - 21, pr.y + 10, 10, 8, 2);
          ctx.fill();
        } else if (pr.kind === "rv_luxury_safe") {
          ctx.fillStyle = "rgba(0,0,0,0.42)";
          ctx.fillRect(pr.x + 2, pr.y + 3, pr.w, pr.h);
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 3);
          ctx.fill();
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 1.8;
          ctx.strokeRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 4, pr.y + 4, pr.w - 8, pr.h - 8);
          // Brass vault dial
          const scx = pr.x + pr.w / 2 - 4;
          const scy = pr.y + pr.h / 2;
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(scx, scy, 6.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(scx, scy, 3.2, 0, Math.PI * 2);
          ctx.fill();
          // Glowing cyan keypad
          ctx.fillStyle = "#0ea5e9";
          ctx.fillRect(pr.x + pr.w - 11, scy - 6, 5, 12);
          ctx.fillStyle = "#e0f2fe";
          ctx.fillRect(pr.x + pr.w - 10, scy - 4, 3, 2);
          ctx.fillRect(pr.x + pr.w - 10, scy, 3, 2);
          ctx.fillRect(pr.x + pr.w - 10, scy + 4, 3, 1.5);
          ctx.textAlign = "center";
          ctx.font = "800 8px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(253, 224, 71, 0.92)";
          ctx.fillText("VAULT", pr.x + pr.w / 2, pr.y + pr.h + 10);
        } else if (pr.kind === "rv_luxury_cab") {
          // Wide panoramic dashboard & nav screens
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + pr.w - 18, pr.y + 4, 18, pr.h - 8);
          ctx.fillStyle = "#0284c7";
          ctx.fillRect(pr.x + pr.w - 15, pr.y + 18, 9, 28);
          ctx.fillStyle = "#10b981";
          ctx.fillRect(pr.x + pr.w - 15, pr.y + 56, 9, 24);
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pr.x + pr.w - 22, pr.y + 32, 8, 0, Math.PI * 2);
          ctx.stroke();
          // Twin cream-leather captain's chairs
          ctx.fillStyle = "#d6d3d1";
          ctx.beginPath();
          ctx.roundRect(pr.x + 8, pr.y + 14, 28, 34, 6);
          ctx.roundRect(pr.x + 8, pr.y + pr.h - 48, 28, 34, 6);
          ctx.fill();
          ctx.fillStyle = "#f5f5f4";
          ctx.beginPath();
          ctx.roundRect(pr.x + 12, pr.y + 18, 19, 26, 4);
          ctx.roundRect(pr.x + 12, pr.y + pr.h - 44, 19, 26, 4);
          ctx.fill();
          ctx.strokeStyle = "#a8a29e";
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (pr.kind === "rv_exterior") {
          const wheelXs = [pr.x + 56, pr.x + pr.w - 66];
          for (const wx of wheelXs) {
            ctx.fillStyle = "#111827";
            ctx.beginPath();
            ctx.roundRect(wx - 15, pr.y - 7, 30, 8, 3);
            ctx.roundRect(wx - 15, pr.y + pr.h - 1, 30, 8, 3);
            ctx.fill();
            ctx.fillStyle = "#475569";
            ctx.fillRect(wx - 8, pr.y - 6, 16, 2);
            ctx.fillRect(wx - 8, pr.y + pr.h + 4, 16, 2);
          }

          ctx.fillStyle = "#334155";
          ctx.fillRect(pr.x - 6, pr.y + 8, 6, pr.h - 16);
          ctx.fillStyle = "#111827";
          ctx.beginPath();
          ctx.roundRect(pr.x - 14, pr.y + pr.h / 2 - 18, 11, 36, 4);
          ctx.fill();
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(pr.x - 4, pr.y + 14, 4, 12);
          ctx.fillRect(pr.x - 4, pr.y + pr.h - 26, 4, 12);

          ctx.fillStyle = "#334155";
          ctx.fillRect(pr.x + pr.w, pr.y + 6, 7, pr.h - 12);
          ctx.fillStyle = "#fef9c3";
          ctx.fillRect(pr.x + pr.w + 3, pr.y + 16, 4, 14);
          ctx.fillRect(pr.x + pr.w + 3, pr.y + pr.h - 30, 4, 14);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(pr.x + pr.w + 3, pr.y + 9, 4, 5);
          ctx.fillRect(pr.x + pr.w + 3, pr.y + pr.h - 14, 4, 5);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + pr.w - 28, pr.y - 11, 6, 11);
          ctx.fillRect(pr.x + pr.w - 28, pr.y + pr.h, 6, 11);

          const awX = pr.doorX - 58;
          const awW = 116;
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.roundRect(awX, pr.y - 8, awW, 8, 3);
          ctx.fill();
          ctx.fillStyle = "#fef3c7";
          for (let sx = awX + 6; sx < awX + awW - 6; sx += 16) {
            ctx.fillRect(sx, pr.y - 7, 7, 6);
          }

          const stepX = pr.doorX - pr.doorW / 2 + 2;
          const stepW = pr.doorW - 4;
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.fillRect(stepX + 2, pr.y - 11, stepW, 13);
          ctx.fillStyle = "#64748b";
          ctx.fillRect(stepX, pr.y - 12, stepW, 12);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(stepX + 3, pr.y - 10, stepW - 6, 2);
          ctx.fillRect(stepX + 3, pr.y - 6, stepW - 6, 2);
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(stepX, pr.y - 12, stepW, 12);

          ctx.textAlign = "center";
          ctx.font = "800 10px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(254, 243, 199, 0.72)";
          ctx.fillText("HIDEOUT RV", pr.x + pr.w / 2, pr.y + pr.h + 24);
        } else if (pr.kind === "rv_computer") {
          ctx.fillStyle = "#5c4033";
          ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 1;
          ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);

          const pulse = 0.75 + Math.sin(time * 3.5) * 0.15;
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 5, pr.y + 8, 9, 22);
          ctx.fillRect(pr.x + 5, pr.y + 34, 9, 22);
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
          ctx.fillRect(pr.x + 11, pr.y + 10, 3.2, 18);
          ctx.fillStyle = `rgba(52, 211, 153, ${pulse.toFixed(2)})`;
          ctx.fillRect(pr.x + 11, pr.y + 36, 3.2, 18);

          const scanY = (Math.floor(time * 8) % 12);
          ctx.fillStyle = "#e0f2fe";
          ctx.fillRect(pr.x + 12, pr.y + 12 + (scanY % 10), 1.5, 3);
          ctx.fillRect(pr.x + 12, pr.y + 38 + ((scanY + 5) % 10), 1.5, 3);

          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 19, pr.y + 18, 9, 24);
          ctx.fillStyle = "#475569";
          ctx.fillRect(pr.x + 21, pr.y + 20, 5, 20);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 20, pr.y + 46, 7, 7);
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.arc(pr.x + 22, pr.y + 9, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#78350f";
          ctx.beginPath();
          ctx.arc(pr.x + 22, pr.y + 9, 1.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(pr.x + pr.w + 13, pr.y + pr.h / 2, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.font = "800 8px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(125, 211, 252, 0.85)";
          ctx.fillText("PC", pr.x + 16, pr.y - 4);
        } else if (pr.kind === "rv_kitchen") {
          ctx.fillStyle = "#6b7280";
          ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 8, pr.y + 4, 20, pr.h - 8);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(pr.x + 16, pr.y + 2, 4, 5);
          ctx.fillStyle = "#111827";
          ctx.fillRect(pr.x + 36, pr.y + 3, 24, pr.h - 6);
          ctx.strokeStyle = "#f87171";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(pr.x + 43, pr.y + pr.h / 2, 3.6, 0, Math.PI * 2);
          ctx.arc(pr.x + 54, pr.y + pr.h / 2, 3.6, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pr.kind === "rv_bunk") {
          ctx.fillStyle = "#e2e8f0";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 3);
          ctx.fill();
          ctx.fillStyle = "#334155";
          ctx.beginPath();
          ctx.roundRect(pr.x + 18, pr.y + 1, pr.w - 19, pr.h - 2, 2);
          ctx.fill();
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.roundRect(pr.x + 3, pr.y + 3, 13, pr.h - 6, 3);
          ctx.fill();
        } else if (pr.kind === "rv_cab") {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + pr.w - 16, pr.y + 4, 16, pr.h - 8);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + pr.w - 14, pr.y + 16, 10, 26);
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pr.x + pr.w - 20, pr.y + 28, 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#475569";
          ctx.beginPath();
          ctx.roundRect(pr.x + 6, pr.y + 14, 24, 28, 5);
          ctx.roundRect(pr.x + 6, pr.y + pr.h - 42, 24, 28, 5);
          ctx.fill();
          ctx.fillStyle = "#64748b";
          ctx.fillRect(pr.x + 10, pr.y + 18, 16, 20);
          ctx.fillRect(pr.x + 10, pr.y + pr.h - 38, 16, 20);
        } else if (pr.kind === "rv_safe") {
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.fillRect(pr.x + 2, pr.y + 3, pr.w, pr.h);
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 3);
          ctx.fill();
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);
          ctx.fillStyle = "#334155";
          ctx.fillRect(pr.x + 4, pr.y + 4, pr.w - 8, pr.h - 8);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(pr.x + 4, pr.y + 4, 2, 2);
          ctx.fillRect(pr.x + pr.w - 6, pr.y + 4, 2, 2);
          ctx.fillRect(pr.x + 4, pr.y + pr.h - 6, 2, 2);
          ctx.fillRect(pr.x + pr.w - 6, pr.y + pr.h - 6, 2, 2);
          const scx = pr.x + pr.w / 2 - 2;
          const scy = pr.y + pr.h / 2;
          ctx.strokeStyle = "#f5b942";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(scx, scy, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(scx, scy, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pr.x + pr.w - 7, scy - 5);
          ctx.lineTo(pr.x + pr.w - 7, scy + 5);
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.font = "800 8px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(245, 185, 66, 0.9)";
          ctx.fillText("SAFE", pr.x + pr.w / 2, pr.y - 4);
        } else if (pr.kind === "gate_lamp") {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.beginPath();
          ctx.arc(pr.x + 2, pr.y + 3, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#3b2f23";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "path_lamp") {
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.beginPath();
          ctx.arc(pr.x + 2.5, pr.y + 3.5, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = "#fef3c7";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "rv_closet") {
          ctx.fillStyle = "rgba(0,0,0,0.36)";
          ctx.fillRect(pr.x + 2, pr.y + 3, pr.w, pr.h);
          ctx.fillStyle = "#5c3a21";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 2.5);
          ctx.fill();
          ctx.strokeStyle = "#3a2211";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          // Lighter wood trim panel
          ctx.fillStyle = "#785032";
          ctx.fillRect(pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6);
          // Center door seam
          const midX = pr.x + pr.w / 2;
          ctx.strokeStyle = "#3a2211";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(midX, pr.y + 2);
          ctx.lineTo(midX, pr.y + pr.h - 2);
          ctx.stroke();
          // Twin brass door knobs along facing side
          const knobY = pr.facing === "N" ? pr.y + 4.5 : pr.y + pr.h - 4.5;
          ctx.fillStyle = "#f5b942";
          ctx.beginPath();
          ctx.arc(midX - 3.5, knobY, 1.5, 0, Math.PI * 2);
          ctx.arc(midX + 3.5, knobY, 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.textAlign = "center";
          ctx.font = "800 7.2px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(216, 180, 254, 0.92)";
          const labelY = pr.facing === "N" ? pr.y - 3 : pr.y + pr.h + 8;
          ctx.fillText("CLOSET", midX, labelY);
        } else if (pr.kind === "rv_porch_light") {
          ctx.fillStyle = "#334155";
          ctx.fillRect(pr.x - 10, pr.y - 4, 20, 6);
          ctx.fillStyle = "#fef3c7";
          ctx.fillRect(pr.x - 7, pr.y - 2, 14, 3);
        } else if (pr.kind === "tent_exterior") {
          // 4 corner guy-lines & metal stakes
          const corners = [
            [pr.x, pr.y, pr.x - 14, pr.y - 12],
            [pr.x + pr.w, pr.y, pr.x + pr.w + 14, pr.y - 12],
            [pr.x, pr.y + pr.h, pr.x - 14, pr.y + pr.h + 12],
            [pr.x + pr.w, pr.y + pr.h, pr.x + pr.w + 14, pr.y + pr.h + 12]
          ];
          ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
          ctx.lineWidth = 1.2;
          for (const [x1, y1, x2, y2] of corners) {
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.fillStyle = "#94a3b8";
            ctx.beginPath();
            ctx.arc(x2, y2, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          // Rolled canvas entrance flaps flanking the door opening
          const flapL = pr.doorX - pr.doorW / 2 - 4;
          const flapR = pr.doorX + pr.doorW / 2 - 4;
          ctx.fillStyle = "#5a684e";
          ctx.strokeStyle = "#3b4634";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(flapL, pr.y - 4, 8, 12, 3);
          ctx.roundRect(flapR, pr.y - 4, 8, 12, 3);
          ctx.fill();
          ctx.stroke();
          // Ground welcome mat
          ctx.fillStyle = "rgba(30, 36, 28, 0.55)";
          ctx.fillRect(pr.doorX - pr.doorW / 2 + 4, pr.y - 9, pr.doorW - 8, 9);

          ctx.textAlign = "center";
          ctx.font = "800 9.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(226, 232, 200, 0.72)";
          ctx.fillText("CAMP TENT", pr.x + pr.w / 2, pr.y + pr.h + 20);
        } else if (pr.kind === "tent_sleeping_bag") {
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.beginPath();
          ctx.roundRect(pr.x + 2, pr.y + 3, pr.w, pr.h, 6);
          ctx.fill();
          ctx.fillStyle = "#c2410c";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 6);
          ctx.fill();
          ctx.strokeStyle = "#7c2d12";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          // Quilted horizontal stitching lines
          ctx.strokeStyle = "rgba(154, 52, 18, 0.85)";
          ctx.lineWidth = 1;
          for (let qy = pr.y + 22; qy < pr.y + pr.h - 4; qy += 10) {
            ctx.beginPath();
            ctx.moveTo(pr.x + 3, qy);
            ctx.lineTo(pr.x + pr.w - 3, qy);
            ctx.stroke();
          }
          // Folded cream collar
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.roundRect(pr.x + 2, pr.y + 13, pr.w - 4, 6, 2);
          ctx.fill();
          // Camp pillow
          ctx.fillStyle = "#e2e8f0";
          ctx.beginPath();
          ctx.roundRect(pr.x + 4, pr.y + 3, pr.w - 8, 11, 4);
          ctx.fill();
        } else if (pr.kind === "tent_laptop") {
          // Dark folding camp crate/table
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(pr.x + 2, pr.y + 3, pr.w, pr.h);
          ctx.fillStyle = "#334155";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 3);
          ctx.fill();
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 1;
          ctx.strokeRect(pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1);
          // Crate ribs
          ctx.fillStyle = "#475569";
          ctx.fillRect(pr.x + 3, pr.y + 4, pr.w - 6, 2);
          ctx.fillRect(pr.x + 3, pr.y + pr.h - 6, pr.w - 6, 2);
          // Open laptop (keyboard deck + pulsing cyan screen)
          const pulse = 0.78 + Math.sin(time * 3.5) * 0.16;
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 6, pr.y + 11, 14, 20);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(pr.x + 8, pr.y + 13, 10, 16);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(pr.x + 20, pr.y + 10, 8, 22);
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
          ctx.fillRect(pr.x + 21, pr.y + 12, 3.5, 18);
          const scanY = Math.floor(time * 8) % 12;
          ctx.fillStyle = "#e0f2fe";
          ctx.fillRect(pr.x + 21.5, pr.y + 14 + (scanY % 12), 1.6, 3);

          ctx.textAlign = "center";
          ctx.font = "800 7.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(125, 211, 252, 0.88)";
          ctx.fillText("LAPTOP", pr.x + pr.w / 2, pr.y - 4);
        } else if (pr.kind === "tent_lantern") {
          ctx.fillStyle = "rgba(0,0,0,0.32)";
          ctx.beginPath();
          ctx.arc(pr.x + 1.5, pr.y + 2, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#78350f";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === "shed_exterior") {
          const halfW = pr.w / 2;
          const halfH = pr.h / 2;
          const dw = pr.doorW || 44;
          // Threshold steps outside all 4 centered doors
          ctx.fillStyle = "#5c402a";
          ctx.strokeStyle = "#2c1d11";
          ctx.lineWidth = 1;
          const steps = [
            { x: pr.x + halfW - dw / 2 + 2, y: pr.y - 8, w: dw - 4, h: 8 },
            { x: pr.x + halfW - dw / 2 + 2, y: pr.y + pr.h, w: dw - 4, h: 8 },
            { x: pr.x - 8, y: pr.y + halfH - dw / 2 + 2, w: 8, h: dw - 4 },
            { x: pr.x + pr.w, y: pr.y + halfH - dw / 2 + 2, w: 8, h: dw - 4 }
          ];
          for (const st of steps) {
            ctx.fillRect(st.x, st.y, st.w, st.h);
            ctx.strokeRect(st.x + 0.5, st.y + 0.5, st.w - 1, st.h - 1);
          }
          // Heavy timber corner posts
          ctx.fillStyle = "#4b321e";
          const posts = [
            [pr.x - 2, pr.y - 2],
            [pr.x + pr.w - 10, pr.y - 2],
            [pr.x - 2, pr.y + pr.h - 10],
            [pr.x + pr.w - 10, pr.y + pr.h - 10]
          ];
          for (const [px, py] of posts) {
            ctx.fillRect(px, py, 12, 12);
            ctx.strokeRect(px + 0.5, py + 0.5, 11, 11);
          }
          ctx.textAlign = "center";
          ctx.font = "800 9.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(254, 243, 199, 0.72)";
          ctx.fillText("SHED", pr.x + pr.w / 2, pr.y + pr.h + 22);
        } else if (pr.kind === "shed_metal_exterior") {
          const halfW = pr.w / 2;
          const halfH = pr.h / 2;
          const dw = pr.doorW || 44;
          // Diamond-plate steel threshold steps outside all 4 centered doors
          const steps = [
            { x: pr.x + halfW - dw / 2 + 2, y: pr.y - 8, w: dw - 4, h: 8, hDir: true },
            { x: pr.x + halfW - dw / 2 + 2, y: pr.y + pr.h, w: dw - 4, h: 8, hDir: true },
            { x: pr.x - 8, y: pr.y + halfH - dw / 2 + 2, w: 8, h: dw - 4, hDir: false },
            { x: pr.x + pr.w, y: pr.y + halfH - dw / 2 + 2, w: 8, h: dw - 4, hDir: false }
          ];
          for (const st of steps) {
            ctx.fillStyle = "#475569";
            ctx.fillRect(st.x, st.y, st.w, st.h);
            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = 1;
            ctx.strokeRect(st.x + 0.5, st.y + 0.5, st.w - 1, st.h - 1);
            ctx.fillStyle = "#94a3b8";
            if (st.hDir) {
              for (let tx = st.x + 4; tx < st.x + st.w - 3; tx += 6) {
                ctx.fillRect(tx, st.y + 2, 2.5, 1.5);
                ctx.fillRect(tx + 2, st.y + 4.5, 2.5, 1.5);
              }
            } else {
              for (let ty = st.y + 4; ty < st.y + st.h - 3; ty += 6) {
                ctx.fillRect(st.x + 2, ty, 1.5, 2.5);
                ctx.fillRect(st.x + 4.5, ty + 2, 1.5, 2.5);
              }
            }
          }
          // Bolted steel corner gussets + LED sconces
          const posts = [
            [pr.x - 2, pr.y - 2],
            [pr.x + pr.w - 12, pr.y - 2],
            [pr.x - 2, pr.y + pr.h - 12],
            [pr.x + pr.w - 12, pr.y + pr.h - 12]
          ];
          for (const [px, py] of posts) {
            ctx.fillStyle = "#334155";
            ctx.fillRect(px, py, 14, 14);
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, 13, 13);
            // 4 corner rivets
            ctx.fillStyle = "#e2e8f0";
            ctx.fillRect(px + 2, py + 2, 1.8, 1.8);
            ctx.fillRect(px + 10.2, py + 2, 1.8, 1.8);
            ctx.fillRect(px + 2, py + 10.2, 1.8, 1.8);
            ctx.fillRect(px + 10.2, py + 10.2, 1.8, 1.8);
            // Subtle cool-white/cyan LED sconce center
            ctx.fillStyle = "#bae6fd";
            ctx.beginPath();
            ctx.arc(px + 7, py + 7, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.textAlign = "center";
          ctx.font = "800 9.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
          ctx.fillText("METAL SHED", pr.x + pr.w / 2, pr.y + pr.h + 22);
        } else if (pr.kind === "shed_couch") {
          // Soft shadow
          ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
          ctx.beginPath();
          ctx.roundRect(pr.x + 2, pr.y + 3, pr.w, pr.h, 4);
          ctx.fill();
          // Wooden base
          ctx.fillStyle = "#3f2718";
          ctx.beginPath();
          ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 4);
          ctx.fill();
          // Plush backrest (north side) & armrests
          ctx.fillStyle = "#7f1d1d";
          ctx.beginPath();
          ctx.roundRect(pr.x + 1, pr.y + 1, pr.w - 2, 10, 3);
          ctx.roundRect(pr.x + 1, pr.y + 1, 8, pr.h - 2, 3);
          ctx.roundRect(pr.x + pr.w - 9, pr.y + 1, 8, pr.h - 2, 3);
          ctx.fill();
          // 3 distinct seat cushions
          const cw = (pr.w - 20) / 3;
          ctx.fillStyle = "#b91c1c";
          ctx.strokeStyle = "#450a0a";
          ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) {
            const cx = pr.x + 10 + i * cw;
            ctx.beginPath();
            ctx.roundRect(cx, pr.y + 10, cw - 1, pr.h - 12, 2.5);
            ctx.fill();
            ctx.stroke();
          }
          // Subtle seat highlight
          ctx.fillStyle = "rgba(254, 202, 202, 0.16)";
          ctx.fillRect(pr.x + 12, pr.y + 12, pr.w - 24, 3);
          // Cozy cream/gold throw pillow on right end
          ctx.save();
          ctx.translate(pr.x + pr.w - 15, pr.y + 13);
          ctx.rotate(0.28);
          ctx.fillStyle = "#fde68a";
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.roundRect(-5, -5, 10, 10, 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.textAlign = "center";
      for (const l of bp.lots) {
        if (!l.label || (!bp.isDebug && (l.type === "extract_lot" || l.type === "fence_alley" || l.type === "hideout_rv" || l.type === "hideout_tent" || l.type === "hideout_shed"))) continue;
        if (view && !rectInView(l.rect.x, l.rect.y, l.rect.w, 48, view)) continue;
        const cx = l.rect.x + l.rect.w / 2;
        const ty = l.rect.y + 18;
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.fillStyle = l.tier === 3 ? "rgba(245, 185, 66, 0.85)" : "rgba(203, 213, 225, 0.52)";
        ctx.fillText(l.label, cx, ty);
        if (bp.isDebug) {
          const sizeTag = `${l.spanW || 1}x${l.spanH || 1}${l.gapMode ? " " + l.gapMode : ""}`;
          ctx.font = "700 8.5px Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(56, 189, 248, 0.78)";
          ctx.fillText(`${sizeTag} · ${l.variant || "classic"}`, cx, ty + 11);
        }
      }
    }

    function drawStreetlightGlows(bp, view) {
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight") continue;
        if (view && !circleInView(pr.lampX, pr.lampY, 140, view)) continue;
        stampLight(ctx, LIGHTS.sodium, pr.lampX, pr.lampY, 130, 0.16);
        stampLight(ctx, LIGHTS.warmCore, pr.lampX, pr.lampY, 48, 0.12);
      }
    }

    function drawStreetlights(bp, time, view) {
      const t = time || 0;
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight" && pr.kind !== "crosswalk_pole") continue;
        if (view && !circleInView(pr.x, pr.y, 50, view)) continue;

        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.beginPath();
        ctx.arc(pr.x + 2, pr.y + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.2;
        ctx.stroke();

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

          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.lineTo(6, 0);
          ctx.stroke();

          ctx.fillStyle = "#0f172a";
          ctx.fillRect(4.5, -4, 5.2, 8);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 0.9;
          ctx.strokeRect(4.5, -4, 5.2, 8);

          ctx.fillStyle = lensColor;
          ctx.fillRect(8.4, -2.7, 1.8, 5.4);
          ctx.restore();
        }

        if (pr.kind === "streetlight") {
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y);
          ctx.lineTo(pr.lampX, pr.lampY);
          ctx.stroke();

          const ang = Math.atan2(pr.lampY - pr.y, pr.lampX - pr.x);
          ctx.save();
          ctx.translate(pr.lampX, pr.lampY);
          ctx.rotate(ang);

          stampLight(ctx, LIGHTS.warmCore, 2, 0, 12, 0.28);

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

          ctx.strokeStyle = "rgba(226, 232, 240, 0.26)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-4.5, 0);
          ctx.lineTo(6.8, 0);
          ctx.stroke();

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

    function drawLootIcon(id, x, y, t, isHotDemand, facing) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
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
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(-5.2, -9, 10.4, 17);
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath();
        ctx.moveTo(-5.2, -4);
        ctx.lineTo(1, -9);
        ctx.lineTo(4, -9);
        ctx.lineTo(-5.2, -1);
        ctx.closePath();
        ctx.fill();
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
        // Dual-fan graphics card / tech hardware (static fans)
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-13, -6, 28, 15);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-14, -8, 28, 16);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-14, -8, 28, 16);
        // Two static fan rings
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
          ctx.strokeStyle = "#7dd3fc";
          ctx.beginPath();
          ctx.moveTo(-3.5, 0);
          ctx.lineTo(3.5, 0);
          ctx.moveTo(0, -3.5);
          ctx.lineTo(0, 3.5);
          ctx.stroke();
          ctx.restore();
        });
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-9, 8, 14, 2.5);
        strokeWhiteGlow(() => {
          ctx.strokeRect(-14, -8, 28, 16);
        }, t, x, isHotDemand);
      } else if (id === "watch_tray") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-3.5, -13, 9, 28);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.rect(-4, -14, 8, 28);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(-4, -14, 8, 28);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-4, -14, 8, 28);
        ctx.fillStyle = "#f472b6";
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fdf2f8";
        ctx.beginPath();
        ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fde68a";
        ctx.fillRect(7.4, -1.5, 2.2, 3);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -4);
        ctx.moveTo(0, 0);
        ctx.lineTo(3.2, 1.5);
        ctx.stroke();
      } else if (id === "diamond_case") {
        ctx.fillStyle = "#1e1b2e";
        ctx.beginPath();
        ctx.roundRect(-12, -12, 24, 24, 4);
        ctx.fill();
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#e879f9";
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(8.5, -2.5);
        ctx.lineTo(5.2, 7.5);
        ctx.lineTo(-5.2, 7.5);
        ctx.lineTo(-8.5, -2.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fae8ff";
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(4.5, -2);
        ctx.lineTo(0, 4);
        ctx.lineTo(-4.5, -2);
        ctx.closePath();
        ctx.fill();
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
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.moveTo(-12, 7);
        ctx.lineTo(13, 7);
        ctx.lineTo(10, -5);
        ctx.lineTo(-9, -5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#b45309";
        ctx.beginPath();
        ctx.moveTo(-13, 6);
        ctx.lineTo(13, 6);
        ctx.lineTo(9.5, -6);
        ctx.lineTo(-9.5, -6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.moveTo(-10.5, 3);
        ctx.lineTo(10.5, 3);
        ctx.lineTo(7.5, -5);
        ctx.lineTo(-7.5, -5);
        ctx.closePath();
        ctx.fill();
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
        ctx.save();
        ctx.rotate(0.12);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-10, -6, 22, 16);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(-11, -8, 22, 16);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-11, -8, 22, 16);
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
        // Dark slate/emerald metal lockbox with darker slate outline & peeking green bills
        ctx.save();
        if (facing != null) ctx.rotate(facing - Math.PI / 2);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-11, -6, 24, 16);
        ctx.fillStyle = "#4ade80";
        ctx.fillRect(-8, -10, 10, 5);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(-3, -11, 10, 5);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-12, -7, 24, 15, 2.5);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-11, -6, 22, 6);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-3, -1.5, 6, 3.5);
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
        ctx.restore();
      } else if (id === "armored_bag") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(1, 5, 11, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#065f46";
        ctx.beginPath();
        ctx.moveTo(-5, -8);
        ctx.lineTo(5, -8);
        ctx.lineTo(3, -13);
        ctx.lineTo(-3, -13);
        ctx.closePath();
        ctx.fill();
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
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-5, -8.8, 10, 2.4);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(5, -7.2, 4.5, 3);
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
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-13, 3, 27, 7);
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
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(-8.5, -9.2);
        ctx.lineTo(8.5, -9.2);
        ctx.lineTo(9.2, 0.5);
        ctx.lineTo(-9.2, 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.42)";
        ctx.beginPath();
        ctx.moveTo(-8.5, -2);
        ctx.lineTo(0.5, -9.2);
        ctx.lineTo(4, -9.2);
        ctx.lineTo(-6, 0.5);
        ctx.closePath();
        ctx.fill();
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
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(1, 3, 13, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#334155";
        ctx.fillRect(-14, -3, 5, 6);
        ctx.fillRect(9, -3, 5, 6);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -1, 11.5, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-11.5, -5.5, 23, 13, 5.5);
        ctx.fill();
        ctx.strokeStyle = "#22d3ee";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#06b6d4";
        ctx.beginPath();
        ctx.roundRect(-8.8, -3, 17.6, 8, 3.8);
        ctx.fill();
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
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.arc(1, 0, 10, 0.25, Math.PI - 0.25);
        ctx.strokeStyle = "rgba(0,0,0,0.34)";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = "#f9a8d4";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -1, 9.8, -0.25, Math.PI + 0.25);
        ctx.stroke();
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
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.moveTo(-11, 8);
        ctx.lineTo(13, 8);
        ctx.lineTo(11, -2);
        ctx.lineTo(-9, -2);
        ctx.closePath();
        ctx.fill();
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
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(-11, 3.6, 22, 2.2);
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
      } else if (id === "tablet_slate") {
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.beginPath();
        ctx.roundRect(-12, -8, 26, 18, 3);
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-13, -9, 26, 18, 3);
        ctx.fill();
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#0284c7";
        ctx.fillRect(-10.5, -6.5, 21, 13);
        ctx.strokeStyle = "rgba(186,230,253,0.45)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-4, -6.5);
        ctx.lineTo(-4, 6.5);
        ctx.moveTo(-10.5, 0);
        ctx.lineTo(10.5, 0);
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.moveTo(-10.5, -1);
        ctx.lineTo(-3, -6.5);
        ctx.lineTo(1, -6.5);
        ctx.lineTo(-7.5, 6.5);
        ctx.lineTo(-10.5, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.translate(6, 3);
        ctx.rotate(-0.65);
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-7, -1.2, 13, 2.4);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(5.5, -0.9, 2.2, 1.8);
        ctx.restore();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-13, -9, 26, 18, 3);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "camera_rig") {
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.roundRect(-12, -6, 26, 17, 3);
        ctx.fill();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-5, -11, 10, 5);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(7.5, -9, 4, 2.2);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-13, -7, 26, 16, 3);
        ctx.fill();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(-9, -3.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.arc(1, 1, 6.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0ea5e9";
        ctx.beginPath();
        ctx.arc(1, 1, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(1, 1, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(224,242,254,0.8)";
        ctx.beginPath();
        ctx.arc(-0.8, -0.8, 1.2, 0, Math.PI * 2);
        ctx.fill();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-13, -7, 26, 16, 3);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "drone_pack") {
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-9, -9);
        ctx.lineTo(9, 9);
        ctx.moveTo(9, -9);
        ctx.lineTo(-9, 9);
        ctx.stroke();
        const rotors = [[-9, -9], [9, -9], [-9, 9], [9, 9]];
        for (const [rx, ry] of rotors) {
          ctx.fillStyle = "rgba(6,182,212,0.18)";
          ctx.beginPath();
          ctx.arc(rx, ry, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#22d3ee";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(t * 9);
          ctx.strokeStyle = "#a5f3fc";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-3.8, 0);
          ctx.lineTo(3.8, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-5.5, -4.5, 11, 9, 2.5);
        ctx.fill();
        ctx.strokeStyle = "#06b6d4";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = "#67e8f9";
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "server_blade") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(-13, -7, 28, 17);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-14, -8.5, 28, 17, 2);
        ctx.fill();
        ctx.strokeStyle = "#67e8f9";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(-11, -5.5, 18, 1.8);
        ctx.fillRect(-11, 3.8, 18, 1.8);
        ctx.fillStyle = "#0891b2";
        for (let vx = -10; vx <= 3; vx += 4) {
          ctx.fillRect(vx, -2.5, 2.4, 5);
        }
        const pulse = 0.55 + Math.sin(t * 6) * 0.45;
        ctx.fillStyle = `rgba(103,232,249,${pulse})`;
        ctx.beginPath();
        ctx.arc(9.5, -3.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#22c55e";
        ctx.beginPath();
        ctx.arc(9.5, 0.5, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(9.5, 4, 1.3, 0, Math.PI * 2);
        ctx.fill();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-14, -8.5, 28, 17, 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "gold_bracelet") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.ellipse(1, 2, 11.5, 8.5, -0.18, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0,0,0,0.34)";
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.save();
        ctx.rotate(-0.18);
        ctx.strokeStyle = "#f5b942";
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5, 7.6, 0, 0.35, Math.PI * 2 - 0.35);
        ctx.stroke();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, -0.5, 10.5, 7.6, 0, Math.PI * 0.9, Math.PI * 1.75);
        ctx.stroke();
        ctx.fillStyle = "#f472b6";
        [[-10.2, 0], [-6.8, -6.2], [0, -7.6], [-6.8, 6.2]].forEach(([gx, gy]) => {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.6, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.ellipse(0, 0, 12.2, 9.5, -0.18, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "ruby_ring") {
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.beginPath();
        ctx.ellipse(1, 5, 8.5, 6.2, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0,0,0,0.36)";
        ctx.lineWidth = 3.6;
        ctx.stroke();
        ctx.strokeStyle = "#f5b942";
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 2.5, 7.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 2.5, 7.8, 0.3, Math.PI - 0.3);
        ctx.stroke();
        ctx.fillStyle = "#e11d48";
        ctx.beginPath();
        ctx.moveTo(0, -10.5);
        ctx.lineTo(6.2, -5.2);
        ctx.lineTo(3.8, -1);
        ctx.lineTo(-3.8, -1);
        ctx.lineTo(-6.2, -5.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#fda4af";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = "#ffe4e6";
        ctx.beginPath();
        ctx.moveTo(0, -8.8);
        ctx.lineTo(3, -5.2);
        ctx.lineTo(0, -2.5);
        ctx.lineTo(-3, -5.2);
        ctx.closePath();
        ctx.fill();
        const sp = 0.6 + Math.sin(t * 7) * 0.4;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(4.5, -9.5);
        ctx.lineTo(8.5, -9.5);
        ctx.moveTo(6.5, -11.5);
        ctx.lineTo(6.5, -7.5);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "emerald_brooch") {
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(1, 2, 11, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5, 12.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = "#fef08a";
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 8.2, Math.sin(a) * 9.8, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#10b981";
        ctx.beginPath();
        ctx.moveTo(-4.8, -6.5);
        ctx.lineTo(4.8, -6.5);
        ctx.lineTo(6.5, -4);
        ctx.lineTo(6.5, 4);
        ctx.lineTo(4.8, 6.5);
        ctx.lineTo(-4.8, 6.5);
        ctx.lineTo(-6.5, 4);
        ctx.lineTo(-6.5, -4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#6ee7b7";
        ctx.beginPath();
        ctx.moveTo(-3.2, -4.2);
        ctx.lineTo(3.2, -4.2);
        ctx.lineTo(3.2, 2.8);
        ctx.lineTo(-3.2, 2.8);
        ctx.closePath();
        ctx.fill();
        const sp = 0.65 + Math.sin(t * 7.2) * 0.35;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-8, -9);
        ctx.lineTo(-4, -9);
        ctx.moveTo(-6, -11);
        ctx.lineTo(-6, -7);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.ellipse(0, 0, 10.5, 12.2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "faberge_egg") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(1, 9, 8.5, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#b45309";
        ctx.beginPath();
        ctx.moveTo(-7, 10);
        ctx.lineTo(7, 10);
        ctx.lineTo(4, 6);
        ctx.lineTo(-4, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#7e22ce";
        ctx.beginPath();
        ctx.ellipse(0, -1, 8.8, 10.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f5b942";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#f5b942";
        ctx.fillRect(-8.8, -2.2, 17.6, 3);
        ctx.fillStyle = "#fae8ff";
        for (let bx = -6; bx <= 6; bx += 4) {
          ctx.beginPath();
          ctx.arc(bx, -0.7, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(-3.2, -11);
        ctx.lineTo(0, -14.2);
        ctx.lineTo(3.2, -11);
        ctx.closePath();
        ctx.fill();
        const sp = 0.6 + Math.sin(t * 7.8) * 0.4;
        ctx.strokeStyle = `rgba(255,255,255,${sp})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(5.5, -10);
        ctx.lineTo(9.5, -10);
        ctx.moveTo(7.5, -12);
        ctx.lineTo(7.5, -8);
        ctx.stroke();
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.ellipse(0, -1, 9.2, 11.2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "bullion_medals") {
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-13, -9, 26, 18, 3);
        ctx.fill();
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = "#dc2626";
        ctx.fillRect(-7, -8, 4, 8);
        ctx.fillRect(3, -8, 4, 8);
        [[-4.5, 1.5], [4.5, 1.5]].forEach(([mx, my]) => {
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.arc(mx, my + 0.8, 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde047";
          ctx.beginPath();
          ctx.arc(mx, my, 5.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fef9c3";
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-13, -9, 26, 18, 3);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "platinum_bar") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.moveTo(-12, 7);
        ctx.lineTo(13, 7);
        ctx.lineTo(10, -5);
        ctx.lineTo(-9, -5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#64748b";
        ctx.beginPath();
        ctx.moveTo(-13, 6);
        ctx.lineTo(13, 6);
        ctx.lineTo(9.5, -6);
        ctx.lineTo(-9.5, -6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#e2e8f0";
        ctx.beginPath();
        ctx.moveTo(-10.5, 3);
        ctx.lineTo(10.5, 3);
        ctx.lineTo(7.5, -5);
        ctx.lineTo(-7.5, -5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ffffff";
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
      } else if (id === "gold_stack") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-12, -8, 26, 19);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-13, -9, 26, 18, 2.5);
        ctx.fill();
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-10.5, -6.5, 21, 13);
        [-4.2, 0, 4.2].forEach((by) => {
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(-8.5, by - 1.6, 17, 3.2);
          ctx.fillStyle = "#fef08a";
          ctx.fillRect(-6, by - 1.6, 5, 1.4);
        });
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-13, -9, 26, 18, 2.5);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else if (id === "treasury_plates") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-12, -8, 26, 18);
        ctx.fillStyle = "#92400e";
        ctx.fillRect(-13, -9, 22, 14);
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 1;
        ctx.strokeRect(-13, -9, 22, 14);
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(-9, -5, 22, 14);
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-9, -5, 22, 14);
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(2, -5);
        ctx.lineTo(2, 9);
        ctx.moveTo(-9, 2);
        ctx.lineTo(13, 2);
        ctx.stroke();
        ctx.fillStyle = "#fef3c7";
        ctx.font = "900 5.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", -3.5, -1.5);
        ctx.fillText("$", 7.5, 5.5);
        strokeWhiteGlow(() => {
          ctx.beginPath();
          ctx.roundRect(-13, -9, 26, 18, 2);
          ctx.stroke();
        }, t, x, isHotDemand);
      } else {
        ctx.fillStyle = "#f5b942";
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawLootFixture(id, x, y, taken, t, facing) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-20, -11, 42, 26);
        ctx.fillStyle = "#5c4033";
        ctx.beginPath();
        ctx.roundRect(-21, -13, 42, 26, 3);
        ctx.fill();
        ctx.strokeStyle = "#8d6e63";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#795548";
        ctx.fillRect(-19, -11, 38, 6);
        ctx.fillStyle = "#1f2937";
        ctx.fillRect(-13, -7, 26, 16);
        ctx.strokeStyle = "#4b5563";
        ctx.lineWidth = 1;
        ctx.strokeRect(-13, -7, 26, 16);
        if (taken) {
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(-10, 6, 20, 8);
          ctx.strokeStyle = "#64748b";
          ctx.strokeRect(-10, 6, 20, 8);
        }
      } else if (id === "atm_cash") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-18, -17, 38, 36);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-19, -19, 38, 36, 4);
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = taken ? "#0f172a" : "#0ea5e9";
        ctx.fillRect(-13, -14, 26, 12);
        if (!taken) {
          ctx.fillStyle = "#bae6fd";
          ctx.fillRect(-10, -11, 14, 2);
          ctx.fillRect(-10, -7, 10, 2);
        }
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-12, 2, 13, 10);
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(-10, 4, 3, 2);
        ctx.fillRect(-5, 4, 3, 2);
        ctx.fillRect(-10, 8, 3, 2);
        ctx.fillRect(-5, 8, 3, 2);
        ctx.fillStyle = "#090d14";
        ctx.fillRect(4, 3, 9, 8);
        ctx.strokeStyle = taken ? "#475569" : "#22c55e";
        ctx.lineWidth = 1;
        ctx.strokeRect(4, 3, 9, 8);
      } else if (id === "phone_box") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-20, -13, 42, 28);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-21, -15, 42, 28, 3);
        ctx.fill();
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = "#334155";
        ctx.fillRect(-18, -11, 36, 7);
        ctx.fillRect(-18, -1, 36, 10);
        ctx.strokeStyle = taken ? "rgba(148,163,184,0.28)" : "rgba(56,189,248,0.55)";
        ctx.lineWidth = 1;
        ctx.strokeRect(-7, -10, 14, 18);
      } else if (id === "gpu_crate") {
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fillRect(-21, -14, 44, 30);
        ctx.fillStyle = "#172033";
        ctx.beginPath();
        ctx.roundRect(-22, -16, 44, 30, 3);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = taken ? "rgba(100,116,139,0.3)" : "rgba(56,189,248,0.6)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -12, 36, 22);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-16, -9, 32, 3);
        ctx.fillRect(-16, 4, 32, 3);
      } else if (id === "watch_tray") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-18, -16, 38, 34);
        ctx.fillStyle = "#3b2333";
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 34, 3);
        ctx.fill();
        ctx.fillStyle = "#581c3f";
        ctx.fillRect(-14, -13, 28, 24);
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
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-18, -17, 38, 36);
        ctx.fillStyle = "#272338";
        ctx.beginPath();
        ctx.roundRect(-19, -19, 38, 36, 5);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#c084fc";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#171324";
        ctx.fillRect(-13, -13, 26, 24);
        ctx.fillStyle = "#e2e8f0";
        [[-14, -14], [11, -14], [-14, 9], [11, 9]].forEach(([cx, cy]) => {
          ctx.fillRect(cx, cy, 3, 3);
        });
      } else if (id === "gold_bar") {
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-20, -14, 42, 30);
        ctx.fillStyle = "#292524";
        ctx.beginPath();
        ctx.roundRect(-21, -16, 42, 30, 3);
        ctx.fill();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#44403c";
        ctx.fillRect(-17, -11, 34, 4);
        ctx.fillRect(-17, 5, 34, 4);
        if (!taken) {
          ctx.strokeStyle = "rgba(245,185,66,0.45)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-18, -13, 36, 24);
        }
      } else if (id === "bearer_bonds") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-19, -15, 40, 32);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-20, -17, 40, 32, 4);
        ctx.fill();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = taken ? "#0f172a" : "#1e293b";
        ctx.fillRect(-15, -12, 30, 22);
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
        ctx.save();
        if (facing != null) ctx.rotate(facing - Math.PI / 2);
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
        ctx.restore();
      } else if (id === "armored_bag") {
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
      } else if (id === "tablet_slate") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-20, -13, 42, 28);
        ctx.fillStyle = "#172033";
        ctx.beginPath();
        ctx.roundRect(-21, -15, 42, 28, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#7dd3fc";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#243247";
        ctx.fillRect(-17, -11, 34, 20);
      } else if (id === "camera_rig") {
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.fillRect(-19, -14, 40, 30);
        ctx.fillStyle = "#111827";
        ctx.beginPath();
        ctx.roundRect(-20, -16, 40, 30, 4);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-15, -11, 30, 20);
      } else if (id === "drone_pack") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.arc(1, 2, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#06b6d4";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.strokeStyle = taken ? "rgba(100,116,139,0.25)" : "rgba(34,211,238,0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
      } else if (id === "server_blade") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-21, -14, 44, 30);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.roundRect(-22, -16, 44, 30, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#67e8f9";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-18, -11, 36, 4);
        ctx.fillRect(-18, 5, 36, 4);
      } else if (id === "gold_bracelet") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(-18, -16, 38, 34);
        ctx.fillStyle = "#3b2333";
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 34, 3);
        ctx.fill();
        ctx.fillStyle = "#581c3f";
        ctx.fillRect(-14, -13, 28, 24);
        ctx.strokeStyle = taken ? "rgba(249,168,212,0.25)" : "rgba(249,168,212,0.72)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -17, 36, 32);
      } else if (id === "ruby_ring") {
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.fillRect(-18, -16, 38, 34);
        ctx.fillStyle = "#2b1620";
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 34, 4);
        ctx.fill();
        ctx.fillStyle = "#4c1d2e";
        ctx.fillRect(-14, -13, 28, 24);
        ctx.strokeStyle = taken ? "rgba(251,113,133,0.25)" : "rgba(251,113,133,0.75)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-18, -17, 36, 32);
      } else if (id === "emerald_brooch") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(-18, -17, 38, 36);
        ctx.fillStyle = "#162a24";
        ctx.beginPath();
        ctx.roundRect(-19, -19, 38, 36, 5);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#34d399";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#064e3b";
        ctx.fillRect(-13, -13, 26, 24);
      } else if (id === "faberge_egg") {
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-19, -17, 40, 36);
        ctx.fillStyle = "#231433";
        ctx.beginPath();
        ctx.roundRect(-20, -19, 40, 36, 5);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#c084fc";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#3b1757";
        ctx.fillRect(-14, -13, 28, 24);
        ctx.fillStyle = "#fbbf24";
        [[-15, -14], [12, -14], [-15, 9], [12, 9]].forEach(([cx, cy]) => {
          ctx.fillRect(cx, cy, 3, 3);
        });
      } else if (id === "bullion_medals") {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(-19, -14, 40, 30);
        ctx.fillStyle = "#292018";
        ctx.beginPath();
        ctx.roundRect(-20, -16, 40, 30, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#fde047";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-15, -11, 30, 20);
      } else if (id === "platinum_bar") {
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.fillRect(-20, -14, 42, 30);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-21, -16, 42, 30, 3);
        ctx.fill();
        ctx.strokeStyle = taken ? "#475569" : "#e2e8f0";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#475569";
        ctx.fillRect(-17, -11, 34, 4);
        ctx.fillRect(-17, 5, 34, 4);
      } else if (id === "gold_stack") {
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-20, -15, 42, 32);
        ctx.fillStyle = "#292524";
        ctx.beginPath();
        ctx.roundRect(-21, -17, 42, 32, 4);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#f59e0b";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#1c1917";
        ctx.fillRect(-15, -11, 30, 20);
      } else if (id === "treasury_plates") {
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-20, -15, 42, 32);
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.roundRect(-21, -17, 42, 32, 4);
        ctx.fill();
        ctx.strokeStyle = taken ? "#64748b" : "#fbbf24";
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-15, -12, 30, 22);
      }

      ctx.restore();
    }

    function drawCashMachineLoot(id, x, y, taken, isHotDemand, t, facing) {
      ctx.save();
      ctx.translate(x, y);

      if (id === "register_cash") {
        ctx.save();
        if (facing != null) ctx.rotate(facing + Math.PI / 2);
        if (!taken) {
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.fillRect(-13, -9, 28, 20);

          // Intact cash register body (28x20) — bottom half muted like busted (#475569)
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 20, 3);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.3;
          ctx.stroke();

          // Clean top-half bright green border (#4ade80), no glow
          ctx.save();
          ctx.beginPath();
          ctx.rect(-16, -12, 32, 12);
          ctx.clip();
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 20, 3);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#f1f5f9";
          ctx.fillRect(-11, -14, 7, 5);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(-9.5, -12.5, 4, 1);

          ctx.fillStyle = "#166534";
          ctx.fillRect(-10, -7, 16, 7);
          ctx.fillStyle = "#86efac";
          ctx.font = "900 7px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("$", -2, -3.5);

          ctx.fillStyle = "#cbd5e1";
          for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 3; col++) {
              ctx.fillRect(7.5 + col * 2, -6.5 + row * 3, 1.4, 1.8);
            }
          }

          ctx.fillStyle = "#334155";
          ctx.fillRect(-11, 3, 22, 5);
          ctx.fillStyle = "#4ade80";
          ctx.beginPath();
          ctx.arc(8, 5.5, 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(-13, -9, 28, 20);

          ctx.save();
          ctx.rotate(0.08);
          ctx.fillStyle = "#111827";
          ctx.fillRect(-11, 5, 22, 9);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.strokeRect(-11, 5, 22, 9);
          ctx.strokeStyle = "#334155";
          ctx.beginPath();
          ctx.moveTo(-4, 5);
          ctx.lineTo(-4, 14);
          ctx.moveTo(4, 5);
          ctx.lineTo(4, 14);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 18, 3);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.3;
          ctx.stroke();

          ctx.save();
          ctx.translate(-8, -11);
          ctx.rotate(-0.35);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(-3, -3, 6, 4);
          ctx.restore();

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

          ctx.fillStyle = "#475569";
          ctx.fillRect(8, -6, 1.4, 1.8);
          ctx.fillRect(10, -3, 1.4, 1.8);
        }
        ctx.restore();
      } else if (id === "atm_cash") {
        const ang = facing != null ? facing : Math.PI / 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const isSide = Math.abs(dx) > Math.abs(dy);
        const isBack = !isSide && dy < 0;

        if (isBack) {
          // Back view (facing North)
          if (!taken) {
            ctx.fillStyle = "rgba(0,0,0,0.42)";
            ctx.fillRect(-16, -14, 34, 32);

            // Subtle cyan screen light peek at top edge
            ctx.fillStyle = "rgba(14, 165, 233, 0.28)";
            ctx.fillRect(-11, -16.5, 22, 1.5);

            // Steel ATM cabinet (34x32)
            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.roundRect(-17, -16, 34, 32, 4);
            ctx.fill();
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Clean top-half bright green border (#4ade80), visible on back view
            ctx.save();
            ctx.beginPath();
            ctx.rect(-19, -18, 38, 18);
            ctx.clip();
            ctx.strokeStyle = "#4ade80";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-17, -16, 34, 32, 4);
            ctx.stroke();
            ctx.restore();

            // Steel top cap bevel
            ctx.fillStyle = "#334155";
            ctx.fillRect(-14, -14, 28, 5);

            // Recessed rear service access panel
            ctx.fillStyle = "#0f172a";
            ctx.fillRect(-12, -6, 24, 17);
            ctx.strokeStyle = "#334155";
            ctx.lineWidth = 1;
            ctx.strokeRect(-12, -6, 24, 17);

            // 3 horizontal cooling vent slats
            ctx.fillStyle = "#334155";
            ctx.fillRect(-8, -3, 14, 1.6);
            ctx.fillRect(-8, 0, 14, 1.6);
            ctx.fillRect(-8, 3, 14, 1.6);

            // Two left hinge tabs
            ctx.fillStyle = "#64748b";
            ctx.fillRect(-13.5, -3.5, 2.5, 4);
            ctx.fillRect(-13.5, 4.5, 2.5, 4);

            // Small right-side key-lock cylinder
            ctx.fillStyle = "#64748b";
            ctx.beginPath();
            ctx.arc(8.5, 2, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#090d14";
            ctx.fillRect(8, 0.8, 1, 2.4);

            // Small rear power/status LED
            ctx.fillStyle = "#4ade80";
            ctx.beginPath();
            ctx.arc(8.5, 7.5, 1.3, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = "rgba(0,0,0,0.38)";
            ctx.fillRect(-16, -14, 34, 32);

            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.roundRect(-17, -16, 34, 32, 4);
            ctx.fill();
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Steel top cap bevel
            ctx.fillStyle = "#334155";
            ctx.fillRect(-14, -14, 28, 5);

            // Open dark rear service cavity
            ctx.fillStyle = "#090d14";
            ctx.fillRect(-12, -6, 24, 17);
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1;
            ctx.strokeRect(-12, -6, 24, 17);

            // Bent/hanging rear access panel tilted off its hinge
            ctx.save();
            ctx.translate(-12, 11);
            ctx.rotate(0.32);
            ctx.fillStyle = "#334155";
            ctx.fillRect(0, -11, 18, 11);
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1;
            ctx.strokeRect(0, -11, 18, 11);
            ctx.restore();

            // Red cut wire and yellow spark
            ctx.strokeStyle = "#ef4444";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(4, -2);
            ctx.quadraticCurveTo(8, 3, 10, 7);
            ctx.stroke();
            ctx.fillStyle = "#facc15";
            ctx.beginPath();
            ctx.arc(10, 7, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (isSide) {
          // Side view (East faces right; West mirrors horizontally to face left)
          ctx.save();
          if (dx < 0) ctx.scale(-1, 1);

          if (!taken) {
            ctx.fillStyle = "rgba(0,0,0,0.42)";
            ctx.fillRect(-13, -14, 28, 32);

            // Cabinet profile (28x32)
            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.roundRect(-14, -16, 28, 32, 4);
            ctx.fill();
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Left/body side panel
            ctx.fillStyle = "#162032";
            ctx.fillRect(-11, -11, 12, 22);
            ctx.strokeStyle = "#334155";
            ctx.lineWidth = 1;
            ctx.strokeRect(-11, -11, 12, 22);

            // 3 small cooling vent slots on upper-rear side
            ctx.fillStyle = "#334155";
            ctx.fillRect(-9, -8, 8, 1.4);
            ctx.fillRect(-9, -5.5, 8, 1.4);
            ctx.fillRect(-9, -3, 8, 1.4);

            // Vertical cabinet seam
            ctx.strokeStyle = "#334155";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(4, -14);
            ctx.lineTo(4, 14);
            ctx.stroke();

            // Right-facing front fascia: recessed dark hood
            ctx.fillStyle = "#090d14";
            ctx.fillRect(5, -12, 8, 12);

            // Glowing cyan screen edge
            ctx.fillStyle = "#0ea5e9";
            ctx.fillRect(8, -11, 4.5, 10);
            ctx.fillStyle = "#bae6fd";
            ctx.fillRect(10.5, -9.5, 1.4, 7);

            // Green inverted-U arch wrapping only the upper front fascia / screen hood
            ctx.save();
            ctx.beginPath();
            ctx.rect(3, -18, 13, 18.5);
            ctx.clip();
            ctx.strokeStyle = "#4ade80";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(4.5, -16, 9.5, 19, 4);
            ctx.stroke();
            ctx.restore();

            // Sloped keypad shelf with key edge ticks
            ctx.fillStyle = "#334155";
            ctx.fillRect(5, 1, 9, 4);
            ctx.fillStyle = "#cbd5e1";
            ctx.fillRect(6.5, 2, 1.6, 1.4);
            ctx.fillRect(9.2, 2, 1.6, 1.4);
            ctx.fillRect(11.8, 2, 1.6, 1.4);

            // Lower dispenser/card bezel
            ctx.fillStyle = "#090d14";
            ctx.fillRect(6, 7, 7, 6);
          } else {
            ctx.fillStyle = "rgba(0,0,0,0.38)";
            ctx.fillRect(-13, -14, 28, 32);

            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.roundRect(-14, -16, 28, 32, 4);
            ctx.fill();
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Left/body side panel
            ctx.fillStyle = "#162032";
            ctx.fillRect(-11, -11, 12, 22);
            ctx.strokeStyle = "#334155";
            ctx.lineWidth = 1;
            ctx.strokeRect(-11, -11, 12, 22);

            // Dark shattered screen hood with crack lines
            ctx.fillStyle = "#090d14";
            ctx.fillRect(5, -12, 8, 12);
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(6, -11);
            ctx.lineTo(10, -6);
            ctx.lineTo(12.5, -2);
            ctx.moveTo(10, -6);
            ctx.lineTo(6.5, -3);
            ctx.stroke();

            // Pried-open lower cavity
            ctx.fillStyle = "#090d14";
            ctx.fillRect(5, 3, 9, 10);

            // Tilted hanging hatch
            ctx.save();
            ctx.translate(6, 13);
            ctx.rotate(0.45);
            ctx.fillStyle = "#334155";
            ctx.fillRect(0, -1, 10, 3.5);
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1;
            ctx.strokeRect(0, -1, 10, 3.5);
            ctx.restore();

            // Red wire and yellow spark protruding right
            ctx.strokeStyle = "#ef4444";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(8, 5);
            ctx.quadraticCurveTo(13, 6, 16, 9);
            ctx.stroke();
            ctx.fillStyle = "#facc15";
            ctx.beginPath();
            ctx.arc(16, 9, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        } else if (!taken) {
          ctx.fillStyle = "rgba(0,0,0,0.42)";
          ctx.fillRect(-16, -14, 34, 32);

          // Intact steel ATM body (34x32) — bottom half muted like busted (#475569)
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-17, -16, 34, 32, 4);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Clean top-half bright green border (#4ade80), no glow
          ctx.save();
          ctx.beginPath();
          ctx.rect(-19, -18, 38, 18);
          ctx.clip();
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-17, -16, 34, 32, 4);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#0ea5e9";
          ctx.fillRect(-12, -12, 24, 11);
          ctx.fillStyle = "#dcfce7";
          ctx.font = "900 8px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("$", -6, -6.5);
          ctx.fillStyle = "#bae6fd";
          ctx.fillRect(1, -9, 9, 2);
          ctx.fillRect(1, -5.5, 6, 2);

          ctx.fillStyle = "#0f172a";
          ctx.fillRect(-12, 2, 12, 10);
          ctx.fillStyle = "#cbd5e1";
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
              ctx.fillRect(-10.2 + c * 3.2, 3.6 + r * 2.8, 1.8, 1.6);
            }
          }

          ctx.fillStyle = "#090d14";
          ctx.fillRect(3, 2, 9, 3.5);
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 1;
          ctx.strokeRect(3, 2, 9, 3.5);

          ctx.fillStyle = "#090d14";
          ctx.fillRect(3, 8, 9, 4.5);
          ctx.strokeStyle = "#4ade80";
          ctx.strokeRect(3, 8, 9, 4.5);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.38)";
          ctx.fillRect(-16, -14, 34, 32);

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.roundRect(-17, -16, 34, 32, 4);
          ctx.fill();
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.4;
          ctx.stroke();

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

        if (item.def.id === "register_cash" || item.def.id === "atm_cash") {
          drawCashMachineLoot(item.def.id, item.x, item.y, item.taken, isHotDemand, t, item.facing);
          continue;
        }

        if (!item.onDesk) {
          drawLootFixture(item.def.id, item.x, item.y, item.taken, t, item.facing);
        }

        if (item.taken) continue;

        drawLootIcon(item.def.id, item.x, item.y, t, isHotDemand, item.facing);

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
        const style = c.style || (c.mode === "spin" ? "dome" : "standard");
        const halfAng = c.halfAngle || 0.34;
        if (c.disabled) {
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.angle);
          ctx.fillStyle = "#334155";
          if (style === "dome") {
            ctx.beginPath();
            ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (style === "wide") {
            ctx.fillRect(-5, -6, 10, 12);
          } else if (style === "long") {
            ctx.fillRect(-6, -3.5, 16, 7);
          } else if (style === "fixed") {
            ctx.fillRect(-6, -5, 12, 10);
          } else {
            ctx.fillRect(-5, -4, 12, 8);
          }
          ctx.restore();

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
          halfAng,
          c.range,
          state.blueprint.walls,
          state.smokeClouds,
          state.lockedDoors,
          20
        );
        if (pts) {
          tracePolyPath(ctx, pts);
          if (style === "dome") {
            ctx.fillStyle = alert ? "rgba(248, 113, 113, 0.24)" : "rgba(56, 189, 248, 0.14)";
            ctx.strokeStyle = alert ? "rgba(248, 113, 113, 0.45)" : "rgba(56, 189, 248, 0.32)";
          } else if (style === "fixed") {
            ctx.fillStyle = alert ? "rgba(248, 113, 113, 0.28)" : "rgba(244, 63, 94, 0.14)";
            ctx.strokeStyle = alert ? "rgba(248, 113, 113, 0.5)" : "rgba(244, 63, 94, 0.34)";
          } else {
            ctx.fillStyle = alert ? "rgba(248, 113, 113, 0.24)" : "rgba(251, 146, 60, 0.13)";
            ctx.strokeStyle = alert ? "rgba(248, 113, 113, 0.45)" : "rgba(251, 146, 60, 0.25)";
          }
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        if (style === "dome") {
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = alert ? "#f87171" : "#38bdf8";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = alert ? "#fca5a5" : "#7dd3fc";
          ctx.beginPath();
          ctx.arc(4, 0, 2.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (style === "wide") {
          ctx.fillStyle = alert ? "#f87171" : "#fb923c";
          ctx.fillRect(-5, -6, 10, 12);
          ctx.fillStyle = alert ? "#fef2f2" : "#38bdf8";
          ctx.fillRect(4, -4.5, 2.2, 9);
        } else if (style === "long") {
          ctx.fillStyle = alert ? "#f87171" : "#f59e0b";
          ctx.fillRect(-6, -3.5, 16, 7);
          ctx.fillStyle = alert ? "#fecaca" : "#ef4444";
          ctx.beginPath();
          ctx.arc(9, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (style === "fixed") {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(-6, -5, 12, 10);
          ctx.strokeStyle = alert ? "#fca5a5" : "#f43f5e";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-6, -5, 12, 10);
          ctx.fillStyle = alert ? "#fecaca" : "#f43f5e";
          ctx.beginPath();
          ctx.arc(5, 0, 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = alert ? "#f87171" : "#fb923c";
          ctx.fillRect(-5, -4, 12, 8);
        }
        ctx.restore();
      }
    }

    function darkenColor(hex, factor = 0.52) {
      if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "#0f172a";
      const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
      const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
      const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
      return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    }

    const SHOP_UNIFORMS = {
      corner_store: { torso: "#16a34a", head: "#3f3f46", foot: "#18181b" },
      electronics:  { torso: "#0284c7", head: "#1e293b", foot: "#0f172a" },
      jewelry:      { torso: "#7e22ce", head: "#27272a", foot: "#18181b" },
      pawn_shop:    { torso: "#b45309", head: "#44403c", foot: "#292524" },
      atm_plaza:    { torso: "#0d9488", head: "#334155", foot: "#0f172a" },
      bank:         { torso: "#cbd5e1", head: "#1e293b", foot: "#0f172a" }
    };
    const DEFAULT_CIV_UNIFORM = { torso: "#475569", head: "#334155", foot: "#0f172a" };
    const ROLE_UNIFORM_FALLBACK = {
      jeweler: SHOP_UNIFORMS.jewelry,
      pawnbroker: SHOP_UNIFORMS.pawn_shop,
      attendant: SHOP_UNIFORMS.atm_plaza,
      teller: SHOP_UNIFORMS.bank
    };

    function drawCharacterModel(opts) {
      const {
        radius: r,
        walkPhase = 0,
        strideAmp = 0,
        torsoFill,
        torsoStroke: torsoStrokeOpt,
        torsoLineWidth = 1.1,
        headFill,
        headStroke: headStrokeOpt,
        headLineWidth = 1.1,
        handFill = "#e2e8f0",
        handStroke: handStrokeOpt,
        footFill = "#0f172a",
        handMode = "none",
        actionTime = 0,
        backpack = null,
        copCap = false
      } = opts;
      const torsoStroke = torsoStrokeOpt || darkenColor(torsoFill, 0.52);
      const headStroke = headStrokeOpt || darkenColor(headFill, 0.52);
      const handStroke = handStrokeOpt || darkenColor(handFill, 0.52);

      // 1. Feet (bottom layer, peeking out during walking/sneaking/sprinting)
      if (strideAmp > 0.04) {
        const swing = Math.sin(walkPhase) * (r * 0.56) * strideAmp;
        ctx.fillStyle = footFill;
        ctx.strokeStyle = darkenColor(footFill, 0.45);
        ctx.lineWidth = 1.0;

        ctx.beginPath();
        ctx.ellipse(swing, -r * 0.38, r * 0.42, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(-swing, r * 0.38, r * 0.42, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Subtle shoulder/torso sway synced with footsteps (reduced while aiming)
      const sway = strideAmp > 0.02 ? Math.sin(walkPhase) * (handMode === "aim" ? 0.04 : 0.11) * strideAmp : 0;
      ctx.save();
      ctx.rotate(sway);

      // 2. Backpack (player only, behind torso)
      if (backpack) {
        const bagFill = backpack.fill || (backpack.hasLoot ? "#92400e" : "#44403c");
        ctx.fillStyle = bagFill;
        ctx.fillRect(-r * 0.94, -r * 0.50, r * 0.52, r * 1.00);
        ctx.strokeStyle = backpack.hasLoot ? "#f5b942" : darkenColor(bagFill, 0.5);
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-r * 0.94, -r * 0.50, r * 0.52, r * 1.00);
      }

      // 3. Torso / Shoulders (middle layer)
      ctx.fillStyle = torsoFill;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.50, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = torsoStroke;
      ctx.lineWidth = torsoLineWidth;
      ctx.stroke();

      ctx.restore();

      // 4. Hands & Gun (only when performing an action, intimidated/raised, or aiming)
      if (handMode === "action") {
        const handR = r * 0.24;
        const a1 = Math.sin(actionTime * 11) * (r * 0.16);
        const a2 = Math.cos(actionTime * 11) * (r * 0.10);
        ctx.fillStyle = handFill;
        ctx.strokeStyle = handStroke;
        ctx.lineWidth = 1.2;

        ctx.beginPath();
        ctx.arc(r * 0.78 + a1, -r * 0.25 + a2 * 0.4, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r * 0.86 - a1, r * 0.25 - a2 * 0.4, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (handMode === "raised") {
        // Static raised hands (no animation) for intimidated civilians
        const handR = r * 0.24;
        ctx.fillStyle = handFill;
        ctx.strokeStyle = handStroke;
        ctx.lineWidth = 1.2;

        ctx.beginPath();
        ctx.arc(r * 0.72, -r * 0.62, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r * 0.72, r * 0.62, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (handMode === "aim") {
        // Gun barrel pointing straight forward along +x
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(r * 0.82, -r * 0.11, r * 1.12, r * 0.26);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.strokeRect(r * 0.82, -r * 0.11, r * 1.12, r * 0.26);

        // Two-handed grip
        const handR = r * 0.23;
        ctx.fillStyle = handFill;
        ctx.strokeStyle = handStroke;
        ctx.lineWidth = 1.2;

        ctx.beginPath();
        ctx.arc(r * 0.72, -r * 0.09, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r * 0.88, r * 0.08, handR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 5. Head (top layer)
      ctx.fillStyle = headFill;
      ctx.beginPath();
      ctx.arc(r * 0.08, 0, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = headStroke;
      ctx.lineWidth = headLineWidth;
      ctx.stroke();

      if (copCap) {
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(r * 0.08, 0, r * 0.48, -0.78, 0.78);
        ctx.lineTo(r * 0.24, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(r * 0.28, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawCivilians(state, view, isTitleBackdrop) {
      const { TUNING } = window.TF.config;
      const lotTypeById = Object.create(null);
      if (state.blueprint && Array.isArray(state.blueprint.lots)) {
        for (const l of state.blueprint.lots) {
          lotTypeById[l.id] = l.type;
        }
      }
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
        if (civ.knockoutTimer > 0) {
          const pct = Math.max(0, Math.min(1, civ.knockoutTimer / TUNING.civKnockoutDuration));
          ctx.fillStyle = "rgba(0,0,0,0.3)";
          ctx.beginPath();
          ctx.ellipse(civ.x + 1, civ.y + 2, civ.radius + 2, civ.radius - 1, 0.25, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(civ.x, civ.y, civ.radius + 7, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(civ.x, civ.y, civ.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.stroke();

          ctx.save();
          ctx.translate(civ.x, civ.y);
          ctx.rotate(civ.angle + 0.5);
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.ellipse(0, 0, civ.radius + 2, civ.radius - 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.strokeStyle = "#bae6fd";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(2, -4.5);
          ctx.lineTo(5, -2.5);
          ctx.moveTo(2, 4.5);
          ctx.lineTo(5, 2.5);
          ctx.stroke();
          ctx.restore();

          ctx.font = "800 10px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#38bdf8";
          ctx.fillText(`KO ${Math.ceil(civ.knockoutTimer)}s`, civ.x, civ.y - 22);
          continue;
        }
        const scared = civ.scaredTimer > 0;
        const calling = civ.calling;

        ctx.save();
        ctx.translate(civ.x + 2, civ.y + 3);
        ctx.rotate(civ.angle);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.ellipse(0, 0, civ.radius * 0.54, civ.radius * 0.96, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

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

        ctx.save();
        ctx.translate(civ.x, civ.y);
        ctx.rotate(civ.angle);

        const shopType = lotTypeById[civ.lotId];
        const uniform = SHOP_UNIFORMS[shopType] || ROLE_UNIFORM_FALLBACK[civ.role] || DEFAULT_CIV_UNIFORM;
        const civTorso = scared ? "#78350f" : calling ? "#991b1b" : uniform.torso;
        const civHead = scared ? "#92400e" : calling ? "#7f1d1d" : uniform.head;
        const civHand = scared ? "#fcd34d" : "#e2e8f0";
        drawCharacterModel({
          radius: civ.radius,
          walkPhase: civ.walkPhase || 0,
          strideAmp: civ.strideAmp || 0,
          torsoFill: civTorso,
          torsoStroke: scared ? "#fde68a" : calling ? "#f87171" : darkenColor(civTorso, 0.52),
          headFill: civHead,
          headStroke: scared ? "#fde68a" : calling ? "#fca5a5" : darkenColor(civHead, 0.52),
          handFill: civHand,
          handStroke: darkenColor(civHand, 0.52),
          footFill: uniform.foot,
          handMode: scared ? "raised" : calling ? "action" : "none",
          actionTime: state.time || 0
        });
        ctx.restore();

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

    function drawDoorOpening(x, y, w, h, orientation, variant, inwardDir, showLeaves = true) {
      const isDouble = variant === "double";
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

        const capW = 3;
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, capW, h);
        ctx.fillRect(x + w - capW, y, capW, h);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x, y, capW, h);
        ctx.strokeRect(x + w - capW, y, capW, h);

        if (showLeaves) {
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
            ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + w / 2, y + 2);
            ctx.lineTo(x + w / 2, y + h - 2);
            ctx.stroke();
          }
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y);
        ctx.lineTo(x + 0.5, y + h);
        ctx.moveTo(x + w - 0.5, y);
        ctx.lineTo(x + w - 0.5, y + h);
        ctx.stroke();

        const capH = 3;
        ctx.fillStyle = "#334155";
        ctx.fillRect(x, y, w, capH);
        ctx.fillRect(x, y + h - capH, w, capH);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x, y, w, capH);
        ctx.strokeRect(x, y + h - capH, w, capH);

        if (showLeaves) {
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
            ctx.strokeStyle = "rgba(226, 232, 240, 0.3)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 2, y + h / 2);
            ctx.lineTo(x + w - 2, y + h / 2);
            ctx.stroke();
          }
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
          drawDoorOpening(id.x - id.w / 2, id.y, id.w, wt, "h", id.variant, 1, false);
        } else {
          drawDoorOpening(id.x, id.y - id.w / 2, wt, id.w, "v", id.variant, 1, false);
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
          ctx.strokeStyle = "rgba(52, 211, 153, 0.42)";
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.h - 2);
          ctx.setLineDash([]);
          continue;
        }

        ctx.fillStyle = "#451a03";
        ctx.fillRect(d.x, d.y, d.w, d.h);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2.2;
        ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.h - 2);

        if (isDouble) {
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
          ctx.fillStyle = "#fcd34d";
          if (d.orientation === "v") {
            ctx.fillRect(cx - 2, cy + 10, 4, 4);
          } else {
            ctx.fillRect(cx + 10, cy - 2, 4, 4);
          }
        }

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

        if (d.isExterior && !window.TF.sim.isBuildingSecurityDisabled(state, d.lotId, cx, cy)) {
          const pulse = 0.55 + Math.sin(state.time * 7) * 0.45;
          const ledX = d.orientation === "v" ? d.x + d.w - 3 : d.x + 4;
          const ledY = d.orientation === "v" ? d.y + 4 : d.y + 3;
          ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ledX, ledY, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#7f1d1d";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    function drawSecurityPanels(state, view) {
      for (const sp of state.securityPanels || []) {
        const size = sp.size || 14;
        const x0 = sp.x - size / 2;
        const y0 = sp.y - size / 2;
        if (view && !rectInView(x0 - 4, y0 - 4, size + 8, size + 8, view)) continue;

        ctx.fillStyle = sp.disabled ? "#64748b" : "#f97316";
        ctx.fillRect(x0, y0, size, size);

        ctx.fillStyle = sp.disabled ? "#475569" : "#fb923c";
        ctx.fillRect(x0 + 3, y0 + 3, size - 6, size - 6);

        ctx.strokeStyle = sp.disabled ? "#334155" : "#9a3412";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0, y0, size, size);
      }
    }

    function drawCops(state, copPolys, isTitleBackdrop) {
      const { TUNING } = window.TF.config;
      const { castVisionRay } = window.TF.geom;
      for (const cop of state.cops) {
        if (isPointHiddenInRoom(state, cop.x, cop.y, isTitleBackdrop)) continue;
        if (cop.dead) {
          ctx.fillStyle = "rgba(153, 27, 27, 0.55)";
          ctx.beginPath();
          ctx.ellipse(cop.x, cop.y + 1, cop.radius + 6, cop.radius + 2, 0.15, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#172554";
          ctx.beginPath();
          ctx.arc(cop.x, cop.y, cop.radius - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#7f1d1d";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cop.x - 4.5, cop.y - 4.5);
          ctx.lineTo(cop.x + 4.5, cop.y + 4.5);
          ctx.moveTo(cop.x + 4.5, cop.y - 4.5);
          ctx.lineTo(cop.x - 4.5, cop.y + 4.5);
          ctx.stroke();
          continue;
        }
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

        if (chasing) {
          const redOn = Math.sin(cop.sirenPhase) > 0;
          ctx.fillStyle = redOn ? "rgba(239, 68, 68, 0.26)" : "rgba(59, 130, 246, 0.26)";
          ctx.beginPath();
          ctx.arc(cop.x, cop.y, 26, 0, Math.PI * 2);
          ctx.fill();
        }

        if (cop.aiming) {
          const laserD = castVisionRay(
            cop.x,
            cop.y,
            cop.angle,
            TUNING.copGunRange,
            state.blueprint.walls,
            [],
            state.lockedDoors
          );
          ctx.save();
          ctx.strokeStyle = "rgba(248, 113, 113, 0.45)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(cop.x + Math.cos(cop.angle) * (cop.radius + 6), cop.y + Math.sin(cop.angle) * (cop.radius + 6));
          ctx.lineTo(cop.x + Math.cos(cop.angle) * laserD, cop.y + Math.sin(cop.angle) * laserD);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        ctx.save();
        ctx.translate(cop.x + 2, cop.y + 3);
        ctx.rotate(cop.angle);
        ctx.fillStyle = "rgba(0,0,0,0.36)";
        ctx.beginPath();
        ctx.ellipse(0, 0, cop.radius * 0.54, cop.radius * 0.96, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const copDoingAction = Boolean(
          (cop.breachDoorId && cop.breachProgress > 0) || cop.captureProgress > 0.02
        );
        ctx.save();
        ctx.translate(cop.x, cop.y);
        ctx.rotate(cop.angle);
        drawCharacterModel({
          radius: cop.radius,
          walkPhase: cop.walkPhase || 0,
          strideAmp: cop.strideAmp || 0,
          torsoFill: "#1e3a8a",
          torsoStroke: chasing ? "#f87171" : darkenColor("#1e3a8a", 0.52),
          headFill: "#172554",
          headStroke: chasing ? "#fca5a5" : darkenColor("#172554", 0.52),
          handFill: "#e2e8f0",
          handStroke: darkenColor("#e2e8f0", 0.52),
          handMode: cop.aiming ? "aim" : copDoingAction ? "action" : "none",
          actionTime: state.time || 0,
          copCap: true
        });
        ctx.restore();

        if (cop.breachDoorId && cop.breachProgress > 0) {
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(
            cop.x,
            cop.y,
            cop.radius + 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * Math.min(1, cop.breachProgress)
          );
          ctx.stroke();
          ctx.font = "900 10px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#38bdf8";
          ctx.fillText("BREACH", cop.x, cop.y - 23);
        } else if (cop.captureProgress > 0.02) {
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

      ctx.save();
      ctx.translate(p.x + 2, p.y + 4);
      ctx.rotate(p.angle);
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 0.54, p.radius * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (p.dashTimer > 0) {
        ctx.fillStyle = "rgba(245, 185, 66, 0.3)";
        ctx.beginPath();
        ctx.arc(p.x - p.dashDirX * 14, p.y - p.dashDirY * 14, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      const playerDoingAction = Boolean(
        p.activeAction && p.activeAction.kind !== "extract" && p.activeAction.kind !== "leave_hideout"
      );
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const app = p.appearance || window.TF.config.PLAYER_APPEARANCE_DEFAULTS;
      drawCharacterModel({
        radius: p.radius,
        walkPhase: p.walkPhase || 0,
        strideAmp: p.strideAmp || 0,
        torsoFill: app.body,
        torsoStroke: p.hitFlashTimer > 0 ? "#ef4444" : p.sneaking ? "#60a5fa" : darkenColor(app.body, 0.52),
        torsoLineWidth: 1.1,
        headFill: app.head,
        headStroke: p.hitFlashTimer > 0 ? "#ef4444" : p.sneaking ? "#93c5fd" : darkenColor(app.head, 0.52),
        headLineWidth: 1.1,
        handFill: "#e2e8f0",
        handStroke: darkenColor("#e2e8f0", 0.52),
        footFill: app.shoes,
        handMode: p.aiming ? "aim" : playerDoingAction ? "action" : "none",
        actionTime: state.time || 0,
        backpack: { hasLoot: p.bag.length > 0, fill: app.backpack }
      });
      ctx.restore();

      if (p.activeAction) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 11, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle =
          p.activeAction.kind === "fence"
            ? "#34d399"
            : p.activeAction.kind === "lockpick" || p.activeAction.kind === "pickup_prop"
            ? "#38bdf8"
            : p.activeAction.kind === "panel"
            ? "#fb923c"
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

    function drawCampfire(x, y, t, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;

      // Scorched ash pit & warm ground glow
      ctx.fillStyle = "rgba(18, 14, 11, 0.72)";
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(249, 115, 22, 0.16)";
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();

      // Ring of 9 river stones
      const stoneCount = 9;
      for (let i = 0; i < stoneCount; i++) {
        const ang = (i / stoneCount) * Math.PI * 2;
        const sx = Math.cos(ang) * 16.5;
        const sy = Math.sin(ang) * 16.5;
        const rx = 4.6 + (i % 3) * 0.7;
        const ry = 3.8 + ((i + 1) % 2) * 0.8;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + 0.4);
        ctx.fillStyle = i % 2 === 0 ? "#64748b" : "#57534e";
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#292524";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "rgba(226, 232, 240, 0.22)";
        ctx.beginPath();
        ctx.ellipse(-1, -1, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Crossed charred logs
      const logAngles = [-0.55, 0.55, 1.52];
      for (let i = 0; i < logAngles.length; i++) {
        ctx.save();
        ctx.rotate(logAngles[i]);
        ctx.fillStyle = i === 0 ? "#5c3a21" : i === 1 ? "#452c19" : "#3a2517";
        ctx.beginPath();
        ctx.roundRect(-12, -2.8, 24, 5.6, 2.2);
        ctx.fill();
        ctx.strokeStyle = "#1c1917";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }

      // Ember bed
      const flick1 = Math.sin(t * 11.5) * 1.4;
      const flick2 = Math.cos(t * 15.2 + 1.1) * 1.2;
      ctx.fillStyle = "rgba(234, 88, 12, 0.82)";
      ctx.beginPath();
      ctx.arc(0, 0, 7.5 + flick1 * 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Layered flames
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(0, -13 - flick1);
      ctx.quadraticCurveTo(9, -3, 6.2, 5.5);
      ctx.quadraticCurveTo(0, 8.2, -6.2, 5.5);
      ctx.quadraticCurveTo(-9, -3, 0, -13 - flick1);
      ctx.fill();

      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.moveTo(flick2 * 0.6, -9.5 - flick2 * 0.8);
      ctx.quadraticCurveTo(5.8, -1.5, 4, 4);
      ctx.quadraticCurveTo(0, 5.8, -4, 4);
      ctx.quadraticCurveTo(-5.8, -1.5, flick2 * 0.6, -9.5 - flick2 * 0.8);
      ctx.fill();

      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(-flick2 * 0.25, 0.5, 2.8 + Math.abs(flick1) * 0.25, 0, Math.PI * 2);
      ctx.fill();

      // 4 rising ember sparks
      for (let i = 0; i < 4; i++) {
        const phase = (t * 0.85 + i * 0.25) % 1;
        const ex = Math.sin(t * 4.2 + i * 2.1) * (4 + phase * 6);
        const ey = -4 - phase * 18;
        ctx.fillStyle = `rgba(254, 215, 170, ${(1 - phase).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.1 + (1 - phase) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawShootingTarget(x, y, t, hitFlash = 0, wobble = 0, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;

      // Ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
      ctx.beginPath();
      ctx.ellipse(2, 11, 14, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Steel tripod stand
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(-10, 12);
      ctx.moveTo(0, 4);
      ctx.lineTo(10, 12);
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 13);
      ctx.stroke();

      // Expanding golden ring on hit
      if (hitFlash > 0) {
        const progress = 1 - Math.min(1, hitFlash / 0.35);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - progress).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, -1, 15 + progress * 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bullseye plate with wobble
      const ox = Math.sin(t * 52) * wobble * 3.5;
      ctx.translate(ox, -1);

      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(0, 0, 8.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Brass bell cap on top
      ctx.fillStyle = "#f5b942";
      ctx.beginPath();
      ctx.arc(0, -14.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      if (hitFlash > 0) {
        ctx.fillStyle = `rgba(254, 240, 138, ${(Math.min(1, hitFlash / 0.35) * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawLawnChair(x, y, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);

      // Soft ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
      ctx.beginPath();
      ctx.ellipse(2, 4, 15, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rear tubular aluminum legs peeking slightly behind
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-11, -10);
      ctx.lineTo(-11, 10);
      ctx.moveTo(11, -10);
      ctx.lineTo(11, 10);
      ctx.stroke();

      // Striped webbed seat (top-down facing south)
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-10, -2, 20, 12, 2.5);
      ctx.clip();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-10, -2, 20, 12);
      ctx.fillStyle = "#0ea5e9";
      for (let sx = -10; sx < 10; sx += 5) {
        ctx.fillRect(sx, -2, 2.6, 12);
      }
      ctx.restore();
      ctx.strokeStyle = "#0369a1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-10, -2, 20, 12, 2.5);
      ctx.stroke();

      // Striped webbed backrest
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-10, -11, 20, 9.5, 2.5);
      ctx.clip();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-10, -11, 20, 9.5);
      ctx.fillStyle = "#0284c7";
      for (let sx = -10; sx < 10; sx += 5) {
        ctx.fillRect(sx, -11, 2.6, 9.5);
      }
      ctx.restore();
      ctx.strokeStyle = "#0369a1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-10, -11, 20, 9.5, 2.5);
      ctx.stroke();

      // Bright aluminum frame & plastic armrests
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-12, -9);
      ctx.lineTo(-12, 9);
      ctx.moveTo(12, -9);
      ctx.lineTo(12, 9);
      ctx.stroke();

      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.roundRect(-13.8, -5, 3.6, 13, 1.5);
      ctx.roundRect(10.2, -5, 3.6, 13, 1.5);
      ctx.fill();

      ctx.restore();
    }

    function drawLawnFlamingo(x, y, t, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);

      // Soft shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.beginPath();
      ctx.ellipse(3, 7, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Thin wire legs
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-2, 1);
      ctx.lineTo(-3, 9);
      ctx.moveTo(2, 1);
      ctx.lineTo(3, 8);
      ctx.lineTo(0, 5);
      ctx.stroke();

      // Subtle sway in the breeze
      const sway = Math.sin(t * 2.2 + x * 0.08 + y * 0.05) * 0.6;

      // Tail feathers
      ctx.fillStyle = "#db2777";
      ctx.beginPath();
      ctx.ellipse(-8.5, -1, 4.5, 3.2, 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Vibrant pink oval body
      ctx.fillStyle = "#ec4899";
      ctx.beginPath();
      ctx.ellipse(-1, -1, 8.5, 6.2, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#be185d";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Lighter pink wing highlight
      ctx.fillStyle = "#fbcfe8";
      ctx.beginPath();
      ctx.ellipse(-2.5, -2.5, 4.8, 2.8, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Graceful curved neck
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 3.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(5, -2);
      ctx.bezierCurveTo(10, -5, 9 + sway, -12, 4.5 + sway, -13.5);
      ctx.stroke();

      // Head
      const hx = 4.5 + sway;
      const hy = -13.5;
      ctx.fillStyle = "#f472b6";
      ctx.beginPath();
      ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Beak (white base + black tip)
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(hx + 2, hy - 1.2);
      ctx.lineTo(hx + 7.2, hy + 0.8);
      ctx.lineTo(hx + 2, hy + 1.8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.moveTo(hx + 5.2, hy + 0.1);
      ctx.lineTo(hx + 7.8, hy + 1.6);
      ctx.lineTo(hx + 4.8, hy + 1.4);
      ctx.closePath();
      ctx.fill();

      // Tiny eye
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(hx + 1.1, hy - 0.6, 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawHideoutItems(state, view) {
      const items = state.hideoutItems || [];
      if (!items.length) return;
      for (const it of items) {
        if (!it.placed) continue;
        if (view && !circleInView(it.x, it.y, 44, view)) continue;
        if (it.id === "campfire") {
          drawCampfire(it.x, it.y, state.time, 1);
        } else if (it.id === "shooting_target") {
          drawShootingTarget(it.x, it.y, state.time, it.hitFlash || 0, it.wobble || 0, 1);
        } else if (it.id === "lawn_chair") {
          drawLawnChair(it.x, it.y, 1);
        } else if (it.id === "lawn_flamingo") {
          drawLawnFlamingo(it.x, it.y, state.time, 1);
        }
      }
    }

    function drawPlacementGhost(state) {
      const pl = state.placement;
      if (!pl) return;
      if (pl.kind === "shed") {
        const size = pl.size || 200;
        const half = size / 2;
        const sx = pl.x - half;
        const sy = pl.y - half;
        const wt = 10;
        const dw = 44;
        ctx.save();
        ctx.fillStyle = pl.valid ? "rgba(52, 211, 153, 0.16)" : "rgba(248, 113, 113, 0.18)";
        ctx.strokeStyle = pl.valid ? "#34d399" : "#f87171";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.fillRect(sx, sy, size, size);
        ctx.strokeRect(sx, sy, size, size);
        ctx.setLineDash([]);

        // Preview 4 walls with centered 44px doorway gaps
        const isMetalShed = Boolean(
          state.blueprint &&
          state.blueprint.hideoutUpgrades &&
          state.blueprint.hideoutUpgrades.shed &&
          state.blueprint.hideoutUpgrades.shed.upgrades &&
          state.blueprint.hideoutUpgrades.shed.upgrades.metal
        );
        const wallColor = pl.valid
          ? isMetalShed
            ? "rgba(148, 163, 184, 0.78)"
            : "rgba(110, 80, 56, 0.72)"
          : "rgba(185, 68, 68, 0.62)";
        ctx.fillStyle = wallColor;
        const segLen = (size - dw) / 2;
        // N
        ctx.fillRect(sx, sy, segLen, wt);
        ctx.fillRect(sx + segLen + dw, sy, segLen, wt);
        // S
        ctx.fillRect(sx, sy + size - wt, segLen, wt);
        ctx.fillRect(sx + segLen + dw, sy + size - wt, segLen, wt);
        // W
        ctx.fillRect(sx, sy + wt, wt, segLen - wt);
        ctx.fillRect(sx, sy + segLen + dw, wt, segLen - wt);
        // E
        ctx.fillRect(sx + size - wt, sy + wt, wt, segLen - wt);
        ctx.fillRect(sx + size - wt, sy + segLen + dw, wt, segLen - wt);

        ctx.textAlign = "center";
        ctx.font = "800 13px Segoe UI, sans-serif";
        ctx.fillStyle = pl.valid ? (isMetalShed ? "#bae6fd" : "#6ee7b7") : "#fca5a5";
        ctx.fillText(isMetalShed ? "METAL SHED" : "SHED", pl.x, pl.y + 4);
        ctx.restore();
        return;
      }
      const { HIDEOUT_ITEMS } = window.TF.config;
      const def = HIDEOUT_ITEMS[pl.itemId];
      const r = ((def && def.radius) || 16) + 8;

      ctx.save();
      ctx.fillStyle = pl.valid ? "rgba(52, 211, 153, 0.16)" : "rgba(248, 113, 113, 0.18)";
      ctx.strokeStyle = pl.valid ? "#34d399" : "#f87171";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      if (pl.itemId === "campfire") {
        drawCampfire(pl.x, pl.y, state.time, 0.62);
      } else if (pl.itemId === "shooting_target") {
        drawShootingTarget(pl.x, pl.y, state.time, 0, 0, 0.62);
      } else if (pl.itemId === "lawn_chair") {
        drawLawnChair(pl.x, pl.y, 0.62);
      } else if (pl.itemId === "lawn_flamingo") {
        drawLawnFlamingo(pl.x, pl.y, state.time, 0.62);
      }
    }

    function drawFx(state) {
      for (const n of state.noiseRings) {
        const a = Math.max(0, n.life / n.maxLife) * 0.45;
        ctx.strokeStyle = `rgba(226, 232, 240, ${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.stroke();
      }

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

      for (const tr of state.tracers || []) {
        const a = Math.max(0, tr.life / tr.maxLife);
        const isCrimson = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player";
        const isCopShot = tr.hitKind === "cop_shot";
        const isWindow = tr.hitKind === "window";
        const isTarget = tr.hitKind === "target";
        ctx.strokeStyle = isCrimson
          ? `rgba(239, 68, 68, ${a})`
          : isCopShot
            ? `rgba(251, 146, 60, ${a})`
            : isWindow
              ? `rgba(125, 211, 252, ${a})`
              : isTarget
                ? `rgba(253, 224, 71, ${a})`
                : tr.hit
                  ? `rgba(52, 211, 153, ${a})`
                  : `rgba(253, 224, 71, ${a})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();

        ctx.fillStyle = isCrimson
          ? `rgba(248, 113, 113, ${a})`
          : isCopShot
            ? `rgba(253, 186, 116, ${a})`
            : isWindow
              ? `rgba(224, 242, 254, ${a})`
              : isTarget
                ? `rgba(254, 240, 138, ${a})`
                : tr.hit
                  ? `rgba(110, 231, 183, ${a})`
                  : `rgba(254, 240, 138, ${a})`;
        ctx.beginPath();
        ctx.arc(tr.x2, tr.y2, tr.hit ? 7 * a + 2 : 4 * a + 1, 0, Math.PI * 2);
        ctx.fill();
      }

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
      if (bp.isHideout) {
        if (bp.leaveZone) {
          targets.push({
            x: bp.leaveZone.x + bp.leaveZone.w / 2,
            y: bp.leaveZone.y + bp.leaveZone.h / 2,
            label: "ROB",
            color: "#f5b942"
          });
        }
        if (bp.computerPoint) {
          targets.push({
            x: bp.computerPoint.x,
            y: bp.computerPoint.y,
            label: bp.shelterType === "luxury_rv" ? "COACH" : bp.shelterType === "tent" ? "TENT" : "RV",
            color: "#38bdf8"
          });
        }
      } else {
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
      const p = state.players[0];
      const size = 160;
      const x0 = vw - size - 16;
      const y0 = 14;
      const isDebug = Boolean(bp.isDebug);
      const scale = isDebug
        ? size / bp.world.width
        : size / Math.max(bp.world.width, bp.world.height);
      const viewWorldH = size / scale;
      const scrollY = isDebug
        ? Math.max(0, Math.min(bp.world.height - viewWorldH, p.y - viewWorldH / 2))
        : 0;

      ctx.save();
      ctx.translate(x0, y0);
      ctx.fillStyle = "rgba(10, 14, 22, 0.88)";
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, 10);
      ctx.fill();
      ctx.strokeStyle = isDebug ? "rgba(56, 189, 248, 0.45)" : "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(2, 2, size - 4, size - 4, 8);
      ctx.clip();

      ctx.save();
      if (scrollY > 0) ctx.translate(0, -scrollY * scale);

      if (bp.isHideout) {
        if (bp.yardRect) {
          const gLvl = bp.grassLevel || 0;
          ctx.fillStyle = gLvl >= 2 ? "#27542f" : gLvl === 1 ? "#234729" : "#1f3a24";
          ctx.fillRect(
            bp.yardRect.x * scale,
            bp.yardRect.y * scale,
            bp.yardRect.w * scale,
            bp.yardRect.h * scale
          );
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            bp.yardRect.x * scale,
            bp.yardRect.y * scale,
            bp.yardRect.w * scale,
            bp.yardRect.h * scale
          );
        }
        for (const z of bp.zones) {
          if (z.kind === "hideout_path" || z.kind === "dirt_path") {
            const pStyle = z.style || bp.pathStyle || "dirt";
            ctx.fillStyle = pStyle === "stone" ? "#8b939c" : pStyle === "paved" ? "#374151" : "#5c4e3d";
            ctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
          }
        }
        for (const l of bp.lots) {
          if ((l.type === "hideout_rv" || l.type === "hideout_tent" || l.type === "hideout_shed") && l.buildingRect) {
            ctx.fillStyle =
              l.type === "hideout_tent"
                ? "#849b76"
                : l.type === "hideout_shed"
                ? l.variant === "metal_shed"
                  ? "#94a3b8"
                  : "#9a6f47"
                : l.variant === "luxury_rv"
                ? "#334155"
                : "#cbd5e1";
            ctx.fillRect(
              l.buildingRect.x * scale,
              l.buildingRect.y * scale,
              l.buildingRect.w * scale,
              l.buildingRect.h * scale
            );
            if (l.variant === "luxury_rv") {
              ctx.strokeStyle = "#f5b942";
              ctx.lineWidth = 1.2;
              ctx.strokeRect(
                l.buildingRect.x * scale,
                l.buildingRect.y * scale,
                l.buildingRect.w * scale,
                l.buildingRect.h * scale
              );
            } else if (l.variant === "metal_shed") {
              ctx.strokeStyle = "#38bdf8";
              ctx.lineWidth = 1.2;
              ctx.strokeRect(
                l.buildingRect.x * scale,
                l.buildingRect.y * scale,
                l.buildingRect.w * scale,
                l.buildingRect.h * scale
              );
            }
          }
        }
        if (bp.computerPoint) {
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.arc(bp.computerPoint.x * scale, bp.computerPoint.y * scale, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        if (bp.safePoint) {
          ctx.fillStyle = "#f5b942";
          ctx.beginPath();
          ctx.arc(bp.safePoint.x * scale, bp.safePoint.y * scale, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        if (bp.closetPoint) {
          ctx.fillStyle = "#c084fc";
          ctx.beginPath();
          ctx.arc(bp.closetPoint.x * scale, bp.closetPoint.y * scale, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        if (bp.leaveZone) {
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(
            bp.leaveZone.x * scale,
            bp.leaveZone.y * scale,
            Math.max(5, bp.leaveZone.w * scale),
            Math.max(5, bp.leaveZone.h * scale)
          );
        }
        for (const it of state.hideoutItems || []) {
          if (!it.placed) continue;
          ctx.fillStyle =
            it.id === "campfire"
              ? "#fb923c"
              : it.id === "shooting_target"
              ? "#ef4444"
              : it.id === "lawn_chair"
              ? "#38bdf8"
              : it.id === "lawn_flamingo"
              ? "#f472b6"
              : "#cbd5e1";
          ctx.beginPath();
          ctx.arc(it.x * scale, it.y * scale, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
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

        if (bp.fenceZone) {
          ctx.fillStyle = "#34d399";
          ctx.fillRect(
            bp.fenceZone.x * scale,
            bp.fenceZone.y * scale,
            Math.max(5, bp.fenceZone.w * scale),
            Math.max(5, bp.fenceZone.h * scale)
          );
        }
        if (bp.extractZone) {
          ctx.fillStyle = "#f5b942";
          ctx.fillRect(
            bp.extractZone.x * scale,
            bp.extractZone.y * scale,
            Math.max(5, bp.extractZone.w * scale),
            Math.max(5, bp.extractZone.h * scale)
          );
        }

        for (const it of state.loot) {
          if (it.taken) continue;
          if (isPointHiddenInRoom(state, it.x, it.y, false)) continue;
          ctx.fillStyle = it.def.color;
          ctx.fillRect(it.x * scale - 1.5, it.y * scale - 1.5, 3, 3);
        }

        for (const civ of state.civilians || []) {
          if (civ.dead) continue;
          if (isPointHiddenInRoom(state, civ.x, civ.y, false)) continue;
          ctx.fillStyle = civ.knockoutTimer > 0 ? "#38bdf8" : civ.scaredTimer > 0 ? "#fde68a" : civ.calling ? "#f87171" : "#cbd5e1";
          ctx.fillRect(civ.x * scale - 1.5, civ.y * scale - 1.5, 3, 3);
        }

        for (const d of state.lockedDoors || []) {
          ctx.fillStyle = d.locked ? "#f59e0b" : "#34d399";
          ctx.fillRect(d.x * scale - 1, d.y * scale - 1, Math.max(4, d.w * scale), Math.max(2.5, d.h * scale));
        }

        for (const cop of state.cops) {
          if (cop.dead) continue;
          ctx.fillStyle = cop.state === "chase" ? "#ef4444" : "#60a5fa";
          ctx.beginPath();
          ctx.arc(cop.x * scale, cop.y * scale, cop.state === "chase" ? 3.2 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x * scale, p.y * scale, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      if (isDebug && bp.world.height > viewWorldH) {
        const trackH = size - 8;
        const thumbH = Math.max(12, (viewWorldH / bp.world.height) * trackH);
        const maxScroll = Math.max(1, bp.world.height - viewWorldH);
        const thumbY = 4 + (scrollY / maxScroll) * (trackH - thumbH);
        ctx.fillStyle = "rgba(56, 189, 248, 0.72)";
        ctx.fillRect(size - 5, thumbY, 2.5, thumbH);
      }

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
          const westVault = vaults.find(
            (v) => v.x >= z.x && v.x < z.x + westW && v.y >= z.y && v.y < z.y + z.h
          );
          const wy = westVault ? z.y + 118 : z.y;
          const wh = westVault ? z.h - 118 : z.h;
          const ex = innerExtra ? innerExtra.x + innerExtra.w + wt : z.x + z.w * 0.6;
          const ey = z.y + 118;
          const ew = z.x + z.w - ex;
          const eh = z.h - 118;
          stampLight(lightCtx, sprite, z.x + westW / 2, wy + wh * 0.52, Math.max(westW, wh) * 0.85, 0.86);
          stampLight(lightCtx, sprite, ex + ew / 2, ey + eh * 0.52, Math.max(ew, eh) * 0.88, 0.86);
        } else if (z.h > 600) {
          const innerExtra = extraRooms.find(
            (er) => er.x >= z.x && er.x < z.x + z.w && er.y >= z.y && er.y < z.y + z.h
          );
          const nh = innerExtra ? Math.max(80, innerExtra.y - wt - (z.y + 118)) : z.h * 0.28;
          const sy = innerExtra ? innerExtra.y + innerExtra.h + wt : z.y + z.h * 0.6;
          const southVault = vaults.find(
            (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= sy && v.y < z.y + z.h
          );
          const sh = southVault ? Math.max(60, southVault.y - wt - sy) : z.y + z.h - sy;
          stampLight(lightCtx, sprite, z.x + z.w / 2, z.y + 118 + nh / 2, Math.max(z.w, nh) * 0.85, 0.86);
          stampLight(lightCtx, sprite, z.x + z.w / 2, sy + sh * 0.5, Math.max(z.w, sh) * 0.85, 0.86);
        } else {
          const innerVaults = vaults.filter(
            (v) => v.x >= z.x && v.x < z.x + z.w && v.y >= z.y && v.y < z.y + z.h
          );
          const pub = getPublicFloorRect(z, innerVaults, wt);
          stampLight(lightCtx, sprite, pub.x + pub.w / 2, pub.y + pub.h * 0.5, Math.max(pub.w, pub.h) * 0.85, 0.86);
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
        } else if (z.h > 220) {
          stampLight(lightCtx, LIGHTS.vaultGold, z.x + z.w / 2, z.y + z.h * 0.32, 165, 0.88);
          stampLight(lightCtx, LIGHTS.vaultGold, z.x + z.w / 2, z.y + z.h * 0.68, 165, 0.88);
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

      lightCtx.setTransform(1, 0, 0, 1, 0, 0);
      lightCtx.globalCompositeOperation = "source-over";
      lightCtx.fillStyle = bp.isHideout ? "rgb(126, 140, 170)" : "rgb(104, 120, 154)";
      lightCtx.fillRect(0, 0, lw, lh);

      const scaleX = lw / w;
      const scaleY = lh / h;
      const tx = Math.round(w / 2 - camX);
      const ty = Math.round(h / 2 - camY);
      lightCtx.setTransform(scaleX, 0, 0, scaleY, tx * scaleX, ty * scaleY);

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
        } else if (pr.kind === "park_lamp") {
          if (circleInView(pr.x, pr.y, 90, view)) {
            stampLight(lightCtx, LIGHTS.sodium, pr.x, pr.y, 82, 0.36);
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y, 32, 0.34);
          }
        } else if (pr.kind === "statue" && pr.style === "monument") {
          if (circleInView(pr.x, pr.y, 95, view)) {
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y, 88, 0.34);
          }
        } else if (pr.kind === "van") {
          if (rectInView(pr.x - 20, pr.y - 40, pr.w + 170, pr.h + 80, view)) {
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
            const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
            stampLight(lightCtx, LIGHTS.sodium, pr.x + pr.w - 34, pr.y + pr.h / 2, 68, 0.22 + pulse * 0.28);
          }
        } else if (pr.kind === "gate_lamp") {
          if (circleInView(pr.x, pr.y, 130, view)) {
            stampLight(lightCtx, LIGHTS.sodium, pr.x, pr.y, 120, 0.56);
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y, 44, 0.48);
          }
        } else if (pr.kind === "path_lamp") {
          if (circleInView(pr.x, pr.y, 145, view)) {
            stampLight(lightCtx, LIGHTS.sodium, pr.x, pr.y, 135, 0.56);
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y, 48, 0.48);
          }
        } else if (pr.kind === "rv_porch_light") {
          if (circleInView(pr.x, pr.y, 140, view)) {
            stampLight(lightCtx, LIGHTS.sodium, pr.x, pr.y - 16, 125, 0.54);
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y - 8, 52, 0.52);
          }
        } else if (pr.kind === "tent_lantern") {
          if (circleInView(pr.x, pr.y, 110, view)) {
            stampLight(lightCtx, LIGHTS.sodium, pr.x, pr.y, 95, 0.52);
            stampLight(lightCtx, LIGHTS.warmCore, pr.x, pr.y, 38, 0.48);
          }
        } else if (pr.kind === "shed_metal_exterior") {
          if (rectInView(pr.x - 80, pr.y - 80, pr.w + 160, pr.h + 160, view)) {
            const scs = [
              [pr.x + 5, pr.y + 5],
              [pr.x + pr.w - 5, pr.y + 5],
              [pr.x + 5, pr.y + pr.h - 5],
              [pr.x + pr.w - 5, pr.y + pr.h - 5]
            ];
            for (const [cx, cy] of scs) {
              if (circleInView(cx, cy, 78, view)) {
                stampLight(lightCtx, LIGHTS.cyan, cx, cy, 68, 0.34);
                stampLight(lightCtx, LIGHTS.softWhite, cx, cy, 26, 0.32);
              }
            }
          }
        }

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

      if (bp.leaveZone) {
        const lz = bp.leaveZone;
        const lcx = lz.x + lz.w / 2;
        const lcy = lz.y + lz.h / 2;
        if (circleInView(lcx, lcy, 150, view)) {
          stampLight(lightCtx, LIGHTS.sodium, lcx, lcy, 140, 0.52);
        }
      }

      if (bp.isHideout) {
        for (const it of state.hideoutItems || []) {
          if (!it.placed || it.id !== "campfire") continue;
          if (!circleInView(it.x, it.y, 190, view)) continue;
          const flick = 0.92 + Math.sin(t * 10.7 + it.x * 0.05) * 0.08 + Math.cos(t * 17.3) * 0.04;
          stampLight(lightCtx, LIGHTS.sodium, it.x, it.y, 165 * flick, 0.78);
          stampLight(lightCtx, LIGHTS.warmCore, it.x, it.y, 68 * flick, 0.62);
        }
      }

      if (bp.fenceZone) {
        const fz = bp.fenceZone;
        const fx = fz.x + fz.w / 2;
        const fy = fz.y + fz.h / 2;
        if (circleInView(fx, fy, 130, view)) {
          stampLight(lightCtx, LIGHTS.emerald, fx, fy, 125, 0.65);
        }
      }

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

      if (bp.isHideout && bp.computerPoint) {
        const cp = bp.computerPoint;
        if (circleInView(cp.x, cp.y, 110, view)) {
          stampLight(lightCtx, LIGHTS.cyan, cp.x + 8, cp.y, 92, 0.65);
        }
      }
      if (bp.isHideout && bp.safePoint) {
        const sp = bp.safePoint;
        if (circleInView(sp.x, sp.y, 80, view)) {
          stampLight(lightCtx, LIGHTS.sodium, sp.x, sp.y + 8, 64, 0.32);
        }
      }

      if (!isTitleBackdrop && !(bp && bp.isDebug)) {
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

      for (const cop of state.cops) {
        if (cop.dead) continue;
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

      if (!isTitleBackdrop && !(bp && bp.isDebug)) {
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
        const redImpact = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player" || tr.hitKind === "cop_shot";
        stampLight(lightCtx, LIGHTS.warmCore, tr.x1, tr.y1, 145, 0.85 * a);
        stampLight(lightCtx, redImpact ? LIGHTS.sirenRed : LIGHTS.warmCore, tr.x2, tr.y2, 75, 0.6 * a);
      }

      for (const sp of state.securityPanels || []) {
        if (sp.disabled) continue;
        if (!circleInView(sp.x, sp.y, 44, view)) continue;
        stampLight(lightCtx, LIGHTS.orange, sp.x, sp.y, 34, 0.52);
      }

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
        } else if (pr.kind === "gate_lamp") {
          if (circleInView(pr.x, pr.y, 64, view)) {
            stampLight(ctx, LIGHTS.sodium, pr.x, pr.y, 58, 0.16);
          }
        } else if (pr.kind === "path_lamp") {
          if (circleInView(pr.x, pr.y, 70, view)) {
            stampLight(ctx, LIGHTS.sodium, pr.x, pr.y, 62, 0.16);
          }
        } else if (pr.kind === "rv_porch_light") {
          if (circleInView(pr.x, pr.y, 68, view)) {
            stampLight(ctx, LIGHTS.warmCore, pr.x, pr.y - 6, 62, 0.16);
          }
        } else if (pr.kind === "tent_lantern") {
          if (circleInView(pr.x, pr.y, 56, view)) {
            stampLight(ctx, LIGHTS.warmCore, pr.x, pr.y, 44, 0.18);
          }
        } else if (pr.kind === "shed_metal_exterior") {
          if (rectInView(pr.x - 40, pr.y - 40, pr.w + 80, pr.h + 80, view)) {
            const scs = [
              [pr.x + 5, pr.y + 5],
              [pr.x + pr.w - 5, pr.y + 5],
              [pr.x + 5, pr.y + pr.h - 5],
              [pr.x + pr.w - 5, pr.y + pr.h - 5]
            ];
            for (const [cx, cy] of scs) {
              if (circleInView(cx, cy, 38, view)) {
                stampLight(ctx, LIGHTS.cyan, cx, cy, 30, 0.14);
              }
            }
          }
        } else if (pr.kind === "rv_computer" || pr.kind === "rv_luxury_computer") {
          if (circleInView(pr.x + 14, pr.y + pr.h / 2, 62, view)) {
            stampLight(ctx, LIGHTS.cyan, pr.x + 14, pr.y + pr.h / 2, pr.kind === "rv_luxury_computer" ? 58 : 48, 0.2);
          }
        } else if (pr.kind === "tent_laptop") {
          if (circleInView(pr.x + pr.w / 2, pr.y + pr.h / 2, 48, view)) {
            stampLight(ctx, LIGHTS.cyan, pr.x + pr.w / 2, pr.y + pr.h / 2, 42, 0.18);
          }
        } else if (pr.kind === "van") {
          const bx = pr.x + pr.w - 34;
          const by = pr.y + pr.h / 2;
          if (circleInView(bx, by, 50, view)) {
            const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
            stampLight(ctx, LIGHTS.sodium, bx, by, 38, 0.06 + pulse * 0.12);
          }
          const hx = pr.x + pr.w;
          if (circleInView(hx, by, 40, view)) {
            stampLight(ctx, LIGHTS.warmCore, hx, pr.y + 12, 22, 0.16);
            stampLight(ctx, LIGHTS.warmCore, hx, pr.y + pr.h - 12, 22, 0.16);
          }
        }
      }

      if (bp.leaveZone) {
        const lcx = bp.leaveZone.x + bp.leaveZone.w / 2;
        const lcy = bp.leaveZone.y + bp.leaveZone.h / 2;
        if (circleInView(lcx, lcy, 96, view)) {
          stampLight(ctx, LIGHTS.sodium, lcx, lcy, 90, 0.12);
        }
      }

      if (bp.isHideout) {
        for (const it of state.hideoutItems || []) {
          if (!it.placed || it.id !== "campfire") continue;
          if (!circleInView(it.x, it.y, 110, view)) continue;
          const flick = 0.92 + Math.sin(t * 11.3 + it.x * 0.05) * 0.08;
          stampLight(ctx, LIGHTS.orange, it.x, it.y, 88 * flick, 0.24);
          stampLight(ctx, LIGHTS.warmCore, it.x, it.y, 38 * flick, 0.22);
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
        if (cop.dead || cop.state !== "chase") continue;
        if (!circleInView(cop.x, cop.y, 86, view)) continue;
        const redOn = Math.sin(cop.sirenPhase) > 0;
        stampLight(ctx, redOn ? LIGHTS.sirenRed : LIGHTS.sirenBlue, cop.x, cop.y, 82, 0.2);
      }

      for (const tr of state.tracers || []) {
        const a = Math.max(0, tr.life / tr.maxLife);
        const redImpact = tr.hitKind === "civ" || tr.hitKind === "cop" || tr.hitKind === "player" || tr.hitKind === "cop_shot";
        stampLight(ctx, LIGHTS.warmCore, tr.x1, tr.y1, 70, 0.32 * a);
        stampLight(
          ctx,
          redImpact ? LIGHTS.sirenRed : tr.hit ? LIGHTS.emerald : LIGHTS.sodium,
          tr.x2,
          tr.y2,
          42,
          0.28 * a
        );
      }

      ctx.restore();
    }

    function drawGlassShards(state, view) {
      const shards = state.glassShards;
      if (!shards || !shards.length) return;
      for (let i = 0; i < shards.length; i++) {
        const sh = shards[i];
        if (view && !circleInView(sh.x, sh.y, 14, view)) continue;
        const pts = sh.pts;
        if (!pts || pts.length < 3) continue;

        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);

        ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
        ctx.beginPath();
        ctx.moveTo(pts[0].x + 1, pts[0].y + 1.5);
        for (let v = 1; v < pts.length; v++) {
          ctx.lineTo(pts[v].x + 1, pts[v].y + 1.5);
        }
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = sh.alpha;
        ctx.fillStyle = sh.tint;
        ctx.strokeStyle = `rgba(240, 249, 255, ${(sh.alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let v = 1; v < pts.length; v++) {
          ctx.lineTo(pts[v].x, pts[v].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function render(state, isTitleBackdrop) {
      const { w, h } = resize();
      const bp = state.blueprint;
      const p = state.players[0];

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

      const camPolys = new Map();
      for (const c of state.cameras) {
        if (c.disabled || !circleInView(c.x, c.y, c.range, view)) continue;
        if (isPointHiddenInRoom(state, c.x, c.y, isTitleBackdrop)) continue;
        camPolys.set(
          c,
          computeVisionPoly(c.x, c.y, c.angle, c.halfAngle || 0.34, c.range, bp.walls, state.smokeClouds, state.lockedDoors, 20)
        );
      }
      const copPolys = new Map();
      const rangeMult = state.heatLevel >= 3 ? 1.12 : 1;
      for (const cop of state.cops) {
        if (cop.dead) continue;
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
      drawGlassShards(state, view);
      drawWalls(bp, view, "interior");
      drawProps(bp, state.time, view);
      drawHideoutItems(state, view);
      drawLoot(state, view, isTitleBackdrop);
      drawCameras(state, camPolys, isTitleBackdrop);
      drawCivilians(state, view, isTitleBackdrop);
      drawUnrevealedRoomShrouds(state, view, isTitleBackdrop);
      drawWalls(bp, view, "structural");
      drawDoorways(state, view);
      drawLockedDoors(state, view);
      drawSecurityPanels(state, view);
      drawCops(state, copPolys, isTitleBackdrop);
      if (!isTitleBackdrop) drawPlayer(state);
      drawPlacementGhost(state);
      drawStreetlights(bp, state.time, view);

      ctx.restore();

      applyLightingPass(state, w, h, cam.x, cam.y, view, isTitleBackdrop, copPolys, camPolys);

      ctx.save();
      ctx.translate(tx, ty);
      drawAtmosphericBloom(state, view);
      drawFx(state);
      ctx.restore();

      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(5,8,14,0.36)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      if (!isTitleBackdrop && p.hitFlashTimer > 0) {
        const hitAlpha = Math.min(1, p.hitFlashTimer / 0.24) * 0.38;
        const hitVig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
        hitVig.addColorStop(0, "rgba(239, 68, 68, 0)");
        hitVig.addColorStop(1, `rgba(239, 68, 68, ${hitAlpha.toFixed(3)})`);
        ctx.fillStyle = hitVig;
        ctx.fillRect(0, 0, w, h);
      }

      if (!isTitleBackdrop && !(bp && bp.isDebug)) {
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