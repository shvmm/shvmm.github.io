/**
 * WebMoissy — Main 3D Optical Workstation Controller
 */
(function () {
  'use strict';

  const Materials = window.WebMoissy.Materials;
  const Geometry = window.WebMoissy.Geometry;
  const RayTracerRenderer = window.WebMoissy.RayTracerRenderer;
  const OpticalBench2D = window.WebMoissy.OpticalBench2D;

  const glCanvas = document.getElementById('glCanvas');
  const dispCanvas = document.getElementById('dispersionCanvas');
  const benchCanvas = document.getElementById('bench2dCanvas');

  let renderer;
  try {
    renderer = new RayTracerRenderer(glCanvas);
  } catch (err) {
    document.body.innerHTML = `<div style="padding:32px;color:#f87171;font-family:sans-serif;">
      <h2>WebGL2 Initialization Error</h2><pre>${err.message}</pre></div>`;
    return;
  }

  const bench2d = new OpticalBench2D(benchCanvas);

  // Active Cut State
  let activeCutId = 'brilliant';
  let activeCutParams = Object.assign({}, Geometry.CUT_PRESETS.brilliant.params);
  let activeGem = Geometry.buildGem(activeCutId, activeCutParams);
  renderer.setGem(activeGem);

  // --- Parametric Slider Definitions for All 5 Cuts ---
  const CUT_SLIDER_DEFS = {
    brilliant: [
      { key: 'tablePct', label: 'Table Width', min: 48, max: 68, step: 0.5, unit: '%' },
      { key: 'crownAngleDeg', label: 'Crown Angle', min: 26, max: 41, step: 0.25, unit: '°' },
      { key: 'pavilionAngleDeg', label: 'Pavilion Angle', min: 36, max: 46, step: 0.1, unit: '°' },
      { key: 'starLengthPct', label: 'Star Facet Length', min: 40, max: 66, step: 1, unit: '%' },
      { key: 'lowerHalfPct', label: 'Lower Half Length', min: 65, max: 86, step: 1, unit: '%' },
      { key: 'girdlePct', label: 'Girdle Thickness', min: 0.6, max: 4.5, step: 0.1, unit: '%' },
      { key: 'culetPct', label: 'Culet Facet Size', min: 0.0, max: 8.0, step: 0.2, unit: '%' }
    ],
    asscher: [
      { key: 'lwRatio', label: 'Length / Width Ratio', min: 1.00, max: 1.12, step: 0.01, unit: '×' },
      { key: 'tablePct', label: 'Table Width', min: 45, max: 68, step: 0.5, unit: '%' },
      { key: 'cornerCropPct', label: 'Octagon Corner Crop', min: 15, max: 38, step: 0.5, unit: '%' },
      { key: 'crownAngle1Deg', label: 'Crown Step 1 (Lower)', min: 30, max: 52, step: 0.5, unit: '°' },
      { key: 'crownAngle2Deg', label: 'Crown Step 2 (Mid)', min: 20, max: 42, step: 0.5, unit: '°' },
      { key: 'crownAngle3Deg', label: 'Crown Step 3 (Upper)', min: 10, max: 30, step: 0.5, unit: '°' },
      { key: 'pavAngle1Deg', label: 'Pavilion Step 1', min: 44, max: 58, step: 0.25, unit: '°' },
      { key: 'pavAngle2Deg', label: 'Pavilion Step 2', min: 39, max: 50, step: 0.25, unit: '°' },
      { key: 'pavAngle3Deg', label: 'Pavilion Step 3 (Culet)', min: 35, max: 45, step: 0.2, unit: '°' }
    ],
    emerald: [
      { key: 'lwRatio', label: 'Length / Width Ratio', min: 1.20, max: 1.65, step: 0.02, unit: '×' },
      { key: 'tablePct', label: 'Table Width', min: 52, max: 72, step: 0.5, unit: '%' },
      { key: 'cornerCropPct', label: 'Octagon Corner Crop', min: 14, max: 34, step: 0.5, unit: '%' },
      { key: 'crownAngle1Deg', label: 'Crown Step 1 (Lower)', min: 30, max: 50, step: 0.5, unit: '°' },
      { key: 'crownAngle2Deg', label: 'Crown Step 2 (Mid)', min: 20, max: 38, step: 0.5, unit: '°' },
      { key: 'crownAngle3Deg', label: 'Crown Step 3 (Upper)', min: 10, max: 28, step: 0.5, unit: '°' },
      { key: 'pavAngle1Deg', label: 'Pavilion Step 1', min: 44, max: 56, step: 0.25, unit: '°' },
      { key: 'pavAngle2Deg', label: 'Pavilion Step 2', min: 39, max: 48, step: 0.25, unit: '°' },
      { key: 'pavAngle3Deg', label: 'Pavilion Step 3 (Keel)', min: 35, max: 44, step: 0.2, unit: '°' }
    ],
    cube: [
      { key: 'lwRatio', label: 'Length / Width (Z/X)', min: 0.60, max: 1.80, step: 0.02, unit: '×' },
      { key: 'heightRatio', label: 'Height Ratio (Y/X)', min: 0.40, max: 1.80, step: 0.02, unit: '×' },
      { key: 'edgeBevelPct', label: 'Edge Chamfer Bevel', min: 0.0, max: 38.0, step: 0.5, unit: '%' },
      { key: 'cornerTruncPct', label: '<111> Corner Facets', min: 0.0, max: 55.0, step: 1.0, unit: '%' }
    ],
    sphere: [
      { key: 'sphereRadius', label: 'Sphere Radius Scale', min: 0.65, max: 1.12, step: 0.01, unit: '×' },
      { key: 'topSlicePct', label: 'Top Flat Window Slice', min: 0.0, max: 48.0, step: 1.0, unit: '%' },
      { key: 'bottomSlicePct', label: 'Bottom Base Slice (Lens)', min: 0.0, max: 55.0, step: 1.0, unit: '%' }
    ]
  };

  function rebuildGemAndUI() {
    activeGem = Geometry.buildGem(activeCutId, activeCutParams);
    renderer.setGem(activeGem);

    const badgeText = activeGem.useSphere
      ? (activeGem.planes.length === 0 ? 'Analytical Sphere' : `Sphere + ${activeGem.planes.length}f`)
      : `${activeGem.facetCount} Facets`;
    document.getElementById('facetCountBadge').textContent = badgeText;
    document.getElementById('geomDepthPct').textContent = `${activeGem.metrics.totalDepthPct.toFixed(1)}%`;
    document.getElementById('geomCrownPct').textContent = `${activeGem.metrics.crownHeightPct.toFixed(1)}%`;
    document.getElementById('geomPavPct').textContent = `${activeGem.metrics.pavDepthPct.toFixed(1)}%`;
    refresh2DBench();
  }

  function renderCutControls() {
    const presetObj = Geometry.CUT_PRESETS[activeCutId];
    const subSelect = document.getElementById('cutSubPresetSelect');
    subSelect.innerHTML = '';
    for (const [key, sp] of Object.entries(presetObj.subPresets)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = sp.label;
      subSelect.appendChild(opt);
    }

    const container = document.getElementById('cutParamsContainer');
    container.innerHTML = '';
    const defs = CUT_SLIDER_DEFS[activeCutId] || [];

    for (const def of defs) {
      const row = document.createElement('div');
      row.className = 'field-row';
      const val = activeCutParams[def.key];
      const decimals = def.step < 0.2 ? 2 : (def.step < 1 ? 1 : 0);

      row.innerHTML = `
        <div class="field-label-row">
          <span class="field-label">${def.label}</span>
          <span class="field-val" id="cutVal_${def.key}">${Number(val).toFixed(decimals)}${def.unit}</span>
        </div>
        <input type="range" id="cutSlider_${def.key}" min="${def.min}" max="${def.max}" step="${def.step}" value="${val}" />
      `;
      container.appendChild(row);

      const slider = row.querySelector('input');
      const valSpan = row.querySelector('.field-val');
      slider.addEventListener('input', () => {
        const v = parseFloat(slider.value);
        activeCutParams[def.key] = v;
        valSpan.textContent = `${v.toFixed(decimals)}${def.unit}`;
        rebuildGemAndUI();
      });
    }

    if (activeCutId === 'brilliant') {
      const toggle = document.createElement('label');
      toggle.className = 'toggle-row';
      toggle.innerHTML = `
        <span>Smooth Bruted Cylindrical Girdle</span>
        <input type="checkbox" id="chkBrutedGirdle" ${activeCutParams.brutedGirdle ? 'checked' : ''} />
      `;
      container.appendChild(toggle);
      toggle.querySelector('input').addEventListener('change', (e) => {
        activeCutParams.brutedGirdle = e.target.checked;
        rebuildGemAndUI();
      });
    }
  }

  document.getElementById('cutSubPresetSelect').addEventListener('change', (e) => {
    const sp = Geometry.CUT_PRESETS[activeCutId].subPresets[e.target.value];
    if (!sp) return;
    Object.assign(activeCutParams, sp);
    renderCutControls();
    document.getElementById('cutSubPresetSelect').value = e.target.value;
    rebuildGemAndUI();
  });

  document.querySelectorAll('.cut-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cut-card').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeCutId = btn.dataset.cut;
      activeCutParams = Object.assign({}, Geometry.CUT_PRESETS[activeCutId].params);
      renderCutControls();
      rebuildGemAndUI();
    });
  });

  // --- Material Selection & Dispersion Curve Chart ---
  function updateMaterialUI() {
    const matId = renderer.state.primaryMatId;
    const mat = Materials.MATERIALS[matId];
    const metrics = Materials.computeOpticalMetrics(mat, renderer.state.matOverrides);

    document.getElementById('materialSelect').value = matId;
    document.querySelectorAll('.mat-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mat === matId);
    });

    document.getElementById('crystalSystemBadge').textContent = mat.birefringent ? 'Uniaxial Biref' : 'Isotropic';
    document.getElementById('matNoVal').textContent = metrics.nD_o.toFixed(3);
    document.getElementById('matNeVal').textContent = metrics.nD_e.toFixed(3);
    document.getElementById('matDispVal').textContent = metrics.dispersionBG.toFixed(3);
    document.getElementById('matBirefVal').textContent = (metrics.birefringence >= 0 ? '+' : '') + metrics.birefringence.toFixed(3);
    document.getElementById('matCritVal').textContent = `${metrics.criticalAngleDeg.toFixed(1)}°`;
    document.getElementById('matLusterVal').textContent = `${metrics.normalReflectancePct.toFixed(1)}%`;
    document.getElementById('materialNotes').textContent = `${mat.notes} [${mat.citation}]`;

    const tiltDeg = renderer.state.matOverrides.opticAxisTiltDeg !== null
      ? renderer.state.matOverrides.opticAxisTiltDeg
      : mat.opticAxisTiltDeg;
    document.getElementById('sliderOpticTilt').value = tiltDeg;
    document.getElementById('valOpticTilt').textContent = `${Number(tiltDeg).toFixed(1)}°`;

    drawDispersionCurve(mat, metrics);
    refresh2DBench();
    renderer.resetAccumulation();
  }

  function drawDispersionCurve(mat, metrics) {
    const dpr = Math.min(2.0, window.devicePixelRatio || 1.0);
    const w = Math.max(180, Math.floor(dispCanvas.clientWidth * dpr));
    const h = Math.max(80, Math.floor(dispCanvas.clientHeight * dpr));
    if (dispCanvas.width !== w || dispCanvas.height !== h) {
      dispCanvas.width = w;
      dispCanvas.height = h;
    }

    const ctx = dispCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090c13';
    ctx.fillRect(0, 0, w, h);

    const padL = 36 * dpr, padR = 10 * dpr, padT = 12 * dpr, padB = 20 * dpr;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const diamondMetrics = Materials.computeOpticalMetrics(Materials.MATERIALS.diamond);
    let minN = Infinity, maxN = -Infinity;
    for (let lam = 390; lam <= 700; lam += 10) {
      const no = metrics.evalO(lam), ne = metrics.evalE(lam);
      minN = Math.min(minN, no, ne);
      maxN = Math.max(maxN, no, ne);
      if (mat.id !== 'diamond' && Math.abs(no - 2.42) < 0.45) {
        const nd = diamondMetrics.evalO(lam);
        minN = Math.min(minN, nd);
        maxN = Math.max(maxN, nd);
      }
    }
    const span = Math.max(0.06, maxN - minN);
    minN -= span * 0.14;
    maxN += span * 0.16;

    const toX = (lam) => padL + ((lam - 390) / 310) * pw;
    const toY = (n) => padT + (1.0 - (n - minN) / (maxN - minN)) * ph;

    for (let x = 0; x < pw; x += 2) {
      const lam = 390 + (x / pw) * 310;
      ctx.fillStyle = Materials.wavelengthToCSS(lam, 0.85);
      ctx.fillRect(padL + x, padT + ph + 2 * dpr, 2.5, 3 * dpr);
    }

    ctx.strokeStyle = 'rgba(148, 175, 220, 0.10)';
    ctx.fillStyle = 'rgba(154, 168, 194, 0.78)';
    ctx.font = `${Math.round(9.5 * dpr)}px ui-monospace, Consolas, monospace`;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 2; g++) {
      const val = minN + (g / 2) * (maxN - minN);
      const y = toY(val);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
      ctx.fillText(val.toFixed(2), 4 * dpr, y + 3 * dpr);
    }

    if (mat.id !== 'diamond' && diamondMetrics.nD_o >= minN && diamondMetrics.nD_o <= maxN) {
      ctx.beginPath();
      for (let lam = 390; lam <= 700; lam += 5) {
        const x = toX(lam), y = toY(diamondMetrics.evalO(lam));
        if (lam === 390) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.lineWidth = 1.2 * dpr;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (Math.abs(metrics.birefringence) > 1e-4) {
      ctx.beginPath();
      for (let lam = 390; lam <= 700; lam += 4) {
        const x = toX(lam), y = toY(metrics.evalE(lam));
        if (lam === 390) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#c084fc';
      ctx.setLineDash([4 * dpr, 2.5 * dpr]);
      ctx.lineWidth = 1.6 * dpr;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    for (let lam = 390; lam <= 700; lam += 4) {
      const x = toX(lam), y = toY(metrics.evalO(lam));
      if (lam === 390) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0 * dpr;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.fillText('n_o(λ)', padL + 6 * dpr, padT + 10 * dpr);
    if (Math.abs(metrics.birefringence) > 1e-4) {
      ctx.fillStyle = '#c084fc';
      ctx.fillText('n_e(λ)', padL + 48 * dpr, padT + 10 * dpr);
    }
    ctx.fillStyle = 'rgba(154, 168, 194, 0.7)';
    ctx.fillText('400nm', padL, h - 3 * dpr);
    ctx.fillText('550nm', padL + pw * 0.48, h - 3 * dpr);
    ctx.fillText('700nm', padL + pw - 30 * dpr, h - 3 * dpr);
  }

  function refresh2DBench() {
    bench2d.render(activeGem, renderer.state.primaryMatId, renderer.state.matOverrides);
  }
  bench2d.onChange = () => refresh2DBench();

  document.querySelectorAll('.mat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderer.state.primaryMatId = btn.dataset.mat;
      renderer.state.matOverrides.opticAxisTiltDeg = null;
      updateMaterialUI();
    });
  });

  document.getElementById('materialSelect').addEventListener('change', (e) => {
    renderer.state.primaryMatId = e.target.value;
    renderer.state.matOverrides.opticAxisTiltDeg = null;
    updateMaterialUI();
  });

  document.querySelectorAll('#polarModeGroup .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#polarModeGroup .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderer.state.polarMode = parseInt(btn.dataset.polar, 10);
      renderer.resetAccumulation();
    });
  });

  document.getElementById('sliderOpticTilt').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.matOverrides.opticAxisTiltDeg = v;
    document.getElementById('valOpticTilt').textContent = `${v.toFixed(1)}°`;
    renderer.resetAccumulation();
  });

  document.getElementById('sliderDispScale').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.matOverrides.dispersionScale = v;
    document.getElementById('valDispScale').textContent = `${v.toFixed(2)}×`;
    updateMaterialUI();
  });

  document.getElementById('sliderIorOffset').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.matOverrides.iorOffset = v;
    document.getElementById('valIorOffset').textContent = (v >= 0 ? '+' : '') + v.toFixed(3);
    updateMaterialUI();
  });

  // --- View Mode Switching (3D Spectral / AGS ASET / IdealScope / Bounce Heatmap) ---
  function setViewMode(mode) {
    const prevMode = renderer.state.viewMode;
    renderer.state.viewMode = mode;
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.classList.toggle('active', parseInt(tab.dataset.viewmode, 10) === mode);
    });

    const asetCard = document.getElementById('asetHudCard');
    const domeLegend = document.getElementById('asetDomeLegend');
    const barsEl = document.getElementById('asetMetricsBars');
    const scopeTitle = document.getElementById('scopeCardTitle');

    if (mode === 1 || mode === 2) {
      asetCard.classList.remove('hidden');
      scopeTitle.textContent = mode === 1 ? 'AGS ASET Evaluation' : 'Holloway IdealScope';
      domeLegend.style.display = mode === 1 ? 'flex' : 'none';
      barsEl.style.display = mode === 1 ? 'flex' : 'none';

      // Snap to face-up telecentric when entering ASET/IdealScope (unless 3D ASET dome is checked!)
      if (!renderer.rayVis3D.showAsetDome3D && renderer.camera.phi > 0.05) {
        renderer.snapFaceUp(true);
        syncCameraButtons();
      }
    } else {
      asetCard.classList.add('hidden');
      // If returning from ASET ortho face-up back to 3D Spectral view, restore 3D perspective angle!
      if ((prevMode === 1 || prevMode === 2) && renderer.camera.phi < 0.05) {
        renderer.snapThreeQuarterView();
        syncCameraButtons();
      }
    }

    renderer.resetAccumulation();
  }

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => setViewMode(parseInt(tab.dataset.viewmode, 10)));
  });

  document.getElementById('btnSnapAsetFaceUp').addEventListener('click', () => {
    renderer.rayVis3D.showAsetDome3D = false;
    document.getElementById('chkAsetDome3D').checked = false;
    renderer.snapFaceUp(true);
    syncCameraButtons();
  });

  document.getElementById('chkAsetDome3D').addEventListener('change', (e) => {
    renderer.rayVis3D.showAsetDome3D = e.target.checked;
    if (e.target.checked && renderer.camera.phi < 0.15) {
      renderer.camera.phi = 0.85;
      renderer.camera.theta = 0.45;
      renderer.camera.orthoMode = false;
      renderer.camera.distance = 5.6;
      renderer.resetAccumulation();
      syncCameraButtons();
    }
  });

  document.querySelectorAll('#asetBacklightGroup .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#asetBacklightGroup .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderer.state.asetBacklight = parseInt(btn.dataset.backlight, 10);
      renderer.resetAccumulation();
    });
  });

  document.getElementById('chkAsetGlare').addEventListener('change', (e) => {
    renderer.state.asetSurfaceGlare = e.target.checked ? 1 : 0;
    renderer.resetAccumulation();
  });

  // --- 3D Volumetric Laser Ray-Tree Controls ---
  const btn3DLaser = document.getElementById('btn3DLaserToggle');
  const chk3DLaser = document.getElementById('chk3DLaser');

  function set3DLaserEnabled(on) {
    renderer.rayVis3D.enabled = on;
    btn3DLaser.classList.toggle('active', on);
    chk3DLaser.checked = on;
  }

  btn3DLaser.addEventListener('click', () => set3DLaserEnabled(!renderer.rayVis3D.enabled));
  chk3DLaser.addEventListener('change', (e) => set3DLaserEnabled(e.target.checked));

  document.querySelectorAll('#beam3DPatternGroup .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#beam3DPatternGroup .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderer.rayVis3D.beamPattern = btn.dataset.pattern;
      if (!renderer.rayVis3D.enabled) set3DLaserEnabled(true);
    });
  });

  document.getElementById('slider3DBeamX').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.rayVis3D.targetX = v;
    document.getElementById('val3DBeamX').textContent = (v >= 0 ? '+' : '') + v.toFixed(2);
    if (!renderer.rayVis3D.enabled) set3DLaserEnabled(true);
  });

  document.getElementById('slider3DBeamZ').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.rayVis3D.targetZ = v;
    document.getElementById('val3DBeamZ').textContent = (v >= 0 ? '+' : '') + v.toFixed(2);
    if (!renderer.rayVis3D.enabled) set3DLaserEnabled(true);
  });

  function update3DBeamAngles() {
    const t = parseFloat(document.getElementById('slider3DBeamTilt').value);
    const a = parseFloat(document.getElementById('slider3DBeamAzim').value);
    renderer.rayVis3D.incidentTiltDeg = t;
    renderer.rayVis3D.incidentAzimDeg = a;
    document.getElementById('val3DBeamAngles').textContent = `${Math.round(t)}° / ${Math.round(a)}°`;
    if (!renderer.rayVis3D.enabled) set3DLaserEnabled(true);
  }
  document.getElementById('slider3DBeamTilt').addEventListener('input', update3DBeamAngles);
  document.getElementById('slider3DBeamAzim').addEventListener('input', update3DBeamAngles);

  // --- Split-Screen Comparison (Diamond vs Moissanite) ---
  const splitBtn = document.getElementById('btnSplitCompare');
  const splitBanner = document.getElementById('splitBanner');
  const splitHandle = document.getElementById('splitHandle');

  function setSplitMode(enabled) {
    renderer.state.splitEnabled = enabled;
    splitBtn.classList.toggle('active', enabled);
    splitBanner.classList.toggle('hidden', !enabled);
    splitHandle.classList.toggle('hidden', !enabled);
    if (enabled) {
      renderer.state.primaryMatId = document.getElementById('splitLeftMat').value;
      renderer.state.secondaryMatId = document.getElementById('splitRightMat').value;
      updateMaterialUI();
    }
    renderer.resetAccumulation();
  }

  splitBtn.addEventListener('click', () => setSplitMode(!renderer.state.splitEnabled));

  document.getElementById('splitLeftMat').addEventListener('change', (e) => {
    renderer.state.primaryMatId = e.target.value;
    updateMaterialUI();
  });
  document.getElementById('splitRightMat').addEventListener('change', (e) => {
    renderer.state.secondaryMatId = e.target.value;
    renderer.resetAccumulation();
  });

  let draggingSplit = false;
  splitHandle.addEventListener('pointerdown', (e) => {
    draggingSplit = true;
    splitHandle.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });
  splitHandle.addEventListener('pointermove', (e) => {
    if (!draggingSplit) return;
    const rect = document.getElementById('viewportWrap').getBoundingClientRect();
    const x = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
    renderer.state.splitX = x;
    splitHandle.style.left = `${(x * 100).toFixed(2)}%`;
    renderer.resetAccumulation();
  });
  splitHandle.addEventListener('pointerup', () => { draggingSplit = false; });

  // --- 3D Camera Orbit / Zoom + Shift+Drag 3D Laser Aiming ---
  let orbiting = false;
  let aimingLaser = false;
  let lastPtrX = 0, lastPtrY = 0;

  function aim3DLaserAtPointer(clientX, clientY) {
    const ray = renderer.screenToWorldRay(clientX, clientY);
    const hitPt = renderer.rayVis3D.pickGemPoint(activeGem, renderer.gemRotMatrix, renderer.gemRotInvMatrix, ray.ro, ray.rd);
    if (hitPt) {
      renderer.rayVis3D.targetX = Math.max(-0.98, Math.min(0.98, hitPt[0]));
      renderer.rayVis3D.targetZ = Math.max(-0.98, Math.min(0.98, hitPt[2]));
      document.getElementById('slider3DBeamX').value = renderer.rayVis3D.targetX;
      document.getElementById('slider3DBeamZ').value = renderer.rayVis3D.targetZ;
      document.getElementById('val3DBeamX').textContent = (renderer.rayVis3D.targetX >= 0 ? '+' : '') + renderer.rayVis3D.targetX.toFixed(2);
      document.getElementById('val3DBeamZ').textContent = (renderer.rayVis3D.targetZ >= 0 ? '+' : '') + renderer.rayVis3D.targetZ.toFixed(2);
      if (!renderer.rayVis3D.enabled) set3DLaserEnabled(true);
    }
  }

  glCanvas.addEventListener('pointerdown', (e) => {
    if (e.shiftKey) {
      aimingLaser = true;
      glCanvas.setPointerCapture(e.pointerId);
      aim3DLaserAtPointer(e.clientX, e.clientY);
      return;
    }
    orbiting = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    glCanvas.setPointerCapture(e.pointerId);
  });

  glCanvas.addEventListener('pointermove', (e) => {
    if (aimingLaser) {
      aim3DLaserAtPointer(e.clientX, e.clientY);
      return;
    }
    if (!orbiting) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;

    renderer.camera.theta -= dx * 0.0075;
    const maxPhi = (renderer.state.viewMode === 0 && renderer.state.showStage) ? Math.PI * 0.495 : Math.PI - 0.01;
    renderer.camera.phi = Math.max(0.0001, Math.min(maxPhi, renderer.camera.phi - dy * 0.0075));
    renderer.resetAccumulation();
    syncCameraButtons();
  });

  glCanvas.addEventListener('pointerup', () => { orbiting = false; aimingLaser = false; });
  glCanvas.addEventListener('pointercancel', () => { orbiting = false; aimingLaser = false; });

  glCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * 0.001);
    if (renderer.camera.orthoMode) {
      renderer.camera.orthoScale = Math.max(0.45, Math.min(3.5, renderer.camera.orthoScale * factor));
    } else {
      renderer.camera.distance = Math.max(1.8, Math.min(10.0, renderer.camera.distance * factor));
    }
    renderer.resetAccumulation();
  }, { passive: false });

  function syncCameraButtons() {
    const phiDeg = renderer.camera.phi * (180 / Math.PI);
    document.getElementById('btnCamFaceUp').classList.toggle('active', phiDeg < 1.2);
    document.getElementById('btnCamLoupe').classList.toggle('active', phiDeg >= 25 && phiDeg <= 72);
    document.getElementById('btnCamProfile').classList.toggle('active', phiDeg > 82);
    document.getElementById('btnStageToggle').classList.toggle('active', renderer.state.showStage);
    document.getElementById('btnOrthoToggle').classList.toggle('active', renderer.camera.orthoMode);
    document.getElementById('btnWireframe').classList.toggle('active', renderer.state.showWireframe);
    document.getElementById('btnInvertGem').classList.toggle('active', renderer.state.inverted);
    document.getElementById('btnScintillate').classList.toggle('active', renderer.state.autoScintillate);
  }

  document.getElementById('btnCamFaceUp').addEventListener('click', () => {
    renderer.snapFaceUp(renderer.state.viewMode === 1 || renderer.state.viewMode === 2);
    syncCameraButtons();
  });
  document.getElementById('btnCamLoupe').addEventListener('click', () => {
    renderer.snapThreeQuarterView();
    syncCameraButtons();
  });
  document.getElementById('btnCamProfile').addEventListener('click', () => {
    renderer.snapProfileView();
    syncCameraButtons();
  });
  document.getElementById('btnStageToggle').addEventListener('click', () => {
    renderer.state.showStage = !renderer.state.showStage;
    renderer.resetAccumulation();
    syncCameraButtons();
  });
  document.getElementById('btnOrthoToggle').addEventListener('click', () => {
    renderer.camera.orthoMode = !renderer.camera.orthoMode;
    renderer.resetAccumulation();
    syncCameraButtons();
  });
  document.getElementById('btnWireframe').addEventListener('click', () => {
    renderer.state.showWireframe = !renderer.state.showWireframe;
    syncCameraButtons();
  });
  document.getElementById('btnInvertGem').addEventListener('click', () => {
    renderer.setInverted(!renderer.state.inverted);
    syncCameraButtons();
  });
  document.getElementById('btnScintillate').addEventListener('click', () => {
    renderer.state.autoScintillate = !renderer.state.autoScintillate;
    if (!renderer.state.autoScintillate) renderer.resetAccumulation();
    syncCameraButtons();
  });

  // --- Right Sidebar: 2D Slice & Studio Lighting Controls ---
  document.querySelectorAll('#benchBeamModeGroup .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#benchBeamModeGroup .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      bench2d.beamMode = btn.dataset.beammode;
      refresh2DBench();
    });
  });

  document.getElementById('sliderBeamAngle').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    bench2d.beamAngleDeg = v;
    document.getElementById('valBeamAngle').textContent = `${v.toFixed(1)}°`;
    refresh2DBench();
  });

  document.getElementById('sliderBenchAzimuth').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    bench2d.azimuthDeg = v;
    document.getElementById('valBenchAzimuth').textContent = `${v.toFixed(1)}°`;
    refresh2DBench();
  });

  const envPresetSelect = document.getElementById('envPresetSelect');
  const chkTopPointSource = document.getElementById('chkTopPointSource');
  let prevEnvPreset = 0;

  envPresetSelect.addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    renderer.state.envPreset = val;
    if (val === 4) {
      chkTopPointSource.checked = true;
    } else {
      prevEnvPreset = val;
      chkTopPointSource.checked = false;
    }
    renderer.resetAccumulation();
  });

  chkTopPointSource.addEventListener('change', (e) => {
    if (e.target.checked) {
      if (renderer.state.envPreset !== 4) prevEnvPreset = renderer.state.envPreset;
      renderer.state.envPreset = 4;
      envPresetSelect.value = '4';
    } else {
      renderer.state.envPreset = prevEnvPreset;
      envPresetSelect.value = String(prevEnvPreset);
    }
    renderer.resetAccumulation();
  });

  document.getElementById('sliderEnvRot').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.envRotationDeg = v;
    document.getElementById('valEnvRot').textContent = `${Math.round(v)}°`;
    renderer.resetAccumulation();
  });

  document.getElementById('sliderFireBoost').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.fireBoost = v;
    document.getElementById('valFireBoost').textContent = `${v.toFixed(2)}×`;
    renderer.resetAccumulation();
  });

  document.getElementById('sliderExposure').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    renderer.state.exposure = v;
    document.getElementById('valExposure').textContent = v.toFixed(2);
  });

  document.getElementById('sliderMaxBounces').addEventListener('input', (e) => {
    const v = parseInt(e.target.value, 10);
    renderer.state.maxBounces = v;
    document.getElementById('valMaxBounces').textContent = String(v);
    renderer.resetAccumulation();
  });

  // --- Pin Target SPP (Samples Per Pixel) ---
  const chkPinSpp = document.getElementById('chkPinSpp');
  const sliderTargetSpp = document.getElementById('sliderTargetSpp');
  const inputTargetSpp = document.getElementById('inputTargetSpp');
  const targetSppRow = document.getElementById('targetSppRow');

  function applySppSetting(value, forcePin) {
    const clamped = Math.max(1, Math.min(2048, parseInt(value, 10) || 1));
    sliderTargetSpp.value = clamped;
    inputTargetSpp.value = clamped;
    if (forcePin !== undefined) {
      chkPinSpp.checked = Boolean(forcePin);
    }
    const pinned = chkPinSpp.checked;
    renderer.state.sppPinned = pinned;
    renderer.state.maxSpp = pinned ? clamped : 2048;
    targetSppRow.style.opacity = pinned ? '1' : '0.55';
    if (pinned && renderer.frameIndex > clamped) {
      renderer.resetAccumulation();
    }
  }

  chkPinSpp.addEventListener('change', () => applySppSetting(inputTargetSpp.value));
  sliderTargetSpp.addEventListener('input', (e) => applySppSetting(e.target.value, true));
  inputTargetSpp.addEventListener('input', (e) => applySppSetting(e.target.value, true));
  inputTargetSpp.addEventListener('change', (e) => applySppSetting(e.target.value, true));

  document.getElementById('chkFrostedGirdle').addEventListener('change', (e) => {
    renderer.state.frostedGirdle = e.target.checked;
    renderer.resetAccumulation();
  });

  document.getElementById('btnExportPng').addEventListener('click', () => {
    const link = document.createElement('a');
    const modeNames = ['3d-spectral', 'aset', 'idealscope', 'bouncemap'];
    link.download = `webmoissy-${activeCutId}-${renderer.state.primaryMatId}-${modeNames[renderer.state.viewMode]}.png`;
    link.href = glCanvas.toDataURL('image/png');
    link.click();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.key === '1') setViewMode(0);
    else if (e.key === '2') setViewMode(1);
    else if (e.key === '3') setViewMode(2);
    else if (e.key === '4') setViewMode(3);
    else if (e.key === 'r' || e.key === 'R') set3DLaserEnabled(!renderer.rayVis3D.enabled);
    else if (e.key === 'c' || e.key === 'C') setSplitMode(!renderer.state.splitEnabled);
    else if (e.key === 'i' || e.key === 'I') document.getElementById('btnInvertGem').click();
    else if (e.key === 'w' || e.key === 'W') document.getElementById('btnWireframe').click();
  });

  window.addEventListener('resize', () => {
    updateMaterialUI();
    renderer.resetAccumulation();
  });

  renderCutControls();
  rebuildGemAndUI();
  updateMaterialUI();
  syncCameraButtons();

  let lastTime = performance.now();
  let fpsAccum = 0, fpsFrames = 0, displayedFps = 60;

  function animate(now) {
    const dt = Math.min(0.1, (now - lastTime) * 0.001);
    lastTime = now;

    renderer.renderFrame(dt);

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.4) {
      displayedFps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    const spp = renderer.frameIndex;
    const sppLabel = renderer.state.sppPinned
      ? `SPP: ${spp} / ${renderer.state.maxSpp}`
      : `SPP: ${spp}`;
    document.getElementById('hudSpp').textContent = renderer.shaderError
      ? 'Shader Error'
      : (!renderer.programsReady ? 'Compiling…' : sppLabel);
    document.getElementById('hudFps').textContent = `${displayedFps} FPS`;
    const tiltDeg = renderer.camera.phi * (180 / Math.PI);
    document.getElementById('hudTilt').textContent = `3D Orbit: ${tiltDeg < 0.2 ? '0.0' : tiltDeg.toFixed(1)}°`;
    const convTarget = renderer.state.sppPinned ? renderer.state.maxSpp : 128;
    document.getElementById('convergenceDot').classList.toggle('converged', spp >= convTarget);

    if (renderer.state.viewMode === 1 && renderer.lastAsetMetrics.valid) {
      const m = renderer.lastAsetMetrics;
      document.getElementById('barAsetRed').style.width = `${m.red.toFixed(1)}%`;
      document.getElementById('pctAsetRed').textContent = `${m.red.toFixed(1)}%`;
      document.getElementById('barAsetBlue').style.width = `${m.blue.toFixed(1)}%`;
      document.getElementById('pctAsetBlue').textContent = `${m.blue.toFixed(1)}%`;
      document.getElementById('barAsetGreen').style.width = `${m.green.toFixed(1)}%`;
      document.getElementById('pctAsetGreen').textContent = `${m.green.toFixed(1)}%`;
      document.getElementById('barAsetLeak').style.width = `${m.leakage.toFixed(1)}%`;
      document.getElementById('pctAsetLeak').textContent = `${m.leakage.toFixed(1)}%`;
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
