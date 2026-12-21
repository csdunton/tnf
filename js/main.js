(function () {
  const { config, blueprint, sim, audio, rng, createRenderer, createUI } = window.TF;

  const canvas = document.getElementById("gameCanvas");
  const renderer = createRenderer(canvas);

  let save = config.loadSave();
  let screen = "title"; // "title" | "hideout" | "playing" | "result"
  let blueprintModalOpen = false;
  let activeSeed = save.lastSeed || "48219";
  let activeDebug = false;
  let runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);

  // Input state
  const keys = new Set();
  let smokePressed = false;
  let dashPressed = false;
  let firePressed = false;
  let rightMouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let hasMouseMoved = false;

  const ui = createUI({
    onPreviewSeed(seed) {
      activeDebug = false;
      activeSeed = seed;
      save.lastSeed = seed;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(seed), save);
      renderer.resetCamera();
    },
    onStartRun(seed) {
      audio.unlock();
      activeDebug = false;
      activeSeed = seed;
      save.lastSeed = seed;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(seed), save);
      renderer.resetCamera();
      smokePressed = false;
      dashPressed = false;
      firePressed = false;
      rightMouseDown = false;
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save);
    },
    onStartDebugCity(seed) {
      audio.unlock();
      activeDebug = true;
      activeSeed = seed;
      runState = sim.createRunState(blueprint.buildDebugCityBlueprint(seed), save);
      renderer.resetCamera();
      smokePressed = false;
      dashPressed = false;
      firePressed = false;
      rightMouseDown = false;
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save);
    },
    onOpenHideout() {
      audio.unlock();
      blueprintModalOpen = false;
      ui.setBlueprintModal(false);
      screen = "hideout";
      ui.refreshHideout(save);
      ui.showScreen("hideout");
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
      ui.refreshHideout(save);
      ui.refreshTitle(save);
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
      ui.updateHUD(runState, save);
    },
    onNewSeedRun() {
      activeDebug = false;
      const nextSeed = rng.randomSeedString();
      activeSeed = nextSeed;
      save.lastSeed = nextSeed;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(nextSeed), save);
      renderer.resetCamera();
      screen = "playing";
      ui.showScreen("playing");
      ui.updateHUD(runState, save);
    },
    onResetSave() {
      activeDebug = false;
      save = config.defaultSave();
      activeSeed = save.lastSeed;
      config.persistSave(save);
      runState = sim.createRunState(blueprint.buildCityBlueprint(activeSeed), save);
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
      screen === "playing"
    ) {
      e.preventDefault();
    }

    if (!keys.has(code)) {
      if (code === "KeyQ") smokePressed = true;
      if (code === "Space") dashPressed = true;
      if (code === "KeyG") firePressed = true;
      if (code === "Escape" && blueprintModalOpen) {
        blueprintModalOpen = false;
        ui.setBlueprintModal(false);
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
      else if (ev.type === "intimidate") audio.intimidate();
      else if (ev.type === "civ_kill") audio.civKill();
      else if (ev.type === "unlock") audio.unlock();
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

    if (screen === "playing" && !blueprintModalOpen) {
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
        aim: rightMouseDown || keys.has("KeyF"),
        hasAim: hasMouseMoved,
        aimAngle,
        firePressed,
        smokePressed,
        dashPressed
      };
      smokePressed = false;
      dashPressed = false;
      firePressed = false;

      sim.stepSimulation(runState, input, dt);
      consumeAudioEvents();
      ui.updateHUD(runState, save);

      if (runState.mode === "extracted" || runState.mode === "busted") {
        handleRunFinished();
      }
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
