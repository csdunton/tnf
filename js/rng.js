(function () {
  window.TF = window.TF || {};

  function hashSeed(str) {
    const s = String(str == null ? "48219" : str).trim() || "48219";
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seedInput) {
    let a = hashSeed(seedInput);
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      range(min, max) {
        return min + next() * (max - min);
      },
      int(min, max) {
        return Math.floor(min + next() * (max - min + 1));
      },
      pick(arr) {
        return arr[Math.floor(next() * arr.length)];
      },
      shuffle(arr) {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      }
    };
  }

  function randomSeedString() {
    return String(Math.floor(10000 + Math.random() * 89999));
  }

  window.TF.rng = { createRng, hashSeed, randomSeedString };
})();
