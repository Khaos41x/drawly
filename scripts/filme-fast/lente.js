// Uma câmera de verdade em WebGL: cada quadro é a média de dezenas de fotos tiradas de pontos diferentes
// da lente e de instantes diferentes do obturador. Foco raso e borrão de movimento saem daí, sem truque.
const V = `#version 300 es
uniform mat4 m; uniform vec3 o, ex, ey; uniform vec4 uv; out vec2 t; out vec3 w;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); w = o + ex*q.x + ey*q.y; t = mix(uv.xy, uv.zw, q); gl_Position = m*vec4(w,1.); }`;
const F = `#version 300 es
precision highp float; in vec2 t; in vec3 w; out vec4 c; uniform sampler2D s; uniform vec4 cor; uniform vec3 olho, frente; uniform vec4 luz; uniform vec2 poca; uniform float abre, foco, n, k;
void main(){ float d = dot(w-olho, frente); float coc = abre*abs(d-foco)/d*n;
 vec4 x = texture(s, t, log2(max(1., coc))) * cor;
 float l = mix(1., poca.x + (1.-poca.x)*exp(-dot(w.xy-luz.xy, w.xy-luz.xy)/(luz.z*luz.z)), k);
 c = vec4(x.rgb*l, x.a); }`;
const T = `#version 300 es
out vec2 t; void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); t = q; gl_Position = vec4(q*2.-1.,0.,1.); }`;
const SOMA = `#version 300 es
precision highp float; in vec2 t; out vec4 c; uniform sampler2D s; uniform float p; void main(){ c = vec4(texture(s,t).rgb*p, 1.); }`;
const FIM = `#version 300 es
precision highp float; in vec2 t; out vec4 c; uniform sampler2D s, letra; uniform float claro, semente; uniform vec2 tam;
float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + semente)*43758.5453); }
void main(){ vec3 x = texture(s,t).rgb*claro; vec2 q = t-.5; x *= 1. - dot(q,q)*.55; vec4 l = texture(letra, vec2(t.x, 1.-t.y)); x = x*(1.-l.a) + l.rgb;
 float g = (r(t*tam)+r(t*tam+7.)-1.)*1.6/255.; c = vec4(x+g,1.); }`;

