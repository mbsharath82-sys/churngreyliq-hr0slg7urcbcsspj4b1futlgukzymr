/* Churnaut: maths, springs and a very small WebGL2 layer. No dependencies. */
(function () {
'use strict';
const CH = (window.CH = window.CH || {});

/* ---------- maths ---------- */
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); };
const ease = {
  io: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: t => 1 - Math.pow(1 - t, 4),
  in: t => t * t * t,
};
const M4 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  /* translate, rotate (z then x then y), scale */
  trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz);
    // R = Ry * Rx * Rz
    const m00 = cy * cz + syn * sxn * szn, m01 = -cy * szn + syn * sxn * cz, m02 = syn * cx;
    const m10 = cx * szn, m11 = cx * cz, m12 = -sxn;
    const m20 = -syn * cz + cy * sxn * szn, m21 = syn * szn + cy * sxn * cz, m22 = cy * cx;
    return new Float32Array([m00 * sx, m10 * sx, m20 * sx, 0, m01 * sy, m11 * sy, m21 * sy, 0, m02 * sz, m12 * sz, m22 * sz, 0, x, y, z, 1]);
  },
  inv(m) {
    const o = new Float32Array(16), a = m;
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6],
      b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  },
};

/* damped spring, stable at any frame time */
class Spring {
  constructor(v = 0, k = 170, c = 22) { this.v = v; this.t = v; this.vel = 0; this.k = k; this.c = c; }
  step(dt) {
    let n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n;
    while (n--) { this.vel += ((this.t - this.v) * this.k - this.vel * this.c) * h; this.v += this.vel * h; }
    return this.v;
  }
  snap(v) { this.v = this.t = v; this.vel = 0; return v; }
}
const damp = (a, b, l, dt) => mix(b, a, Math.exp(-l * dt));

/* ---------- WebGL2 ---------- */
class GLX {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl; this.canvas = canvas;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.quad = this.mesh([-1, -1, 1, -1, -1, 1, 1, 1], 2, null, gl.TRIANGLE_STRIP);
    this.unitQuad = this.mesh([0, 0, 1, 0, 0, 1, 1, 1], 2, null, gl.TRIANGLE_STRIP);
  }
  prog(vs, fs, name) {
    const gl = this.gl, p = gl.createProgram(), sh = [];
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); sh.push(o);
    });
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aI'); gl.linkProgram(p);
    return { p, sh, name, u: null };
  }
  /* linking is checked lazily so drivers can compile shaders in parallel */
  use(P) {
    const gl = this.gl;
    if (!P.u) {
      if (!gl.getProgramParameter(P.p, gl.LINK_STATUS))
        throw new Error(P.name + ': ' + (P.sh.map(s => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(P.p)));
      P.u = {}; const n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); let unit = 0;
      gl.useProgram(P.p);
      for (let i = 0; i < n; i++) {
        const inf = gl.getActiveUniform(P.p, i), k = inf.name.replace('[0]', '');
        const l = gl.getUniformLocation(P.p, inf.name), t = inf.type;
        const o = { l, t }; if (t === gl.SAMPLER_2D) { o.unit = unit++; gl.uniform1i(l, o.unit); }
        P.u[k] = o;
      }
    }
    gl.useProgram(P.p); this.cur = P; return this;
  }
  set(vals) {
    const gl = this.gl, U = this.cur.u;
    for (const k in vals) {
      const o = U[k]; if (!o) continue; const v = vals[k];
      switch (o.t) {
        case gl.FLOAT: v.length ? gl.uniform1fv(o.l, v) : gl.uniform1f(o.l, v); break;
        case gl.INT: gl.uniform1i(o.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(o.l, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(o.l, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(o.l, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(o.l, false, v); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + o.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); break;
      }
    }
    return this;
  }
  mesh(data, size, idx, mode) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
    let n = data.length / size, type = 0;
    if (idx) {
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); const big = data.length / size > 65535;
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW); n = idx.length; type = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }
    gl.bindVertexArray(null);
    return { vao, n, type, mode: mode ?? gl.TRIANGLES };
  }
  draw(m, inst) {
    const gl = this.gl; gl.bindVertexArray(m.vao);
    if (m.type) inst ? gl.drawElementsInstanced(m.mode, m.n, m.type, 0, inst) : gl.drawElements(m.mode, m.n, m.type, 0);
    else inst ? gl.drawArraysInstanced(m.mode, 0, m.n, inst) : gl.drawArrays(m.mode, 0, m.n);
  }
  /* greyscale render target: one channel, so colour is impossible by construction */
  target(w, h) {
    const gl = this.gl, tex = gl.createTexture(); w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, w, h);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  target2(w, h) { /* two channels: tube shadow + caustic */
    const gl = this.gl, tex = gl.createTexture(); w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, w, h);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  msaa(w, h, samples) {
    const gl = this.gl, fbo = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    const s = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.R8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { fbo, c, d, w, h };
  }
  free(t) { if (!t) return; const gl = this.gl; if (t.tex) gl.deleteTexture(t.tex); if (t.c) gl.deleteRenderbuffer(t.c); if (t.d) gl.deleteRenderbuffer(t.d); gl.deleteFramebuffer(t.fbo); }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); t ? gl.viewport(0, 0, t.w, t.h) : gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
  resolve(ms, t) {
    const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fbo);
    gl.blitFramebuffer(0, 0, ms.w, ms.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  /* upload a 2D canvas as one grey channel, mipmapped */
  fromCanvas(cv, old) {
    const gl = this.gl, tex = old || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return tex;
  }
  curveTex(n) {
    const gl = this.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, 1);
    for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST);
    return tex;
  }
  putCurve(tex, arr, n) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, 1, gl.RGBA, gl.FLOAT, arr); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }
}

Object.assign(CH, { clamp, mix, ss, ease, M4, Spring, damp, GLX });
})();
