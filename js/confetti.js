/**
 * Tic-Tac-Pop! Lightweight 60fps Particle & Confetti Canvas Engine
 */

const PALETTE = ['#FF4D6D', '#00B4D8', '#FFB703', '#10B981', '#FF6B35', '#E11D74', '#38BDF8'];

export class ConfettiEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.particles = [];
    this.rafId = null;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (this.canvas) {
      this._resize();
      window.addEventListener('resize', () => this._resize());
    }
  }

  _resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  burstAt(x, y, { count = 18, colors = PALETTE, spread = 7 } = {}) {
    if (!this.ctx || this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 2.2 + Math.random() * spread;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 4 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        shape: Math.random() > 0.4 ? 'rect' : 'circle',
        gravity: 0.22,
        drag: 0.97,
        alpha: 1,
        decay: 0.02 + Math.random() * 0.015,
      });
    }
    this._startLoop();
  }

  celebrateWin() {
    if (!this.ctx || this.reducedMotion) return;
    const origins = [
      { x: this.width * 0.2, y: this.height * 0.35 },
      { x: this.width * 0.5, y: this.height * 0.22 },
      { x: this.width * 0.8, y: this.height * 0.35 },
    ];
    origins.forEach((origin, idx) => {
      setTimeout(() => {
        for (let i = 0; i < 36; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
          const speed = 4 + Math.random() * 9;
          this.particles.push({
            x: origin.x,
            y: origin.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 6 + Math.random() * 7,
            color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.3,
            shape: Math.random() > 0.3 ? 'rect' : 'circle',
            gravity: 0.18,
            drag: 0.985,
            alpha: 1,
            decay: 0.008 + Math.random() * 0.008,
          });
        }
        this._startLoop();
      }, idx * 120);
    });
  }

  _startLoop() {
    if (this.rafId !== null) return;
    const tick = () => {
      this.ctx.clearRect(0, 0, this.width, this.height);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        if (p.alpha <= 0 || p.y > this.height + 40) {
          this.particles.splice(i, 1);
          continue;
        }

        this.ctx.save();
        this.ctx.globalAlpha = Math.max(0, p.alpha);
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.rotation);
        this.ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          this.ctx.beginPath();
          this.ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          this.ctx.fill();
        } else {
          this.ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        }
        this.ctx.restore();
      }

      if (this.particles.length > 0) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