const sub = (a, b) => a.map((v, i) => v - b[i]), cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norma = (a) => a.map((v) => v / Math.hypot(...a)), ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Lente {
  constructor(tela, amostras) {
    const g = (this.g = tela.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    g.getExtension("EXT_color_buffer_float");
    g.getExtension("OES_texture_float_linear");
    this.aniso = g.getExtension("EXT_texture_filter_anisotropic");
    [this.w, this.h, this.n] = [tela.width, tela.height, amostras];
    const prog = (v, f) => {
      const p = g.createProgram();
      for (const [tipo, fonte] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) {
        const s = g.createShader(tipo);
        g.shaderSource(s, fonte);
        g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
        g.attachShader(p, s);
      }
      g.linkProgram(p);
      const u = {};
      for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) {
        const { name } = g.getActiveUniform(p, i);
        u[name] = g.getUniformLocation(p, name);
      }
      return { p, u };
    };
    [this.peca, this.soma, this.fim] = [prog(V, F), prog(T, SOMA), prog(T, FIM)];
    const alvo = (formato) => {
      const t = g.createTexture(), f = g.createFramebuffer();
      g.bindTexture(g.TEXTURE_2D, t);
      g.texStorage2D(g.TEXTURE_2D, 1, formato, this.w, this.h);
      for (const q of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, q, g.NEAREST);
      g.bindFramebuffer(g.FRAMEBUFFER, f);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      return { t, f };
    };
    [this.uma, this.todas] = [alvo(g.RGBA16F), alvo(g.RGBA16F)];
    g.bindVertexArray(g.createVertexArray());
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.branco = this.textura();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.letra = this.textura();
  }
  textura(imagem, repete) {
    const g = this.g, t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (const q of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, q, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    if (imagem) this.subir(t, imagem);
    return t;
  }
  subir(t, imagem, mapas = true) {
    const g = this.g;
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, imagem);
    if (!mapas) return;
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
    g.generateMipmap(g.TEXTURE_2D);
  }
  /** Espera a placa terminar o que recebeu e descansa na mesma medida, para o computador continuar usável. */
  async respirar(folga) {
    const g = this.g, t = performance.now(), marco = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
    g.flush();
    while (g.clientWaitSync(marco, 0, 0) === g.TIMEOUT_EXPIRED) await new Promise((r) => setTimeout(r, 1));
    g.deleteSync(marco);
    await new Promise((r) => setTimeout(r, Math.max(2, (performance.now() - t) * folga)));
  }
  /** montar(fração do obturador) devolve { camera, pecas } daquele instante. */
  async fotografar(montar, { claro = 1, letra, semente = 0, folga = 0 }) {
    const g = this.g, { peca } = this;
    g.viewport(0, 0, this.w, this.h);
    g.bindFramebuffer(g.FRAMEBUFFER, this.todas.f);
    g.clearColor(0, 0, 0, 1);
    g.clear(g.COLOR_BUFFER_BIT);
    const n = claro > 0 ? this.n : 0;
    for (let i = 0; i < n; i++) {
      const cena = montar((i * 0.618034) % 1);
      if (!cena) break;
      const c = cena.camera, raio = Math.sqrt((i + 0.5) / n), ang = i * 2.399963;
      const f0 = norma(sub(c.alvo, c.olho)), lado = norma(cruz(f0, c.cima)), topo = cruz(lado, f0), foco = c.foco ?? Math.hypot(...sub(c.alvo, c.olho));
      const [lx, ly] = [Math.cos(ang) * raio * c.abre, Math.sin(ang) * raio * c.abre];
      const olho = c.olho.map((v, k) => v + lado[k] * lx + topo[k] * ly);
      // O plano de foco fica parado: só o resto se espalha.
      const perto = 1, fundo = 60000, e = 1 / Math.tan(c.campo / 2), a = this.w / this.h;
      const dx = ((i * 0.7549) % 1) - 0.5, dy = ((i * 0.5698) % 1) - 0.5;
      const P = [e / a, 0, 0, 0, 0, e, 0, 0, (-lx / foco) * (e / a) + (dx * 2) / this.w, (-ly / foco) * e + (dy * 2) / this.h, (fundo + perto) / (perto - fundo), -1, 0, 0, (2 * fundo * perto) / (perto - fundo), 0];
      const W = [lado[0], topo[0], -f0[0], 0, lado[1], topo[1], -f0[1], 0, lado[2], topo[2], -f0[2], 0, -ponto(lado, olho), -ponto(topo, olho), ponto(f0, olho), 1];
      const m = new Float32Array(16);
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let k = 0; k < 4; k++) m[x * 4 + y] += P[k * 4 + y] * W[x * 4 + k];
      g.bindFramebuffer(g.FRAMEBUFFER, this.uma.f);
      g.clear(g.COLOR_BUFFER_BIT);
      g.useProgram(peca.p);
      g.uniformMatrix4fv(peca.u.m, false, m);
      g.uniform3fv(peca.u.olho, olho);
      g.uniform3fv(peca.u.frente, f0);
      g.uniform1f(peca.u.abre, c.abre);
      g.uniform1f(peca.u.foco, foco);
      g.uniform1f(peca.u.n, ((this.h * e) / 2 / foco) * (3.2 / Math.sqrt(n)));
      g.uniform4f(peca.u.luz, c.luz[0], c.luz[1], c.luz[2], 0);
      g.uniform2f(peca.u.poca, c.luz[3], 0);
      g.activeTexture(g.TEXTURE0);
      g.enable(g.BLEND);
      for (const p of cena.pecas) {
        g.blendFunc(g.ONE, p.soma ? g.ONE : g.ONE_MINUS_SRC_ALPHA);
        g.bindTexture(g.TEXTURE_2D, p.t ?? this.branco);
        g.uniform3fv(peca.u.o, p.o);
        g.uniform3fv(peca.u.ex, p.ex);
        g.uniform3fv(peca.u.ey, p.ey);
        g.uniform4fv(peca.u.uv, p.uv ?? [0, 0, 1, 1]);
        g.uniform4fv(peca.u.cor, p.cor ?? [1, 1, 1, 1]);
        g.uniform1f(peca.u.k, p.luz ?? 0);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      }
      g.bindFramebuffer(g.FRAMEBUFFER, this.todas.f);
      g.useProgram(this.soma.p);
      g.blendFunc(g.ONE, g.ONE);
      g.bindTexture(g.TEXTURE_2D, this.uma.t);
      g.uniform1f(this.soma.u.p, 1 / n);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      if (folga && i % 4 === 3) await this.respirar(folga);
    }
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.useProgram(this.fim.p);
    g.activeTexture(g.TEXTURE1);
    this.subir(this.letra, letra, false);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.todas.t);
    g.uniform1i(this.fim.u.letra, 1);
    g.uniform1f(this.fim.u.claro, claro);
    g.uniform1f(this.fim.u.semente, semente % 97);
    g.uniform2f(this.fim.u.tam, this.w, this.h);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}
