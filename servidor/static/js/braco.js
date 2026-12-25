/* O braco do toca-discos em 3D de verdade (WebGL): tubo, cabeca, capsula, agulha, contrapeso, base e apoio, com metal que reflete
   um "estudio" inventado (luz grande de cima e da esquerda, faixa de luz a direita), sombra macia e um reflexo leve no disco.
   Mesmas medidas da vitrola: x para a direita, y para baixo, z para cima, em "u". O braco e modelado apontando para +y, com o pivo em (0,0)
   e a agulha em (0, L). Sem WebGL, a vitrola usa o braco simples de CSS. */
const GRAU = Math.PI / 180;
export const PIVO = [88.4, 18], COMP = 56, ALTO = 11.4;      // pivo no tampo, distancia ate a agulha, altura do eixo do braco
const DESVIO = 21 * GRAU;                                    // angulo da cabeca em relacao ao braco, como nos de verdade

/* ---------------- pecas: listas de vertices (posicao, normal, material) */
const MAT = { metal: 0, escuro: 1, corpo: 2, ponta: 3, serrilha: 4, borracha: 5, claro: 6 };
class Peca {
  constructor() { this.v = []; }
  tri(a, b, c, na, nb, nc, m) { for (const [p, n] of [[a, na], [b, nb], [c, nc]]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], m); }
  quad(a, b, c, d, na, nb, nc, nd, m) { this.tri(a, b, c, na, nb, nc, m); this.tri(a, c, d, na, nc, nd, m); }
}
const soma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vezes = (a, k) => [a[0] * k, a[1] * k, a[2] * k], menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norma = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
let fino = 1;                                                // 1 = o que se ve; menor = copia simples, so para a sombra
/* torno: perfil [raio, posicao] girado em volta de um eixo; canto vivo entre um trecho e outro */
function torno(P, origem, eixo, perfil, mat, n = 40) {
  n = Math.max(8, Math.round(n * fino));
  eixo = norma(eixo); const u = norma(cruz(Math.abs(eixo[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], eixo)), w = cruz(eixo, u);
  for (let k = 0; k < perfil.length - 1; k++) {
    const [r0, s0, m0] = perfil[k], [r1, s1] = perfil[k + 1], m = m0 ?? mat, dr = r1 - r0, ds = s1 - s0, l = Math.hypot(dr, ds) || 1, nr = ds / l, ns = -dr / l;
    for (let i = 0; i < n; i++) {
      const pt = (r, s, a) => soma(origem, soma(vezes(eixo, s), soma(vezes(u, Math.cos(a) * r), vezes(w, Math.sin(a) * r)))), nm = (a) => soma(vezes(eixo, ns), soma(vezes(u, Math.cos(a) * nr), vezes(w, Math.sin(a) * nr)));
      const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, na = nm(a), nb = nm(b);
      P.quad(pt(r0, s0, a), pt(r0, s0, b), pt(r1, s1, b), pt(r1, s1, a), na, nb, nb, na, m);
    }
  }
}
/* tubo ao longo de um caminho suave (Catmull-Rom) */
function tubo(P, pontos, raio, mat, passos = 64, n = 22) {
  n = Math.max(5, Math.round(n * fino)); passos = Math.max(4, Math.round(passos * fino));
  const em = (t) => { const k = Math.min(pontos.length - 2, Math.floor(t * (pontos.length - 1))), f = t * (pontos.length - 1) - k, p = (i) => pontos[Math.max(0, Math.min(pontos.length - 1, i))], [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)];
    return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };
  const aneis = [];
  for (let i = 0; i <= passos; i++) { const t = i / passos, c = em(t), dir = norma(menos(em(Math.min(1, t + 0.004)), em(Math.max(0, t - 0.004)))), u = norma(cruz(dir, [0, 0, 1])), w = cruz(u, dir), r = typeof raio === 'function' ? raio(t) : raio;
    aneis.push(Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * 2 * Math.PI, nn = soma(vezes(u, Math.cos(a)), vezes(w, Math.sin(a))); return [soma(c, vezes(nn, r)), nn]; })); }
  for (let i = 0; i < passos; i++) for (let j = 0; j < n; j++) { const [a, b, c, d] = [aneis[i][j], aneis[i][j + 1], aneis[i + 1][j + 1], aneis[i + 1][j]]; P.quad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1], mat); }
}
/* chapa: contorno (x, y) com espessura e quina chanfrada; "poe" leva do desenho para o lugar no braco */
function chapa(P, contorno, z0, z1, bisel, mat, poe) {
  const n = contorno.length, fora = contorno.map((p, i) => { const a = contorno[(i + n - 1) % n], b = contorno[(i + 1) % n], e = norma([b[1] - a[1], -(b[0] - a[0]), 0]); return e; });
  const giro = contorno.reduce((s, p, i) => { const q = contorno[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, N = fora.map((e) => vezes(e, giro)), dentro = contorno.map((p, i) => [p[0] - N[i][0] * bisel, p[1] - N[i][1] * bisel]);
  const T = (x, y, z) => poe([x, y, z]), D = (v) => menos(poe(v), poe([0, 0, 0])), cima = D([0, 0, 1]), baixo = D([0, 0, -1]), meio = contorno.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = contorno[i], b = contorno[j], ai = dentro[i], bi = dentro[j], na = norma(D(N[i])), nb = norma(D(N[j])), ca = norma(soma(na, cima)), cb = norma(soma(nb, cima));
    P.quad(T(a[0], a[1], z0), T(b[0], b[1], z0), T(b[0], b[1], z1 - bisel), T(a[0], a[1], z1 - bisel), na, nb, nb, na, mat);
    P.quad(T(a[0], a[1], z1 - bisel), T(b[0], b[1], z1 - bisel), T(bi[0], bi[1], z1), T(ai[0], ai[1], z1), ca, cb, cb, ca, mat);
    P.tri(T(ai[0], ai[1], z1), T(bi[0], bi[1], z1), T(meio[0], meio[1], z1), cima, cima, cima, mat);
    P.tri(T(a[0], a[1], z0), T(b[0], b[1], z0), T(meio[0], meio[1], z0), baixo, baixo, baixo, mat);
  }
}
const arredonda = (pts, r, n = 5) => pts.flatMap((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], u = norma([a[0] - p[0], a[1] - p[1], 0]), v = norma([b[0] - p[0], b[1] - p[1], 0]), R = Array.isArray(p[2]) ? p[2][0] : p[2] ?? r, A = [p[0] + u[0] * R, p[1] + u[1] * R], B = [p[0] + v[0] * R, p[1] + v[1] * R];
  return Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p[1] + t * t * B[1]]; }); });

