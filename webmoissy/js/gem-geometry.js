/**
 * WebMoissy — Parametric Convex & Quadratic Gemstone Geometry Engine
 *
 * Generates exact Half-Space CSG plane definitions (n · p <= d), analytical quadratic
 * surfaces (Cylindrical Girdle & Exact Optical Sphere), AND 3D facet wireframes for:
 *   1. Round Brilliant (57/58 facets — AGS Ideal / Tolkowsky / Custom)
 *   2. Asscher Cut (Square Octagonal Step Cut — Royal / Vintage Windmill)
 *   3. Emerald Cut (Rectangular Octagonal Step Cut — Classic Hall-of-Mirrors)
 *   4. Cube Cut (Optical Dielectric Cube / Beveled Prism / Cuboctahedron)
 *   5. Sphere Cut (Exact Analytical Optical Sphere / Plano-Convex Dome / Lens)
 */
(function (global) {
  'use strict';

  const DEG = Math.PI / 180.0;

  const ROLE = {
    TABLE: 0,
    CROWN_MAIN: 1,
    CROWN_STAR: 2,
    CROWN_UPPER: 3,
    GIRDLE: 4,
    PAVILION_MAIN: 5,
    PAVILION_LOWER: 6,
    CULET: 7,
    SPHERE: 8
  };

  const CUT_PRESETS = {
    brilliant: {
      id: 'brilliant',
      name: 'Round Brilliant (AGS Ideal)',
      shortName: 'Brilliant',
      description: '57-facet 8-fold Hearts & Arrows cut (Tolkowsky / AGS 000 Ideal). Maximizes total internal reflection, scintillation arrows, and spectral fire.',
      stoneWidthMm: 6.5,
      params: {
        tablePct: 56.0,
        crownAngleDeg: 34.5,
        pavilionAngleDeg: 40.75,
        starLengthPct: 52.0,
        lowerHalfPct: 77.0,
        girdlePct: 1.8,
        culetPct: 0.0,
        brutedGirdle: true
      },
      subPresets: {
        ags_ideal: { label: 'AGS Ideal (H&A)', tablePct: 56.0, crownAngleDeg: 34.5, pavilionAngleDeg: 40.75, starLengthPct: 52.0, lowerHalfPct: 77.0, girdlePct: 1.8, culetPct: 0.0 },
        tolkowsky: { label: 'Tolkowsky 1919', tablePct: 53.0, crownAngleDeg: 34.5, pavilionAngleDeg: 40.75, starLengthPct: 50.0, lowerHalfPct: 75.0, girdlePct: 1.5, culetPct: 0.0 },
        moissy_charles: { label: 'Moissanite High-Fire', tablePct: 57.5, crownAngleDeg: 33.5, pavilionAngleDeg: 40.4, starLengthPct: 53.0, lowerHalfPct: 78.0, girdlePct: 1.8, culetPct: 0.0 },
        shallow_fisheye: { label: 'Shallow (Fish-Eye Leak)', tablePct: 62.0, crownAngleDeg: 30.0, pavilionAngleDeg: 37.5, starLengthPct: 50.0, lowerHalfPct: 75.0, girdlePct: 2.0, culetPct: 0.0 },
        deep_nailhead: { label: 'Deep (Nailhead Leak)', tablePct: 55.0, crownAngleDeg: 36.5, pavilionAngleDeg: 44.8, starLengthPct: 50.0, lowerHalfPct: 75.0, girdlePct: 2.2, culetPct: 0.0 }
      }
    },

    asscher: {
      id: 'asscher',
      name: 'Asscher Cut (Royal Octagon)',
      shortName: 'Asscher',
      description: 'Square octagonal step cut (L/W = 1.00) with wide cropped 45° corners, high vintage 3-tier crown, smaller table, and deep windmill pavilion.',
      stoneWidthMm: 6.0,
      params: {
        lwRatio: 1.00,
        cornerCropPct: 28.0,
        tablePct: 55.0,
        crownAngle1Deg: 42.5,
        crownAngle2Deg: 33.0,
        crownAngle3Deg: 22.0,
        pavAngle1Deg: 51.5,
        pavAngle2Deg: 44.2,
        pavAngle3Deg: 40.2,
        girdlePct: 2.0,
        culetPct: 0.0
      },
      subPresets: {
        royal_ideal: { label: 'Royal Asscher Ideal', lwRatio: 1.00, cornerCropPct: 28.0, tablePct: 55.0, crownAngle1Deg: 42.5, crownAngle2Deg: 33.0, crownAngle3Deg: 22.0, pavAngle1Deg: 51.5, pavAngle2Deg: 44.2, pavAngle3Deg: 40.2, girdlePct: 2.0 },
        vintage_1902: { label: 'Vintage 1902 High-Crown', lwRatio: 1.00, cornerCropPct: 31.0, tablePct: 51.0, crownAngle1Deg: 45.0, crownAngle2Deg: 35.0, crownAngle3Deg: 24.5, pavAngle1Deg: 52.5, pavAngle2Deg: 45.0, pavAngle3Deg: 40.6, girdlePct: 2.0 },
        modern_open: { label: 'Modern Open Asscher', lwRatio: 1.02, cornerCropPct: 25.0, tablePct: 59.0, crownAngle1Deg: 40.0, crownAngle2Deg: 31.0, crownAngle3Deg: 20.0, pavAngle1Deg: 50.0, pavAngle2Deg: 43.5, pavAngle3Deg: 39.8, girdlePct: 1.8 }
      }
    },

    emerald: {
      id: 'emerald',
      name: 'Emerald Cut (Classic Step)',
      shortName: 'Emerald',
      description: 'Architectural rectangular octagonal step cut (L/W = 1.40) with broad open table, parallel 3-tier steps, and linear keel culet.',
      stoneWidthMm: 5.8,
      params: {
        lwRatio: 1.40,
        cornerCropPct: 24.0,
        tablePct: 63.0,
        crownAngle1Deg: 40.0,
        crownAngle2Deg: 30.0,
        crownAngle3Deg: 19.0,
        pavAngle1Deg: 49.5,
        pavAngle2Deg: 43.2,
        pavAngle3Deg: 39.6,
        girdlePct: 2.0,
        culetPct: 0.0
      },
      subPresets: {
        gia_classic: { label: 'Classic 1.40 Emerald', lwRatio: 1.40, cornerCropPct: 24.0, tablePct: 63.0, crownAngle1Deg: 40.0, crownAngle2Deg: 30.0, crownAngle3Deg: 19.0, pavAngle1Deg: 49.5, pavAngle2Deg: 43.2, pavAngle3Deg: 39.6, girdlePct: 2.0 },
        sleek_elongated: { label: 'Elongated 1.52 Step', lwRatio: 1.52, cornerCropPct: 22.0, tablePct: 65.0, crownAngle1Deg: 39.0, crownAngle2Deg: 29.0, crownAngle3Deg: 18.5, pavAngle1Deg: 49.0, pavAngle2Deg: 43.0, pavAngle3Deg: 39.5, girdlePct: 1.9 },
        compact_130: { label: 'Compact 1.30 Step', lwRatio: 1.30, cornerCropPct: 26.0, tablePct: 61.0, crownAngle1Deg: 41.0, crownAngle2Deg: 31.0, crownAngle3Deg: 20.0, pavAngle1Deg: 50.5, pavAngle2Deg: 43.8, pavAngle3Deg: 40.0, girdlePct: 2.0 }
      }
    },

    cube: {
      id: 'cube',
      name: 'Optical Cube & Beveled Prism',
      shortName: 'Cube',
      description: 'Orthogonal hexahedral crystal block with optional 45° edge chamfers and <111> octahedral corner facets. Ideal for observing Snell lateral shift, 90° prism dispersion, and corner retroreflection.',
      stoneWidthMm: 6.0,
      params: {
        lwRatio: 1.00,        // Z / X ratio
        heightRatio: 1.00,    // Y / X ratio
        edgeBevelPct: 8.0,    // 0% = pure 6-face cube, >0% = 12 chamfered dispersive prism edges
        cornerTruncPct: 0.0   // >0% = 8 octahedral <111> corners (cuboctahedron habit)
      },
      subPresets: {
        beveled_cube: { label: 'Chamfered Optical Cube (18-Facet)', lwRatio: 1.00, heightRatio: 1.00, edgeBevelPct: 8.0, cornerTruncPct: 0.0 },
        pure_cube: { label: 'Pure 6-Face Dielectric Cube', lwRatio: 1.00, heightRatio: 1.00, edgeBevelPct: 0.0, cornerTruncPct: 0.0 },
        cuboctahedron: { label: 'Crystal Cuboctahedron (<100>+<111>)', lwRatio: 1.00, heightRatio: 1.00, edgeBevelPct: 0.0, cornerTruncPct: 45.0 },
        full_26_prism: { label: '26-Facet Rhombicuboctahedron', lwRatio: 1.00, heightRatio: 1.00, edgeBevelPct: 18.0, cornerTruncPct: 26.0 },
        optical_slab: { label: 'Rectangular Optical Block', lwRatio: 1.45, heightRatio: 0.65, edgeBevelPct: 4.0, cornerTruncPct: 0.0 }
      }
    },

    sphere: {
      id: 'sphere',
      name: 'Analytical Optical Sphere',
      shortName: 'Sphere',
      description: 'Exact mathematical quadratic sphere (zero polygon approximation). Demonstrates spherical caustic focusing, Descartes rainbow dispersion, and plano-convex cabochon optics.',
      stoneWidthMm: 7.0,
      params: {
        sphereRadius: 0.92,
        topSlicePct: 0.0,     // 0% = uncut full sphere; >0% = flat top window
        bottomSlicePct: 0.0   // 0% = uncut full sphere; 50% = plano-convex hemisphere lens
      },
      subPresets: {
        pure_sphere: { label: 'Pure Uncut Optical Sphere', sphereRadius: 0.92, topSlicePct: 0.0, bottomSlicePct: 0.0 },
        plano_convex: { label: 'Plano-Convex Hemisphere Lens', sphereRadius: 0.96, topSlicePct: 0.0, bottomSlicePct: 48.0 },
        high_cabochon: { label: 'High-Dome Cabochon', sphereRadius: 0.95, topSlicePct: 0.0, bottomSlicePct: 32.0 },
        windowed_orb: { label: 'Table-Windowed Crystal Orb', sphereRadius: 0.92, topSlicePct: 16.0, bottomSlicePct: 16.0 }
      }
    }
  };

  function v3(x, y, z) { return [x, y, z]; }
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function norm3(a) {
    const len = Math.hypot(a[0], a[1], a[2]) || 1.0;
    return [a[0] / len, a[1] / len, a[2] / len];
  }

  function planeFrom3Points(p0, p1, p2, role) {
    let n = norm3(cross3(sub3(p1, p0), sub3(p2, p0)));
    let d = dot3(n, p0);
    if (d < 0) {
      n = [-n[0], -n[1], -n[2]];
      d = -d;
    }
    return { n, d, role };
  }

  function buildRoundBrilliant(rawParams) {
    const p = Object.assign({}, CUT_PRESETS.brilliant.params, rawParams || {});
    const R = 1.0;
    const tableRatio = Math.max(0.40, Math.min(0.72, p.tablePct / 100.0));
    const betaC = Math.max(18.0, Math.min(45.0, p.crownAngleDeg)) * DEG;
    const alphaP = Math.max(30.0, Math.min(52.0, p.pavilionAngleDeg)) * DEG;
    const starRatio = Math.max(0.35, Math.min(0.70, p.starLengthPct / 100.0));
    const lowerRatio = Math.max(0.55, Math.min(0.90, p.lowerHalfPct / 100.0));
    const girdleMinThick = Math.max(0.004, (p.girdlePct / 100.0) * 2.0 * R);
    const culetRatio = Math.max(0.0, Math.min(0.15, p.culetPct / 100.0));

    const planes = [];
    const cos225 = Math.cos(Math.PI / 8.0);
    const cos1125 = Math.cos(Math.PI / 16.0);

    const rt = tableRatio * R;
    const minRs = (rt / cos225) + 0.015;
    const rs = Math.max(minRs, rt + starRatio * (R - rt));

    const hCrownRef = (R - rt) * Math.tan(betaC);
    const ysRef = (R - rs * cos225) * Math.tan(betaC);
    const rStarProjOn1125 = rs * cos1125;
    const tanUG = ysRef / Math.max(0.05, R * cos1125 - rStarProjOn1125);
    const crownHillLift = p.brutedGirdle ? R * (1.0 - cos1125) * tanUG : 0.0;

    const rLower = (1.0 - lowerRatio) * R;
    const hPavRef = R * Math.tan(alphaP);
    const yLowerRef = -hPavRef + rLower * cos225 * Math.tan(alphaP);
    const rLowerProjOn1125 = rLower * cos1125;
    const tanLG = Math.abs(yLowerRef) / Math.max(0.05, R * cos1125 - rLowerProjOn1125);
    const pavHillDrop = p.brutedGirdle ? R * (1.0 - cos1125) * tanLG : 0.0;

    const yGirdleTop = 0.5 * girdleMinThick + crownHillLift;
    const yGirdleBot = -0.5 * girdleMinThick - pavHillDrop;

    const yTable = yGirdleTop + hCrownRef;
    const yStarApex = yGirdleTop + ysRef;
    const yCuletApex = yGirdleBot - hPavRef;
    const yLowerApex = yCuletApex + rLower * cos225 * Math.tan(alphaP);

    planes.push({ n: [0, 1, 0], d: yTable, role: ROLE.TABLE });

    for (let k = 0; k < 8; k++) {
      const phi = k * (Math.PI / 4.0);
      planes.push({
        n: [Math.sin(betaC) * Math.cos(phi), Math.cos(betaC), Math.sin(betaC) * Math.sin(phi)],
        d: R * Math.sin(betaC) + yGirdleTop * Math.cos(betaC),
        role: ROLE.CROWN_MAIN
      });
    }

    for (let k = 0; k < 8; k++) {
      const phi0 = k * (Math.PI / 4.0);
      const phi1 = (k + 1) * (Math.PI / 4.0);
      const psi = (k + 0.5) * (Math.PI / 4.0);

      const vT0 = v3(rt * Math.cos(phi0), yTable, rt * Math.sin(phi0));
      const vT1 = v3(rt * Math.cos(phi1), yTable, rt * Math.sin(phi1));
      const vS = v3(rs * Math.cos(psi), yStarApex, rs * Math.sin(psi));
      planes.push(planeFrom3Points(vT0, vS, vT1, ROLE.CROWN_STAR));

      const vG0 = v3(R * Math.cos(phi0), yGirdleTop, R * Math.sin(phi0));
      const vGMid = v3(R * Math.cos(psi), yGirdleTop, R * Math.sin(psi));
      const vG1 = v3(R * Math.cos(phi1), yGirdleTop, R * Math.sin(phi1));
      planes.push(planeFrom3Points(vG0, vGMid, vS, ROLE.CROWN_UPPER));
      planes.push(planeFrom3Points(vGMid, vG1, vS, ROLE.CROWN_UPPER));
    }

    for (let k = 0; k < 8; k++) {
      const phi = k * (Math.PI / 4.0);
      planes.push({
        n: [Math.sin(alphaP) * Math.cos(phi), -Math.cos(alphaP), Math.sin(alphaP) * Math.sin(phi)],
        d: R * Math.sin(alphaP) - yGirdleBot * Math.cos(alphaP),
        role: ROLE.PAVILION_MAIN
      });
    }

    for (let k = 0; k < 8; k++) {
      const phi0 = k * (Math.PI / 4.0);
      const phi1 = (k + 1) * (Math.PI / 4.0);
      const psi = (k + 0.5) * (Math.PI / 4.0);

      const vGP0 = v3(R * Math.cos(phi0), yGirdleBot, R * Math.sin(phi0));
      const vGPMid = v3(R * Math.cos(psi), yGirdleBot, R * Math.sin(psi));
      const vGP1 = v3(R * Math.cos(phi1), yGirdleBot, R * Math.sin(phi1));
      const vL = v3(rLower * Math.cos(psi), yLowerApex, rLower * Math.sin(psi));
      planes.push(planeFrom3Points(vGP0, vL, vGPMid, ROLE.PAVILION_LOWER));
      planes.push(planeFrom3Points(vGPMid, vL, vGP1, ROLE.PAVILION_LOWER));
    }

    let yBottom = yCuletApex;
    if (culetRatio > 0.001) {
      const yCuletPlane = yCuletApex + culetRatio * R * Math.tan(alphaP);
      planes.push({ n: [0, -1, 0], d: -yCuletPlane, role: ROLE.CULET });
      yBottom = yCuletPlane;
    }

    const useCylinder = Boolean(p.brutedGirdle);
    if (!useCylinder) {
      const numG = 32;
      for (let g = 0; g < numG; g++) {
        const ang = (g + 0.5) * (2.0 * Math.PI / numG);
        planes.push({
          n: [Math.cos(ang), 0.0, Math.sin(ang)],
          d: R * Math.cos(Math.PI / numG),
          role: ROLE.GIRDLE
        });
      }
    }

    const yCenter = 0.5 * (yTable + yBottom);
    shiftPlanesY(planes, -yCenter);

    const totalHeight = yTable - yBottom;
    const crownHeightPct = ((yTable - yGirdleTop + crownHillLift) / (2.0 * R)) * 100.0;
    const pavDepthPct = ((Math.abs(yBottom - yGirdleBot) - pavHillDrop) / (2.0 * R)) * 100.0;
    const totalDepthPct = (totalHeight / (2.0 * R)) * 100.0;

    return {
      cutId: 'brilliant',
      planes,
      useCylinder,
      cylRadius: R,
      useSphere: false,
      sphereRadius: 0.0,
      stoneWidthMm: CUT_PRESETS.brilliant.stoneWidthMm,
      facetCount: 57,
      bounds: {
        halfW: R,
        halfL: R,
        minY: yBottom - yCenter,
        maxY: yTable - yCenter,
        totalHeight
      },
      metrics: {
        tablePct: p.tablePct,
        totalDepthPct,
        crownHeightPct,
        pavDepthPct,
        lwRatio: 1.00
      }
    };
  }

  function buildOctagonalStepCut(cutId, rawParams) {
    const preset = CUT_PRESETS[cutId];
    const p = Object.assign({}, preset.params, rawParams || {});

    const W = 1.0;
    const lwRatio = Math.max(1.0, Math.min(1.8, p.lwRatio));
    const L = W * lwRatio;
    const cropFrac = Math.max(0.10, Math.min(0.45, p.cornerCropPct / 100.0));
    const cropDist = cropFrac * W;
    const tableRatio = Math.max(0.42, Math.min(0.76, p.tablePct / 100.0));
    const girdleThick = Math.max(0.006, (p.girdlePct / 100.0) * 2.0 * W);
    const culetRatio = Math.max(0.0, Math.min(0.15, (p.culetPct || 0.0) / 100.0));

    const c1 = Math.max(22.0, Math.min(54.0, p.crownAngle1Deg));
    const c2 = Math.max(14.0, Math.min(c1 - 2.0, p.crownAngle2Deg));
    const c3 = Math.max(6.0, Math.min(c2 - 2.0, p.crownAngle3Deg));

    const p1 = Math.max(38.0, Math.min(62.0, p.pavAngle1Deg));
    const p2 = Math.max(34.0, Math.min(p1 - 1.5, p.pavAngle2Deg));
    const p3 = Math.max(30.0, Math.min(p2 - 1.5, p.pavAngle3Deg));

    const S2 = Math.SQRT1_2;
    const pDiag0 = (W + L - cropDist * 1.45) * S2;
    const dirs2D = [
      { ux:  1,  uz:  0,  p0: W },
      { ux: -1,  uz:  0,  p0: W },
      { ux:  0,  uz:  1,  p0: L },
      { ux:  0,  uz: -1,  p0: L },
      { ux:  S2, uz:  S2, p0: pDiag0 },
      { ux: -S2, uz:  S2, p0: pDiag0 },
      { ux:  S2, uz: -S2, p0: pDiag0 },
      { ux: -S2, uz: -S2, p0: pDiag0 }
    ];

    const planes = [];
    const yGirdleTop = 0.5 * girdleThick;
    const yGirdleBot = -0.5 * girdleThick;

    for (let j = 0; j < 8; j++) {
      planes.push({ n: [dirs2D[j].ux, 0.0, dirs2D[j].uz], d: dirs2D[j].p0, role: ROLE.GIRDLE });
    }

    const uTable = (1.0 - tableRatio) * W;
    const uCrownSteps = [0.0, uTable * 0.34, uTable * 0.68, uTable];
    const crownAngles = [c1 * DEG, c2 * DEG, c3 * DEG];

    let yCurrCrown = yGirdleTop;
    for (let tier = 0; tier < 3; tier++) {
      const du = uCrownSteps[tier + 1] - uCrownSteps[tier];
      const theta = crownAngles[tier];
      const sinT = Math.sin(theta), cosT = Math.cos(theta);
      const uStart = uCrownSteps[tier];
      const role = tier === 0 ? ROLE.CROWN_UPPER : (tier === 1 ? ROLE.CROWN_MAIN : ROLE.CROWN_STAR);
      for (let j = 0; j < 8; j++) {
        const pStart = dirs2D[j].p0 - uStart;
        planes.push({
          n: [dirs2D[j].ux * sinT, cosT, dirs2D[j].uz * sinT],
          d: pStart * sinT + yCurrCrown * cosT,
          role
        });
      }
      yCurrCrown += du * Math.tan(theta);
    }

    const yTable = yCurrCrown;
    planes.push({ n: [0, 1, 0], d: yTable, role: ROLE.TABLE });

    const uPavSteps = cutId === 'asscher'
      ? [0.0, 0.28 * W, 0.62 * W, 1.00 * W]
      : [0.0, 0.30 * W, 0.64 * W, 1.00 * W];
    const pavAngles = [p1 * DEG, p2 * DEG, p3 * DEG];

    let yCurrPav = yGirdleBot;
    for (let tier = 0; tier < 3; tier++) {
      const du = uPavSteps[tier + 1] - uPavSteps[tier];
      const alpha = pavAngles[tier];
      const sinA = Math.sin(alpha), cosA = Math.cos(alpha);
      const uStart = uPavSteps[tier];
      const role = tier === 2 ? ROLE.PAVILION_MAIN : ROLE.PAVILION_LOWER;
      for (let j = 0; j < 8; j++) {
        const pStart = dirs2D[j].p0 - uStart;
        planes.push({
          n: [dirs2D[j].ux * sinA, -cosA, dirs2D[j].uz * sinA],
          d: pStart * sinA - yCurrPav * cosA,
          role
        });
      }
      yCurrPav -= du * Math.tan(alpha);
    }

    let yBottom = yCurrPav;
    if (culetRatio > 0.001) {
      const yCuletPlane = yCurrPav + culetRatio * W * Math.tan(pavAngles[2]);
      planes.push({ n: [0, -1, 0], d: -yCuletPlane, role: ROLE.CULET });
      yBottom = yCuletPlane;
    }

    const scaleFactor = 1.0 / Math.max(W, L * 0.82);
    for (let i = 0; i < planes.length; i++) planes[i].d *= scaleFactor;

    const yTableS = yTable * scaleFactor;
    const yBottomS = yBottom * scaleFactor;
    const yCenter = 0.5 * (yTableS + yBottomS);
    shiftPlanesY(planes, -yCenter);

    const totalHeightRaw = yTable - yBottom;
    const crownHeightPct = ((yTable - yGirdleTop) / (2.0 * W)) * 100.0;
    const pavDepthPct = ((yGirdleBot - yBottom) / (2.0 * W)) * 100.0;
    const totalDepthPct = (totalHeightRaw / (2.0 * W)) * 100.0;

    return {
      cutId,
      planes,
      useCylinder: false,
      cylRadius: 0.0,
      useSphere: false,
      sphereRadius: 0.0,
      stoneWidthMm: preset.stoneWidthMm,
      facetCount: 0,
      bounds: {
        halfW: W * scaleFactor,
        halfL: L * scaleFactor,
        minY: yBottomS - yCenter,
        maxY: yTableS - yCenter,
        totalHeight: (yTableS - yBottomS)
      },
      metrics: {
        tablePct: p.tablePct,
        totalDepthPct,
        crownHeightPct,
        pavDepthPct,
        lwRatio
      }
    };
  }

  /**
   * Build Optical Cube / Beveled Prism / Cuboctahedron
   */
  function buildCubeCut(rawParams) {
    const p = Object.assign({}, CUT_PRESETS.cube.params, rawParams || {});
    const lwRatio = Math.max(0.5, Math.min(2.0, p.lwRatio));
    const hRatio = Math.max(0.35, Math.min(2.0, p.heightRatio));
    const bevelFrac = Math.max(0.0, Math.min(0.45, p.edgeBevelPct / 100.0));
    const cornerFrac = Math.max(0.0, Math.min(0.65, p.cornerTruncPct / 100.0));

    // Normalize extents so diagonal fits nicely inside standard viewport
    const maxDim = Math.max(1.0, lwRatio, hRatio);
    const base = 0.78 / Math.pow(maxDim, 0.75);
    const ax = base;
    const ay = base * hRatio;
    const az = base * lwRatio;

    const planes = [
      { n: [ 0,  1,  0], d: ay, role: ROLE.TABLE },
      { n: [ 0, -1,  0], d: ay, role: ROLE.CULET },
      { n: [ 1,  0,  0], d: ax, role: ROLE.GIRDLE },
      { n: [-1,  0,  0], d: ax, role: ROLE.GIRDLE },
      { n: [ 0,  0,  1], d: az, role: ROLE.GIRDLE },
      { n: [ 0,  0, -1], d: az, role: ROLE.GIRDLE }
    ];

    const S2 = Math.SQRT1_2;
    if (bevelFrac > 0.002) {
      const bAmt = bevelFrac * Math.min(ax, ay, az) * 2.0;
      const signs = [-1, 1];
      for (const s1 of signs) {
        for (const s2 of signs) {
          planes.push({ n: [s1 * S2, s2 * S2, 0], d: (ax + ay - bAmt) * S2, role: s2 > 0 ? ROLE.CROWN_MAIN : ROLE.PAVILION_MAIN });
          planes.push({ n: [0, s2 * S2, s1 * S2], d: (ay + az - bAmt) * S2, role: s2 > 0 ? ROLE.CROWN_MAIN : ROLE.PAVILION_MAIN });
          planes.push({ n: [s1 * S2, 0, s2 * S2], d: (ax + az - bAmt) * S2, role: ROLE.GIRDLE });
        }
      }
    }

    const S3 = 1.0 / Math.sqrt(3.0);
    if (cornerFrac > 0.002) {
      const cAmt = cornerFrac * Math.min(ax, ay, az) * 2.0;
      const signs = [-1, 1];
      for (const sx of signs) {
        for (const sy of signs) {
          for (const sz of signs) {
            planes.push({
              n: [sx * S3, sy * S3, sz * S3],
              d: (ax + ay + az - cAmt) * S3,
              role: sy > 0 ? ROLE.CROWN_STAR : ROLE.PAVILION_LOWER
            });
          }
        }
      }
    }

    return {
      cutId: 'cube',
      planes,
      useCylinder: false,
      cylRadius: 0.0,
      useSphere: false,
      sphereRadius: 0.0,
      stoneWidthMm: CUT_PRESETS.cube.stoneWidthMm,
      facetCount: 6,
      bounds: {
        halfW: ax,
        halfL: az,
        minY: -ay,
        maxY: ay,
        totalHeight: 2.0 * ay
      },
      metrics: {
        tablePct: Math.max(0, (1.0 - bevelFrac - cornerFrac * 0.5) * 100.0),
        totalDepthPct: hRatio * 100.0,
        crownHeightPct: hRatio * 50.0,
        pavDepthPct: hRatio * 50.0,
        lwRatio
      }
    };
  }

  /**
   * Build Exact Analytical Optical Sphere (plus optional planar top/bottom optical windows)
   */
  function buildSphereCut(rawParams) {
    const p = Object.assign({}, CUT_PRESETS.sphere.params, rawParams || {});
    const R = Math.max(0.55, Math.min(1.20, p.sphereRadius));
    const topSlice = Math.max(0.0, Math.min(0.65, p.topSlicePct / 100.0));
    const botSlice = Math.max(0.0, Math.min(0.75, p.bottomSlicePct / 100.0));

    const planes = [];
    const yTop = R * (1.0 - topSlice * 1.4);
    const yBot = -R * (1.0 - botSlice * 1.4);

    if (topSlice > 0.002) {
      planes.push({ n: [0, 1, 0], d: yTop, role: ROLE.TABLE });
    }
    if (botSlice > 0.002) {
      planes.push({ n: [0, -1, 0], d: -yBot, role: ROLE.CULET });
    }

    // Generate clean 3D meridian + parallel wireframe rings for the analytical sphere
    const edgeSegments = [];
    const pushCircleXZ = (yVal, rad, segs) => {
      if (rad <= 1e-4) return;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2.0;
        const a1 = ((i + 1) / segs) * Math.PI * 2.0;
        edgeSegments.push(
          rad * Math.cos(a0), yVal, rad * Math.sin(a0),
          rad * Math.cos(a1), yVal, rad * Math.sin(a1)
        );
      }
    };

    // Latitude parallels
    const latAngles = [-60, -30, 0, 30, 60];
    for (const deg of latAngles) {
      const y = R * Math.sin(deg * DEG);
      if (y > yBot + 1e-3 && y < yTop - 1e-3) {
        pushCircleXZ(y, R * Math.cos(deg * DEG), 64);
      }
    }
    if (topSlice > 0.002 && Math.abs(yTop) < R) {
      pushCircleXZ(yTop, Math.sqrt(Math.max(0, R * R - yTop * yTop)), 64);
    }
    if (botSlice > 0.002 && Math.abs(yBot) < R) {
      pushCircleXZ(yBot, Math.sqrt(Math.max(0, R * R - yBot * yBot)), 64);
    }

    // 4 Longitude meridians
    for (let m = 0; m < 4; m++) {
      const phi = m * (Math.PI / 4.0);
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const steps = 72;
      for (let s = 0; s < steps; s++) {
        const t0 = (s / steps) * Math.PI * 2.0;
        const t1 = ((s + 1) / steps) * Math.PI * 2.0;
        let y0 = R * Math.sin(t0), r0 = R * Math.cos(t0);
        let y1 = R * Math.sin(t1), r1 = R * Math.cos(t1);
        if (y0 < yBot || y0 > yTop || y1 < yBot || y1 > yTop) continue;
        edgeSegments.push(r0 * cp, y0, r0 * sp, r1 * cp, y1, r1 * sp);
      }
    }

    const activeTop = topSlice > 0.002 ? yTop : R;
    const activeBot = botSlice > 0.002 ? yBot : -R;
    const totalH = activeTop - activeBot;
    const tableWidthPct = topSlice > 0.002 ? (Math.sqrt(Math.max(0, R * R - yTop * yTop)) / R) * 100.0 : 0.0;

    return {
      cutId: 'sphere',
      planes,
      useCylinder: false,
      cylRadius: 0.0,
      useSphere: true,
      sphereRadius: R,
      stoneWidthMm: CUT_PRESETS.sphere.stoneWidthMm,
      facetCount: 1 + planes.length, // 1 continuous analytical spherical surface + any flat windows
      faces: [],
      wireframePositions: new Float32Array(edgeSegments),
      bounds: {
        halfW: R,
        halfL: R,
        minY: activeBot,
        maxY: activeTop,
        totalHeight: totalH
      },
      metrics: {
        tablePct: tableWidthPct,
        totalDepthPct: (totalH / (2.0 * R)) * 100.0,
        crownHeightPct: (Math.max(0, activeTop) / (2.0 * R)) * 100.0,
        pavDepthPct: (Math.max(0, -activeBot) / (2.0 * R)) * 100.0,
        lwRatio: 1.00
      }
    };
  }

  function shiftPlanesY(planes, dy) {
    for (let i = 0; i < planes.length; i++) {
      planes[i].d += planes[i].n[1] * dy;
    }
  }

  function finalizePolyhedron(gem) {
    if (gem.useSphere) {
      return gem;
    }

    const allPlanes = gem.planes.slice();
    const clipPlanes = allPlanes.slice();
    if (gem.useCylinder) {
      const N = 64;
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2.0;
        clipPlanes.push({
          n: [Math.cos(a), 0, Math.sin(a)],
          d: gem.cylRadius,
          role: ROLE.GIRDLE,
          isCylApprox: true
        });
      }
    }

    const activePlanes = [];
    const faces = [];
    const edgeSegments = [];

    for (let i = 0; i < clipPlanes.length; i++) {
      const pl = clipPlanes[i];
      let poly = makeLargeQuadOnPlane(pl.n, pl.d, 6.0);

      for (let j = 0; j < clipPlanes.length; j++) {
        if (i === j) continue;
        poly = clipPolygonByHalfSpace(poly, clipPlanes[j].n, clipPlanes[j].d);
        if (poly.length < 3) break;
      }

      if (poly.length >= 3 && polygonArea3D(poly) > 1e-6) {
        if (!pl.isCylApprox) activePlanes.push(pl);
        faces.push({ role: pl.role, vertices: poly, isCylApprox: Boolean(pl.isCylApprox) });

        for (let v = 0; v < poly.length; v++) {
          const a = poly[v];
          const b = poly[(v + 1) % poly.length];
          if (pl.isCylApprox) {
            const dx = a[0] - b[0], dz = a[2] - b[2];
            if (Math.hypot(dx, dz) < 1e-3) continue;
          }
          if (!pl.isCylApprox && comparePts(a, b) > 0) continue;
          edgeSegments.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        }
      }
    }

    const realFaces = faces.filter(f => !f.isCylApprox);
    gem.planes = activePlanes;
    gem.faces = faces;
    gem.facetCount = realFaces.length + (gem.useCylinder ? 1 : 0);
    gem.wireframePositions = new Float32Array(edgeSegments);
    return gem;
  }

  function comparePts(a, b) {
    if (Math.abs(a[0] - b[0]) > 1e-4) return a[0] - b[0];
    if (Math.abs(a[1] - b[1]) > 1e-4) return a[1] - b[1];
    return a[2] - b[2];
  }

  function makeLargeQuadOnPlane(n, d, extent) {
    const p0 = [n[0] * d, n[1] * d, n[2] * d];
    const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3(cross3(up, n));
    const v = norm3(cross3(n, u));
    return [
      [p0[0] + extent * (-u[0] - v[0]), p0[1] + extent * (-u[1] - v[1]), p0[2] + extent * (-u[2] - v[2])],
      [p0[0] + extent * ( u[0] - v[0]), p0[1] + extent * ( u[1] - v[1]), p0[2] + extent * ( u[2] - v[2])],
      [p0[0] + extent * ( u[0] + v[0]), p0[1] + extent * ( u[1] + v[1]), p0[2] + extent * ( u[2] + v[2])],
      [p0[0] + extent * (-u[0] + v[0]), p0[1] + extent * (-u[1] + v[1]), p0[2] + extent * (-u[2] + v[2])]
    ];
  }

  function clipPolygonByHalfSpace(poly, n, d) {
    const eps = 1e-6;
    const out = [];
    const len = poly.length;
    for (let i = 0; i < len; i++) {
      const cur = poly[i];
      const prev = poly[(i + len - 1) % len];
      const dc = dot3(n, cur) - d;
      const dp = dot3(n, prev) - d;
      const curIn = dc <= eps;
      const prevIn = dp <= eps;
      if (curIn !== prevIn) {
        const t = dp / (dp - dc);
        out.push([
          prev[0] + t * (cur[0] - prev[0]),
          prev[1] + t * (cur[1] - prev[1]),
          prev[2] + t * (cur[2] - prev[2])
        ]);
      }
      if (curIn) out.push(cur);
    }
    return out;
  }

  function polygonArea3D(poly) {
    if (poly.length < 3) return 0;
    let sx = 0, sy = 0, sz = 0;
    const p0 = poly[0];
    for (let i = 1; i < poly.length - 1; i++) {
      const c = cross3(sub3(poly[i], p0), sub3(poly[i + 1], p0));
      sx += c[0]; sy += c[1]; sz += c[2];
    }
    return 0.5 * Math.hypot(sx, sy, sz);
  }

  function extract2DCrossSection(gem, azimuthRad) {
    const ca = Math.cos(azimuthRad);
    const sa = Math.sin(azimuthRad);

    const clip2D = (poly, nr, ny, d) => {
      const eps = 1e-6;
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const cur = poly[i];
        const prev = poly[(i + poly.length - 1) % poly.length];
        const dc = nr * cur[0] + ny * cur[1] - d;
        const dp = nr * prev[0] + ny * prev[1] - d;
        if ((dc <= eps) !== (dp <= eps)) {
          const t = dp / (dp - dc);
          out.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]);
        }
        if (dc <= eps) out.push(cur);
      }
      return out;
    };

    let poly2;
    if (gem.useSphere) {
      poly2 = [];
      const N = 96;
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2.0;
        poly2.push([gem.sphereRadius * Math.cos(ang), gem.sphereRadius * Math.sin(ang)]);
      }
    } else {
      poly2 = [[-2.5, -2.5], [2.5, -2.5], [2.5, 2.5], [-2.5, 2.5]];
    }

    for (let i = 0; i < gem.planes.length; i++) {
      const pl = gem.planes[i];
      const nr = pl.n[0] * ca + pl.n[2] * sa;
      poly2 = clip2D(poly2, nr, pl.n[1], pl.d);
      if (poly2.length < 3) break;
    }

    if (gem.useCylinder) {
      poly2 = clip2D(poly2, 1.0, 0.0, gem.cylRadius);
      poly2 = clip2D(poly2, -1.0, 0.0, gem.cylRadius);
    }

    return poly2;
  }

  function buildGem(cutId, customParams) {
    let gem;
    if (cutId === 'brilliant') gem = buildRoundBrilliant(customParams);
    else if (cutId === 'asscher') gem = buildOctagonalStepCut('asscher', customParams);
    else if (cutId === 'emerald') gem = buildOctagonalStepCut('emerald', customParams);
    else if (cutId === 'cube') gem = buildCubeCut(customParams);
    else if (cutId === 'sphere') gem = buildSphereCut(customParams);
    else gem = buildRoundBrilliant(customParams);
    return finalizePolyhedron(gem);
  }

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.Geometry = {
    ROLE,
    CUT_PRESETS,
    buildGem,
    extract2DCrossSection
  };
})(window);
