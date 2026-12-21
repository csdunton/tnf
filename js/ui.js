(function () {
  window.TF = window.TF || {};

  function money(n) {
    return "$" + Math.round(n || 0).toLocaleString();
  }

  function moneyCents(n) {
    return "$" + (Number(n) || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // Crisp inline SVG icons matching all 8 in-game loot items
  const ITEM_SVGS = {
    register_cash: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="4" y="5" width="7" height="5" rx="1" fill="#f1f5f9"/>
      <rect x="5" y="7" width="5" height="1" fill="#94a3b8"/>
      <rect x="2" y="8" width="24" height="16" rx="3" fill="#0f172a" stroke="#4ade80" stroke-width="1.6"/>
      <rect x="5" y="11" width="13" height="6" rx="1" fill="#166534"/>
      <text x="11.5" y="16" text-anchor="middle" font-size="6.5" font-weight="900" fill="#86efac" font-family="Segoe UI, sans-serif">$</text>
      <rect x="20" y="11" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="22.3" y="11" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="20" y="14" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="22.3" y="14" width="1.5" height="1.8" fill="#cbd5e1"/>
      <rect x="5" y="19" width="18" height="3.2" rx="1" fill="#334155"/>
      <circle cx="21" cy="20.6" r="1.3" fill="#4ade80"/>
    </svg>`,
    atm_cash: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="2" width="22" height="24" rx="3" fill="#1e293b" stroke="#4ade80" stroke-width="1.6"/>
      <rect x="6" y="5" width="16" height="8" rx="1" fill="#0ea5e9"/>
      <text x="10.5" y="11.2" text-anchor="middle" font-size="6.8" font-weight="900" fill="#dcfce7" font-family="Segoe UI, sans-serif">$</text>
      <rect x="14.5" y="7" width="6" height="1.5" fill="#bae6fd"/>
      <rect x="14.5" y="9.8" width="4.5" height="1.5" fill="#bae6fd"/>
      <rect x="6" y="15.5" width="8.5" height="7.5" rx="1" fill="#0f172a"/>
      <rect x="7.5" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="9.6" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="11.7" y="17" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="7.5" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="9.6" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="11.7" y="19.6" width="1.5" height="1.3" fill="#cbd5e1"/>
      <rect x="16.5" y="16" width="5.5" height="2.4" fill="#090d14" stroke="#22c55e" stroke-width="0.9"/>
      <rect x="16.5" y="20" width="5.5" height="3" fill="#090d14" stroke="#4ade80" stroke-width="0.9"/>
    </svg>`,
    phone_box: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <g transform="rotate(-10 14 14)">
        <rect x="7.5" y="3" width="13" height="22" rx="2.8" fill="#1e293b" stroke="#94a3b8" stroke-width="1.3"/>
        <rect x="9.2" y="5.8" width="9.6" height="15.5" rx="0.8" fill="#38bdf8"/>
        <polygon points="9.2,10.5 14.5,5.8 17.5,5.8 9.2,13.5" fill="rgba(255,255,255,0.42)"/>
        <rect x="12" y="4.2" width="4" height="1.2" rx="0.6" fill="#0f172a"/>
        <rect x="11.5" y="22.4" width="5" height="1.2" rx="0.6" fill="#cbd5e1"/>
      </g>
    </svg>`,
    gpu_crate: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2" y="7" width="24" height="14" rx="1.8" fill="#0f172a" stroke="#38bdf8" stroke-width="1.4"/>
      <circle cx="9" cy="14" r="4.6" fill="#1e293b" stroke="#38bdf8" stroke-width="1"/>
      <line x1="6" y1="14" x2="12" y2="14" stroke="#7dd3fc" stroke-width="1.2"/>
      <line x1="9" y1="11" x2="9" y2="17" stroke="#7dd3fc" stroke-width="1.2"/>
      <circle cx="19" cy="14" r="4.6" fill="#1e293b" stroke="#38bdf8" stroke-width="1"/>
      <line x1="16" y1="14" x2="22" y2="14" stroke="#7dd3fc" stroke-width="1.2"/>
      <line x1="19" y1="11" x2="19" y2="17" stroke="#7dd3fc" stroke-width="1.2"/>
      <rect x="6.5" y="21" width="12" height="2.4" rx="0.5" fill="#fbbf24"/>
    </svg>`,
    watch_tray: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="10.2" y="2" width="7.6" height="24" rx="1.2" fill="#7c2d12" stroke="#b45309" stroke-width="0.9"/>
      <circle cx="14" cy="14" r="7.2" fill="#f472b6"/>
      <circle cx="14" cy="14" r="5.3" fill="#fdf2f8"/>
      <rect x="21" y="12.6" width="2.2" height="2.8" rx="0.5" fill="#fde68a"/>
      <line x1="14" y1="14" x2="14" y2="10.2" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
      <line x1="14" y1="14" x2="17" y2="15.5" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
    diamond_case: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="3" width="22" height="22" rx="4" fill="#1e1b2e" stroke="#c084fc" stroke-width="1.4"/>
      <polygon points="14,6.5 21.5,12 18.5,21 9.5,21 6.5,12" fill="#e879f9"/>
      <polygon points="14,9 18,12.2 14,17.8 10,12.2" fill="#fae8ff"/>
      <line x1="19" y1="7.5" x2="22.5" y2="7.5" stroke="#ffffff" stroke-width="1.2"/>
      <line x1="20.75" y1="5.75" x2="20.75" y2="9.25" stroke="#ffffff" stroke-width="1.2"/>
    </svg>`,
    gold_bar: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="2.5,20 25.5,20 22,8.5 6,8.5" fill="#b45309"/>
      <polygon points="5,17 23,17 20,9.8 8,9.8" fill="#f5b942"/>
      <polygon points="9.5,17 13,17 16,9.8 12.5,9.8" fill="#fef08a"/>
    </svg>`,
    bearer_bonds: `<svg viewBox="0 0 28 28" aria-hidden="true">
      <g transform="rotate(7 14 14)">
        <rect x="3.5" y="6.5" width="21" height="15" rx="1.4" fill="#fef3c7" stroke="#b45309" stroke-width="1.4"/>
        <line x1="6.5" y1="10.5" x2="21.5" y2="10.5" stroke="#92400e" stroke-width="1.2"/>
        <line x1="6.5" y1="14" x2="17" y2="14" stroke="#92400e" stroke-width="1.2"/>
        <line x1="6.5" y1="17.5" x2="15" y2="17.5" stroke="#92400e" stroke-width="1.2"/>
        <circle cx="19.5" cy="17" r="3.4" fill="#dc2626" stroke="#fca5a5" stroke-width="0.9"/>
      </g>
    </svg>`
  };

  function createUI(callbacks) {
    const els = {
      hud: document.getElementById("hud"),
      hudBank: document.getElementById("hudBank"),
      hudRunLoot: document.getElementById("hudRunLoot"),
      hudBagInfo: document.getElementById("hudBagInfo"),
      hudBagGrid: document.getElementById("hudBagGrid"),
      hudHeatLabel: document.getElementById("hudHeatLabel"),
      hudHeatStars: document.getElementById("hudHeatStars"),
      hudEvadeBar: document.getElementById("hudEvadeBar"),
      hudSeedTag: document.getElementById("hudSeedTag"),
      hudStaminaBar: document.getElementById("hudStaminaBar"),
      hudSmokeCount: document.getElementById("hudSmokeCount"),
      hudStealthPill: document.getElementById("hudStealthPill"),
      hudHotDemand: document.getElementById("hudHotDemand"),
      hudPrompt: document.getElementById("hudPrompt"),

      titleOverlay: document.getElementById("titleOverlay"),
      seedInput: document.getElementById("seedInput"),
      titleBank: document.getElementById("titleBank"),
      titleRuns: document.getElementById("titleRuns"),
      titleBest: document.getElementById("titleBest"),

      hideoutOverlay: document.getElementById("hideoutOverlay"),
      hideoutBank: document.getElementById("hideoutBank"),
      upgradeGrid: document.getElementById("upgradeGrid"),
      hideoutSeedInput: document.getElementById("hideoutSeedInput"),

      resultOverlay: document.getElementById("resultOverlay"),
      resultEyebrow: document.getElementById("resultEyebrow"),
      resultTitle: document.getElementById("resultTitle"),
      resultSub: document.getElementById("resultSub"),
      resultBreakdown: document.getElementById("resultBreakdown"),

      blueprintOverlay: document.getElementById("blueprintOverlay"),
      blueprintJsonView: document.getElementById("blueprintJsonView"),

      btnMute: document.getElementById("btnMute")
    };

    // Wire buttons
    document.getElementById("btnRerollTitle").addEventListener("click", () => {
      const s = window.TF.rng.randomSeedString();
      els.seedInput.value = s;
      els.hideoutSeedInput.value = s;
      callbacks.onPreviewSeed(s);
    });
    document.getElementById("btnRerollHideout").addEventListener("click", () => {
      const s = window.TF.rng.randomSeedString();
      els.seedInput.value = s;
      els.hideoutSeedInput.value = s;
    });
    document.getElementById("btnStartRun").addEventListener("click", () => {
      callbacks.onStartRun(els.seedInput.value.trim() || window.TF.rng.randomSeedString());
    });
    document.getElementById("btnOpenHideoutFromTitle").addEventListener("click", () => {
      callbacks.onOpenHideout();
    });
    document.getElementById("btnDeployRun").addEventListener("click", () => {
      callbacks.onStartRun(els.hideoutSeedInput.value.trim() || window.TF.rng.randomSeedString());
    });
    function handleResetSaveClick() {
      if (confirm("Reset your bankroll and all hideout upgrades?")) {
        callbacks.onResetSave();
      }
    }
    document.getElementById("btnResetSave").addEventListener("click", handleResetSaveClick);
    document.getElementById("btnResetSaveTitle").addEventListener("click", handleResetSaveClick);
    document.getElementById("btnResultHideout").addEventListener("click", () => callbacks.onOpenHideout());
    document.getElementById("btnResultRetry").addEventListener("click", () => callbacks.onRetrySeed());
    document.getElementById("btnResultNewSeed").addEventListener("click", () => callbacks.onNewSeedRun());
    document.getElementById("btnAbort").addEventListener("click", () => callbacks.onOpenHideout());
    document.getElementById("btnBlueprint").addEventListener("click", () => callbacks.onToggleBlueprint(true));
    document.getElementById("btnCloseBlueprint").addEventListener("click", () => callbacks.onToggleBlueprint(false));
    els.btnMute.addEventListener("click", () => {
      const muted = window.TF.audio.toggleMute();
      els.btnMute.textContent = muted ? "🔇" : "🔊";
    });

    let lastBagSig = "";

    function showScreen(screen) {
      els.hud.classList.toggle("hidden", screen !== "playing");
      els.titleOverlay.classList.toggle("hidden", screen !== "title");
      els.hideoutOverlay.classList.toggle("hidden", screen !== "hideout");
      els.resultOverlay.classList.toggle("hidden", screen !== "result");
      if (screen === "playing") lastBagSig = "";
    }

    function renderBagGrid(p, bp) {
      const { TUNING } = window.TF.config;
      const slots = p.stats.bagSlots;
      const sig = `${slots}|${bp.hotCategory}|${p.stats.fenceMult}|${p.bag.map((it) => it.id).join(",")}`;
      if (sig === lastBagSig) return;
      lastBagSig = sig;

      els.hudBagGrid.innerHTML = "";
      for (let i = 0; i < slots; i++) {
        const slot = document.createElement("div");
        if (i < p.bag.length) {
          const item = p.bag[i];
          const isHotDemand = item.kind === "hot" && item.category === bp.hotCategory;
          slot.className = `bag-slot filled${isHotDemand ? " hot-demand" : ""}`;

          const iconSvg = ITEM_SVGS[item.id] || "";
          const starHtml = isHotDemand ? `<span class="bag-slot-star">★</span>` : "";

          let valLine = "";
          let subLine = "";
          if (item.kind === "cash") {
            valLine = `Worth: ${money(item.value)}`;
            subLine = "Clean Cash (100% at Extract)";
          } else {
            const demandMult = isHotDemand ? 1 + TUNING.hotCategoryBonus : 1;
            const fenceVal = Math.round(item.value * demandMult * p.stats.fenceMult);
            const rawVal = Math.round(item.value * TUNING.rawHotPenalty);
            valLine = `Fence: ${money(fenceVal)}`;
            subLine = `Raw Extract: ${money(rawVal)} (55%)`;
          }

          const badgeHtml = isHotDemand ? `<span class="bag-tooltip-badge">HOT +40%</span>` : "";
          slot.innerHTML = `${iconSvg}${starHtml}
            <div class="bag-tooltip">
              <div class="bag-tooltip-name">${item.name}${badgeHtml}</div>
              <div class="bag-tooltip-val">${valLine}</div>
              <div class="bag-tooltip-sub">${subLine}</div>
            </div>`;
        } else {
          slot.className = "bag-slot";
        }
        els.hudBagGrid.appendChild(slot);
      }
    }

    function refreshTitle(save) {
      els.seedInput.value = save.lastSeed || "48219";
      els.hideoutSeedInput.value = save.lastSeed || "48219";
      els.titleBank.textContent = money(save.bank);
      els.titleRuns.textContent = String(save.runs);
      els.titleBest.textContent = money(save.bestRun);
    }

    function refreshHideout(save) {
      const { UPGRADES, upgradeCost } = window.TF.config;
      els.hideoutBank.textContent = money(save.bank);
      els.hideoutSeedInput.value = save.lastSeed || "48219";
      els.upgradeGrid.innerHTML = "";

      for (const def of UPGRADES) {
        const lvl = save.upgrades[def.id] || 0;
        const maxed = lvl >= def.maxLevel;
        const cost = maxed ? 0 : upgradeCost(def, lvl);
        const canAfford = !maxed && save.bank >= cost;

        const card = document.createElement("div");
        card.className = "upgrade-card";

        let pipsHtml = "";
        for (let i = 0; i < def.maxLevel; i++) {
          pipsHtml += `<span class="pip${i < lvl ? " filled" : ""}"></span>`;
        }

        card.innerHTML = `
          <div class="upgrade-top">
            <span class="upgrade-name">${def.name}</span>
            <span class="upgrade-lvl">LV ${lvl}/${def.maxLevel}</span>
          </div>
          <div class="upgrade-pips">${pipsHtml}</div>
          <div class="upgrade-desc">${def.desc}</div>
        `;

        const btn = document.createElement("button");
        btn.className = `btn ${maxed ? "secondary" : canAfford ? "primary" : "secondary"} small`;
        btn.disabled = maxed || !canAfford;
        btn.textContent = maxed ? "MAXED" : `Buy · ${money(cost)}`;
        btn.addEventListener("click", () => callbacks.onBuyUpgrade(def.id));
        card.appendChild(btn);

        els.upgradeGrid.appendChild(card);
      }
    }

    function showResult(result) {
      els.resultBreakdown.innerHTML = "";
      if (result.status === "extracted") {
        els.resultEyebrow.textContent = "CLEAN EXTRACTION";
        els.resultTitle.textContent = "You Made It Out!";
        els.resultSub.textContent =
          result.hotLeftUnfenced > 0
            ? `Seed #${result.seed} · Extracted in ${result.durationSec}s. ${result.hotLeftUnfenced} unfenced hot item(s) took a 45% cut.`
            : `Seed #${result.seed} · Extracted in ${result.durationSec}s with peak Heat ${result.peakHeat}.`;

        const rows = [
          ["Fenced Hot Loot", money(result.fencedCash)],
          ["Fence Bonus Earned", `+${money(result.fenceBonusEarned)}`],
          ["Clean Cash (Registers/ATMs)", money(result.cleanCash)],
          ["Unfenced Hot Loot (55% rate)", money(result.rawHotPayout)]
        ];
        rows.forEach(([k, v]) => {
          const d = document.createElement("div");
          d.className = "breakdown-row";
          d.innerHTML = `<span>${k}</span><span>${v}</span>`;
          els.resultBreakdown.appendChild(d);
        });
        const total = document.createElement("div");
        total.className = "breakdown-row total";
        total.innerHTML = `<span>BANKED PAYOUT</span><span>+${money(result.totalPayout)}</span>`;
        els.resultBreakdown.appendChild(total);
      } else {
        els.resultEyebrow.textContent = "BUSTED";
        els.resultTitle.textContent = "Cornered by Police";
        els.resultSub.textContent = `Seed #${result.seed} · You lost this run's haul, but your hideout cash & upgrades are safe.`;
        const rows = [
          ["Lost Fenced Cash", `-${money(result.fencedCash)}`],
          ["Lost Clean Cash", `-${money(result.cleanCash)}`],
          ["Lost Hot Goods Value", `-${money(result.rawHotValue)}`]
        ];
        rows.forEach(([k, v]) => {
          const d = document.createElement("div");
          d.className = "breakdown-row loss";
          d.innerHTML = `<span>${k}</span><span>${v}</span>`;
          els.resultBreakdown.appendChild(d);
        });
      }
      showScreen("result");
    }

    function updateHUD(state, save) {
      const p = state.players[0];
      const bp = state.blueprint;
      const totals = window.TF.sim.calcBagTotals(p, bp);
      const runTotal = p.fencedCash + totals.cash + totals.hotAtFence;

      els.hudBank.textContent = "BANK: " + moneyCents(save.bank);
      els.hudRunLoot.textContent = money(runTotal);
      els.hudBagInfo.textContent = `Hot ${money(totals.hotAtFence)} · Fenced ${money(p.fencedCash)}`;
      renderBagGrid(p, bp);

      els.hudHeatLabel.textContent =
        state.heatLevel === 0
          ? state.committedCrime
            ? "FLAGGED"
            : "CLEAN (SAFE)"
          : window.TF.sim.heatLabel(state.heatLevel);
      const stars = els.hudHeatStars.children;
      for (let i = 0; i < stars.length; i++) {
        stars[i].classList.toggle("active", state.heatLevel >= i + 1 && state.heatLevel >= 2);
        stars[i].classList.toggle("suspicious", state.heatLevel === 1 && i === 0);
      }

      const evadePct =
        state.heat > 0
          ? Math.min(100, (state.evadeTimer / window.TF.config.TUNING.evadeCooldown) * 100)
          : 0;
      els.hudEvadeBar.style.width = `${evadePct}%`;

      els.hudSeedTag.textContent = `SEED #${bp.seed}`;
      els.hudStaminaBar.style.width = `${(p.stamina / p.maxStamina) * 100}%`;
      els.hudSmokeCount.textContent = String(p.smokes);
      els.hudStealthPill.classList.toggle("active", p.sneaking);
      els.hudHotDemand.textContent = `Hot: ${bp.hotCategoryName} +40%`;

      if (state.prompt) {
        els.hudPrompt.classList.remove("hidden");
        els.hudPrompt.innerHTML = `<kbd>${state.prompt.key}</kbd>${state.prompt.text}`;
      } else {
        els.hudPrompt.classList.add("hidden");
      }
    }

    function setBlueprintModal(visible, blueprint) {
      els.blueprintOverlay.classList.toggle("hidden", !visible);
      if (visible && blueprint) {
        els.blueprintJsonView.textContent = JSON.stringify(
          window.TF.blueprint.exportBlueprint(blueprint),
          null,
          2
        );
      }
    }

    return {
      showScreen,
      refreshTitle,
      refreshHideout,
      showResult,
      updateHUD,
      setBlueprintModal
    };
  }

  window.TF.createUI = createUI;
})();
