import type { BallState } from './physics';
import type { Prop, Props } from './props';
import { clamp, damp, rnd, smooth } from './util';

interface Car { p: Prop; dir: number; lane: number; v: number; cruise: number; honked: number; x0: number; x1: number }
const MAIN = 112;
/** Cars that follow their lanes, brake for the ball, and reverse once he can lift them. */
export class Traffic {
  cars: Car[] = []; private wheel = 0;
  constructor(private props: Props, private honk: (size: number) => void) {}
  /** Without a range, a car belongs to Main Street, whose traffic spreads out once the ball is big. */
  add(p: Prop, dir: number, x0 = 0, x1 = 0, cruise = rnd(6, 9)) { this.cars.push({ p, dir, lane: p.p.z, v: 0, cruise, honked: 0, x0, x1 }); }
  update(dt: number, ball: BallState) {
    if (ball.r < 0.09) return; this.wheel += dt; const lim = this.props.limit(ball.r), bs = Math.hypot(ball.v.x, ball.v.z);
    this.cars = this.cars.filter(({ p, lane }) => p.state !== 'stuck' && p.state !== 'buried' && Math.abs(p.p.z - lane) < 1.2);
    for (const c of this.cars) { const p = c.p; c.honked -= dt; if (p.state !== 'idle') { c.v = 0; continue; }
      const dx = p.p.x - ball.p.x, side = Math.abs(p.p.z - ball.p.z), d = Math.hypot(dx, side) - p.rad, scared = this.props.can(p, lim); let want = c.dir * c.cruise;
      if (scared && d < ball.r * 9) want = (Math.sign(dx) || 1) * clamp(bs * 0.62, 5, 24); // any gear will do
      else if (!scared && Math.sign(-dx) === c.dir) want *= smooth(ball.r * 7 + 1, ball.r * 7 + 14, d);
      if (d < ball.r * 9 + 8 && Math.abs(want) < 2 !== (c.honked > 0) && c.honked <= 0 && bs > ball.r) { c.honked = rnd(4, 9); this.honk(p.s); }
      for (const o of this.cars) if (o !== c && o.lane === c.lane && p.type.item.key !== 'carriage') { const g = (o.p.p.x - p.p.x) * Math.sign(want || c.dir); if (g > 0 && g < p.rad + o.p.rad + 2.5) want = Math.sign(want) * Math.min(Math.abs(want), Math.abs(o.v) * 0.9); }
      c.v = damp(c.v, want, 2.6, dt); p.p.x += c.v * dt; const lo = c.x1 ? c.x0 : ball.r > 7.6 ? -224 : -MAIN, hi = c.x1 || (ball.r > 7.6 ? 224 : MAIN); if (p.p.x > hi) p.p.x -= hi - lo; else if (p.p.x < lo) p.p.x += hi - lo; p.pp.copy(p.p); }
  }
}
