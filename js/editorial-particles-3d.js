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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      uTexture: { value: null }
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

      attribute float aSize;
      attribute float aBrightness;
      attribute float aDrift;
      attribute vec3 aSeed;
      attribute vec3 aScatter;

      varying float vBrightness;
      varying float vShimmer;
      varying float vAssemble;
      varying float vReveal;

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

        // Soft circular reveal mask around cursor (matches reveal plane)
        float dist = length(pos.xy - uMouseWorld);
        float revealRadius = 0.36;
        float revealMask = smoothstep(revealRadius, revealRadius * 0.38, dist) * uHoverStrength;

        // Gentle push at reveal rim so transition feels alive
        if (dist < revealRadius && uHoverStrength > 0.001) {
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
      }
    `;

    const fragmentShader = `
      varying float vBrightness;
      varying float vShimmer;
      varying float vAssemble;
      varying float vReveal;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float dist = length(uv);
        if (dist > 0.5) discard;

        // Fade particles out smoothly wherever the original portrait is revealed
        float edge = smoothstep(0.5, 0.10, dist);
        float alpha = edge * vAssemble * (1.0 - vReveal);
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

  window.EditorialParticlePortrait = { start, stop, replayAssembly };

  document.addEventListener("DOMContentLoaded", () => {
    if (document.body.classList.contains("light-theme")) {
      start();
    }
  });
})();
