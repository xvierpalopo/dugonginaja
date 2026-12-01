'use client';

import { useEffect, useRef } from 'react';

interface InteractiveParticleFieldProps {
  theme: 'light' | 'dark';
  /** Full-screen stage / teleprompter: stop loop and clear canvas cleanly. */
  paused?: boolean;
}

interface ConfettiParticle {
  x: number;
  y: number;
  baseHomeX: number;
  baseHomeY: number;
  vx: number;
  vy: number;
  angle: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitRadius: number;
  length: number;
  thickness: number;
  dotRadius: number;
  isDash: boolean;
  alpha: number;
  color: string;
}

interface ClickShockwave {
  x: number;
  y: number;
  start: number;
  color: string;
}

interface ClickSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  length: number;
  thickness: number;
  color: string;
  start: number;
}

const LIGHT_COLORS = ['#0D7A8A', '#2563EB', '#0EA5E9', '#F97316', '#F59E0B', '#4F46E5'];
const DARK_COLORS = ['#67E8F9', '#2DD4BF', '#38BDF8', '#FB923C', '#FBBF24'];

const FRAME_MS = 1000 / 60;
const POINTER_RADIUS = 150;
const BLAST_RADIUS = 220;
const SHOCKWAVE_MS = 500;
const SHOCKWAVE_STAGGER_MS = 70;
const SPARK_MS = 450;

const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;

