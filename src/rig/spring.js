// Second-order dynamics: every pose target runs through one of these, so nothing ever snaps.
// f = responsiveness (Hz), z = damping (<1 overshoots), r = initial response (>1 leads, <0 anticipates).
export class Spring {
  constructor(n, f = 4, z = 0.7, r = 0) {
    this.n = n;
    this.y = new Float64Array(n);
    this.v = new Float64Array(n);
    this.xp = new Float64Array(n);
    this.set(f, z, r);
    this.fresh = true;
  }
  set(f, z, r = 0) {
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / (2 * Math.PI * f) ** 2;
    this.k3 = (r * z) / (2 * Math.PI * f);
    return this;
  }
  snap(x) {
    for (let i = 0; i < this.n; i++) {
      this.y[i] = this.xp[i] = x[i];
      this.v[i] = 0;
    }
    this.fresh = false;
  }
  update(dt, x) {
    if (this.fresh) this.snap(x);
    if (dt <= 0) return this.y;
    const steps = dt > 0.02 ? Math.ceil(dt / 0.0167) : 1;
    const h = dt / steps;
    const k2 = Math.max(this.k2, (h * h) / 2 + (h * this.k1) / 2, h * this.k1);
    for (let i = 0; i < this.n; i++) {
      const xd = (x[i] - this.xp[i]) / dt;
      this.xp[i] = x[i];
      let y = this.y[i];
      let v = this.v[i];
      for (let s = 0; s < steps; s++) {
        y += h * v;
        v += (h * (x[i] + this.k3 * xd - y - this.k1 * v)) / k2;
      }
      this.y[i] = y;
      this.v[i] = v;
    }
    return this.y;
  }
  kick(i, dv) {
    this.v[i] += dv;
  }
}

export class Spring1 extends Spring {
  constructor(f, z, r) {
    super(1, f, z, r);
    this._t = [0];
  }
  to(dt, x) {
    this._t[0] = x;
    return this.update(dt, this._t)[0];
  }
  get value() {
    return this.y[0];
  }
}
