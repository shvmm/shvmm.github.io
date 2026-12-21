/**
 * WebMoissy — Interactive 2D Cross-Section Optical Ray Bench
 *
 * Traces deterministic spectral bundles (415 nm Violet, 475 nm Blue, 545 nm Green,
 * 600 nm Amber, 675 nm Red) AND Ordinary (o) vs Extraordinary (e) rays through the
 * exact 2D vertical cross-section of the active gemstone cut (Brilliant, Asscher, Emerald),
 * illustrating Snell's Law, Critical Angle / Total Internal Reflection (TIR), Pavilion Leakage,
 * Prismatic Fire Spread, and Moissanite Birefringent Splitting in real time.
 */
(function (global) {
  'use strict';

  const Materials = global.WebMoissy.Materials;
  const Geometry = global.WebMoissy.Geometry;

  class OpticalBench2D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.beamOffset = -0.52;   // horizontal entry position in [-0.92, +0.92]
      this.beamAngleDeg = 0.0;   // incident tilt angle relative to vertical (-40 to +40 deg)
      this.beamMode = 'laser';   // 'laser' (single polychromatic beam) | 'fan' (collimated crown scan)
      this.azimuthDeg = 0.0;     // cross-section slice azimuth (0° = main facets, 22.5° = star/lower-half)
      this.showBirefSplit = true;

      this._bindPointer();
    }

    _bindPointer() {
      let dragging = false;
      const updateFromEvent = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width < 10) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
        this.beamOffset = Math.max(-0.92, Math.min(0.92, nx * 1.15));
        if (this.onChange) this.onChange(this.beamOffset);
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        dragging = true;
        this.canvas.setPointerCapture(e.pointerId);
        updateFromEvent(e);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        updateFromEvent(e);
      });
      this.canvas.addEventListener('pointerup', () => { dragging = false; });
      this.canvas.addEventListener('pointercancel', () => { dragging = false; });
    }

    render(gem, matId, matOverrides) {
      const canvas = this.canvas;
      const dpr = Math.min(2.0, window.devicePixelRatio || 1.0);
      const w = Math.max(120, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(100, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // Dark optical-bench grid background
      ctx.fillStyle = '#090c12';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(120, 150, 200, 0.07)';
      ctx.lineWidth = 1;
      const gridStep = 24 * dpr;
      for (let x = (w * 0.5) % gridStep; x < w; x += gridStep) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = (h * 0.5) % gridStep; y < h; y += gridStep) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      const poly = Geometry.extract2DCrossSection(gem, this.azimuthDeg * (Math.PI / 180.0));
      if (!poly || poly.length < 3) {
        ctx.restore();
        return null;
      }

      // Coordinate transform: world (x, y) -> canvas (px, py)
      const scale = Math.min(w * 0.36, h * 0.37);
      const cx = w * 0.5;
      const cy = h * 0.54;
      const toX = (x) => cx + x * scale;
      const toY = (y) => cy - y * scale;

      // Draw gemstone cross-section silhouette
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const px = toX(poly[i][0]);
        const py = toY(poly[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, toY(1.0), 0, toY(-1.0));
      grad.addColorStop(0, 'rgba(95, 165, 255, 0.13)');
      grad.addColorStop(1, 'rgba(45, 95, 180, 0.06)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(170, 210, 255, 0.65)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();

      // Build edge list with outward normals
      const edges = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 1e-5) continue;
        // Ensure outward normal (pointing away from origin (0,0))
        let nx = dy / len;
        let ny = -dx / len;
        const midDot = nx * (a[0] + b[0]) * 0.5 + ny * (a[1] + b[1]) * 0.5;
        if (midDot < 0) { nx = -nx; ny = -ny; }
        edges.push({ a, b, nx, ny });
      }

      const mat = Materials.MATERIALS[matId] || Materials.MATERIALS.diamond;
      const metrics = Materials.computeOpticalMetrics(mat, matOverrides);

      // Trace rays!
      const wavelengths = this.beamMode === 'laser'
        ? [410, 455, 515, 575, 635, 685]
        : [435, 555, 670];

      const offsets = this.beamMode === 'laser'
        ? [this.beamOffset]
        : [-0.78, -0.52, -0.26, 0.26, 0.52, 0.78];

      const incRad = this.beamAngleDeg * (Math.PI / 180.0);
      const rdInit = [Math.sin(incRad), -Math.cos(incRad)];

      let stats = { tirCount: 0, returnedUp: false, exitSpreadDeg: 0 };
      const exitAngles = [];

      ctx.globalCompositeOperation = 'lighter';

      for (const xStart of offsets) {
        const roInit = [xStart - rdInit[0] * 1.6, 1.35];

        // Draw incoming white collimated beam down to first surface hit
        const firstHit = this._intersectPoly(roInit, rdInit, edges, -1);
        if (!firstHit) continue;

        ctx.beginPath();
        ctx.moveTo(toX(roInit[0]), toY(roInit[1]));
        ctx.lineTo(toX(firstHit.p[0]), toY(firstHit.p[1]));
        ctx.strokeStyle = 'rgba(240, 246, 255, 0.75)';
        ctx.lineWidth = (this.beamMode === 'laser' ? 2.0 : 1.2) * dpr;
        ctx.stroke();

        // Trace each spectral wavelength (and o/e birefringent eigenmodes if enabled!)
        const modes = (mat.birefringent && this.showBirefSplit && Math.abs(metrics.birefringence) > 1e-4)
          ? ['o', 'e']
          : ['o'];

        for (const lam of wavelengths) {
          for (const mode of modes) {
            const nCrystal = mode === 'o' ? metrics.evalO(lam) : metrics.evalE(lam);
            const traceRes = this._traceSingle2DRay(firstHit, rdInit, nCrystal, edges);

            ctx.beginPath();
            ctx.moveTo(toX(firstHit.p[0]), toY(firstHit.p[1]));
            for (const pt of traceRes.points) {
              ctx.lineTo(toX(pt[0]), toY(pt[1]));
            }
            ctx.strokeStyle = Materials.wavelengthToCSS(lam, mode === 'e' ? 0.58 : 0.78);
            ctx.setLineDash(mode === 'e' ? [4 * dpr, 3 * dpr] : []);
            ctx.lineWidth = (this.beamMode === 'laser' ? 1.55 : 1.05) * dpr;
            ctx.stroke();
            ctx.setLineDash([]);

            if (lam === wavelengths[0] && mode === 'o') {
              stats.tirCount = traceRes.tirBounces;
            }
            if (traceRes.exitDir) {
              if (traceRes.exitDir[1] > 0) stats.returnedUp = true;
              if (offsets.length === 1 && mode === 'o') {
                exitAngles.push(Math.atan2(traceRes.exitDir[0], traceRes.exitDir[1]) * (180 / Math.PI));
              }
            }
          }
        }
      }

      ctx.globalCompositeOperation = 'source-over';

      if (exitAngles.length >= 2) {
        stats.exitSpreadDeg = Math.abs(exitAngles[exitAngles.length - 1] - exitAngles[0]);
      }

      // Small HUD annotation inside 2D bench
      ctx.fillStyle = 'rgba(185, 205, 235, 0.78)';
      ctx.font = `${Math.round(10.5 * dpr)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.fillText(
        `θc = ${metrics.criticalAngleDeg.toFixed(1)}°` +
        (offsets.length === 1 ? `  |  TIR: ${stats.tirCount}  |  Δθ fire: ${stats.exitSpreadDeg.toFixed(2)}°` : ''),
        8 * dpr,
        h - 8 * dpr
      );

      ctx.restore();
      return stats;
    }

    _intersectPoly(ro, rd, edges, ignoreEdgeIdx) {
      let bestT = Infinity;
      let bestHit = null;
      for (let i = 0; i < edges.length; i++) {
        if (i === ignoreEdgeIdx) continue;
        const e = edges[i];
        // Ray ro + t*rd = a + u*(b - a)
        const vx = e.b[0] - e.a[0];
        const vy = e.b[1] - e.a[1];
        const det = rd[0] * (-vy) - rd[1] * (-vx);
        if (Math.abs(det) < 1e-8) continue;
        const rx = e.a[0] - ro[0];
        const ry = e.a[1] - ro[1];
        const t = (rx * (-vy) - ry * (-vx)) / det;
        const u = (rd[0] * ry - rd[1] * rx) / det;
        if (t > 1e-5 && t < bestT && u >= -1e-4 && u <= 1.0001) {
          bestT = t;
          bestHit = {
            t,
            p: [ro[0] + t * rd[0], ro[1] + t * rd[1]],
            nx: e.nx,
            ny: e.ny,
            edgeIdx: i
          };
        }
      }
      return bestHit;
    }

    _refract2D(ix, iy, nx, ny, eta) {
      const cosI = -(ix * nx + iy * ny);
      const sin2T = eta * eta * (1.0 - cosI * cosI);
      if (sin2T > 1.0) return null; // TIR!
      const cosT = Math.sqrt(Math.max(0.0, 1.0 - sin2T));
      return [
        eta * ix + (eta * cosI - cosT) * nx,
        eta * iy + (eta * cosI - cosT) * ny
      ];
    }

    _reflect2D(ix, iy, nx, ny) {
      const dot = ix * nx + iy * ny;
      return [ix - 2.0 * dot * nx, iy - 2.0 * dot * ny];
    }

    _traceSingle2DRay(entryHit, rdAir, nCrystal, edges) {
      const points = [];
      let rd = this._refract2D(rdAir[0], rdAir[1], entryHit.nx, entryHit.ny, 1.00029 / nCrystal);
      if (!rd) {
        const refl = this._reflect2D(rdAir[0], rdAir[1], entryHit.nx, entryHit.ny);
        points.push([entryHit.p[0] + refl[0] * 1.4, entryHit.p[1] + refl[1] * 1.4]);
        return { points, tirBounces: 0, exitDir: refl };
      }

      let currP = entryHit.p;
      let currEdge = entryHit.edgeIdx;
      let tirBounces = 0;
      let exitDir = null;

      for (let b = 0; b < 12; b++) {
        const hit = this._intersectPoly(currP, rd, edges, currEdge);
        if (!hit) break;
        points.push(hit.p);

        // Inward normal is (-hit.nx, -hit.ny)
        const inNx = -hit.nx;
        const inNy = -hit.ny;
        const transmitted = this._refract2D(rd[0], rd[1], inNx, inNy, nCrystal / 1.00029);
        if (!transmitted) {
          // Total Internal Reflection!
          tirBounces++;
          rd = this._reflect2D(rd[0], rd[1], inNx, inNy);
          currP = hit.p;
          currEdge = hit.edgeIdx;
        } else {
          exitDir = transmitted;
          points.push([hit.p[0] + transmitted[0] * 1.5, hit.p[1] + transmitted[1] * 1.5]);
          break;
        }
      }

      return { points, tirBounces, exitDir };
    }
  }

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.OpticalBench2D = OpticalBench2D;
})(window);
