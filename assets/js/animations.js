/**
 * Manim-inspired Canvas Animations
 * Blog — Paritosh Mahto
 *
 * Usage: <div class="manim-scene" data-scene="gradient-descent"></div>
 */

(function () {
  'use strict';

  /* ── Palette ──────────────────────────────────────── */
  const C = {
    bg:      '#0a0a0a',
    grid:    'rgba(255,255,255,0.05)',
    axis:    'rgba(255,255,255,0.5)',
    curve:   '#60a5fa',        // blue  — loss curve
    point:   '#fbbf24',        // amber — current weight
    arrow:   '#f87171',        // red   — gradient arrow
    trail:   'rgba(251,191,36,0.2)',
    minimum: '#34d399',        // teal  — optimum
    text:    'rgba(255,255,255,0.85)',
    muted:   'rgba(255,255,255,0.4)',
  };

  /* ── Base Scene ───────────────────────────────────── */
  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx    = canvas.getContext('2d');
      this.raf    = null;
      this.t      = 0;
      this.resize();
    }

    resize() {
      const p  = this.canvas.parentElement;
      this.W   = p.offsetWidth;
      this.H   = Math.round(this.W * 0.46);
      this.canvas.width  = this.W;
      this.canvas.height = this.H;
    }

    /* Math → canvas coords.  x ∈ [-4,4], y ∈ [0,10] */
    mx(x) { return this.W * 0.5  + x * (this.W / 9.5); }
    my(y) { return this.H * 0.90 - y * (this.H * 0.84 / 9.5); }

    fs(scale = 0.018) { return Math.max(10, Math.round(this.W * scale)); }

    clear() {
      const { ctx, W, H } = this;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);
    }

    drawGrid() {
      const { ctx, W, H } = this;
      ctx.strokeStyle = C.grid;
      ctx.lineWidth   = 1;
      for (let x = -4; x <= 4; x++) {
        ctx.beginPath();
        ctx.moveTo(this.mx(x), 0);
        ctx.lineTo(this.mx(x), H);
        ctx.stroke();
      }
      for (let y = 0; y <= 9; y += 2) {
        ctx.beginPath();
        ctx.moveTo(0,  this.my(y));
        ctx.lineTo(W,  this.my(y));
        ctx.stroke();
      }
    }

    drawAxes(alpha = 1) {
      const { ctx } = this;
      ctx.globalAlpha = alpha;
      this.drawGrid();

      ctx.strokeStyle = C.axis;
      ctx.lineWidth   = 1.5;

      /* x-axis */
      ctx.beginPath();
      ctx.moveTo(this.mx(-4.4), this.my(0));
      ctx.lineTo(this.mx( 4.4), this.my(0));
      ctx.stroke();

      /* y-axis */
      ctx.beginPath();
      ctx.moveTo(this.mx(0), this.my(-0.4));
      ctx.lineTo(this.mx(0), this.my( 9.8));
      ctx.stroke();

      /* arrow heads */
      ctx.fillStyle = C.axis;
      this._arrowHead(this.mx(4.4),  this.my(0),    0);
      this._arrowHead(this.mx(0),    this.my(9.8),  -Math.PI / 2);

      /* labels */
      ctx.fillStyle  = C.muted;
      ctx.font       = `${this.fs(0.016)}px JetBrains Mono, monospace`;
      ctx.textAlign  = 'center';
      ctx.fillText('w',    this.mx(4.6),  this.my(-0.55));
      ctx.textAlign  = 'left';
      ctx.fillText('L(w)', this.mx(0.12), this.my(9.55));

      /* tick labels */
      ctx.textAlign  = 'center';
      ctx.font       = `${this.fs(0.013)}px JetBrains Mono, monospace`;
      for (let x = -3; x <= 3; x++) {
        if (x === 0) continue;
        ctx.fillText(String(x), this.mx(x), this.my(-0.55));
      }

      ctx.globalAlpha = 1;
    }

    _arrowHead(x, y, angle) {
      const ctx = this.ctx;
      const s = 5;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-s * 1.6, -s * 0.6);
      ctx.lineTo(-s * 1.6,  s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /* Draw parabola L(w)=w² up to `progress` ∈ [0,1] */
    drawCurve(progress = 1, alpha = 1) {
      const ctx   = this.ctx;
      const steps = 240;
      const x0 = -3.5, x1 = 3.5;

      ctx.globalAlpha   = alpha;
      ctx.strokeStyle   = C.curve;
      ctx.lineWidth     = 2.5;
      ctx.lineJoin      = 'round';
      ctx.lineCap       = 'round';
      ctx.beginPath();

      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        if (frac > progress) break;
        const x = x0 + frac * (x1 - x0);
        const y = x * x;
        if (i === 0) ctx.moveTo(this.mx(x), this.my(y));
        else         ctx.lineTo(this.mx(x), this.my(y));
      }
      ctx.stroke();

      if (progress > 0.92) {
        const a = (progress - 0.92) / 0.08;
        ctx.globalAlpha = alpha * a;
        ctx.fillStyle   = C.curve;
        ctx.font        = `italic ${this.fs(0.022)}px Lora, Georgia, serif`;
        ctx.textAlign   = 'right';
        ctx.fillText('L(w) = w²', this.mx(3.55), this.my(10.8 - 3.6 * (1 - a)));
      }

      ctx.globalAlpha = 1;
    }

    start() {
      const loop = () => {
        this.draw();
        this.t++;
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    }

    stop() {
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    }
  }

  /* ── Gradient Descent Scene ───────────────────────── */
  class GradientDescentScene extends Scene {
    constructor(canvas) {
      super(canvas);
      this._buildSteps();
    }

    _buildSteps() {
      let w  = 2.85;
      const lr = 0.27;
      this.steps = [{ w, loss: w * w }];
      for (let i = 0; i < 12; i++) {
        w = w - lr * (2 * w);   // gradient of w² is 2w
        this.steps.push({ w, loss: w * w });
      }
    }

    draw() {
      const { ctx, W, H, t } = this;
      this.clear();

      /* ── Timing ─────────────────────────────────── */
      const T_AXES   = 45;   // axes fade in
      const T_CURVE  = 95;   // curve draws in
      const T_STEP   = 40;   // frames per GD step
      const N_STEPS  = this.steps.length - 1;
      const T_END    = T_CURVE + N_STEPS * T_STEP + 80;  // pause at end
      const PERIOD   = T_END + 30;

      const lt = t % PERIOD;

      /* Axes */
      const axA = Math.min(1, lt / T_AXES);
      this.drawAxes(axA);

      /* Curve */
      if (lt > T_AXES) {
        const cp = Math.min(1, (lt - T_AXES) / (T_CURVE - T_AXES));
        this.drawCurve(cp);
      }

      /* GD animation */
      if (lt > T_CURVE) {
        const gdT  = lt - T_CURVE;
        const stepF = Math.min(gdT / T_STEP, N_STEPS);
        const si   = Math.floor(stepF);
        const sf   = stepF - si;

        /* Trail lines */
        for (let i = 0; i < si; i++) this._drawTrail(i, 1);
        if (si < N_STEPS) this._drawTrail(si, sf);

        /* Gradient tangent arrow at current position */
        if (si < N_STEPS && sf > 0.3) {
          const a = Math.min(1, (sf - 0.3) / 0.4);
          this._drawGradArrow(this.steps[si].w, a);
        }

        /* Moving point */
        const w   = si < N_STEPS
          ? this.steps[si].w + (this.steps[si + 1].w - this.steps[si].w) * sf
          : this.steps[N_STEPS].w;
        const loss = w * w;
        this._drawPoint(w, loss);

        /* Optimum dashed line + label */
        if (si >= N_STEPS - 1) {
          const a = Math.min(1, (stepF - (N_STEPS - 1)) * 1.5);
          this._drawOptimum(w, a);
        }

        /* HUD */
        const dispLoss = si < N_STEPS
          ? this.steps[si].loss + (this.steps[si + 1].loss - this.steps[si].loss) * sf
          : this.steps[N_STEPS].loss;
        this._drawHUD(dispLoss, si, N_STEPS);
      }
    }

    _drawTrail(i, progress) {
      const { ctx } = this;
      const from = this.steps[i];
      const to   = this.steps[i + 1];
      const ex = this.mx(from.w + (to.w - from.w) * progress);
      const ey = this.my(from.loss + (to.loss - from.loss) * progress);

      ctx.strokeStyle = C.trail;
      ctx.lineWidth   = 1.5;
      ctx.beginPath();
      ctx.moveTo(this.mx(from.w), this.my(from.loss));
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    _drawGradArrow(w, alpha) {
      const ctx  = this.ctx;
      const grad = 2 * w;
      const len  = Math.min(0.9, Math.abs(grad) * 0.18);
      const dir  = grad > 0 ? -1 : 1;
      const x1   = this.mx(w);
      const y1   = this.my(w * w);
      const x2   = this.mx(w + dir * len);
      const y2   = this.my(w * w - Math.abs(grad) * len * 0.5);

      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = C.arrow;
      ctx.lineWidth   = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      /* arrowhead */
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = C.arrow;
      ctx.save();
      ctx.translate(x2, y2);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-8, -3.5);
      ctx.lineTo(-8,  3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    _drawPoint(w, loss) {
      const { ctx } = this;
      const px = this.mx(w);
      const py = this.my(loss);

      /* glow */
      const grd = ctx.createRadialGradient(px, py, 0, px, py, 22);
      grd.addColorStop(0,   'rgba(251,191,36,0.4)');
      grd.addColorStop(0.5, 'rgba(251,191,36,0.12)');
      grd.addColorStop(1,   'rgba(251,191,36,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(px, py, 22, 0, Math.PI * 2);
      ctx.fill();

      /* dot */
      ctx.fillStyle = C.point;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawOptimum(w, alpha) {
      const { ctx } = this;
      ctx.globalAlpha  = alpha;
      ctx.strokeStyle  = C.minimum;
      ctx.lineWidth    = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.mx(0), this.my(0));
      ctx.lineTo(this.mx(0), this.my(w * w + 0.3));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle   = C.minimum;
      ctx.font        = `${this.fs(0.016)}px JetBrains Mono, monospace`;
      ctx.textAlign   = 'left';
      ctx.fillText(`w* ≈ ${w.toFixed(3)}`, this.mx(0.12), this.my(0.65));

      /* dot at minimum */
      ctx.fillStyle = C.minimum;
      ctx.beginPath();
      ctx.arc(this.mx(0), this.my(0), 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
    }

    _drawHUD(loss, step, total) {
      const { ctx, W, H } = this;
      const fs   = this.fs(0.015);
      const padX = W * 0.04;
      const padY = H * 0.06;
      const bw   = W * 0.26;
      const bh   = fs * 3.8;

      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(padX - 8, padY - fs - 4, bw, bh);

      ctx.font      = `${fs}px JetBrains Mono, monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = C.muted;
      ctx.fillText(`step: ${step} / ${total}`, padX, padY);
      ctx.fillStyle = C.text;
      ctx.fillText(`L(w) = ${loss.toFixed(5)}`, padX, padY + fs * 1.65);
    }
  }

  /* ── Decision Boundary Scene ──────────────────────── */
  class DecisionBoundaryScene extends Scene {
    constructor(canvas) {
      super(canvas);
      this._buildData();
    }

    /* Map [-4,4] space to full canvas with margin */
    mx(x) { return this.W * 0.5  + x * (this.W / 10); }
    my(y) { return this.H * 0.5  - y * (this.H / 8.5); }

    _buildData() {
      /* Two linearly separable blobs */
      this.classA = [
        [-2.4, 1.5],[-2.8, 0.6],[-1.8, 2.1],[-3.1, 1.2],[-2.1, 0.4],
        [-1.5, 1.8],[-3.0, 0.2],[-2.6, 2.4],[-1.9,-0.1],[-2.3, 1.0],
      ];
      this.classB = [
        [ 2.2, 1.2],[ 2.8, 0.4],[ 1.7, 2.0],[ 3.1, 1.6],[ 2.0,-0.2],
        [ 1.5, 1.3],[ 2.9,-0.5],[ 2.5, 2.3],[ 1.8, 0.1],[ 3.0, 0.9],
      ];
      /* SVM boundary: w·x + b = 0  → x = 0 (vertical) */
      this.margin = 1.2;
    }

    draw() {
      const { ctx, W, H, t } = this;
      this.clear();

      const PERIOD = 300;
      const lt = t % PERIOD;

      /* Background gradient fade between classes */
      const grd = ctx.createLinearGradient(0, 0, W, 0);
      grd.addColorStop(0,    'rgba(96,165,250,0.06)');
      grd.addColorStop(0.46, 'rgba(96,165,250,0.03)');
      grd.addColorStop(0.5,  'rgba(0,0,0,0)');
      grd.addColorStop(0.54, 'rgba(251,191,36,0.03)');
      grd.addColorStop(1,    'rgba(251,191,36,0.06)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);

      /* Axis labels */
      ctx.fillStyle = C.muted;
      ctx.font      = `${this.fs(0.016)}px JetBrains Mono, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('x₁', this.mx(4.6), this.my(-0.2));
      ctx.textAlign = 'left';
      ctx.fillText('x₂', this.mx(0.1),  this.my( 4.0));

      /* Light axes */
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth   = 1;
      ctx.beginPath(); ctx.moveTo(this.mx(-4.5), this.my(0)); ctx.lineTo(this.mx(4.5), this.my(0)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(this.mx(0), this.my(-3.5)); ctx.lineTo(this.mx(0), this.my(4.0)); ctx.stroke();

      /* Data points */
      const pa = Math.min(1, lt / 40);
      const pb = Math.min(1, Math.max(0, (lt - 20) / 40));

      this.classA.forEach(([x, y], i) => {
        const a = Math.min(1, pa * 10 - i * 0.5);
        if (a <= 0) return;
        this._drawPoint2D(x, y, C.curve, a);
      });

      this.classB.forEach(([x, y], i) => {
        const a = Math.min(1, pb * 10 - i * 0.5);
        if (a <= 0) return;
        this._drawPoint2D(x, y, C.point, a);
      });

      /* Decision boundary */
      if (lt > 55) {
        const a   = Math.min(1, (lt - 55) / 25);
        const bx  = this.mx(0);

        /* Margin lines */
        ctx.globalAlpha = a * 0.35;
        ctx.strokeStyle = C.minimum;
        ctx.lineWidth   = 1;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(this.mx(-this.margin), this.my(-3.5)); ctx.lineTo(this.mx(-this.margin), this.my(4)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(this.mx( this.margin), this.my(-3.5)); ctx.lineTo(this.mx( this.margin), this.my(4)); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        /* Decision boundary */
        ctx.globalAlpha  = a;
        ctx.strokeStyle  = C.minimum;
        ctx.lineWidth    = 2;
        ctx.beginPath();
        ctx.moveTo(bx, this.my(-3.5));
        ctx.lineTo(bx, this.my(4));
        ctx.stroke();
        ctx.globalAlpha = 1;

        /* Labels */
        if (a > 0.8) {
          ctx.globalAlpha = (a - 0.8) / 0.2;
          ctx.fillStyle  = C.minimum;
          ctx.font       = `${this.fs(0.015)}px JetBrains Mono, monospace`;
          ctx.textAlign  = 'center';
          ctx.fillText('decision boundary', bx, this.my(4.3));

          ctx.fillStyle  = C.muted;
          ctx.font       = `${this.fs(0.013)}px JetBrains Mono, monospace`;
          ctx.fillText('margin', this.mx(-this.margin * 0.5), this.my(-3.2));
          ctx.globalAlpha = 1;
        }
      }

      /* Legend */
      const la = Math.min(1, Math.max(0, lt - 70) / 20);
      if (la > 0) {
        ctx.globalAlpha = la;
        this._drawLegend();
        ctx.globalAlpha = 1;
      }
    }

    _drawPoint2D(x, y, color, alpha) {
      const { ctx } = this;
      const px = this.mx(x), py = this.my(y);
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle   = color;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth   = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    _drawLegend() {
      const { ctx, W, H } = this;
      const fs   = this.fs(0.014);
      const x    = W * 0.04;
      const y    = H * 0.1;

      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x - 8, y - fs, W * 0.22, fs * 3.6);

      ctx.font      = `${fs}px JetBrains Mono, monospace`;
      ctx.textAlign = 'left';

      ctx.fillStyle = C.curve;
      ctx.beginPath(); ctx.arc(x + 4, y + 2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.text;
      ctx.fillText('Class A', x + 14, y + fs * 0.4);

      ctx.fillStyle = C.point;
      ctx.beginPath(); ctx.arc(x + 4, y + fs * 1.8 + 2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.text;
      ctx.fillText('Class B', x + 14, y + fs * 2.2);
    }
  }

  /* ── Bootstrap ────────────────────────────────────── */
  function boot() {
    document.querySelectorAll('.manim-scene').forEach(wrapper => {
      const type   = wrapper.dataset.scene;
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'display:block;width:100%;';
      wrapper.insertBefore(canvas, wrapper.querySelector('.manim-caption'));

      let scene = null;
      if (type === 'gradient-descent')  scene = new GradientDescentScene(canvas);
      if (type === 'decision-boundary') scene = new DecisionBoundaryScene(canvas);
      if (!scene) return;

      /* Start immediately, pause when scrolled out of view */
      scene.start();
      const obs = new IntersectionObserver(entries => {
        if (!entries[0].isIntersecting) {
          scene.stop();
        } else if (!scene.raf) {
          scene.t = 0;
          scene.start();
        }
      }, { threshold: 0 });
      obs.observe(wrapper);

      /* Resize */
      let resizeTimer;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          scene.resize();
          if (scene._buildSteps) scene._buildSteps();
          if (scene._buildData)  scene._buildData();
        }, 150);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
