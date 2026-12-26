const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const mean = (l) => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function headFrame(face, pose) {
  if (face) {
    const top = face[10], chin = face[152];
    return { c: mid(mid(top, chin), mid(face[234], face[454])), u: dist(top, chin), a: Math.atan2(top.x - chin.x, chin.y - top.y) };
  }
  if (!pose || pose[0].visibility < 0.5) return null;
  const l = pose[7], r = pose[8];
  const u = Math.max(dist(l, r) * 1.25, dist(pose[11], pose[12]) * 0.6);
  const a = Math.atan2(l.y - r.y, l.x - r.x);
  return { c: mid(mid(l, r), pose[0]), u, a: Math.abs(a) < 0.8 ? a : 0 };
}

export function findHands(head, hands, pose) {
  const cos = Math.cos(-head.a), sin = Math.sin(-head.a);
  const N = (p) => {
    const x = (p.x - head.c.x) / head.u, y = (p.y - head.c.y) / head.u;
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  };
  const make = (palm, base, tip, src) => {
    const d = dist(base, tip) || 1;
    return { palm, tip, up: (base.y - tip.y) / d, src };
  };
  const out = [];
  for (const h of hands) {
    const n = h.map(N);
    const m = make(mean([n[0], n[5], n[9], n[13], n[17]]), n[0], mean([n[8], n[12], n[16]]), 'hand');
    if (!out.some((o) => dist(o.palm, m.palm) < 0.18)) out.push(m);
  }
  const arms = [];
  if (pose) {
    for (const [w, p, i] of [[15, 17, 19], [16, 18, 20]]) {
      if (pose[w].visibility < 0.6) continue;
      const n = [w, p, i].map((k) => N(pose[k]));
      arms.push(make(mean(n), n[0], n[2], 'pose'));
    }
  }
  const free = [...out];
  for (const a of arms) {
    const k = free.findIndex((h) => dist(h.palm, a.palm) < 0.9);
    if (k >= 0) free.splice(k, 1);
    else if (out.length < 2) out.push(a);
  }
  return { list: out, arms };
}

const praying = (a, b) =>
  dist(a.palm, b.palm) < 0.75 && Math.abs(a.palm.x + b.palm.x) / 2 < 0.45 &&
  a.up > 0.55 && b.up > 0.55 &&
  [a, b].every((h) => h.palm.y > 0 && h.palm.y < 1.4 && h.tip.y > -0.45 && h.tip.y < 0.85);

export function classify(head, hands, arms, smile) {
  if (!head) return null;
  const near = hands.filter((h) => Math.hypot(h.palm.x, h.palm.y) < 2.6 && h.palm.y < 1.2 && h.tip.y < 0.9);
  const seen = near.filter((h) => h.src === 'hand');
  if (seen.length === 2 && praying(seen[0], seen[1])) return 'dua';
  if (arms.length === 2 && seen.length === 1 && seen[0].up > 0.75 && Math.abs(seen[0].palm.x) < 0.4 &&
      arms[0].palm.x * arms[1].palm.x < 0 && praying(arms[0], arms[1])) return 'dua';

  if (near.length === 2) {
    const [a, b] = near;
    const grip = (h) => Math.abs(h.palm.x) < 1.05 && h.palm.y < 0.55 && h.tip.y < 0.12 && Math.abs(h.tip.x) < 0.95;
    if (grip(a) && grip(b) && a.palm.x * b.palm.x < 0) return 'ciglik';
  }

  const reach = (h) => Math.hypot(h.tip.x, h.tip.y);
  const [h] = (seen.length ? seen : near).slice().sort((a, b) => reach(a) - reach(b));
  if (h) {
    const px = Math.abs(h.palm.x), tx = Math.abs(h.tip.x);
    if (h.tip.y < -0.3 && tx < 0.6 && h.palm.y < 0.1 && px < 1) return 'bikkin';
    if (px < 0.32 && tx < 0.45 && h.palm.y > 0.08 && h.palm.y < 0.75 && h.tip.y > -0.05 && h.tip.y < 0.6) return 'eli-agzinda';
    if (px >= 0.25 && px < 0.85 && h.palm.y > 0.05 && h.palm.y < 1 && tx > 0.15 && tx < 0.75 && h.tip.y > -0.6 && h.tip.y < 0.62 && h.up > 0.35) return 'dertli-yazar';
    if (seen.length < 2 && px >= 0.8 && tx > 0.6 && h.up > 0.6 && h.tip.y < 0.1 && h.palm.y < 0.7) return 'el-kaldirma';
  }
  if (!near.length && smile > 0.55) return 'gururlu';
  return null;
}
