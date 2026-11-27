/*
 * Interactive 3D Particle Portrait for Light Mode (Three.js + WebGL)
 * Reconstructs the uploaded transparent portrait into 26,000 interactive 3D particles
 * with initial assembly animation, subtle floating, 3D parallax, and cursor repulsion.
 */
(function () {
  let renderer = null;
  let scene = null;
  let camera = null;
  let geometry = null;
  let material = null;
  let occluderMaterial = null;
  let revealGeometry = null;
  let revealMaterial = null;
  let revealTexture = null;
  let symbioteSkinMaterial = null;
  let uniforms = null;
  let rafId = null;
  let resizeObserver = null;
  let heroObserver = null;
  let isRunning = false;

  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let targetWorldX = 0;
  let targetWorldY = 0;
  let targetHoverStrength = 0;
  let assembleStart = 0;

  let infectionTarget = 0;
  let infectionValue = 0;
  let isTakenOver = false;

  function onPointerMove(e) {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    targetParallaxX = (clientX / window.innerWidth) * 2 - 1;
    targetParallaxY = -((clientY / window.innerHeight) * 2 - 1);

    const canvas = document.getElementById("editorial-particles-canvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);

    // Map normalized canvas coords into 3D world space at z=0
    const halfH = Math.tan((38 * Math.PI) / 360) * 2.66;
    const halfW = halfH * (rect.width / rect.height);
    targetWorldX = nx * halfW;
    targetWorldY = ny * halfH;

    const inside =
      clientX >= rect.left - 40 &&
      clientX <= rect.right + 40 &&
      clientY >= rect.top - 40 &&
      clientY <= rect.bottom + 40;
    targetHoverStrength = inside ? 1.0 : 0.0;
  }

  function onPointerLeave() {
    targetHoverStrength = 0.0;
  }

  function start() {
    if (isRunning) return;
    const canvas = document.getElementById("editorial-particles-canvas");
    const container = canvas ? canvas.parentElement : null;
    const data = window.EDITORIAL_POINT_CLOUD;

    if (!canvas || !container || !data || typeof THREE === "undefined") {
      return;
    }

    const stride = 6;
    const count = Math.floor(data.length / stride);
    if (count === 0) return;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
    } catch (e) {
      console.warn("WebGL unavailable for editorial 3D particle portrait.", e);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);

    scene = new THREE.Scene();
    const width = container.clientWidth || 440;
    const height = container.clientHeight || 520;
    camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 10);
    camera.position.set(0, -0.02, 2.66);

    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const brightness = new Float32Array(count);
    const drifts = new Float32Array(count);
    const seeds = new Float32Array(count * 3);
    const scatters = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const base = i * stride;
      positions[i * 3] = data[base] / 1000;
      positions[i * 3 + 1] = data[base + 1] / 1000;
      positions[i * 3 + 2] = data[base + 2] / 1000;

      sizes[i] = data[base + 3] / 100;
      brightness[i] = data[base + 4] / 100;
      drifts[i] = data[base + 5] / 100;

      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
      const s3 = Math.sin(i * 37.719 + 4.3) * 19283.4712;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      seeds[i * 3] = r1;
      seeds[i * 3 + 1] = r2;
      seeds[i * 3 + 2] = r3;

      // Initial 3D scatter offset for assembly animation
      const theta = r1 * Math.PI * 2;
      const spread = 0.35 + r2 * 0.85;
      scatters[i * 3] = Math.cos(theta) * spread;
      scatters[i * 3 + 1] = Math.sin(theta) * spread * 0.8;
      scatters[i * 3 + 2] = (r3 - 0.5) * 1.4;
    }

    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));
    geometry.setAttribute("aDrift", new THREE.BufferAttribute(drifts, 1));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
    geometry.setAttribute("aScatter", new THREE.BufferAttribute(scatters, 3));

    uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uAssemble: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
      uMouseWorld: { value: new THREE.Vector2(0, 0) },
      uHoverStrength: { value: 0 },
      uTexture: { value: null },
      uInfection: { value: 0 },
      uDropOrigin: { value: new THREE.Vector3(0, 0.05, 0.1) }
    };

    const texLoader = new THREE.TextureLoader();
    revealTexture = texLoader.load("assets/Grayscale Young Man in White Shirt.png", (tex) => {
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      uniforms.uTexture.value = tex;
    });

    const vertexShader = `
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uAssemble;
      uniform vec2 uParallax;
      uniform vec2 uMouseWorld;
      uniform float uHoverStrength;
      uniform float uInfection;
      uniform vec3 uDropOrigin;

      attribute float aSize;
      attribute float aBrightness;
      attribute float aDrift;
      attribute vec3 aSeed;
      attribute vec3 aScatter;

      varying float vBrightness;
      varying float vShimmer;
      varying float vAssemble;
      varying float vReveal;
      varying float vInfectKeep;

      void main() {
        // Smooth assembly from scattered 3D cloud into exact portrait
        float ease = 1.0 - pow(1.0 - clamp(uAssemble, 0.0, 1.0), 3.0);
        vec3 pos = position + aScatter * (1.0 - ease);

        // Subtle organic floating & breathing
        float breath = sin(uTime * 1.1) * 0.005 * clamp(0.4 - pos.y * 0.5, 0.2, 1.0);
        pos.y += breath;
        pos.z += breath * 0.5;

        float t = uTime * (0.6 + aSeed.x * 0.8) + aSeed.y * 6.2831853;
        float amp = 0.0038 * aDrift;
        pos.x += sin(t * 1.1 + aSeed.z * 6.28) * amp;
        pos.y += cos(t * 0.9 + aSeed.x * 6.28) * amp;
        pos.z += sin(t * 1.3 + aSeed.y * 6.28) * (amp * 1.6);

        // Subtle particle shimmer along infection boundary; keep particles behind symbiote skin
        float infectKeep = 1.0;
        if (uInfection > 0.005) {
          float dDrop = length(pos - uDropOrigin);
          float front = uInfection * 2.25;
          infectKeep = smoothstep(front - 0.16, front + 0.08, dDrop);
        }

        // Soft circular reveal mask around cursor (matches reveal plane)
        float dist = length(pos.xy - uMouseWorld);
        float revealRadius = 0.36;
        float revealMask = smoothstep(revealRadius, revealRadius * 0.38, dist) * uHoverStrength * (1.0 - clamp(uInfection * 2.0, 0.0, 1.0));

        // Gentle push at reveal rim so transition feels alive
        if (dist < revealRadius && uHoverStrength > 0.001 && uInfection < 0.5) {
          float rim = sin(clamp(dist / revealRadius, 0.0, 1.0) * 3.14159) * uHoverStrength;
          vec2 dir = dist > 0.0001 ? (pos.xy - uMouseWorld) / dist : vec2(0.0, 1.0);
          pos.xy += dir * rim * 0.04;
          pos.z += rim * 0.05;
        }

        // Subtle 3D rotation / parallax from cursor (keeps straight-on head orientation)
        float rotY = uParallax.x * 0.07;
        float rotX = -uParallax.y * 0.05;
        float cy = cos(rotY), sy = sin(rotY);
        float cx = cos(rotX), sx = sin(rotX);

        vec3 p1 = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);

        vec4 mvPosition = modelViewMatrix * vec4(p2, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float depthScale = 2.66 / max(0.5, -mvPosition.z);
        gl_PointSize = clamp(aSize * 1.85 * uPixelRatio * depthScale, 1.6, 4.4);

        vBrightness = aBrightness;
        vShimmer = 0.94 + 0.06 * sin(uTime * 1.8 + aSeed.x * 20.0);
        vAssemble = ease;
        vReveal = revealMask;
        vInfectKeep = infectKeep;
      }
    `;

    const fragmentShader = `
      varying float vBrightness;
      varying float vShimmer;
      varying float vAssemble;
      varying float vReveal;
      varying float vInfectKeep;

      void main() {
        if (vInfectKeep < 0.02) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float dist = length(uv);
        if (dist > 0.5) discard;

        // Fade particles out smoothly wherever the original portrait or symbiote is active
        float edge = smoothstep(0.5, 0.10, dist);
        float alpha = edge * vAssemble * (1.0 - vReveal) * vInfectKeep;
        if (alpha < 0.01) discard;

        vec3 color = vec3(min(1.0, vBrightness * 1.25 * vShimmer));
        gl_FragColor = vec4(color, alpha);
      }
    `;

    const occluderVertexShader = `
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uAssemble;
      uniform vec2 uParallax;
      uniform vec2 uMouseWorld;
      uniform float uHoverStrength;

      attribute float aSize;
      attribute float aDrift;
      attribute vec3 aSeed;
      attribute vec3 aScatter;

      varying float vAssemble;

      void main() {
        float ease = 1.0 - pow(1.0 - clamp(uAssemble, 0.0, 1.0), 3.0);
        vec3 pos = position + aScatter * (1.0 - ease);

        float breath = sin(uTime * 1.1) * 0.005 * clamp(0.4 - pos.y * 0.5, 0.2, 1.0);
        pos.y += breath;
        pos.z += breath * 0.5;

        float t = uTime * (0.6 + aSeed.x * 0.8) + aSeed.y * 6.2831853;
        float amp = 0.0038 * aDrift;
        pos.x += sin(t * 1.1 + aSeed.z * 6.28) * amp;
        pos.y += cos(t * 0.9 + aSeed.x * 6.28) * amp;
        pos.z += sin(t * 1.3 + aSeed.y * 6.28) * (amp * 1.6);

        vec2 toParticle = pos.xy - uMouseWorld;
        float dist = length(toParticle);
        float radius = 0.30;
        if (dist < radius && uHoverStrength > 0.001) {
          float force = pow(1.0 - dist / radius, 2.0) * uHoverStrength;
          vec2 dir = dist > 0.0001 ? toParticle / dist : vec2(0.0, 1.0);
          pos.xy += dir * force * 0.08;
          pos.z += force * 0.10;
        }

        // Slightly behind foreground particles to form dark 3D depth separation
        pos.z -= 0.05;

        float rotY = uParallax.x * 0.07;
        float rotX = -uParallax.y * 0.05;
        float cy = cos(rotY), sy = sin(rotY);
        float cx = cos(rotX), sx = sin(rotX);

        vec3 p1 = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);

        vec4 mvPosition = modelViewMatrix * vec4(p2, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float depthScale = 2.66 / max(0.5, -mvPosition.z);
        gl_PointSize = clamp(aSize * 8.5 * uPixelRatio * depthScale, 6.0, 20.0);
        vAssemble = ease;
      }
    `;

    const occluderFragmentShader = `
      varying float vAssemble;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float dist = length(uv);
        if (dist > 0.5) discard;

        float alpha = smoothstep(0.5, 0.28, dist) * vAssemble;
        gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
      }
    `;

    occluderMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: occluderVertexShader,
      fragmentShader: occluderFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const occluderPoints = new THREE.Points(geometry, occluderMaterial);
    occluderPoints.renderOrder = 1;
    scene.add(occluderPoints);

    // Original portrait plane revealed smoothly inside cursor brush (pixel-perfect alignment)
    const imgAspect = 1200 / 1310;
    revealGeometry = new THREE.PlaneGeometry(2 * imgAspect, 2.0, 1, 1);
    const revealVertexShader = `
      uniform vec2 uParallax;
      varying vec2 vUv;
      varying vec2 vPlanePos;

      void main() {
        vUv = uv;
        vPlanePos = position.xy;

        vec3 pos = vec3(position.xy, 0.02);
        float rotY = uParallax.x * 0.07;
        float rotX = -uParallax.y * 0.05;
        float cy = cos(rotY), sy = sin(rotY);
        float cx = cos(rotX), sx = sin(rotX);

        vec3 p1 = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p2, 1.0);
      }
    `;

    const revealFragmentShader = `
      uniform sampler2D uTexture;
      uniform vec2 uMouseWorld;
      uniform float uHoverStrength;
      uniform float uAssemble;

      varying vec2 vUv;
      varying vec2 vPlanePos;

      void main() {
        if (uHoverStrength < 0.005) discard;
        vec4 tex = texture2D(uTexture, vUv);
        if (tex.a < 0.02) discard;

        float dist = length(vPlanePos - uMouseWorld);
        float revealRadius = 0.36;
        float revealMask = smoothstep(revealRadius, revealRadius * 0.38, dist) * uHoverStrength;
        float ease = 1.0 - pow(1.0 - clamp(uAssemble, 0.0, 1.0), 3.0);

        float finalAlpha = tex.a * revealMask * ease;
        if (finalAlpha < 0.01) discard;
        gl_FragColor = vec4(tex.rgb, finalAlpha);
      }
    `;

    revealMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: revealVertexShader,
      fragmentShader: revealFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const revealMesh = new THREE.Mesh(revealGeometry, revealMaterial);
    revealMesh.renderOrder = 2;
    scene.add(revealMesh);

    material = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: vertexShader,
      fragmentShader: fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const points = new THREE.Points(geometry, material);
    points.renderOrder = 3;
    scene.add(points);

    // Surface-conforming Venom symbiote second skin over the EXACT original portrait silhouette
    const symbioteSkinVertexShader = `
      uniform float uTime;
      uniform float uInfection;
      uniform vec2 uParallax;

      varying vec2 vUv;
      varying vec2 vPlanePos;

      void main() {
        vUv = uv;
        vPlanePos = position.xy;

        vec3 pos = vec3(position.xy, 0.03);
        // Living creature breathing, shoulder swell, and subtle head/surface motion
        float chestMask = smoothstep(0.35, -0.35, pos.y);
        float headMask = smoothstep(0.05, 0.55, pos.y);
        float breath = sin(uTime * 1.35) * 0.007 * uInfection * chestMask;
        float depthBreath = sin(uTime * 1.35 - 0.5) * 0.018 * uInfection * chestMask;
        float headSway = sin(uTime * 0.72) * 0.0045 * uInfection * headMask;
        float surfaceWave = sin(pos.x * 5.5 + uTime * 1.1) * cos(pos.y * 4.5 - uTime * 0.9) * 0.005 * uInfection;

        pos.x += headSway;
        pos.y += breath;
        pos.z += depthBreath + surfaceWave;

        float rotY = uParallax.x * 0.07;
        float rotX = -uParallax.y * 0.05;
        float cy = cos(rotY), sy = sin(rotY);
        float cx = cos(rotX), sx = sin(rotX);

        vec3 p1 = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);
        vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p2, 1.0);
      }
    `;

    const symbioteSkinFragmentShader = `
      precision highp float;

      uniform sampler2D uTexture;
      uniform float uTime;
      uniform float uInfection;
      uniform vec3 uDropOrigin;

      varying vec2 vUv;
      varying vec2 vPlanePos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      vec2 hash2(vec2 p) {
        return vec2(
          fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453),
          fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453)
        );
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

      // C-infinity smooth ridge function (organic rounded biological sinews, zero sharp creases)
      float smoothRidge(float n) {
        float a = sqrt(n * n + 0.015);
        return clamp(1.0 - a * 1.45, 0.0, 1.0);
      }

      // Single-pass Voronoi F2-F1 cellular webbing WITH analytic gradient (4x faster than finite differences)
      float voronoiWebGrad(vec2 x, float width, float t, out vec2 grad) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float d1 = 8.0, d2 = 8.0;
        vec2 r1 = vec2(0.0), r2 = vec2(0.0);
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            o = 0.5 + 0.36 * sin(t * 0.32 + 6.2831 * o);
            vec2 r = g - f + o;
            float d = dot(r, r);
            if (d < d1) {
              d2 = d1; r2 = r1;
              d1 = d; r1 = r;
            } else if (d < d2) {
              d2 = d; r2 = r;
            }
          }
        }
        float s1 = sqrt(max(d1, 0.0001));
        float s2 = sqrt(max(d2, 0.0001));
        float edgeDist = s2 - s1;
        float web = 1.0 - smoothstep(0.0, width, edgeDist);
        vec2 dir = (r1 / s1) - (r2 / s2);
        grad = dir * web * (1.0 - web) * 4.0;
        return web;
      }

      // Fast single-pass living Venom tendril-woven surface gradient
      vec2 livingTarGrad(vec2 p, float t) {
        vec2 warp = vec2(
          noise(p * 2.2 + vec2(0.0, t * 0.05)),
          noise(p * 2.2 + vec2(5.2, -t * 0.04))
        ) - 0.5;

        float neckMask = smoothstep(0.02, 0.35, p.y) * smoothstep(0.52, 0.25, p.y);
        float chestCurve = p.y + 0.35 * (p.x * p.x);
        vec2 q = mix(vec2(p.x * 0.95, chestCurve * 1.45), vec2(p.x * 1.95, p.y * 0.72), neckMask) + warp * 0.24;

        vec2 wGrad;
        voronoiWebGrad(q * 5.2, 0.30, t, wGrad);

        float n1 = noise(q * 3.4 + vec2(t * 0.03, -t * 0.02)) * 2.0 - 1.0;
        float f1 = smoothRidge(n1);
        vec2 fGrad = vec2(cos(q.x * 6.0 + n1 * 4.0), sin(q.y * 6.0 - n1 * 4.0)) * f1 * 0.22;

        return wGrad * 0.42 + fGrad;
      }

      // Fast analytic 3D Venom skull, brow ridge, cheekbones, and lip/jaw gradient
      vec2 venomFaceGrad(vec2 p, float dMouth) {
        vec2 g = vec2(0.0);
        // Angry V-shaped brow ridge
        float browAngleL = (p.y - (0.48 - p.x * 0.35));
        float browAngleR = (p.y - (0.48 + p.x * 0.35));
        float bL = exp(-browAngleL * browAngleL * 650.0) * smoothstep(-0.26, -0.04, p.x) * smoothstep(0.02, -0.06, p.x);
        float bR = exp(-browAngleR * browAngleR * 650.0) * smoothstep(0.26, 0.04, p.x) * smoothstep(-0.02, 0.06, p.x);
        g += vec2(0.35 * browAngleL, -browAngleL) * bL * 18.0;
        g += vec2(-0.35 * browAngleR, -browAngleR) * bR * 18.0;
        // Muscular lip/gum rim
        float lip = exp(-dMouth * dMouth * 5500.0);
        g += vec2(p.x * 0.5, sign(p.y - 0.275)) * lip * 0.22;
        return g;
      }

      // Fierce, elongated Venom symbiote eye lens SDF (arched upward toward outer temple)
      float sdVenomEye(vec2 p, vec2 center, float side, out vec2 localNorm) {
        vec2 q = p - center;
        float sx = q.x * side;
        float ang = 0.38;
        float ca = cos(ang), sa = sin(ang);
        vec2 r = vec2(sx * ca + q.y * sa, -sx * sa + q.y * ca);

        float W = 0.095;
        float nx = r.x / W;
        float span = max(0.0, 1.0 - nx * nx);

        // Swept-back Venom eye blade: sharp inner-nose point, tall arched outer tip
        float yTop = 0.020 * pow(span, 0.70) + 0.008 * nx * span;
        float yBot = -0.032 * pow(span, 0.80);
        float mid = 0.5 * (yTop + yBot);
        float halfH = max(0.0004, 0.5 * (yTop - yBot));

        localNorm = vec2(nx, (r.y - mid) / halfH);
        return max(abs(r.y - mid) - halfH, (abs(nx) - 1.0) * W);
      }

      // High-contrast dark studio reflection for razor-sharp wet tar glints
      vec3 sampleStudioEnv(vec3 R) {
        vec3 env = vec3(0.002, 0.002, 0.004);
        float topRim = smoothstep(0.72, 0.96, R.y) * smoothstep(0.35, 0.02, abs(R.x));
        float sideRim = smoothstep(0.76, 0.97, abs(R.x)) * smoothstep(0.30, -0.20, R.y);
        env += vec3(0.20, 0.21, 0.24) * topRim;
        env += vec3(0.14, 0.15, 0.18) * sideRim;
        return env;
      }

      // Forked, branching Venom symbiote tendril with fast bounding-box reject
      float tendrilWhip(vec2 p, vec2 anchor, vec2 dir, float len, float baseW, float phase, float t, out vec2 tNorm) {
        vec2 perp = vec2(-dir.y, dir.x);
        vec2 rel = p - anchor;
        float proj = dot(rel, dir);
        float lat = dot(rel, perp);
        if (proj < -0.03 || proj > len + 0.05 || abs(lat) > 0.26) {
          tNorm = vec2(0.0);
          return 10.0;
        }
        float s = clamp(proj / len, 0.0, 1.0);
        float sway = sin(s * 5.2 - t * 2.2 + phase) * 0.052 * s + cos(s * 8.5 + t * 1.6 + phase) * 0.018 * s;

        vec2 center = anchor + dir * (s * len) + perp * sway;
        float w = baseW * pow(1.0 - s, 1.38);
        float d = length(p - center) - w;
        vec2 off = p - center;
        float bestW = w;

        // First thorny fork splitting off at s = 0.36
        float bSign = (fract(phase * 0.37) < 0.5) ? 1.0 : -1.0;
        float sSplit1 = 0.36;
        float swaySplit1 = sin(sSplit1 * 5.2 - t * 2.2 + phase) * 0.052 * sSplit1 + cos(sSplit1 * 8.5 + t * 1.6 + phase) * 0.018 * sSplit1;
        vec2 forkBase1 = anchor + dir * (0.36 * len) + perp * swaySplit1;
        vec2 forkDir1 = normalize(dir + perp * (bSign * 0.52));
        vec2 forkPerp1 = vec2(-forkDir1.y, forkDir1.x);
        float fProj1 = clamp(dot(p - forkBase1, forkDir1) / (0.55 * len), 0.0, 1.0);
        vec2 fCenter1 = forkBase1 + forkDir1 * (fProj1 * 0.55 * len) + forkPerp1 * (sin(fProj1 * 4.5 - t * 2.0 + phase) * 0.028 * fProj1);
        float fw1 = baseW * 0.55 * pow(1.0 - fProj1, 1.45);
        float fd1 = length(p - fCenter1) - fw1;
        if (fd1 < d) { d = fd1; off = p - fCenter1; bestW = fw1; }

        // Second smaller thorn splitting the opposite way at s = 0.60
        float sSplit2 = 0.60;
        float swaySplit2 = sin(sSplit2 * 5.2 - t * 2.2 + phase) * 0.052 * sSplit2 + cos(sSplit2 * 8.5 + t * 1.6 + phase) * 0.018 * sSplit2;
        vec2 forkBase2 = anchor + dir * (0.60 * len) + perp * swaySplit2;
        vec2 forkDir2 = normalize(dir - perp * (bSign * 0.46));
        float fProj2 = clamp(dot(p - forkBase2, forkDir2) / (0.38 * len), 0.0, 1.0);
        vec2 fCenter2 = forkBase2 + forkDir2 * (fProj2 * 0.38 * len);
        float fw2 = baseW * 0.42 * pow(1.0 - fProj2, 1.5);
        float fd2 = length(p - fCenter2) - fw2;
        if (fd2 < d) { d = fd2; off = p - fCenter2; bestW = fw2; }

        tNorm = off / max(bestW, 0.001);
        return d;
      }

      // 14 forked symbiote tendrils (42 thorny tips) with early bounding-box skips
      float bodyTendrils(vec2 p, float t, out vec2 tendrilGrad) {
        vec2 tn;
        float dMin = 10.0;
        vec2 bestN = vec2(0.0);
        float d;

        if (p.y < 0.30) {
          d = tendrilWhip(p, vec2(-0.18, -0.02), normalize(vec2(-0.90, 0.44)), 0.50, 0.020, 0.0, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.18, -0.02), normalize(vec2(0.90, 0.44)), 0.50, 0.020, 1.7, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(-0.24, -0.22), normalize(vec2(-0.97, 0.14)), 0.48, 0.019, 2.9, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.24, -0.22), normalize(vec2(0.97, 0.14)), 0.48, 0.019, 4.1, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(-0.28, -0.46), normalize(vec2(-0.98, -0.05)), 0.44, 0.017, 0.8, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.28, -0.46), normalize(vec2(0.98, -0.05)), 0.44, 0.017, 3.2, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(-0.30, -0.68), normalize(vec2(-0.94, -0.20)), 0.40, 0.015, 1.9, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.30, -0.68), normalize(vec2(0.94, -0.20)), 0.40, 0.015, 4.7, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
        }
        if (p.y > 0.08) {
          d = tendrilWhip(p, vec2(-0.08, 0.16), normalize(vec2(-0.82, 0.57)), 0.38, 0.014, 1.1, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.08, 0.16), normalize(vec2(0.82, 0.57)), 0.38, 0.014, 3.6, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(-0.10, 0.52), normalize(vec2(-0.84, 0.54)), 0.34, 0.013, 2.2, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.10, 0.52), normalize(vec2(0.84, 0.54)), 0.34, 0.013, 5.0, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(-0.07, 0.68), normalize(vec2(-0.55, 0.83)), 0.30, 0.012, 0.7, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
          d = tendrilWhip(p, vec2(0.07, 0.68), normalize(vec2(0.55, 0.83)), 0.30, 0.012, 3.1, t, tn);
          if (d < dMin) { dMin = d; bestN = tn; }
        }

        tendrilGrad = bestN;
        return dMin;
      }

      void main() {
        if (uInfection <= 0.005) discard;

        vec4 tex = texture2D(uTexture, vUv);
        vec2 tGrad = vec2(0.0);
        float tendrilAlpha = 0.0;
        if (tex.a < 0.85 && abs(vPlanePos.x) < 0.75) {
          float dTendril = bodyTendrils(vPlanePos, uTime, tGrad);
          tendrilAlpha = smoothstep(0.004, -0.003, dTendril) * smoothstep(0.35, 0.85, uInfection);
        }

        float nEdge = noise(vPlanePos * 16.0 + vec2(sin(uTime * 0.45) * 0.4, -uTime * 0.38));
        float tendrilEdge = (tex.a > 0.04 && tex.a < 0.88) ? (nEdge - 0.36) * 0.30 : 0.0;
        float silhouetteAlpha = max(smoothstep(0.18, 0.52, tex.a + tendrilEdge), tendrilAlpha);
        if (silhouetteAlpha < 0.01) discard;

        // Progressive organic spreading mask from drop contact point
        float n = fbm(vPlanePos * 9.0 + vec2(0.0, uTime * 0.22));
        float dist = length(vPlanePos - uDropOrigin.xy);
        float front = (uInfection * 2.25) - dist + (n - 0.5) * 0.24;
        float cover = smoothstep(-0.04, 0.05, front);
        if (cover < 0.01) discard;

        // Macro portrait luminance (very soft on torso; suppressed on face)
        float eps = 0.024;
        float lR = texture2D(uTexture, vUv + vec2(eps, 0.0)).r;
        float lL = texture2D(uTexture, vUv - vec2(eps, 0.0)).r;
        float lU = texture2D(uTexture, vUv + vec2(0.0, eps)).r;
        float lD = texture2D(uTexture, vUv - vec2(0.0, eps)).r;

        float faceMask = smoothstep(0.14, 0.30, vPlanePos.y) * smoothstep(0.32, 0.14, abs(vPlanePos.x));
        float lumWeight = mix(0.18, 0.02, faceMask);

        // Precompute mouth SDF
        vec2 mPos = vPlanePos - vec2(0.0, 0.275);
        float mouthW = 0.178;
        float mx = mPos.x / mouthW;
        float mouthCurve = 0.054 * (mx * mx);
        float jawPulse = 0.068 + 0.010 * sin(uTime * 1.45) + 0.003 * sin(uTime * 3.1);
        float mouthSpan = max(0.0, 1.0 - mx * mx);
        float mouthHalfH = jawPulse * pow(mouthSpan, 0.62);
        float my = mPos.y - mouthCurve;
        float gumWarp = (noise(vPlanePos * 20.0 + uTime * 0.15) - 0.5) * 0.007;
        float dMouth = (abs(my) - mouthHalfH + gumWarp);

        // Single-pass analytic surface normal (4x faster than 4-tap finite differences)
        vec2 tarG = livingTarGrad(vPlanePos, uTime) + venomFaceGrad(vPlanePos, dMouth);
        vec3 N = normalize(vec3(
          (lL - lR) * lumWeight - tarG.x * 1.8,
          (lD - lU) * lumWeight - tarG.y * 1.8,
          0.84
        ));
        if (tex.a < 0.25 && tendrilAlpha > 0.1) {
          N = normalize(vec3(tGrad.x * 0.75, tGrad.y * 0.75, 0.66));
        }
        vec3 V = vec3(0.0, 0.0, 1.0);
        vec3 R = reflect(-V, N);

        // ~97% deep obsidian black + subtle, restrained wet silver clearcoat glints (no whitish speckles)
        vec3 envRefl = sampleStudioEnv(R);
        vec3 L1 = normalize(vec3(0.45, 0.80, 0.85));
        vec3 L2 = normalize(vec3(-0.62, 0.45, 0.72));

        float specTight = pow(max(dot(N, normalize(L1 + V)), 0.0), 340.0) * 0.48
                        + pow(max(dot(N, normalize(L2 + V)), 0.0), 240.0) * 0.30;
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.5);

        vec3 baseBlack = vec3(0.002, 0.002, 0.004);
        vec3 skinColor = baseBlack
                       + envRefl * (0.07 + 0.24 * fresnel)
                       + vec3(0.86, 0.89, 0.94) * specTight;

        // "We Are Venom" Wide Snarling Maw & Needle-Sharp Interlocking Fangs
        float mouthOpenMask = smoothstep(0.004, -0.003, dMouth) * step(abs(mx), 0.99) * smoothstep(0.25, 0.60, front);

        // Slender, needle-sharp, slightly curved Venom fangs (denser row)
        float toothFreq = 5.8;
        float toothId = floor(mx * toothFreq);
        float curveShift = sin((my / max(mouthHalfH, 0.01)) * 1.8 + toothId) * 0.07;
        float toothFrac = fract(mx * toothFreq + curveShift) - 0.5;
        float toothVar = 0.70 + 0.48 * hash(vec2(toothId, 3.1));
        float fangBoost = 1.0 + 0.45 * smoothstep(0.18, 0.58, abs(mx));
        float toothLen = mouthHalfH * 0.82 * toothVar * fangBoost;

        float upperT = clamp((mouthHalfH - my) / max(toothLen, 0.001), 0.0, 1.0);
        float upperToothDist = abs(toothFrac) - (0.21 * pow(upperT, 1.35));

        float lowerFrac = fract(mx * toothFreq + 0.48 - curveShift) - 0.5;
        float lowerT = clamp((my + mouthHalfH) / max(toothLen * 0.88, 0.001), 0.0, 1.0);
        float lowerToothDist = abs(lowerFrac) - (0.20 * pow(lowerT, 1.35));

        float upperMask = smoothstep(0.035, -0.035, upperToothDist) * step(mouthHalfH - toothLen, my) * step(my, mouthHalfH + 0.005);
        float lowerMask = smoothstep(0.035, -0.035, lowerToothDist) * step(-mouthHalfH - 0.005, my) * step(my, -mouthHalfH + toothLen * 0.88);
        float toothMask = clamp(max(upperMask, lowerMask), 0.0, 1.0);

        // Deep dark wet maw + thin saliva strands + glossy translucent-ivory fangs
        float saliva = pow(1.0 - abs(sin(mx * 18.0 + fbm(vPlanePos * 18.0) * 3.5)), 16.0) * 0.24;
        vec3 cavityColor = vec3(0.026, 0.003, 0.005) + vec3(0.20, 0.16, 0.17) * saliva;
        float gumShade = smoothstep(0.0, mouthHalfH, abs(my));
        vec3 toothColor = mix(vec3(0.86, 0.83, 0.76), vec3(0.16, 0.09, 0.08), gumShade * 0.78);
        toothColor += vec3(0.28) * smoothstep(0.08, 0.0, abs(toothFrac));
        vec3 mouthColor = mix(cavityColor, toothColor, toothMask);

        vec3 bodyWithMouth = mix(skinColor, mouthColor, mouthOpenMask);

        // Iconic Venom (2018) white eyes with ragged organic symbiote edge bleed & biological membrane
        vec2 eyeLocL, eyeLocR;
        float dEyeL = sdVenomEye(vPlanePos, vec2(-0.132, 0.478), -1.0, eyeLocL);
        float dEyeR = sdVenomEye(vPlanePos, vec2(0.132, 0.478), 1.0, eyeLocR);
        float dEye = min(dEyeL, dEyeR);
        vec2 eyeLoc = (dEyeL < dEyeR) ? eyeLocL : eyeLocR;

        float eyeRagged = (fbm(vPlanePos * 32.0 + vec2(0.0, uTime * 0.18)) - 0.5) * 0.0075;
        float eyeMask = smoothstep(0.003, -0.002, dEye + eyeRagged) * smoothstep(0.15, 0.45, front);
        float eyeMembrane = 0.88 + 0.12 * fbm(vPlanePos * 28.0);
        float eyeShade = mix(0.55, 1.0, smoothstep(1.0, 0.20, abs(eyeLoc.x)) * smoothstep(1.0, -0.25, eyeLoc.y));
        vec3 eyeColor = vec3(0.95, 0.97, 1.0) * eyeShade * eyeMembrane;

        vec3 finalColor = mix(bodyWithMouth, eyeColor, eyeMask);

        gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), silhouetteAlpha * cover);
      }
    `;

    symbioteSkinMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: symbioteSkinVertexShader,
      fragmentShader: symbioteSkinFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    const symbioteSkinGeometry = new THREE.PlaneGeometry(2 * imgAspect, 2.0, 48, 48);
    const symbioteSkinMesh = new THREE.Mesh(symbioteSkinGeometry, symbioteSkinMaterial);
    symbioteSkinMesh.renderOrder = 4;
    scene.add(symbioteSkinMesh);

    function resize() {
      if (!renderer || !camera || !container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener("resize", resize);
    }

    window.addEventListener("mousemove", onPointerMove, { passive: true });
    window.addEventListener("touchstart", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onPointerMove, { passive: true });
    window.addEventListener("touchend", onPointerLeave, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);

    isRunning = true;
    let isHeroVisible = true;
    assembleStart = performance.now();

    const heroEl = document.getElementById("home");
    if (heroEl && typeof IntersectionObserver !== "undefined") {
      heroObserver = new IntersectionObserver((entries) => {
        const vis = entries[0] && entries[0].isIntersecting;
        if (vis && !isHeroVisible) {
          isHeroVisible = true;
          if (isRunning && rafId === null) animate();
        } else if (!vis) {
          isHeroVisible = false;
          if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        }
      }, { threshold: 0.02 });
      heroObserver.observe(heroEl);
    }

    const clock = new THREE.Clock();
    function animate() {
      if (!isRunning || !isHeroVisible) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(animate);

      const elapsedAssemble = (performance.now() - assembleStart) / 1800;
      uniforms.uAssemble.value = Math.min(1.0, elapsedAssemble);
      uniforms.uTime.value = clock.getElapsedTime();

      uniforms.uParallax.value.x += (targetParallaxX - uniforms.uParallax.value.x) * 0.06;
      uniforms.uParallax.value.y += (targetParallaxY - uniforms.uParallax.value.y) * 0.06;
      uniforms.uMouseWorld.value.x += (targetWorldX - uniforms.uMouseWorld.value.x) * 0.14;
      uniforms.uMouseWorld.value.y += (targetWorldY - uniforms.uMouseWorld.value.y) * 0.14;
      uniforms.uHoverStrength.value += (targetHoverStrength - uniforms.uHoverStrength.value) * 0.1;

      // Gradual cinematic symbiote takeover progression (0 -> 1)
      const infSpeed = infectionTarget > infectionValue ? 0.012 : 0.025;
      infectionValue += (infectionTarget - infectionValue) * infSpeed;
      if (Math.abs(infectionTarget - infectionValue) < 0.002) infectionValue = infectionTarget;
      uniforms.uInfection.value = infectionValue;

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
    window.removeEventListener("mousemove", onPointerMove);
    window.removeEventListener("touchstart", onPointerMove);
    window.removeEventListener("touchmove", onPointerMove);
    window.removeEventListener("touchend", onPointerLeave);
    document.removeEventListener("mouseleave", onPointerLeave);

    if (geometry) {
      geometry.dispose();
      geometry = null;
    }
    if (revealGeometry) {
      revealGeometry.dispose();
      revealGeometry = null;
    }
    if (material) {
      material.dispose();
      material = null;
    }
    if (occluderMaterial) {
      occluderMaterial.dispose();
      occluderMaterial = null;
    }
    if (revealMaterial) {
      revealMaterial.dispose();
      revealMaterial = null;
    }
    if (revealTexture) {
      revealTexture.dispose();
      revealTexture = null;
    }
    if (symbioteSkinMaterial) {
      symbioteSkinMaterial.dispose();
      symbioteSkinMaterial = null;
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    scene = null;
    camera = null;
    uniforms = null;
  }

  function replayAssembly() {
    if (!isRunning) {
      start();
    } else {
      assembleStart = performance.now();
      if (uniforms) uniforms.uAssemble.value = 0;
    }
  }

  function triggerTakeover(normX, normY) {
    if (!isRunning) start();
    isTakenOver = true;
    infectionTarget = 1.0;
    if (uniforms) {
      uniforms.uDropOrigin.value.set(
        Math.max(-0.5, Math.min(0.5, normX || 0)),
        Math.max(-0.7, Math.min(0.7, normY || 0)),
        0.12
      );
    }
  }

  function resetTakeover() {
    isTakenOver = false;
    infectionTarget = 0.0;
  }

  window.EditorialParticlePortrait = { start, stop, replayAssembly, triggerTakeover, resetTakeover };

  document.addEventListener("DOMContentLoaded", () => {
    if (document.body.classList.contains("light-theme")) {
      start();
    }
  });
})();
