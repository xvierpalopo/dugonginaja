'use client';

import { useEffect, useRef } from 'react';

interface InteractiveParticleFieldProps {
  className?: string;
  paused?: boolean;
  theme?: 'light' | 'dark';
}

interface DotParticle {
  angle: number;
  orbitT: number; // 0 (inner ring) .. 1 (outer edge)
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lightColor: string;
  lightAlpha: number;
  darkColor: string;
  darkAlpha: number;
  wobblePhaseX: number;
  wobblePhaseY: number;
  wobbleFreqX: number;
  wobbleFreqY: number;
  wobbleAmp: number;
}

interface Shockwave {
  x: number;
  y: number;
  start: number;
}

const LIGHT_SLATE_DOTS = ['#0F172A', '#1E293B', '#334155'] as const;
const DARK_NEUTRAL_DOTS = ['#E2E8F0', '#94A3B8'] as const;

const MOUSE_RADIUS = 190;
const FLUID_WAKE_FACTOR = 0.08;
const SPRING_K = 0.022;
const DAMPING = 0.88;

const BLAST_RADIUS = 400;
const BLAST_IMPULSE = 16;

const PRIMARY_RING_MAX_R = 510; // within 480px-540px
const PRIMARY_RING_MS = 650;
const ECHO_RING_DELAY_MS = 75;
const ECHO_RING_MAX_R = 320;
const ECHO_RING_MS = 560;

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function sampleDotColors(index: number): {
  lightColor: string;
  lightAlpha: number;
  darkColor: string;
  darkAlpha: number;
} {
  // Exact ratio: 70% neutral navy/slate vs steel/off-white, 10% cobalt/cyan, 10% amber/gold, 10% coral
  const bucket = index % 10;
  if (bucket === 7) {
    return {
      lightColor: '#2563EB',
      lightAlpha: 0.78 + Math.random() * 0.12,
      darkColor: '#38BDF8',
      darkAlpha: 0.7 + Math.random() * 0.15,
    };
  }
  if (bucket === 8) {
    return {
      lightColor: '#F59E0B',
      lightAlpha: 0.78 + Math.random() * 0.12,
      darkColor: '#FBBF24',
      darkAlpha: 0.7 + Math.random() * 0.15,
    };
  }
  if (bucket === 9) {
    return {
      lightColor: '#EF4444',
      lightAlpha: 0.75 + Math.random() * 0.15,
      darkColor: '#F87171',
      darkAlpha: 0.68 + Math.random() * 0.17,
    };
  }

  return {
    lightColor: LIGHT_SLATE_DOTS[index % LIGHT_SLATE_DOTS.length],
    lightAlpha: 0.7 + Math.random() * 0.2,
    darkColor: DARK_NEUTRAL_DOTS[index % DARK_NEUTRAL_DOTS.length],
    darkAlpha: 0.6 + Math.random() * 0.25,
  };
}

function sampleDotRadius(): number {
  const r = Math.random();
  // Weighted: 60% small ~1.5px, 30% medium ~2.2px, 10% prominent ~3.0px (all within 1.2px-3.2px)
  if (r < 0.6) {
    return 1.2 + Math.random() * 0.6;
  }
  if (r < 0.9) {
    return 1.9 + Math.random() * 0.6;
  }
  return 2.7 + Math.random() * 0.5;
}

function computeOrbitAnchor(
  angle: number,
  orbitT: number,
  width: number,
  height: number
): { homeX: number; homeY: number; edgeFade: number } {
  const cx = width * 0.5;
  const cy = height * 0.5;

  const isDesktop = width >= 768;
  const innerRx = isDesktop ? Math.min(220, width * 0.28) : Math.min(130, width * 0.34);
  const innerRy = isDesktop ? Math.min(160, height * 0.24) : Math.min(100, height * 0.18);
  const outerRx = isDesktop ? Math.min(580, width * 0.48) : Math.min(340, width * 0.62);
  const outerRy = isDesktop ? Math.max(360, height * 0.44) : Math.min(250, height * 0.36);

  const rx = innerRx + orbitT * Math.max(60, outerRx - innerRx);
  const ry = innerRy + orbitT * Math.max(50, outerRy - innerRy);

  // Subtle outward density fade on outermost orbits
  const edgeFade = orbitT > 0.78 ? 1 - (orbitT - 0.78) * 1.45 : 1;

  return {
    homeX: cx + Math.cos(angle) * rx,
    homeY: cy + Math.sin(angle) * ry,
    edgeFade: Math.max(0.42, edgeFade),
  };
}