export function InteractiveParticleField({
  theme,
  paused = false,
}: InteractiveParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let width = window.innerWidth;
    let height = window.innerHeight;

    const applyCanvasSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applyCanvasSize();

    if (paused || prefersReduced) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    const palette = theme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
    const count = width < 768 ? 36 : 96;

    // Seed particles in an open breathing halo framing center typography
    const particles: ConfettiParticle[] = Array.from({ length: count }, (_, idx) => {
      const theta = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const ringBand = 0.24 + Math.random() * 0.34;
      const cx = width * 0.5;
      const cy = height * 0.48;
      const rawHomeX = cx + Math.cos(theta) * width * ringBand + (Math.random() - 0.5) * 60;
      const rawHomeY = cy + Math.sin(theta) * height * ringBand + (Math.random() - 0.5) * 60;
      const baseHomeX = Math.max(18, Math.min(width - 18, rawHomeX));
      const baseHomeY = Math.max(18, Math.min(height - 18, rawHomeY));

      return {
        x: baseHomeX,
        y: baseHomeY,
        baseHomeX,
        baseHomeY,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        angle: theta + Math.PI / 2,
        orbitAngle: Math.random() * Math.PI * 2,
        orbitSpeed: (0.008 + Math.random() * 0.014) * (idx % 2 === 0 ? 1 : -1),
        orbitRadius: 8 + Math.random() * 18,
        length: 6 + Math.random() * 5,
        thickness: 2 + Math.random() * 0.8,
        dotRadius: 1.5 + Math.random() * 0.7,
        isDash: idx % 5 !== 0,
        alpha:
          theme === 'dark'
            ? 0.45 + Math.random() * 0.3
            : 0.55 + Math.random() * 0.3,
        color: palette[idx % palette.length],
      };
    });

    const shockwaves: ClickShockwave[] = [];
    const sparks: ClickSpark[] = [];

    const pointer = {
      targetX: -9999,
      targetY: -9999,
      mx: -9999,
      my: -9999,
      mvx: 0,
      mvy: 0,
      active: false,
    };

    const onMove = (e: PointerEvent) => {
      if (!pointer.active) {
        pointer.mx = e.clientX;
        pointer.my = e.clientY;
        pointer.mvx = 0;
        pointer.mvy = 0;
      }
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;
    };

    const onLeave = () => {
      pointer.active = false;
      pointer.mvx = 0;
      pointer.mvy = 0;
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') {
        pointer.active = false;
      }
    };

    const onDown = (e: PointerEvent) => {
      const now = performance.now();
      const cx = e.clientX;
      const cy = e.clientY;

      // 1. Staggered elastic double-ring shockwave (0ms and +70ms)
      shockwaves.push(
        { x: cx, y: cy, start: now, color: '#167D8D' },
        { x: cx, y: cy, start: now + SHOCKWAVE_STAGGER_MS, color: '#38BDF8' }
      );

      // 2. Confetti micro-spark pop (9 colorful dashes bursting radially)
      const sparkCount = 9;
      for (let s = 0; s < sparkCount; s++) {
        const ang = (s / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = 3 + Math.random() * 4;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          angle: ang,
          length: 6 + Math.random() * 4,
          thickness: 2 + Math.random() * 0.7,
          color: palette[(s + Math.floor(Math.random() * palette.length)) % palette.length],
          start: now,
        });
      }

      // 3. Real particle blast impulse within 220px
      for (const p of particles) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist >= BLAST_RADIUS) continue;
        const invDist = 1 - dist / BLAST_RADIUS;
        const ux = dist > 0.5 ? dx / dist : Math.cos(p.orbitAngle);
        const uy = dist > 0.5 ? dy / dist : Math.sin(p.orbitAngle);
        const kick = invDist * 11;
        p.vx += ux * kick;
        p.vy += uy * kick;
      }
    };

    const onResize = () => {
      const prevW = width || 1;
      const prevH = height || 1;
      applyCanvasSize();
      const sx = width / prevW;
      const sy = height / prevH;
      for (const p of particles) {
        p.baseHomeX *= sx;
        p.baseHomeY *= sy;
        p.x *= sx;
        p.y *= sy;
      }
    };

    let raf = 0;
    let lastNow = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - (lastNow || now - FRAME_MS)) / FRAME_MS, 2.5);
      lastNow = now;

      if (pointer.active) {
        const nextMx = pointer.mx + (pointer.targetX - pointer.mx) * 0.35;
        const nextMy = pointer.my + (pointer.targetY - pointer.my) * 0.35;
        pointer.mvx = nextMx - pointer.mx;
        pointer.mvy = nextMy - pointer.my;
        pointer.mx = nextMx;
        pointer.my = nextMy;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      const damping = 0.9 ** dt;
      const springK = 0.015 * dt;

      for (const p of particles) {
        p.orbitAngle += p.orbitSpeed * dt;
        const homeX = p.baseHomeX + Math.cos(p.orbitAngle) * p.orbitRadius;
        const homeY = p.baseHomeY + Math.sin(p.orbitAngle) * p.orbitRadius;

        // Spring return force toward gentle orbital home
        p.vx += (homeX - p.x) * springK;
        p.vy += (homeY - p.y) * springK;

        // Mouse-move repulsion + tangential swirl vortex + cursor-wake drag
        if (pointer.active) {
          const dx = p.x - pointer.mx;
          const dy = p.y - pointer.my;
          const distSq = dx * dx + dy * dy;
          if (distSq < POINTER_RADIUS * POINTER_RADIUS) {
            const dist = Math.max(4, Math.sqrt(distSq));
            const falloff = 1 - dist / POINTER_RADIUS;
            const push = falloff * 1.15 * dt;
            const swirl = falloff * 0.72 * dt;
            p.vx += (dx / dist) * push + (-dy / dist) * swirl + pointer.mvx * 0.12 * falloff;
            p.vy += (dy / dist) * push + (dx / dist) * swirl + pointer.mvy * 0.12 * falloff;
          }
        }

        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Rotate smoothly toward motion vector or orbital tangent
        const speed = Math.hypot(p.vx, p.vy);
        const targetAngle =
          speed > 0.25 ? Math.atan2(p.vy, p.vx) : p.orbitAngle + Math.PI / 2;
        const angleDiff = Math.atan2(
          Math.sin(targetAngle - p.angle),
          Math.cos(targetAngle - p.angle)
        );
        p.angle += angleDiff * 0.16;

        ctx.globalAlpha = p.alpha;
        if (p.isDash) {
          const half = p.length * 0.5;
          const ux = Math.cos(p.angle);
          const uy = Math.sin(p.angle);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.thickness;
          ctx.beginPath();
          ctx.moveTo(p.x - ux * half, p.y - uy * half);
          ctx.lineTo(p.x + ux * half, p.y + uy * half);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Elastic double-ring shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        const elapsed = now - sw.start;
        if (elapsed < 0) continue;
        const progress = elapsed / SHOCKWAVE_MS;
        if (progress >= 1) {
          shockwaves.splice(i, 1);
          continue;
        }
        const eased = easeOutQuart(progress);
        const radius = 4 + 106 * eased;
        const lineW = 2.5 - 2.1 * eased;
        ctx.globalAlpha = 0.65 * (1 - progress);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(0.4, lineW);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Click confetti micro-spark bursts
      const sparkDrag = 0.92 ** dt;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const progress = (now - sp.start) / SPARK_MS;
        if (progress >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        sp.vx *= sparkDrag;
        sp.vy *= sparkDrag;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;

        const scale = 1 - progress * 0.65;
        const half = sp.length * 0.5 * scale;
        const ux = Math.cos(sp.angle);
        const uy = Math.sin(sp.angle);
        ctx.globalAlpha = 0.9 * (1 - progress);
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(1, sp.thickness * scale);
        ctx.beginPath();
        ctx.moveTo(sp.x - ux * half, sp.y - uy * half);
        ctx.lineTo(sp.x + ux * half, sp.y + uy * half);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf || document.hidden) return;
      lastNow = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onLeave, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      stop();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [theme, paused]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ${
        paused ? 'opacity-0' : 'opacity-100'
      }`}
    />
  );
}
