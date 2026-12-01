'use client';

import { useEffect, useRef } from 'react';

interface InteractiveParticleFieldProps {
  theme: 'light' | 'dark';
  /** Full-screen stage / teleprompter: stop the loop and clear the canvas. */
  paused?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  phase: number;
  dash: boolean;
}

interface Ripple {
  x: number;
  y: number;
  start: number;
}

const RIPPLE_MS = 450;
const RIPPLE_MAX_R = 130;
const IMPULSE_R = 200;
const POINTER_R = 150;
const FRAME_MS = 1000 / 60;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function InteractiveParticleField({ theme, paused = false }: InteractiveParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    if (paused || prefersReduced) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    // Navy is invisible on the dark background, so dark mode swaps it for aqua.
    const palette =
      theme === 'dark' ? ['#B9E4E8', '#167D8D', '#B9E4E8'] : ['#167D8D', '#B9E4E8', '#071B2B'];
    const ringColors = theme === 'dark' ? ['#B9E4E8', '#167D8D'] : ['#167D8D', '#B9E4E8'];

    // shortcut: density is picked once at mount, not on resize; upgrade if live rotation matters.
    const count = width < 768 ? 26 : 64;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const color = palette[i % palette.length];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        size: 2 + Math.random() * 3.2,
        // navy pops hard against ivory, so keep it fainter than teal/aqua
        alpha: (color === '#071B2B' ? 0.14 : 0.22) + Math.random() * 0.3,
        color,
        phase: Math.random() * Math.PI * 2,
        dash: i % 2 === 0,
      };
    });

    const ripples: Ripple[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
    };
    // a mouse keeps hovering after release; touch/pen lifts mean the pointer is gone
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') pointer.active = false;
    };
    const onDown = (e: PointerEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, start: performance.now() });
      for (const p of particles) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > IMPULSE_R) continue;
        const d = dist || 1;
        const kick = (1 - dist / IMPULSE_R) ** 1.5 * 9;
        p.vx += (dx / d) * kick;
        p.vy += (dy / d) * kick;
      }
    };

    let raf = 0;
    let last = 0;
    let tick = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - (last || now - FRAME_MS)) / FRAME_MS, 3);
      last = now;
      tick += 0.015 * dt;
      ctx.clearRect(0, 0, width, height);

      const drag = 0.965 ** dt;
      ctx.lineCap = 'round';

      for (const p of particles) {
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 4 && distSq < POINTER_R * POINTER_R) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / POINTER_R) * 0.09 * dt;
            // tangential swirl + radial push = particles part around the cursor
            p.vx += (-dy / dist) * force * 0.7 + (dx / dist) * force * 0.6;
            p.vy += (dx / dist) * force * 0.7 + (dy / dist) * force * 0.6;
          }
        }

        p.vx = p.vx * drag + Math.sin(tick + p.phase) * 0.006 * dt;
        p.vy = p.vy * drag + Math.cos(tick + p.phase) * 0.006 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.x < -14) p.x = width + 14;
        else if (p.x > width + 14) p.x = -14;
        if (p.y < -14) p.y = height + 14;
        else if (p.y > height + 14) p.y = -14;

        ctx.globalAlpha = p.alpha;
        ctx.strokeStyle = p.color;
        if (p.dash) {
          // micro-dash stretches along its heading, so a kicked dash visibly streaks
          const speed = Math.hypot(p.vx, p.vy) || 1;
          const half = p.size * 1.4 + Math.min(speed * 2.2, 9);
          const ux = p.vx / speed;
          const uy = p.vy / speed;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(p.x - ux * half, p.y - uy * half);
          ctx.lineTo(p.x + ux * half, p.y + uy * half);
          ctx.stroke();
        } else {
          const r = p.size + Math.sin(tick * 1.4 + p.phase) * 0.5;
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.35;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = p.alpha;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Click shockwave: r 0 -> 130px over 450ms ease-out, alpha 0.65 -> 0
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const t = (now - rp.start) / RIPPLE_MS;
        if (t >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const r = RIPPLE_MAX_R * easeOut(Math.max(t, 0));
        const alpha = 0.65 * (1 - Math.max(t, 0));
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ringColors[0];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = ringColors[1];
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onLeave, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      stop();
      window.removeEventListener('resize', resize);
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
