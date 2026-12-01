'use client';

import { useEffect, useRef } from 'react';

interface InteractiveParticleFieldProps {
  className?: string;
  paused?: boolean;
  theme?: 'light' | 'dark';
}

type ParticleShape = 'pill' | 'dot';

interface Particle {
  // Normalized elliptical coordinates relative to canvas dimensions
  angle: number;
  ringScale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spinAngle: number;
  angVel: number;
  shape: ParticleShape;
  length: number;
  thickness: number;
  radius: number;
  color: string;
  lightAlpha: number;
  darkAlpha: number;
  phaseX: number;
  phaseY: number;
  freqX: number;
  freqY: number;
  driftX: number;
  driftY: number;
}

interface Shockwave {
  x: number;
  y: number;
  start: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  start: number;
  color: string;
  size: number;
}

const PALETTE = [
  '#3B82F6', // Cobalt Blue
  '#EF4444', // Warm Coral Red
  '#F97316', // Coral Orange
  '#EAB308', // Sunshine Gold
  '#F59E0B', // Warm Amber
  '#10B981', // Emerald Mint
  '#06B6D4', // Soft Aqua
  '#6366F1', // Electric Indigo
];

const MOUSE_RADIUS = 180;
const SPRING_K = 0.018;
const DAMPING = 0.88;
const BLAST_RADIUS = 380;
const BLAST_MAX_IMPULSE = 14;
const PRIMARY_RING_MAX_R = 480;
const PRIMARY_RING_DURATION = 650;
const ECHO_RING_DELAY = 80;
const ECHO_RING_MAX_R = 300;
const ECHO_RING_DURATION = 560;
const SPARK_DURATION = 350;

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function getParticleHome(
  p: Particle,
  width: number,
  height: number,
  nowSec: number
): { hx: number; hy: number; tangentAngle: number } {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const a = width * 0.38 * p.ringScale;
  const b = height * 0.32 * p.ringScale;

  // Dual-harmonic Perlin-like organic orbital drift
  const driftTheta =
    Math.sin(nowSec * p.freqX + p.phaseX) * 0.035 +
    Math.cos(nowSec * p.freqY * 0.7 + p.phaseY) * 0.025;
  const theta = p.angle + driftTheta;

  const hx =
    cx +
    Math.cos(theta) * a +
    Math.sin(nowSec * p.freqX + p.phaseX) * p.driftX;
  const hy =
    cy +
    Math.sin(theta) * b +
    Math.cos(nowSec * p.freqY + p.phaseY) * p.driftY;

  const tangentAngle = Math.atan2(Math.cos(theta) * b, -Math.sin(theta) * a);
  return { hx, hy, tangentAngle };
}

function createParticles(width: number, height: number): Particle[] {
  const isDesktop = width >= 768;
  const count = isDesktop ? 120 : 40;
  const particles: Particle[] = [];

  for (let i = 0; i < count; i++) {
    // Golden-angle / stratified distribution around elliptical halo with open center
    const baseAngle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
    const ringScale = 0.78 + Math.random() * 0.38; // keeps center airy & open
    const shape: ParticleShape = Math.random() < 0.75 ? 'pill' : 'dot';

    const p: Particle = {
      angle: baseAngle,
      ringScale,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      spinAngle: 0,
      angVel: 0,
      shape,
      length: 7 + Math.random() * 6, // 7-13px
      thickness: 2.2 + Math.random() * 0.6, // 2.2-2.8px
      radius: 1.6 + Math.random() * 0.8, // 1.6-2.4px
      color: PALETTE[i % PALETTE.length],
      lightAlpha: 0.55 + Math.random() * 0.3, // 0.55-0.85
      darkAlpha: 0.45 + Math.random() * 0.3, // 0.45-0.75
      phaseX: Math.random() * Math.PI * 2,
      phaseY: Math.random() * Math.PI * 2,
      freqX: 0.45 + Math.random() * 0.55,
      freqY: 0.4 + Math.random() * 0.5,
      driftX: 6 + Math.random() * 14,
      driftY: 6 + Math.random() * 12,
    };

    const { hx, hy } = getParticleHome(p, width, height, 0);
    p.x = hx;
    p.y = hy;
    particles.push(p);
  }

  return particles;
}

