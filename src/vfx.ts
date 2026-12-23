import { AttackType, BoardSide } from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface Projectile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  progress: number;
  duration: number;
  color: string;
  glow: string;
  kind: AttackType;
  onImpact?: () => void;
  impacted?: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  lineWidth: number;
}

interface SlashArc {
  x: number;
  y: number;
  angle: number;
  progress: number;
  duration: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
}

interface BoardCircle {
  x: number;
  y: number;
  radius: number;
  tint: string;
}

export class VfxCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private time = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;

  private particles: Particle[] = [];
  private projectiles: Projectile[] = [];
  private shockwaves: Shockwave[] = [];
  private slashes: SlashArc[] = [];
  private texts: FloatingText[] = [];
  private motes: AmbientMote[] = [];

  private boardCircles: BoardCircle[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for VFX canvas');
    }
    this.ctx = ctx;
    this.resize();
    this.initAmbientMotes();
  }

  private initAmbientMotes(): void {
    this.motes = [];
    for (let i = 0; i < 34; i++) {
      this.motes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 16,
        size: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        color: i % 3 === 0 ? '#5ce1ff' : i % 3 === 1 ? '#f6c96c' : '#ff6b81',
      });
    }
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public setBoardCenters(circles: BoardCircle[]): void {
    this.boardCircles = circles;
  }

  public triggerShake(intensity = 5, duration = 0.2): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  public spawnDeployEffect(x: number, y: number, side: BoardSide): void {
    const color = side === 'player' ? '#4de2ff' : '#ff5868';
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 62,
      color,
      alpha: 0.9,
      lineWidth: 3,
    });
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.2;
      const spd = 40 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 2.8,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.22,
      });
    }
  }

  public spawnFacingClash(x: number, y: number, span = 220, verticalLayout = false): void {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: 92,
      color: '#ffd166',
      alpha: 0.95,
      lineWidth: 4,
    });
    for (let i = 0; i < 24; i++) {
      const px = verticalLayout ? x + (Math.random() - 0.5) * span : x + (Math.random() - 0.5) * 10;
      const py = verticalLayout ? y + (Math.random() - 0.5) * 10 : y + (Math.random() - 0.5) * span;
      const vx = verticalLayout ? (Math.random() - 0.5) * 90 : (Math.random() - 0.5) * 210;
      const vy = verticalLayout ? (Math.random() - 0.5) * 210 : (Math.random() - 0.5) * 90;
      this.particles.push({
        x: px,
        y: py,
        vx,
        vy,
        size: 2.2 + Math.random() * 3.2,
        color: i % 2 === 0 ? '#ffe699' : '#6ce8ff',
        alpha: 1,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.25,
      });
    }
    this.triggerShake(4, 0.16);
  }

  public spawnAttackEffect(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    kind: AttackType,
    side: BoardSide,
    isVehicle = false,
    onImpact?: () => void
  ): void {
    const color = isVehicle
      ? side === 'player'
        ? '#7ceeff'
        : '#ff8a5b'
      : side === 'player'
      ? kind === 'aoe'
        ? '#c77dff'
        : '#5ce8ff'
      : kind === 'aoe'
      ? '#ff9e44'
      : '#ff5468';
    const glow = side === 'player' ? '#1e90ff' : '#c9184a';

    if (kind === 'melee') {
      this.projectiles.push({
        x0,
        y0,
        x1,
        y1,
        progress: 0,
        duration: 0.2,
        color,
        glow,
        kind,
        onImpact: () => {
          const baseAngle = Math.atan2(y1 - y0, x1 - x0);
          this.slashes.push({
            x: x1,
            y: y1,
            angle: baseAngle,
            progress: 0,
            duration: 0.26,
            color,
          });
          this.slashes.push({
            x: x1,
            y: y1,
            angle: baseAngle + Math.PI * 0.55,
            progress: 0,
            duration: 0.22,
            color: '#ffe89e',
          });
          this.shockwaves.push({
            x: x1,
            y: y1,
            radius: 6,
            maxRadius: 48,
            color,
            alpha: 0.85,
            lineWidth: 2.8,
          });
          this.spawnHitBurst(x1, y1, color, 18);
          this.triggerShake(5.5, 0.18);
          onImpact?.();
        },
      });
    } else if (kind === 'ranged') {
      this.projectiles.push({
        x0,
        y0,
        x1,
        y1,
        progress: 0,
        duration: 0.26,
        color,
        glow,
        kind,
        onImpact: () => {
          this.shockwaves.push({
            x: x1,
            y: y1,
            radius: 6,
            maxRadius: 44,
            color,
            alpha: 0.85,
            lineWidth: 2.5,
          });
          this.spawnHitBurst(x1, y1, color, 12);
          this.triggerShake(3.5, 0.14);
          onImpact?.();
        },
      });
    } else {
      this.shockwaves.push({
        x: x0,
        y: y0,
        radius: 12,
        maxRadius: 78,
        color,
        alpha: 0.85,
        lineWidth: 3.5,
      });
      this.projectiles.push({
        x0,
        y0,
        x1,
        y1,
        progress: 0,
        duration: 0.28,
        color,
        glow,
        kind,
        onImpact: () => {
          this.shockwaves.push({
            x: x1,
            y: y1,
            radius: 8,
            maxRadius: 60,
            color,
            alpha: 0.95,
            lineWidth: 3.2,
          });
          this.spawnHitBurst(x1, y1, color, 18);
          this.triggerShake(5.5, 0.18);
          onImpact?.();
        },
      });
    }
  }

  public spawnHitBurst(x: number, y: number, color: string, count = 14): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 3.2,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.24,
      });
    }
  }

  public spawnDamageText(x: number, y: number, text: string, color = '#ffdd66', subtext?: string): void {
    this.texts.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y - 10,
      vy: -44,
      text,
      subtext,
      color,
      life: 0,
      maxLife: 1.05,
      scale: 1.12,
    });
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - safeDt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    for (const m of this.motes) {
      m.x += m.vx * safeDt + Math.sin(this.time * 1.4 + m.phase) * 6 * safeDt;
      m.y += m.vy * safeDt;
      if (m.y < -10) {
        m.y = this.height + 10;
        m.x = Math.random() * this.width;
      }
      if (m.x < -10) m.x = this.width + 10;
      if (m.x > this.width + 10) m.x = -10;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += safeDt / p.duration;
      if (p.progress >= 1) {
        if (!p.impacted) {
          p.impacted = true;
          p.onImpact?.();
        }
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius += (s.maxRadius - s.radius) * Math.min(1, safeDt * 11) + 40 * safeDt;
      s.alpha -= safeDt * 2.2;
      if (s.alpha <= 0 || s.radius >= s.maxRadius) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.progress += safeDt / sl.duration;
      if (sl.progress >= 1) {
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += safeDt;
      t.y += t.vy * safeDt;
      t.vy *= 0.94;
      if (t.life >= t.maxLife) {
        this.texts.splice(i, 1);
      }
    }
  }

  public render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const dx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const dy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      ctx.translate(dx, dy);
    }

    for (const circle of this.boardCircles) {
      this.drawMagicCircle(ctx, circle);
    }
    this.drawAmbientMotes(ctx);
    this.drawShockwaves(ctx);
    this.drawProjectiles(ctx);
    this.drawSlashes(ctx);
    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);

    ctx.restore();
  }

  private drawMagicCircle(ctx: CanvasRenderingContext2D, circle: BoardCircle): void {
    const { x, y, radius, tint } = circle;
    if (radius <= 0) return;

    ctx.save();
    ctx.translate(x, y);

    ctx.save();
    ctx.rotate(this.time * 0.08);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.restore();
  }

  private drawAmbientMotes(ctx: CanvasRenderingContext2D): void {
    for (const m of this.motes) {
      const pulse = 0.25 + 0.35 * Math.sin(this.time * 2.2 + m.phase);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      const t = p.progress;
      const cx = p.x0 + (p.x1 - p.x0) * t;
      const cy = p.y0 + (p.y1 - p.y0) * t;
      const tailT = Math.max(0, t - 0.28);
      const tx = p.x0 + (p.x1 - p.x0) * tailT;
      const ty = p.y0 + (p.y1 - p.y0) * tailT;

      ctx.save();
      ctx.shadowColor = p.glow;
      ctx.shadowBlur = 16;

      const grad = ctx.createLinearGradient(tx, ty, cx, cy);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, p.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = p.kind === 'aoe' ? 7 : p.kind === 'ranged' ? 4.5 : 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, p.kind === 'aoe' ? 7.5 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSlashes(ctx: CanvasRenderingContext2D): void {
    for (const sl of this.slashes) {
      const alpha = Math.max(0, 1 - sl.progress);
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sl.color;
      ctx.shadowColor = sl.color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 6 * (1 - sl.progress * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 32, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(2, 0, 30, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const t of this.texts) {
      const alpha = t.life < 0.7 ? 1 : Math.max(0, 1 - (t.life - 0.7) / 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `700 ${Math.round(23 * t.scale)}px "Spectral", "Noto Sans JP", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10, 12, 24, 0.92)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);

      if (t.subtext) {
        ctx.font = '700 13px "Noto Sans JP", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeText(t.subtext, t.x, t.y - 20);
        ctx.fillStyle = '#ffe999';
        ctx.fillText(t.subtext, t.x, t.y - 20);
      }
      ctx.restore();
    }
  }
}