/* ---------------- o braco (gira e sobe) e a base (parada). z relativo ao eixo do braco. */
function modelar(tipo, q = 1) {
  fino = q;
  const B = new Peca(), F = new Peca(), reto = tipo === 'reto', s = Math.sin(DESVIO), c = Math.cos(DESVIO), H = 10.6;       // H: do encaixe ate a agulha
  const enc = [s * H, COMP - c * H];                                                                    // onde a cabeca encaixa no tubo
  if (reto) {
    tubo(B, [[0, -4, 0], [enc[0] * 0.3, 14, 0], [enc[0] * 0.66, 30, 0], [enc[0], enc[1], -0.1]], (t) => 1.02 - t * 0.3, MAT.escuro, 20, 20);        // afina da base para a ponta
    torno(B, [enc[0] * 0.985, enc[1] - 1.5, -0.1], [enc[0], enc[1] + 4, 0], [[0, 0], [0.95, 0], [1.04, 0.12], [1.04, 1.5], [0.95, 1.62], [0, 1.62]], MAT.metal);
  } else {
    tubo(B, [[0, -4, 0], [0.25, 8, 0], [1.5, 18, 0], [5.6, 30, 0], [6.5, 38.5, 0], [enc[0] + s * 1.6, enc[1] - c * 1.6, -0.05], [enc[0], enc[1], -0.1]], 0.82, MAT.metal, 60, 20);
    torno(B, [enc[0] + s * 1.9, enc[1] - c * 1.9, -0.08], [-s, c, 0], [[0, 0], [1.05, 0], [1.2, 0.16], [1.2, 0.55, MAT.serrilha], [1.2, 1.75], [1.05, 1.95], [0, 1.95]], MAT.metal);     // anel que prende a cabeca
  }
  // cabeca: chapa que alarga, inclinada um pouco para a agulha
  const poe = ([x, y, z]) => [enc[0] + x * c - y * s, enc[1] + x * s + y * c, z - 0.35 - y * 0.05];
  const larg = reto ? 1.75 : 2.15;
  chapa(B, arredonda([[-0.85, -0.2, 0.3], [0.85, -0.2, 0.3], [larg, 2.6, 0.9], [larg, H - 0.9, 0.8], [-larg, H - 0.9, 0.8], [-larg, 2.6, 0.9]], 0.5), -0.55, 0.45, 0.2, MAT.escuro, poe);
  for (const y of [4.1, 7.7]) for (const x of [-0.95, 0.95]) torno(B, poe([x, y, 0.42]), menos(poe([0, 0, 1]), poe([0, 0, 0])), [[0.42, 0], [0.42, 0.2], [0.3, 0.3], [0, 0.3]], MAT.metal, 16);         // parafusos da capsula
  tubo(B, [poe([larg - 0.2, H - 3.6, 0]), poe([larg + 1.1, H - 3.3, 0.1]), poe([larg + 2.1, H - 2.6, 0.5]), poe([larg + 2.6, H - 1.9, 1.1])], (t) => 0.36 - t * 0.04, MAT.metal, 18, 14);                    // puxador
  // capsula e agulha
  chapa(B, arredonda([[-1.45, 3.1], [1.45, 3.1], [1.45, 8.3], [-1.45, 8.3]], 0.35, 3), -2.5, -0.55, 0.12, MAT.ponta, poe);
  chapa(B, arredonda([[-1.1, 6.6], [1.1, 6.6], [0.8, 9.5], [-0.8, 9.5]], 0.3, 3), -3.2, -1.7, 0.15, MAT.claro, poe);
  tubo(B, [poe([0, 9.1, -2.7]), poe([0, H - 0.35, -3.35]), poe([0, H, -3.75]), poe([0, H, -4.35])], (t) => 0.27 - 0.17 * t, MAT.metal, 12, 12);        // haste fina e a ponta, para a frente da capsula: da para ver encostar
  // contrapeso: haste, disco de numeros e peso serrilhado
  torno(B, [0, -3, 0], [0, -1, 0], [[0.62, 0], [0.62, 9.6], [0.5, 9.75], [0, 9.75]], MAT.metal, 24);
  const cw = reto ? [[0, 5.2], [2.7, 5.2], [2.95, 5.45], [2.95, 10.6], [2.7, 10.85], [1.5, 10.85, MAT.escuro], [1.35, 10.6, MAT.escuro], [0, 10.6]] : [[0, 4.2], [2.5, 4.2, MAT.escuro], [2.72, 4.35, MAT.escuro], [2.72, 5.5, MAT.escuro], [2.5, 5.62, MAT.escuro], [3.1, 5.62], [3.45, 5.95], [3.45, 6.7, MAT.escuro], [3.28, 6.82, MAT.escuro], [3.28, 7.0], [3.45, 7.12, MAT.serrilha], [3.45, 10.4], [3.1, 10.75], [1.7, 10.75, MAT.escuro], [1.5, 10.45, MAT.escuro], [0, 10.45]];
  torno(B, [0, 0, 0], [0, -1, 0], cw, reto ? MAT.escuro : MAT.metal, 44);
  // eixo: bloco por onde o tubo passa, gira junto com o braco
  torno(B, [0, 0, -2.6], [0, 0, 1], [[0, 0], [3.0, 0], [3.25, 0.25], [3.25, 3.9], [2.85, 4.35], [1.15, 4.35, MAT.metal], [1.15, 4.7, MAT.metal], [0.95, 4.88, MAT.metal], [0, 4.88]], MAT.escuro, 44);
  torno(B, [-4.0, 0, 0], [1, 0, 0], [[0, 0], [0.75, 0], [0.9, 0.15], [0.9, 7.85], [0.75, 8], [0, 8]], MAT.metal, 26);        // eixo horizontal, com as pontas aparecendo dos lados
  // base parada, apoio e alavanca. z absoluto (tampo = 0)
  torno(F, [0, 0, 0], [0, 0, 1], [[7.0, 0], [7.0, 0.55], [6.75, 0.85], [5.3, 0.85, MAT.metal], [5.3, 1.35, MAT.metal], [5.05, 1.6, MAT.metal], [4.3, 1.6, MAT.escuro], [4.05, 1.9, MAT.escuro], [4.05, 7.6, MAT.metal], [3.9, 8.0, MAT.metal], [3.6, 8.15, MAT.metal], [0, 8.15]], MAT.corpo, 48);
  const ya = 33, xa = reto ? enc[0] * 0.72 : 6.15, za = 10.83;                                         // apoio: poste com um U onde o tubo descansa
  torno(F, [xa, ya, 0], [0, 0, 1], [[1.7, 0], [1.7, 0.35], [1.5, 0.55], [0.62, 0.55], [0.62, za - 1.6], [0, za - 1.6]], MAT.metal, 28);
  tubo(F, [[xa - 1.35, ya, za + 0.75], [xa - 1.25, ya, za - 0.7], [xa, ya, za - 1.45], [xa + 1.25, ya, za - 0.7], [xa + 1.35, ya, za + 0.75]], 0.34, MAT.escuro, 28, 12);
  return { braco: new Float32Array(B.v), base: new Float32Array(F.v) };
}

