(function () {
  window.TF = window.TF || {};

  function createRenderer(canvas) {
    const ctx = canvas.getContext("2d");
    const cam = { x: 0, y: 0, initialized: false };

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
      ctx.strokeStyle = "rgba(245, 185, 66, 0.28)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([16, 18]);

      for (const rx of bp.roadCentersX) {
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx, bp.world.height);
        ctx.stroke();
      }
      for (const ry of bp.roadCentersY) {
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(bp.world.width, ry);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Subtle crosswalk bars around intersections
      ctx.fillStyle = "rgba(226, 232, 240, 0.12)";
      const rw = bp.world.roadWidth;
      for (const rx of bp.roadCentersX) {
        for (const ry of bp.roadCentersY) {
          for (let s = -2; s <= 2; s++) {
            const off = s * 14;
            if (ry - rw / 2 - 14 > 0) ctx.fillRect(rx + off - 3, ry - rw / 2 - 2, 6, 12);
            if (ry + rw / 2 + 2 < bp.world.height) ctx.fillRect(rx + off - 3, ry + rw / 2 - 10, 6, 12);
          }
        }
      }
      ctx.restore();
    }

    function drawZones(bp, time) {
      const floorThemes = {
        store: "#2c313b",
        plaza: "#2e3542",
        tech: "#1f2e3e",
        jewelry: "#33293d",
        bank: "#2b303a"
      };

      for (const z of bp.zones) {
        if (z.kind === "road") {
          ctx.fillStyle = "#171c26";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          drawRoadMarkings(bp);
        } else if (z.kind === "sidewalk") {
          ctx.fillStyle = "#2b3341";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(255,255,255,0.06)";
          ctx.lineWidth = 2;
          ctx.strokeRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2);
        } else if (z.kind === "alley") {
          ctx.fillStyle = "#131720";
          ctx.fillRect(z.x, z.y, z.w, z.h);
        } else if (z.kind === "park") {
          ctx.fillStyle = "#1f3a2e";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(74, 222, 128, 0.14)";
          ctx.lineWidth = 2;
          ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
        } else if (z.kind === "floor") {
          ctx.fillStyle = floorThemes[z.theme] || "#282e38";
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
        } else if (z.kind === "vault") {
          ctx.fillStyle = "#2f291c";
          ctx.fillRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = "rgba(245, 185, 66, 0.45)";
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.strokeRect(z.x + 3, z.y + 3, z.w - 6, z.h - 6);
          ctx.setLineDash([]);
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

    function drawLootIcon(id, x, y, t) {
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
      } else if (id === "watch_tray") {
        // Luxury wristwatch with strap, dial, and hands
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-3.5, -13, 9, 28);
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

    function drawLoot(state) {
      const bp = state.blueprint;
      const t = state.time;

      for (const item of state.loot) {
        // Always draw the shop fixture (ATM, shelf, display case, vault rack, safe)
        // so robbed spots visually remain empty/open after you loot them.
        drawLootFixture(item.def.id, item.x, item.y, item.taken, t);

        if (item.taken) continue;
        const isHotDemand = item.def.category === bp.hotCategory;
        const pulse = 1 + Math.sin(t * 4.5 + item.x * 0.05) * 0.14;

        // Soft pulsing aura underneath item
        ctx.fillStyle = item.def.color;
        ctx.globalAlpha = isHotDemand ? 0.34 : 0.18;
        ctx.beginPath();
        ctx.arc(item.x, item.y, 17 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        drawLootIcon(item.def.id, item.x, item.y, t);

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

      ctx.fillStyle = "#0b0e14";
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(Math.round(w / 2 - cam.x), Math.round(h / 2 - cam.y));

      drawZones(bp, state.time);
      drawLoot(state);
      drawCameras(state);
      drawWalls(bp);
      drawLockedDoors(state);
      drawProps(bp, state.time);
      drawCivilians(state);
      drawCops(state);
      if (!isTitleBackdrop) drawPlayer(state);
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
