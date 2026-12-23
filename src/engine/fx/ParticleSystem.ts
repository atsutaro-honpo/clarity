export interface Particle {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  initialSize: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
}

export interface ParticleEmitOptions {
  x: number;
  y: number;
  z?: number;
  count?: number;
  color?: string;
  speedMin?: number;
  speedMax?: number;
  size?: number;
  life?: number;
  drag?: number;
  spreadZ?: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private nextId = 1;

  emit(options: ParticleEmitOptions): void {
    const count = options.count ?? 12;
    const color = options.color ?? '#ffd54f';
    const speedMin = options.speedMin ?? 2;
    const speedMax = options.speedMax ?? 6;
    const size = options.size ?? 0.25;
    const life = options.life ?? 0.5;
    const drag = options.drag ?? 3.5;
    const spreadZ = options.spreadZ ?? 0;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const vz = spreadZ > 0 ? (Math.random() - 0.5) * 2 * spreadZ : 0;

      this.particles.push({
        id: this.nextId++,
        x: options.x,
        y: options.y,
        z: options.z ?? 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vz,
        size,
        initialSize: size,
        color,
        life,
        maxLife: life,
        drag,
      });
    }
  }

  update(dt: number): void {
    if (dt <= 0) {
      return;
    }
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) {
        continue;
      }
      const damping = Math.exp(-p.drag * dt);
      p.vx *= damping;
      p.vy *= damping;
      p.vz *= damping;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const ratio = Math.max(0, p.life / p.maxLife);
      p.size = p.initialSize * ratio;
      alive.push(p);
    }
    this.particles = alive;
  }

  getParticles(): readonly Particle[] {
    return this.particles;
  }

  clear(): void {
    this.particles = [];
  }
}
