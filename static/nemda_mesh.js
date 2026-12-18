// =============================================================================
// nemda_mesh.js — WebGL 2D Skeletal Mesh Deformer (Spine2D / Live2D style)
// Deforms the 10 official HD Party Animals PNG renders with soft-skinned bones:
//   torso, head, backLeg, frontLeg (arms are part of the body; the weapon swings separately)
// Zero external dependencies, 60fps HiDPI offscreen WebGL1 compositing.
// =============================================================================
(function () {
  "use strict";

  // Per-species pivots (normalized UV: u left->right, v top->bottom); nearSh/nearTip drive the weapon swing.
  const RIG_CONFIG = {
    nemo:      { cx: 0.57, neckV: 0.45, nearSh: [0.38, 0.50], nearTip: [0.31, 0.82], crotchU: 0.57, hipV: 0.82 },
    macchiato: { cx: 0.56, neckV: 0.45, nearSh: [0.37, 0.50], nearTip: [0.30, 0.80], crotchU: 0.57, hipV: 0.82 },
    tiagra:    { cx: 0.55, neckV: 0.44, nearSh: [0.36, 0.49], nearTip: [0.29, 0.80], crotchU: 0.56, hipV: 0.82 },
    underbite: { cx: 0.57, neckV: 0.44, nearSh: [0.39, 0.49], nearTip: [0.33, 0.80], crotchU: 0.58, hipV: 0.82 },
    coco:      { cx: 0.62, neckV: 0.45, nearSh: [0.42, 0.50], nearTip: [0.35, 0.82], crotchU: 0.62, hipV: 0.82 },
    carrot:    { cx: 0.57, neckV: 0.48, nearSh: [0.38, 0.53], nearTip: [0.31, 0.82], crotchU: 0.59, hipV: 0.83 },
    harry:     { cx: 0.64, neckV: 0.48, nearSh: [0.43, 0.53], nearTip: [0.36, 0.81], crotchU: 0.64, hipV: 0.83 },
    bacon:     { cx: 0.55, neckV: 0.48, nearSh: [0.37, 0.52], nearTip: [0.29, 0.82], crotchU: 0.56, hipV: 0.83 },
    barbie:    { cx: 0.56, neckV: 0.44, nearSh: [0.35, 0.49], nearTip: [0.25, 0.84], crotchU: 0.56, hipV: 0.83 },
    valiente:  { cx: 0.62, neckV: 0.48, nearSh: [0.42, 0.52], nearTip: [0.34, 0.82], crotchU: 0.62, hipV: 0.83 },
    sahur:     { cx: 0.53, neckV: 0.39, nearSh: [0.32, 0.43], nearTip: [0.27, 0.74], crotchU: 0.53, hipV: 0.75 },
    otter:     { cx: 0.52, neckV: 0.44, nearSh: [0.30, 0.48], nearTip: [0.22, 0.80], crotchU: 0.52, hipV: 0.83 },
    wolf:      { cx: 0.57, neckV: 0.46, nearSh: [0.38, 0.50], nearTip: [0.31, 0.80], crotchU: 0.57, hipV: 0.82 },
    unicorn:   { cx: 0.54, neckV: 0.46, nearSh: [0.32, 0.50], nearTip: [0.22, 0.82], crotchU: 0.54, hipV: 0.83 },
    owl:       { cx: 0.55, neckV: 0.44, nearSh: [0.36, 0.48], nearTip: [0.27, 0.76], crotchU: 0.55, hipV: 0.82 },
    redpanda:  { cx: 0.53, neckV: 0.45, nearSh: [0.32, 0.49], nearTip: [0.22, 0.81], crotchU: 0.53, hipV: 0.83 },
    panda:     { cx: 0.54, neckV: 0.44, nearSh: [0.31, 0.48], nearTip: [0.21, 0.81], crotchU: 0.54, hipV: 0.83 },
    shark:     { cx: 0.56, neckV: 0.45, nearSh: [0.38, 0.49], nearTip: [0.33, 0.78], crotchU: 0.56, hipV: 0.82 },
  };

  // Offscreen WebGL viewport with generous padding so raised arms & wide leg strides never clip!
  // 2x supersampled: the sprite is rendered near its native ~480px, then scaled down, for clean edges.
  const OUT_W = 720;
  const OUT_H = 760;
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
    
    // Single un-split mesh: the arms stay painted on the body, so nothing can smear or detach.
    // Crotch slit ONLY in the lower leg zone (v >= 0.87) so the belly never cracks.
    const bodyMesh = buildGridMesh(20, 24, aspect, cfg.crotchU, Math.min(0.89, cfg.hipV + 0.055));

    // Pre-upload static UV & index buffers once per animal for blazing 60fps performance
    for (const m of [bodyMesh]) {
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
      texBody: uploadTexture(img),
      bodyMesh,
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
    const { cfg, aspect, bodyMesh } = entry;

    gl.viewport(0, 0, OUT_W, OUT_H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform4f(locBounds, VIEW_MIN_X, VIEW_MAX_X, VIEW_MIN_Y, VIEW_MAX_Y);
    gl.uniform1i(locTex, 0);

    // Body + Head + 2-Leg Mesh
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
  }

  // Weapon swing path (feet at y = +5, height = targetH): the weapon orbits the near shoulder on its own
  // while the body sprite only leans, so no pixels of the character have to be cut out and rotated.
  function getPawLocalPos(animalId, img, targetH, pose) {
    const cfg = RIG_CONFIG[animalId] || RIG_CONFIG.nemo;
    const aspect = (img && img.complete && img.naturalWidth > 0) ? (img.naturalWidth / img.naturalHeight) : 0.85;
    const toLocal = (uv) => [(uv[0] - 0.5) * aspect, 1.0 - uv[1]];
    const [tipX, tipY] = toLocal(cfg.nearTip);
    const [shX, shY] = toLocal(cfg.nearSh);
    const swing = (pose.nearArmRot || 0) + (pose.nearArmElbow || 0) * 0.5;
    const [ax, ay] = rotPt(tipX, tipY, shX, shY, swing, 0, 0);
    const hipX = (cfg.cx - 0.5) * aspect;
    const [rx, ry] = rotPt(ax, ay, hipX, 1.0 - cfg.hipV, pose.torsoRot || 0, pose.torsoTx || 0, pose.torsoTy || 0);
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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(glCanvas, 0, 0, OUT_W, OUT_H, dstX, dstY, dstW, dstH);
    return true;
  }

  window.NemDaMesh = {
    available: initGL(),
    draw: drawDeformedAnimal,
    getPawPos: getPawLocalPos,
  };
})();
