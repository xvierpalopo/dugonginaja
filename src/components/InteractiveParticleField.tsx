'use client';

import { useEffect, useRef } from 'react';

interface InteractiveParticleFieldProps {
  theme: 'light' | 'dark';
  paused?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  alpha: number;
  color: string;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export function InteractiveParticleField({ theme, paused = false }: InteractiveParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const palette =
      theme === 'dark'
        ? ['#B9E4E8', '#167D8D', '#5AB8C4']
        : ['#167D8D', '#0E5D6B', '#6AC2CB'];

    const count = prefersReduced ? 0 : width < 768 ? 22 : 46;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      baseRadius: 1.5 + Math.random() * 2.4,
      alpha: theme === 'dark' ? 0.22 + Math.random() * 0.35 : 0.16 + Math.random() * 0.26,
      color: palette[idx % palette.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const ripples: Ripple[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (prefersReduced || paused) return;
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 6,
        maxRadius: width < 768 ? 90 : 135,
        alpha: theme === 'dark' ? 0.35 : 0.28,
      });
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      if (paused || prefersReduced) {
        return;
      }

      tick += 0.015;

      // Update and draw particles with gentle swirl near pointer
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const maxDist = 150;
          if (distSq > 4 && distSq < maxDist * maxDist) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / maxDist) * 0.045;
            // Gentle tangential swirl + slight repulsion
            p.vx += (-dy / dist) * force * 0.7 + (dx / dist) * force * 0.35;
            p.vy += (dx / dist) * force * 0.7 + (dy / dist) * force * 0.35;
          }
        }

        // Clamp drift velocity and apply light water drag
        p.vx = p.vx * 0.988 + Math.sin(tick + p.phase) * 0.004;
        p.vy = p.vy * 0.988 + Math.cos(tick + p.phase) * 0.004;
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
        if (p.y < -12) p.y = height + 12;
        if (p.y > height + 12) p.y = -12;

        const r = p.baseRadius + Math.sin(tick * 1.4 + p.phase) * 0.45;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, r), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      }

      // Draw faint connection filaments on desktop only
      if (width >= 768) {
        ctx.lineWidth = 0.65;
        for (let i = 0; i < particles.length; i++) {
          for (let j = i + 1; j < particles.length; j++) {
            const a = particles[i];
            const b = particles[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 110 * 110) {
              const strength = 1 - Math.sqrt(distSq) / 110;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = theme === 'dark' ? '#B9E4E8' : '#167D8D';
              ctx.globalAlpha = strength * (theme === 'dark' ? 0.11 : 0.08);
              ctx.stroke();
            }
          }
        }
      }

      // Click water ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.radius += 2.6;
        rp.alpha *= 0.945;
        if (rp.radius >= rp.maxRadius || rp.alpha <= 0.01) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.strokeStyle = theme === 'dark' ? '#B9E4E8' : '#167D8D';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = rp.alpha;
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(renderFrame);
    };

    if (!paused && !prefersReduced) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerleave', handlePointerLeave);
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