/* ---------------- desenho */
const VS = `attribute vec3 p; attribute vec3 n; attribute float m;
uniform mat4 M; uniform vec4 cam; uniform vec4 tela; uniform vec4 plano; uniform float modo; varying vec3 vp, vn; varying float vm; varying vec3 vl;
void main(){ vec3 q=(M*vec4(p,1.)).xyz; vn=mat3(M[0].xyz,M[1].xyz,M[2].xyz)*n; vm=m; vl=p;
 if(modo>.5&&modo<1.5){ float h=max(0.,q.z-plano.x); q=vec3(q.xy+plano.yz*h,plano.x); }
 if(modo>1.5) q.z=2.*plano.x-q.z;
 vp=q; vec3 r=vec3((q.x-50.)*tela.z,(q.y-50.)*tela.z,q.z*tela.z); float Y=r.y*cam.x-r.z*cam.y+cam.z, Z=r.y*cam.y+r.z*cam.x, w=(cam.w-Z)/cam.w;
 gl_Position=vec4(r.x/tela.x,-Y/tela.y,-Z/(170.*tela.z)*w,w); }`;
const FS = `precision highp float; varying vec3 vp, vn; varying float vm; varying vec3 vl; uniform vec3 olho, corpo, corpo2, ponta; uniform float modo, forca; uniform vec4 plano, disco;
float caixa(vec3 r, vec3 d, float a, float b){ return smoothstep(a,b,dot(r,normalize(d))); }
vec3 estudio(vec3 r){ vec3 ceu=mix(vec3(.17,.17,.19),vec3(.60,.61,.65),smoothstep(-.05,.95,r.z)); vec3 chao=mix(corpo*.62,corpo2*.22,smoothstep(0.,-.75,r.z));
 vec3 c=mix(chao,ceu,smoothstep(-.10,.06,r.z)); c*=1.-.62*exp(-pow((r.z-.02)*7.,2.));
 c+=vec3(1.18,1.15,1.08)*caixa(r,vec3(-.45,-.55,.75),.80,.93); c+=vec3(.62,.66,.74)*caixa(r,vec3(.92,.12,.40),.88,.965); c+=vec3(.30)*caixa(r,vec3(-.1,.85,.55),.86,.97); return c; }
void main(){
 if(modo>.5&&modo<1.5){ float d=distance(vp.xy,disco.xy); if(plano.w>.5){ if(d>disco.z) discard; } else { if(d<disco.w) discard; vec2 b=abs(vp.xy-50.)-43.; if(length(max(b,0.))>6.9) discard; } gl_FragColor=vec4(0.,0.,0.,forca); return; }
 if(modo>1.5){ vec3 q=olho+(vp-olho)*((plano.x-olho.z)/(vp.z-olho.z)); if(distance(q.xy,disco.xy)>disco.z) discard; }
 vec3 N=normalize(vn), V=normalize(olho-vp); if(modo>1.5){ N.z=-N.z; } if(dot(N,V)<0.) N=-N;
 vec3 L=normalize(vec3(-.45,-.55,.75)), Hh=normalize(L+V); float nl=max(0.,dot(N,L)), f=pow(1.-max(0.,dot(N,V)),5.), sp=max(0.,dot(N,Hh)); vec3 c;
 if(vm<.5){ c=estudio(reflect(-V,N))*vec3(.93,.94,.96)*(.86+.3*f); }
 else if(vm<1.5){ vec3 e=estudio(reflect(-V,N)); c=vec3(.050,.050,.056)*(.55+1.1*nl)+e*(.095+.5*f)+vec3(.20)*pow(sp,26.); }
 else if(vm<2.5){ c=mix(corpo,corpo2,.35)*(.46+.70*nl)+estudio(reflect(-V,N))*(.05+.3*f)+vec3(.16)*pow(sp,40.); }
 else if(vm<3.5){ c=ponta*(.50+.66*nl)+vec3(.20)*pow(sp,34.)+estudio(reflect(-V,N))*(.03+.18*f); }
 else if(vm<4.5){ float a=atan(vl.z,vl.x), k=sin(a*72.); vec3 t=normalize(cross(N,vec3(0.,1.,0.))+vec3(1e-4)); vec3 n2=normalize(N+t*k*.42); c=estudio(reflect(-V,n2))*vec3(.90,.91,.93)*(.70+.16*k); }
 else if(vm<5.5){ c=vec3(.06)*(.6+nl); }
 else { c=vec3(.86,.85,.82)*(.50+.55*nl)+vec3(.14)*pow(sp,30.); }
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.82)*.55); c=pow(clamp(c,0.,1.),vec3(1./1.35)); float a=modo>1.5?forca*exp(-max(0.,plano.x-vp.z)*.42):1.; gl_FragColor=vec4(c*a,a); }`;
const cor = (t) => { const m = /#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(t.trim()); return m ? m.slice(1).map((x) => (parseInt(x, 16) / 255) ** 1.35) : [0.4, 0.4, 0.4]; };

export class Braco {
  static cria(cv, tipo) { try { return new Braco(cv, tipo); } catch { return null; } }
  constructor(cv, tipo) {
    const op = { alpha: true, antialias: true, premultipliedAlpha: true, stencil: true, depth: true, powerPreference: 'low-power' };
    // sem placa de video (o processador faz tudo): mesmo braco, com sombra mais simples e menos pontos
    let g = cv.getContext('webgl', { ...op, failIfMajorPerformanceCaveat: true }), leve = false; if (!g) { g = cv.getContext('webgl', op); leve = true; } if (!g) throw new Error('sem WebGL');
    const inf = g.getExtension('WEBGL_debug_renderer_info'); if (inf && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(g.getParameter(inf.UNMASKED_RENDERER_WEBGL))) leve = true;
    Object.assign(this, { cv, g, tipo, leve, c: {} }); this.preparar();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.perdido = true; }); cv.addEventListener('webglcontextrestored', () => { this.perdido = false; this.preparar(); this.ultimo = ''; if (this.aoVoltar) this.aoVoltar(); });
  }
  preparar() {
    const g = this.g, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const p = this.p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('programa');
    g.useProgram(p); this.u = Object.fromEntries(['M', 'cam', 'tela', 'plano', 'modo', 'olho', 'corpo', 'corpo2', 'ponta', 'forca', 'disco'].map((k) => [k, g.getUniformLocation(p, k)])); this.a = ['p', 'n', 'm'].map((k) => g.getAttribLocation(p, k)); this.a.forEach((x) => g.enableVertexAttribArray(x));
    this.usar(this.tipo);
  }
  usar(tipo) { const g = this.g, m = modelar(this.tipo = tipo), l = modelar(tipo, 0.26); m.bracoLeve = l.braco; m.baseLeve = l.base; this.buf = {}; for (const k of Object.keys(m)) { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, m[k], g.STATIC_DRAW); this.buf[k] = { b, n: m[k].length / 7 }; } this.ultimo = ''; }
  cores(corpo, corpo2, ponta) { const k = corpo + corpo2 + ponta; if (this.kc === k) return; this.kc = k; this.c = { corpo: cor(corpo), corpo2: cor(corpo2), ponta: cor(ponta) }; this.ultimo = ''; }
  aliviar() { if (this.leve) return; this.leve = true; this.ultimo = ''; if (this.w) this.tamanho(this.w, this.h, this.dpr); }      // aparelho que nao da conta
  tamanho(w, h, dpr) { this.dpr = dpr; dpr = Math.min(dpr, this.leve ? 1.25 : 2.5); const W = Math.round(w * dpr), H = Math.round(h * dpr); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.ultimo = ''; } this.w = w; this.h = h; }
  /* e: inclinacao T (graus), escala s (px por u), oy, d (perspectiva), angulo a e subida inc (graus), noDisco (0 a 1: ha disco parado no prato) */
  desenha(e) {
    if (this.perdido || !this.w || !this.c.corpo) return; const q = this.leve ? 12 : 25, k = [e.T.toFixed(2), e.s.toFixed(3), e.oy.toFixed(1), Math.round(e.a * q), Math.round(e.inc * q), e.disco ? 1 : 0].join(); if (k === this.ultimo) return; this.ultimo = k;     // parado: nao gasta nada
    const g = this.g, u = this.u, ct = Math.cos(e.T * GRAU), st = Math.sin(e.T * GRAU), sa = Math.sin(e.a * GRAU), ca = Math.cos(e.a * GRAU), si = Math.sin(e.inc * GRAU), ci = Math.cos(e.inc * GRAU);
    g.viewport(0, 0, this.cv.width, this.cv.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT | g.STENCIL_BUFFER_BIT); g.useProgram(this.p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    // Rz(a) * Rx(inc), por colunas; pivo no tampo, na altura do eixo
    const Mb = [ca, sa, 0, 0, -sa * ci, ca * ci, si, 0, sa * si, -ca * si, ci, 0, PIVO[0], PIVO[1], ALTO, 1], Mf = [Math.cos(e.r0), Math.sin(e.r0), 0, 0, -Math.sin(e.r0), Math.cos(e.r0), 0, 0, 0, 0, 1, 0, PIVO[0], PIVO[1], 0, 1];
    g.uniform4f(u.cam, ct, st, e.oy, e.d); g.uniform4f(u.tela, this.w / 2, this.h / 2, e.s, 0); g.uniform4f(u.disco, e.C[0], e.C[1], e.disco ? e.RD : e.RP, e.RP + 0.3); for (const c of ['corpo', 'corpo2', 'ponta']) g.uniform3fv(u[c], this.c[c]);
    const ey = -e.oy / e.s, ez = e.d / e.s; g.uniform3f(u.olho, 50, 50 + ey * ct + ez * st, -ey * st + ez * ct);
    const peca = (q, M) => { const { b, n } = this.buf[q]; g.bindBuffer(g.ARRAY_BUFFER, b); [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([i, t, o]) => g.vertexAttribPointer(this.a[i], t, g.FLOAT, false, 28, o)); g.uniformMatrix4fv(u.M, false, M); g.drawArrays(g.TRIANGLES, 0, n); };
    // sombra macia: varias copias finas, cada uma com a luz um pouco deslocada; quanto mais alto o braco, mais ela se espalha
    const zd = e.disco ? e.Zd : e.Zp; g.disable(g.DEPTH_TEST); g.enable(g.STENCIL_TEST); g.stencilOp(g.KEEP, g.KEEP, g.REPLACE); g.uniform1f(u.modo, 1); const n = this.leve ? 4 : 16; let vez = 0;
    for (const [z, no] of [[0.02, 0], [zd + 0.02, 1]]) for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n) * 0.17, t = i * 2.4; g.stencilFunc(g.NOTEQUAL, ++vez, 255);      /* cada copia escurece cada ponto uma vez so */ g.uniform1f(u.forca, this.leve ? 0.13 : 0.037); g.uniform4f(u.plano, z, 0.36 + Math.cos(t) * r, 0.44 + Math.sin(t) * r, no); peca('baseLeve', Mf); peca('bracoLeve', Mb); }
    g.disable(g.STENCIL_TEST); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL);
    if (e.disco && !this.leve) { g.uniform1f(u.modo, 2); g.uniform1f(u.forca, 0.30); g.uniform4f(u.plano, e.Zd, 0, 0, 1); peca('braco', Mb); g.clear(g.DEPTH_BUFFER_BIT); }                 // reflexo no disco
    g.uniform1f(u.modo, 0); g.uniform1f(u.forca, 1); peca('base', Mf); peca('braco', Mb);
  }
  destruir() { const x = this.g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
}
