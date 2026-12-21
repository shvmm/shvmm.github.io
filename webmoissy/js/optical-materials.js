/**
 * WebMoissy — Optical Materials & Crystal Physics Database
 *
 * Implements literature-grade wavelength-dependent refractive index models n(λ):
 * - Diamond (Cubic Carbon, Fd-3m): Peter (1923) two-term Sellmeier equation
 * - Moissanite 6H-SiC (Hexagonal, P6_3mc): Shaffer (1971) Applied Optics uniaxial (n_o, n_e)
 * - Moissanite 4H-SiC (Colorless Gem Grade): Shaffer (1971) Applied Optics uniaxial (n_o, n_e)
 * - Cubic Zirconia (ZrO2): Wood & Nassau (1982) Sellmeier equation
 * - White Sapphire / Corundum (Al2O3): Malitson & Dodge uniaxial negative (n_o, n_e)
 * - Optical Crown Glass (BK7): Schott Sellmeier benchmark (demonstrates TIR windowing)
 */
(function (global) {
  'use strict';

  // Dispersion model types matching GLSL u_dispModel
  const DISP_MODEL = {
    SELLMEIER_2: 0, // n^2 = 1 + B1*λ^2/(λ^2 - C1) + B2*λ^2/(λ^2 - C2)   (λ in μm)
    CAUCHY_2: 1,    // n   = A + B/λ^2 + C/λ^4                            (λ in μm)
    SELLMEIER_3: 2  // n^2 = 1 + B1*λ^2/(λ^2 - C1) + B2*λ^2/(λ^2 - C2) + B3*λ^2/(λ^2 - C3)
  };

  const MATERIALS = {
    diamond: {
      id: 'diamond',
      name: 'Diamond (Natural / CVD)',
      formula: 'C (Cubic, Fd3m)',
      crystalSystem: 'Isotropic (Cubic)',
      citation: 'F. Peter (1923), Z. Phys. 15, 358–368',
      dispModel: DISP_MODEL.SELLMEIER_2,
      // Ordinary coefficients: [B1, C1 (μm^2), B2, C2 (μm^2), B3, C3]
      // C1 = 0.1750^2 = 0.030625, C2 = 0.1060^2 = 0.011236
      coeffO: [0.3306, 0.030625, 4.3356, 0.011236, 0.0, 0.0],
      coeffE: [0.3306, 0.030625, 4.3356, 0.011236, 0.0, 0.0],
      birefringent: false,
      opticAxisTiltDeg: 0.0,
      opticAxisAzimuthDeg: 0.0,
      // Subtle near-zero absorption per mm (D-color colorless diamond)
      absorptionRGB: [0.0012, 0.0010, 0.0011],
      density: 3.515,
      mohs: 10.0,
      notes: 'Isotropic single refraction, high refractive index (nD = 2.417) with balanced classic fire (B-G = 0.044) and 24.4° critical angle.'
    },

    moissanite_6h: {
      id: 'moissanite_6h',
      name: 'Moissanite (6H-SiC)',
      formula: '6H-SiC (Hexagonal, P63mc)',
      crystalSystem: 'Uniaxial (+) Birefringent',
      citation: 'P. T. B. Shaffer (1971), Appl. Opt. 10(5), 1034–1036',
      dispModel: DISP_MODEL.CAUCHY_2,
      // n(λ) = A + B/λ^2 + C/λ^4 (λ in μm)
      coeffO: [2.5553, 0.0334, 0.0, 0.0, 0.0, 0.0],
      coeffE: [2.5852, 0.0368, 0.0, 0.0, 0.0, 0.0],
      birefringent: true,
      // Real faceted moissanites typically have c-axis ~8-12° off table normal (0° hides doubling straight through table, angled bezels always double)
      opticAxisTiltDeg: 10.0,
      opticAxisAzimuthDeg: 25.0,
      // Classic 6H-SiC has an ultra-faint warm/champagne-green body hint at long paths
      absorptionRGB: [0.0020, 0.0015, 0.0038],
      density: 3.218,
      mohs: 9.25,
      notes: 'Uniaxial positive crystal (no = 2.651, ne = 2.691, Δn = +0.040). Exhibits 2.4x diamond fire (B-G ≈ 0.104), 20.4% surface luster, and facet doubling.'
    },

    moissanite_4h: {
      id: 'moissanite_4h',
      name: 'Moissanite (4H-SiC D-Color)',
      formula: '4H-SiC (Modern Gem Polytype)',
      crystalSystem: 'Uniaxial (+) Birefringent',
      citation: 'P. T. B. Shaffer (1971), Appl. Opt. 10(5), 1034–1036',
      dispModel: DISP_MODEL.CAUCHY_2,
      coeffO: [2.5610, 0.0340, 0.0, 0.0, 0.0, 0.0],
      coeffE: [2.6041, 0.0375, 0.0, 0.0, 0.0, 0.0],
      birefringent: true,
      opticAxisTiltDeg: 8.0,
      opticAxisAzimuthDeg: 25.0,
      absorptionRGB: [0.0010, 0.0010, 0.0014],
      density: 3.215,
      mohs: 9.25,
      notes: 'Modern colorless D-E-F gem polytype (no = 2.659, ne = 2.712, Δn = +0.053). Higher extraordinary index and strong prismatic spectral spread.'
    },

    cz: {
      id: 'cz',
      name: 'Cubic Zirconia (CZ)',
      formula: 'ZrO2 : Y2O3 (Cubic)',
      crystalSystem: 'Isotropic (Cubic)',
      citation: 'D. L. Wood & K. Nassau (1982), Appl. Opt. 21, 2978',
      dispModel: DISP_MODEL.SELLMEIER_2,
      // C1 = 0.166739^2 = 0.027802, C2 = 0.062543^2 = 0.003912
      coeffO: [2.16747, 0.027802, 1.3752, 0.003912, 0.0, 0.0],
      coeffE: [2.16747, 0.027802, 1.3752, 0.003912, 0.0, 0.0],
      birefringent: false,
      opticAxisTiltDeg: 0.0,
      opticAxisAzimuthDeg: 0.0,
      absorptionRGB: [0.0014, 0.0014, 0.0016],
      density: 5.80,
      mohs: 8.25,
      notes: 'Isotropic diamond simulant (nD = 2.159, B-G = 0.060). Larger 27.6° critical angle causes slight tilt windowing compared to diamond or moissanite.'
    },

    sapphire: {
      id: 'sapphire',
      name: 'White Sapphire (Corundum)',
      formula: 'α-Al2O3 (Trigonal)',
      crystalSystem: 'Uniaxial (-) Birefringent',
      citation: 'I. H. Malitson & M. J. Dodge (1972), JOSA 62, 1405',
      dispModel: DISP_MODEL.SELLMEIER_3,
      // C1=0.0726631^2=0.0052799, C2=0.1193242^2=0.0142383, C3=18.028251^2=325.0178
      coeffO: [1.4313493, 0.0052799, 0.65054713, 0.0142383, 5.3414021, 325.0178],
      // Extraordinary (uniaxial negative: ne < no)
      // C1=0.0740288^2=0.0054803, C2=0.1216529^2=0.0147994, C3=20.072248^2=402.8951
      coeffE: [1.5039759, 0.0054803, 0.55069141, 0.0147994, 6.5927379, 402.8951],
      birefringent: true,
      opticAxisTiltDeg: 15.0,
      opticAxisAzimuthDeg: 0.0,
      absorptionRGB: [0.0015, 0.0015, 0.0018],
      density: 4.00,
      mohs: 9.0,
      notes: 'Uniaxial negative (no = 1.768, ne = 1.760, Δn = -0.008) with low dispersion (0.018). Shows significant ASET leakage when cut to diamond angles.'
    },

    bk7_glass: {
      id: 'bk7_glass',
      name: 'Optical Crown Glass (N-BK7)',
      formula: 'Borosilicate Optical Glass',
      crystalSystem: 'Amorphous (Isotropic)',
      citation: 'SCHOTT Optical Glass Catalog',
      dispModel: DISP_MODEL.SELLMEIER_3,
      coeffO: [1.03961212, 0.00600069867, 0.231792344, 0.0200179144, 1.01046945, 103.560653],
      coeffE: [1.03961212, 0.00600069867, 0.231792344, 0.0200179144, 1.01046945, 103.560653],
      birefringent: false,
      opticAxisTiltDeg: 0.0,
      opticAxisAzimuthDeg: 0.0,
      absorptionRGB: [0.0018, 0.0014, 0.0018],
      density: 2.51,
      mohs: 5.5,
      notes: 'Laboratory optical reference (nD = 1.517, critical angle = 41.2°). Demonstrates severe TIR failure ("windowing") in ASET mode!'
    }
  };

  /**
   * Evaluate refractive index at wavelength lambdaNm (in nanometers, e.g. 589.3)
   */
  function evalDispersion(dispModel, coeff, lambdaNm) {
    const lamUm = lambdaNm * 0.001;
    const lam2 = lamUm * lamUm;
    if (dispModel === DISP_MODEL.CAUCHY_2) {
      return coeff[0] + coeff[1] / lam2 + coeff[2] / (lam2 * lam2);
    }
    if (dispModel === DISP_MODEL.SELLMEIER_2) {
      const n2 = 1.0 +
        (coeff[0] * lam2) / Math.max(1e-6, lam2 - coeff[1]) +
        (coeff[2] * lam2) / Math.max(1e-6, lam2 - coeff[3]);
      return Math.sqrt(Math.max(1.0, n2));
    }
    if (dispModel === DISP_MODEL.SELLMEIER_3) {
      const n2 = 1.0 +
        (coeff[0] * lam2) / Math.max(1e-6, lam2 - coeff[1]) +
        (coeff[2] * lam2) / Math.max(1e-6, lam2 - coeff[3]) +
        (coeff[4] * lam2) / Math.max(1e-6, lam2 - coeff[5]);
      return Math.sqrt(Math.max(1.0, n2));
    }
    return 1.5;
  }

  /**
   * Compute full summary optical constants at Fraunhofer lines:
   * - Sodium D line: 589.3 nm
   * - Fraunhofer B line (Red): 686.7 nm
   * - Fraunhofer G line (Violet): 430.8 nm
   * - Fraunhofer F/C lines (Abbe number V_d): 486.1 nm, 656.3 nm
   */
  function computeOpticalMetrics(mat, overrides) {
    const scaleDisp = (overrides && overrides.dispersionScale !== undefined) ? overrides.dispersionScale : 1.0;
    const iorOffset = (overrides && overrides.iorOffset !== undefined) ? overrides.iorOffset : 0.0;
    const birefScale = (overrides && overrides.birefScale !== undefined) ? overrides.birefScale : 1.0;

    const evalO = (lam) => {
      const nBase = evalDispersion(mat.dispModel, mat.coeffO, 589.3);
      const nLam = evalDispersion(mat.dispModel, mat.coeffO, lam);
      return nBase + iorOffset + (nLam - nBase) * scaleDisp;
    };

    const evalE = (lam) => {
      const noLam = evalO(lam);
      if (!mat.birefringent && Math.abs(birefScale) < 1e-6) return noLam;
      const rawNo = evalDispersion(mat.dispModel, mat.coeffO, lam);
      const rawNe = evalDispersion(mat.dispModel, mat.coeffE, lam);
      return noLam + (rawNe - rawNo) * birefScale;
    };

    const nD_o = evalO(589.3);
    const nD_e = evalE(589.3);
    const nB_o = evalO(686.7);
    const nG_o = evalO(430.8);
    const nF_o = evalO(486.1);
    const nC_o = evalO(656.3);

    const dispersionBG = Math.abs(nG_o - nB_o);
    const birefringence = nD_e - nD_o;
    const abbeVd = (nD_o - 1.0) / Math.max(1e-6, Math.abs(nF_o - nC_o));
    const criticalAngleDeg = Math.asin(Math.min(1.0, 1.00029 / nD_o)) * (180 / Math.PI);
    const brewsterAngleDeg = Math.atan(nD_o / 1.00029) * (180 / Math.PI);
    const normalReflectancePct = Math.pow((nD_o - 1.00029) / (nD_o + 1.00029), 2) * 100.0;

    return {
      nD_o,
      nD_e,
      dispersionBG,
      birefringence,
      abbeVd,
      criticalAngleDeg,
      brewsterAngleDeg,
      normalReflectancePct,
      evalO,
      evalE
    };
  }

  /**
   * Convert wavelength (380-720 nm) to approximate perceptual sRGB CSS color for 2D diagrams/plots
   */
  function wavelengthToCSS(lambdaNm, alpha) {
    let r = 0, g = 0, b = 0;
    if (lambdaNm >= 380 && lambdaNm < 440) {
      r = -(lambdaNm - 440) / (440 - 380);
      b = 1.0;
    } else if (lambdaNm >= 440 && lambdaNm < 490) {
      g = (lambdaNm - 440) / (490 - 440);
      b = 1.0;
    } else if (lambdaNm >= 490 && lambdaNm < 510) {
      g = 1.0;
      b = -(lambdaNm - 510) / (510 - 490);
    } else if (lambdaNm >= 510 && lambdaNm < 580) {
      r = (lambdaNm - 510) / (580 - 510);
      g = 1.0;
    } else if (lambdaNm >= 580 && lambdaNm < 645) {
      r = 1.0;
      g = -(lambdaNm - 645) / (645 - 580);
    } else if (lambdaNm >= 645 && lambdaNm <= 750) {
      r = 1.0;
    }

    let factor = 1.0;
    if (lambdaNm >= 380 && lambdaNm < 420) {
      factor = 0.35 + 0.65 * (lambdaNm - 380) / (420 - 380);
    } else if (lambdaNm > 680 && lambdaNm <= 750) {
      factor = 0.35 + 0.65 * (750 - lambdaNm) / (750 - 680);
    }

    const gamma = 0.8;
    const R = Math.round(255 * Math.pow(Math.max(0, r * factor), gamma));
    const G = Math.round(255 * Math.pow(Math.max(0, g * factor), gamma));
    const B = Math.round(255 * Math.pow(Math.max(0, b * factor), gamma));
    if (alpha !== undefined) {
      return `rgba(${R}, ${G}, ${B}, ${alpha})`;
    }
    return `rgb(${R}, ${G}, ${B})`;
  }

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.Materials = {
    DISP_MODEL,
    MATERIALS,
    evalDispersion,
    computeOpticalMetrics,
    wavelengthToCSS
  };
})(window);
