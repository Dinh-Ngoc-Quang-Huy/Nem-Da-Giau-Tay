// =============================================================================
// nemda_mesh.js — WebGL 2D Skeletal Mesh Deformer (Spine2D / Live2D style)
// Deforms the 10 official HD Party Animals PNG renders with 6 soft-skinned bones:
//   torso, head, nearArm (2-segment shoulder+elbow), farArm, backLeg, frontLeg
// Zero external dependencies, 60fps HiDPI offscreen WebGL1 compositing.
// =============================================================================
(function () {
  "use strict";

  // Measured per-species anatomical pivots (normalized UV: u left->right, v top->bottom)
  // nearEdge / farEdge sit cleanly at the true armpit crease so the plump belly stays 100% round!
  const RIG_CONFIG = {
    nemo:      { cx: 0.57, neckV: 0.45, nearSh: [0.38, 0.50], nearEdge: 0.395, nearTip: [0.31, 0.82], farSh: [0.76, 0.52], farEdge: 0.775, farTip: [0.84, 0.79], crotchU: 0.57, hipV: 0.82 },
    macchiato: { cx: 0.56, neckV: 0.45, nearSh: [0.37, 0.50], nearEdge: 0.390, nearTip: [0.30, 0.80], farSh: [0.77, 0.52], farEdge: 0.785, farTip: [0.85, 0.78], crotchU: 0.57, hipV: 0.82 },
    tiagra:    { cx: 0.55, neckV: 0.44, nearSh: [0.36, 0.49], nearEdge: 0.385, nearTip: [0.29, 0.80], farSh: [0.76, 0.50], farEdge: 0.775, farTip: [0.85, 0.78], crotchU: 0.56, hipV: 0.82 },
    underbite: { cx: 0.57, neckV: 0.44, nearSh: [0.39, 0.49], nearEdge: 0.405, nearTip: [0.33, 0.80], farSh: [0.75, 0.52], farEdge: 0.765, farTip: [0.83, 0.78], crotchU: 0.58, hipV: 0.82 },
    coco:      { cx: 0.62, neckV: 0.45, nearSh: [0.42, 0.50], nearEdge: 0.435, nearTip: [0.35, 0.82], farSh: [0.83, 0.52], farEdge: 0.845, farTip: [0.92, 0.80], crotchU: 0.62, hipV: 0.82 },
    carrot:    { cx: 0.57, neckV: 0.48, nearSh: [0.38, 0.53], nearEdge: 0.400, nearTip: [0.31, 0.82], farSh: [0.77, 0.54], farEdge: 0.790, farTip: [0.86, 0.80], crotchU: 0.59, hipV: 0.83 },
    harry:     { cx: 0.64, neckV: 0.48, nearSh: [0.43, 0.53], nearEdge: 0.445, nearTip: [0.36, 0.81], farSh: [0.85, 0.55], farEdge: 0.865, farTip: [0.93, 0.80], crotchU: 0.64, hipV: 0.83 },
    bacon:     { cx: 0.55, neckV: 0.48, nearSh: [0.37, 0.52], nearEdge: 0.395, nearTip: [0.29, 0.82], farSh: [0.76, 0.54], farEdge: 0.780, farTip: [0.86, 0.80], crotchU: 0.56, hipV: 0.83 },
    barbie:    { cx: 0.56, neckV: 0.44, nearSh: [0.35, 0.49], nearEdge: 0.382, nearTip: [0.25, 0.84], farSh: [0.79, 0.52], farEdge: 0.805, farTip: [0.90, 0.81], crotchU: 0.56, hipV: 0.83 },
    valiente:  { cx: 0.62, neckV: 0.48, nearSh: [0.42, 0.52], nearEdge: 0.435, nearTip: [0.34, 0.82], farSh: [0.84, 0.54], farEdge: 0.855, farTip: [0.93, 0.80], crotchU: 0.62, hipV: 0.83 },
    sahur:     { cx: 0.53, neckV: 0.39, nearSh: [0.32, 0.43], nearEdge: 0.342, nearTip: [0.27, 0.74], farSh: [0.73, 0.44], farEdge: 0.720, farTip: [0.77, 0.73], crotchU: 0.53, hipV: 0.75 },
    otter:     { cx: 0.52, neckV: 0.44, nearSh: [0.30, 0.48], nearEdge: 0.320, nearTip: [0.22, 0.80], farSh: [0.76, 0.48], farEdge: 0.760, farTip: [0.84, 0.78], crotchU: 0.52, hipV: 0.83 },
    wolf:      { cx: 0.57, neckV: 0.46, nearSh: [0.38, 0.50], nearEdge: 0.395, nearTip: [0.31, 0.80], farSh: [0.76, 0.52], farEdge: 0.775, farTip: [0.84, 0.78], crotchU: 0.57, hipV: 0.82 },
    unicorn:   { cx: 0.54, neckV: 0.46, nearSh: [0.32, 0.50], nearEdge: 0.345, nearTip: [0.22, 0.82], farSh: [0.75, 0.52], farEdge: 0.760, farTip: [0.84, 0.80], crotchU: 0.54, hipV: 0.83 },
    owl:       { cx: 0.55, neckV: 0.44, nearSh: [0.36, 0.48], nearEdge: 0.380, nearTip: [0.27, 0.76], farSh: [0.75, 0.48], farEdge: 0.765, farTip: [0.83, 0.75], crotchU: 0.55, hipV: 0.82 },
    redpanda:  { cx: 0.53, neckV: 0.45, nearSh: [0.32, 0.49], nearEdge: 0.345, nearTip: [0.22, 0.81], farSh: [0.76, 0.50], farEdge: 0.770, farTip: [0.86, 0.80], crotchU: 0.53, hipV: 0.83 },
    panda:     { cx: 0.54, neckV: 0.44, nearSh: [0.31, 0.48], nearEdge: 0.340, nearTip: [0.21, 0.81], farSh: [0.76, 0.50], farEdge: 0.770, farTip: [0.85, 0.79], crotchU: 0.54, hipV: 0.83 },
    shark:     { cx: 0.56, neckV: 0.45, nearSh: [0.38, 0.49], nearEdge: 0.398, nearTip: [0.33, 0.78], farSh: [0.74, 0.50], farEdge: 0.755, farTip: [0.81, 0.76], crotchU: 0.56, hipV: 0.82 },
  };

  // Offscreen WebGL viewport with generous padding so raised arms & wide leg strides never clip!
  const OUT_W = 360;
  const OUT_H = 380;
  // Padding box in sprite-height units: sprite occupies [0, 1] in Y (bottom=0, top=1), centered at X=0.
  const VIEW_MIN_X = -1.05;
  const VIEW_MAX_X = 1.05;
  const VIEW_MIN_Y = -0.20;
  const VIEW_MAX_Y = 1.48;

  let glCanvas = null;
  let gl = null;
  let prog = null;
  let locPos = -1;
  let locUv = -1;
  let locBounds = null;
  let locTex = null;
  let locTint = null;
  let posBuf = null;
  let uvBuf = null;
  let idxBuf = null;
  let glReady = false;

  const animalCache = new Map();

  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }
  function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  function initGL() {
    if (glReady) return true;
    try {
      glCanvas = document.createElement("canvas");
      glCanvas.width = OUT_W;
      glCanvas.height = OUT_H;
      gl = glCanvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      if (!gl) return false;

      const vsSrc = `
        attribute vec2 aPos;
        attribute vec2 aUv;
        uniform vec4 uBounds; // minX, maxX, minY, maxY
        varying vec2 vUv;
        void main() {
          float nx = ((aPos.x - uBounds.x) / (uBounds.y - uBounds.x)) * 2.0 - 1.0;
          float ny = ((aPos.y - uBounds.z) / (uBounds.w - uBounds.z)) * 2.0 - 1.0;
          gl_Position = vec4(nx, ny, 0.0, 1.0);
          vUv = aUv;
        }
      `;
      const fsSrc = `
        precision mediump float;
        uniform sampler2D uTex;
        uniform vec4 uTint; // brightness, saturation, gray, alpha
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(uTex, vUv);
          if (c.a < 0.004) discard;
          // Un-premultiply for color grading, then re-premultiply
          vec3 rgb = c.rgb / max(c.a, 0.0001);
          float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
          rgb = mix(vec3(luma), rgb, uTint.y);
          rgb = mix(rgb, vec3(luma), uTint.z);
          rgb *= uTint.x;
          float a = c.a * uTint.w;
          gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * a, a);
        }
      `;

      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.error("NemDaMesh shader error:", gl.getShaderInfoLog(s));
          return null;
        }
        return s;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return false;

      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error("NemDaMesh link error:", gl.getProgramInfoLog(prog));
        return false;
      }

      locPos = gl.getAttribLocation(prog, "aPos");
      locUv = gl.getAttribLocation(prog, "aUv");
      locBounds = gl.getUniformLocation(prog, "uBounds");
      locTex = gl.getUniformLocation(prog, "uTex");
      locTint = gl.getUniformLocation(prog, "uTint");

      posBuf = gl.createBuffer();
      uvBuf = gl.createBuffer();
      idxBuf = gl.createBuffer();

      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      glReady = true;
      return true;
    } catch (err) {
      console.warn("NemDaMesh WebGL init failed:", err);
      return false;
    }
  }

  function uploadTexture(sourceCanvas) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    return tex;
  }

  // Decompose a single official HD animal PNG into 3 seamless pixel-matched layers:
  //   1. bodyCanvas: Head + Torso + Legs (with smooth flank fur fill behind removed arm overhang)
  //   2. nearArmCanvas: Prominent near throwing arm with soft rounded plush shoulder feather
  //   3. farArmCanvas: Far balance arm (drawn behind torso so shoulder never shows a seam)
  function buildSeparatedLayers(img, cfg) {
    const W = img.naturalWidth;
    const H = img.naturalHeight;

    const srcC = document.createElement("canvas");
    srcC.width = W;
    srcC.height = H;
    const sctx = srcC.getContext("2d");
    sctx.drawImage(img, 0, 0);
    const src = sctx.getImageData(0, 0, W, H).data;

    const bodyC = document.createElement("canvas");
    bodyC.width = W; bodyC.height = H;
    const bctx = bodyC.getContext("2d");
    const bodyImg = bctx.createImageData(W, H);
    const bd = bodyImg.data;

    const nearC = document.createElement("canvas");
    nearC.width = W; nearC.height = H;
    const nctx = nearC.getContext("2d");
    const nearImg = nctx.createImageData(W, H);
    const nd = nearImg.data;

    const farC = document.createElement("canvas");
    farC.width = W; farC.height = H;
    const fctx = farC.getContext("2d");
    const farImg = fctx.createImageData(W, H);
    const fd = farImg.data;

    const [nShU, nShV] = cfg.nearSh;
    const [fShU, fShV] = cfg.farSh;
    const nBotV = Math.max(0.885, cfg.nearTip[1] + 0.068);
    const fBotV = Math.max(0.865, cfg.farTip[1] + 0.065);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      // Plump rounded torso flank curve (bulges gently OUTWARD at belly mid-height so torso NEVER looks pinched!)
      const nT = clamp01((v - nShV) / Math.max(0.1, nBotV - nShV));
      const fT = clamp01((v - fShV) / Math.max(0.1, fBotV - fShV));
      const nArmEdge = cfg.nearEdge + Math.sin(nT * Math.PI) * 0.012;
      const nTorsoFlank = cfg.nearEdge - 0.022 - Math.sin(nT * Math.PI) * 0.024;
      const fArmEdge = cfg.farEdge - Math.sin(fT * Math.PI) * 0.010;
      const fTorsoFlank = cfg.farEdge + 0.022 + Math.sin(fT * Math.PI) * 0.020;

      // Capture 100% of the rounded paw bottom cleanly (up to v~0.90) while leaving feet (v>0.92) untouched!
      const nVertTop = smoothstep(nShV - 0.055, nShV + 0.040, v);
      const nVertBot = 1.0 - smoothstep(nBotV - 0.015, nBotV + 0.022, v);
      const nVert = nVertTop * nVertBot;

      const fVertTop = smoothstep(fShV - 0.045, fShV + 0.040, v);
      const fVertBot = 1.0 - smoothstep(fBotV - 0.015, fBotV + 0.022, v);
      const fVert = fVertTop * fVertBot;

      // Trim outer arm overhang cleanly all the way past the paw bottom so ZERO ankle whisker remains!
      const nTrimZone = smoothstep(nShV + 0.035, nShV + 0.11, v) * (1.0 - smoothstep(0.905, 0.935, v));
      const fTrimZone = smoothstep(fShV + 0.035, fShV + 0.11, v) * (1.0 - smoothstep(0.895, 0.925, v));

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const idx = (y * W + x) * 4;
        const r = src[idx], g = src[idx + 1], b = src[idx + 2], a = src[idx + 3];
        if (a === 0) continue;

        // 1. Near Arm layer: plump rounded shoulder cap + wide soft inner overlap so shoulder stays 100% plush!
        const nHoriz = 1.0 - smoothstep(nArmEdge - 0.018, nArmEdge + 0.036, u);
        const shDist = Math.hypot((u - (nShU + 0.018)) / 0.105, (v - (nShV + 0.048)) / 0.092);
        const nCap = (1.0 - smoothstep(0.52, 1.0, shDist)) * smoothstep(nShV - 0.05, nShV + 0.02, v);
        const mNear = clamp01(Math.max(nHoriz * nVert, nCap * 0.92));

        // 2. Far Arm layer: extends 0.075 DEEPER inward behind torso so rotating it NEVER detaches or looks thin!
        const fHoriz = smoothstep(fArmEdge - 0.085, fArmEdge - 0.015, u);
        const mFar = clamp01(fHoriz * fVert);

        if (mNear > 0.005) {
          nd[idx] = r;
          nd[idx + 1] = g;
          nd[idx + 2] = b;
          nd[idx + 3] = Math.round(a * mNear);
        }

        if (mFar > 0.005) {
          fd[idx] = r;
          fd[idx + 1] = g;
          fd[idx + 2] = b;
          fd[idx + 3] = Math.round(a * mFar);
        }

        // 3. Body+Head+Legs layer: preserve FULL chubby rounded belly (only trim outer overhanging arm pixels!)
        const nBodyKeep = smoothstep(nTorsoFlank - 0.022, nTorsoFlank + 0.024, u);
        const fBodyKeep = 1.0 - smoothstep(fTorsoFlank - 0.024, fTorsoFlank + 0.022, u);
        const keepN = 1.0 - nTrimZone * (1.0 - nBodyKeep);
        const keepF = 1.0 - fTrimZone * (1.0 - fBodyKeep);
        const bodyKeep = clamp01(Math.min(keepN, keepF));

        if (bodyKeep > 0.005) {
          let br = r, bg = g, bb = b;
          // Smoothly blend inward flank fur over any arm-shadow crease near the rounded flank edge
          if (nTrimZone > 0.15 && u < nArmEdge + 0.025 && u > nTorsoFlank - 0.025) {
            const sampleX = Math.min(W - 1, Math.round((nArmEdge + 0.055) * W));
            const sIdx = (y * W + sampleX) * 4;
            if (src[sIdx + 3] > 180) {
              const blend = clamp01((nArmEdge + 0.025 - u) / 0.075) * nTrimZone * 0.78;
              const shade = 0.94;
              br = Math.round(r * (1 - blend) + src[sIdx] * shade * blend);
              bg = Math.round(g * (1 - blend) + src[sIdx + 1] * shade * blend);
              bb = Math.round(b * (1 - blend) + src[sIdx + 2] * shade * blend);
            }
          } else if (fTrimZone > 0.15 && u > fArmEdge - 0.025 && u < fTorsoFlank + 0.025) {
            const sampleX = Math.max(0, Math.round((fArmEdge - 0.055) * W));
            const sIdx = (y * W + sampleX) * 4;
            if (src[sIdx + 3] > 180) {
              const blend = clamp01((u - (fArmEdge - 0.025)) / 0.075) * fTrimZone * 0.72;
              const shade = 0.94;
              br = Math.round(r * (1 - blend) + src[sIdx] * shade * blend);
              bg = Math.round(g * (1 - blend) + src[sIdx + 1] * shade * blend);
              bb = Math.round(b * (1 - blend) + src[sIdx + 2] * shade * blend);
            }
          }
          bd[idx] = br;
          bd[idx + 1] = bg;
          bd[idx + 2] = bb;
          bd[idx + 3] = Math.round(a * bodyKeep);
        }
      }
    }

    bctx.putImageData(bodyImg, 0, 0);
    nctx.putImageData(nearImg, 0, 0);
    fctx.putImageData(farImg, 0, 0);
    return { bodyC, nearC, farC };
  }

  // Build triangulated 2D grid mesh with optional vertical crotch slit so left/right legs separate cleanly!
  function buildGridMesh(cols, rows, aspect, slitU, slitStartV) {
    const uvs = [];
    const basePos = [];
    const indices = [];

    // Find exact column index closest to slitU (for body mesh leg separation)
    const slitCol = slitU != null ? Math.max(1, Math.min(cols - 1, Math.round(slitU * cols))) : -1;
    const slitRow = slitStartV != null ? Math.max(1, Math.min(rows - 1, Math.round(slitStartV * rows))) : rows + 1;

    // Store vertex indices per (r, c), with optional duplicate right-side vertex along the vertical crotch slit
    const leftIdx = Array.from({ length: rows + 1 }, () => new Int32Array(cols + 1));
    const rightIdx = Array.from({ length: rows + 1 }, () => new Int32Array(cols + 1));
    const sideTag = []; // -1 left of slit, +1 right of slit, 0 shared

    let vCount = 0;
    const addVert = (u, v, side) => {
      uvs.push(u, v);
      // Sprite coordinates: X centered at 0 in [-aspect/2, +aspect/2], Y=0 at feet (v=1), Y=1 at top (v=0)
      basePos.push((u - 0.5) * aspect, 1.0 - v);
      sideTag.push(side);
      return vCount++;
    };

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        if (c === slitCol && r >= slitRow) {
          leftIdx[r][c] = addVert(u, v, -1);
          rightIdx[r][c] = addVert(u, v, 1);
        } else {
          const id = addVert(u, v, c < slitCol ? -1 : (c > slitCol ? 1 : 0));
          leftIdx[r][c] = id;
          rightIdx[r][c] = id;
        }
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const useRightOnLeftEdge = (c === slitCol && r >= slitRow);
        const useRightOnLeftEdgeBot = (c === slitCol && (r + 1) >= slitRow);
        const i00 = useRightOnLeftEdge ? rightIdx[r][c] : leftIdx[r][c];
        const i10 = leftIdx[r][c + 1];
        const i01 = useRightOnLeftEdgeBot ? rightIdx[r + 1][c] : leftIdx[r + 1][c];
        const i11 = leftIdx[r + 1][c + 1];
        indices.push(i00, i10, i11, i00, i11, i01);
      }
    }

    return {
      count: vCount,
      uvs: new Float32Array(uvs),
      basePos: new Float32Array(basePos),
      deformedPos: new Float32Array(basePos.length),
      sideTag: new Int8Array(sideTag),
      indices: new Uint16Array(indices),
    };
  }

  // 2D affine helper: rotate point (x, y) around pivot (px, py) by angle rad + translate (tx, ty)
  function rotPt(x, y, px, py, ang, tx, ty) {
    const dx = x - px;
    const dy = y - py;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [px + dx * c - dy * s + tx, py + dx * s + dy * c + ty];
  }

  function ensureAnimalEntry(animalId, img) {
    const existing = animalCache.get(animalId);
    if (existing && existing.srcImg === img) return existing;
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    if (!initGL()) return null;

    const cfg = RIG_CONFIG[animalId] || RIG_CONFIG.nemo;
    const aspect = img.naturalWidth / img.naturalHeight;
    const { bodyC, nearC, farC } = buildSeparatedLayers(img, cfg);

    // Body mesh has 20x24 grid with clean vertical crotch slit ONLY in the lower leg zone (v >= 0.87) so belly NEVER cracks!
    const bodyMesh = buildGridMesh(20, 24, aspect, cfg.crotchU, Math.min(0.89, cfg.hipV + 0.055));
    // Arm meshes are dense smooth 14x18 grids for plush shoulder+elbow curve bending!
    const armMesh = buildGridMesh(14, 18, aspect, null, null);

    // Pre-upload static UV & index buffers once per animal for blazing 60fps performance
    for (const m of [bodyMesh, armMesh]) {
      m.uvGpu = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, m.uvGpu);
      gl.bufferData(gl.ARRAY_BUFFER, m.uvs, gl.STATIC_DRAW);
      m.idxGpu = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idxGpu);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
    }

    const entry = {
      id: animalId,
      srcImg: img,
      cfg,
      aspect,
      texBody: uploadTexture(bodyC),
      texNear: uploadTexture(nearC),
      texFar: uploadTexture(farC),
      bodyMesh,
      armMesh,
    };
    animalCache.set(animalId, entry);
    return entry;
  }

  // Transform a single vertex through the body/torso/head/legs hierarchy
  function deformBodyVertex(x, y, u, v, side, cfg, aspect, pose) {
    const hipX = (cfg.cx - 0.5) * aspect;
    const hipY = 1.0 - cfg.hipV;
    const neckX = (cfg.cx - 0.5) * aspect;
    const neckY = 1.0 - cfg.neckV;

    // 1. Breath expansion around chest center
    const chestY = 1.0 - (cfg.neckV + cfg.hipV) * 0.5;
    const breathW = smoothstep(0.25, 0.55, v) * (1.0 - smoothstep(0.75, 0.92, v));
    let px = x + (x - hipX) * (pose.breath || 0) * breathW;
    let py = y + (y - chestY) * (pose.breath || 0) * 0.5 * breathW;

    // 2. Smooth 2-leg independent stride (starts strictly below hip line so belly stays 100% plump & unbroken!)
    const legZone = smoothstep(cfg.hipV - 0.015, cfg.hipV + 0.085, v);
    if (legZone > 0.001) {
      const isFront = side > 0 || (side === 0 && u >= cfg.crotchU);
      const legAng = isFront ? (pose.frontLegRot || 0) : (pose.backLegRot || 0);
      const legTx = isFront ? (pose.frontLegTx || 0) : (pose.backLegTx || 0);
      const legTy = isFront ? (pose.frontLegTy || 0) : (pose.backLegTy || 0);
      const legPivotX = ((isFront ? cfg.crotchU + 0.11 : cfg.crotchU - 0.11) - 0.5) * aspect;
      const legPivotY = hipY + 0.02;
      const [lx, ly] = rotPt(px, py, legPivotX, legPivotY, legAng * legZone, legTx * legZone, legTy * legZone);
      px = lx;
      py = ly;
    }

    // 3. Upper body / torso lean & coil around hip pivot (feet stay grounded!)
    const upperW = 1.0 - smoothstep(cfg.hipV - 0.06, cfg.hipV + 0.06, v);
    if (upperW > 0.001) {
      const torsoRot = (pose.torsoRot || 0) * upperW;
      const torsoTx = (pose.torsoTx || 0) * upperW;
      const torsoTy = (pose.torsoTy || 0) * upperW;
      const [tx, ty] = rotPt(px, py, hipX, hipY, torsoRot, torsoTx, torsoTy);
      px = tx;
      py = ty;
    }

    // 4. Independent smooth head nod / aim-tracking around neck pivot
    const headW = 1.0 - smoothstep(cfg.neckV - 0.06, cfg.neckV + 0.04, v);
    if (headW > 0.001 && pose.headRot) {
      // Transform neck pivot by torso first so head stays welded to neck!
      const [nx, ny] = rotPt(neckX, neckY, hipX, hipY, pose.torsoRot || 0, pose.torsoTx || 0, pose.torsoTy || 0);
      const [hx, hy] = rotPt(px, py, nx, ny, pose.headRot * headW, 0, 0);
      px = hx;
      py = hy;
    }

    return [px, py];
  }

  // Transform a single arm vertex with 2-segment plush bend (shoulder rotation + soft elbow flex)
  // while keeping the shoulder welded seamlessly to the torso transform!
  function deformArmVertex(x, y, u, v, shUV, tipUV, armRot, elbowBend, cfg, aspect, pose) {
    const hipX = (cfg.cx - 0.5) * aspect;
    const hipY = 1.0 - cfg.hipV;
    const shX = (shUV[0] - 0.5) * aspect;
    const shY = 1.0 - shUV[1];
    const tipY = 1.0 - tipUV[1];
    const armLen = Math.max(0.15, shY - tipY);

    // Distance fraction along arm from shoulder (0) to paw tip (1)
    const along = clamp01((shY - y) / armLen);
    // Soft plush shoulder bend (0 at upper shoulder blend -> 1 along mid/lower arm)
    const shInfluence = smoothstep(-0.08, 0.24, (shY - y) / armLen);
    const elbowInfluence = smoothstep(0.32, 0.92, along);

    // 1. Rotate arm around shoulder pivot
    let [ax, ay] = rotPt(x, y, shX, shY, armRot * shInfluence, 0, 0);

    // 2. Soft elbow bend around mid-arm joint (already rotated by shoulder)
    if (Math.abs(elbowBend) > 0.001 && elbowInfluence > 0.001) {
      const [ex, ey] = rotPt(shX, shY - armLen * 0.48, shX, shY, armRot, 0, 0);
      const [bx, by] = rotPt(ax, ay, ex, ey, elbowBend * elbowInfluence, 0, 0);
      ax = bx;
      ay = by;
    }

    // 3. Apply torso lean/coil so shoulder stays 100% locked to the moving torso!
    const [fx, fy] = rotPt(ax, ay, hipX, hipY, pose.torsoRot || 0, pose.torsoTx || 0, pose.torsoTy || 0);
    return [fx, fy];
  }

  function drawMeshPass(mesh, tex, tint) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform4f(locTint, tint[0], tint[1], tint[2], tint[3]);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.deformedPos, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvGpu || uvBuf);
    gl.enableVertexAttribArray(locUv);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxGpu || idxBuf);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  function renderToOffscreen(entry, pose, tint) {
    const { cfg, aspect, bodyMesh, armMesh } = entry;

    gl.viewport(0, 0, OUT_W, OUT_H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform4f(locBounds, VIEW_MIN_X, VIEW_MAX_X, VIEW_MIN_Y, VIEW_MAX_Y);
    gl.uniform1i(locTex, 0);

    // --- PASS 1 (Back): Far Arm Mesh ---
    {
      const src = armMesh.basePos;
      const dst = armMesh.deformedPos;
      const uvs = armMesh.uvs;
      const farRot = pose.farArmRot || 0;
      const farElbow = pose.farArmElbow || 0;
      for (let i = 0; i < armMesh.count; i++) {
        const j = i * 2;
        const [rx, ry] = deformArmVertex(src[j], src[j + 1], uvs[j], uvs[j + 1], cfg.farSh, cfg.farTip, farRot, farElbow, cfg, aspect, pose);
        dst[j] = rx;
        dst[j + 1] = ry;
      }
      drawMeshPass(armMesh, entry.texFar, tint);
    }

    // --- PASS 2 (Middle): Body + Head + 2-Leg Mesh ---
    {
      const src = bodyMesh.basePos;
      const dst = bodyMesh.deformedPos;
      const uvs = bodyMesh.uvs;
      const side = bodyMesh.sideTag;
      for (let i = 0; i < bodyMesh.count; i++) {
        const j = i * 2;
        const [rx, ry] = deformBodyVertex(src[j], src[j + 1], uvs[j], uvs[j + 1], side[i], cfg, aspect, pose);
        dst[j] = rx;
        dst[j + 1] = ry;
      }
      drawMeshPass(bodyMesh, entry.texBody, tint);
    }

    // --- PASS 3 (Front): Near Throwing Arm Mesh ---
    {
      const src = armMesh.basePos;
      const dst = armMesh.deformedPos;
      const uvs = armMesh.uvs;
      const nearRot = pose.nearArmRot || 0;
      const nearElbow = pose.nearArmElbow || 0;
      for (let i = 0; i < armMesh.count; i++) {
        const j = i * 2;
        const [rx, ry] = deformArmVertex(src[j], src[j + 1], uvs[j], uvs[j + 1], cfg.nearSh, cfg.nearTip, nearRot, nearElbow, cfg, aspect, pose);
        dst[j] = rx;
        dst[j + 1] = ry;
      }
      drawMeshPass(armMesh, entry.texNear, tint);
    }
  }

  // Compute exact transformed paw position in 2D character local coordinates (feet at y = +5, height = targetH)
  function getPawLocalPos(animalId, img, targetH, pose) {
    const cfg = RIG_CONFIG[animalId] || RIG_CONFIG.nemo;
    const aspect = (img && img.complete && img.naturalWidth > 0) ? (img.naturalWidth / img.naturalHeight) : 0.85;
    const tipX = (cfg.nearTip[0] - 0.5) * aspect;
    const tipY = 1.0 - cfg.nearTip[1];
    const [rx, ry] = deformArmVertex(
      tipX, tipY, cfg.nearTip[0], cfg.nearTip[1],
      cfg.nearSh, cfg.nearTip,
      pose.nearArmRot || 0, pose.nearArmElbow || 0,
      cfg, aspect, pose
    );
    // Map sprite unit coords (X in [-aspect/2, aspect/2], Y in [0, 1] bottom->top) to canvas local coords (Y bottom = +5, top = 5 - targetH)
    return {
      x: rx * targetH,
      y: 5 - ry * targetH,
      angle: -(pose.nearArmRot || 0) - (pose.nearArmElbow || 0) * 0.7 - (pose.torsoRot || 0),
    };
  }

  // Main draw entry called by nemda.js inside character's local transform (origin at GROUND_Y, flipped by facing)
  function drawDeformedAnimal(ctx, animalId, img, targetH, pose, opts) {
    const entry = ensureAnimalEntry(animalId, img);
    if (!entry) return false;

    const hitFlash = (opts && opts.hitFlash) || 0;
    const dead = !!(opts && opts.dead);
    const alpha = (opts && opts.alpha != null) ? opts.alpha : 1.0;

    let brightness = 1.0, sat = 1.0, gray = 0.0;
    if (hitFlash > 0) {
      brightness = 1.0 + hitFlash * 0.85;
      sat = 1.0 + hitFlash * 0.42;
    } else if (dead) {
      brightness = 0.80;
      gray = 0.72;
    }

    renderToOffscreen(entry, pose, [brightness, sat, gray, alpha]);

    // Map offscreen WebGL bounds [VIEW_MIN_X..VIEW_MAX_X] x [VIEW_MIN_Y..VIEW_MAX_Y] onto canvas targetH!
    const dstX = VIEW_MIN_X * targetH;
    const dstW = (VIEW_MAX_X - VIEW_MIN_X) * targetH;
    const dstY = 5 - VIEW_MAX_Y * targetH;
    const dstH = (VIEW_MAX_Y - VIEW_MIN_Y) * targetH;

    ctx.drawImage(glCanvas, 0, 0, OUT_W, OUT_H, dstX, dstY, dstW, dstH);
    return true;
  }

  window.NemDaMesh = {
    available: initGL(),
    draw: drawDeformedAnimal,
    getPawPos: getPawLocalPos,
  };
})();
