/**
 * ZEYA SKINCARE — Animated 3D Skin Cross-Section (Three.js)
 * Renders multi-layered organic rounded skin cells in soft pink, peach, and cream tones
 * with subtle floating bio-cellular motion and gentle pointer parallax.
 */
(function () {
  'use strict';

  const canvas = document.getElementById('skin3d-canvas');
  const shell = document.getElementById('skin-canvas-shell');
  if (!canvas || !shell || typeof window.THREE === 'undefined') {
    return;
  }

  const THREE = window.THREE;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    // Graceful fallback: CSS 3D layered strata remain visible
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 2.2, 13.5);
  camera.lookAt(0, -0.35, 0);

  // Soft, luminous editorial lighting
  const hemiLight = new THREE.HemisphereLight(0xfffaf4, 0xdca093, 1.35);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.45);
  keyLight.position.set(5, 9, 8);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xf6c4b6, 0.85);
  fillLight.position.set(-7, 2, 5);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight(0xffdfc8, 1.1, 28);
  rimLight.position.set(0, 4.5, -5);
  scene.add(rimLight);

  // Container group for subtle pointer tilt
  const skinGroup = new THREE.Group();
  scene.add(skinGroup);

  // Shared organic cell geometry
  const cellGeo = new THREE.SphereGeometry(1, 24, 18);

  // Three distinct cellular strata + nourishing bio-peptide droplets
  const layerSpecs = [
    {
      name: 'stratum',
      count: 90,
      yBase: 1.05,
      yAmp: 0.24,
      scaleX: 0.56,
      scaleY: 0.28,
      scaleZ: 0.48,
      colors: [0xfde8dc, 0xfad8c7, 0xf7cbb9],
      roughness: 0.36,
      metalness: 0.02,
      speed: 0.75
    },
    {
      name: 'epidermis',
      count: 115,
      yBase: -0.1,
      yAmp: 0.32,
      scaleX: 0.44,
      scaleY: 0.38,
      scaleZ: 0.44,
      colors: [0xf6c2b4, 0xf3b0a2, 0xf8cfc0],
      roughness: 0.28,
      metalness: 0.04,
      speed: 0.95
    },
    {
      name: 'dermis',
      count: 95,
      yBase: -1.35,
      yAmp: 0.28,
      scaleX: 0.5,
      scaleY: 0.44,
      scaleZ: 0.48,
      colors: [0xe99d91, 0xdf8c80, 0xefb1a3],
      roughness: 0.32,
      metalness: 0.05,
      speed: 0.65
    },
    {
      name: 'peptides',
      count: 34,
      yBase: 0.2,
      yAmp: 0.9,
      scaleX: 0.14,
      scaleY: 0.14,
      scaleZ: 0.14,
      colors: [0xd4b28c, 0xfff3e0, 0xc7a078],
      roughness: 0.14,
      metalness: 0.22,
      speed: 1.35
    }
  ];

  // Deterministic pseudo-random generator for clean layout across reloads
  let seed = 4219;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  const animatedMeshes = [];

  layerSpecs.forEach((spec) => {
    const mat = new THREE.MeshStandardMaterial({
      roughness: spec.roughness,
      metalness: spec.metalness,
      transparent: true,
      opacity: spec.name === 'peptides' ? 0.92 : 0.94
    });

    const instanced = new THREE.InstancedMesh(cellGeo, mat, spec.count);
    const items = [];
    const colorObj = new THREE.Color();

    for (let i = 0; i < spec.count; i++) {
      const colSpread = 15.5;
      const depthSpread = 4.8;

      const t = i / spec.count;
      const x = (t - 0.5) * colSpread + (rand() - 0.5) * 1.15;
      const z = (rand() - 0.5) * depthSpread;

      // Natural organic wave contour across the tissue ridge
      const waveOffset = Math.sin(x * 0.48) * 0.28 + Math.cos(z * 0.8) * 0.14;
      const y = spec.yBase + waveOffset + (rand() - 0.5) * spec.yAmp;

      const variance = 0.82 + rand() * 0.38;
      const sx = spec.scaleX * variance;
      const sy = spec.scaleY * variance;
      const sz = spec.scaleZ * variance;

      const chosenHex = spec.colors[Math.floor(rand() * spec.colors.length)];
      colorObj.setHex(chosenHex);
      instanced.setColorAt(i, colorObj);

      items.push({
        x,
        y,
        z,
        sx,
        sy,
        sz,
        phase: rand() * Math.PI * 2,
        rotX: (rand() - 0.5) * 0.3,
        rotZ: (rand() - 0.5) * 0.3
      });
    }

    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }

    skinGroup.add(instanced);
    animatedMeshes.push({ mesh: instanced, items, speed: spec.speed, isPeptide: spec.name === 'peptides' });
  });

  const dummy = new THREE.Object3D();

  function updateCells(elapsed) {
    animatedMeshes.forEach((group) => {
      const { mesh, items, speed, isPeptide } = group;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const floatY = Math.sin(elapsed * speed + item.phase) * (isPeptide ? 0.24 : 0.085);
        const pulse = 1 + Math.sin(elapsed * speed * 0.8 + item.phase) * 0.035;

        dummy.position.set(item.x, item.y + floatY, item.z);
        dummy.rotation.set(
          item.rotX + Math.sin(elapsed * 0.4 + item.phase) * 0.06,
          0,
          item.rotZ + Math.cos(elapsed * 0.4 + item.phase) * 0.06
        );
        dummy.scale.set(item.sx * pulse, item.sy * pulse, item.sz * pulse);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  // Responsive Sizing
  function handleResize() {
    const width = shell.clientWidth;
    const height = shell.clientHeight;
    if (!width || !height) return;

    camera.aspect = width / height;
    camera.fov = width < 560 ? 44 : 36;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  handleResize();
  window.addEventListener('resize', handleResize);

  // Subtle Pointer Parallax
  let targetRotX = 0.08;
  let targetRotY = 0;

  shell.addEventListener('pointermove', (event) => {
    if (prefersReducedMotion) return;
    const rect = shell.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    targetRotY = nx * 0.14;
    targetRotX = 0.08 + ny * 0.08;
  });

  shell.addEventListener('pointerleave', () => {
    targetRotX = 0.08;
    targetRotY = 0;
  });

  // Pause rendering when off-screen for efficiency
  let isVisible = true;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0].isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(shell);
  }

  // Render Loop
  const clock = new THREE.Clock();
  updateCells(0);
  skinGroup.rotation.set(0.08, 0, 0);
  renderer.render(scene, camera);

  if (prefersReducedMotion) {
    return;
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!isVisible) return;

    const elapsed = clock.getElapsedTime();
    updateCells(elapsed);

    skinGroup.rotation.x += (targetRotX - skinGroup.rotation.x) * 0.05;
    skinGroup.rotation.y += (targetRotY - skinGroup.rotation.y) * 0.05;

    renderer.render(scene, camera);
  }

  animate();
})();