function createDotField(width: number, height: number): DotParticle[] {
  const isDesktop = width >= 768;
  const count = isDesktop ? 190 : 60; // 160-220 desktop, 60 mobile
  const particles: DotParticle[] = [];
  const goldenStep = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const angle = i * goldenStep + (Math.random() - 0.5) * 0.22;
    // Concentrate slightly closer to inner-mid orbital halo, tapering gently outward
    const orbitT = Math.pow((i + 0.5) / count, 0.72);
    const { homeX, homeY, edgeFade } = computeOrbitAnchor(angle, orbitT, width, height);
    const colors = sampleDotColors(i);

    particles.push({
      angle,
      orbitT,
      homeX,
      homeY,
      x: homeX,
      y: homeY,
      vx: 0,
      vy: 0,
      radius: sampleDotRadius(),
      lightColor: colors.lightColor,
      lightAlpha: colors.lightAlpha * edgeFade,
      darkColor: colors.darkColor,
      darkAlpha: colors.darkAlpha * edgeFade,
      wobblePhaseX: Math.random() * Math.PI * 2,
      wobblePhaseY: Math.random() * Math.PI * 2,
      wobbleFreqX: 0.45 + Math.random() * 0.45,
      wobbleFreqY: 0.4 + Math.random() * 0.45,
      wobbleAmp: 3 + Math.random() * 5,
    });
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

    const motionQuery =
      typeof window !== 'undefined'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);

    const resolveIsDark = () =>
      themeRef.current
        ? themeRef.current === 'dark'
        : document.documentElement.getAttribute('data-theme') === 'dark';

    let isDark = resolveIsDark();

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let dots = createDotField(width, height);

    const shockwaves: Shockwave[] = [];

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

      const desiredCount = width >= 768 ? 190 : 60;
      if (Math.abs(dots.length - desiredCount) > 10) {
        dots = createDotField(width, height);
      } else {
        for (const dot of dots) {
          const anchor = computeOrbitAnchor(dot.angle, dot.orbitT, width, height);
          dot.homeX = anchor.homeX;
          dot.homeY = anchor.homeY;
        }
      }
    };

    resize();

    const drawStaticFrame = () => {
      isDark = resolveIsDark();
      ctx.clearRect(0, 0, width, height);
      for (const p of dots) {
        ctx.save();
        ctx.globalAlpha = (isDark ? p.darkAlpha : p.lightAlpha) * (pausedRef.current ? 0.55 : 1);
        ctx.fillStyle = isDark ? p.darkColor : p.lightColor;
        ctx.beginPath();
        ctx.arc(p.homeX, p.homeY, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pausedRef.current || document.hidden || prefersReducedMotion) return;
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
      shockwaves.push({ x: cx, y: cy, start: performance.now() });

      // Radial blast impulse within 400px: velocity += (1 - dist / 400) * 16
      for (const p of dots) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.5 && dist < BLAST_RADIUS) {
          const impulse = (1 - dist / BLAST_RADIUS) * BLAST_IMPULSE;
          p.vx += (dx / dist) * impulse;
          p.vy += (dy / dist) * impulse;
        }
      }
    };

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
      const grad = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
      if (isDark) {
        grad.addColorStop(0, '#38BDF8');
        grad.addColorStop(1, '#FBBF24');
      } else {
        grad.addColorStop(0, '#2563EB');
        grad.addColorStop(1, '#F59E0B');
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = grad;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      if (pausedRef.current || document.hidden || prefersReducedMotion) {
        isRunning = false;
        drawStaticFrame();
        return;
      }

      const nowSec = now * 0.001;
      isDark = resolveIsDark();
      ctx.clearRect(0, 0, width, height);

      // Track smoothed cursor + instantaneous velocity
      if (pointerActive) {
        const prevMx = smoothMx;
        const prevMy = smoothMy;
        smoothMx += (targetMx - smoothMx) * 0.34;
        smoothMy += (targetMy - smoothMy) * 0.34;
        mvx = Math.max(-36, Math.min(36, targetMx - prevMx));
        mvy = Math.max(-36, Math.min(36, targetMy - prevMy));
      } else {
        mvx *= 0.84;
        mvy *= 0.84;
      }

      // Draw massive viewport-scale shockwaves (510px primary 650ms + 320px echo +75ms)
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        const elapsed = now - sw.start;

        if (elapsed <= PRIMARY_RING_MS) {
          const t1 = elapsed / PRIMARY_RING_MS;
          const r1 = easeOutCubic(t1) * PRIMARY_RING_MAX_R;
          const a1 = (1 - easeOutCubic(t1)) * 0.55;
          drawRing(sw.x, sw.y, r1, a1, Math.max(0.8, 2.2 - t1 * 1.2));
        }

        const echoElapsed = elapsed - ECHO_RING_DELAY_MS;
        if (echoElapsed > 0 && echoElapsed <= ECHO_RING_MS) {
          const t2 = echoElapsed / ECHO_RING_MS;
          const r2 = easeOutCubic(t2) * ECHO_RING_MAX_R;
          const a2 = (1 - easeOutCubic(t2)) * 0.38;
          drawRing(sw.x, sw.y, r2, a2, Math.max(0.6, 1.5 - t2 * 0.8));
        }

        if (elapsed > ECHO_RING_DELAY_MS + ECHO_RING_MS) {
          shockwaves.splice(i, 1);
        }
      }

      // Update & draw 100% micro point-dots
      for (const p of dots) {
        const targetX =
          p.homeX + Math.sin(nowSec * p.wobbleFreqX + p.wobblePhaseX) * p.wobbleAmp;
        const targetY =
          p.homeY + Math.cos(nowSec * p.wobbleFreqY + p.wobblePhaseY) * p.wobbleAmp;

        // Critically damped Hooke's spring back to orbit anchor
        p.vx += (targetX - p.x) * SPRING_K;
        p.vy += (targetY - p.y) * SPRING_K;

        // Antigravity pointer proximity: inverse-quadratic repulsion + 0.08 * cursorVelocity fluid wake
        if (pointerActive) {
          const dx = p.x - smoothMx;
          const dy = p.y - smoothMy;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.5 && dist < MOUSE_RADIUS) {
            const norm = 1 - dist / MOUSE_RADIUS;
            const nx = dx / dist;
            const ny = dy / dist;

            // Inverse-quadratic-inspired smooth push + subtle tangential swirl + velocity wake
            const repel = norm * norm * 2.1;
            p.vx += nx * repel + mvx * norm * FLUID_WAKE_FACTOR;
            p.vy += ny * repel + mvy * norm * FLUID_WAKE_FACTOR;
          }
        }

        p.vx *= DAMPING;
        p.vy *= DAMPING;
        p.x += p.vx;
        p.y += p.vy;

        ctx.save();
        ctx.globalAlpha = isDark ? p.darkAlpha : p.lightAlpha;
        ctx.fillStyle = isDark ? p.darkColor : p.lightColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (prefersReducedMotion || pausedRef.current || document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        isRunning = false;
        drawStaticFrame();
        return;
      }
      if (!isRunning) {
        isRunning = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const themeObserver = new MutationObserver(() => {
      isDark = resolveIsDark();
      if (!isRunning) drawStaticFrame();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const onMotionChange = () => {
      prefersReducedMotion = Boolean(motionQuery?.matches);
      ensureLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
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
    motionQuery?.addEventListener('change', onMotionChange);

    ensureLoop();

    return () => {
      themeObserver.disconnect();
      motionQuery?.removeEventListener('change', onMotionChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paused, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
    />
  );
}