export function InteractiveParticleField({
  className = '',
  paused = false,
  theme,
}: InteractiveParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const themeRef = useRef(theme);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resolveIsDark = () =>
      themeRef.current
        ? themeRef.current === 'dark'
        : document.documentElement.getAttribute('data-theme') === 'dark';

    let isDark = resolveIsDark();

    const themeObserver = new MutationObserver(() => {
      isDark = resolveIsDark();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = createParticles(width, height);

    const shockwaves: Shockwave[] = [];
    const sparks: Spark[] = [];

    let targetMx = -9999;
    let targetMy = -9999;
    let smoothMx = -9999;
    let smoothMy = -9999;
    let mvx = 0;
    let mvy = 0;
    let pointerActive = false;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desiredCount = width >= 768 ? 120 : 40;
      if (Math.abs(particles.length - desiredCount) > 10) {
        particles = createParticles(width, height);
      }
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      if (!pointerActive) {
        smoothMx = e.clientX;
        smoothMy = e.clientY;
        pointerActive = true;
      }
      targetMx = e.clientX;
      targetMy = e.clientY;
    };

    const onPointerLeave = () => {
      pointerActive = false;
      targetMx = -9999;
      targetMy = -9999;
      mvx = 0;
      mvy = 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (pausedRef.current || document.hidden || prefersReducedMotion) return;

      const cx = e.clientX;
      const cy = e.clientY;
      const now = performance.now();

      shockwaves.push({ x: cx, y: cy, start: now });

      // Spawn 8-12 center confetti sparks (10 sparks)
      const sparkCount = 10;
      for (let i = 0; i < sparkCount; i++) {
        const theta =
          (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const targetDist = 20 + Math.random() * 25; // 20-45px over 350ms
        const speed = targetDist / (SPARK_DURATION / 16.67);
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(theta) * speed * 1.4,
          vy: Math.sin(theta) * speed * 1.4,
          start: now,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          size: 1.8 + Math.random() * 1.4,
        });
      }

      // Radial blast impulse + angular spin within 380px
      for (const p of particles) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < BLAST_RADIUS) {
          const factor = 1 - dist / BLAST_RADIUS;
          const impulse = factor * BLAST_MAX_IMPULSE;
          const nx = dx / dist;
          const ny = dy / dist;
          p.vx += nx * impulse;
          p.vy += ny * impulse;
          const dir = (iSign(dx + dy) || 1) * (Math.random() < 0.5 ? 1 : -1);
          p.angVel += dir * factor * 0.45;
        }
      }
    };

    function iSign(n: number): number {
      return n >= 0 ? 1 : -1;
    }

    let rafId = 0;
    let isRunning = false;

    const drawRing = (
      x: number,
      y: number,
      radius: number,
      alpha: number,
      lineWidth: number
    ) => {
      if (radius <= 0.5 || alpha <= 0.005) return;
      const grad = ctx.createLinearGradient(
        x - radius,
        y - radius,
        x + radius,
        y + radius
      );
      grad.addColorStop(0, '#38BDF8');
      grad.addColorStop(1, '#818CF8');

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = grad;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        const { hx, hy, tangentAngle } = getParticleHome(p, width, height, 0);
        ctx.save();
        ctx.globalAlpha = isDark ? p.darkAlpha : p.lightAlpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'dot') {
          ctx.beginPath();
          ctx.arc(hx, hy, p.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.translate(hx, hy);
          ctx.rotate(tangentAngle);
          ctx.beginPath();
          ctx.roundRect(
            -p.length * 0.5,
            -p.thickness * 0.5,
            p.length,
            p.thickness,
            p.thickness * 0.5
          );
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (pausedRef.current || document.hidden || prefersReducedMotion) {
        isRunning = false;
        return;
      }

      const nowSec = now * 0.001;
      isDark = resolveIsDark();
      ctx.clearRect(0, 0, width, height);

      // Smooth cursor tracking & velocity
      if (pointerActive) {
        const prevMx = smoothMx;
        const prevMy = smoothMy;
        smoothMx += (targetMx - smoothMx) * 0.28;
        smoothMy += (targetMy - smoothMy) * 0.28;
        mvx = Math.max(-28, Math.min(28, smoothMx - prevMx));
        mvy = Math.max(-28, Math.min(28, smoothMy - prevMy));
      } else {
        mvx *= 0.85;
        mvy *= 0.85;
      }

      // Draw viewport-scale dual shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        const elapsed = now - sw.start;

        if (elapsed <= PRIMARY_RING_DURATION) {
          const t1 = elapsed / PRIMARY_RING_DURATION;
          const r1 = easeOutCubic(t1) * PRIMARY_RING_MAX_R;
          const a1 = (1 - easeOutCubic(t1)) * (isDark ? 0.6 : 0.52);
          drawRing(sw.x, sw.y, r1, a1, 2.2 - t1 * 1.1);
        }

        const echoElapsed = elapsed - ECHO_RING_DELAY;
        if (echoElapsed > 0 && echoElapsed <= ECHO_RING_DURATION) {
          const t2 = echoElapsed / ECHO_RING_DURATION;
          const r2 = easeOutCubic(t2) * ECHO_RING_MAX_R;
          const a2 = (1 - easeOutCubic(t2)) * (isDark ? 0.42 : 0.36);
          drawRing(sw.x, sw.y, r2, a2, 1.5 - t2 * 0.7);
        }

        if (elapsed > ECHO_RING_DELAY + ECHO_RING_DURATION) {
          shockwaves.splice(i, 1);
        }
      }

      // Update & draw sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const elapsed = now - sp.start;
        if (elapsed >= SPARK_DURATION) {
          sparks.splice(i, 1);
          continue;
        }
        const t = elapsed / SPARK_DURATION;
        sp.x += sp.vx * (1 - t * 0.6);
        sp.y += sp.vy * (1 - t * 0.6);
        sp.vx *= 0.92;
        sp.vy *= 0.92;

        ctx.save();
        ctx.globalAlpha = (1 - t) * (isDark ? 0.85 : 0.9);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Update & draw particles
      for (const p of particles) {
        const { hx, hy, tangentAngle } = getParticleHome(
          p,
          width,
          height,
          nowSec
        );

        // Hooke's law spring pull back to halo anchor
        p.vx += (hx - p.x) * SPRING_K;
        p.vy += (hy - p.y) * SPRING_K;

        // Cursor repulsion + curl wake swirl within 180px
        if (pointerActive) {
          const dx = p.x - smoothMx;
          const dy = p.y - smoothMy;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.5 && dist < MOUSE_RADIUS) {
            const norm = 1 - dist / MOUSE_RADIUS;
            const nx = dx / dist;
            const ny = dy / dist;

            // Radial push away
            const push = norm * norm * 1.95;
            p.vx += nx * push;
            p.vy += ny * push;

            // Curl vortex perpendicular swirl + subtle wake drag
            const curl = norm * 0.65;
            p.vx += -ny * curl + mvx * norm * 0.085;
            p.vy += nx * curl + mvy * norm * 0.085;
          }
        }

        p.vx *= DAMPING;
        p.vy *= DAMPING;
        p.x += p.vx;
        p.y += p.vy;

        p.spinAngle += p.angVel;
        p.angVel *= 0.92;
        if (Math.abs(p.angVel) < 0.002) {
          p.spinAngle *= 0.9;
        }

        const speed = Math.hypot(p.vx, p.vy);
        const renderAngle =
          speed > 0.35
            ? Math.atan2(p.vy, p.vx) + p.spinAngle
            : tangentAngle + p.spinAngle;

        ctx.save();
        ctx.globalAlpha = isDark ? p.darkAlpha : p.lightAlpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'dot') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.translate(p.x, p.y);
          ctx.rotate(renderAngle);
          ctx.beginPath();
          ctx.roundRect(
            -p.length * 0.5,
            -p.thickness * 0.5,
            p.length,
            p.thickness,
            p.thickness * 0.5
          );
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (prefersReducedMotion) {
        drawStaticFrame();
        return;
      }
      if (!isRunning && !pausedRef.current && !document.hidden) {
        isRunning = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) window.cancelAnimationFrame(rafId);
        isRunning = false;
      } else {
        ensureLoop();
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    ensureLoop();

    return () => {
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paused]);

  if (paused) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
    />
  );
}
