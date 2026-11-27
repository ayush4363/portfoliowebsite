/*
 * Animated Glossy Black Liquid Symbiote (Three.js + WebGL GLSL SDF)
 * Compact Venom symbiote that crawls across AYUSH UPADHYAY, attaches tendrils
 * to a randomly selected complete letter, physically grows its glossy black
 * vein-covered body over that exact letter's geometry, holds, and releases.
 */
(function () {
  let renderer = null;
  let scene = null;
  let camera = null;
  let geometry = null;
  let material = null;
  let uniforms = null;
  let letterCanvas = null;
  let letterCtx = null;
  let letterTexture = null;
  let rafId = null;
  let resizeObserver = null;
  let heroObserver = null;
  let isRunning = false;

  const NUM_TENDRILS = 14;
  const NUM_DROPLETS = 6;

  function renderSelectedLetterMask(el, hero) {
    if (!letterCanvas || !letterCtx || !letterTexture || !hero) return;
    const cw = letterCanvas.width;
    const ch = letterCanvas.height;
    letterCtx.clearRect(0, 0, cw, ch);

    if (el) {
      const heroRect = hero.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (heroRect.width > 0 && heroRect.height > 0 && r.width > 0 && r.height > 0) {
        const cs = window.getComputedStyle(el);
        const fontSizePx = parseFloat(cs.fontSize) || 140;
        const scaleX = cw / heroRect.width;
        const scaleY = ch / heroRect.height;

        letterCtx.save();
        letterCtx.scale(scaleX, scaleY);
        letterCtx.fillStyle = "#ffffff";
        letterCtx.font = `${cs.fontWeight} ${fontSizePx}px ${cs.fontFamily}`;
        letterCtx.textAlign = "center";
        letterCtx.textBaseline = "alphabetic";

        const cx = r.left - heroRect.left + r.width * 0.5;
        const cy = r.top - heroRect.top + r.height * 0.5;
        const m = letterCtx.measureText(el.textContent);
        const ascent = m.actualBoundingBoxAscent || fontSizePx * 0.72;
        const descent = m.actualBoundingBoxDescent || 0;
        letterCtx.fillText(el.textContent, cx, cy + (ascent - descent) * 0.5 + fontSizePx * 0.045);
        letterCtx.restore();
      }
    }
    letterTexture.needsUpdate = true;
  }

  function start() {
    if (isRunning) return;
    const canvas = document.getElementById("symbiote-canvas");
    const hero = canvas ? canvas.parentElement : null;
    if (!canvas || !hero || typeof THREE === "undefined") return;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
    } catch (e) {
      console.warn("WebGL unavailable for symbiote liquid.", e);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);

    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Offscreen mask canvas for exact selected-letter geometry
    letterCanvas = document.createElement("canvas");
    letterCanvas.width = 1024;
    letterCanvas.height = 512;
    letterCtx = letterCanvas.getContext("2d");

    letterTexture = new THREE.CanvasTexture(letterCanvas);
    letterTexture.minFilter = THREE.LinearFilter;
    letterTexture.magFilter = THREE.LinearFilter;
    letterTexture.wrapS = THREE.ClampToEdgeWrapping;
    letterTexture.wrapT = THREE.ClampToEdgeWrapping;

    const tendrilTips = [];
    const tendrilParams = [];
    for (let i = 0; i < NUM_TENDRILS; i++) {
      tendrilTips.push(new THREE.Vector4(0, 0, 0.01, 0));
      tendrilParams.push(new THREE.Vector4(0, 0, 0, 0));
    }
    const droplets = [];
    for (let i = 0; i < NUM_DROPLETS; i++) {
      droplets.push(new THREE.Vector4(0, 0, 0.005, 0));
    }

    uniforms = {
      uTime: { value: 0 },
      uAspect: { value: (hero.clientWidth || 1200) / (hero.clientHeight || 800) },
      uCore: { value: new THREE.Vector4(0, 0.07, 0.018, 0) },
      uEngulf: { value: 0 },
      uDragging: { value: 0 },
      uLetterSize: { value: new THREE.Vector2(0.05, 0.08) },
      uLetterTex: { value: letterTexture },
      uTips: { value: tendrilTips },
      uParams: { value: tendrilParams },
      uDroplets: { value: droplets }
    };

    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    const fragmentShader = `
      precision highp float;

      uniform float uTime;
      uniform float uAspect;
      uniform vec4 uCore;
      uniform float uEngulf;
      uniform float uDragging;
      uniform vec2 uLetterSize;
      uniform sampler2D uLetterTex;
      uniform vec4 uTips[${NUM_TENDRILS}];
      uniform vec4 uParams[${NUM_TENDRILS}];
      uniform vec4 uDroplets[${NUM_DROPLETS}];

      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = rot * p * 2.1;
          a *= 0.5;
        }
        return v;
      }

      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }

      float sdTendril(vec2 p, vec2 a, vec2 b, float baseR, float curveAmp, float waveFreq) {
        vec2 ba = b - a;
        float len = max(0.001, length(ba));
        vec2 dir = ba / len;
        vec2 perp = vec2(-dir.y, dir.x);

        vec2 pa = p - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);

        float bend = sin(h * 3.14159265) * curveAmp + sin(h * waveFreq + uTime * 2.0) * (curveAmp * 0.25);
        vec2 spine = a + ba * h + perp * bend;

        float r = baseR * pow(max(0.0, 1.0 - h), 1.45) + 0.0008;
        return length(p - spine) - r;
      }

      // Surface-conforming Venom body constrained strictly to the selected letter's exact shape
      float mapLetterBody(vec2 p, vec2 uv) {
        if (uEngulf < 0.01) return 1.0;

        float mask = texture2D(uLetterTex, uv).r;
        // Organic vein-like strands & creeping edge
        float n = fbm(p * 28.0 + vec2(uTime * 0.35, -uTime * 0.25));
        float vein = 1.0 - abs(sin((p.x * 26.0 + p.y * 18.0) + n * 7.5));
        vein = pow(vein, 3.0) * 0.35;

        // Spreading growth front from creature contact point across the letter
        float maxR = length(uLetterSize) * 1.35 + 0.03;
        float distFromCore = length(p - uCore.xy);
        float front = (uEngulf * maxR) - distFromCore + (n - 0.5) * 0.035 + vein * 0.025;

        // Strictly positive outside letter (mask=0 => +0.013), strictly negative inside letter (mask=1 => -0.018)
        float dLetter = (0.42 - mask) * 0.032 - vein * 0.004;
        float dFront = -front * 0.24;
        return max(dLetter, dFront);
      }

      float mapCreature(vec2 p) {
        vec2 corePos = uCore.xy;
        float d = length(p - corePos) - uCore.z;

        vec2 subCore = corePos + vec2(uParams[0].x * 0.016, uParams[0].y * 0.012);
        d = smin(d, length(p - subCore) - (uCore.z * 0.78), 0.010);

        for (int i = 0; i < ${NUM_TENDRILS}; i++) {
          vec2 origin = corePos + uParams[i].xy;
          vec2 tip = uTips[i].xy;
          float baseR = uTips[i].z;
          float curveAmp = uParams[i].z;
          float waveFreq = uParams[i].w;

          float dt = sdTendril(p, origin, tip, baseR, curveAmp, waveFreq);
          d = smin(d, dt, 0.008);
        }

        for (int j = 0; j < ${NUM_DROPLETS}; j++) {
          float dd = length(p - uDroplets[j].xy) - uDroplets[j].z;
          d = smin(d, dd, 0.005);
        }

        float n = fbm(p * 26.0 + vec2(uTime * 0.45, -uTime * 0.35));
        d += (n - 0.5) * 0.0025;
        return d;
      }

      float mapAll(vec2 p, vec2 uv) {
        float dCreature = mapCreature(p);
        float dBody = mapLetterBody(p, uv);
        return smin(dCreature, dBody, 0.010);
      }

      void main() {
        vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

        // Skip pixels outside the AYUSH UPADHYAY text band unless being dragged
        if (uDragging < 0.5 && abs(p.y - 0.07) > 0.24) discard;

        float d = mapAll(p, vUv);
        float alpha = smoothstep(0.0014, -0.0005, d);
        if (alpha < 0.01) discard;

        vec2 eps = vec2(0.0016, 0.0);
        vec2 uvEpsX = vec2(eps.x / uAspect, 0.0);
        vec2 uvEpsY = vec2(0.0, eps.x);

        float gx = mapAll(p + eps.xy, vUv + uvEpsX) - mapAll(p - eps.xy, vUv - uvEpsX);
        float gy = mapAll(p + eps.yx, vUv + uvEpsY) - mapAll(p - eps.yx, vUv - uvEpsY);

        // Interconnected muscular Venom veins & glossy wet ridges
        float ridgeNoise = fbm(p * 34.0 + vec2(uTime * 0.65, -uTime * 0.45));
        float ridge = sin(p.x * 85.0 + p.y * 62.0 + ridgeNoise * 9.5 + uTime * 1.1);
        float vein = sin(p.x * 42.0 - p.y * 55.0 + ridgeNoise * 12.0);
        vec2 ridgeGrad = vec2(
          cos(p.x * 85.0 + ridgeNoise * 9.5) + cos(p.x * 42.0 + ridgeNoise * 12.0) * 0.5,
          sin(p.y * 62.0 + ridgeNoise * 9.5) - sin(p.y * 55.0 + ridgeNoise * 12.0) * 0.5
        ) * 0.048;

        float depth = clamp(-d / 0.032, 0.0, 1.0);
        vec3 N = normalize(vec3(-gx * 26.0 + ridgeGrad.x, -gy * 26.0 + ridgeGrad.y, 0.22 + depth * 0.65 + (ridge + vein) * 0.06));
        vec3 V = vec3(0.0, 0.0, 1.0);

        vec3 L1 = normalize(vec3(0.45, 0.78, 0.85));
        vec3 L2 = normalize(vec3(-0.62, 0.48, 0.72));
        vec3 L3 = normalize(vec3(0.15, -0.55, 0.80));

        float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 185.0);
        float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 145.0);
        float s3 = pow(max(dot(N, normalize(L3 + V)), 0.0), 135.0);

        float specSharp = smoothstep(0.16, 0.52, s1 * 1.5 + s2 * 1.2 + s3 * 0.9);
        float specSheen = (s1 + s2 * 0.7) * 0.35;

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 5.2);
        float rim = smoothstep(0.35, 0.85, fresnel) * 0.55;

        vec3 baseBlack = vec3(0.008);
        vec3 highlight = vec3(0.98) * specSharp + vec3(0.76) * (specSheen + rim);
        vec3 finalColor = clamp(baseBlack + highlight, 0.0, 1.0);

        gl_FragColor = vec4(finalColor, alpha);
      }
    `;

    geometry = new THREE.PlaneGeometry(2, 2);
    material = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: vertexShader,
      fragmentShader: fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const PHASES = ["APPROACH", "EXTEND", "CAPTURE", "HOLD", "RELEASE", "PAUSE"];
    let phaseIndex = 0;
    let phaseElapsed = 0;
    let phaseDuration = 4.0;

    let currentX = -0.55;
    let currentY = 0.07;
    let trailX = -0.58;
    let trailY = 0.07;
    let startX = -0.55;
    let startY = 0.07;
    let targetX = -0.45;
    let targetY = 0.07;
    let targetHalfW = 0.045;
    let targetHalfH = 0.075;
    let startHalfW = 0.045;
    let startHalfH = 0.075;
    let currentHalfW = 0.045;
    let currentHalfH = 0.075;
    let targetEl = null;
    let currentEl = null;
    let lastTargetIdx = -1;
    let wrapDirection = 1;

    // Drag-and-drop symbiote takeover & pull-off-to-reset state
    let isDragging = false;
    let isPullingOff = false;
    let isTakenOver = false;
    let pullStartClientX = 0;
    let pullStartClientY = 0;
    let dragX = 0;
    let dragY = 0;
    let dragVelX = 0;
    let dragVelY = 0;

    function clientToHeroCoords(clientX, clientY) {
      const r = hero.getBoundingClientRect();
      if (!r.width || !r.height) return { x: 0, y: 0 };
      const asp = r.width / r.height;
      return {
        x: ((clientX - r.left) / r.width - 0.5) * asp,
        y: 0.5 - (clientY - r.top) / r.height
      };
    }

    function onDragStart(e) {
      if (!isRunning) return;
      const pt = e.touches ? e.touches[0] : e;
      const pos = clientToHeroCoords(pt.clientX, pt.clientY);

      // If portrait is currently Venom, grabbing & pulling it peels the symbiote off to reset
      if (isTakenOver) {
        const portraitWrap = document.getElementById("profile-wrap");
        if (portraitWrap) {
          const pr = portraitWrap.getBoundingClientRect();
          const onPortrait =
            pt.clientX >= pr.left + pr.width * 0.08 &&
            pt.clientX <= pr.right - pr.width * 0.08 &&
            pt.clientY >= pr.top + pr.height * 0.04 &&
            pt.clientY <= pr.bottom;
          if (onPortrait) {
            isPullingOff = true;
            isDragging = true;
            pullStartClientX = pt.clientX;
            pullStartClientY = pt.clientY;
            currentX = pos.x;
            currentY = pos.y;
            dragX = pos.x;
            dragY = pos.y;
            dragVelX = 0;
            dragVelY = 0;
            canvas.style.opacity = "1";
            canvas.classList.add("is-dragging");
            if (e.cancelable) e.preventDefault();
          }
        }
        return;
      }

      const dist = Math.hypot(pos.x - currentX, pos.y - currentY);
      if (dist < 0.11) {
        isDragging = true;
        dragX = pos.x;
        dragY = pos.y;
        dragVelX = 0;
        dragVelY = 0;
        currentEl = null;
        renderSelectedLetterMask(null, hero);
        canvas.classList.add("is-dragging");
        if (e.cancelable) e.preventDefault();
      }
    }

    function onDragMove(e) {
      if (!isDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const pos = clientToHeroCoords(pt.clientX, pt.clientY);
      dragVelX = (pos.x - dragX) * 0.5 + dragVelX * 0.5;
      dragVelY = (pos.y - dragY) * 0.5 + dragVelY * 0.5;
      dragX = pos.x;
      dragY = pos.y;

      if (isPullingOff) {
        const pullDist = Math.hypot(pt.clientX - pullStartClientX, pt.clientY - pullStartClientY);
        if (pullDist > 75) {
          isPullingOff = false;
          isTakenOver = false;
          const portraitWrap = document.getElementById("profile-wrap");
          if (portraitWrap) portraitWrap.style.cursor = "";
          if (window.EditorialParticlePortrait && window.EditorialParticlePortrait.resetTakeover) {
            window.EditorialParticlePortrait.resetTakeover();
          }
        }
      }

      if (e.cancelable) e.preventDefault();
    }

    function onDragEnd(e) {
      if (!isDragging) return;
      isDragging = false;
      canvas.classList.remove("is-dragging");

      if (isPullingOff) {
        // Released before pulling far enough: snap symbiote back onto portrait
        isPullingOff = false;
        canvas.style.opacity = "0";
        return;
      }

      const pt = e.changedTouches ? e.changedTouches[0] : e;
      const portraitWrap = document.getElementById("profile-wrap");
      if (portraitWrap && pt) {
        const pr = portraitWrap.getBoundingClientRect();
        const overPortrait =
          pt.clientX >= pr.left + pr.width * 0.12 &&
          pt.clientX <= pr.right - pr.width * 0.12 &&
          pt.clientY >= pr.top + pr.height * 0.06 &&
          pt.clientY <= pr.bottom;

        if (overPortrait && window.EditorialParticlePortrait && window.EditorialParticlePortrait.triggerTakeover) {
          isTakenOver = true;
          canvas.style.opacity = "0";
          portraitWrap.style.cursor = "grab";
          const normX = ((pt.clientX - pr.left) / pr.width - 0.5) * 1.4;
          const normY = (0.5 - (pt.clientY - pr.top) / pr.height) * 1.6;
          window.EditorialParticlePortrait.triggerTakeover(normX, normY);
          return;
        }
      }

      // Dropped outside portrait: smoothly resume letter hunting from drop spot
      enterPhase(0);
    }

    hero.addEventListener("mousedown", onDragStart);
    window.addEventListener("mousemove", onDragMove);
    window.addEventListener("mouseup", onDragEnd);
    hero.addEventListener("touchstart", onDragStart, { passive: false });
    window.addEventListener("touchmove", onDragMove, { passive: false });
    window.addEventListener("touchend", onDragEnd);

    const tendrilState = Array.from({ length: NUM_TENDRILS }, (_, i) => ({
      angle: (i / NUM_TENDRILS) * Math.PI * 2,
      reach: 0.04,
      curve: (i % 2 === 0 ? 1 : -1) * 0.01
    }));

    function randRange(min, max) {
      return min + Math.random() * (max - min);
    }

    function getLetterTargets() {
      const heroRect = hero.getBoundingClientRect();
      if (!heroRect.width || !heroRect.height) return [];
      const asp = heroRect.width / heroRect.height;
      const chars = document.querySelectorAll(".editorial-hero-backdrop .sym-char");
      const targets = [];

      chars.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const cx = ((r.left + r.width * 0.5 - heroRect.left) / heroRect.width - 0.5) * asp;
        const cy = 0.5 - (r.top + r.height * 0.5 - heroRect.top) / heroRect.height;
        const hw = (r.width / heroRect.width) * asp * 0.5;
        const hh = (r.height / heroRect.height) * 0.5;
        if (Math.abs(cx) < asp * 0.48 && Math.abs(cx) > 0.14) {
          targets.push({ el, cx, cy, hw, hh });
        }
      });
      return targets;
    }

    function pickRandomLetter() {
      const targets = getLetterTargets();
      if (targets.length === 0) {
        const asp = uniforms ? uniforms.uAspect.value : 1.5;
        const fallbackX = (Math.random() > 0.5 ? 1 : -1) * randRange(0.25, Math.min(0.42 * asp, 0.68));
        return { el: null, cx: fallbackX, cy: 0.07, hw: 0.045, hh: 0.075 };
      }
      let idx = Math.floor(Math.random() * targets.length);
      if (idx === lastTargetIdx && targets.length > 1) {
        idx = (idx + 1 + Math.floor(Math.random() * (targets.length - 1))) % targets.length;
      }
      lastTargetIdx = idx;
      return targets[idx];
    }

    function enterPhase(idx) {
      phaseIndex = idx % PHASES.length;
      phaseElapsed = 0;
      const name = PHASES[phaseIndex];
      if (name === "APPROACH") {
        currentEl = null;
        renderSelectedLetterMask(null, hero);
        startX = currentX;
        startY = currentY;
        startHalfW = currentHalfW;
        startHalfH = currentHalfH;
        const next = pickRandomLetter();
        targetEl = next.el;
        targetX = next.cx;
        targetY = next.cy;
        targetHalfW = next.hw;
        targetHalfH = next.hh;
        phaseDuration = randRange(3.2, 4.8);
        wrapDirection = Math.random() > 0.5 ? 1 : -1;
      } else if (name === "EXTEND") {
        currentEl = targetEl;
        renderSelectedLetterMask(currentEl, hero);
        phaseDuration = randRange(2.2, 3.6);
      } else if (name === "CAPTURE") {
        phaseDuration = randRange(3.2, 4.8);
      } else if (name === "HOLD") {
        phaseDuration = randRange(2.2, 3.4);
      } else if (name === "RELEASE") {
        phaseDuration = randRange(2.2, 3.5);
      } else {
        currentEl = null;
        renderSelectedLetterMask(null, hero);
        phaseDuration = randRange(1.2, 2.4);
      }
    }

    function resize() {
      if (!renderer || !uniforms || !hero) return;
      const w = hero.clientWidth;
      const h = hero.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      uniforms.uAspect.value = w / h;
      if (currentEl) {
        renderSelectedLetterMask(currentEl, hero);
      }
    }
    resize();

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(hero);
    } else {
      window.addEventListener("resize", resize);
    }

    const firstLetter = pickRandomLetter();
    currentEl = firstLetter.el;
    targetEl = firstLetter.el;
    currentX = firstLetter.cx;
    currentY = firstLetter.cy;
    trailX = currentX;
    trailY = currentY;
    currentHalfW = firstLetter.hw;
    currentHalfH = firstLetter.hh;
    enterPhase(1);

    function smoothstep01(x) {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    }

    isRunning = true;
    let isHeroVisible = true;
    const clock = new THREE.Clock();

    if (typeof IntersectionObserver !== "undefined") {
      heroObserver = new IntersectionObserver((entries) => {
        const vis = entries[0] && entries[0].isIntersecting;
        if (vis && !isHeroVisible) {
          isHeroVisible = true;
          clock.getDelta(); // reset delta so no jump after pause
          if (isRunning && rafId === null) animate();
        } else if (!vis) {
          isHeroVisible = false;
          if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        }
      }, { threshold: 0.02 });
      heroObserver.observe(hero);
    }

    function animate() {
      if (!isRunning || !isHeroVisible) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      uniforms.uTime.value = t;
      uniforms.uDragging.value = isDragging ? 1.0 : 0.0;

      if (isTakenOver) {
        return;
      }

      if (isDragging) {
        currentX += (dragX - currentX) * 0.35;
        currentY += (dragY - currentY) * 0.35;
        trailX += (currentX - dragVelX * 1.8 - trailX) * 0.18;
        trailY += (currentY - dragVelY * 1.8 - trailY) * 0.18;
        uniforms.uEngulf.value = 0.0;
        uniforms.uCore.value.set(currentX, currentY, 0.022 + 0.003 * Math.sin(t * 4.0), 0);

        const dragAngle = Math.atan2(-dragVelY, -dragVelX);
        const dragSpeed = Math.min(1.0, Math.hypot(dragVelX, dragVelY) * 18.0);
        for (let i = 0; i < NUM_TENDRILS; i++) {
          const ts = tendrilState[i];
          const baseDir = (i / NUM_TENDRILS) * Math.PI * 2.0;
          const desiredAngle = baseDir + Math.sin(t * 2.2 + i) * 0.3 + (i % 2 === 0 ? dragAngle * 0.25 * dragSpeed : 0);
          const desiredReach = 0.045 + (i % 3 === 0 ? 0.045 : 0.025) * (0.8 + dragSpeed * 0.8);
          ts.angle += (desiredAngle - ts.angle) * 0.15;
          ts.reach += (desiredReach - ts.reach) * 0.15;
          const ox = Math.cos(ts.angle) * 0.009;
          const oy = Math.sin(ts.angle) * 0.007;
          tendrilTips[i].set(currentX + Math.cos(ts.angle) * ts.reach, currentY + Math.sin(ts.angle) * ts.reach * 0.9, 0.009, 0);
          tendrilParams[i].set(ox, oy, (i % 2 === 0 ? 1 : -1) * 0.012, 4.5);
        }
        renderer.render(scene, camera);
        return;
      }

      phaseElapsed += dt;
      if (phaseElapsed >= phaseDuration) {
        enterPhase(phaseIndex + 1);
      }

      const p = smoothstep01(phaseElapsed / phaseDuration);
      const phase = PHASES[phaseIndex];

      let extendFactor = 0.72;
      let wrapFactor = 0.0;
      let engulfAmount = 0.0;

      if (phase === "APPROACH") {
        currentX = startX + (targetX - startX) * p;
        currentY = startY + (targetY - startY) * p;
        currentHalfW = startHalfW + (targetHalfW - startHalfW) * p;
        currentHalfH = startHalfH + (targetHalfH - startHalfH) * p;
        extendFactor = 0.72 + 0.12 * Math.sin(p * Math.PI);
        engulfAmount = 0.0;
      } else if (phase === "EXTEND") {
        extendFactor = 0.74 + 0.26 * p;
        wrapFactor = 0.30 * p;
        engulfAmount = 0.16 * p;
      } else if (phase === "CAPTURE") {
        extendFactor = 1.00 + 0.08 * p;
        wrapFactor = 0.30 + 0.70 * p;
        engulfAmount = 0.16 + 0.84 * p;
      } else if (phase === "HOLD") {
        extendFactor = 1.08 + 0.04 * Math.sin(t * 0.9);
        wrapFactor = 1.0;
        engulfAmount = 1.0;
      } else if (phase === "RELEASE") {
        extendFactor = 1.08 - 0.34 * p;
        wrapFactor = 1.0 - p;
        engulfAmount = 1.0 - p;
      } else {
        extendFactor = 0.72 + 0.03 * Math.sin(t * 0.8);
        engulfAmount = 0.0;
      }

      uniforms.uEngulf.value = engulfAmount;
      uniforms.uLetterSize.value.set(currentHalfW, currentHalfH);

      // Compact creature core — NEVER expands into a giant round blob
      const coreRadius = 0.017 + 0.002 * Math.sin(t * 1.1);
      uniforms.uCore.value.set(currentX, currentY, coreRadius, 0);

      trailX += (currentX - trailX) * 0.035;
      trailY += (currentY - trailY) * 0.035;
      const moveAngle = Math.atan2(targetY - currentY, targetX - currentX);

      for (let i = 0; i < NUM_TENDRILS; i++) {
        const ts = tendrilState[i];
        const phaseOffset = i * 1.6180339;
        const isPrimary = (i % 3 === 0);
        const baseDir = (i / NUM_TENDRILS) * Math.PI * 2.0;
        const forwardBias = phase === "APPROACH" ? Math.cos(baseDir - moveAngle) * 0.25 : 0.0;

        const desiredAngle =
          baseDir +
          Math.sin(t * 0.18 + phaseOffset) * 0.28 +
          wrapFactor * wrapDirection * (i % 2 === 0 ? 0.55 : -0.45) +
          forwardBias;

        const desiredReach =
          (0.022 + (isPrimary ? 0.068 : 0.044) * extendFactor) *
          (0.84 + 0.16 * Math.sin(t * 0.45 + phaseOffset));

        const desiredCurve =
          wrapDirection * (i % 2 === 0 ? 1 : -1) *
          (0.008 + 0.014 * wrapFactor + 0.004 * Math.sin(t * 0.55 + phaseOffset));

        ts.angle += (desiredAngle - ts.angle) * 0.045;
        ts.reach += (desiredReach - ts.reach) * 0.045;
        ts.curve += (desiredCurve - ts.curve) * 0.045;

        const anchorX = (i % 2 === 0) ? currentX : (currentX * 0.68 + trailX * 0.32);
        const anchorY = (i % 2 === 0) ? currentY : (currentY * 0.68 + trailY * 0.32);
        const originOffsetX = (anchorX - currentX) + Math.cos(ts.angle) * 0.009;
        const originOffsetY = (anchorY - currentY) + Math.sin(ts.angle) * 0.007;
        const tipX = anchorX + Math.cos(ts.angle) * ts.reach * 1.15;
        const tipY = anchorY + Math.sin(ts.angle) * ts.reach * 0.90;

        const baseR = isPrimary ? 0.010 : 0.0068;
        const waveFreq = 3.8 + (i % 4) * 1.2;

        tendrilTips[i].set(tipX, tipY, baseR, 0);
        tendrilParams[i].set(originOffsetX, originOffsetY, ts.curve, waveFreq);
      }

      for (let j = 0; j < NUM_DROPLETS; j++) {
        const dp = j * 2.3;
        const ang = (j / NUM_DROPLETS) * Math.PI * 2.0 + t * (0.14 + j * 0.03);
        const pulse = 0.5 + 0.5 * Math.sin(t * (0.28 + j * 0.05) + dp);
        const dist = 0.026 + pulse * (0.040 + 0.028 * extendFactor);
        const dx = currentX + Math.cos(ang) * dist * 1.15;
        const dy = currentY + Math.sin(ang) * dist * 0.85 - pulse * 0.012;
        const dr = 0.0028 + 0.0018 * Math.sin(t * 0.8 + dp);
        droplets[j].set(dx, dy, dr, 0);
      }

      renderer.render(scene, camera);
    }
    animate();
  }

  function stop() {
    if (!isRunning) return;
    isRunning = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (heroObserver) {
      heroObserver.disconnect();
      heroObserver = null;
    }
    if (geometry) {
      geometry.dispose();
      geometry = null;
    }
    if (material) {
      material.dispose();
      material = null;
    }
    if (letterTexture) {
      letterTexture.dispose();
      letterTexture = null;
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    letterCanvas = null;
    letterCtx = null;
    scene = null;
    camera = null;
    uniforms = null;
  }

  function resetFromTakeover() {
    const canvas = document.getElementById("symbiote-canvas");
    if (canvas) canvas.style.opacity = "";
    stop();
    start();
  }

  window.SymbioteLiquid = { start, stop, resetFromTakeover };

  document.addEventListener("DOMContentLoaded", () => {
    if (document.body.classList.contains("light-theme")) {
      start();
    }
  });
})();
