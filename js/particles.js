/**
 * Lightweight, bounded particle and floating-text system for crisp arcade feedback.
 * Pixel-snapped rectangles match the repository's authentic pixel-art aesthetic.
 */

const MAX_PARTICLES = 120;
const MAX_POPUPS = 16;

const BIRD_FEATHER_COLORS = Object.freeze({
  yellow: ['#fad78c', '#f8b733', '#ffffff'],
  blue: ['#78d8ff', '#40b8f0', '#ffffff'],
  red: ['#ff8a5c', '#e83c18', '#f8b733'],
});

const CONFETTI_COLORS = Object.freeze([
  '#f8b733',
  '#73bf2e',
  '#ff290d',
  '#4ec0ca',
  '#fca048',
  '#ffffff',
]);

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.popups = [];
    this.reducedMotion = false;
  }

  setReducedMotion(value) {
    this.reducedMotion = Boolean(value);
  }

  clear() {
    this.particles.length = 0;
    this.popups.length = 0;
  }

  addParticle(p) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  emitFlap(x, y, birdSkin = 'yellow') {
    if (this.reducedMotion) return;
    // Soft wing air puff
    for (let i = 0; i < 4; i += 1) {
      this.addParticle({
        x: x - 10 + (Math.random() - 0.5) * 6,
        y: y + 6 + (Math.random() - 0.5) * 4,
        vx: -28 - Math.random() * 44,
        vy: 14 + Math.random() * 34,
        size: 3 + (Math.random() > 0.6 ? 1 : 0),
        color: i === 0 ? '#ffffff' : 'rgba(255,255,255,0.75)',
        life: 0,
        maxLife: 0.24 + Math.random() * 0.14,
        gravity: 30,
        rotate: false,
      });
    }
    // Occasional tiny feather matching active bird skin
    if (Math.random() < 0.7) {
      const palette = BIRD_FEATHER_COLORS[birdSkin] || BIRD_FEATHER_COLORS.yellow;
      this.addParticle({
        x: x - 8,
        y: y + 2,
        vx: -36 - Math.random() * 38,
        vy: -12 + Math.random() * 28,
        size: 3,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 0,
        maxLife: 0.42 + Math.random() * 0.2,
        gravity: 95,
        rotate: true,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 9,
      });
    }
  }

  emitScoreSparkle(x, y, isMilestone = false) {
    if (this.reducedMotion) return;
    const count = isMilestone ? 16 : 7;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const speed = isMilestone ? 55 + Math.random() * 90 : 32 + Math.random() * 46;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        size: isMilestone ? 4 : 3,
        color: isMilestone
          ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]
          : i % 2 === 0
            ? '#fad78c'
            : '#ffffff',
        life: 0,
        maxLife: isMilestone ? 0.68 + Math.random() * 0.3 : 0.36 + Math.random() * 0.16,
        gravity: isMilestone ? 180 : 60,
        rotate: true,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 10,
      });
    }
  }

  emitBestConfetti(centerX, startY) {
    if (this.reducedMotion) return;
    for (let i = 0; i < 28; i += 1) {
      this.addParticle({
        x: centerX + (Math.random() - 0.5) * 90,
        y: startY + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 140,
        vy: -90 - Math.random() * 110,
        size: 3 + (i % 3 === 0 ? 1 : 0),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 0,
        maxLife: 1.0 + Math.random() * 0.55,
        gravity: 220,
        rotate: true,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 12,
      });
    }
  }

  emitImpact(x, y, birdSkin = 'yellow') {
    const palette = BIRD_FEATHER_COLORS[birdSkin] || BIRD_FEATHER_COLORS.yellow;
    const count = this.reducedMotion ? 5 : 16;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 105;
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: i % 3 === 0 ? 4 : 3,
        color: i < 5 ? '#ffffff' : palette[i % palette.length],
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        gravity: 260,
        rotate: false,
      });
    }
  }

  emitPopup(x, y, text, color = '#ffffff', accent = '#543847') {
    if (this.popups.length >= MAX_POPUPS) {
      this.popups.shift();
    }
    this.popups.push({
      x,
      y,
      text,
      color,
      accent,
      life: 0,
      maxLife: 0.78,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rotate) {
        p.angle += p.spin * dt;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      if (!this.reducedMotion) {
        pop.y -= 34 * dt * (1 - pop.life / pop.maxLife);
      }
    }
  }

  draw(ctx) {
    // Draw particles
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.rotate) {
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
      } else {
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
      }
      ctx.restore();
    }

    // Draw floating text popups
    for (let i = 0; i < this.popups.length; i += 1) {
      const pop = this.popups[i];
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      const scale = t < 0.14 ? 0.75 + (t / 0.14) * 0.45 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(pop.x), Math.round(pop.y));
      ctx.scale(scale, scale);
      ctx.font = '900 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = pop.accent;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }
}
