'use client';

import React, { useEffect, useRef } from 'react';

interface BokehParticle {
  t: number;
  offsetPerp: number;
  zOffset: number;
  radius: number;
  spriteIdx: number;
  driftPhase: number;
  driftSpeed: number;
}

const NUM_RUNGS = 32;
const INTERACTION_RADIUS = 240;
const BASE_ROTATION_SPEED = 0.72; // radians per second (matches ~0.012/frame @ 60fps)
const FOCAL_LENGTH = 720;

export function DnaHelixBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let rectLeft = 0;
    let rectTop = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const updateBounds = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      rectLeft = rect.left;
      rectTop = rect.top;
    };

    const resize = () => {
      if (!container || !canvas) return;
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      updateBounds();
    };
    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    window.addEventListener('scroll', updateBounds, { passive: true });

    let mouseX = -9999;
    let mouseY = -9999;
    let mouseActive = false;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      mouseActive = true;
    };

    const handleMouseLeave = () => {
      mouseActive = false;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    // Pre-allocated typed buffers (zero GC per frame)
    const radiusBoost = new Float32Array(NUM_RUNGS);
    const phaseBoost = new Float32Array(NUM_RUNGS);
    const proximityGlow = new Float32Array(NUM_RUNGS);
    const repelX = new Float32Array(NUM_RUNGS);
    const repelY = new Float32Array(NUM_RUNGS);

    const axArr = new Float32Array(NUM_RUNGS);
    const ayArr = new Float32Array(NUM_RUNGS);
    const azArr = new Float32Array(NUM_RUNGS);
    const aGlowArr = new Float32Array(NUM_RUNGS);

    const bxArr = new Float32Array(NUM_RUNGS);
    const byArr = new Float32Array(NUM_RUNGS);
    const bzArr = new Float32Array(NUM_RUNGS);
    const bGlowArr = new Float32Array(NUM_RUNGS);

    // Pre-rendered offscreen bokeh sprites (avoids per-frame shadowBlur/gradient work)
    const bokehConfigs = [
      { rgb: '110, 158, 204', alpha: 0.35 },
      { rgb: '98, 178, 154', alpha: 0.32 },
      { rgb: '110, 158, 204', alpha: 0.42 },
      { rgb: '98, 178, 154', alpha: 0.29 },
    ];
    const bokehSprites = bokehConfigs.map((cfg) => {
      const spriteSize = 48;
      const off = document.createElement('canvas');
      off.width = spriteSize;
      off.height = spriteSize;
      const octx = off.getContext('2d');
      if (octx) {
        const half = spriteSize / 2;
        const grad = octx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, `rgba(${cfg.rgb}, ${cfg.alpha})`);
        grad.addColorStop(0.7, `rgba(${cfg.rgb}, ${cfg.alpha * 0.65})`);
        grad.addColorStop(1, `rgba(${cfg.rgb}, 0)`);
        octx.fillStyle = grad;
        octx.beginPath();
        octx.arc(half, half, half, 0, Math.PI * 2);
        octx.fill();
      }
      return off;
    });

    const bokeh: BokehParticle[] = Array.from({ length: 24 }, (_, i) => {
      const seed = (i * 137.5) % 1;
      return {
        t: (i + 0.35) / 24,
        offsetPerp: (Math.sin(i * 2.4) * 0.5 + (seed - 0.5)) * 220,
        zOffset: Math.cos(i * 1.9) * 140,
        radius: 9 + ((i * 7) % 16),
        spriteIdx: i % bokehSprites.length,
        driftPhase: i * 0.9,
        driftSpeed: 0.25 + (i % 5) * 0.08,
      };
    });

    let globalPhase = 0.4;
    let rafId: number | null = null;
    let isVisible = true;
    let lastTime = performance.now();

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible && !reducedMotion && rafId === null) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(renderFrame);
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(container);

    const drawFrame = (dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const localMouseX = mouseX - rectLeft;
      const localMouseY = mouseY - rectTop;

      const startX = -0.1 * width;
      const startY = 0.95 * height;
      const endX = 1.1 * width;
      const endY = 0.05 * height;

      const dx = endX - startX;
      const dy = endY - startY;
      const axisLen = Math.hypot(dx, dy) || 1;
      const perpX = -dy / axisLen;
      const perpY = dx / axisLen;

      const baseRadius = Math.max(48, Math.min(82, width * 0.058));
      const cx = width * 0.5;
      const cy = height * 0.5;
      const lerpAlpha = 1 - Math.pow(0.02, dt); // smooth ~0.06/frame equivalent at any Hz

      for (let i = 0; i < NUM_RUNGS; i++) {
        const t = i / (NUM_RUNGS - 1);
        const ax = startX + dx * t;
        const ay = startY + dy * t;

        let targetRadius = 0;
        let targetPhaseOffset = 0;
        let targetGlow = 0;
        let targetRepelX = 0;
        let targetRepelY = 0;

        if (mouseActive) {
          const distX = ax - localMouseX;
          const distY = ay - localMouseY;
          const distSq = distX * distX + distY * distY;

          if (distSq < INTERACTION_RADIUS * INTERACTION_RADIUS) {
            const dist = Math.sqrt(distSq);
            const inv = 1 - dist / INTERACTION_RADIUS;
            const w = inv * inv;
            targetRadius = 18 * w;
            targetPhaseOffset = 0.77 * w;
            targetGlow = w;
            const norm = dist || 1;
            targetRepelX = (distX / norm) * 14 * w;
            targetRepelY = (distY / norm) * 14 * w;
          }
        }

        radiusBoost[i] += (targetRadius - radiusBoost[i]) * lerpAlpha;
        phaseBoost[i] += (targetPhaseOffset - phaseBoost[i]) * lerpAlpha;
        proximityGlow[i] += (targetGlow - proximityGlow[i]) * lerpAlpha;
        repelX[i] += (targetRepelX - repelX[i]) * lerpAlpha;
        repelY[i] += (targetRepelY - repelY[i]) * lerpAlpha;

        const r = baseRadius + radiusBoost[i];
        const theta = globalPhase + t * Math.PI * 4.4 + phaseBoost[i];
        const cosA = Math.cos(theta);
        const sinA = Math.sin(theta);

        // Strand A
        const za = sinA * r;
        const scaleA = FOCAL_LENGTH / (FOCAL_LENGTH - za);
        axArr[i] = cx + (ax + perpX * cosA * r + repelX[i] - cx) * scaleA;
        ayArr[i] = cy + (ay + perpY * cosA * r + repelY[i] - cy) * scaleA;
        azArr[i] = za;
        aGlowArr[i] = proximityGlow[i];

        // Strand B (offset by PI -> -cosA, -sinA)
        const zb = -za;
        const scaleB = FOCAL_LENGTH / (FOCAL_LENGTH - zb);
        bxArr[i] = cx + (ax - perpX * cosA * r + repelX[i] - cx) * scaleB;
        byArr[i] = cy + (ay - perpY * cosA * r + repelY[i] - cy) * scaleB;
        bzArr[i] = zb;
        bGlowArr[i] = proximityGlow[i];
      }

      // 1. Bokeh particles (single drawImage stamp per particle — ultra fast)
      for (let i = 0; i < bokeh.length; i++) {
        const p = bokeh[i];
        p.driftPhase += p.driftSpeed * dt;
        const bx =
          startX +
          dx * p.t +
          perpX * (p.offsetPerp + Math.sin(p.driftPhase) * 14);
        const by =
          startY +
          dy * p.t +
          perpY * (p.offsetPerp + Math.cos(p.driftPhase * 0.8) * 14);
        const scale = FOCAL_LENGTH / (FOCAL_LENGTH - p.zOffset);
        const px = cx + (bx - cx) * scale;
        const py = cy + (by - cy) * scale;
        const size = p.radius * 2 * scale;
        ctx.drawImage(bokehSprites[p.spriteIdx], px - size * 0.5, py - size * 0.5, size, size);
      }

      // 2. Back-facing segments & rungs (batched, no shadowBlur)
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(41, 37, 36, 0.25)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS - 1; i++) {
        if ((azArr[i] + azArr[i + 1]) * 0.5 <= 0) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(axArr[i + 1], ayArr[i + 1]);
        }
        if ((bzArr[i] + bzArr[i + 1]) * 0.5 <= 0) {
          ctx.moveTo(bxArr[i], byArr[i]);
          ctx.lineTo(bxArr[i + 1], byArr[i + 1]);
        }
      }
      ctx.stroke();

      // Back-facing base-pair rungs (slate-blue tint)
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(43, 91, 132, 0.28)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (azArr[i] + bzArr[i] <= 0 && aGlowArr[i] <= 0.15) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(bxArr[i], byArr[i]);
        }
      }
      ctx.stroke();

      // Back-facing endpoint nodes (batched)
      ctx.fillStyle = 'rgba(12, 10, 9, 0.34)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (azArr[i] <= 0) {
          ctx.moveTo(axArr[i] + 2, ayArr[i]);
          ctx.arc(axArr[i], ayArr[i], 2.0, 0, Math.PI * 2);
        }
        if (bzArr[i] <= 0) {
          ctx.moveTo(bxArr[i] + 2, byArr[i]);
          ctx.arc(bxArr[i], byArr[i], 2.0, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // 3. Soft 3D drop-shadow pass for front-facing strands (replaces expensive shadowBlur!)
      ctx.lineWidth = 5.0;
      ctx.strokeStyle = 'rgba(12, 10, 9, 0.08)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS - 1; i++) {
        if ((azArr[i] + azArr[i + 1]) * 0.5 > 0) {
          ctx.moveTo(axArr[i], ayArr[i] + 4);
          ctx.lineTo(axArr[i + 1], ayArr[i + 1] + 4);
        }
        if ((bzArr[i] + bzArr[i + 1]) * 0.5 > 0) {
          ctx.moveTo(bxArr[i], byArr[i] + 4);
          ctx.lineTo(bxArr[i + 1], byArr[i + 1] + 4);
        }
      }
      ctx.stroke();

      // 4. Front-facing rungs (base slate-blue vs cursor-active clinical teal)
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(30, 58, 95, 0.36)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (azArr[i] + bzArr[i] > 0 && aGlowArr[i] <= 0.15) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(bxArr[i], byArr[i]);
        }
      }
      ctx.stroke();

      // Cursor-highlighted rungs in deep clinical teal #0f766e
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.62)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (aGlowArr[i] > 0.15) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(bxArr[i], byArr[i]);
        }
      }
      ctx.stroke();

      // 5. Front-facing primary strand segments (#0c0a09 alpha 0.48, boosted to 0.72 near cursor)
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(12, 10, 9, 0.48)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS - 1; i++) {
        if ((azArr[i] + azArr[i + 1]) * 0.5 > 0 && aGlowArr[i] <= 0.2) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(axArr[i + 1], ayArr[i + 1]);
        }
        if ((bzArr[i] + bzArr[i + 1]) * 0.5 > 0 && bGlowArr[i] <= 0.2) {
          ctx.moveTo(bxArr[i], byArr[i]);
          ctx.lineTo(bxArr[i + 1], byArr[i + 1]);
        }
      }
      ctx.stroke();

      // Cursor-active front strand segments
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.68)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS - 1; i++) {
        if ((azArr[i] + azArr[i + 1]) * 0.5 > 0 && aGlowArr[i] > 0.2) {
          ctx.moveTo(axArr[i], ayArr[i]);
          ctx.lineTo(axArr[i + 1], ayArr[i + 1]);
        }
        if ((bzArr[i] + bzArr[i + 1]) * 0.5 > 0 && bGlowArr[i] > 0.2) {
          ctx.moveTo(bxArr[i], byArr[i]);
          ctx.lineTo(bxArr[i + 1], byArr[i + 1]);
        }
      }
      ctx.stroke();

      // 6. Front-facing endpoint nodes (batched)
      ctx.fillStyle = 'rgba(12, 10, 9, 0.55)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (azArr[i] > 0 && aGlowArr[i] <= 0.15) {
          ctx.moveTo(axArr[i] + 3.2, ayArr[i]);
          ctx.arc(axArr[i], ayArr[i], 3.2, 0, Math.PI * 2);
        }
        if (bzArr[i] > 0 && bGlowArr[i] <= 0.15) {
          ctx.moveTo(bxArr[i] + 3.2, byArr[i]);
          ctx.arc(bxArr[i], byArr[i], 3.2, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      ctx.fillStyle = 'rgba(15, 118, 110, 0.68)';
      ctx.beginPath();
      for (let i = 0; i < NUM_RUNGS; i++) {
        if (azArr[i] > 0 && aGlowArr[i] > 0.15) {
          ctx.moveTo(axArr[i] + 3.6, ayArr[i]);
          ctx.arc(axArr[i], ayArr[i], 3.6, 0, Math.PI * 2);
        }
        if (bzArr[i] > 0 && bGlowArr[i] > 0.15) {
          ctx.moveTo(bxArr[i] + 3.6, byArr[i]);
          ctx.arc(bxArr[i], byArr[i], 3.6, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    const renderFrame = (now: number) => {
      if (!isVisible) {
        rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      globalPhase += BASE_ROTATION_SPEED * dt;
      drawFrame(dt);
      rafId = requestAnimationFrame(renderFrame);
    };

    if (reducedMotion) {
      drawFrame(0.016);
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('scroll', updateBounds);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
