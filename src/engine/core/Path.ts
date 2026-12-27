export interface SplineControlPoint {
  x: number;
  y: number;
  z: number;
  bankDeg?: number;
  meta?: Record<string, unknown>;
}

export interface SplineSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  bankRad: number;
  meta?: Record<string, unknown>;
}

export interface SplineProjection {
  sample: SplineSample;
  s: number;
  lateral: number;
  heightDiff: number;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-8) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

function cross3(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): [number, number, number] {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

/**
 * 右・上・前ベクトルからなる右手系回転行列を Three.js Euler('XYZ') へ変換する。
 * ローカル +X = right, +Y = up, +Z = -forward
 */
export function basisToEulerXYZ(
  rx: number,
  _ry: number,
  _rz: number,
  ux: number,
  uy: number,
  uz: number,
  fx: number,
  fy: number,
  fz: number
): { rotationX: number; rotationY: number; rotationZ: number } {
  const bx = -fx;
  const by = -fy;
  const bz = -fz;

  const sy = Math.max(-1, Math.min(1, bx));
  const rotationY = Math.asin(sy);

  let rotationX: number;
  let rotationZ: number;

  if (Math.abs(bx) < 0.999999) {
    rotationX = Math.atan2(-by, bz);
    rotationZ = Math.atan2(-ux, rx);
  } else {
    rotationX = Math.atan2(uz, uy);
    rotationZ = 0;
  }

  return { rotationX, rotationY, rotationZ };
}

export class SplinePath {
  readonly closed: boolean;
  readonly samples: SplineSample[] = [];
  readonly totalLength: number;

  constructor(
    controlPoints: readonly SplineControlPoint[],
    options: { closed?: boolean; segments?: number } = {}
  ) {
    this.closed = options.closed ?? true;
    const segments = Math.max(8, options.segments ?? 120);
    const n = controlPoints.length;

    if (n < 2) {
      const p = controlPoints[0] ?? { x: 0, y: 0, z: 0 };
      this.totalLength = 1;
      this.samples.push({
        s: 0,
        x: p.x,
        y: p.y,
        z: p.z,
        tx: 0,
        ty: 0,
        tz: -1,
        rx: 1,
        ry: 0,
        rz: 0,
        ux: 0,
        uy: 1,
        uz: 0,
        bankRad: 0,
        meta: p.meta,
      });
      return;
    }

    const rawCount = segments * 3;
    const rawPts: Array<{
      x: number;
      y: number;
      z: number;
      bankRad: number;
      meta?: Record<string, unknown>;
    }> = [];

    const getPoint = (idx: number): SplineControlPoint => {
      if (this.closed) {
        return controlPoints[((idx % n) + n) % n];
      }
      return controlPoints[Math.max(0, Math.min(n - 1, idx))];
    };

    const spanCount = this.closed ? n : n - 1;
    for (let i = 0; i < rawCount; i++) {
      const frac = this.closed ? i / rawCount : i / (rawCount - 1);
      const u = frac * spanCount;
      const idx = this.closed ? Math.floor(u) % n : Math.min(n - 2, Math.floor(u));
      const t = this.closed ? u - Math.floor(u) : u - idx;

      const p0 = getPoint(idx - 1);
      const p1 = getPoint(idx);
      const p2 = getPoint(idx + 1);
      const p3 = getPoint(idx + 2);

      const b1 = p1.bankDeg ?? 0;
      const b2 = p2.bankDeg ?? 0;

      rawPts.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        bankRad: ((b1 + (b2 - b1) * t) * Math.PI) / 180,
        meta: t < 0.5 ? p1.meta : p2.meta,
      });
    }

    const edgeCount = this.closed ? rawCount : rawCount - 1;
    const cumDist = new Array<number>(edgeCount + 1).fill(0);
    for (let i = 0; i < edgeCount; i++) {
      const a = rawPts[i];
      const b = rawPts[(i + 1) % rawCount];
      cumDist[i + 1] = cumDist[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    this.totalLength = Math.max(0.001, cumDist[edgeCount]);

    const evenPts: Array<{
      s: number;
      x: number;
      y: number;
      z: number;
      bankRad: number;
      meta?: Record<string, unknown>;
    }> = [];

    let cursor = 0;
    for (let k = 0; k < segments; k++) {
      const frac = this.closed ? k / segments : k / (segments - 1);
      const targetS = frac * this.totalLength;
      while (cursor < edgeCount - 1 && cumDist[cursor + 1] < targetS) {
        cursor++;
      }
      const segStart = cumDist[cursor];
      const segEnd = cumDist[cursor + 1];
      const alpha = segEnd > segStart ? (targetS - segStart) / (segEnd - segStart) : 0;
      const a = rawPts[cursor];
      const b = rawPts[(cursor + 1) % rawCount];

      evenPts.push({
        s: targetS,
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        z: a.z + (b.z - a.z) * alpha,
        bankRad: a.bankRad + (b.bankRad - a.bankRad) * alpha,
        meta: alpha < 0.5 ? a.meta : b.meta,
      });
    }

    for (let i = 0; i < segments; i++) {
      const prev = this.closed
        ? evenPts[(i - 1 + segments) % segments]
        : evenPts[Math.max(0, i - 1)];
      const curr = evenPts[i];
      const next = this.closed
        ? evenPts[(i + 1) % segments]
        : evenPts[Math.min(segments - 1, i + 1)];

      const [tx, ty, tz] = normalize3(next.x - prev.x, next.y - prev.y, next.z - prev.z);
      const [rxFlat, ryFlat, rzFlat] = normalize3(...cross3(tx, ty, tz, 0, 1, 0));
      const [uxFlat, uyFlat, uzFlat] = normalize3(...cross3(rxFlat, ryFlat, rzFlat, tx, ty, tz));

      const cb = Math.cos(curr.bankRad);
      const sb = Math.sin(curr.bankRad);
      const rx = rxFlat * cb - uxFlat * sb;
      const ry = ryFlat * cb - uyFlat * sb;
      const rz = rzFlat * cb - uzFlat * sb;

      const ux = uxFlat * cb + rxFlat * sb;
      const uy = uyFlat * cb + ryFlat * sb;
      const uz = uzFlat * cb + rzFlat * sb;

      this.samples.push({
        s: curr.s,
        x: curr.x,
        y: curr.y,
        z: curr.z,
        tx,
        ty,
        tz,
        rx,
        ry,
        rz,
        ux,
        uy,
        uz,
        bankRad: curr.bankRad,
        meta: curr.meta,
      });
    }
  }

  normalizeS(s: number): number {
    const L = this.totalLength;
    if (!this.closed) {
      return Math.max(0, Math.min(L, s));
    }
    return ((s % L) + L) % L;
  }

  wrappedDeltaS(fromS: number, toS: number): number {
    if (!this.closed) {
      return this.normalizeS(toS) - this.normalizeS(fromS);
    }
    const L = this.totalLength;
    let d = this.normalizeS(toS) - this.normalizeS(fromS);
    if (d > L * 0.5) d -= L;
    if (d < -L * 0.5) d += L;
    return d;
  }

  sampleAt(s: number): SplineSample {
    const normS = this.normalizeS(s);
    const n = this.samples.length;
    if (n <= 1) return this.samples[0];

    const step = this.totalLength / (this.closed ? n : n - 1);
    const fIdx = normS / step;
    const i0 = this.closed ? Math.floor(fIdx) % n : Math.min(n - 2, Math.floor(fIdx));
    const i1 = this.closed ? (i0 + 1) % n : Math.min(n - 1, i0 + 1);
    const alpha = Math.max(0, Math.min(1, fIdx - Math.floor(fIdx)));

    const a = this.samples[i0];
    const b = this.samples[i1];

    const [tx, ty, tz] = normalize3(
      a.tx + (b.tx - a.tx) * alpha,
      a.ty + (b.ty - a.ty) * alpha,
      a.tz + (b.tz - a.tz) * alpha
    );
    const [ux, uy, uz] = normalize3(
      a.ux + (b.ux - a.ux) * alpha,
      a.uy + (b.uy - a.uy) * alpha,
      a.uz + (b.uz - a.uz) * alpha
    );
    const [rx, ry, rz] = normalize3(...cross3(tx, ty, tz, ux, uy, uz));

    return {
      s: normS,
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha,
      tx,
      ty,
      tz,
      rx,
      ry,
      rz,
      ux,
      uy,
      uz,
      bankRad: a.bankRad + (b.bankRad - a.bankRad) * alpha,
      meta: alpha < 0.5 ? a.meta : b.meta,
    };
  }

  samplePointOffset(
    s: number,
    lateral = 0,
    height = 0
  ): { x: number; y: number; z: number; sample: SplineSample } {
    const sample = this.sampleAt(s);
    return {
      x: sample.x + sample.rx * lateral + sample.ux * height,
      y: sample.y + sample.ry * lateral + sample.uy * height,
      z: sample.z + sample.rz * lateral + sample.uz * height,
      sample,
    };
  }

  projectPosition(x: number, y: number, z: number, hintS?: number): SplineProjection {
    const n = this.samples.length;
    if (n <= 1) {
      return { sample: this.samples[0], s: 0, lateral: 0, heightDiff: 0 };
    }
    const step = this.totalLength / (this.closed ? n : Math.max(1, n - 1));
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined) {
      const centerIdx = Math.floor(this.normalizeS(hintS) / step) % n;
      for (let off = -14; off <= 14; off++) {
        const idx = this.closed
          ? (centerIdx + off + n) % n
          : Math.max(0, Math.min(n - 1, centerIdx + off));
        const smp = this.samples[idx];
        const dx = x - smp.x;
        const dy = y - smp.y;
        const dz = z - smp.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 900) {
      bestDistSq = Infinity;
      for (let idx = 0; idx < n; idx++) {
        const smp = this.samples[idx];
        const dx = x - smp.x;
        const dy = y - smp.y;
        const dz = z - smp.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    let refinedS = this.samples[bestIdx].s;
    let refinedDistSq = Infinity;
    for (let off = -2; off <= 1; off++) {
      const i0 = this.closed ? (bestIdx + off + n) % n : bestIdx + off;
      if (!this.closed && (i0 < 0 || i0 >= n - 1)) continue;
      const i1 = this.closed ? (i0 + 1) % n : i0 + 1;
      const a = this.samples[i0];
      const b = this.samples[i1];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vy * vy + vz * vz;
      const alpha =
        lenSq > 1e-8
          ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy + (z - a.z) * vz) / lenSq))
          : 0;
      const cx = a.x + vx * alpha;
      const cy = a.y + vy * alpha;
      const cz = a.z + vz * alpha;
      const dx = x - cx;
      const dy = y - cy;
      const dz = z - cz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < refinedDistSq) {
        refinedDistSq = dSq;
        refinedS = this.normalizeS(a.s + alpha * step);
      }
    }

    const sample = this.sampleAt(refinedS);

    const rx = x - sample.x;
    const ry = y - sample.y;
    const rz = z - sample.z;
    const lateral = rx * sample.rx + ry * sample.ry + rz * sample.rz;
    const heightDiff = rx * sample.ux + ry * sample.uy + rz * sample.uz;

    return {
      sample,
      s: refinedS,
      lateral,
      heightDiff,
    };
  }
}
