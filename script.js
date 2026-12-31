(() => {
  "use strict";

  // دعم الموبايلات القديمة
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
  }

  const $ = (id) => document.getElementById(id);

  // =========================================================================
  // يمكنك تعديل الرسالة والأسماء والسنة بسهولة من هنا، أو عبر الرابط:
  // ?to=منار&from=محمد&year=2027&msg=كلامك هنا
  // =========================================================================
  const DEFAULT_RECIPIENT = "منار";
  const DEFAULT_SENDER = "محمد";
  const DEFAULT_YEAR = "2027";
  // ✏️ اكتب كلامك لمنار هنا بين العلامتين ` ` (كل سطر جديد هيظهر سطر جديد)
  const DEFAULT_MESSAGE = `حبيبي ❤️
  سنة جديدة وإحنا سوا، وكل سنة وإحنا مع بعض وبنحب بعض 🌹
  حقك عليا على كل يوم أو دقيقة ضايقتك فيها 💐
  حصل حاجات كتير السنة دي وعدينا منها وفضلنا سوا 🧸
  وهنفضل سوا دايمًا يارب 🤍
  بحبك يا نور عيني، يا أحلى حاجة في حياتي 💕
  بتمنالنا سنة كلها فرحة شبه ضحكتك الحلوة اللي بتنور حياتي 🌷
  ربنا يديمك ليا يا نور عيني بخير وصحة وعافية ❤️
  كل سنة وإنتِ طيبة يا منارتي 🧸🌹❤️`;

  const params = new URLSearchParams(window.location.search);
  const RECIPIENT = (params.get("to") || DEFAULT_RECIPIENT).trim() || DEFAULT_RECIPIENT;
  const SENDER = (params.get("from") || DEFAULT_SENDER).trim() || DEFAULT_SENDER;
  const rawYear = parseInt(params.get("year") || DEFAULT_YEAR, 10);
  const YEAR = Number.isFinite(rawYear) && rawYear > 1900 && rawYear < 9999 ? String(rawYear) : DEFAULT_YEAR;
  const PREV_YEAR = String(Number(YEAR) - 1);
  const YEAR_PREFIX = YEAR.slice(0, -1);
  const NEW_LAST = YEAR.slice(-1);
  const MATCHBOX_LABEL = (params.get("brand") || SENDER).trim() || SENDER;
  const CUSTOM_MESSAGE = (params.get("msg") || DEFAULT_MESSAGE).trim() || DEFAULT_MESSAGE;

  const COLORS = {
    skyTop: "#0a111f",
    skyDeep: "#0d1526",
    skyMid: "#1d2c3f",
    skyHorizon: "#2c3f52",
    skyGlow: "#344a60",
    buildingBack: "#1a2634",
    buildingMid: "#141f2b",
    buildingFront: "#111a24",
    windowWarm: "#f5dc99",
    windowSoft: "#ffe8b6",
    windowCool: "#7ca2c4",
    ground: "#1e2733",
    groundDeep: "#131922",
    groundTop: "#485666",
    cream: "#fff6dc",
    creamBright: "#fffdf3",
    marigold: "#ffbe3b",
    orange: "#ff7e29",
    coral: "#ff5c5f",
    rose: "#ff5e82",
    roseSoft: "#ff99b2",
    crimson: "#d13239",
    crimsonDark: "#8e1d24",
    crimsonBright: "#e8484f",
    cyan: "#5ce1e6",
    fuse: "#d8c4a0",
    fuseShadow: "#8d7b5d",
    fuseChar: "#36312d",
    wood: "#d9a973",
    woodDark: "#9c6d40",
    woodLight: "#f0c996",
    bottleMid: "#215a50",
    bottleRim: "#5ca698",
    boxCream: "#e8d7b8",
    gold: "#f5c542",
    goldBright: "#ffe07d",
    textMuted: "#b9c4d0",
  };

  const ARABIC_FONT = '"Amiri", Georgia, "Times New Roman", serif';
  const NUM_FONT = '"Playfair Display", Georgia, "Times New Roman", serif';
  const SANS_FONT = '"Cairo", system-ui, -apple-system, sans-serif';

  const canvas = $("scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const hitMatchBtn = $("hit-match");
  const replayHintBtn = $("replay-hint");
  const finalMessageEl = $("final-message");
  const finalMessageTextEl = $("final-message-text");

  finalMessageTextEl.textContent = CUSTOM_MESSAGE;

  // Viewport & layout state
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let isPortrait = height > width * 1.05;
  let stageW = width;
  let stageLeft = 0;
  let unit = 1;
  let groundY = height * 0.89;

  const smallSide = () => Math.min(width, height);

  // Offscreen cached layers for crisp 60fps performance
  const skyCache = document.createElement("canvas");
  const skyCacheCtx = skyCache.getContext("2d");
  const samplerCanvas = document.createElement("canvas");
  const samplerCtx = samplerCanvas.getContext("2d");

  // Deterministic PRNG for consistent skyline & stars across resizes
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Scene geometry objects updated on resize
  let stars = [];
  let buildings = { back: [], mid: [], front: [] };
  let clouds = [];
  let fusePoints = [];
  let fuseCumLen = [];
  let fuseTotalLen = 1;
  let scene = {};

  // Simulation state
  const PHASE = {
    IDLE: "idle",
    AUTO_DRAG: "auto_drag",
    FUSE_BURN: "fuse_burn",
    LAUNCH: "launch",
    BURST_OLD: "burst_old",
    CHANGE_DIGIT: "change_digit",
    WISH: "wish",
  };

  let phase = PHASE.IDLE;
  let phaseTime = 0;
  let globalTime = 0;
  let promptAlpha = 1;
  let burnT = 0;
  let cameraOffsetY = 0;
  let rocketOffsetY = 0;
  let rocketTilt = 0;
  let rocketAlpha = 1;
  let shakeMag = 0;
  let flashAlpha = 0;
  let flashColor = COLORS.cream;
  let flashX = 0;
  let flashY = 0;
  let yearAlpha = 0;
  let nextAmbientFirework = 0;
  let nextFloatingHeart = 0;
  let replayHintShown = false;
  let finalMsgShown = false;
  let streakAlpha = 0;
  let cloudAlpha = 0;
  let cloudScroll = 0;

  let oldTextLines = [];
  let prefixTextLines = [];
  let newDigitTextLines = [];
  let wishTextLines = [];
  let prefixTextAlpha = 0;
  let mainTextAlpha = 0;

  // Matchstick interaction state
  const match = {
    dragging: false,
    pointerId: null,
    lit: false,
    visible: true,
    alpha: 1,
    x: 0,
    y: 0,
    restX: 0,
    restY: 0,
    angle: -0.98,
    restAngle: -0.98,
    dragDist: 0,
    autoStartX: 0,
    autoStartY: 0,
    autoStartAngle: -0.98,
    ignitingFuse: false,
    igniteTimer: 0,
    hovering: false,
    glow: 0,
    returning: false,
  };

  // Particle pools
  let sparks = [];
  let smoke = [];
  let bangs = [];
  let textParticles = [];
  let staticDigitParticles = [];
  let motionStreaks = [];
  let ambientDust = [];
  let floatingHearts = [];
  let bigHeart = -1;

  // Subtle Web Audio procedural sound engine (unlocked on user gesture)
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    fuseNode: null,
    fuseGain: null,
    noiseBuffer: null,
  };

  function ensureAudio() {
    if (audio.muted) return null;
    try {
      if (!audio.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        audio.ctx = new AudioCtx();
        audio.master = audio.ctx.createGain();
        audio.master.gain.value = 0.28;
        audio.master.connect(audio.ctx.destination);

        const len = audio.ctx.sampleRate * 2;
        const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        audio.noiseBuffer = buf;
      }
      if (audio.ctx.state === "suspended") {
        audio.ctx.resume().catch(() => {});
      }
      return audio.ctx;
    } catch {
      return null;
    }
  }

  function playMatchStrike() {
    const ac = ensureAudio();
    if (!ac || !audio.noiseBuffer) return;
    try {
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = audio.noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(4200, now + 0.09);
      filter.Q.value = 2.4;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.65, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      src.start(now);
      src.stop(now + 0.24);
    } catch {}
  }

  function startFuseSound() {
    const ac = ensureAudio();
    if (!ac || !audio.noiseBuffer) return;
    stopFuseSound();
    try {
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = audio.noiseBuffer;
      src.loop = true;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(3400, now);
      filter.Q.value = 1.6;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.12);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      src.start(now);

      audio.fuseNode = src;
      audio.fuseGain = gain;
    } catch {}
  }

  function stopFuseSound() {
    try {
      if (audio.fuseGain && audio.ctx) {
        const now = audio.ctx.currentTime;
        audio.fuseGain.gain.cancelScheduledValues(now);
        audio.fuseGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      if (audio.fuseNode) {
        const node = audio.fuseNode;
        setTimeout(() => {
          try {
            node.stop();
          } catch {}
        }, 120);
      }
    } catch {}
    audio.fuseNode = null;
    audio.fuseGain = null;
  }

  function playLaunchWhoosh() {
    const ac = ensureAudio();
    if (!ac || !audio.noiseBuffer) return;
    try {
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = audio.noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.75);
      filter.frequency.exponentialRampToValueAtTime(520, now + 1.55);
      filter.Q.value = 0.9;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.7, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      src.start(now);
      src.stop(now + 1.65);

      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 1.35);

      const og = ac.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.045, now + 0.25);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

      osc.connect(og);
      og.connect(audio.master);
      osc.start(now);
      osc.stop(now + 1.45);
    } catch {}
  }

  function playBoom(intensity = 1) {
    const ac = ensureAudio();
    if (!ac || !audio.noiseBuffer) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(120 * Math.max(0.7, intensity), now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);

      const og = ac.createGain();
      og.gain.setValueAtTime(0.001, now);
      og.gain.linearRampToValueAtTime(0.8 * intensity, now + 0.012);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      osc.connect(og);
      og.connect(audio.master);
      osc.start(now);
      osc.stop(now + 0.56);

      const src = ac.createBufferSource();
      src.buffer = audio.noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.78);

      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.018);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.85 * Math.max(0.65, intensity));

      src.connect(filter);
      filter.connect(ng);
      ng.connect(audio.master);
      src.start(now);
      src.stop(now + 0.9);
    } catch {}
  }

  function playShimmerChime() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, now + i * 0.08);
        g.gain.linearRampToValueAtTime(0.045, now + i * 0.08 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 1.4);
        osc.connect(g);
        g.connect(audio.master);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 1.45);
      });
    } catch {}
  }

  // Geometry helpers
  function cubicBezier(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const mt3 = mt2 * mt;
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x: mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x,
      y: mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y,
    };
  }

  function buildFuseCurve() {
    const { nozzleX, nozzleY, neckTopY, bottleX, neckW, fuseTipX, fuseTipY } = scene;
    const lipRightX = bottleX + neckW * 0.56;
    const span = Math.max(40, fuseTipX - bottleX);

    const seg1 = [
      { x: fuseTipX, y: fuseTipY },
      { x: fuseTipX - span * 0.24, y: groundY - 2 * unit },
      { x: bottleX + span * 0.5, y: groundY - 1 * unit },
      { x: bottleX + span * 0.34, y: groundY - 22 * unit },
    ];
    const seg2 = [
      seg1[3],
      { x: bottleX + span * 0.22, y: groundY - 48 * unit },
      { x: bottleX + 26 * unit, y: neckTopY - 18 * unit },
      { x: lipRightX + 4 * unit, y: neckTopY - 11 * unit },
    ];
    const seg3 = [
      seg2[3],
      { x: bottleX + 2 * unit, y: neckTopY - 6 * unit },
      { x: nozzleX + 1 * unit, y: neckTopY + 12 * unit },
      { x: nozzleX, y: nozzleY },
    ];

    const pts = [];
    const stepsPerSeg = 42;
    [seg1, seg2, seg3].forEach((seg, si) => {
      const start = si === 0 ? 0 : 1;
      for (let i = start; i <= stepsPerSeg; i++) {
        pts.push(cubicBezier(seg[0], seg[1], seg[2], seg[3], i / stepsPerSeg));
      }
    });

    fusePoints = pts;
    fuseCumLen = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      fuseCumLen.push(total);
    }
    fuseTotalLen = Math.max(1, total);
  }

  function getPointOnFuse(progress) {
    const clamped = Math.max(0, Math.min(1, progress));
    const targetLen = clamped * fuseTotalLen;
    let lo = 0;
    let hi = fuseCumLen.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (fuseCumLen[mid] <= targetLen) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(0.0001, fuseCumLen[hi] - fuseCumLen[lo]);
    const f = (targetLen - fuseCumLen[lo]) / segLen;
    const a = fusePoints[lo];
    const b = fusePoints[hi];
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      tx: (b.x - a.x) / segLen,
      ty: (b.y - a.y) / segLen,
    };
  }

  function generateSkyline() {
    const rng = createRng(20270101);

    stars = [];
    const starCount = Math.round(Math.max(60, Math.min(165, (width * height) / 6800)));
    for (let i = 0; i < starCount; i++) {
      const band = Math.pow(rng(), 1.32);
      stars.push({
        x: rng() * width,
        y: band * groundY * 0.82,
        r: 0.45 + rng() * 1.15,
        alpha: 0.25 + rng() * 0.65,
        twinkleSpeed: 0.8 + rng() * 2.2,
        phase: rng() * Math.PI * 2,
        cool: rng() > 0.55,
      });
    }

    const buildLayer = (minW, maxW, minH, maxH, gapChance, winChance, spireChance) => {
      const arr = [];
      let x = -20;
      while (x < width + 20) {
        if (rng() < gapChance) {
          x += (6 + rng() * 16) * unit;
        }
        const bw = (minW + rng() * (maxW - minW)) * unit;
        const bh = (minH + rng() * (maxH - minH)) * unit;
        const hasSpire = rng() < spireChance;
        const spireOffset = 0.25 + rng() * 0.5;
        const spireH = (12 + rng() * 26) * unit;
        const hasSteppedTop = !hasSpire && rng() < 0.28;
        const windows = [];

        const padX = Math.max(4, bw * 0.14);
        const padY = Math.max(6, 10 * unit);
        const stepX = Math.max(6, 9.5 * unit);
        const stepY = Math.max(7, 11.5 * unit);

        for (let wy = padY; wy < bh - 8 * unit; wy += stepY) {
          for (let wx = padX; wx < bw - padX - 2 * unit; wx += stepX) {
            if (rng() < winChance) {
              const kind = rng();
              windows.push({
                rx: wx,
                ry: wy,
                w: Math.max(2, 3.2 * unit),
                h: Math.max(2.5, 4.4 * unit),
                color:
                  kind < 0.52
                    ? COLORS.windowWarm
                    : kind < 0.78
                    ? COLORS.windowSoft
                    : COLORS.windowCool,
                alpha: 0.22 + rng() * 0.45,
              });
            }
          }
        }

        arr.push({
          x,
          w: bw,
          h: bh,
          hasSpire,
          spireOffset,
          spireH,
          hasBeacon: hasSpire && rng() < 0.42,
          beaconPhase: rng() * Math.PI * 2,
          hasSteppedTop,
          stepW: bw * (0.45 + rng() * 0.28),
          stepH: (6 + rng() * 14) * unit,
          windows,
        });
        x += bw - rng() * 4 * unit;
      }
      return arr;
    };

    buildings = {
      back: buildLayer(34, 74, 54, 134, 0.14, 0.08, 0.34),
      mid: buildLayer(32, 68, 34, 92, 0.1, 0.11, 0.16),
      front: buildLayer(30, 64, 18, 58, 0.08, 0.09, 0.04),
    };

    clouds = [];
    for (let i = 0; i < 8; i++) {
      clouds.push({
        x: rng() * (width + 400) - 200,
        y: (0.14 + rng() * 0.58) * height,
        w: (170 + rng() * 240) * unit,
        h: (34 + rng() * 50) * unit,
        speed: (14 + rng() * 22) * (rng() > 0.5 ? 1 : -0.6),
        alpha: 0.1 + rng() * 0.11,
      });
    }

    motionStreaks = [];
    for (let i = 0; i < 28; i++) {
      motionStreaks.push({
        x: rng() * width,
        y: rng() * height,
        len: (28 + rng() * 72) * unit,
        speed: (460 + rng() * 520) * unit,
        alpha: 0.06 + rng() * 0.11,
      });
    }
  }

  function renderSkyBackdropCache() {
    skyCache.width = Math.max(1, Math.round(width * dpr));
    skyCache.height = Math.max(1, Math.round(height * dpr));
    const c = skyCacheCtx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const grad = c.createLinearGradient(0, 0, 0, groundY);
    grad.addColorStop(0, COLORS.skyTop);
    grad.addColorStop(0.28, COLORS.skyDeep);
    grad.addColorStop(0.62, COLORS.skyMid);
    grad.addColorStop(0.88, COLORS.skyHorizon);
    grad.addColorStop(1, COLORS.skyGlow);
    c.fillStyle = grad;
    c.fillRect(0, 0, width, height);

    const glow = c.createRadialGradient(
      width * 0.5,
      groundY * 0.96,
      smallSide() * 0.04,
      width * 0.5,
      groundY * 0.85,
      Math.max(width, height) * 0.62
    );
    glow.addColorStop(0, "rgba(74, 104, 132, 0.34)");
    glow.addColorStop(0.45, "rgba(50, 74, 100, 0.16)");
    glow.addColorStop(0.8, "rgba(24, 36, 54, 0.04)");
    glow.addColorStop(1, "rgba(10, 17, 31, 0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, width, groundY + 40);
  }

  function positionFinalMessage() {
    const topPx = isPortrait
      ? Math.round(scene.wishCenterY + Math.min(height * 0.17, 148))
      : Math.round(scene.wishCenterY + Math.min(height * 0.21, 165));
    const maxBottom = Math.round(groundY - (isPortrait ? 185 : 155) * unit);
    const safeTop = Math.max(Math.round(height * 0.34), Math.min(topPx, maxBottom));
    finalMessageEl.style.top = `${safeTop}px`;
    finalMessageEl.style.maxHeight = `${Math.max(90, height - safeTop - 52)}px`;
    finalMessageTextEl.style.fontSize = "";
    const overflows = () => finalMessageEl.scrollHeight > finalMessageEl.clientHeight + 1;
    if (!overflows()) return;
    const upTop = Math.min(safeTop, Math.round(scene.wishCenterY + Math.min(width * 0.23, 92)));
    finalMessageEl.style.top = `${upTop}px`;
    finalMessageEl.style.maxHeight = `${Math.max(90, height - upTop - 52)}px`;
    let size = parseFloat(getComputedStyle(finalMessageTextEl).fontSize);
    while (overflows() && size > 12.5) finalMessageTextEl.style.fontSize = `${(size -= 0.5)}px`;
  }

  function computeLayout() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    isPortrait = height > width * 1.05;

    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    if (isPortrait) {
      // Spacious portrait layout tailored for phones & effortless thumb dragging
      stageW = width;
      stageLeft = 0;
      unit = Math.max(0.76, Math.min(width / 430, height / 780));
      groundY = height * 0.875;
    } else {
      stageW = Math.min(width, height * 1.62);
      stageLeft = (width - stageW) * 0.5;
      unit = Math.min(height / 580, stageW / 860);
      unit = Math.max(0.58, Math.min(unit, 1.5));
      groundY = height * 0.895;
    }

    const bottleX = isPortrait ? width * 0.24 : stageLeft + stageW * 0.39;
    const matchboxX = isPortrait ? width * 0.76 : stageLeft + stageW * 0.625;
    const fuseTipX = isPortrait ? width * 0.51 : stageLeft + stageW * 0.518;

    const bottleW = 46 * unit;
    const bottleH = 104 * unit;
    const neckW = 16 * unit;
    const bottleTopY = groundY - bottleH;

    const rocketW = 28 * unit;
    const rocketBodyH = 66 * unit;
    const rocketConeH = 30 * unit;
    const rocketBaseY = bottleTopY - 12 * unit;

    const boxW = 64 * unit;
    const boxH = 82 * unit;
    const boxTopY = groundY - boxH;

    const matchLen = 68 * unit;
    const restAngle = isPortrait ? -1.16 : -0.98;
    const restTailX = matchboxX + boxW * (isPortrait ? 0.02 : 0.04);
    const restTailY = boxTopY + 14 * unit;

    scene = {
      bottleX,
      bottleW,
      bottleH,
      neckW,
      neckTopY: bottleTopY,
      rocketW,
      rocketBodyH,
      rocketConeH,
      rocketBaseY,
      nozzleX: bottleX,
      nozzleY: rocketBaseY + 6 * unit,
      fuseTipX,
      fuseTipY: groundY - 6 * unit,
      matchboxX,
      boxW,
      boxH,
      boxTopY,
      matchLen,
      skyCenterX: width * 0.5,
      yearCenterY: isPortrait ? height * 0.31 : height * 0.34,
      wishCenterY: isPortrait ? height * 0.27 : height * 0.305,
    };

    match.restAngle = restAngle;
    match.restX = restTailX + Math.cos(restAngle) * matchLen;
    match.restY = restTailY + Math.sin(restAngle) * matchLen;

    if (phase === PHASE.IDLE && !match.dragging) {
      match.x = match.restX;
      match.y = match.restY;
      match.angle = match.restAngle;
    }

    buildFuseCurve();
    generateSkyline();
    renderSkyBackdropCache();
    positionFinalMessage();
    updateAccessibleMatchButton();

    if (phase === PHASE.BURST_OLD && phaseTime > 0.35) {
      sampleYearParticles(PREV_YEAR, true);
    } else if (phase === PHASE.CHANGE_DIGIT) {
      sampleYearParticles(YEAR, true);
    } else if (phase === PHASE.WISH) {
      writeText("wish", true);
    }
  }

  function updateAccessibleMatchButton() {
    const size = Math.max(48, Math.round(56 * unit));
    hitMatchBtn.style.width = `${size}px`;
    hitMatchBtn.style.height = `${size}px`;
    hitMatchBtn.style.left = `${Math.round(match.restX - size * 0.5)}px`;
    hitMatchBtn.style.top = `${Math.round(match.restY - size * 0.5)}px`;
    hitMatchBtn.style.pointerEvents = "none";
    hitMatchBtn.tabIndex = phase === PHASE.IDLE ? 0 : -1;
  }

  // Particle effects
  function burstSparks(x, y, color, count, radiusScale, opts = {}) {
    const speedMult = opts.speedMult || 1;
    const gravity = opts.gravity !== undefined ? opts.gravity : 175 * unit;
    const drag = opts.drag !== undefined ? opts.drag : 0.968;
    const minLife = opts.minLife || 0.55;
    const maxLife = opts.maxLife || 1.45;
    const sizeBase = opts.size || 2.0 * unit;
    const tailFactor = opts.tailFactor !== undefined ? opts.tailFactor : 1;

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spread = opts.spread !== undefined ? opts.spread : Math.pow(Math.random(), 0.52);
      const speed = spread * radiusScale * 0.85 * speedMult;
      const life = minLife + Math.random() * (maxLife - minLife);
      sparks.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed + (opts.vyBias || 0),
        color: Array.isArray(color) ? color[i % color.length] : color,
        life,
        maxLife: life,
        size: sizeBase * (0.55 + Math.random() * 0.95),
        gravity,
        drag,
        twinkle: Math.random() * Math.PI * 2,
        tailFactor,
      });
    }
  }

  // Parametric heart-shaped firework burst!
  function burstHeart(cx, cy, scale, count = 132, opts = {}) {
    const palette = opts.palette || [COLORS.rose, COLORS.roseSoft, COLORS.coral, COLORS.creamBright, COLORS.marigold];
    const minLife = opts.minLife || 1.15;
    const maxLife = opts.maxLife || 2.15;
    const gravity = opts.gravity !== undefined ? opts.gravity : 34 * unit;
    const drag = opts.drag !== undefined ? opts.drag : 0.962;
    const sizeBase = opts.size || 2.15 * unit;

    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const speedJitter = 0.92 + Math.random() * 0.16;
      const vx = hx * scale * speedJitter;
      const vy = hy * scale * speedJitter;
      const life = minLife + Math.random() * (maxLife - minLife);

      sparks.push({
        x: cx,
        y: cy,
        px: cx,
        py: cy,
        vx,
        vy,
        color: palette[i % palette.length],
        life,
        maxLife: life,
        size: sizeBase * (0.78 + Math.random() * 0.5),
        gravity,
        drag,
        twinkle: Math.random() * Math.PI * 2,
        tailFactor: 1.25,
      });
    }
  }

  function spawnFloatingHeart(x, y, size) {
    floatingHearts.push({
      x,
      y,
      size: size || (9 + Math.random() * 9) * unit,
      vy: -(24 + Math.random() * 26) * unit,
      swayAmp: (12 + Math.random() * 18) * unit,
      swaySpeed: 1.4 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      life: 0,
      maxLife: 4.2 + Math.random() * 2.2,
      color: Math.random() < 0.6 ? COLORS.rose : COLORS.roseSoft,
    });
  }

  function addBang(x, y, radius, color, alpha = 0.5) {
    bangs.push({
      x,
      y,
      radius,
      currentRadius: radius * 0.08,
      color,
      alpha,
      maxAlpha: alpha,
      life: 0,
      maxLife: 0.55,
    });
    flashX = x;
    flashY = y;
    flashColor = color;
    flashAlpha = Math.max(flashAlpha, alpha * 0.36);
  }

  function spawnSmoke(x, y, count, spreadX, spreadY, sizeMin, sizeMax, alphaBase = 0.2) {
    for (let i = 0; i < count; i++) {
      smoke.push({
        x: x + (Math.random() - 0.5) * spreadX,
        y: y + (Math.random() - 0.5) * spreadY,
        vx: (Math.random() - 0.5) * 30 * unit,
        vy: -(18 + Math.random() * 34) * unit,
        r: sizeMin + Math.random() * (sizeMax - sizeMin),
        grow: (16 + Math.random() * 22) * unit,
        alpha: alphaBase * (0.65 + Math.random() * 0.5),
        life: 1.4 + Math.random() * 1.8,
        maxLife: 3.2,
      });
    }
  }

  function lerpHex(hexA, hexB, t) {
    const k = Math.max(0, Math.min(1, t));
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    return `rgb(${Math.round(ar + (br - ar) * k)},${Math.round(ag + (bg - ag) * k)},${Math.round(ab + (bb - ab) * k)})`;
  }

  function getGlitterColor(tVertical, warmShift = 0) {
    const t = Math.max(0, Math.min(1, tVertical + warmShift));
    if (t < 0.48) return lerpHex(COLORS.creamBright, COLORS.marigold, t / 0.48);
    return lerpHex(COLORS.marigold, COLORS.orange, (t - 0.48) / 0.52);
  }

  // Offscreen RTL-aware text pixel sampler -> delicate shimmer particle targets
  function sampleLines(lines, options = {}) {
    const sw = Math.max(320, Math.round(width));
    const sh = Math.max(240, Math.round(height));
    samplerCanvas.width = sw;
    samplerCanvas.height = sh;
    samplerCtx.clearRect(0, 0, sw, sh);
    samplerCtx.direction = options.direction || "ltr";
    samplerCtx.textAlign = "center";
    samplerCtx.textBaseline = "middle";
    samplerCtx.fillStyle = "#ffffff";

    const lineMeta = [];
    lines.forEach((line) => {
      samplerCtx.font = line.font;
      samplerCtx.fillText(line.text, line.x, line.y);
      lineMeta.push({
        ...line,
        top: line.y - line.size * 0.5,
        bottom: line.y + line.size * 0.5,
      });
    });

    const img = samplerCtx.getImageData(0, 0, sw, sh).data;
    const step = Math.max(3, Math.round(options.step || 4));
    const raw = [];

    for (let y = 0; y < sh; y += step) {
      for (let x = 0; x < sw; x += step) {
        if (img[(y * sw + x) * 4 + 3] > 125) {
          let lineIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < lineMeta.length; i++) {
            const d = Math.abs(y - lineMeta[i].y);
            if (d < bestDist) {
              bestDist = d;
              lineIdx = i;
            }
          }
          const lm = lineMeta[lineIdx];
          const vNorm = (y - lm.top) / Math.max(1, lm.bottom - lm.top);
          raw.push({
            tx: x + (Math.random() - 0.5) * step * 0.52,
            ty: y + (Math.random() - 0.5) * step * 0.52,
            vNorm,
            tint: lm.tint || "gold",
            size: (lm.dotSize || 1.2) * (0.72 + Math.random() * 0.65),
          });
        }
      }
    }

    const maxParticles = options.maxParticles || 1100;
    if (raw.length > maxParticles) {
      const keep = [];
      const stride = raw.length / maxParticles;
      for (let i = 0; i < maxParticles; i++) {
        keep.push(raw[Math.floor(i * stride)]);
      }
      return { points: keep };
    }
    return { points: raw };
  }

  function getYearFontSize() {
    if (isPortrait) return Math.round(Math.min(width * 0.3, height * 0.16, 128));
    return Math.round(Math.min(width * 0.22, height * 0.27, 195 * unit * 1.15));
  }

  function makeYearLineMeta(text, x, y, fontSize) {
    return {
      text,
      x,
      y,
      font: `800 ${fontSize}px ${NUM_FONT}`,
      size: fontSize,
      tint: "year",
      dir: "ltr",
      dotSize: Math.max(0.9, 1.3 * unit),
    };
  }

  function sampleYearParticles(yearStr, instant) {
    const fontSize = getYearFontSize();
    const cx = scene.skyCenterX;
    const cy = scene.yearCenterY;
    const line = makeYearLineMeta(yearStr, cx, cy, fontSize);
    const step = Math.max(3, Math.round(fontSize / 32));

    const { points } = sampleLines([line], { step, maxParticles: 920, direction: "ltr" });
    oldTextLines = [line];
    prefixTextLines = [];
    newDigitTextLines = [];
    wishTextLines = [];

    const existing = textParticles.slice();
    textParticles = points.map((pt, i) => {
      const prev = existing.length ? existing[i % existing.length] : null;
      const sx = instant ? pt.tx : prev ? prev.x : cx + (Math.random() - 0.5) * 110 * unit;
      const sy = instant ? pt.ty : prev ? prev.y : cy + (Math.random() - 0.5) * 110 * unit;
      return {
        x: sx,
        y: sy,
        vx: instant ? 0 : (Math.random() - 0.5) * 240 * unit,
        vy: instant ? 0 : (Math.random() - 0.5) * 240 * unit,
        tx: pt.tx,
        ty: pt.ty,
        color: getGlitterColor(pt.vNorm, (Math.random() - 0.5) * 0.14),
        size: pt.size,
        twinkle: Math.random() * Math.PI * 2,
        speed: 6.4 + Math.random() * 2.6,
        delay: Math.random() * 0.08,
      };
    });
    staticDigitParticles = [];
    prefixTextAlpha = 0;
    mainTextAlpha = instant ? 1 : 0;
  }

  function changeLastDigit() {
    const fontSize = getYearFontSize();
    const cx = scene.skyCenterX;
    const cy = scene.yearCenterY;
    const font = `800 ${fontSize}px ${NUM_FONT}`;
    const step = Math.max(3, Math.round(fontSize / 32));

    samplerCtx.direction = "ltr";
    samplerCtx.font = font;
    const fullW = samplerCtx.measureText(YEAR).width;
    const prefixW = samplerCtx.measureText(YEAR_PREFIX).width;
    const lastW = samplerCtx.measureText(NEW_LAST).width;
    const leftX = cx - fullW * 0.5;
    const prefixCenterX = leftX + prefixW * 0.5;
    const lastCenterX = leftX + fullW - lastW * 0.5;

    const prefixLine = makeYearLineMeta(YEAR_PREFIX, prefixCenterX, cy, fontSize);
    const digitLine = makeYearLineMeta(NEW_LAST, lastCenterX, cy, fontSize);
    prefixTextLines = [prefixLine];
    newDigitTextLines = [digitLine];
    oldTextLines = [];

    const prefixSample = sampleLines([prefixLine], { step, maxParticles: 650, direction: "ltr" });
    const digitSample = sampleLines([digitLine], { step, maxParticles: 280, direction: "ltr" });

    staticDigitParticles = prefixSample.points.map((pt) => ({
      x: pt.tx,
      y: pt.ty,
      tx: pt.tx,
      ty: pt.ty,
      color: getGlitterColor(pt.vNorm, (Math.random() - 0.5) * 0.14),
      size: pt.size,
      twinkle: Math.random() * Math.PI * 2,
    }));

    const oldDigitLeft = leftX + prefixW - 14 * unit;
    const oldDigitPts = textParticles.filter((p) => p.tx >= oldDigitLeft);

    textParticles = digitSample.points.map((pt, i) => {
      const origin = oldDigitPts.length ? oldDigitPts[i % oldDigitPts.length] : null;
      const sx = origin ? origin.x : lastCenterX;
      const sy = origin ? origin.y : cy;
      const ang = Math.atan2(sy - cy, sx - lastCenterX) + (Math.random() - 0.5) * 0.65;
      const kick = (130 + Math.random() * 200) * unit;
      return {
        x: sx,
        y: sy,
        vx: Math.cos(ang) * kick,
        vy: Math.sin(ang) * kick - 35 * unit,
        tx: pt.tx,
        ty: pt.ty,
        color: getGlitterColor(pt.vNorm, (Math.random() - 0.5) * 0.12),
        size: pt.size,
        twinkle: Math.random() * Math.PI * 2,
        speed: 6.2 + Math.random() * 2.4,
        delay: 0.18 + Math.random() * 0.14,
      };
    });

    prefixTextAlpha = 1;
    mainTextAlpha = 0;
    return { x: lastCenterX, y: cy };
  }

  function showNewYear() {
    const { x, y } = changeLastDigit();
    burstSparks(x, y, COLORS.marigold, 68, smallSide(), { speedMult: 0.62, gravity: 150 * unit });
    burstSparks(x, y, COLORS.cream, 42, smallSide() * 0.72, { speedMult: 0.56, gravity: 130 * unit });
    // Mini rose-gold heart burst right as 6 turns into 7!
    burstHeart(scene.skyCenterX, scene.yearCenterY, Math.min(smallSide() * 0.028, 22), 88, {
      palette: [COLORS.rose, COLORS.roseSoft, COLORS.marigold, COLORS.creamBright],
      minLife: 1.0,
      maxLife: 1.85,
      size: 2.0 * unit,
    });
    addBang(x, y, height * 0.24, COLORS.rose, 0.36);
    shakeMag = Math.max(shakeMag, 8 * unit);
    playBoom(0.95);
    $("announce").textContent = `سنة ${YEAR}`;
  }

  function writeText(kind, instant = false) {
    if (kind !== "wish") return;
    const base = isPortrait
      ? Math.min(width * 0.115, height * 0.068, 56)
      : Math.min(width * 0.072, height * 0.095, 76);
    const line1Size = Math.round(base * 0.78);
    const line2Size = Math.round(base * 1.48);
    const line3Size = Math.round(base * 0.72);
    const cx = scene.skyCenterX;
    const cy = scene.wishCenterY;

    const lines = [
      {
        text: "كل سنة وإنتِ طيبة",
        x: cx,
        y: cy - line2Size * 0.86,
        font: `700 ${line1Size}px ${ARABIC_FONT}`,
        size: line1Size,
        tint: "cream",
        dir: "rtl",
        dotSize: Math.max(0.85, 1.12 * unit),
      },
      {
        text: "يا منارتي",
        x: cx,
        y: cy + line2Size * 0.04,
        font: `700 ${line2Size}px ${ARABIC_FONT}`,
        size: line2Size,
        tint: "gold",
        dir: "rtl",
        dotSize: Math.max(1.0, 1.38 * unit),
      },
      {
        text: `من ${SENDER}`,
        x: cx,
        y: cy + line2Size * 1.08,
        font: `700 ${line3Size}px ${ARABIC_FONT}`,
        size: line3Size,
        tint: "cream",
        dir: "rtl",
        dotSize: Math.max(0.85, 1.08 * unit),
      },
    ];
    wishTextLines = lines;
    oldTextLines = [];
    prefixTextLines = [];
    newDigitTextLines = [];

    const step = Math.max(3, Math.round(base / 18));
    const { points } = sampleLines(lines, { step, maxParticles: 1120, direction: "rtl" });

    const sourcePool = [...staticDigitParticles, ...textParticles];
    staticDigitParticles = [];

    textParticles = points.map((pt, i) => {
      const origin = sourcePool.length ? sourcePool[i % sourcePool.length] : null;
      const sx = instant ? pt.tx : origin ? origin.x : cx + (Math.random() - 0.5) * 140 * unit;
      const sy = instant ? pt.ty : origin ? origin.y : cy + (Math.random() - 0.5) * 90 * unit;
      let color;
      if (pt.tint === "gold") {
        color = getGlitterColor(pt.vNorm * 0.95 + 0.05, (Math.random() - 0.5) * 0.14);
      } else {
        color = Math.random() < 0.72 ? COLORS.creamBright : COLORS.cream;
      }
      return {
        x: sx,
        y: sy,
        vx: instant ? 0 : (Math.random() - 0.5) * 120 * unit,
        vy: instant ? 0 : (Math.random() - 0.5) * 110 * unit,
        tx: pt.tx,
        ty: pt.ty,
        color,
        size: pt.size,
        twinkle: Math.random() * Math.PI * 2,
        speed: 5.8 + Math.random() * 2.4,
        delay: Math.random() * 0.22,
      };
    });

    prefixTextAlpha = 0;
    mainTextAlpha = instant ? 1 : 0;

    if (!instant) {
      playShimmerChime();
      burstHeart(cx, cy, Math.min(smallSide() * 0.03, 24), 96, {
        palette: [COLORS.rose, COLORS.roseSoft, COLORS.creamBright, COLORS.marigold],
        minLife: 1.05,
        maxLife: 1.9,
        size: 1.9 * unit,
      });
      for (let i = 0; i < 6; i++) {
        spawnFloatingHeart(
          cx + (Math.random() - 0.5) * width * 0.62,
          groundY - (20 + Math.random() * 140) * unit,
          (8 + Math.random() * 8) * unit
        );
      }
      $("announce").textContent = `كل سنة وإنتِ طيبة يا منارتي من ${SENDER}. ${CUSTOM_MESSAGE}`;
    }
  }

  function showWish() {
    writeText("wish");
  }

  // Main rocket explosion with prominent glowing HEART burst!
  function triggerMainBurst() {
    const bx = scene.skyCenterX;
    const by = scene.yearCenterY;

    // Prominent crisp rose-pink & gold heart outline bursting from the rocket!
    const heartScale = Math.min(width * 0.056, height * 0.036, 30);
    burstHeart(bx, by, heartScale, isPortrait ? 124 : 156, {
      palette: [COLORS.rose, COLORS.roseSoft, COLORS.coral, COLORS.creamBright, COLORS.marigold],
      minLife: 1.25,
      maxLife: 2.35,
      gravity: 28 * unit,
      size: 2.3 * unit,
    });
    // Inner glowing heart halo
    burstHeart(bx, by, heartScale * 0.62, 78, {
      palette: [COLORS.creamBright, COLORS.roseSoft, COLORS.marigold],
      minLife: 1.0,
      maxLife: 1.7,
      gravity: 20 * unit,
      size: 1.75 * unit,
    });

    // Classic radial firework sparks framing the heart
    burstSparks(bx, by, COLORS.creamBright, 46, smallSide() * 0.5, {
      speedMult: 0.72,
      gravity: 95 * unit,
      minLife: 0.65,
      maxLife: 1.3,
      size: 2.1 * unit,
    });
    burstSparks(bx, by, COLORS.marigold, 64, smallSide() * 0.9, {
      speedMult: 0.66,
      gravity: 145 * unit,
      minLife: 0.85,
      maxLife: 1.75,
      size: 2.0 * unit,
    });
    burstSparks(bx, by, COLORS.orange, 44, smallSide() * 0.82, {
      speedMult: 0.68,
      gravity: 155 * unit,
      minLife: 0.8,
      maxLife: 1.6,
    });
    burstSparks(bx, by, COLORS.cyan, 32, smallSide() * 0.85, {
      speedMult: 0.64,
      gravity: 120 * unit,
      minLife: 0.85,
      maxLife: 1.7,
    });

    addBang(bx, by, height * 0.34, COLORS.rose, 0.42);
    addBang(bx, by, height * 0.24, COLORS.marigold, 0.34);
    spawnSmoke(bx, by, 10, 44 * unit, 32 * unit, 14 * unit, 30 * unit, 0.11);
    shakeMag = Math.max(shakeMag, 9.5 * unit);
    playBoom(1.15);

    // Floating sparks of glitter dust
    ambientDust = [];
    for (let i = 0; i < 42; i++) {
      ambientDust.push({
        x: bx + (Math.random() - 0.5) * width * 0.85,
        y: by + (Math.random() - 0.5) * height * 0.5,
        vx: (Math.random() - 0.5) * 14 * unit,
        vy: (6 + Math.random() * 14) * unit,
        r: (0.8 + Math.random() * 1.4) * unit,
        color: Math.random() < 0.3 ? COLORS.roseSoft : Math.random() > 0.35 ? COLORS.marigold : COLORS.cream,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.26 + Math.random() * 0.46,
      });
    }

    // قلب كبير بينبض + قلوب صغيرة طايرة
    bigHeart = 0;
    for (let i = 0; i < 26; i++) {
      spawnFloatingHeart(bx, by, (9 + Math.random() * 11) * unit);
      const h = floatingHearts[floatingHearts.length - 1];
      const a = (i / 26) * Math.PI * 2;
      const v = (110 + Math.random() * 130) * unit;
      h.vx = Math.cos(a) * v;
      h.vy = Math.sin(a) * v;
      h.burst = true;
      h.maxLife = 2.4 + Math.random();
    }

    sampleYearParticles(PREV_YEAR, false);
    yearAlpha = 1;
  }

  function spawnAmbientFirework() {
    const leftSide = Math.random() > 0.5;
    const x = leftSide
      ? width * (isPortrait ? 0.14 + Math.random() * 0.16 : 0.12 + Math.random() * 0.16)
      : width * (isPortrait ? 0.72 + Math.random() * 0.16 : 0.72 + Math.random() * 0.16);
    const y = height * (0.14 + Math.random() * 0.24);
    if (Math.random() < 0.42) {
      burstHeart(x, y, Math.min(smallSide() * 0.017, 13.5), 56, {
        palette: [COLORS.rose, COLORS.roseSoft, COLORS.marigold],
        minLife: 0.9,
        maxLife: 1.55,
        size: 1.75 * unit,
      });
      addBang(x, y, height * 0.12, COLORS.rose, 0.26);
    } else {
      const palette = [COLORS.marigold, COLORS.cream, COLORS.orange, COLORS.roseSoft, COLORS.cyan];
      const main = palette[Math.floor(Math.random() * palette.length)];
      burstSparks(x, y, main, 34, smallSide() * 0.38, {
        speedMult: 0.58,
        gravity: 115 * unit,
        minLife: 0.7,
        maxLife: 1.4,
        size: 1.65 * unit,
      });
      addBang(x, y, height * 0.12, main, 0.24);
    }
    playBoom(0.28);
  }

  // Phase transitions
  function startFuseBurn() {
    if (phase === PHASE.FUSE_BURN || phase === PHASE.LAUNCH) return;
    phase = PHASE.FUSE_BURN;
    phaseTime = 0;
    burnT = 0;
    match.dragging = false;
    match.ignitingFuse = true;
    match.igniteTimer = 0.28;
    match.lit = true;
    canvas.classList.remove("is-dragging", "is-hover-match");
    hitMatchBtn.tabIndex = -1;

    burstSparks(scene.fuseTipX, scene.fuseTipY, [COLORS.creamBright, COLORS.marigold, COLORS.orange], 26, 120 * unit, {
      speedMult: 0.7,
      gravity: 210 * unit,
      minLife: 0.25,
      maxLife: 0.6,
      size: 1.7 * unit,
    });
    startFuseSound();
    $("announce").textContent = "الفتيل اشتعل.";
  }

  function startAutoDrag() {
    if (phase !== PHASE.IDLE) return;
    ensureAudio();
    if (!match.lit) {
      igniteMatch(match.x, match.y);
    }
    phase = PHASE.AUTO_DRAG;
    phaseTime = 0;
    match.autoStartX = match.x;
    match.autoStartY = match.y;
    match.autoStartAngle = match.angle;
    hitMatchBtn.tabIndex = -1;
  }

  function igniteMatch(x, y) {
    if (match.lit) return;
    match.lit = true;
    playMatchStrike();
    burstSparks(x, y, [COLORS.creamBright, COLORS.marigold, COLORS.orange], 20, 110 * unit, {
      speedMult: 0.65,
      gravity: 220 * unit,
      minLife: 0.2,
      maxLife: 0.48,
      size: 1.6 * unit,
    });
  }

  function resetScene() {
    stopFuseSound();
    phase = PHASE.IDLE;
    phaseTime = 0;
    promptAlpha = 1;
    burnT = 0;
    cameraOffsetY = 0;
    rocketOffsetY = 0;
    rocketTilt = 0;
    rocketAlpha = 1;
    shakeMag = 0;
    flashAlpha = 0;
    yearAlpha = 0;
    streakAlpha = 0;
    cloudAlpha = 0;
    cloudScroll = 0;
    replayHintShown = false;
    finalMsgShown = false;

    replayHintBtn.classList.remove("is-visible");
    replayHintBtn.hidden = true;
    finalMessageEl.classList.remove("is-visible");
    finalMessageEl.hidden = true;

    match.dragging = false;
    match.pointerId = null;
    match.lit = false;
    match.visible = true;
    match.alpha = 1;
    match.x = match.restX;
    match.y = match.restY;
    match.angle = match.restAngle;
    match.dragDist = 0;
    match.ignitingFuse = false;
    match.igniteTimer = 0;
    match.returning = false;

    sparks = [];
    smoke = [];
    bangs = [];
    textParticles = [];
    staticDigitParticles = [];
    ambientDust = [];
    floatingHearts = [];
    bigHeart = -1;
    oldTextLines = [];
    prefixTextLines = [];
    newDigitTextLines = [];
    wishTextLines = [];
    prefixTextAlpha = 0;
    mainTextAlpha = 0;

    updateAccessibleMatchButton();
    $("announce").textContent = `${RECIPIENT}، ${SENDER} باعتلك صاروخ. اسحبي عود الكبريت لحد الفتيل.`;
  }

  // Pointer & keyboard interaction
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function isOverMatch(px, py) {
    if (phase !== PHASE.IDLE || !match.visible) return false;
    const tailX = match.x - Math.cos(match.angle) * scene.matchLen;
    const tailY = match.y - Math.sin(match.angle) * scene.matchLen;
    const dx = match.x - tailX;
    const dy = match.y - tailY;
    const len2 = Math.max(1, dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, ((px - tailX) * dx + (py - tailY) * dy) / len2));
    const cx = tailX + t * dx;
    const cy = tailY + t * dy;
    const hitR = isPortrait ? Math.max(42, 46 * unit) : Math.max(32, 36 * unit);
    return Math.hypot(px - cx, py - cy) <= hitR;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    ensureAudio();
    const pos = getCanvasPos(e);

    if (phase === PHASE.IDLE && isOverMatch(pos.x, pos.y)) {
      match.dragging = true;
      match.returning = false;
      match.pointerId = e.pointerId;
      match.dragDist = 0;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("is-dragging");
      canvas.classList.remove("is-hover-match");
      e.preventDefault();
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const pos = getCanvasPos(e);

    if (match.dragging && e.pointerId === match.pointerId) {
      const prevX = match.x;
      const prevY = match.y;
      match.x = pos.x;
      match.y = pos.y;
      const dx = match.x - prevX;
      const dy = match.y - prevY;
      const step = Math.hypot(dx, dy);
      match.dragDist += step;

      const targetAngle = match.x < scene.matchboxX ? -2.35 : -1.05;
      match.angle += (targetAngle - match.angle) * 0.16;

      if (!match.lit && match.dragDist > 16 * unit) {
        igniteMatch(match.x, match.y);
      }

      if (match.lit && step > 1.5 && Math.random() < 0.72) {
        sparks.push({
          x: match.x + (Math.random() - 0.5) * 4 * unit,
          y: match.y + (Math.random() - 0.5) * 4 * unit,
          px: match.x,
          py: match.y,
          vx: -dx * 2.2 + (Math.random() - 0.5) * 45 * unit,
          vy: -dy * 2.2 - (20 + Math.random() * 45) * unit,
          color: Math.random() > 0.4 ? COLORS.marigold : COLORS.orange,
          life: 0.25 + Math.random() * 0.25,
          maxLife: 0.5,
          size: (1.2 + Math.random() * 1.1) * unit,
          gravity: 120 * unit,
          drag: 0.94,
          twinkle: 0,
          tailFactor: 0.6,
        });
      }

      const captureR = isPortrait ? Math.max(54, 58 * unit) : Math.max(46, 50 * unit);
      if (Math.hypot(match.x - scene.fuseTipX, match.y - scene.fuseTipY) <= captureR) {
        if (!match.lit) igniteMatch(match.x, match.y);
        match.x = scene.fuseTipX + 2 * unit;
        match.y = scene.fuseTipY - 2 * unit;
        match.angle = -2.42;
        startFuseBurn();
      }
      e.preventDefault();
      return;
    }

    const hover = isOverMatch(pos.x, pos.y);
    match.hovering = hover;
    canvas.classList.toggle("is-hover-match", hover);
  });

  function endDrag(e) {
    if (!match.dragging || e.pointerId !== match.pointerId) return;
    match.dragging = false;
    match.pointerId = null;
    canvas.classList.remove("is-dragging");

    if (match.dragDist < 24 * unit) {
      startAutoDrag();
      return;
    }

    const distToFuse = Math.hypot(match.x - scene.fuseTipX, match.y - scene.fuseTipY);
    if (distToFuse <= (isPortrait ? 130 : 115) * unit) {
      startAutoDrag();
      return;
    }

    match.returning = true;
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  hitMatchBtn.addEventListener("click", () => {
    if (phase === PHASE.IDLE) startAutoDrag();
  });

  replayHintBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resetScene();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      resetScene();
    } else if (e.key === "m" || e.key === "M") {
      audio.muted = !audio.muted;
      if (audio.muted) stopFuseSound();
    } else if ((e.key === " " || e.key === "Enter") && phase === PHASE.IDLE) {
      e.preventDefault();
      startAutoDrag();
    }
  });

  window.addEventListener("resize", computeLayout);

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  function easeInOutCubic(t) {
    const k = Math.max(0, Math.min(1, t));
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  }

  function update(dt) {
    globalTime += dt;
    phaseTime += dt;

    flashAlpha = Math.max(0, flashAlpha - dt * 1.6);
    if (bigHeart >= 0 && (bigHeart += dt) > 2.8) bigHeart = -1;
    shakeMag = Math.max(0, shakeMag - dt * 26 * unit);

    if (phase === PHASE.IDLE && match.returning) {
      match.x += (match.restX - match.x) * Math.min(1, dt * 10);
      match.y += (match.restY - match.y) * Math.min(1, dt * 10);
      match.angle += (match.restAngle - match.angle) * Math.min(1, dt * 10);
      if (Math.hypot(match.x - match.restX, match.y - match.restY) < 1.2) {
        match.x = match.restX;
        match.y = match.restY;
        match.angle = match.restAngle;
        match.returning = false;
      }
    }

    const targetGlow = phase === PHASE.IDLE && !match.lit ? (match.hovering ? 1 : 0.72) : 0;
    match.glow += (targetGlow - match.glow) * Math.min(1, dt * 8);

    if (match.ignitingFuse) {
      match.igniteTimer -= dt;
      if (match.igniteTimer <= 0) {
        match.alpha = Math.max(0, match.alpha - dt * 2.5);
        if (match.alpha <= 0) {
          match.visible = false;
          match.ignitingFuse = false;
        }
      }
    }

    if (phase === PHASE.AUTO_DRAG) {
      promptAlpha = Math.max(0, promptAlpha - dt * 3.0);
      const dur = 0.68;
      const t = Math.min(1, phaseTime / dur);
      const e = easeInOutCubic(t);
      const arcLift = Math.sin(t * Math.PI) * 58 * unit;
      match.x = match.autoStartX + (scene.fuseTipX + 2 * unit - match.autoStartX) * e;
      match.y = match.autoStartY + (scene.fuseTipY - 2 * unit - match.autoStartY) * e - arcLift;
      match.angle = match.autoStartAngle + (-2.42 - match.autoStartAngle) * e;

      if (Math.random() < 0.65) {
        sparks.push({
          x: match.x,
          y: match.y,
          px: match.x,
          py: match.y,
          vx: (Math.random() - 0.5) * 65 * unit,
          vy: -(25 + Math.random() * 55) * unit,
          color: Math.random() > 0.35 ? COLORS.marigold : COLORS.cream,
          life: 0.28 + Math.random() * 0.25,
          maxLife: 0.55,
          size: 1.5 * unit,
          gravity: 160 * unit,
          drag: 0.94,
          twinkle: 0,
          tailFactor: 0.7,
        });
      }
      if (t >= 1) startFuseBurn();
    } else if (phase === PHASE.FUSE_BURN) {
      promptAlpha = Math.max(0, promptAlpha - dt * 3.5);
      const burnDur = 2.0;
      burnT = Math.min(1, phaseTime / burnDur);
      const pt = getPointOnFuse(burnT);

      for (let i = 0; i < 3; i++) {
        sparks.push({
          x: pt.x + (Math.random() - 0.5) * 3 * unit,
          y: pt.y + (Math.random() - 0.5) * 3 * unit,
          px: pt.x,
          py: pt.y,
          vx: (-pt.tx * 25 + (Math.random() - 0.5) * 140) * unit,
          vy: (-pt.ty * 25 - (30 + Math.random() * 110)) * unit,
          color: i === 0 ? COLORS.creamBright : i === 1 ? COLORS.marigold : COLORS.orange,
          life: 0.2 + Math.random() * 0.34,
          maxLife: 0.54,
          size: (1.25 + Math.random() * 1.4) * unit,
          gravity: 245 * unit,
          drag: 0.94,
          twinkle: Math.random() * Math.PI * 2,
          tailFactor: 0.75,
        });
      }
      if (Math.random() < 0.32) {
        spawnSmoke(pt.x, pt.y, 1, 4 * unit, 4 * unit, 4 * unit, 8 * unit, 0.14);
      }

      if (burnT > 0.82) {
        const j = (burnT - 0.82) / 0.18;
        rocketTilt = Math.sin(globalTime * 72) * 0.032 * j;
      }

      if (burnT >= 1) {
        stopFuseSound();
        phase = PHASE.LAUNCH;
        phaseTime = 0;
        rocketTilt = 0;
        shakeMag = 6 * unit;
        playLaunchWhoosh();
        spawnSmoke(scene.bottleX, scene.neckTopY + 4 * unit, 14, 22 * unit, 10 * unit, 10 * unit, 24 * unit, 0.28);
        burstSparks(scene.bottleX, scene.neckTopY + 2 * unit, [COLORS.creamBright, COLORS.marigold, COLORS.orange], 36, 170 * unit, {
          speedMult: 0.82,
          gravity: 220 * unit,
          minLife: 0.3,
          maxLife: 0.76,
          size: 2 * unit,
        });
        $("announce").textContent = "انطلق الصاروخ!";
      }
    } else if (phase === PHASE.LAUNCH) {
      const dur = 1.58;
      const t = Math.min(1, phaseTime / dur);
      const accel = t < 0.72 ? Math.pow(t / 0.72, 1.85) * 0.88 : 0.88 + easeOutCubic((t - 0.72) / 0.28) * 0.12;

      const startRocketY = scene.rocketBaseY;
      const endRocketY = scene.yearCenterY + 14 * unit;
      rocketOffsetY = -(startRocketY - endRocketY) * accel;
      cameraOffsetY = Math.pow(t, 1.2) * height * 0.32;
      cloudAlpha = Math.sin(Math.min(1, t * 1.1) * Math.PI) * 0.88;
      streakAlpha = Math.sin(Math.min(1, t * 1.08) * Math.PI) * 0.92;
      cloudScroll += dt * 155 * unit * (0.45 + 0.9 * (1 - Math.abs(t - 0.45)));

      const curX = scene.bottleX + (scene.skyCenterX - scene.bottleX) * easeInOutCubic(t);
      const curY = scene.rocketBaseY + rocketOffsetY;
      rocketTilt = ((scene.skyCenterX - scene.bottleX) / Math.max(180, width)) * 0.24 * (1 - t);

      for (let i = 0; i < 4; i++) {
        sparks.push({
          x: curX + (Math.random() - 0.5) * 8 * unit,
          y: curY + 8 * unit + Math.random() * 14 * unit,
          px: curX,
          py: curY + 8 * unit,
          vx: (Math.random() - 0.5) * 58 * unit,
          vy: (95 + Math.random() * 140) * unit,
          color: i < 2 ? COLORS.creamBright : i === 2 ? COLORS.marigold : COLORS.orange,
          life: 0.25 + Math.random() * 0.4,
          maxLife: 0.65,
          size: (1.7 + Math.random() * 1.7) * unit,
          gravity: 160 * unit,
          drag: 0.95,
          twinkle: 0,
          tailFactor: 1.1,
        });
      }
      if (Math.random() < 0.45) {
        spawnSmoke(curX, curY + 20 * unit - cameraOffsetY, 1, 10 * unit, 10 * unit, 8 * unit, 16 * unit, 0.16);
      }

      if (t >= 1) {
        rocketAlpha = 0;
        phase = PHASE.BURST_OLD;
        phaseTime = 0;
        triggerMainBurst();
      }
    } else if (phase === PHASE.BURST_OLD) {
      cameraOffsetY += (0 - cameraOffsetY) * Math.min(1, dt * 1.9);
      cloudAlpha = Math.max(0, cloudAlpha - dt * 1.1);
      streakAlpha = Math.max(0, streakAlpha - dt * 2.2);

      if (phaseTime >= 2.35) {
        phase = PHASE.CHANGE_DIGIT;
        phaseTime = 0;
        showNewYear();
      }
    } else if (phase === PHASE.CHANGE_DIGIT) {
      cameraOffsetY += (0 - cameraOffsetY) * Math.min(1, dt * 2.5);
      if (phaseTime > 0.7 && phaseTime - dt <= 0.7) {
        spawnAmbientFirework();
      }
      if (phaseTime >= 2.5) {
        phase = PHASE.WISH;
        phaseTime = 0;
        nextAmbientFirework = 1.6;
        nextFloatingHeart = 0.75;
        showWish();
      }
    } else if (phase === PHASE.WISH) {
      cameraOffsetY += (0 - cameraOffsetY) * Math.min(1, dt * 2.5);
      nextAmbientFirework -= dt;
      if (nextAmbientFirework <= 0) {
        spawnAmbientFirework();
        nextAmbientFirework = 2.7 + Math.random() * 2.2;
      }
      nextFloatingHeart -= dt;
      if (nextFloatingHeart <= 0) {
        spawnFloatingHeart(
          width * (0.1 + Math.random() * 0.8),
          groundY - Math.random() * 40 * unit,
          (7 + Math.random() * 8) * unit
        );
        nextFloatingHeart = 0.7 + Math.random() * 0.7;
      }

      if (!finalMsgShown && phaseTime >= 1.15) {
        finalMsgShown = true;
        finalMessageEl.hidden = false;
        positionFinalMessage();
        requestAnimationFrame(() => finalMessageEl.classList.add("is-visible"));
      }
      if (!replayHintShown && phaseTime >= 3.2) {
        replayHintShown = true;
        replayHintBtn.hidden = false;
        requestAnimationFrame(() => replayHintBtn.classList.add("is-visible"));
      }
    }

    if (streakAlpha > 0.01) {
      for (const s of motionStreaks) {
        s.y += s.speed * dt;
        if (s.y > height + s.len) {
          s.y = -s.len;
          s.x = Math.random() * width;
        }
      }
    }

    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x > width + c.w) c.x = -c.w;
      if (c.x < -c.w) c.x = width + c.w;
    }

    const nextSparks = [];
    for (const p of sparks) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.px = p.x;
      p.py = p.y;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      nextSparks.push(p);
    }
    sparks = nextSparks;

    const nextSmoke = [];
    for (const s of smoke) {
      s.life -= dt;
      if (s.life <= 0) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
      s.vx *= Math.pow(0.96, dt * 60);
      nextSmoke.push(s);
    }
    smoke = nextSmoke;

    const nextBangs = [];
    for (const b of bangs) {
      b.life += dt;
      if (b.life >= b.maxLife) continue;
      const t = b.life / b.maxLife;
      b.currentRadius = b.radius * easeOutCubic(t);
      b.alpha = b.maxAlpha * (1 - t) * (1 - t);
      nextBangs.push(b);
    }
    bangs = nextBangs;

    const nextHearts = [];
    for (const h of floatingHearts) {
      h.life += dt;
      if (h.life >= h.maxLife) continue;
      h.y += h.vy * dt;
      if (h.burst) {
        h.x += h.vx * dt;
        h.vx *= Math.pow(0.975, dt * 60);
        h.vy = h.vy * Math.pow(0.975, dt * 60) - 14 * unit * dt;
      }
      nextHearts.push(h);
    }
    floatingHearts = nextHearts;

    let totalDist = 0;
    for (const p of textParticles) {
      if (p.delay > 0) {
        p.delay -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.92, dt * 60);
        p.vy *= Math.pow(0.92, dt * 60);
        totalDist += Math.hypot(p.tx - p.x, p.ty - p.y);
        continue;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      totalDist += Math.hypot(dx, dy);
      const spring = p.speed * 11.5;
      p.vx += dx * spring * dt;
      p.vy += dy * spring * dt;
      const damp = Math.pow(0.68, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (textParticles.length) {
      const avgDist = totalDist / textParticles.length;
      const settled = Math.max(0, Math.min(1, 1 - (avgDist - 3.5 * unit) / (26 * unit)));
      const target =
        phase === PHASE.BURST_OLD || phase === PHASE.CHANGE_DIGIT || phase === PHASE.WISH
          ? settled
          : 0;
      mainTextAlpha += (target - mainTextAlpha) * Math.min(1, dt * 7);
    } else {
      mainTextAlpha = Math.max(0, mainTextAlpha - dt * 5);
    }

    for (const d of ambientDust) {
      d.x += (d.vx + Math.sin(globalTime * 0.9 + d.phase) * 6 * unit) * dt;
      d.y += d.vy * dt;
      if (d.y > groundY + cameraOffsetY) {
        d.y = height * 0.08;
        d.x = Math.random() * width;
      }
    }
  }

  // Rendering helpers
  function drawHeartPath(x, y, size) {
    ctx.beginPath();
    const top = y - size * 0.35;
    ctx.moveTo(x, y + size * 0.55);
    ctx.bezierCurveTo(x - size * 0.95, y + size * 0.02, x - size * 0.85, top - size * 0.52, x, top + size * 0.12);
    ctx.bezierCurveTo(x + size * 0.85, top - size * 0.52, x + size * 0.95, y + size * 0.02, x, y + size * 0.55);
    ctx.closePath();
  }

  function drawBigHeart() {
    if (bigHeart < 0) return;
    const beat = 1 + 0.07 * Math.max(0, Math.sin(bigHeart * 9));
    const size = Math.min(width * 0.62, height * 0.42) * easeOutCubic(bigHeart / 0.55) * beat;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (2.8 - bigHeart) / 1.1);
    ctx.fillStyle = "rgba(255, 94, 130, 0.34)";
    ctx.strokeStyle = COLORS.roseSoft;
    ctx.lineWidth = 3 * unit;
    ctx.shadowColor = COLORS.rose;
    ctx.shadowBlur = 34 * unit;
    drawHeartPath(scene.skyCenterX, scene.yearCenterY, size);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStars() {
    for (const s of stars) {
      const tw = 0.7 + 0.3 * Math.sin(globalTime * s.twinkleSpeed + s.phase);
      ctx.globalAlpha = s.alpha * tw;
      ctx.fillStyle = s.cool ? "#d4e6ff" : "#fff8e8";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloatingHearts() {
    if (!floatingHearts.length) return;
    ctx.save();
    for (const h of floatingHearts) {
      const progress = h.life / h.maxLife;
      const alpha = Math.sin(progress * Math.PI) * 0.62;
      const hx = h.x + Math.sin(h.life * h.swaySpeed + h.phase) * h.swayAmp;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = h.color;
      ctx.shadowColor = "rgba(255, 92, 130, 0.5)";
      ctx.shadowBlur = 10 * unit;
      drawHeartPath(hx, h.y, h.size);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawClouds() {
    if (cloudAlpha <= 0.01) return;
    ctx.save();
    for (const c of clouds) {
      const cy = c.y + cloudScroll * 0.25;
      const wrappedY = ((cy + c.h) % (height + c.h * 2)) - c.h;
      const g = ctx.createRadialGradient(c.x, wrappedY, c.w * 0.1, c.x, wrappedY, c.w * 0.55);
      g.addColorStop(0, `rgba(38, 52, 68, ${c.alpha * cloudAlpha})`);
      g.addColorStop(1, "rgba(22, 32, 46, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(c.x, wrappedY, c.w * 0.55, c.h, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMotionStreaks() {
    if (streakAlpha <= 0.01) return;
    ctx.save();
    ctx.lineCap = "round";
    for (const s of motionStreaks) {
      const g = ctx.createLinearGradient(s.x, s.y - s.len, s.x, s.y);
      g.addColorStop(0, "rgba(200, 222, 244, 0)");
      g.addColorStop(1, `rgba(200, 222, 244, ${s.alpha * streakAlpha})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.len);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBuildingLayer(layer, fillStyle, drawSpire = true) {
    const baseY = groundY;
    for (const b of layer) {
      const topY = baseY - b.h;
      ctx.fillStyle = fillStyle;
      ctx.fillRect(b.x, topY, b.w, b.h + 4);

      if (b.hasSteppedTop) {
        const sx = b.x + (b.w - b.stepW) * 0.5;
        ctx.fillRect(sx, topY - b.stepH, b.stepW, b.stepH + 1);
      }

      if (drawSpire && b.hasSpire) {
        const ax = b.x + b.w * b.spireOffset;
        ctx.fillRect(ax - 1, topY - b.spireH, Math.max(1.5, 2 * unit), b.spireH + 2);
        if (b.hasBeacon) {
          const blink = Math.sin(globalTime * 2.2 + b.beaconPhase) > 0.35 ? 0.85 : 0.12;
          ctx.fillStyle = `rgba(255, 86, 78, ${blink})`;
          ctx.beginPath();
          ctx.arc(ax, topY - b.spireH, Math.max(1.5, 1.8 * unit), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const w of b.windows) {
        ctx.globalAlpha = w.alpha;
        ctx.fillStyle = w.color;
        ctx.fillRect(b.x + w.rx, topY + w.ry, w.w, w.h);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawSkylineAndGround() {
    ctx.save();
    ctx.translate(0, cameraOffsetY);

    drawBuildingLayer(buildings.back, COLORS.buildingBack, true);
    drawBuildingLayer(buildings.mid, COLORS.buildingMid, true);
    drawBuildingLayer(buildings.front, COLORS.buildingFront, false);

    const gGrad = ctx.createLinearGradient(0, groundY, 0, groundY + height * 0.16);
    gGrad.addColorStop(0, COLORS.ground);
    gGrad.addColorStop(1, COLORS.groundDeep);
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, groundY, width, height - groundY + 120);

    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(0, groundY, width, Math.max(1.2, 1.5 * unit));

    if (phase === PHASE.FUSE_BURN && burnT < 0.72) {
      const pt = getPointOnFuse(burnT);
      const glow = ctx.createRadialGradient(pt.x, groundY + 2, 2, pt.x, groundY + 2, 62 * unit);
      glow.addColorStop(0, "rgba(255, 168, 60, 0.34)");
      glow.addColorStop(1, "rgba(255, 126, 41, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(pt.x - 65 * unit, groundY - 40 * unit, 130 * unit, 70 * unit);
    }

    ctx.restore();
  }

  function drawPrompt() {
    if (promptAlpha <= 0.01) return;
    ctx.save();
    ctx.direction = "rtl";
    ctx.globalAlpha = promptAlpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const titleSize = isPortrait
      ? Math.round(Math.min(width * 0.088, 36))
      : Math.round(Math.min(width * 0.048, height * 0.062, 44));
    const subSize = isPortrait
      ? Math.round(Math.min(width * 0.043, 17))
      : Math.round(Math.min(width * 0.022, height * 0.028, 17));
    const centerY = isPortrait ? height * 0.31 : height * 0.34;

    ctx.shadowColor = "rgba(255, 224, 150, 0.2)";
    ctx.shadowBlur = 18 * unit;
    ctx.fillStyle = COLORS.cream;
    ctx.font = `700 ${titleSize}px ${ARABIC_FONT}`;
    ctx.fillText(`${RECIPIENT}، ${SENDER} باعتلك صاروخ`, scene.skyCenterX, centerY);

    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `500 ${subSize}px ${SANS_FONT}`;
    ctx.fillText("اسحبي عود الكبريت لحد الفتيل", scene.skyCenterX, centerY + titleSize * 1.18);

    ctx.restore();
  }

  function drawStar(cx, cy, outerR, innerR, points = 5) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawRocket() {
    if (rocketAlpha <= 0.01) return;
    const isLaunching = phase === PHASE.LAUNCH;
    const t = isLaunching ? Math.min(1, phaseTime / 1.58) : 0;
    const rx = isLaunching
      ? scene.bottleX + (scene.skyCenterX - scene.bottleX) * easeInOutCubic(t)
      : scene.bottleX;
    const ry = scene.rocketBaseY + rocketOffsetY;

    const rw = scene.rocketW;
    const bh = scene.rocketBodyH;
    const ch = scene.rocketConeH;

    ctx.save();
    ctx.translate(rx, ry + (isLaunching ? 0 : cameraOffsetY));
    ctx.rotate(rocketTilt);
    ctx.globalAlpha = rocketAlpha;

    const stickW = Math.max(2.6, 3.8 * unit);
    const stickLen = 78 * unit;
    const stickGrad = ctx.createLinearGradient(-stickW * 0.5, 0, stickW * 0.5, 0);
    stickGrad.addColorStop(0, COLORS.woodDark);
    stickGrad.addColorStop(0.5, COLORS.wood);
    stickGrad.addColorStop(1, COLORS.woodDark);
    ctx.fillStyle = stickGrad;
    ctx.fillRect(-stickW * 0.5, -2 * unit, stickW, stickLen);

    if (isLaunching) {
      const flicker = 0.85 + Math.random() * 0.35;
      const jetLen = (48 + 36 * (1 - t * 0.35)) * unit * flicker;
      const jetW = rw * 0.62 * flicker;

      const outerGlow = ctx.createRadialGradient(0, 12 * unit, 2, 0, 16 * unit, jetLen * 0.9);
      outerGlow.addColorStop(0, "rgba(255, 244, 200, 0.78)");
      outerGlow.addColorStop(0.45, "rgba(255, 168, 52, 0.4)");
      outerGlow.addColorStop(1, "rgba(255, 110, 30, 0)");
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(0, 14 * unit, jetLen * 0.9, 0, Math.PI * 2);
      ctx.fill();

      const flameGrad = ctx.createLinearGradient(0, 0, 0, jetLen);
      flameGrad.addColorStop(0, COLORS.creamBright);
      flameGrad.addColorStop(0.35, COLORS.marigold);
      flameGrad.addColorStop(0.75, COLORS.orange);
      flameGrad.addColorStop(1, "rgba(255, 90, 35, 0)");
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-jetW * 0.5, 2 * unit);
      ctx.quadraticCurveTo(-jetW * 0.35, jetLen * 0.55, 0, jetLen);
      ctx.quadraticCurveTo(jetW * 0.35, jetLen * 0.55, jetW * 0.5, 2 * unit);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = COLORS.crimsonDark;
    ctx.beginPath();
    ctx.moveTo(-rw * 0.5, -14 * unit);
    ctx.lineTo(-rw * 0.86, 4 * unit);
    ctx.lineTo(-rw * 0.5, 2 * unit);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.crimson;
    ctx.beginPath();
    ctx.moveTo(rw * 0.5, -14 * unit);
    ctx.lineTo(rw * 0.86, 4 * unit);
    ctx.lineTo(rw * 0.5, 2 * unit);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#2b323d";
    ctx.fillRect(-rw * 0.24, -1 * unit, rw * 0.48, 7 * unit);

    const bodyGrad = ctx.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
    bodyGrad.addColorStop(0, COLORS.crimsonBright);
    bodyGrad.addColorStop(0.32, COLORS.crimson);
    bodyGrad.addColorStop(1, COLORS.crimsonDark);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-rw * 0.5, -bh, rw, bh);

    const drawStripe = (y, h) => {
      const sg = ctx.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
      sg.addColorStop(0, "#fffdf5");
      sg.addColorStop(0.55, COLORS.cream);
      sg.addColorStop(1, "#cfc3a7");
      ctx.fillStyle = sg;
      ctx.fillRect(-rw * 0.5, y, rw, h);
    };

    drawStripe(-bh + 3 * unit, 4.5 * unit);
    // Tiny rose-gold heart emblem on the upper rocket stripe!
    ctx.fillStyle = COLORS.goldBright;
    drawHeartPath(0, -bh + 15.2 * unit, 5.2 * unit);
    ctx.fill();

    const labelY = -bh + 24 * unit;
    const labelH = 19 * unit;
    drawStripe(labelY, labelH);

    ctx.direction = "ltr";
    ctx.fillStyle = "#211d1a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(9.4 * unit)}px ${NUM_FONT}`;
    ctx.fillText(PREV_YEAR, 0, labelY + labelH * 0.53);

    drawStripe(-10 * unit, 4.5 * unit);

    const coneGrad = ctx.createLinearGradient(-rw * 0.64, -bh, rw * 0.64, -bh);
    coneGrad.addColorStop(0, COLORS.marigold);
    coneGrad.addColorStop(0.45, COLORS.orange);
    coneGrad.addColorStop(1, "#b84412");
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, -bh - ch);
    ctx.lineTo(rw * 0.66, -bh + 1 * unit);
    ctx.lineTo(-rw * 0.66, -bh + 1 * unit);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 250, 232, 0.22)";
    ctx.fillRect(-rw * 0.42, -bh + 2 * unit, rw * 0.14, bh - 4 * unit);

    ctx.restore();
  }

  function drawBottle() {
    ctx.save();
    ctx.translate(0, cameraOffsetY);

    const x = scene.bottleX;
    const bw = scene.bottleW;
    const bh = scene.bottleH;
    const nw = scene.neckW;
    const topY = scene.neckTopY;
    const shoulderY = topY + bh * 0.28;
    const neckJoinY = topY + bh * 0.18;

    ctx.fillStyle = "rgba(6, 10, 16, 0.48)";
    ctx.beginPath();
    ctx.ellipse(x, groundY + 2 * unit, bw * 0.66, 5 * unit, 0, 0, Math.PI * 2);
    ctx.fill();

    const traceBottle = () => {
      ctx.beginPath();
      ctx.moveTo(x - nw * 0.5, topY);
      ctx.lineTo(x + nw * 0.5, topY);
      ctx.lineTo(x + nw * 0.5, neckJoinY);
      ctx.bezierCurveTo(
        x + nw * 0.5,
        shoulderY - 6 * unit,
        x + bw * 0.5,
        shoulderY,
        x + bw * 0.5,
        shoulderY + 18 * unit
      );
      ctx.lineTo(x + bw * 0.5, groundY - 6 * unit);
      ctx.quadraticCurveTo(x + bw * 0.5, groundY + 1 * unit, x + bw * 0.36, groundY + 1 * unit);
      ctx.lineTo(x - bw * 0.36, groundY + 1 * unit);
      ctx.quadraticCurveTo(x - bw * 0.5, groundY + 1 * unit, x - bw * 0.5, groundY - 6 * unit);
      ctx.lineTo(x - bw * 0.5, shoulderY + 18 * unit);
      ctx.bezierCurveTo(
        x - bw * 0.5,
        shoulderY,
        x - nw * 0.5,
        shoulderY - 6 * unit,
        x - nw * 0.5,
        neckJoinY
      );
      ctx.closePath();
    };

    const glassGrad = ctx.createLinearGradient(x - bw * 0.5, topY, x + bw * 0.5, topY);
    glassGrad.addColorStop(0, "rgba(18, 52, 46, 0.88)");
    glassGrad.addColorStop(0.24, "rgba(44, 108, 96, 0.62)");
    glassGrad.addColorStop(0.55, "rgba(22, 62, 55, 0.52)");
    glassGrad.addColorStop(0.84, "rgba(40, 98, 86, 0.68)");
    glassGrad.addColorStop(1, "rgba(14, 38, 34, 0.9)");
    traceBottle();
    ctx.fillStyle = glassGrad;
    ctx.fill();

    ctx.strokeStyle = "rgba(104, 178, 162, 0.34)";
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    ctx.stroke();

    ctx.fillStyle = "rgba(12, 34, 30, 0.68)";
    ctx.fillRect(x - bw * 0.44, groundY - 10 * unit, bw * 0.88, 9 * unit);

    ctx.strokeStyle = "rgba(195, 240, 230, 0.32)";
    ctx.lineWidth = Math.max(1.5, 2.5 * unit);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - bw * 0.34, shoulderY + 18 * unit);
    ctx.lineTo(x - bw * 0.34, groundY - 14 * unit);
    ctx.stroke();

    ctx.strokeStyle = "rgba(195, 240, 230, 0.22)";
    ctx.lineWidth = Math.max(1, 1.5 * unit);
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.35, shoulderY + 26 * unit);
    ctx.lineTo(x + bw * 0.35, groundY - 18 * unit);
    ctx.stroke();

    ctx.fillStyle = COLORS.bottleMid;
    ctx.strokeStyle = COLORS.bottleRim;
    ctx.lineWidth = Math.max(1, 1.1 * unit);
    ctx.beginPath();
    ctx.roundRect(x - nw * 0.64, topY - 4 * unit, nw * 1.28, 7 * unit, 3 * unit);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawFuse() {
    if (!fusePoints.length) return;
    ctx.save();
    ctx.translate(0, cameraOffsetY);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const burnIdx = Math.floor(burnT * (fusePoints.length - 1));

    if (burnT < 1) {
      ctx.strokeStyle = "rgba(5, 8, 14, 0.35)";
      ctx.lineWidth = Math.max(3, 5 * unit);
      ctx.beginPath();
      for (let i = burnIdx; i < fusePoints.length; i++) {
        const p = fusePoints[i];
        if (i === burnIdx) ctx.moveTo(p.x, p.y + 2.5 * unit);
        else ctx.lineTo(p.x, p.y + 2.5 * unit);
      }
      ctx.stroke();
    }

    if (burnIdx > 0) {
      const charStart = Math.max(0, burnIdx - 16);
      ctx.strokeStyle = COLORS.fuseChar;
      ctx.lineWidth = Math.max(1.5, 2.2 * unit);
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      for (let i = charStart; i <= burnIdx; i++) {
        const p = fusePoints[i];
        if (i === charStart) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (burnT < 1) {
      ctx.strokeStyle = COLORS.fuseShadow;
      ctx.lineWidth = Math.max(2.6, 3.6 * unit);
      ctx.beginPath();
      for (let i = burnIdx; i < fusePoints.length; i++) {
        const p = fusePoints[i];
        if (i === burnIdx) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      ctx.strokeStyle = COLORS.fuse;
      ctx.lineWidth = Math.max(1.8, 2.5 * unit);
      ctx.setLineDash([4 * unit, 2 * unit]);
      ctx.beginPath();
      for (let i = burnIdx; i < fusePoints.length; i++) {
        const p = fusePoints[i];
        if (i === burnIdx) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      if (phase === PHASE.IDLE) {
        const pulse = 0.5 + 0.5 * Math.sin(globalTime * 4);
        ctx.fillStyle = `rgba(255, 232, 175, ${0.46 + pulse * 0.28})`;
        ctx.beginPath();
        ctx.arc(scene.fuseTipX, scene.fuseTipY, (2.6 + pulse * 1.8) * unit, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (phase === PHASE.FUSE_BURN && burnT < 1) {
      const pt = getPointOnFuse(burnT);
      const r = (18 + Math.random() * 8) * unit;
      const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r);
      g.addColorStop(0, "rgba(255, 253, 240, 1)");
      g.addColorStop(0.28, "rgba(255, 198, 66, 0.85)");
      g.addColorStop(0.6, "rgba(255, 118, 36, 0.32)");
      g.addColorStop(1, "rgba(255, 90, 20, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = COLORS.creamBright;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (3.6 + Math.random() * 1.2) * unit, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawMatchbox() {
    ctx.save();
    ctx.translate(0, cameraOffsetY);

    const cx = scene.matchboxX;
    const w = scene.boxW;
    const h = scene.boxH;
    const x = cx - w * 0.5;
    const y = scene.boxTopY;
    const trayOff = 5.5 * unit;

    ctx.fillStyle = "rgba(6, 10, 16, 0.48)";
    ctx.beginPath();
    ctx.ellipse(cx + 2 * unit, groundY + 2 * unit, w * 0.62, 5 * unit, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.boxCream;
    ctx.fillRect(x + 3 * unit, y - trayOff, w, h + trayOff - 1 * unit);

    ctx.fillStyle = "#5c3424";
    ctx.fillRect(x + w - 2 * unit, y - trayOff + 2 * unit, 5 * unit, h + trayOff - 4 * unit);
    ctx.fillStyle = "rgba(255, 224, 180, 0.16)";
    for (let sy = y - trayOff + 5 * unit; sy < groundY - 4 * unit; sy += 4.5 * unit) {
      ctx.fillRect(x + w - 1 * unit, sy, 3 * unit, 1.5 * unit);
    }

    const boxGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    boxGrad.addColorStop(0, "#d4333b");
    boxGrad.addColorStop(0.55, "#b6242c");
    boxGrad.addColorStop(1, "#8d1820");
    ctx.fillStyle = boxGrad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = COLORS.boxCream;
    ctx.lineWidth = Math.max(1.2, 1.6 * unit);
    ctx.strokeRect(x + 5 * unit, y + 5 * unit, w - 10 * unit, h - 10 * unit);

    const starY = y + h * 0.49;
    ctx.fillStyle = COLORS.gold;
    drawStar(cx, starY, w * 0.34, w * 0.17, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 195, 0.65)";
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.stroke();

    ctx.fillStyle = "#8d1820";
    ctx.fillRect(x + 7 * unit, starY - 8.5 * unit, w - 14 * unit, 17 * unit);
    ctx.strokeStyle = COLORS.goldBright;
    ctx.lineWidth = Math.max(0.7, 0.9 * unit);
    ctx.strokeRect(x + 7 * unit, starY - 8.5 * unit, w - 14 * unit, 17 * unit);

    ctx.direction = "rtl";
    ctx.fillStyle = COLORS.cream;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(10.5 * unit)}px ${ARABIC_FONT}`;
    ctx.fillText(MATCHBOX_LABEL, cx, starY + 0.5 * unit);

    ctx.restore();
  }

  function drawMatchstick() {
    if (!match.visible || match.alpha <= 0.01) return;
    ctx.save();
    ctx.translate(0, cameraOffsetY);
    ctx.globalAlpha = match.alpha;

    const tailX = match.x - Math.cos(match.angle) * scene.matchLen;
    const tailY = match.y - Math.sin(match.angle) * scene.matchLen;

    if (match.glow > 0.02) {
      const pulse = 0.5 + 0.5 * Math.sin(globalTime * 3.8);
      const r = (20 + pulse * 10) * unit;
      const halo = ctx.createRadialGradient(match.x, match.y, 1, match.x, match.y, r);
      halo.addColorStop(0, `rgba(255, 214, 120, ${0.34 * match.glow})`);
      halo.addColorStop(1, "rgba(255, 190, 60, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(match.x, match.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(tailX, tailY);
    ctx.rotate(match.angle);
    const sw = Math.max(3, 4.2 * unit);
    const woodGrad = ctx.createLinearGradient(0, -sw * 0.5, 0, sw * 0.5);
    woodGrad.addColorStop(0, COLORS.woodLight);
    woodGrad.addColorStop(0.55, COLORS.wood);
    woodGrad.addColorStop(1, COLORS.woodDark);
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(0, -sw * 0.5, scene.matchLen - 2 * unit, sw, 2 * unit);
    ctx.fill();

    const headGrad = ctx.createRadialGradient(
      scene.matchLen - 3 * unit,
      -1 * unit,
      0.5 * unit,
      scene.matchLen,
      0,
      6.5 * unit
    );
    headGrad.addColorStop(0, match.lit ? "#2b201c" : "#e34a42");
    headGrad.addColorStop(0.65, match.lit ? "#181210" : "#b82924");
    headGrad.addColorStop(1, match.lit ? "#0f0c0b" : "#6f1714");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(scene.matchLen, 0, 5.8 * unit, 4.4 * unit, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (match.lit) {
      const sway = Math.sin(globalTime * 22) * 2.4 * unit + Math.cos(globalTime * 13) * 1.2 * unit;
      const fh = (24 + Math.sin(globalTime * 28) * 3) * unit;
      const fw = 9.5 * unit;

      const glow = ctx.createRadialGradient(match.x, match.y - fh * 0.35, 2, match.x, match.y - fh * 0.3, fh * 2.1);
      glow.addColorStop(0, "rgba(255, 232, 150, 0.58)");
      glow.addColorStop(0.45, "rgba(255, 134, 38, 0.25)");
      glow.addColorStop(1, "rgba(255, 100, 20, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(match.x, match.y - fh * 0.3, fh * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = COLORS.orange;
      ctx.beginPath();
      ctx.moveTo(match.x - fw * 0.72, match.y + 1 * unit);
      ctx.bezierCurveTo(
        match.x - fw,
        match.y - fh * 0.45,
        match.x + sway - fw * 0.2,
        match.y - fh * 0.85,
        match.x + sway,
        match.y - fh
      );
      ctx.bezierCurveTo(
        match.x + sway + fw * 0.2,
        match.y - fh * 0.85,
        match.x + fw,
        match.y - fh * 0.45,
        match.x + fw * 0.72,
        match.y + 1 * unit
      );
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = COLORS.creamBright;
      ctx.beginPath();
      ctx.ellipse(match.x + sway * 0.25, match.y - fh * 0.32, fw * 0.36, fh * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSmoke() {
    if (!smoke.length) return;
    ctx.save();
    ctx.translate(0, cameraOffsetY);
    for (const s of smoke) {
      const a = Math.max(0, (s.life / s.maxLife) * s.alpha);
      const g = ctx.createRadialGradient(s.x, s.y, s.r * 0.05, s.x, s.y, s.r);
      g.addColorStop(0, `rgba(218, 224, 232, ${a})`);
      g.addColorStop(0.55, `rgba(195, 206, 220, ${a * 0.42})`);
      g.addColorStop(1, "rgba(180, 192, 206, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBangs() {
    if (!bangs.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of bangs) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.currentRadius);
      g.addColorStop(0, b.color);
      g.addColorStop(0.2, b.color);
      g.addColorStop(0.5, "rgba(255, 140, 165, 0.22)");
      g.addColorStop(0.8, "rgba(255, 120, 40, 0.06)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = b.alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.currentRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawSparks() {
    if (!sparks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const p of sparks) {
      const ratio = Math.max(0, p.life / p.maxLife);
      const flicker = 0.78 + 0.22 * Math.sin(globalTime * 28 + p.twinkle);
      ctx.globalAlpha = Math.pow(ratio, 0.85) * flicker;
      ctx.strokeStyle = p.color;
      ctx.fillStyle = p.color;

      if (p.tailFactor > 0) {
        ctx.lineWidth = p.size * (0.65 + 0.35 * ratio);
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.75 * ratio, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawStyledTextLines(lines, alpha) {
    if (!lines.length || alpha <= 0.02) return;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const line of lines) {
      ctx.direction = line.dir || "ltr";
      ctx.font = line.font;
      const top = line.y - line.size * 0.45;
      const bot = line.y + line.size * 0.45;
      const grad = ctx.createLinearGradient(0, top, 0, bot);
      if (line.tint === "cream") {
        grad.addColorStop(0, "#fffdf5");
        grad.addColorStop(0.6, COLORS.cream);
        grad.addColorStop(1, "#e8d5a8");
      } else {
        grad.addColorStop(0, COLORS.creamBright);
        grad.addColorStop(0.45, COLORS.marigold);
        grad.addColorStop(1, COLORS.orange);
      }

      ctx.globalAlpha = alpha * 0.9;
      ctx.shadowColor = line.tint === "cream" ? "rgba(255, 240, 200, 0.3)" : "rgba(255, 168, 48, 0.38)";
      ctx.shadowBlur = Math.max(8, line.size * 0.14);
      ctx.fillStyle = grad;
      ctx.fillText(line.text, line.x, line.y);
    }
    ctx.restore();
  }

  function drawGlitterParticleList(list, boostAlpha = 1, settledFactor = 0) {
    const sizeScale = 1 - settledFactor * 0.24;
    for (const p of list) {
      const tw = 0.58 + 0.42 * Math.sin(globalTime * 5.2 + p.twinkle);
      ctx.globalAlpha = Math.min(1, tw * boostAlpha * (settledFactor > 0.5 ? 0.78 : 0.95));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * sizeScale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of list) {
      if (Math.sin(globalTime * 5.2 + p.twinkle) > 0.96) {
        ctx.globalAlpha = Math.min(0.95, boostAlpha * 0.9);
        ctx.fillStyle = COLORS.creamBright;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTextParticles() {
    if (!staticDigitParticles.length && !textParticles.length && !ambientDust.length) return;

    ctx.save();
    const cx = scene.skyCenterX;
    const cy = phase === PHASE.WISH ? scene.wishCenterY : scene.yearCenterY;
    const haloR = smallSide() * 0.46;
    const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
    aura.addColorStop(0, "rgba(255, 165, 130, 0.08)");
    aura.addColorStop(0.38, "rgba(255, 170, 62, 0.04)");
    aura.addColorStop(0.72, "rgba(255, 120, 40, 0.012)");
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.fillRect(cx - haloR, cy - haloR, haloR * 2, haloR * 2);

    for (const d of ambientDust) {
      const tw = 0.5 + 0.5 * Math.sin(globalTime * 3.6 + d.phase);
      ctx.globalAlpha = d.alpha * tw * 0.85;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 0.82, 0, Math.PI * 2);
      ctx.fill();
    }

    if (phase === PHASE.BURST_OLD) {
      drawStyledTextLines(oldTextLines, mainTextAlpha * yearAlpha);
    } else if (phase === PHASE.CHANGE_DIGIT) {
      drawStyledTextLines(prefixTextLines, prefixTextAlpha * yearAlpha);
      drawStyledTextLines(newDigitTextLines, mainTextAlpha * yearAlpha);
    } else if (phase === PHASE.WISH) {
      drawStyledTextLines(wishTextLines, mainTextAlpha * yearAlpha);
    }

    drawGlitterParticleList(staticDigitParticles, yearAlpha, 1);
    drawGlitterParticleList(textParticles, yearAlpha, mainTextAlpha);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawFlashOverlay() {
    if (flashAlpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(flashX, flashY, 0, flashX, flashY, Math.max(width, height) * 0.72);
    g.addColorStop(0, flashColor);
    g.addColorStop(0.28, "rgba(255, 160, 145, 0.22)");
    g.addColorStop(0.62, "rgba(255, 120, 80, 0.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = flashAlpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
    const sy = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
    ctx.translate(sx, sy);

    ctx.drawImage(skyCache, 0, 0, width, height);
    drawStars();
    drawClouds();
    drawMotionStreaks();

    drawBangs();
    drawBigHeart();
    drawFloatingHearts();
    drawTextParticles();

    drawSkylineAndGround();
    drawSmoke();
    drawFuse();
    drawRocket();
    drawBottle();
    if (phase === PHASE.IDLE && !match.dragging && !match.returning) {
      drawMatchstick();
      drawMatchbox();
    } else {
      drawMatchbox();
      drawMatchstick();
    }
    drawPrompt();

    drawSparks();
    drawFlashOverlay();
  }

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  computeLayout();
  requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (phase === PHASE.BURST_OLD && phaseTime > 0.35) {
        sampleYearParticles(PREV_YEAR, true);
      } else if (phase === PHASE.WISH) {
        writeText("wish", true);
      }
    });
  }
})();
