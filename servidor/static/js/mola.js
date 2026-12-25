/* Molas: animam do valor ATUAL com a velocidade atual; podem ser agarradas e revertidas a qualquer hora (APPLE.md 3 e 4). */
let pediuCalma = false;
export const pedirCalma = (v) => { pediuCalma = !!v; };
export const reduz = () => pediuCalma || matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Mola {
  constructor(v, fn = () => {}) { this.x = v; this.v = 0; this.alvo = v; this.fn = fn; this.raf = 0; this.w = 15.7; this.z = 1; }
  ir(alvo, { v, resposta = 0.4, amort = 1 } = {}) {
    this.alvo = alvo; if (v !== undefined) this.v = v;
    this.w = (2 * Math.PI) / resposta; this.z = amort;
    if (reduz()) { this.pular(alvo); return Promise.resolve(); }
    const p = new Promise((r) => { const antes = this.fim; if (antes) antes(); this.fim = r; });
    if (!this.raf) { this.t = performance.now(); this.raf = requestAnimationFrame((t) => this.passo(t)); }
    return p;
  }
  /* conta da mola, sem relogio: quem tem o proprio relogio (a vitrola) chama direto. Devolve true quando assentou. */
  anda(dt) {
    dt = Math.min(0.12, Math.max(0, dt));
    while (dt > 0) { const h = Math.min(dt, 1 / 240); this.v += (-this.w * this.w * (this.x - this.alvo) - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; dt -= h; }
    const e = Math.max(1, Math.abs(this.alvo));
    if (Math.abs(this.x - this.alvo) < 0.001 * e && Math.abs(this.v) < 0.01 * e) { this.x = this.alvo; this.v = 0; return true; }
    return false;
  }
  passo(t) {
    const pronto = this.anda((t - this.t) / 1000); this.t = t;
    if (pronto) { this.pular(this.alvo); return; }
    this.fn(this.x); this.raf = requestAnimationFrame((q) => this.passo(q));
  }
  parar() { cancelAnimationFrame(this.raf); this.raf = 0; const f = this.fim; this.fim = null; if (f) f(); }
  pular(v) { this.parar(); this.x = this.alvo = v; this.v = 0; this.fn(v); }
}
export const projeta = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
export const elastico = (passou, tam) => (passou * tam * 0.55) / (tam + 0.55 * Math.abs(passou));
export class Rastro {                         // velocidade do dedo nos ultimos 100 ms
  constructor() { this.p = []; }
  poe(x, t = performance.now()) { this.p.push([x, t]); while (this.p.length > 2 && t - this.p[0][1] > 100) this.p.shift(); }
  vel(t = performance.now()) { const a = this.p[0], b = this.p[this.p.length - 1]; return !a || t - b[1] > 80 || b[1] === a[1] ? 0 : ((b[0] - a[0]) / (b[1] - a[1])) * 1000; }
}
