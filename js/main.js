(function () {
  const { config, blueprint, sim, audio, rng, createRenderer, createUI } = window.TF;

  const canvas = document.getElementById("gameCanvas");
  const renderer = createRenderer(canvas);

  let save = config.loadSave();
  let screen = "title"; // "title" | "hideout" | "playing" | "result"
  let blueprintModalOpen = false;
  let computerModalOpen = false;
  let activeSeed = save.lastSeed || "48219";
  let activeDebug = false;
  let runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);

  // Input state
  const keys = new Set();
  let smokePressed = false;
  let dashPressed = false;
  let firePressed = false;
  let interactPressed = false;
  let knockoutPressed = false;
  let rightMouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let hasMouseMoved = false;

  function startHeistRun(seed) {
    audio.unlock();
    blueprintModalOpen = false;
    computerModalOpen = false;
    ui.setBlueprintModal(false);
    ui.setComputerModal(false);
    activeDebug = false;
    activeSeed = String(seed == null ? "" : seed).trim() || rng.randomSeedString();
    save.lastSeed = activeSeed;
    config.persistSave(save);
    runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);
    renderer.resetCamera();
    smokePressed = false;
    dashPressed = false;
    firePressed = false;
    interactPressed = false;
    knockoutPressed = false;
    rightMouseDown = false;
    screen = "playing";
    ui.showScreen("playing");
    ui.updateHUD(runState, save, activeSeed);
  }

  function enterHideout() {
    audio.unlock();
    blueprintModalOpen = false;
    computerModalOpen = false;
    ui.setBlueprintModal(false);
    ui.setComputerModal(false);
    activeDebug = false;
    keys.clear();
    smokePressed = false;
    dashPressed = false;
    firePressed = false;
    interactPressed = false;
    knockoutPressed = false;
    rightMouseDown = false;
    runState = sim.createRunState(blueprint.buildHideoutBlueprint(activeSeed), save);
    renderer.resetCamera();
    screen = "hideout";
    ui.refreshHideout(save);
    ui.showScreen("hideout");
    ui.setComputerModal(false);
    ui.updateHUD(runState, save, activeSeed);
  }

  function openComputerModal() {
    computerModalOpen = true;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    audio.computer();
    ui.setComputerModal(true, save);
  }

  function closeComputerModal() {
    computerModalOpen = false;
    keys.clear();
    interactPressed = false;
    rightMouseDown = false;
    ui.setComputerModal(false);
  }

  const ui = createUI({
    onPreviewSeed(seed) {
      activeDebug = false;
      activeSeed = seed;
      save.lastSeed = seed;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(seed), save);
      renderer.resetCamera();
    },
    onSelectSeed(seed) {
      activeDebug = false;
      activeSeed = String(seed == null ? "" : seed).trim() || "48219";
      save.lastSeed = activeSeed;
      config.persistSave(save);
      if (screen === "hideout") {
        ui.updateHUD(runState, save, activeSeed);
      }
    },
    onStartRun(seed) {
      startHeistRun(seed);
    },
    onStartDebugCity(seed) {
      audio.unlock();
      blueprintModalOpen = false;
      computerModalOpen = false;
      ui.setBlueprintModal(false);
      ui.setComputerModal(false);
      activeDebug = true;
      activeSeed = seed;
      runState = sim.createRunState(blueprint.buildDebugCityBlueprint(seed), save);
      renderer.resetCamera();
      smokePressed = false;
      dashPressed = false;
      firePressed = false;
      interactPressed = false;
      knockoutPressed = false;
      rightMouseDown = false;
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save, activeSeed);
    },
    onOpenHideout() {
      enterHideout();
    },
    onCloseComputer() {
      closeComputerModal();
    },
    onAbort() {
      if (screen === "hideout") {
        blueprintModalOpen = false;
        computerModalOpen = false;
        ui.setBlueprintModal(false);
        ui.setComputerModal(false);
        keys.clear();
        runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);
        renderer.resetCamera();
        screen = "title";
        ui.refreshTitle(save);
        ui.showScreen("title");
      } else {
        enterHideout();
      }
    },
    onBuyUpgrade(id) {
      const def = config.UPGRADES.find((u) => u.id === id);
      if (!def) return;
      const lvl = save.upgrades[id] || 0;
      if (lvl >= def.maxLevel) return;
      const cost = config.upgradeCost(def, lvl);
      if (save.bank < cost) return;
      save.bank -= cost;
      save.upgrades[id] = lvl + 1;
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.stats = sim.computePlayerStats(save.upgrades);
        p.smokes = p.stats.smokeCharges;
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onBuyToolBeltItem(itemId) {
      const def = config.TOOLBELT_ITEMS[itemId];
      if (!def) return;
      const maxSlots = config.maxToolBeltSlots(save.upgrades);
      if (save.bank < def.cost) return;
      if (!config.canAddToolBeltItem(save.toolBelt, maxSlots, itemId)) return;
      save.bank -= def.cost;
      config.addToolBeltItem(save.toolBelt, maxSlots, itemId);
      config.persistSave(save);
      audio.upgrade();
      if (screen === "hideout" && runState.blueprint.isHideout) {
        const p = runState.players[0];
        p.stats = sim.computePlayerStats(save.upgrades);
        p.toolBelt = config.cloneToolBelt(save.toolBelt);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onDiscardToolBeltSlot(slotIndex) {
      if (!Array.isArray(save.toolBelt) || slotIndex < 0 || slotIndex >= save.toolBelt.length) return;
      save.toolBelt.splice(slotIndex, 1);
      config.persistSave(save);
      if (screen === "hideout" && runState.blueprint.isHideout) {
        runState.players[0].toolBelt = config.cloneToolBelt(save.toolBelt);
        ui.updateHUD(runState, save, activeSeed);
      }
      ui.refreshHideout(save);
    },
    onRetrySeed() {
      audio.unlock();
      runState = sim.createRunState(
        activeDebug ? blueprint.buildDebugCityBlueprint(activeSeed) : blueprint.buildCityBlueprint(activeSeed),
        save
      );
      renderer.resetCamera();
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save, activeSeed);
    },
    onNewSeedRun() {
      startHeistRun(rng.randomSeedString());
    },
    onResetSave() {
      activeDebug = false;
      save = config.defaultSave();
      activeSeed = save.lastSeed;
      config.persistSave(save);
      if (screen === "hideout") {
        runState = sim.createRunState(blueprint.buildHideoutBlueprint(activeSeed), save);
        ui.updateHUD(runState, save, activeSeed);
      } else {
        runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);
      }
      renderer.resetCamera();
      ui.refreshHideout(save);
      ui.refreshTitle(save);
    },
    onToggleBlueprint(show) {
      blueprintModalOpen = show;
      ui.setBlueprintModal(show, runState.blueprint);
    }
  });

  function isTypingTarget(el) {
    return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
  }

  window.addEventListener("keydown", (e) => {
    if (isTypingTarget(e.target)) return;
    const code = e.code;

    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code) &&
      (screen === "playing" || screen === "hideout")
    ) {
      e.preventDefault();
    }

    if (!keys.has(code)) {
      if (code === "KeyQ") smokePressed = true;
      if (code === "Space") dashPressed = true;
      if (code === "KeyG") firePressed = true;
      if (code === "KeyE") interactPressed = true;
      if (code === "KeyV") knockoutPressed = true;
      if (code === "Escape") {
        if (blueprintModalOpen) {
          blueprintModalOpen = false;
          ui.setBlueprintModal(false);
        } else if (computerModalOpen) {
          closeComputerModal();
        }
      }
      if (code === "KeyM") {
        const muted = audio.toggleMute();
        document.getElementById("btnMute").textContent = muted ? "🔇" : "🔊";
      }
    }
    keys.add(code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
    rightMouseDown = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
    hasMouseMoved = true;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (screen !== "playing" || blueprintModalOpen) return;
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
    hasMouseMoved = true;
    if (e.button === 0) firePressed = true;
    if (e.button === 2) rightMouseDown = true;
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 2) rightMouseDown = false;
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  function consumeAudioEvents() {
    while (runState.events.length) {
      const ev = runState.events.shift();
      if (ev.type === "loot") audio.loot();
      else if (ev.type === "fence_sell") audio.fenceSell();
      else if (ev.type === "smoke") audio.smoke();
      else if (ev.type === "dash") audio.dash();
      else if (ev.type === "alert") audio.alert();
      else if (ev.type === "heat_up") audio.heatUp();
      else if (ev.type === "extract") audio.extract();
      else if (ev.type === "busted") audio.busted();
      else if (ev.type === "gunshot") audio.gunshot();
      else if (ev.type === "cam_break") audio.camBreak();
      else if (ev.type === "window_break") audio.windowBreak();
      else if (ev.type === "intimidate") audio.intimidate();
      else if (ev.type === "knockout") audio.knockout();
      else if (ev.type === "civ_kill") audio.civKill();
      else if (ev.type === "cop_gunshot") audio.copGunshot();
      else if (ev.type === "player_hit") audio.playerHit();
      else if (ev.type === "armor_block") audio.armorBlock();
      else if (ev.type === "cop_kill") audio.copKill();
      else if (ev.type === "unlock") audio.unlock();
      else if (ev.type === "panel_disable") audio.panelDisable();
      else if (ev.type === "open_computer") {
        openComputerModal();
      } else if (ev.type === "leave_hideout") {
        startHeistRun(activeSeed);
        break;
      }
    }
  }

  function handleRunFinished() {
    const res = runState.result;
    if (!res) return;
    res.isDebug = Boolean(runState.blueprint.isDebug);

    if (!runState.blueprint.isDebug) {
      save.runs += 1;
      if (res.status === "extracted") {
        save.extractions += 1;
        save.bank += res.totalPayout;
        save.totalStolen += res.totalPayout;
        save.bestRun = Math.max(save.bestRun, res.totalPayout);
      }
      config.persistSave(save);
    }
    ui.refreshTitle(save);
    ui.refreshHideout(save);
    screen = "result";
    ui.showResult(res);
  }

  // Initial UI sync
  ui.refreshTitle(save);
  ui.refreshHideout(save);
  ui.showScreen("title");

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    if ((screen === "playing" || screen === "hideout") && !blueprintModalOpen && !computerModalOpen) {
      const p = runState.players[0];
      let aimAngle = p.angle;
      if (hasMouseMoved) {
        const worldMouse = renderer.screenToWorld(mouseX, mouseY);
        aimAngle = Math.atan2(worldMouse.y - p.y, worldMouse.x - p.x);
      }

      const input = {
        up: keys.has("KeyW") || keys.has("ArrowUp"),
        down: keys.has("KeyS") || keys.has("ArrowDown"),
        left: keys.has("KeyA") || keys.has("ArrowLeft"),
        right: keys.has("KeyD") || keys.has("ArrowRight"),
        sprint: keys.has("ShiftLeft") || keys.has("ShiftRight"),
        sneak: keys.has("KeyC") || keys.has("ControlLeft"),
        interact: keys.has("KeyE"),
        interactPressed,
        aim: rightMouseDown || keys.has("KeyF"),
        hasAim: hasMouseMoved,
        aimAngle,
        firePressed,
        smokePressed,
        dashPressed,
        knockoutPressed
      };
      smokePressed = false;
      dashPressed = false;
      firePressed = false;
      interactPressed = false;
      knockoutPressed = false;

      sim.stepSimulation(runState, input, dt);
      if (runState.players[0].toolBeltDirty) {
        runState.players[0].toolBeltDirty = false;
        if (!runState.blueprint.isDebug) {
          save.toolBelt = config.cloneToolBelt(runState.players[0].toolBelt);
          config.persistSave(save);
        }
      }
      consumeAudioEvents();
      ui.updateHUD(runState, save, activeSeed);

      if (screen === "playing" && (runState.mode === "extracted" || runState.mode === "busted")) {
        handleRunFinished();
      }
      renderer.render(runState, false);
    } else if (screen === "hideout") {
      // Keep camera centered on player inside RV when terminal/blueprint modal is open
      runState.time += dt;
      renderer.render(runState, false);
    } else {
      // Gentle living city preview behind overlays
      runState.time += dt;
      renderer.render(runState, screen !== "result");
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
