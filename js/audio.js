(function () {
  window.TF = window.TF || {};

  let ctx = null;
  let muted = false;
  let weatherNodes = null;
  let cruiserNodes = null;
  let sirenClock = 0;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, endFreq, duration, type = "sine", volume = 0.12, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration = 0.25, volume = 0.08, filterType = "lowpass", filterFreq = 1100) {
    const c = ensureContext();
    if (!c) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  function ensureWeatherNodes() {
    if (weatherNodes) return weatherNodes;
    if (!ctx || ctx.state !== "running" || muted) return null;
    const sampleRate = ctx.sampleRate || 44100;
    const len = sampleRate * 2;
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1450;
    rainFilter.Q.value = 0.7;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.8;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    weatherNodes = { masterGain, rainGain, windGain, rainFilter };
    return weatherNodes;
  }

  function ensureCruiserNodes() {
    if (cruiserNodes) return cruiserNodes;
    if (!ctx || ctx.state !== "running" || muted) return null;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // Subtle cruiser engine hum
    const engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 62;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 240;
    engineFilter.Q.value = 1.2;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);
    engineOsc.start();

    // Alternating wail/yelp emergency siren
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = "triangle";
    sirenOsc.frequency.value = 680;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = "bandpass";
    sirenFilter.frequency.value = 1150;
    sirenFilter.Q.value = 0.85;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0;
    sirenOsc.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(masterGain);
    sirenOsc.start();

    cruiserNodes = { masterGain, engineOsc, engineFilter, engineGain, sirenOsc, sirenFilter, sirenGain };
    return cruiserNodes;
  }

  const sfx = {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted && ctx) {
        if (weatherNodes) {
          try {
            weatherNodes.masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
          } catch (_) {}
        }
        if (cruiserNodes) {
          try {
            cruiserNodes.masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
          } catch (_) {}
        }
      }
      return muted;
    },
    updateWeather(atmo, dt, active = true, isIndoors = false) {
      if (!ctx || ctx.state !== "running") return;
      const nodes = ensureWeatherNodes();
      if (!nodes) return;
      const now = ctx.currentTime;
      const tc = Math.max(0.08, Math.min(0.45, (dt || 0.016) * 10));
      if (muted || !active || !atmo) {
        nodes.masterGain.gain.setTargetAtTime(0, now, 0.12);
        return;
      }
      let rainTarget = Math.max(0, Math.min(1, atmo.rainDensity || 0)) * 0.045;
      const snowVal = Math.max(0, Math.min(1, atmo.snowDensity || 0));
      const windExcess = Math.max(0, Math.min(2.0, (atmo.windSpeed || 1) - 1.0)) * 0.5;
      let windTarget = Math.min(1, snowVal * 0.65 + windExcess * 0.55) * 0.035;
      if (isIndoors) {
        // Silence exterior wind completely & muffle rain softly inside buildings/hideout
        windTarget = 0;
        rainTarget *= 0.25;
        nodes.rainFilter.frequency.setTargetAtTime(520, now, 0.18);
      } else {
        nodes.rainFilter.frequency.setTargetAtTime(1450, now, 0.18);
      }
      nodes.masterGain.gain.setTargetAtTime(1.0, now, 0.18);
      nodes.rainGain.gain.setTargetAtTime(rainTarget, now, tc);
      nodes.windGain.gain.setTargetAtTime(windTarget, now, tc);
    },
    updateCruisers(cruisers, listenerPos, dt, active = true, isIndoors = false, floor = 0) {
      if (!ctx || ctx.state !== "running") return;
      const nodes = ensureCruiserNodes();
      if (!nodes) return;
      const now = ctx.currentTime;
      if (muted || !active || !cruisers || !cruisers.length || !listenerPos) {
        nodes.masterGain.gain.setTargetAtTime(0, now, 0.08);
        nodes.engineGain.gain.setTargetAtTime(0, now, 0.08);
        nodes.sirenGain.gain.setTargetAtTime(0, now, 0.08);
        return;
      }
      let minEngineD = Infinity;
      let engineSpd = 0;
      let minSirenD = Infinity;
      let sirenState = "patrol";
      for (let i = 0; i < cruisers.length; i++) {
        const c = cruisers[i];
        const d = Math.hypot(c.x - listenerPos.x, c.y - listenerPos.y);
        if (c.state !== "parked_alert" && c.state !== "idle_abandoned" && d < minEngineD) {
          minEngineD = d;
          engineSpd = c.speed || 0;
        }
        if (c.sirenActive && d < minSirenD) {
          minSirenD = d;
          sirenState = c.state;
        }
      }
      const tc = Math.max(0.05, Math.min(0.25, (dt || 0.016) * 8));
      const engRange = 620;
      let engVol = minEngineD < engRange ? Math.pow(1 - minEngineD / engRange, 1.55) * 0.042 : 0;
      const engFreq = 58 + Math.min(1, engineSpd / 340) * 54;
      const sirRange = 1150;
      let sirVol = minSirenD < sirRange ? Math.pow(1 - minSirenD / sirRange, 1.35) * 0.062 : 0;

      if (isIndoors) {
        const floorAtten = floor >= 1 ? 0.85 : 1.0;
        engVol *= 0.32 * floorAtten;
        sirVol *= 0.38;
        nodes.engineFilter.frequency.setTargetAtTime(125, now, 0.14);
        nodes.sirenFilter.frequency.setTargetAtTime(580, now, 0.14);
      } else {
        nodes.engineFilter.frequency.setTargetAtTime(250, now, 0.14);
        nodes.sirenFilter.frequency.setTargetAtTime(1450, now, 0.14);
      }

      if (sirVol > 0.0005) {
        sirenClock += dt || 0.016;
        // Yelp when close & actively racing; classic wail when parked or farther away
        const useYelp = sirenState === "responding" && minSirenD < 460;
        const rate = useYelp ? 1.75 : 0.28;
        const sweep = 0.5 + 0.5 * Math.sin(sirenClock * rate * Math.PI * 2);
        const sirFreq = useYelp ? (660 + sweep * 560) : (580 + sweep * 460);
        nodes.sirenOsc.frequency.setTargetAtTime(sirFreq, now, 0.04);
      }

      nodes.masterGain.gain.setTargetAtTime(1.0, now, 0.12);
      nodes.engineOsc.frequency.setTargetAtTime(engFreq, now, tc);
      nodes.engineGain.gain.setTargetAtTime(engVol, now, tc);
      nodes.sirenGain.gain.setTargetAtTime(sirVol, now, tc);
    },
    thunder(intensity = 0.85) {
      const c = ensureContext();
      if (!c) return;
      const amp = Math.max(0.25, Math.min(1.25, intensity));
      const now = c.currentTime;
      const dur = 1.45;
      const bufSize = Math.floor(c.sampleRate * dur);
      const buffer = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const env = Math.pow(1 - i / bufSize, 1.35);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = c.createBufferSource();
      src.buffer = buffer;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(220, now);
      lp.frequency.exponentialRampToValueAtTime(95, now + dur);
      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.22 * amp, now + 0.08);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(c.destination);
      src.start(now);

      // Deep sub-bass rumble sweep
      const osc = c.createOscillator();
      const oGain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 1.15);
      oGain.gain.setValueAtTime(0.0001, now);
      oGain.gain.linearRampToValueAtTime(0.11 * amp, now + 0.06);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      osc.connect(oGain);
      oGain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 1.22);
    },
    loot() {
      tone(660, 990, 0.11, "triangle", 0.11);
      tone(990, 1320, 0.12, "triangle", 0.09, 0.06);
    },
    fenceSell() {
      tone(523, 523, 0.08, "square", 0.06);
      tone(784, 784, 0.09, "square", 0.06, 0.07);
      tone(1046, 1318, 0.22, "triangle", 0.1, 0.14);
    },
    smoke() {
      noiseBurst(0.45, 0.14);
      tone(220, 90, 0.28, "sine", 0.05);
    },
    jump() {
      noiseBurst(0.11, 0.08, "bandpass", 520);
      tone(190, 360, 0.12, "triangle", 0.07);
    },
    landSoft() {
      noiseBurst(0.08, 0.07, "lowpass", 420);
      tone(120, 68, 0.09, "sine", 0.08);
    },
    landHard() {
      noiseBurst(0.22, 0.22, "lowpass", 360);
      tone(135, 38, 0.22, "sawtooth", 0.18);
      tone(88, 32, 0.26, "sine", 0.22);
    },
    softBounce() {
      tone(420, 360, 0.11, "triangle", 0.08);
      tone(320, 260, 0.14, "triangle", 0.07, 0.10);
    },
    reconPing() {
      tone(1180, 1480, 0.055, "sine", 0.045);
    },
    alert() {
      tone(420, 640, 0.12, "sawtooth", 0.08);
      tone(640, 820, 0.14, "sawtooth", 0.08, 0.1);
    },
    heatUp() {
      tone(520, 740, 0.16, "sawtooth", 0.07);
      tone(740, 520, 0.16, "sawtooth", 0.07, 0.16);
    },
    extract() {
      tone(440, 440, 0.11, "triangle", 0.1);
      tone(554, 554, 0.11, "triangle", 0.1, 0.09);
      tone(659, 880, 0.3, "triangle", 0.12, 0.18);
    },
    busted() {
      tone(260, 90, 0.38, "sawtooth", 0.12);
      tone(190, 65, 0.45, "square", 0.08, 0.12);
    },
    upgrade() {
      tone(587, 880, 0.14, "triangle", 0.09);
      tone(880, 1174, 0.18, "triangle", 0.09, 0.08);
    },
    gunshot() {
      noiseBurst(0.055, 0.44, "highpass", 1500);
      noiseBurst(0.18, 0.38, "bandpass", 980);
      tone(195, 42, 0.13, "sawtooth", 0.28);
      noiseBurst(0.28, 0.14, "lowpass", 2400);
    },
    camBreak() {
      noiseBurst(0.18, 0.11);
      tone(1400, 320, 0.15, "square", 0.06);
      tone(880, 260, 0.12, "triangle", 0.06, 0.05);
    },
    windowBreak() {
      noiseBurst(0.24, 0.16, "highpass", 2400);
      tone(2800, 1300, 0.12, "triangle", 0.075, 0);
      tone(3600, 1700, 0.1, "sine", 0.065, 0.025);
      tone(2100, 950, 0.14, "triangle", 0.06, 0.055);
      tone(4200, 2200, 0.09, "sine", 0.05, 0.09);
    },
    intimidate() {
      tone(280, 360, 0.09, "triangle", 0.07);
    },
    knockout() {
      noiseBurst(0.09, 0.12, "lowpass", 420);
      tone(135, 55, 0.11, "triangle", 0.12);
    },
    chopWhoosh() {
      noiseBurst(0.10, 0.08, "bandpass", 1650);
      tone(540, 210, 0.10, "triangle", 0.06);
    },
    nightstickWhoosh() {
      noiseBurst(0.14, 0.10, "bandpass", 920);
      tone(420, 140, 0.15, "triangle", 0.075);
    },
    nightstickHit() {
      noiseBurst(0.14, 0.19, "lowpass", 320);
      tone(125, 48, 0.16, "triangle", 0.18);
    },
    civKill() {
      noiseBurst(0.22, 0.16);
      tone(150, 52, 0.28, "sawtooth", 0.14);
      tone(110, 48, 0.32, "square", 0.08, 0.05);
    },
    copGunshot() {
      noiseBurst(0.05, 0.26, "highpass", 1400);
      noiseBurst(0.15, 0.22, "bandpass", 900);
      tone(185, 52, 0.11, "sawtooth", 0.16);
    },
    playerHit() {
      noiseBurst(0.12, 0.17);
      tone(160, 62, 0.14, "square", 0.12);
    },
    armorBlock() {
      noiseBurst(0.08, 0.12, "bandpass", 1800);
      tone(880, 340, 0.12, "triangle", 0.11);
      tone(1320, 660, 0.08, "sine", 0.07, 0.02);
    },
    copKill() {
      noiseBurst(0.24, 0.18);
      tone(140, 44, 0.3, "sawtooth", 0.15);
      tone(98, 42, 0.34, "square", 0.09, 0.06);
    },
    unlock() {
      tone(420, 560, 0.07, "square", 0.06);
      tone(760, 980, 0.11, "triangle", 0.08, 0.07);
    },
    computer() {
      tone(520, 780, 0.08, "triangle", 0.08);
      tone(880, 1040, 0.1, "sine", 0.07, 0.06);
    },
    panelDisable() {
      noiseBurst(0.16, 0.1);
      tone(680, 180, 0.22, "sawtooth", 0.07);
      tone(420, 140, 0.18, "triangle", 0.07, 0.09);
    },
    targetBell() {
      noiseBurst(0.035, 0.07, "highpass", 3200);
      tone(1320, 1312, 0.42, "sine", 0.13, 0);
      tone(2640, 2628, 0.28, "sine", 0.08, 0);
      tone(3520, 3500, 0.18, "triangle", 0.05, 0);
    },
    placeItem() {
      tone(240, 360, 0.09, "triangle", 0.09);
      tone(480, 520, 0.07, "sine", 0.06, 0.05);
    },
    pickupItem() {
      tone(380, 560, 0.1, "triangle", 0.08);
    },
    searchDone() {
      noiseBurst(0.08, 0.06, "bandpass", 1400);
      tone(520, 680, 0.08, "triangle", 0.06);
    },
    keyFound() {
      tone(1240, 1560, 0.09, "sine", 0.08);
      tone(1680, 2040, 0.11, "triangle", 0.07, 0.05);
    },
    safeUnlock() {
      noiseBurst(0.07, 0.10, "lowpass", 650);
      tone(340, 480, 0.10, "square", 0.06);
      tone(740, 1120, 0.18, "triangle", 0.09, 0.09);
    },
    safeLocked() {
      tone(180, 140, 0.11, "sawtooth", 0.06);
    },
    civGasp() {
      noiseBurst(0.08, 0.055, "bandpass", 1850);
      tone(310, 590, 0.11, "triangle", 0.075);
    },
    civDial() {
      tone(697, 697, 0.11, "sine", 0.048, 0);
      tone(1209, 1209, 0.11, "sine", 0.042, 0);
      tone(852, 852, 0.09, "sine", 0.042, 0.12);
    },
    civCallCancel() {
      tone(520, 210, 0.11, "triangle", 0.06);
    },
    civReport() {
      tone(820, 1080, 0.10, "sawtooth", 0.065, 0);
      tone(1080, 880, 0.13, "sawtooth", 0.065, 0.10);
    },
    civPanic() {
      noiseBurst(0.10, 0.05, "bandpass", 1500);
      tone(460, 740, 0.09, "triangle", 0.07, 0);
      tone(740, 390, 0.11, "triangle", 0.06, 0.08);
    },
    elevatorDing() {
      tone(1046.5, 1042, 0.65, "sine", 0.16, 0);
      tone(2093, 2085, 0.48, "sine", 0.09, 0);
      tone(3136, 3120, 0.28, "triangle", 0.05, 0);
    }
  };

  window.TF.audio = sfx;
})();
