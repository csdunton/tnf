(function () {
  window.TF = window.TF || {};

  function money(n) {
    return "$" + Math.round(n || 0).toLocaleString();
  }

  function createUI(callbacks) {
    const els = {
      hud: document.getElementById("hud"),
      hudBank: document.getElementById("hudBank"),
      hudRunLoot: document.getElementById("hudRunLoot"),
      hudBagInfo: document.getElementById("hudBagInfo"),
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
    document.getElementById("btnResetSave").addEventListener("click", () => {
      if (confirm("Reset your bankroll and all hideout upgrades?")) {
        callbacks.onResetSave();
      }
    });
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

    function showScreen(screen) {
      els.hud.classList.toggle("hidden", screen !== "playing");
      els.titleOverlay.classList.toggle("hidden", screen !== "title");
      els.hideoutOverlay.classList.toggle("hidden", screen !== "hideout");
      els.resultOverlay.classList.toggle("hidden", screen !== "result");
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

      els.hudBank.textContent = money(save.bank);
      els.hudRunLoot.textContent = money(runTotal);
      els.hudBagInfo.textContent = `Bag ${p.bag.length}/${p.stats.bagSlots} · Hot ${money(totals.hotAtFence)} · Fenced ${money(p.fencedCash)}`;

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
