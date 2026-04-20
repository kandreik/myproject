/* ============================================
   3D SAVINGS VISUALIZATION
   Three.js r128 + OrbitControls
   Візуалізує зростання портфеля стовпчиками.
   ============================================ */

(function () {
  'use strict';

  const container = document.getElementById('scene');
  if (!container || typeof THREE === 'undefined') {
    console.warn('Three.js або контейнер сцени не знайдено');
    return;
  }

  // --- DOM ---
  const $initial = document.getElementById('i-initial');
  const $monthly = document.getElementById('i-monthly');
  const $rate    = document.getElementById('i-rate');
  const $years   = document.getElementById('i-years');
  const $oYears  = document.getElementById('o-years');

  const $rInvested = document.getElementById('r-invested');
  const $rFinal    = document.getElementById('r-final');
  const $rProfit   = document.getElementById('r-profit');

  // --- ФІНАНСОВА МОДЕЛЬ ---
  /**
   * Обчислює баланс по роках з урахуванням щомісячних внесків
   * та реінвестування під річну ставку (складні відсотки).
   * @returns {Array<{year:number,balance:number,invested:number}>}
   */
  function simulate(initial, monthly, annualRate, years) {
    const r = annualRate / 100;
    const mRate = Math.pow(1 + r, 1 / 12) - 1; // ефективна місячна ставка
    const rows = [];
    let balance  = initial;
    let invested = initial;

    for (let y = 1; y <= years; y++) {
      for (let m = 0; m < 12; m++) {
        balance = balance * (1 + mRate) + monthly;
        invested += monthly;
      }
      rows.push({ year: y, balance, invested });
    }
    return rows;
  }

  function fmt(n) {
    return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(Math.round(n)) + ' ₴';
  }

  // --- THREE.JS СЦЕНА ---
  const scene  = new THREE.Scene();
  scene.background = null; // прозорий фон, щоб видно CSS-градієнт під canvas

  const camera = new THREE.PerspectiveCamera(
    45, container.clientWidth / container.clientHeight, 0.1, 1000
  );
  camera.position.set(14, 12, 18);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  // -- Освітлення --
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
  dirLight.position.set(10, 20, 10);
  scene.add(dirLight);
  const fillLight = new THREE.DirectionalLight(0xff6a3d, 0.25);
  fillLight.position.set(-10, 5, -5);
  scene.add(fillLight);

  // -- "Підлога" (grid) --
  const grid = new THREE.GridHelper(30, 30, 0x888888, 0xcccccc);
  grid.position.y = 0;
  scene.add(grid);

  // -- OrbitControls --
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 10;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // не дозволити опуститися під підлогу
  controls.target.set(0, 3, 0);

  // -- Контейнер для стовпчиків (щоб легко чистити) --
  const barsGroup = new THREE.Group();
  scene.add(barsGroup);

  /**
   * Будує стовпчики на основі результату simulate().
   */
  function buildBars(data) {
    // Чистимо попередні стовпчики
    while (barsGroup.children.length) {
      const obj = barsGroup.children.pop();
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    }

    const n = data.length;
    const maxBalance = Math.max(...data.map(d => d.balance));
    const maxHeight = 10;              // максимальна висота стовпчика у world units
    const barWidth  = 1.4;
    const gap       = 0.5;
    const totalWidth = n * barWidth + (n - 1) * gap;
    const xStart = -totalWidth / 2 + barWidth / 2;

    data.forEach((d, i) => {
      const h = Math.max(0.1, (d.balance / maxBalance) * maxHeight);

      // Градієнт кольору від холодного синього (початок) до теплого вермільйону (кінець)
      const t = n === 1 ? 1 : i / (n - 1);
      const hue = (210 - t * 210) / 360; // 210° → 0°
      const color = new THREE.Color().setHSL(hue, 0.75, 0.55);

      const geom = new THREE.BoxGeometry(barWidth, h, barWidth);
      const mat  = new THREE.MeshStandardMaterial({
        color, roughness: 0.35, metalness: 0.15
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(xStart + i * (barWidth + gap), h / 2, 0);
      barsGroup.add(mesh);

      // Підсвітка контуру (edge lines)
      const edges = new THREE.EdgesGeometry(geom);
      const line  = new THREE.LineSegments(
        edges, new THREE.LineBasicMaterial({ color: 0x1a1612 })
      );
      line.position.copy(mesh.position);
      barsGroup.add(line);
    });

    // Оновлюємо ціль камери, щоб стовпчики завжди були в центрі
    controls.target.set(0, Math.min(5, maxHeight / 2), 0);
  }

  // --- ОНОВЛЕННЯ РЕЗУЛЬТАТІВ ---
  function recalc() {
    const initial = parseFloat($initial.value) || 0;
    const monthly = parseFloat($monthly.value) || 0;
    const rate    = parseFloat($rate.value)    || 0;
    const years   = parseInt($years.value, 10) || 1;
    $oYears.textContent = years + ' р.';

    const data = simulate(initial, monthly, rate, years);
    const last = data[data.length - 1];

    $rInvested.textContent = fmt(last.invested);
    $rFinal.textContent    = fmt(last.balance);
    $rProfit.textContent   = fmt(last.balance - last.invested);

    buildBars(data);
  }

  // Обробники змін
  [$initial, $monthly, $rate, $years].forEach(el => {
    el.addEventListener('input', recalc);
  });
  recalc(); // перший запуск

  // --- RESIZE ---
  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(onResize).observe(container);
  } else {
    window.addEventListener('resize', onResize);
  }

  // --- ANIMATION LOOP ---
  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
})();
