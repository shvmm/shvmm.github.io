/**
 * WebMoissy — 3D Volumetric Ray-Tree Visualizer & 3D ASET Hemisphere Dome
 *
 * Computes exact 3D branching ray trees (Fresnel reflections + refractions + TIR +
 * 7-wavelength spectral dispersion + ordinary/extraordinary birefringent ray splitting)
 * directly in 3D space through any active crystal cut (Brilliant, Asscher, Emerald,
 * Cube, or Analytical Sphere), plus builds a 3D translucent AGS ASET reference dome.
 */
(function (global) {
  'use strict';

  const Materials = global.WebMoissy.Materials;
  const N_AIR = 1.00029;

  // Perceptual RGB [0..1] for 3D additive glowing laser rays
  function wavelengthToRGBFloat(lam) {
    let r = 0, g = 0, b = 0;
    if (lam >= 380 && lam < 440) { r = -(lam - 440) / 60; b = 1; }
    else if (lam >= 440 && lam < 490) { g = (lam - 440) / 50; b = 1; }
    else if (lam >= 490 && lam < 510) { g = 1; b = -(lam - 510) / 20; }
    else if (lam >= 510 && lam < 580) { r = (lam - 510) / 70; g = 1; }
    else if (lam >= 580 && lam < 645) { r = 1; g = -(lam - 645) / 65; }
    else if (lam >= 645 && lam <= 750) { r = 1; }
    return [r, g, b];
  }

  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm3(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1.0;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function addScaled3(a, b, s) { return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]; }
  function mulMat3Vec3(m, v) {
    // Column-major mat3 m
    return [
      m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
      m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
      m[2] * v[0] + m[5] * v[1] + m[8] * v[2]
    ];
  }

  function reflect3(I, N) {
    const d = 2.0 * dot3(I, N);
    return norm3([I[0] - d * N[0], I[1] - d * N[1], I[2] - d * N[2]]);
  }

  function refract3(I, N, eta) {
    const cosI = Math.max(-1.0, Math.min(1.0, -dot3(I, N)));
    const sin2T = eta * eta * Math.max(0.0, 1.0 - cosI * cosI);
    if (sin2T >= 1.0) return null;
    const cosT = Math.sqrt(Math.max(0.0, 1.0 - sin2T));
    return norm3([
      eta * I[0] + (eta * cosI - cosT) * N[0],
      eta * I[1] + (eta * cosI - cosT) * N[1],
      eta * I[2] + (eta * cosI - cosT) * N[2]
    ]);
  }

  function fresnelUnpol(cosI, n1, n2) {
    const eta = n1 / n2;
    const sin2T = eta * eta * Math.max(0.0, 1.0 - cosI * cosI);
    if (sin2T >= 1.0) return 1.0;
    const cosT = Math.sqrt(Math.max(0.0, 1.0 - sin2T));
    const rs = (n1 * cosI - n2 * cosT) / Math.max(1e-6, n1 * cosI + n2 * cosT);
    const rp = (n1 * cosT - n2 * cosI) / Math.max(1e-6, n1 * cosT + n2 * cosI);
    return 0.5 * (rs * rs + rp * rp);
  }

  function effectiveNe3D(no, ne, sHat, cHat) {
    const c = Math.max(-1.0, Math.min(1.0, dot3(sHat, cHat)));
    const c2 = c * c;
    return (no * ne) / Math.sqrt(Math.max(1e-8, ne * ne * c2 + no * no * (1.0 - c2)));
  }

  function poyntingDir3D(no, ne, sHat, cHat) {
    const no2 = no * no, ne2 = ne * ne;
    const sc = dot3(sHat, cHat);
    return norm3([
      no2 * sHat[0] + (ne2 - no2) * sc * cHat[0],
      no2 * sHat[1] + (ne2 - no2) * sc * cHat[1],
      no2 * sHat[2] + (ne2 - no2) * sc * cHat[2]
    ]);
  }

  // Exact CPU External Gem Intersection (matching GPU GLSL 1:1)
  function intersectGemExternalCPU(gem, ro, rd) {
    let tEnter = -1e20, tExit = 1e20;
    let nEnter = [0, 1, 0], idEnter = -1;

    for (let i = 0; i < gem.planes.length; i++) {
      const pl = gem.planes[i];
      const denom = dot3(pl.n, rd);
      const dist = pl.d - dot3(pl.n, ro);
      if (Math.abs(denom) < 1e-8) {
        if (dist < 0) return null;
      } else {
        const t = dist / denom;
        if (denom < 0) {
          if (t > tEnter) { tEnter = t; nEnter = pl.n; idEnter = i; }
        } else {
          if (t < tExit) tExit = t;
        }
        if (tEnter > tExit) return null;
      }
    }

    if (gem.useCylinder) {
      const a = rd[0] * rd[0] + rd[2] * rd[2];
      const b = ro[0] * rd[0] + ro[2] * rd[2];
      const c = ro[0] * ro[0] + ro[2] * ro[2] - gem.cylRadius * gem.cylRadius;
      if (a < 1e-8) {
        if (c > 0) return null;
      } else {
        const disc = b * b - a * c;
        if (disc < 0) return null;
        const s = Math.sqrt(disc);
        const tz0 = (-b - s) / a, tz1 = (-b + s) / a;
        if (tz0 > tEnter) {
          tEnter = tz0;
          const p = addScaled3(ro, rd, tz0);
          nEnter = norm3([p[0], 0, p[2]]);
          idEnter = 999;
        }
        if (tz1 < tExit) tExit = tz1;
      }
    }

    if (gem.useSphere) {
      const b = dot3(ro, rd);
      const c = dot3(ro, ro) - gem.sphereRadius * gem.sphereRadius;
      const disc = b * b - c;
      if (disc < 0) return null;
      const s = Math.sqrt(disc);
      const ts0 = -b - s, ts1 = -b + s;
      if (ts0 > tEnter) {
        tEnter = ts0;
        nEnter = norm3(addScaled3(ro, rd, ts0));
        idEnter = 998;
      }
      if (ts1 < tExit) tExit = ts1;
    }

    if (tEnter <= tExit && tExit > 1e-4 && tEnter > 1e-4) {
      return { t: tEnter, p: addScaled3(ro, rd, tEnter), n: nEnter, facetId: idEnter };
    }
    return null;
  }

  function intersectGemInternalCPU(gem, ro, rd, lastFacetId) {
    let tExit = 1e20;
    let nOut = rd;
    let nextId = -1;

    for (let i = 0; i < gem.planes.length; i++) {
      if (i === lastFacetId) continue;
      const pl = gem.planes[i];
      const denom = dot3(pl.n, rd);
      if (denom > 1e-7) {
        const t = Math.max(0.0, (pl.d - dot3(pl.n, ro)) / denom);
        if (t < tExit) { tExit = t; nOut = pl.n; nextId = i; }
      }
    }

    if (gem.useCylinder) {
      const a = rd[0] * rd[0] + rd[2] * rd[2];
      if (a > 1e-8) {
        const b = ro[0] * rd[0] + ro[2] * rd[2];
        const c = ro[0] * ro[0] + ro[2] * ro[2] - gem.cylRadius * gem.cylRadius;
        const disc = Math.max(0, b * b - a * c);
        const tz1 = Math.max(0, (-b + Math.sqrt(disc)) / a);
        if (tz1 < tExit && !(lastFacetId === 999 && tz1 < 1e-5)) {
          tExit = tz1;
          const p = addScaled3(ro, rd, tz1);
          nOut = norm3([p[0], 0, p[2]]);
          nextId = 999;
        }
      }
    }

    if (gem.useSphere) {
      const b = dot3(ro, rd);
      const c = dot3(ro, ro) - gem.sphereRadius * gem.sphereRadius;
      const disc = Math.max(0, b * b - c);
      const ts1 = Math.max(0, -b + Math.sqrt(disc));
      if (ts1 < tExit && !(lastFacetId === 998 && ts1 < 1e-5)) {
        tExit = ts1;
        nOut = norm3(addScaled3(ro, rd, ts1));
        nextId = 998;
      }
    }

    if (nextId < 0 || tExit > 1e15) return null;
    return { t: tExit, p: addScaled3(ro, rd, tExit), nOut, facetId: nextId };
  }

  class RayVisualizer3D {
    constructor() {
      this.enabled = false;
      this.beamPattern = 'single'; // 'single' | 'ribbon' | 'cross'
      this.targetX = -0.38;
      this.targetZ = 0.08;
      this.incidentTiltDeg = 8.0;
      this.incidentAzimDeg = 20.0;
      this.showAsetDome3D = false;
    }

    /**
     * Build interleaved Float32Array [x, y, z, r, g, b, a] of 3D ray segments in World Space
     */
    build3DRayVertices(gem, gemRot, gemRotInv, matId, matOverrides, stageY, showStage) {
      const verts = [];
      const pushSeg = (p0, p1, r, g, b, a) => {
        verts.push(p0[0], p0[1], p0[2], r, g, b, a);
        verts.push(p1[0], p1[1], p1[2], r, g, b, a);
      };
      const pushHitCross = (p, size, r, g, b, a) => {
        pushSeg([p[0] - size, p[1], p[2]], [p[0] + size, p[1], p[2]], r, g, b, a);
        pushSeg([p[0], p[1] - size, p[2]], [p[0], p[1] + size, p[2]], r, g, b, a);
        pushSeg([p[0], p[1], p[2] - size], [p[0], p[1], p[2] + size], r, g, b, a);
      };

      const mat = Materials.MATERIALS[matId] || Materials.MATERIALS.diamond;
      const metrics = Materials.computeOpticalMetrics(mat, matOverrides);
      const tiltDeg = (matOverrides && matOverrides.opticAxisTiltDeg !== null)
        ? matOverrides.opticAxisTiltDeg
        : mat.opticAxisTiltDeg;
      const azDeg = (matOverrides && matOverrides.opticAxisAzimuthDeg !== undefined)
        ? matOverrides.opticAxisAzimuthDeg
        : mat.opticAxisAzimuthDeg;
      const tR = tiltDeg * (Math.PI / 180), aR = azDeg * (Math.PI / 180);
      const cAxis = [Math.sin(tR) * Math.cos(aR), Math.cos(tR), Math.sin(tR) * Math.sin(aR)];

      // Beam incident direction in World Space (pointing downward onto crystal)
      const incTilt = this.incidentTiltDeg * (Math.PI / 180);
      const incAz = this.incidentAzimDeg * (Math.PI / 180);
      const rdWorld = norm3([
        Math.sin(incTilt) * Math.cos(incAz),
        -Math.cos(incTilt),
        Math.sin(incTilt) * Math.sin(incAz)
      ]);

      // Offsets for beam pattern
      let anchors = [[this.targetX, 0.35, this.targetZ]];
      if (this.beamPattern === 'ribbon') {
        anchors = [-0.60, -0.30, 0.0, 0.30, 0.60].map(dx => [this.targetX * 0.35 + dx, 0.35, this.targetZ]);
      } else if (this.beamPattern === 'cross') {
        anchors = [
          [0, 0.35, 0],
          [-0.50, 0.35, 0],
          [0.50, 0.35, 0],
          [0, 0.35, -0.50],
          [0, 0.35, 0.50]
        ];
      }

      const wavelengths = anchors.length === 1
        ? [405, 445, 490, 535, 580, 630, 680]
        : [420, 545, 670];

      const modes = (mat.birefringent && Math.abs(metrics.birefringence) > 1e-4) ? ['o', 'e'] : ['o'];
      const wGain = anchors.length === 1 ? 0.92 : 0.72;

      for (const anchor of anchors) {
        const roWorld = addScaled3(anchor, rdWorld, -2.5);
        const roLocal = mulMat3Vec3(gemRotInv, roWorld);
        const rdLocal = norm3(mulMat3Vec3(gemRotInv, rdWorld));

        const entry = intersectGemExternalCPU(gem, roLocal, rdLocal);
        if (!entry) {
          // Missed stone: draw beam straight down to stage/void
          const tEnd = (showStage && rdWorld[1] < -1e-3) ? Math.max(0.2, (stageY - roWorld[1]) / rdWorld[1]) : 3.2;
          pushSeg(roWorld, addScaled3(roWorld, rdWorld, tEnd), 0.85, 0.92, 1.0, 0.45);
          continue;
        }

        const pEntryWorld = mulMat3Vec3(gemRot, entry.p);
        // Incoming white collimated laser beam + hit sparkle
        pushSeg(roWorld, pEntryWorld, 0.95, 0.97, 1.0, 0.92);
        pushHitCross(pEntryWorld, 0.032, 1.0, 1.0, 1.0, 0.9);

        // Faint external Fresnel specular reflection off entry facet
        const extReflWorld = mulMat3Vec3(gemRot, reflect3(rdLocal, entry.n));
        pushSeg(pEntryWorld, addScaled3(pEntryWorld, extReflWorld, 1.35), 0.65, 0.80, 1.0, 0.28);

        for (const lam of wavelengths) {
          const [cr, cg, cb] = wavelengthToRGBFloat(lam);
          const no = metrics.evalO(lam);
          const ne = metrics.evalE(lam);

          for (const mode of modes) {
            let nEntry = no;
            let sWave = refract3(rdLocal, entry.n, N_AIR / no);
            if (!sWave) continue;

            if (mode === 'e' && Math.abs(ne - no) > 1e-5) {
              const ne1 = effectiveNe3D(no, ne, sWave, cAxis);
              const s1 = refract3(rdLocal, entry.n, N_AIR / ne1);
              if (s1) {
                nEntry = effectiveNe3D(no, ne, s1, cAxis);
                const s2 = refract3(rdLocal, entry.n, N_AIR / nEntry);
                if (s2) sWave = s2;
              }
            }

            let dRay = (mode === 'e' && Math.abs(ne - no) > 1e-5)
              ? poyntingDir3D(no, ne, sWave, cAxis)
              : sWave;

            const cosExt = Math.max(0, -dot3(rdLocal, entry.n));
            let energy = (1.0 - fresnelUnpol(cosExt, N_AIR, nEntry)) * (mode === 'e' ? 0.72 : 0.95) * wGain;
            let currP = entry.p;
            let currFacet = entry.facetId;

            for (let b = 0; b < 9; b++) {
              if (energy < 0.05) break;
              const hit = intersectGemInternalCPU(gem, currP, dRay, currFacet);
              if (!hit) break;

              const pA = mulMat3Vec3(gemRot, currP);
              const pB = mulMat3Vec3(gemRot, hit.p);
              pushSeg(pA, pB, cr, cg, cb, Math.min(0.92, energy * 0.85));

              const nIn = [-hit.nOut[0], -hit.nOut[1], -hit.nOut[2]];
              const nCurr = (mode === 'e' && Math.abs(ne - no) > 1e-5)
                ? effectiveNe3D(no, ne, sWave, cAxis)
                : no;
              const cosI = Math.max(0, -dot3(sWave, nIn));
              const R = fresnelUnpol(cosI, nCurr, N_AIR);

              // If partial transmission occurs (R < 1), emit external 3D dispersed rainbow exit beam!
              if (R < 0.999) {
                const dExitLocal = refract3(sWave, nIn, nCurr / N_AIR);
                if (dExitLocal) {
                  const dExitWorld = norm3(mulMat3Vec3(gemRot, dExitLocal));
                  let exitLen = 2.4;
                  if (showStage && dExitWorld[1] < -1e-3 && pB[1] > stageY) {
                    exitLen = Math.min(3.8, (stageY - pB[1]) / dExitWorld[1]);
                  }
                  const pOutEnd = addScaled3(pB, dExitWorld, exitLen);
                  const transAlpha = Math.min(0.95, energy * (1.0 - R) * 1.15);
                  pushSeg(pB, pOutEnd, cr, cg, cb, transAlpha);
                  if (showStage && Math.abs(pOutEnd[1] - stageY) < 0.02) {
                    pushHitCross(pOutEnd, 0.028, cr, cg, cb, transAlpha);
                  }
                }
              }

              // Continue internal reflected branch (100% on TIR, R-weighted on partial Fresnel)
              energy *= R;
              sWave = reflect3(sWave, nIn);
              dRay = (mode === 'e' && Math.abs(ne - no) > 1e-5)
                ? poyntingDir3D(no, ne, sWave, cAxis)
                : sWave;
              if (dot3(dRay, nIn) <= 1e-4) dRay = sWave;
              currP = hit.p;
              currFacet = hit.facetId;
            }
          }
        }
      }

      return new Float32Array(verts);
    }

    /**
     * Build 3D Wireframe Rings for the AGS ASET Angular Evaluation Hemisphere
     *  - 0°–45° Green band
     *  - 45°–75° Red band
     *  - 75°–90° Blue zenith obstruction cone
     */
    buildASETDomeVertices(domeRadius) {
      const R = domeRadius || 2.35;
      const verts = [];
      const pushSeg = (p0, p1, r, g, b, a) => {
        verts.push(p0[0], p0[1], p0[2], r, g, b, a);
        verts.push(p1[0], p1[1], p1[2], r, g, b, a);
      };

      const zoneColor = (elevDeg) => {
        if (elevDeg >= 75.0) return [0.15, 0.45, 1.0, 0.50];
        if (elevDeg >= 45.0) return [0.96, 0.16, 0.22, 0.45];
        return [0.10, 0.82, 0.28, 0.40];
      };

      // Key angular boundary rings: 0°, 22.5°, 45° (Green/Red border), 60°, 75° (Red/Blue border), 85°
      const elevs = [0, 22.5, 45, 60, 75, 85];
      for (const deg of elevs) {
        const el = deg * (Math.PI / 180);
        const y = R * Math.sin(el);
        const rad = R * Math.cos(el);
        const [cr, cg, cb, ca] = zoneColor(deg === 45 ? 46 : (deg === 75 ? 76 : deg + 1));
        const alpha = (deg === 0 || deg === 45 || deg === 75) ? ca * 1.35 : ca * 0.65;
        const N = 72;
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2.0;
          const a1 = ((i + 1) / N) * Math.PI * 2.0;
          pushSeg(
            [rad * Math.cos(a0), y, rad * Math.sin(a0)],
            [rad * Math.cos(a1), y, rad * Math.sin(a1)],
            cr, cg, cb, alpha
          );
        }
      }

      // 12 radial meridian ribs colored by elevation zone
      for (let m = 0; m < 12; m++) {
        const phi = (m / 12) * Math.PI * 2.0;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        for (let d = 0; d < 90; d += 3) {
          const e0 = d * (Math.PI / 180);
          const e1 = (d + 3) * (Math.PI / 180);
          const [cr, cg, cb, ca] = zoneColor(d + 1.5);
          pushSeg(
            [R * Math.cos(e0) * cp, R * Math.sin(e0), R * Math.cos(e0) * sp],
            [R * Math.cos(e1) * cp, R * Math.sin(e1), R * Math.cos(e1) * sp],
            cr, cg, cb, ca * 0.55
          );
        }
      }

      return new Float32Array(verts);
    }

    /**
     * Intersect screen pointer ray with active 3D gemstone so Shift+Drag aims the 3D laser beam!
     */
    pickGemPoint(gem, gemRot, gemRotInv, roWorld, rdWorld) {
      const roLocal = mulMat3Vec3(gemRotInv, roWorld);
      const rdLocal = norm3(mulMat3Vec3(gemRotInv, rdWorld));
      const hit = intersectGemExternalCPU(gem, roLocal, rdLocal);
      if (!hit) return null;
      return mulMat3Vec3(gemRot, hit.p);
    }
  }

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.RayVisualizer3D = RayVisualizer3D;
})(window);
