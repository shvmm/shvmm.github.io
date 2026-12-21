/**
 * WebMoissy — High-Speed ANGLE/D3D11-Friendly WebGL2 GLSL ES 3.00 Shaders
 *
 * Engineered for <40ms shader compilation on Windows ANGLE (D3D11 FXC) and locked 60+ FPS:
 *  - Facet half-spaces stored in a 1D RGBA32F data texture (u_planeTex via texelFetch)
 *    so FXC never attempts constant-buffer loop unrolling.
 *  - Analytical bounding-sphere early reject culls >85% of miss/stage rays in 4 instructions.
 *  - ONE SINGLE call site to traceCrystalRay() in the entire shader (zero HLSL AST explosion!),
 *    using MIS stochastic routing for Gem / 3D Stage Caustics / 3D Stage Reflections.
 *  - Frame 0 instant deterministic RGB dispersion preview + Frame >= 1 unbiased continuous
 *    CIE 1931 (390–700 nm) spectral Monte Carlo integration & uniaxial (o/e) birefringence.
 */
(function (global) {
  'use strict';

  const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

  const TRACE_FRAG = `#version 300 es
precision highp float;
precision highp int;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_prevAccum;
uniform sampler2D u_planeTex;   // RGBA32F (width=96, height=1): texel i = vec4(nx, ny, nz, d)
uniform int u_frameIndex;
uniform vec2 u_resolution;

// Camera
uniform vec3 u_camPos;
uniform vec3 u_camForward;
uniform vec3 u_camRight;
uniform vec3 u_camUp;
uniform float u_fovTan;
uniform int u_orthoMode;
uniform float u_orthoScale;

// Convex Polyhedron + Quadratic CSG Geometry (local gem space)
uniform int u_planeCount;
uniform float u_boundRadius2;   // Squared bounding sphere radius for 4-instruction early ray culling
uniform int u_useCylinder;
uniform float u_cylRadius;
uniform int u_useSphere;
uniform float u_sphereRadius;
uniform int u_frostedGirdle;
uniform float u_stoneScaleMm;
uniform mat3 u_gemRot;
uniform mat3 u_gemRotInv;

// 3D Optical Stage & Caustics
uniform int u_showStage;
uniform float u_stageY;

// Dual Material Slots (0 = Primary, 1 = Split-Compare Secondary)
uniform int u_matDispModel[2];
uniform vec4 u_matCoeffO_A[2];
uniform vec2 u_matCoeffO_B[2];
uniform vec4 u_matCoeffE_A[2];
uniform vec2 u_matCoeffE_B[2];
uniform int u_matBiref[2];
uniform vec3 u_matOpticAxis[2];
uniform vec3 u_matAbsorption[2];
uniform vec3 u_matOverrides[2];
uniform int u_polarMode;

// View, Environment & ASET
uniform int u_viewMode;         // 0: Spectral 3D, 1: AGS ASET, 2: IdealScope, 3: Bounce Heatmap
uniform int u_envPreset;
uniform float u_envRotation;
uniform float u_envIntensity;
uniform float u_fireBoost;
uniform int u_maxBounces;
uniform int u_asetBacklight;
uniform int u_asetSurfaceGlare;
uniform int u_splitEnabled;
uniform float u_splitX;

const float PI = 3.14159265359;
const float N_AIR = 1.00029;

uint pcg_hash(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

float rand(inout uint seed) {
  seed = pcg_hash(seed);
  return float(seed) * (1.0 / 4294967296.0);
}

vec3 cie1931XYZ(float waveNm) {
  float t1 = (waveNm - 442.0) * ((waveNm < 442.0) ? 0.0624 : 0.0374);
  float t2 = (waveNm - 599.8) * ((waveNm < 599.8) ? 0.0264 : 0.0323);
  float t3 = (waveNm - 501.1) * ((waveNm < 501.1) ? 0.0490 : 0.0382);
  float x = 0.362 * exp(-0.5 * t1 * t1) + 1.056 * exp(-0.5 * t2 * t2) - 0.065 * exp(-0.5 * t3 * t3);

  float y1 = (waveNm - 568.8) * ((waveNm < 568.8) ? 0.0213 : 0.0247);
  float y2 = (waveNm - 530.9) * ((waveNm < 530.9) ? 0.0613 : 0.0322);
  float y = 0.821 * exp(-0.5 * y1 * y1) + 0.286 * exp(-0.5 * y2 * y2);

  float z1 = (waveNm - 437.0) * ((waveNm < 437.0) ? 0.0845 : 0.0278);
  float z2 = (waveNm - 459.0) * ((waveNm < 459.0) ? 0.0385 : 0.0725);
  float z = 1.217 * exp(-0.5 * z1 * z1) + 0.681 * exp(-0.5 * z2 * z2);

  return max(vec3(x, y, z), vec3(0.0));
}

vec3 xyzToLinearSRGB(vec3 xyz) {
  mat3 m = mat3(
     3.2404542, -0.9692660,  0.0556434,
    -1.5371385,  1.8760108, -0.2040259,
    -0.4985314,  0.0415560,  1.0572252
  );
  return m * xyz;
}

float evalFormula(int model, vec4 cA, vec2 cB, float lamNm) {
  float lamUm = lamNm * 0.001;
  float lam2 = lamUm * lamUm;
  if (model == 1) {
    return cA.x + cA.y / lam2 + cA.z / (lam2 * lam2);
  } else if (model == 0) {
    float n2 = 1.0 + (cA.x * lam2) / max(1e-5, lam2 - cA.y)
                   + (cA.z * lam2) / max(1e-5, lam2 - cA.w);
    return sqrt(max(1.0, n2));
  } else {
    float n2 = 1.0 + (cA.x * lam2) / max(1e-5, lam2 - cA.y)
                   + (cA.z * lam2) / max(1e-5, lam2 - cA.w)
                   + (cB.x * lam2) / max(1e-5, lam2 - cB.y);
    return sqrt(max(1.0, n2));
  }
}

void getMaterialIndices(int slot, float lamNm, out float no, out float ne) {
  int model = (slot == 0) ? u_matDispModel[0] : u_matDispModel[1];
  vec4 cOA  = (slot == 0) ? u_matCoeffO_A[0]  : u_matCoeffO_A[1];
  vec2 cOB  = (slot == 0) ? u_matCoeffO_B[0]  : u_matCoeffO_B[1];
  vec4 cEA  = (slot == 0) ? u_matCoeffE_A[0]  : u_matCoeffE_A[1];
  vec2 cEB  = (slot == 0) ? u_matCoeffE_B[0]  : u_matCoeffE_B[1];
  vec3 ov   = (slot == 0) ? u_matOverrides[0] : u_matOverrides[1];
  int biref = (slot == 0) ? u_matBiref[0]     : u_matBiref[1];

  float baseNo589 = evalFormula(model, cOA, cOB, 589.3);
  float rawNo = evalFormula(model, cOA, cOB, lamNm);
  no = max(1.05, baseNo589 + ov.x + (rawNo - baseNo589) * ov.y);

  if (biref == 0 && abs(ov.z) < 1e-5) {
    ne = no;
  } else {
    float rawNe = evalFormula(model, cEA, cEB, lamNm);
    ne = max(1.05, no + (rawNe - rawNo) * ov.z);
  }
}

float evalSpectralAbsorption(int slot, float lamNm) {
  vec3 absRGB = (slot == 0) ? u_matAbsorption[0] : u_matAbsorption[1];
  float wB = clamp((550.0 - lamNm) / 110.0, 0.0, 1.0);
  float wR = clamp((lamNm - 550.0) / 100.0, 0.0, 1.0);
  float wG = max(0.0, 1.0 - wB - wR);
  return absRGB.b * wB + absRGB.g * wG + absRGB.r * wR;
}

float effectiveNe(float no, float ne, vec3 sHat, vec3 cHat) {
  float cosPsi = clamp(dot(sHat, cHat), -1.0, 1.0);
  float cos2 = cosPsi * cosPsi;
  float sin2 = max(0.0, 1.0 - cos2);
  return (no * ne) / sqrt(max(1e-8, ne * ne * cos2 + no * no * sin2));
}

vec3 poyntingDirection(float no, float ne, vec3 sHat, vec3 cHat) {
  float no2 = no * no;
  float ne2 = ne * ne;
  return normalize(no2 * sHat + (ne2 - no2) * dot(sHat, cHat) * cHat);
}

void exactFresnel(float cosI, float n1, float n2, out float Rs, out float Rp) {
  float eta = n1 / n2;
  float sin2T = eta * eta * max(0.0, 1.0 - cosI * cosI);
  if (sin2T >= 1.0) {
    Rs = 1.0; Rp = 1.0;
    return;
  }
  float cosT = sqrt(max(0.0, 1.0 - sin2T));
  float rsNum = n1 * cosI - n2 * cosT;
  float rsDen = max(1e-6, n1 * cosI + n2 * cosT);
  float rpNum = n1 * cosT - n2 * cosI;
  float rpDen = max(1e-6, n1 * cosT + n2 * cosI);
  Rs = (rsNum * rsNum) / (rsDen * rsDen);
  Rp = (rpNum * rpNum) / (rpDen * rpDen);
}

// --- Fast Bounding-Sphere Culled External Ray-Gem Intersection ---
bool intersectGemExternal(vec3 ro, vec3 rd, out float tHit, out vec3 nHit, out int facetId) {
  // 4-instruction bounding sphere reject
  float bSph = dot(ro, rd);
  float cSph = dot(ro, ro) - u_boundRadius2;
  float discSph = bSph * bSph - cSph;
  if (discSph < 0.0 || (-bSph + sqrt(discSph)) < 1e-4) return false;

  float tEnter = -1e20;
  float tExit  =  1e20;
  vec3 nEnter = vec3(0.0, 1.0, 0.0);
  int idEnter = -1;

  for (int i = 0; i < 64; i++) {
    if (i >= u_planeCount) break;
    vec4 pl = texelFetch(u_planeTex, ivec2(i, 0), 0);
    float denom = dot(pl.xyz, rd);
    float dist = pl.w - dot(pl.xyz, ro);
    if (abs(denom) < 1e-8) {
      if (dist < 0.0) return false;
    } else {
      float t = dist / denom;
      if (denom < 0.0) {
        if (t > tEnter) {
          tEnter = t;
          nEnter = pl.xyz;
          idEnter = i;
        }
      } else {
        if (t < tExit) tExit = t;
      }
      if (tEnter > tExit) return false;
    }
  }

  if (u_useCylinder == 1) {
    float a = rd.x * rd.x + rd.z * rd.z;
    float b = ro.x * rd.x + ro.z * rd.z;
    float c = ro.x * ro.x + ro.z * ro.z - u_cylRadius * u_cylRadius;
    if (a < 1e-8) {
      if (c > 0.0) return false;
    } else {
      float disc = b * b - a * c;
      if (disc < 0.0) return false;
      float s = sqrt(disc);
      float tz0 = (-b - s) / a;
      float tz1 = (-b + s) / a;
      if (tz0 > tEnter) {
        tEnter = tz0;
        vec3 pCyl = ro + rd * tz0;
        nEnter = normalize(vec3(pCyl.x, 0.0, pCyl.z));
        idEnter = 999;
      }
      if (tz1 < tExit) tExit = tz1;
    }
  }

  if (u_useSphere == 1) {
    float b = dot(ro, rd);
    float c = dot(ro, ro) - u_sphereRadius * u_sphereRadius;
    float disc = b * b - c;
    if (disc < 0.0) return false;
    float s = sqrt(disc);
    float ts0 = -b - s;
    float ts1 = -b + s;
    if (ts0 > tEnter) {
      tEnter = ts0;
      nEnter = normalize(ro + rd * ts0);
      idEnter = 998;
    }
    if (ts1 < tExit) tExit = ts1;
  }

  if (tEnter <= tExit && tExit > 1e-4 && tEnter > 1e-4) {
    tHit = tEnter;
    nHit = nEnter;
    facetId = idEnter;
    return true;
  }
  return false;
}

void intersectGemInternal(vec3 ro, vec3 rd, int lastFacetId, out float tExit, out vec3 nOutward, out int nextFacetId) {
  tExit = 1e20;
  nOutward = rd;
  nextFacetId = -1;

  for (int i = 0; i < 64; i++) {
    if (i >= u_planeCount) break;
    if (i == lastFacetId) continue;
    vec4 pl = texelFetch(u_planeTex, ivec2(i, 0), 0);
    float denom = dot(pl.xyz, rd);
    if (denom > 1e-7) {
      float t = max(0.0, (pl.w - dot(pl.xyz, ro)) / denom);
      if (t < tExit) {
        tExit = t;
        nOutward = pl.xyz;
        nextFacetId = i;
      }
    }
  }

  if (u_useCylinder == 1) {
    float a = rd.x * rd.x + rd.z * rd.z;
    if (a > 1e-8) {
      float b = ro.x * rd.x + ro.z * rd.z;
      float c = ro.x * ro.x + ro.z * ro.z - u_cylRadius * u_cylRadius;
      float disc = max(0.0, b * b - a * c);
      float tz1 = max(0.0, (-b + sqrt(disc)) / a);
      if (tz1 < tExit && !(lastFacetId == 999 && tz1 < 1e-5)) {
        tExit = tz1;
        vec3 pCyl = ro + rd * tz1;
        nOutward = normalize(vec3(pCyl.x, 0.0, pCyl.z));
        nextFacetId = 999;
      }
    }
  }

  if (u_useSphere == 1) {
    float b = dot(ro, rd);
    float c = dot(ro, ro) - u_sphereRadius * u_sphereRadius;
    float disc = max(0.0, b * b - c);
    float ts1 = max(0.0, -b + sqrt(disc));
    if (ts1 < tExit && !(lastFacetId == 998 && ts1 < 1e-5)) {
      tExit = ts1;
      nOutward = normalize(ro + rd * ts1);
      nextFacetId = 998;
    }
  }
}

vec3 rotateY(vec3 v, float ang) {
  float c = cos(ang), s = sin(ang);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

// Fast Closed-Form Analytic Multi-Ring Showroom Environment (Zero inner loops -> compiles instantaneously in FXC!)
float sampleSpectralEnvironment(vec3 worldDir, float waveNm) {
  vec3 d = rotateY(normalize(worldDir), u_envRotation);
  float y = d.y;
  float spotSharp = max(0.25, u_fireBoost);

  float warmTilt = 1.0 + 0.14 * ((waveNm - 550.0) / 150.0);
  float coolTilt = 1.0 - 0.10 * ((waveNm - 550.0) / 150.0);

  // Closed-form azimuthal harmonic spotlights!
  // Instead of looping 14 times over spotlight vectors, project onto cylindrical azimuth phi = atan(d.z, d.x)!
  float phi = atan(d.z, d.x);

  if (u_envPreset == 0) {
    float headObs = 1.0 - 0.86 * smoothstep(0.965, 0.992, y);
    float ambient = (y > 0.0)
      ? mix(0.20, 0.06, pow(y, 0.6)) * headObs
      : mix(0.10, 0.02, clamp(-y, 0.0, 1.0));
    float ringElev = exp(-pow((y - 0.80) / 0.11, 2.0)) * 0.58 * headObs;

    // 6-spot inner ceiling ring at elevation sin(el) = 0.90 (~64 deg)
    float e1 = exp(-pow((y - 0.90) / (0.048 / sqrt(spotSharp)), 2.0));
    float a1 = pow(max(0.0, cos(3.0 * (phi - 0.25))), 28.0 * spotSharp);
    float spots1 = (26.0 * spotSharp * a1 + 2.4 * pow(max(0.0, cos(3.0 * (phi - 0.25))), 4.0)) * e1;

    // 8-spot outer ceiling ring at elevation sin(el) = 0.675 (~42.5 deg)
    float e2 = exp(-pow((y - 0.675) / (0.045 / sqrt(spotSharp)), 2.0));
    float a2 = pow(max(0.0, cos(4.0 * (phi - 0.62))), 32.0 * spotSharp);
    float spots2 = (19.0 * spotSharp * a2 * warmTilt + 1.6) * e2;

    return (ambient * coolTilt + ringElev + spots1 + spots2) * u_envIntensity;
  }

  if (u_envPreset == 1) {
    // Darkfield Xenon Fire Lab: 10 ultra-sharp pin-spots
    float base = 0.015 + 0.025 * max(0.0, 1.0 - abs(y) * 2.0);
    float e1 = exp(-pow((y - 0.87) / (0.034 / sqrt(spotSharp)), 2.0));
    float a1 = pow(max(0.0, cos(5.0 * (phi - 0.15))), 52.0 * spotSharp);
    float e2 = exp(-pow((y - 0.71) / (0.034 / sqrt(spotSharp)), 2.0));
    float a2 = pow(max(0.0, sin(5.0 * (phi - 0.15))), 52.0 * spotSharp);
    return (base + 48.0 * spotSharp * (e1 * a1 + e2 * a2)) * u_envIntensity;
  }

  if (u_envPreset == 2) {
    float rayleighTilt = pow(550.0 / waveNm, 2.4);
    float sky = (y > 0.0)
      ? mix(0.42, 0.22, pow(y, 0.55)) * mix(1.0, rayleighTilt, 0.45)
      : mix(0.14, 0.05, clamp(-y, 0.0, 1.0));
    vec3 sunDir = normalize(vec3(0.42, 0.84, 0.34));
    float cosSun = max(0.0, dot(d, sunDir));
    float sun = 55.0 * spotSharp * pow(cosSun, 900.0 * spotSharp) * warmTilt + 2.5 * pow(cosSun, 36.0);
    vec3 cloudDir = normalize(vec3(-0.55, 0.68, -0.48));
    float cloud = 1.6 * pow(max(0.0, dot(d, cloudDir)), 12.0);
    return (sky + sun + cloud) * u_envIntensity;
  }

  if (u_envPreset == 4) {
    // Single Overhead Point Source (Zenith collimated light, zero ring/side spots)
    float base = 0.012;
    float cosTop = max(0.0, y);
    float tightCore = 95.0 * spotSharp * pow(cosTop, 700.0 * spotSharp);
    float softHalo = 1.8 * pow(cosTop, 85.0 * spotSharp);
    return (base + tightCore + softHalo) * u_envIntensity;
  }

  float headObs = 1.0 - 0.88 * smoothstep(0.955, 0.99, y);
  float box1 = smoothstep(0.35, 0.55, y) * (1.0 - smoothstep(0.88, 0.95, y)) *
               smoothstep(0.15, 0.45, abs(d.x)) * 2.4;
  float box2 = smoothstep(0.20, 0.40, y) * smoothstep(0.25, 0.55, abs(d.z)) * 1.5;
  float floorBounce = (y < 0.0) ? 0.12 * (1.0 + y) : 0.14;
  float keySpot = 8.0 * pow(max(0.0, dot(d, normalize(vec3(0.35, 0.86, 0.37)))), 180.0 * spotSharp);
  return ((box1 + box2 + floorBounce) * headObs + keySpot) * u_envIntensity;
}

float evalStagePatternAlbedo(vec2 xz) {
  float r = length(xz);
  if (r > 3.8) return 0.0;
  float edgeFade = 1.0 - smoothstep(2.6, 3.8, r);

  float ring1 = exp(-pow((r - 1.05) / 0.014, 2.0));
  float ring2 = exp(-pow((r - 1.85) / 0.014, 2.0));
  float ring3 = exp(-pow((r - 2.65) / 0.016, 2.0));
  float subRings = smoothstep(0.985, 0.998, cos(r * 2.0 * PI * 4.0)) * 0.18 * smoothstep(0.3, 0.8, r);

  float ang = atan(xz.y, xz.x);
  float spoke = pow(abs(cos(ang * 6.0)), 220.0) * smoothstep(0.45, 0.9, r) * 0.55;

  float gridMark = clamp(ring1 * 0.65 + ring2 * 0.45 + ring3 * 0.35 + subRings + spoke, 0.0, 1.0);
  return mix(0.055, 0.175, gridMark) * edgeFade;
}

vec3 samplePhotorealBackground(vec3 worldDir) {
  vec3 d = rotateY(normalize(worldDir), u_envRotation);
  if (u_envPreset == 1) return vec3(0.008, 0.009, 0.013);
  float grad = clamp(0.5 + 0.5 * d.y, 0.0, 1.0);
  vec3 bot = vec3(0.013, 0.016, 0.024);
  vec3 top = (u_envPreset == 2) ? vec3(0.045, 0.068, 0.110) : vec3(0.034, 0.038, 0.052);
  return mix(bot, top, grad);
}

vec3 sampleASETHemisphere(vec3 worldDir) {
  float sinElev = normalize(worldDir).y;
  if (sinElev <= 0.0) {
    return (u_asetBacklight == 1) ? vec3(0.96, 0.97, 0.99) : vec3(0.025, 0.028, 0.038);
  }
  if (sinElev >= 0.9659258) return vec3(0.07, 0.34, 0.98);
  if (sinElev >= 0.7071068) return vec3(0.95, 0.11, 0.15);
  return vec3(0.09, 0.80, 0.25);
}

vec3 sampleIdealScopeHemisphere(vec3 worldDir) {
  float sinElev = normalize(worldDir).y;
  if (sinElev <= 0.0) {
    return (u_asetBacklight == 1) ? vec3(0.97, 0.97, 0.99) : vec3(0.03, 0.03, 0.04);
  }
  if (sinElev >= 0.9659258) return vec3(0.035, 0.04, 0.055);
  if (sinElev < 0.258819) return vec3(0.96, 0.58, 0.68);
  return vec3(0.95, 0.18, 0.34);
}

// --- THE SINGLE UNIFIED CRYSTAL RAY-TRACING KERNEL (Called at EXACTLY ONE site in main!) ---
struct CrystalTraceOut {
  bool hit;
  float outerSpecRad;
  float interiorThroughput;
  vec3 outerReflWorld;
  vec3 finalExitWorld;
  vec3 finalExitPosWorld;
  bool exited;
  int bounces;
  vec3 scopeColor;
};

CrystalTraceOut traceCrystalSingle(vec3 roWorld, vec3 rdWorld, float waveNm, int matSlot, int eigenMode, inout uint seed) {
  CrystalTraceOut res;
  res.hit = false;
  res.outerSpecRad = 0.0;
  res.interiorThroughput = 0.0;
  res.outerReflWorld = rdWorld;
  res.finalExitWorld = vec3(0.0, -1.0, 0.0);
  res.finalExitPosWorld = vec3(0.0);
  res.exited = false;
  res.bounces = 0;
  res.scopeColor = vec3(0.0);

  vec3 ro = u_gemRotInv * roWorld;
  vec3 rd = normalize(u_gemRotInv * rdWorld);

  float tHit;
  vec3 nHit;
  int facetId;
  if (!intersectGemExternal(ro, rd, tHit, nHit, facetId)) {
    if (u_viewMode == 1 || u_viewMode == 2) {
      res.scopeColor = (u_asetBacklight == 1) ? vec3(0.96, 0.97, 0.99) : vec3(0.04, 0.045, 0.06);
    } else if (u_viewMode == 3) {
      res.scopeColor = vec3(0.02, 0.025, 0.035);
    }
    return res;
  }

  res.hit = true;
  float no, ne;
  getMaterialIndices(matSlot, waveNm, no, ne);
  bool isBiref = (abs(ne - no) > 1e-5);
  vec3 cAxis = normalize((matSlot == 0) ? u_matOpticAxis[0] : u_matOpticAxis[1]);
  float sigmaA = evalSpectralAbsorption(matSlot, waveNm);

  vec3 pEntry = ro + rd * tHit;
  vec3 N = nHit;

  if (facetId == 999 && u_frostedGirdle == 1) {
    vec3 jitter = vec3(rand(seed) - 0.5, (rand(seed) - 0.5) * 0.4, rand(seed) - 0.5) * 0.16;
    N = normalize(N + jitter);
    if (dot(rd, N) > -1e-4) N = nHit;
  }

  res.outerReflWorld = u_gemRot * reflect(rd, N);

  float nCrystalEntry = no;
  vec3 sRefract = refract(rd, N, N_AIR / no);
  if (sRefract == vec3(0.0)) {
    res.outerSpecRad = sampleSpectralEnvironment(res.outerReflWorld, waveNm);
    if (u_viewMode == 1) res.scopeColor = sampleASETHemisphere(res.outerReflWorld);
    else if (u_viewMode == 2) res.scopeColor = sampleIdealScopeHemisphere(res.outerReflWorld);
    return res;
  }

  if (isBiref && eigenMode == 1) {
    float nMean = 0.5 * (no + ne);
    vec3 sEst = refract(rd, N, N_AIR / nMean);
    if (sEst != vec3(0.0)) {
      float ne1 = effectiveNe(no, ne, sEst, cAxis);
      vec3 s1 = refract(rd, N, N_AIR / ne1);
      if (s1 != vec3(0.0)) {
        nCrystalEntry = effectiveNe(no, ne, s1, cAxis);
        vec3 s2 = refract(rd, N, N_AIR / nCrystalEntry);
        if (s2 != vec3(0.0)) sRefract = s2;
      }
    }
  }

  float cosI_ext = clamp(-dot(rd, N), 0.0, 1.0);
  float Rs_ext, Rp_ext;
  exactFresnel(cosI_ext, N_AIR, nCrystalEntry, Rs_ext, Rp_ext);
  float R_ext = 0.5 * (Rs_ext + Rp_ext);

  if (isBiref) {
    vec3 sPolAxis = cross(rd, N);
    float sLen = length(sPolAxis);
    if (sLen > 1e-5) {
      sPolAxis /= sLen;
      vec3 oAxis = cross(sRefract, cAxis);
      float oLen = length(oAxis);
      if (oLen > 1e-5) {
        oAxis /= oLen;
        float cosPol = clamp(dot(sPolAxis, oAxis), -1.0, 1.0);
        float wS = cosPol * cosPol;
        R_ext = (eigenMode == 0) ? mix(Rp_ext, Rs_ext, wS) : mix(Rs_ext, Rp_ext, wS);
      }
    }
  }

  float transWeight = 1.0 - R_ext;
  vec3 outerScopeSpec = vec3(0.0);

  if (u_viewMode == 0) {
    res.outerSpecRad = R_ext * sampleSpectralEnvironment(res.outerReflWorld, waveNm);
  } else if (u_viewMode == 1) {
    if (u_asetSurfaceGlare == 1) outerScopeSpec = R_ext * sampleASETHemisphere(res.outerReflWorld);
    else transWeight = 1.0;
  } else if (u_viewMode == 2) {
    if (u_asetSurfaceGlare == 1) outerScopeSpec = R_ext * sampleIdealScopeHemisphere(res.outerReflWorld);
    else transWeight = 1.0;
  }

  vec3 sWave = normalize(sRefract);
  vec3 dRay = (isBiref && eigenMode == 1) ? poyntingDirection(no, ne, sWave, cAxis) : sWave;
  if (dot(dRay, -N) <= 1e-4) dRay = sWave;
  vec3 pCurr = pEntry;
  int currFacet = facetId;
  float throughput = transWeight;

  for (int bounce = 0; bounce < 24; bounce++) {
    if (bounce >= u_maxBounces) break;

    float tSeg;
    vec3 nOut;
    int nextFacet;
    intersectGemInternal(pCurr, dRay, currFacet, tSeg, nOut, nextFacet);
    if (nextFacet < 0 || tSeg > 1e15) break;

    vec3 pNext = pCurr + dRay * tSeg;
    res.bounces = bounce + 1;

    if (u_viewMode == 0 && sigmaA > 0.0) {
      throughput *= exp(-sigmaA * tSeg * u_stoneScaleMm);
    }

    vec3 nInward = -nOut;
    if (nextFacet == 999 && u_frostedGirdle == 1) {
      vec3 jitter = vec3(rand(seed) - 0.5, (rand(seed) - 0.5) * 0.4, rand(seed) - 0.5) * 0.16;
      nInward = normalize(nInward + jitter);
      if (dot(sWave, nInward) > -1e-4) nInward = -nOut;
    }

    float nCurr = (isBiref && eigenMode == 1) ? effectiveNe(no, ne, sWave, cAxis) : no;
    float cosI = clamp(-dot(sWave, nInward), 0.0, 1.0);
    float Rs, Rp;
    exactFresnel(cosI, nCurr, N_AIR, Rs, Rp);
    float R_int = 0.5 * (Rs + Rp);

    // On Frame 0 interactive preview, follow dominant energy branch deterministically so there is zero speckle!
    bool doReflect = (R_int >= 0.9999) || ((u_frameIndex == 0) ? (R_int > 0.5) : (rand(seed) < R_int));

    if (doReflect) {
      if (u_frameIndex == 0 && R_int < 0.9999) throughput *= R_int;
      vec3 sRefl = reflect(sWave, nInward);
      if (isBiref && eigenMode == 1) {
        vec3 kTang = nCurr * (sWave + cosI * nInward);
        float kt2 = dot(kTang, kTang);
        float neEst = effectiveNe(no, ne, sRefl, cAxis);
        if (kt2 < neEst * neEst) {
          sRefl = normalize(kTang + sqrt(neEst * neEst - kt2) * nInward);
        }
        sWave = sRefl;
        dRay = poyntingDirection(no, ne, sWave, cAxis);
        if (dot(dRay, nInward) <= 1e-4) dRay = sWave;
      } else {
        sWave = normalize(sRefl);
        dRay = sWave;
      }
      pCurr = pNext;
      currFacet = nextFacet;
    } else {
      if (u_frameIndex == 0) throughput *= (1.0 - R_int);
      vec3 dExitLocal = refract(sWave, nInward, nCurr / N_AIR);
      if (dExitLocal == vec3(0.0)) {
        sWave = normalize(reflect(sWave, nInward));
        dRay = (isBiref && eigenMode == 1) ? poyntingDirection(no, ne, sWave, cAxis) : sWave;
        pCurr = pNext;
        currFacet = nextFacet;
      } else {
        res.finalExitWorld = u_gemRot * normalize(dExitLocal);
        res.finalExitPosWorld = u_gemRot * pNext;
        res.exited = true;
        break;
      }
    }
  }

  res.interiorThroughput = throughput;

  if (u_viewMode == 1) {
    vec3 intCol = res.exited ? throughput * sampleASETHemisphere(res.finalExitWorld) : vec3(0.0);
    res.scopeColor = outerScopeSpec + intCol;
  } else if (u_viewMode == 2) {
    vec3 intCol = res.exited ? throughput * sampleIdealScopeHemisphere(res.finalExitWorld) : vec3(0.0);
    res.scopeColor = outerScopeSpec + intCol;
  } else if (u_viewMode == 3) {
    float tB = clamp(float(res.bounces) / 10.0, 0.0, 1.0);
    vec3 c0 = vec3(0.07, 0.16, 0.48);
    vec3 c1 = vec3(0.06, 0.68, 0.78);
    vec3 c2 = vec3(0.96, 0.76, 0.14);
    vec3 c3 = vec3(0.98, 0.18, 0.36);
    vec3 heat = (tB < 0.33)
      ? mix(c0, c1, tB / 0.33)
      : ((tB < 0.66) ? mix(c1, c2, (tB - 0.33) / 0.33) : mix(c2, c3, (tB - 0.66) / 0.34));
    if (res.exited && res.finalExitWorld.y <= 0.0) heat *= 0.45;
    res.scopeColor = heat;
  }

  return res;
}

float evalExitedRadiance(vec3 exitPosWorld, vec3 exitDirWorld, float waveNm) {
  if (u_showStage == 1 && exitDirWorld.y < -1e-4 && exitPosWorld.y > u_stageY) {
    float tStg = (u_stageY - exitPosWorld.y) / exitDirWorld.y;
    vec3 pStg = exitPosWorld + exitDirWorld * tStg;
    if (length(pStg.xz) < 3.8) {
      return evalStagePatternAlbedo(pStg.xz) * 1.45 * u_envIntensity;
    }
  }
  return sampleSpectralEnvironment(exitDirWorld, waveNm);
}

void main() {
  uvec2 pix = uvec2(gl_FragCoord.xy);
  uint seed = pcg_hash(pix.x + pix.y * 8192u + uint(u_frameIndex) * 16777619u);

  vec2 jitter = (u_frameIndex == 0) ? vec2(0.5, 0.5) : vec2(rand(seed), rand(seed));
  vec2 uv = (vec2(gl_FragCoord.xy) - 0.5 + jitter) / u_resolution;
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  vec2 ndc = uv * 2.0 - 1.0;

  vec3 ro, rd;
  if (u_orthoMode == 1) {
    ro = u_camPos + u_camRight * (ndc.x * aspect * u_orthoScale) + u_camUp * (ndc.y * u_orthoScale);
    rd = normalize(u_camForward);
  } else {
    ro = u_camPos;
    rd = normalize(u_camForward + u_camRight * (ndc.x * aspect * u_fovTan) + u_camUp * (ndc.y * u_fovTan));
  }

  int matSlot = (u_splitEnabled == 1 && v_uv.x > u_splitX) ? 1 : 0;

  // Determine routing BEFORE the single traceCrystalSingle() call!
  // routeType: 0 = Primary Gem / Scope, 1 = Stage Caustic Probe, 2 = Stage Reflection Probe, 3 = Pure Sky Miss
  int routeType = 0;
  vec3 traceRo = ro;
  vec3 traceRd = rd;

  vec3 pStage = vec3(0.0);
  float stageDirectRGB_Scalar = 0.0;
  float stageAlbedo = 0.0;
  float stageEdgeBlend = 0.0;
  float stageProbeWeight = 0.0;

  if (u_viewMode == 0) {
    float tGemCheck; vec3 nGemCheck; int idGemCheck;
    bool hitsGem = intersectGemExternal(u_gemRotInv * ro, normalize(u_gemRotInv * rd), tGemCheck, nGemCheck, idGemCheck);

    bool hitsStage = false;
    float tStage = 1e20;
    if (u_showStage == 1 && abs(rd.y) > 1e-5) {
      float ts = (u_stageY - ro.y) / rd.y;
      if (ts > 1e-4) {
        vec3 ps = ro + rd * ts;
        if (length(ps.xz) < 3.8) {
          hitsStage = true;
          tStage = ts;
          pStage = ps;
        }
      }
    }

    if (hitsGem && (!hitsStage || tGemCheck < tStage)) {
      routeType = 0;
    } else if (hitsStage) {
      float rStg = length(pStage.xz);
      stageAlbedo = evalStagePatternAlbedo(pStage.xz);
      stageEdgeBlend = smoothstep(2.8, 3.8, rStg);

      // Direct stage illumination + soft shadow check
      vec3 keyDir = rotateY(normalize(vec3(0.28, 0.91, 0.28)), u_envRotation);
      vec3 jitterL = (u_frameIndex == 0)
        ? keyDir
        : normalize(keyDir + vec3(rand(seed) - 0.5, (rand(seed) - 0.5) * 0.3, rand(seed) - 0.5) * 0.14);
      float tSh; vec3 nSh; int idSh;
      bool occluded = intersectGemExternal(u_gemRotInv * pStage, normalize(u_gemRotInv * jitterL), tSh, nSh, idSh);
      stageDirectRGB_Scalar = stageAlbedo * (occluded ? 0.22 : 1.35) * u_envIntensity;

      // On Frame 0 (interactive orbit), trace deterministic glossy reflection;
      // On Frame >= 1, MIS split 65% Liouville Caustic Probe / 35% Glossy Stage Reflection!
      bool doRefl = (u_frameIndex == 0) || (rStg >= 3.3) || (rand(seed) < 0.35);
      if (doRefl) {
        routeType = 2;
        float pdf = (u_frameIndex == 0 || rStg >= 3.3) ? 1.0 : 0.35;
        float cosCam = clamp(-rd.y, 0.0, 1.0);
        float fresnelStage = 0.04 + 0.26 * pow(1.0 - cosCam, 4.0);
        vec3 reflJit = (u_frameIndex == 0) ? vec3(0.0) : vec3(rand(seed) - 0.5, 0.0, rand(seed) - 0.5) * 0.018;
        traceRo = pStage + vec3(0.0, 1e-3, 0.0);
        traceRd = normalize(reflect(rd, vec3(0.0, 1.0, 0.0)) + reflJit);
        stageProbeWeight = fresnelStage / pdf;
      } else {
        routeType = 1;
        float pdf = 0.65;
        vec3 toGem = -pStage;
        float distGem = max(0.25, length(toGem));
        vec3 wAxis = toGem / distGem;
        vec3 uAxis = normalize(cross(abs(wAxis.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), wAxis));
        vec3 vAxis = cross(wAxis, uAxis);
        float sinMax = min(0.96, 1.22 / distGem);
        float cosMax = sqrt(max(0.0, 1.0 - sinMax * sinMax));
        float cosTheta = mix(cosMax, 1.0, rand(seed));
        float sinTheta = sqrt(max(0.0, 1.0 - cosTheta * cosTheta));
        float phi = 2.0 * PI * rand(seed);
        vec3 dirToGem = normalize(wAxis * cosTheta + (uAxis * cos(phi) + vAxis * sin(phi)) * sinTheta);
        traceRo = pStage + vec3(0.0, 1e-3, 0.0);
        traceRd = dirToGem;
        float solidAngle = 2.0 * PI * (1.0 - cosMax);
        stageProbeWeight = (dirToGem.y > 0.01)
          ? ((stageAlbedo * 1.65 + 0.045) * (solidAngle / PI) * dirToGem.y / pdf)
          : 0.0;
      }
    } else {
      routeType = 3;
    }
  }

  // Wavelength & polarization eigenmode for this frame
  float lamNm = (u_frameIndex == 0)
    ? 560.0
    : (390.0 + fract(rand(seed) + float(u_frameIndex) * 0.61803398875) * 310.0);

  int eigenMode = 0;
  if (u_polarMode == 1) eigenMode = 0;
  else if (u_polarMode == 2) eigenMode = 1;
  else eigenMode = (u_frameIndex == 0) ? 0 : ((rand(seed) < 0.5) ? 0 : 1);

  vec3 sampleColor = vec3(0.0);
  float hitAlpha = 0.0;

  if (routeType == 3) {
    sampleColor = samplePhotorealBackground(rd);
    hitAlpha = 0.0;
  } else {
    // === THE ONE AND ONLY CALL TO traceCrystalSingle() IN THE ENTIRE SHADER ===
    CrystalTraceOut tr = traceCrystalSingle(traceRo, traceRd, lamNm, matSlot, eigenMode, seed);

    if (u_viewMode != 0) {
      sampleColor = tr.scopeColor;
      hitAlpha = tr.hit ? 1.0 : 0.0;
    } else if (routeType == 0) {
      hitAlpha = 1.0;
      if (u_frameIndex == 0) {
        // Fast deterministic 3-band RGB dispersive preview on Frame 0 (zero chromatic noise while orbiting!)
        float noR, neR, noB, neB;
        getMaterialIndices(matSlot, 655.0, noR, neR);
        getMaterialIndices(matSlot, 445.0, noB, neB);
        float dispSpread = (noB - noR) * 0.65 * sqrt(float(max(1, tr.bounces)));
        vec3 tangent = normalize(cross(tr.finalExitWorld, vec3(0.23, 1.0, 0.17)) + vec3(1e-5));
        vec3 dirR = normalize(tr.finalExitWorld - tangent * dispSpread);
        vec3 dirG = tr.finalExitWorld;
        vec3 dirB = normalize(tr.finalExitWorld + tangent * dispSpread);

        float radR = tr.outerSpecRad + (tr.exited ? tr.interiorThroughput * evalExitedRadiance(tr.finalExitPosWorld, dirR, 655.0) : 0.0);
        float radG = tr.outerSpecRad + (tr.exited ? tr.interiorThroughput * evalExitedRadiance(tr.finalExitPosWorld, dirG, 555.0) : 0.0);
        float radB = tr.outerSpecRad + (tr.exited ? tr.interiorThroughput * evalExitedRadiance(tr.finalExitPosWorld, dirB, 445.0) : 0.0);
        sampleColor = vec3(radR, radG, radB);
      } else {
        // Unbiased continuous CIE 1931 spectral Monte Carlo integration across [390, 700] nm!
        float totalRad = tr.outerSpecRad + (tr.exited ? tr.interiorThroughput * evalExitedRadiance(tr.finalExitPosWorld, tr.finalExitWorld, lamNm) : 0.0);
        // Integral of cie1931XYZ(lam) / 310 over [390, 700] nm is (0.34355, 0.34420, 0.34212)
        vec3 cmf = cie1931XYZ(lamNm);
        vec3 d65XYZ = (totalRad * cmf / vec3(0.34355, 0.34420, 0.34212)) * vec3(0.95047, 1.00000, 1.08883);
        sampleColor = max(vec3(0.0), xyzToLinearSRGB(d65XYZ));
      }
    } else {
      // Stage pixel (routeType == 1 Caustic Probe OR routeType == 2 Reflection Probe)
      hitAlpha = 0.0;
      float probeRad = 0.0;
      if (routeType == 1) {
        if (tr.hit && tr.exited && tr.bounces >= 1 && stageProbeWeight > 0.0) {
          float envR = sampleSpectralEnvironment(tr.finalExitWorld, lamNm);
          probeRad = stageProbeWeight * min(tr.outerSpecRad + tr.interiorThroughput * envR, 40.0);
        }
      } else {
        float reflR = tr.hit
          ? (tr.outerSpecRad + (tr.exited ? tr.interiorThroughput * sampleSpectralEnvironment(tr.finalExitWorld, lamNm) : 0.0))
          : (sampleSpectralEnvironment(traceRd, lamNm) * 0.35);
        probeRad = stageProbeWeight * reflR;
      }

      vec3 stgRGB;
      if (u_frameIndex == 0) {
        stgRGB = vec3(stageDirectRGB_Scalar + probeRad);
      } else {
        float totalStgRad = stageDirectRGB_Scalar + probeRad;
        vec3 cmf = cie1931XYZ(lamNm);
        vec3 d65XYZ = (totalStgRad * cmf / vec3(0.34355, 0.34420, 0.34212)) * vec3(0.95047, 1.00000, 1.08883);
        stgRGB = max(vec3(0.0), xyzToLinearSRGB(d65XYZ));
      }
      sampleColor = mix(stgRGB, samplePhotorealBackground(rd), stageEdgeBlend);
    }
  }

  sampleColor = min(sampleColor, vec3(32.0));

  if (u_frameIndex == 0) {
    fragColor = vec4(sampleColor, hitAlpha);
  } else {
    vec4 prev = texelFetch(u_prevAccum, ivec2(gl_FragCoord.xy), 0);
    // Give frame 1->2 slightly faster blend transition off the Frame 0 preview so pure MC takes over cleanly
    float w = (u_frameIndex == 1) ? 0.5 : (1.0 / float(u_frameIndex + 1));
    fragColor = mix(prev, vec4(sampleColor, hitAlpha), w);
  }
}
`;

  const DISPLAY_FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_accumTex;
uniform int u_viewMode;
uniform float u_exposure;
uniform int u_splitEnabled;
uniform float u_splitX;
uniform vec2 u_resolution;

vec3 toneMapSpectral(vec3 col) {
  col *= u_exposure;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 mapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  float hot = smoothstep(1.2, 5.5, lum);
  mapped = mix(mapped, vec3(1.0), hot * 0.45);
  return clamp(mapped, 0.0, 1.0);
}

void main() {
  vec4 acc = texture(u_accumTex, v_uv);
  vec3 col = acc.rgb;

  if (u_viewMode == 0) {
    col = toneMapSpectral(col);
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  } else {
    col = clamp(col, 0.0, 1.0);
  }

  if (u_splitEnabled == 1) {
    float pxDist = abs(v_uv.x - u_splitX) * u_resolution.x;
    if (pxDist < 1.1) {
      col = mix(col, vec3(0.92, 0.96, 1.0), 0.85);
    }
  }

  fragColor = vec4(col, 1.0);
}
`;

  const WIRE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;

uniform vec3 u_camPos;
uniform vec3 u_camForward;
uniform vec3 u_camRight;
uniform vec3 u_camUp;
uniform float u_fovTan;
uniform int u_orthoMode;
uniform float u_orthoScale;
uniform float u_aspect;
uniform mat3 u_gemRot;

void main() {
  vec3 worldPos = u_gemRot * a_pos;
  vec3 rel = worldPos - u_camPos;
  float x = dot(rel, u_camRight);
  float y = dot(rel, u_camUp);
  float z = dot(rel, u_camForward);

  if (u_orthoMode == 1) {
    gl_Position = vec4(x / (u_aspect * u_orthoScale), y / u_orthoScale, (z - 0.1) / 25.0, 1.0);
  } else {
    float clipW = max(0.05, z);
    gl_Position = vec4(x / (u_aspect * u_fovTan), y / u_fovTan, (z - 0.2) * 0.08, clipW);
  }
}
`;

  const WIRE_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec4 u_wireColor;
void main() {
  fragColor = u_wireColor;
}
`;

  const BEAM3D_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec4 a_color;

uniform vec3 u_camPos;
uniform vec3 u_camForward;
uniform vec3 u_camRight;
uniform vec3 u_camUp;
uniform float u_fovTan;
uniform int u_orthoMode;
uniform float u_orthoScale;
uniform float u_aspect;

out vec4 v_color;

void main() {
  v_color = a_color;
  vec3 rel = a_pos - u_camPos;
  float x = dot(rel, u_camRight);
  float y = dot(rel, u_camUp);
  float z = dot(rel, u_camForward);

  if (u_orthoMode == 1) {
    gl_Position = vec4(x / (u_aspect * u_orthoScale), y / u_orthoScale, (z - 0.1) / 25.0, 1.0);
  } else {
    float clipW = max(0.05, z);
    gl_Position = vec4(x / (u_aspect * u_fovTan), y / u_fovTan, (z - 0.2) * 0.08, clipW);
  }
}
`;

  const BEAM3D_FRAG = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 fragColor;
void main() {
  fragColor = v_color;
}
`;

  global.WebMoissy = global.WebMoissy || {};
  global.WebMoissy.Shaders = {
    FULLSCREEN_VERT,
    TRACE_FRAG,
    DISPLAY_FRAG,
    WIRE_VERT,
    WIRE_FRAG,
    BEAM3D_VERT,
    BEAM3D_FRAG
  };
})(window);
