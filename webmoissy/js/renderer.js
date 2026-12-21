/**
 * WebMoissy — Progressive WebGL2 3D Spectral Path-Tracing Renderer
 *
 * Features non-blocking KHR_parallel_shader_compile startup, 1D RGBA32F plane data texture,
 * bounding-sphere ray culling, and adaptive high-DPI framebuffer sizing so page load and
 * interaction never block the browser UI thread.
 */
(function (global) {
  'use strict';

  const Shaders = global.WebMoissy.Shaders;
  const Materials = global.WebMoissy.Materials;
  const RayVisualizer3D = global.WebMoissy.RayVisualizer3D;

  class RayTracerRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      if (!gl) {
        throw new Error('WebGL2 is required for real-time 3D spectral ray tracing.');
      }
      this.gl = gl;

      this.extColorFloat = gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('OES_texture_float_linear');
      this.extParallelCompile = gl.getExtension('KHR_parallel_shader_compile');

      // Kick off shader compilation asynchronously (non-blocking when KHR_parallel_shader_compile is present!)
      this.programsReady = false;
      this.shaderError = null;
      this._pendingPrograms = [
        this._startProgramAsync('traceProg', Shaders.FULLSCREEN_VERT, Shaders.TRACE_FRAG),
        this._startProgramAsync('displayProg', Shaders.FULLSCREEN_VERT, Shaders.DISPLAY_FRAG),
        this._startProgramAsync('wireProg', Shaders.WIRE_VERT, Shaders.WIRE_FRAG),
        this._startProgramAsync('beam3dProg', Shaders.BEAM3D_VERT, Shaders.BEAM3D_FRAG)
      ];

      this.emptyVAO = gl.createVertexArray();

      // 1D RGBA32F Plane Data Texture (64 x 1) — Core WebGL2 mandatory format with NEAREST + texelFetch
      this.planeDataArray = new Float32Array(64 * 4);
      this.planeTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.planeTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 64, 1, 0, gl.RGBA, gl.FLOAT, this.planeDataArray);
      gl.bindTexture(gl.TEXTURE_2D, null);

      // Wireframe VAO
      this.wireVAO = gl.createVertexArray();
      this.wireVBO = gl.createBuffer();
      this.wireVertexCount = 0;
      gl.bindVertexArray(this.wireVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.wireVBO);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      // 3D Colored Ray-Tree / 3D ASET Dome VAO
      this.beamVAO = gl.createVertexArray();
      this.beamVBO = gl.createBuffer();
      gl.bindVertexArray(this.beamVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamVBO);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);

      this.rayVis3D = new RayVisualizer3D();
      this.asetDomeVerts = this.rayVis3D.buildASETDomeVertices(2.35);

      this.fbos = [null, null];
      this.texs = [null, null];
      this.fboWidth = 0;
      this.fboHeight = 0;
      this.fboInternalFormat = gl.RGBA8;
      this.fboType = gl.UNSIGNED_BYTE;
      this.pingIndex = 0;
      this.frameIndex = 0;

      this.camera = {
        theta: 0.48,
        phi: 0.92,
        distance: 4.55,
        fovDeg: 35.0,
        orthoMode: false,
        orthoScale: 1.38
      };

      this.state = {
        viewMode: 0,
        primaryMatId: 'diamond',
        secondaryMatId: 'moissanite_6h',
        matOverrides: {
          iorOffset: 0.0,
          dispersionScale: 1.0,
          birefScale: 1.0,
          opticAxisTiltDeg: null,
          opticAxisAzimuthDeg: 25.0
        },
        polarMode: 0,
        envPreset: 0,
        envRotationDeg: 18.0,
        envIntensity: 1.18,
        fireBoost: 1.0,
        exposure: 1.15,
        maxBounces: 16,
        maxSpp: 1,
        sppPinned: true,
        frostedGirdle: false,
        showStage: true,
        asetBacklight: 0,
        asetSurfaceGlare: 0,
        splitEnabled: false,
        splitX: 0.50,
        showWireframe: false,
        autoScintillate: false,
        inverted: false,
        renderScale: 1.0
      };

      this.gem = null;
      this.boundRadius2 = 2.25;
      this.stageY = -0.68;
      this.gemTiltAnimTime = 0.0;
      this.gemRotMatrix = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      this.gemRotInvMatrix = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

      this.traceLocs = null;
      this.dispLocs = null;
      this.wireLocs = null;
      this.beamLocs = null;

      this.readbackBuf = null;
      this.lastAsetMetrics = { red: 0, green: 0, blue: 0, leakage: 0, valid: false };
    }

    _startProgramAsync(propName, vsSrc, fsSrc) {
      const gl = this.gl;
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSrc);
      gl.compileShader(vs);

      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);

      return { propName, prog, vs, fs };
    }

    _pollProgramsReady() {
      if (this.programsReady) return true;
      if (this.shaderError) return false;

      const gl = this.gl;
      if (this.extParallelCompile) {
        for (const item of this._pendingPrograms) {
          const done = gl.getProgramParameter(item.prog, this.extParallelCompile.COMPLETION_STATUS_KHR);
          if (!done) return false;
        }
      }

      for (const item of this._pendingPrograms) {
        if (!gl.getProgramParameter(item.prog, gl.LINK_STATUS)) {
          const vsLog = gl.getShaderInfoLog(item.vs) || '';
          const fsLog = gl.getShaderInfoLog(item.fs) || '';
          const pLog = gl.getProgramInfoLog(item.prog) || '';
          this.shaderError = `Shader Error (${item.propName}):\n${vsLog}\n${fsLog}\n${pLog}`;
          console.error(this.shaderError);
          return false;
        }
        gl.deleteShader(item.vs);
        gl.deleteShader(item.fs);
        this[item.propName] = item.prog;
      }

      this._pendingPrograms = null;
      this._cacheAllUniforms();
      this.programsReady = true;
      return true;
    }

    _cacheAllUniforms() {
      const gl = this.gl;
      const p = this.traceProg;
      const loc = (name) => gl.getUniformLocation(p, name);

      this.traceLocs = {
        u_prevAccum: loc('u_prevAccum'),
        u_planeTex: loc('u_planeTex'),
        u_frameIndex: loc('u_frameIndex'),
        u_resolution: loc('u_resolution'),
        u_camPos: loc('u_camPos'),
        u_camForward: loc('u_camForward'),
        u_camRight: loc('u_camRight'),
        u_camUp: loc('u_camUp'),
        u_fovTan: loc('u_fovTan'),
        u_orthoMode: loc('u_orthoMode'),
        u_orthoScale: loc('u_orthoScale'),
        u_planeCount: loc('u_planeCount'),
        u_boundRadius2: loc('u_boundRadius2'),
        u_useCylinder: loc('u_useCylinder'),
        u_cylRadius: loc('u_cylRadius'),
        u_useSphere: loc('u_useSphere'),
        u_sphereRadius: loc('u_sphereRadius'),
        u_frostedGirdle: loc('u_frostedGirdle'),
        u_stoneScaleMm: loc('u_stoneScaleMm'),
        u_gemRot: loc('u_gemRot'),
        u_gemRotInv: loc('u_gemRotInv'),
        u_showStage: loc('u_showStage'),
        u_stageY: loc('u_stageY'),
        u_matDispModel0: loc('u_matDispModel[0]'),
        u_matDispModel1: loc('u_matDispModel[1]'),
        u_matCoeffO_A0: loc('u_matCoeffO_A[0]'),
        u_matCoeffO_A1: loc('u_matCoeffO_A[1]'),
        u_matCoeffO_B0: loc('u_matCoeffO_B[0]'),
        u_matCoeffO_B1: loc('u_matCoeffO_B[1]'),
        u_matCoeffE_A0: loc('u_matCoeffE_A[0]'),
        u_matCoeffE_A1: loc('u_matCoeffE_A[1]'),
        u_matCoeffE_B0: loc('u_matCoeffE_B[0]'),
        u_matCoeffE_B1: loc('u_matCoeffE_B[1]'),
        u_matBiref0: loc('u_matBiref[0]'),
        u_matBiref1: loc('u_matBiref[1]'),
        u_matOpticAxis0: loc('u_matOpticAxis[0]'),
        u_matOpticAxis1: loc('u_matOpticAxis[1]'),
        u_matAbsorption0: loc('u_matAbsorption[0]'),
        u_matAbsorption1: loc('u_matAbsorption[1]'),
        u_matOverrides0: loc('u_matOverrides[0]'),
        u_matOverrides1: loc('u_matOverrides[1]'),
        u_polarMode: loc('u_polarMode'),
        u_viewMode: loc('u_viewMode'),
        u_envPreset: loc('u_envPreset'),
        u_envRotation: loc('u_envRotation'),
        u_envIntensity: loc('u_envIntensity'),
        u_fireBoost: loc('u_fireBoost'),
        u_maxBounces: loc('u_maxBounces'),
        u_asetBacklight: loc('u_asetBacklight'),
        u_asetSurfaceGlare: loc('u_asetSurfaceGlare'),
        u_splitEnabled: loc('u_splitEnabled'),
        u_splitX: loc('u_splitX')
      };

      this.dispLocs = {
        u_accumTex: gl.getUniformLocation(this.displayProg, 'u_accumTex'),
        u_viewMode: gl.getUniformLocation(this.displayProg, 'u_viewMode'),
        u_exposure: gl.getUniformLocation(this.displayProg, 'u_exposure'),
        u_splitEnabled: gl.getUniformLocation(this.displayProg, 'u_splitEnabled'),
        u_splitX: gl.getUniformLocation(this.displayProg, 'u_splitX'),
        u_resolution: gl.getUniformLocation(this.displayProg, 'u_resolution')
      };

      this.wireLocs = {
        u_camPos: gl.getUniformLocation(this.wireProg, 'u_camPos'),
        u_camForward: gl.getUniformLocation(this.wireProg, 'u_camForward'),
        u_camRight: gl.getUniformLocation(this.wireProg, 'u_camRight'),
        u_camUp: gl.getUniformLocation(this.wireProg, 'u_camUp'),
        u_fovTan: gl.getUniformLocation(this.wireProg, 'u_fovTan'),
        u_orthoMode: gl.getUniformLocation(this.wireProg, 'u_orthoMode'),
        u_orthoScale: gl.getUniformLocation(this.wireProg, 'u_orthoScale'),
        u_aspect: gl.getUniformLocation(this.wireProg, 'u_aspect'),
        u_gemRot: gl.getUniformLocation(this.wireProg, 'u_gemRot'),
        u_wireColor: gl.getUniformLocation(this.wireProg, 'u_wireColor')
      };

      this.beamLocs = {
        u_camPos: gl.getUniformLocation(this.beam3dProg, 'u_camPos'),
        u_camForward: gl.getUniformLocation(this.beam3dProg, 'u_camForward'),
        u_camRight: gl.getUniformLocation(this.beam3dProg, 'u_camRight'),
        u_camUp: gl.getUniformLocation(this.beam3dProg, 'u_camUp'),
        u_fovTan: gl.getUniformLocation(this.beam3dProg, 'u_fovTan'),
        u_orthoMode: gl.getUniformLocation(this.beam3dProg, 'u_orthoMode'),
        u_orthoScale: gl.getUniformLocation(this.beam3dProg, 'u_orthoScale'),
        u_aspect: gl.getUniformLocation(this.beam3dProg, 'u_aspect')
      };
    }

    _ensureFBOs(width, height) {
      if (this.fboWidth === width && this.fboHeight === height && this.fbos[0]) return;
      const gl = this.gl;
      for (let i = 0; i < 2; i++) {
        if (this.fbos[i]) gl.deleteFramebuffer(this.fbos[i]);
        if (this.texs[i]) gl.deleteTexture(this.texs[i]);
      }

      const candidates = [];
      if (this.extColorFloat) {
        // Prefer RGBA16F first for 2x faster memory bandwidth on integrated/laptop GPUs, fallback RGBA32F -> RGBA8
        candidates.push({ internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
        candidates.push({ internalFormat: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT });
      }
      candidates.push({ internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE });

      let chosen = candidates[candidates.length - 1];
      for (const cand of candidates) {
        const testTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, testTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, cand.internalFormat, 16, 16, 0, cand.format, cand.type, null);
        const testFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, testFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, testTex, 0);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(testFbo);
        gl.deleteTexture(testTex);
        if (status === gl.FRAMEBUFFER_COMPLETE) {
          chosen = cand;
          break;
        }
      }

      this.fboInternalFormat = chosen.internalFormat;
      this.fboType = chosen.type;

      for (let i = 0; i < 2; i++) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, chosen.internalFormat, width, height, 0, chosen.format, chosen.type, null);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.texs[i] = tex;
        this.fbos[i] = fbo;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.fboWidth = width;
      this.fboHeight = height;
      this.resetAccumulation();
    }

    setGem(gem) {
      this.gem = gem;
      this.stageY = (this.state.inverted ? -gem.bounds.maxY : gem.bounds.minY) - 0.035;

      // Compute tight squared bounding sphere radius with small safety margin
      const maxYAbs = Math.max(Math.abs(gem.bounds.minY), Math.abs(gem.bounds.maxY));
      const rBound = gem.useSphere
        ? (gem.sphereRadius + 0.04)
        : (Math.hypot(gem.bounds.halfW, gem.bounds.halfL, maxYAbs) + 0.06);
      this.boundRadius2 = rBound * rBound;

      // Upload planes into 1D RGBA32F texture once per geometry update
      this.planeDataArray.fill(0);
      const count = Math.min(64, gem.planes.length);
      for (let i = 0; i < count; i++) {
        const pl = gem.planes[i];
        this.planeDataArray[i * 4 + 0] = pl.n[0];
        this.planeDataArray[i * 4 + 1] = pl.n[1];
        this.planeDataArray[i * 4 + 2] = pl.n[2];
        this.planeDataArray[i * 4 + 3] = pl.d;
      }

      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.planeTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RGBA, gl.FLOAT, this.planeDataArray);
      gl.bindTexture(gl.TEXTURE_2D, null);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.wireVBO);
      gl.bufferData(gl.ARRAY_BUFFER, gem.wireframePositions, gl.STATIC_DRAW);
      this.wireVertexCount = gem.wireframePositions.length / 3;
      this.resetAccumulation();
    }

    resetAccumulation() {
      this.frameIndex = 0;
      this.lastAsetMetrics.valid = false;
    }

    snapFaceUp(orthoForScope) {
      this.camera.phi = 0.0001;
      this.camera.theta = 0.0;
      this.camera.distance = 4.25;
      if (orthoForScope !== undefined) this.camera.orthoMode = Boolean(orthoForScope);
      this.resetAccumulation();
    }

    snapThreeQuarterView() {
      this.camera.phi = 0.92;
      this.camera.theta = 0.48;
      this.camera.distance = 4.55;
      this.camera.orthoMode = false;
      this.resetAccumulation();
    }

    snapProfileView() {
      this.camera.phi = Math.PI * 0.485;
      this.camera.theta = 0.0;
      this.camera.distance = 4.45;
      this.camera.orthoMode = false;
      this.resetAccumulation();
    }

    screenToWorldRay(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2.0 - 1.0;
      const ny = 1.0 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2.0;
      const aspect = rect.width / Math.max(1, rect.height);
      const cam = this._computeCameraBasis();
      if (this.camera.orthoMode) {
        const ro = [
          cam.pos[0] + cam.right[0] * nx * aspect * this.camera.orthoScale + cam.up[0] * ny * this.camera.orthoScale,
          cam.pos[1] + cam.right[1] * nx * aspect * this.camera.orthoScale + cam.up[1] * ny * this.camera.orthoScale,
          cam.pos[2] + cam.right[2] * nx * aspect * this.camera.orthoScale + cam.up[2] * ny * this.camera.orthoScale
        ];
        return { ro, rd: cam.fwd };
      }
      const fovTan = Math.tan((this.camera.fovDeg * 0.5) * (Math.PI / 180.0));
      const rx = cam.fwd[0] + cam.right[0] * nx * aspect * fovTan + cam.up[0] * ny * fovTan;
      const ry = cam.fwd[1] + cam.right[1] * nx * aspect * fovTan + cam.up[1] * ny * fovTan;
      const rz = cam.fwd[2] + cam.right[2] * nx * aspect * fovTan + cam.up[2] * ny * fovTan;
      const l = Math.hypot(rx, ry, rz) || 1.0;
      return { ro: cam.pos, rd: [rx / l, ry / l, rz / l] };
    }

    _computeCameraBasis() {
      let maxPhi = Math.PI - 0.01;
      if (this.state.viewMode === 0 && this.state.showStage) {
        maxPhi = Math.PI * 0.495;
      }
      const phi = Math.max(0.0001, Math.min(maxPhi, this.camera.phi));
      const theta = this.camera.theta;
      const dist = this.camera.distance;

      const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
      const sinTheta = Math.sin(theta), cosTheta = Math.cos(theta);
      const targetY = (this.state.viewMode === 0 && this.state.showStage && phi > 0.25) ? -0.10 : 0.0;

      const pos = [
        dist * sinPhi * sinTheta,
        targetY + dist * cosPhi,
        dist * sinPhi * cosTheta
      ];

      const dx = -pos[0], dy = targetY - pos[1], dz = -pos[2];
      const fwdLen = Math.hypot(dx, dy, dz) || 1.0;
      const fwd = [dx / fwdLen, dy / fwdLen, dz / fwdLen];
      const right = [cosTheta, 0.0, -sinTheta];
      const up = [
        right[1] * fwd[2] - right[2] * fwd[1],
        right[2] * fwd[0] - right[0] * fwd[2],
        right[0] * fwd[1] - right[1] * fwd[0]
      ];
      return { pos, fwd, right, up };
    }

    _updateGemRotation(dtSec) {
      const invSign = this.state.inverted ? -1.0 : 1.0;
      if (!this.state.autoScintillate) {
        this.gemRotMatrix.set([1, 0, 0, 0, invSign, 0, 0, 0, invSign]);
        this.gemRotInvMatrix.set([1, 0, 0, 0, invSign, 0, 0, 0, invSign]);
        return;
      }
      this.gemTiltAnimTime += dtSec;
      const ry = this.gemTiltAnimTime * 0.48;
      const rx = this.state.showStage ? 0.0 : Math.sin(this.gemTiltAnimTime * 1.35) * 0.14;

      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cx = Math.cos(rx), sx = Math.sin(rx);

      // Multiply R_turntable * diag(1, invSign, invSign) for clean upright or inverted 180° rotation
      const m00 = cy,       m01 = 0,               m02 = -sy * invSign;
      const m10 = sy * sx,  m11 = cx * invSign,    m12 = cy * sx * invSign;
      const m20 = sy * cx,  m21 = -sx * invSign,   m22 = cy * cx * invSign;

      this.gemRotMatrix.set([m00, m01, m02, m10, m11, m12, m20, m21, m22]);
      this.gemRotInvMatrix.set([m00, m10, m20, m01, m11, m21, m02, m12, m22]);
      this.resetAccumulation();
    }

    setInverted(inverted) {
      this.state.inverted = Boolean(inverted);
      if (this.gem) {
        this.stageY = (this.state.inverted ? -this.gem.bounds.maxY : this.gem.bounds.minY) - 0.035;
      }
      this._updateGemRotation(0.0);
      this.resetAccumulation();
    }

    _uploadMaterialUniforms(slot, matId, useOverrides) {
      const gl = this.gl;
      const L = this.traceLocs;
      const mat = Materials.MATERIALS[matId] || Materials.MATERIALS.diamond;
      const s = slot === 0 ? '0' : '1';

      gl.uniform1i(L['u_matDispModel' + s], mat.dispModel);
      gl.uniform4f(L['u_matCoeffO_A' + s], mat.coeffO[0], mat.coeffO[1], mat.coeffO[2], mat.coeffO[3]);
      gl.uniform2f(L['u_matCoeffO_B' + s], mat.coeffO[4], mat.coeffO[5]);
      gl.uniform4f(L['u_matCoeffE_A' + s], mat.coeffE[0], mat.coeffE[1], mat.coeffE[2], mat.coeffE[3]);
      gl.uniform2f(L['u_matCoeffE_B' + s], mat.coeffE[4], mat.coeffE[5]);
      gl.uniform1i(L['u_matBiref' + s], mat.birefringent ? 1 : 0);

      const tiltDeg = (useOverrides && this.state.matOverrides.opticAxisTiltDeg !== null)
        ? this.state.matOverrides.opticAxisTiltDeg
        : mat.opticAxisTiltDeg;
      const azDeg = useOverrides ? this.state.matOverrides.opticAxisAzimuthDeg : mat.opticAxisAzimuthDeg;
      const tRad = tiltDeg * (Math.PI / 180), aRad = azDeg * (Math.PI / 180);
      gl.uniform3f(
        L['u_matOpticAxis' + s],
        Math.sin(tRad) * Math.cos(aRad),
        Math.cos(tRad),
        Math.sin(tRad) * Math.sin(aRad)
      );

      gl.uniform3f(L['u_matAbsorption' + s], mat.absorptionRGB[0], mat.absorptionRGB[1], mat.absorptionRGB[2]);
      if (useOverrides) {
        gl.uniform3f(
          L['u_matOverrides' + s],
          this.state.matOverrides.iorOffset,
          this.state.matOverrides.dispersionScale,
          this.state.matOverrides.birefScale
        );
      } else {
        gl.uniform3f(L['u_matOverrides' + s], 0.0, 1.0, 1.0);
      }
    }

    _draw3DBeamsBuffer(vertsFloat32, cam, fovTan, aspect, additive) {
      if (!vertsFloat32 || vertsFloat32.length < 14) return;
      const gl = this.gl;
      gl.enable(gl.BLEND);
      if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(this.beam3dProg);
      gl.uniform3fv(this.beamLocs.u_camPos, cam.pos);
      gl.uniform3fv(this.beamLocs.u_camForward, cam.fwd);
      gl.uniform3fv(this.beamLocs.u_camRight, cam.right);
      gl.uniform3fv(this.beamLocs.u_camUp, cam.up);
      gl.uniform1f(this.beamLocs.u_fovTan, fovTan);
      gl.uniform1i(this.beamLocs.u_orthoMode, this.camera.orthoMode ? 1 : 0);
      gl.uniform1f(this.beamLocs.u_orthoScale, this.camera.orthoScale);
      gl.uniform1f(this.beamLocs.u_aspect, aspect);

      gl.bindVertexArray(this.beamVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamVBO);
      gl.bufferData(gl.ARRAY_BUFFER, vertsFloat32, gl.STREAM_DRAW);
      gl.drawArrays(gl.LINES, 0, vertsFloat32.length / 7);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }

    renderFrame(dtSec) {
      if (!this.gem) return;
      if (!this._pollProgramsReady()) return;

      const gl = this.gl;
      const cssW = Math.max(64, this.canvas.clientWidth);
      const cssH = Math.max(64, this.canvas.clientHeight);
      const rawDpr = Math.min(1.75, (window.devicePixelRatio || 1.0) * this.state.renderScale);
      // Cap maximum backing dimension at 1600px so 4K screens render at locked 60+ FPS without GPU TDR stalls
      const maxDimScale = Math.min(1.0, 1600 / Math.max(cssW * rawDpr, cssH * rawDpr));
      const effScale = rawDpr * maxDimScale;

      const dispW = Math.max(64, Math.floor(cssW * effScale));
      const dispH = Math.max(64, Math.floor(cssH * effScale));
      if (this.canvas.width !== dispW || this.canvas.height !== dispH) {
        this.canvas.width = dispW;
        this.canvas.height = dispH;
      }
      this._ensureFBOs(dispW, dispH);
      this._updateGemRotation(dtSec);

      const cam = this._computeCameraBasis();
      const fovTan = Math.tan((this.camera.fovDeg * 0.5) * (Math.PI / 180.0));
      const aspect = dispW / Math.max(1, dispH);

      if (this.frameIndex < this.state.maxSpp) {
        const readIdx = this.pingIndex;
        const writeIdx = 1 - this.pingIndex;

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[writeIdx]);
        gl.viewport(0, 0, dispW, dispH);
        gl.useProgram(this.traceProg);

        const L = this.traceLocs;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texs[readIdx]);
        gl.uniform1i(L.u_prevAccum, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.planeTex);
        gl.uniform1i(L.u_planeTex, 1);

        gl.uniform1i(L.u_frameIndex, this.frameIndex);
        gl.uniform2f(L.u_resolution, dispW, dispH);

        gl.uniform3fv(L.u_camPos, cam.pos);
        gl.uniform3fv(L.u_camForward, cam.fwd);
        gl.uniform3fv(L.u_camRight, cam.right);
        gl.uniform3fv(L.u_camUp, cam.up);
        gl.uniform1f(L.u_fovTan, fovTan);
        gl.uniform1i(L.u_orthoMode, this.camera.orthoMode ? 1 : 0);
        gl.uniform1f(L.u_orthoScale, this.camera.orthoScale);

        gl.uniform1i(L.u_planeCount, Math.min(64, this.gem.planes.length));
        gl.uniform1f(L.u_boundRadius2, this.boundRadius2);
        gl.uniform1i(L.u_useCylinder, this.gem.useCylinder ? 1 : 0);
        gl.uniform1f(L.u_cylRadius, this.gem.cylRadius);
        gl.uniform1i(L.u_useSphere, this.gem.useSphere ? 1 : 0);
        gl.uniform1f(L.u_sphereRadius, this.gem.sphereRadius || 0.0);
        gl.uniform1i(L.u_frostedGirdle, this.state.frostedGirdle ? 1 : 0);
        gl.uniform1f(L.u_stoneScaleMm, this.gem.stoneWidthMm * 0.5);
        gl.uniformMatrix3fv(L.u_gemRot, false, this.gemRotMatrix);
        gl.uniformMatrix3fv(L.u_gemRotInv, false, this.gemRotInvMatrix);

        gl.uniform1i(L.u_showStage, this.state.showStage ? 1 : 0);
        gl.uniform1f(L.u_stageY, this.stageY);

        this._uploadMaterialUniforms(0, this.state.primaryMatId, true);
        this._uploadMaterialUniforms(1, this.state.secondaryMatId, false);
        gl.uniform1i(L.u_polarMode, this.state.polarMode);

        gl.uniform1i(L.u_viewMode, this.state.viewMode);
        gl.uniform1i(L.u_envPreset, this.state.envPreset);
        gl.uniform1f(L.u_envRotation, this.state.envRotationDeg * (Math.PI / 180.0));
        gl.uniform1f(L.u_envIntensity, this.state.envIntensity);
        gl.uniform1f(L.u_fireBoost, this.state.fireBoost);
        gl.uniform1i(L.u_maxBounces, Math.min(24, this.state.maxBounces));
        gl.uniform1i(L.u_asetBacklight, this.state.asetBacklight);
        gl.uniform1i(L.u_asetSurfaceGlare, this.state.asetSurfaceGlare);
        gl.uniform1i(L.u_splitEnabled, this.state.splitEnabled ? 1 : 0);
        gl.uniform1f(L.u_splitX, this.state.splitX);

        gl.bindVertexArray(this.emptyVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        this.pingIndex = writeIdx;
        this.frameIndex++;
      }

      // Pass 2: Display Tone-Mapping
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, dispW, dispH);
      gl.useProgram(this.displayProg);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texs[this.pingIndex]);
      gl.uniform1i(this.dispLocs.u_accumTex, 0);
      gl.uniform1i(this.dispLocs.u_viewMode, this.state.viewMode);
      gl.uniform1f(this.dispLocs.u_exposure, this.state.exposure);
      gl.uniform1i(this.dispLocs.u_splitEnabled, this.state.splitEnabled ? 1 : 0);
      gl.uniform1f(this.dispLocs.u_splitX, this.state.splitX);
      gl.uniform2f(this.dispLocs.u_resolution, dispW, dispH);

      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (this.state.viewMode === 1 && (this.frameIndex === 12 || this.frameIndex === 48)) {
        this._computeASETReadout(dispW, dispH);
      }

      if (this.state.showWireframe && this.wireVertexCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.wireProg);
        gl.uniform3fv(this.wireLocs.u_camPos, cam.pos);
        gl.uniform3fv(this.wireLocs.u_camForward, cam.fwd);
        gl.uniform3fv(this.wireLocs.u_camRight, cam.right);
        gl.uniform3fv(this.wireLocs.u_camUp, cam.up);
        gl.uniform1f(this.wireLocs.u_fovTan, fovTan);
        gl.uniform1i(this.wireLocs.u_orthoMode, this.camera.orthoMode ? 1 : 0);
        gl.uniform1f(this.wireLocs.u_orthoScale, this.camera.orthoScale);
        gl.uniform1f(this.wireLocs.u_aspect, aspect);
        gl.uniformMatrix3fv(this.wireLocs.u_gemRot, false, this.gemRotMatrix);
        gl.uniform4f(
          this.wireLocs.u_wireColor,
          this.state.viewMode === 1 ? 1.0 : 0.65,
          this.state.viewMode === 1 ? 1.0 : 0.85,
          1.0,
          0.32
        );
        gl.bindVertexArray(this.wireVAO);
        gl.drawArrays(gl.LINES, 0, this.wireVertexCount);
        gl.disable(gl.BLEND);
      }

      if (this.state.viewMode === 1 && this.rayVis3D.showAsetDome3D) {
        this._draw3DBeamsBuffer(this.asetDomeVerts, cam, fovTan, aspect, false);
      }

      if (this.rayVis3D.enabled) {
        const beamVerts = this.rayVis3D.build3DRayVertices(
          this.gem,
          this.gemRotMatrix,
          this.gemRotInvMatrix,
          this.state.primaryMatId,
          this.state.matOverrides,
          this.stageY,
          this.state.viewMode === 0 && this.state.showStage
        );
        this._draw3DBeamsBuffer(beamVerts, cam, fovTan, aspect, true);
      }
    }

    _computeASETReadout(w, h) {
      const gl = this.gl;
      const box = Math.min(w, h);
      const x0 = Math.floor((w - box) * 0.5);
      const y0 = Math.floor((h - box) * 0.5);

      const byteLen = box * box * 4;
      if (!this.readbackBuf || this.readbackBuf.length !== byteLen) {
        this.readbackBuf = new Uint8Array(byteLen);
      }
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(x0, y0, box, box, gl.RGBA, gl.UNSIGNED_BYTE, this.readbackBuf);
      } catch (_) {
        return;
      }

      let redCnt = 0, greenCnt = 0, blueCnt = 0, leakCnt = 0, totalHit = 0;
      const stride = 3;

      for (let py = 0; py < box; py += stride) {
        for (let px = 0; px < box; px += stride) {
          const idx = (py * box + px) * 4;
          const r = this.readbackBuf[idx];
          const g = this.readbackBuf[idx + 1];
          const b = this.readbackBuf[idx + 2];

          // Exterior ASET background is (10, 11, 15) in darkfield or (245, 247, 252) in brightfield
          if (this.state.asetBacklight === 0) {
            if (Math.abs(r - 10) <= 2 && Math.abs(g - 11) <= 2 && Math.abs(b - 15) <= 3) continue;
          } else {
            // In brightfield, check radial distance from screen center to exclude exterior corners
            const nx = ((px / box) - 0.5) * 2.0 * this.camera.orthoScale;
            const ny = ((py / box) - 0.5) * 2.0 * this.camera.orthoScale;
            if (Math.abs(nx) > this.gem.bounds.halfW * 1.02 || Math.abs(ny) > this.gem.bounds.halfL * 1.02) continue;
            if (this.gem.useCylinder && (nx * nx + ny * ny) > this.gem.cylRadius * this.gem.cylRadius * 1.02) continue;
            if (this.gem.useSphere && (nx * nx + ny * ny) > this.gem.sphereRadius * this.gem.sphereRadius * 1.02) continue;
          }

          totalHit++;
          if (r > g * 1.35 && r > b * 1.35 && r > 65) redCnt++;
          else if (g > r * 1.25 && g > b * 1.25 && g > 55) greenCnt++;
          else if (b > r * 1.35 && b > g * 1.25 && b > 65) blueCnt++;
          else leakCnt++;
        }
      }

      if (totalHit > 20) {
        this.lastAsetMetrics = {
          red: (redCnt / totalHit) * 100.0,
          green: (greenCnt / totalHit) * 100.0,
          blue: (blueCnt / totalHit) * 100.0,
          leakage: (leakCnt / totalHit) * 100.0,
          valid: true
        };
      }
    }
  }

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.RayTracerRenderer = RayTracerRenderer;
})(window);
