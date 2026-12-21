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
      const slabColors = ["#212834", "#1d232e", "#1f2631", "#222936"];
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

    function strokeWhiteGlow(drawPathFn, t, seedX, isHotDemand) {
      const pulse = Math.sin(t * 4 + seedX * 0.04);
      const alpha = (isHotDemand ? 0.72 : 0.52) + pulse * 0.16;
      const blur = (isHotDemand ? 8 : 6) + pulse * 2;
      ctx.save();
      ctx.shadowColor = "rgba(255, 255, 255, 0.78)";
      ctx.shadowBlur = blur;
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

      // Dashed yellow centerlines ONLY along active road segments (never through merged buildings!)
      ctx.strokeStyle = "rgba(245, 185, 66, 0.22)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([16, 18]);

      for (const [a, b] of bp.patrolEdges || []) {
        const na = bp.patrolNodes[a];
        const nb = bp.patrolNodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Crosswalk bars ONLY at the ends of active road segments
      ctx.fillStyle = "rgba(226, 232, 240, 0.10)";
      const inset = rw / 2 + 4;
      for (const [a, b] of bp.patrolEdges || []) {
        const na = bp.patrolNodes[a];
        const nb = bp.patrolNodes[b];
        if (!na || !nb || na.kind !== "road" || nb.kind !== "road") continue;
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const len = Math.hypot(dx, dy);
        if (len < inset * 2 + 12) continue;

        if (Math.abs(dx) > Math.abs(dy)) {
          // Horizontal road segment
          const dir = dx > 0 ? 1 : -1;
          const x1 = na.x + dir * inset;
          const x2 = nb.x - dir * inset;
          for (let s = -2; s <= 2; s++) {
            const off = s * 14;
            ctx.fillRect(x1 - 6, na.y + off - 3, 12, 6);
            ctx.fillRect(x2 - 6, nb.y + off - 3, 12, 6);
          }
        } else {
          // Vertical road segment
          const dir = dy > 0 ? 1 : -1;
          const y1 = na.y + dir * inset;
          const y2 = nb.y - dir * inset;
          for (let s = -2; s <= 2; s++) {
            const off = s * 14;
            ctx.fillRect(na.x + off - 3, y1 - 6, 6, 12);
            ctx.fillRect(nb.x + off - 3, y2 - 6, 6, 12);
          }
        }
      }
      ctx.restore();
    }

    function drawExteriorZones(bp, time) {
      for (const z of bp.zones) {
        if (z.kind === "floor" || z.kind === "extra_room" || z.kind === "vault") continue;
        if (z.kind === "road") {
          ctx.fillStyle = "#0c1017";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          drawRoadMarkings(bp);
        } else if (z.kind === "sidewalk") {
          const isFullBlock = z.w >= 200 && z.h >= 200;
          if (isFullBlock) {
            // Soft outer curb drop shadow onto asphalt road
            ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
            ctx.fillRect(z.x + 3, z.y + 3, z.w, z.h);
          }

          ctx.fillStyle = sidewalkPattern || "#1f2631";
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
          ctx.fillStyle = "#0a0d13";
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

    function drawDoorwaySpills(state) {
      const bp = state.blueprint;
      const lockedDoors = state.lockedDoors || [];
      for (const l of bp.lots) {
        if (!l.isIndoor || !l.doors) continue;
        for (const d of l.doors) {
          let isLocked = false;
          for (const ld of lockedDoors) {
            if (!ld.locked) continue;
            if (Math.hypot(ld.x + ld.w / 2 - d.x, ld.y + ld.h / 2 - d.y) < 16) {
              isLocked = true;
              break;
            }
          }
          if (isLocked) continue;
          let ox = d.x;
          let oy = d.y;
          if (d.side === "N") oy -= 6;
          else if (d.side === "S") oy += 6;
          else if (d.side === "W") ox -= 6;
          else if (d.side === "E") ox += 6;

          const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, 38);
          grad.addColorStop(0, "rgba(254, 243, 199, 0.15)");
          grad.addColorStop(0.5, "rgba(254, 243, 199, 0.045)");
          grad.addColorStop(1, "rgba(254, 243, 199, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(ox, oy, 38, 0, Math.PI * 2);
          ctx.fill();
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

    function drawInteriorZones(bp) {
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

      for (const z of bp.zones) {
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
            drawCeilingLightPool(
              { x: z.x, y: z.y, w: 384, h: z.h },
              [{ cx: z.x + 192, cy: z.y + z.h * 0.52, r: 225 }],
              theme.inner,
              theme.mid,
              0.28
            );
            const ex = z.x + 568;
            const ey = z.y + 118;
            const ew = z.w - 568;
            const eh = z.h - 118;
            drawCeilingLightPool(
              { x: ex, y: ey, w: ew, h: eh },
              [{ cx: ex + ew / 2, cy: ey + eh * 0.52, r: 205 }],
              theme.inner,
              theme.mid,
              0.28
            );
          } else if (z.h > 600) {
            // 1x2 merged: North Hall + South Showroom
            drawCeilingLightPool(
              { x: z.x, y: z.y + 118, w: z.w, h: 266 },
              [{ cx: z.x + z.w / 2, cy: z.y + 251, r: 210 }],
              theme.inner,
              theme.mid,
              0.28
            );
            const sy = z.y + 564;
            const sh = z.h - 564;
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

    function drawWalls(bp) {
      // Soft drop shadows
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      for (const w of bp.walls) {
        if (w.kind === "counter") continue;
        ctx.fillRect(w.x + 5, w.y + 7, w.w, w.h);
      }

      // Solid geometry
      for (const w of bp.walls) {
        if (w.kind === "vehicle") continue; // van drawn in props
        if (w.kind === "building") {
          ctx.fillStyle = "#4b5568";
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = "#64748b";
          ctx.fillRect(w.x, w.y, w.w, Math.min(4, w.h));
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

    function drawProps(bp, time) {
      for (const pr of bp.props) {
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
        const cx = l.rect.x + l.rect.w / 2;
        const ty = l.rect.y + 18;
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.fillStyle = l.tier === 3 ? "rgba(245, 185, 66, 0.85)" : "rgba(203, 213, 225, 0.52)";
        ctx.fillText(l.label, cx, ty);
      }
    }

    function drawStreetlightGlows(bp) {
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight") continue;
        // Wide warm sodium pool across asphalt and curb
        const grad = ctx.createRadialGradient(pr.lampX, pr.lampY, 4, pr.lampX, pr.lampY, 98);
        grad.addColorStop(0, "rgba(254, 240, 138, 0.24)");
        grad.addColorStop(0.38, "rgba(251, 191, 36, 0.11)");
        grad.addColorStop(0.72, "rgba(245, 158, 11, 0.035)");
        grad.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pr.lampX, pr.lampY, 98, 0, Math.PI * 2);
        ctx.fill();

        // Tighter under-lamp hotspot
        const hot = ctx.createRadialGradient(pr.lampX, pr.lampY, 2, pr.lampX, pr.lampY, 36);
        hot.addColorStop(0, "rgba(254, 249, 195, 0.16)");
        hot.addColorStop(0.55, "rgba(253, 224, 71, 0.05)");
        hot.addColorStop(1, "rgba(253, 224, 71, 0)");
        ctx.fillStyle = hot;
        ctx.beginPath();
        ctx.arc(pr.lampX, pr.lampY, 36, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawStreetlights(bp) {
      for (const pr of bp.props) {
        if (pr.kind !== "streetlight") continue;
        // Pole shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.beginPath();
        ctx.arc(pr.x + 2, pr.y + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Slim metallic mast arm overhanging the road
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y);
        ctx.lineTo(pr.lampX, pr.lampY);
        ctx.stroke();

        // Dark steel pole base
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Top-down shrouded cobra-head fixture (bulb hidden underneath hood)
        const ang = Math.atan2(pr.lampY - pr.y, pr.lampX - pr.x);
        ctx.save();
        ctx.translate(pr.lampX, pr.lampY);
        ctx.rotate(ang);

        // Subtle warm under-shroud spill halo peeking around the hood edges
        const spill = ctx.createRadialGradient(2, 0, 2, 2, 0, 12);
        spill.addColorStop(0, "rgba(254, 240, 138, 0.26)");
        spill.addColorStop(1, "rgba(254, 240, 138, 0)");
        ctx.fillStyle = spill;
        ctx.beginPath();
        ctx.arc(2, 0, 12, 0, Math.PI * 2);
        ctx.fill();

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

    function drawLoot(state) {
      const bp = state.blueprint;
      const t = state.time;

      for (const item of state.loot) {
        const isHotDemand = item.def.category === bp.hotCategory;

        // Registers and ATMs render as dedicated glowing -> broken machine icons
        // (no separate floating cash stack icon on top).
        if (item.def.id === "register_cash" || item.def.id === "atm_cash") {
          drawCashMachineLoot(item.def.id, item.x, item.y, item.taken, isHotDemand, t);
          continue;
        }

        // Other loot types sit on their matching shop fixture
        drawLootFixture(item.def.id, item.x, item.y, item.taken, t);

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

    function drawCameras(state) {
      for (const c of state.cameras) {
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
        drawVisionCone(
          c.x,
          c.y,
          c.angle,
          0.34,
          c.range,
          state.blueprint.walls,
          state.smokeClouds,
          state.lockedDoors,
          alert ? "rgba(248, 113, 113, 0.24)" : "rgba(251, 146, 60, 0.13)",
          alert ? "rgba(248, 113, 113, 0.45)" : "rgba(251, 146, 60, 0.25)"
        );

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.fillStyle = alert ? "#f87171" : "#fb923c";
        ctx.fillRect(-5, -4, 12, 8);
        ctx.restore();
      }
    }

    function drawCivilians(state) {
      const { TUNING } = window.TF.config;
      for (const civ of state.civilians) {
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

    function drawLockedDoors(state) {
      for (const d of state.lockedDoors || []) {
        const cx = d.x + d.w / 2;
        const cy = d.y + d.h / 2;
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

        // Lock badge on exterior side
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.font = "900 8px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("L", cx, cy + 0.5);
        ctx.textBaseline = "alphabetic";
      }
    }

    function drawCops(state) {
      for (const cop of state.cops) {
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

        drawVisionCone(
          cop.x,
          cop.y,
          cop.angle,
          cop.viewHalfAngle,
          cop.viewRange * (state.heatLevel >= 3 ? 1.12 : 1),
          state.blueprint.walls,
          state.smokeClouds,
          state.lockedDoors,
          fill,
          stroke
        );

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
        ctx.strokeStyle = tr.hit ? `rgba(52, 211, 153, ${a})` : `rgba(253, 224, 71, ${a})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();

        ctx.fillStyle = tr.hit ? `rgba(110, 231, 183, ${a})` : `rgba(254, 240, 138, ${a})`;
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
        ctx.fillStyle = it.def.color;
        ctx.fillRect(it.x * scale - 1.5, it.y * scale - 1.5, 3, 3);
      }

      // Civilians
      for (const civ of state.civilians || []) {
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

      ctx.fillStyle = "#070a0f";
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(Math.round(w / 2 - cam.x), Math.round(h / 2 - cam.y));

      drawExteriorZones(bp, state.time);
      drawStreetlightGlows(bp);
      drawDoorwaySpills(state);
      drawInteriorZones(bp);
      drawWalls(bp);
      drawLockedDoors(state);
      drawProps(bp, state.time);
      drawLoot(state);
      drawCameras(state);
      drawCivilians(state);
      drawCops(state);
      if (!isTitleBackdrop) drawPlayer(state);
      drawStreetlights(bp);
      drawFx(state);

      ctx.restore();

      // Subtle neo-noir dusk vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(5,8,14,0.5)");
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
