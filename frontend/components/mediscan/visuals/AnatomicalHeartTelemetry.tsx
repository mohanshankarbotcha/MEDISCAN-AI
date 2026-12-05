'use client';

import React, { useEffect, useMemo, useRef } from 'react';

interface AnatomicalHeartTelemetryProps {
  riskScore: number;
  riskLevel?: string;
  isVisible: boolean;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Edge {
  a: number;
  b: number;
}

interface HeartMesh {
  vertices: Vec3[];
  edges: Edge[];
}

function buildAnatomicalHeartMesh(): HeartMesh {
  const vertices: Vec3[] = [];
  const edgeSet = new Set<string>();
  const edges: Edge[] = [];

  const addVertex = (x: number, y: number, z: number): number => {
    vertices.push({ x, y, z });
    return vertices.length - 1;
  };

  const addEdge = (i: number, j: number) => {
    if (i === j) return;
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push({ a: i, b: j });
    }
  };

  const addTriangle = (a: number, b: number, c: number) => {
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  };

  const ringConfigs = [
    { y: -0.36, cx: -0.02, cz: -0.02, rx: 0.42, rz: 0.32, tiltX: -0.05 },
    { y: -0.14, cx: 0.01, cz: 0.02, rx: 0.54, rz: 0.40, tiltX: 0.04 },
    { y: 0.12, cx: 0.03, cz: 0.04, rx: 0.56, rz: 0.42, tiltX: 0.06 },
    { y: 0.38, cx: 0.09, cz: 0.03, rx: 0.44, rz: 0.34, tiltX: 0.04 },
    { y: 0.62, cx: 0.18, cz: 0.02, rx: 0.25, rz: 0.20, tiltX: 0.02 },
  ];

  const radialCount = 12;
  const rings: number[][] = [];

  for (let rIdx = 0; rIdx < ringConfigs.length; rIdx++) {
    const cfg = ringConfigs[rIdx];
    const ring: number[] = [];
    for (let s = 0; s < radialCount; s++) {
      const angle = (s / radialCount) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const leftBulge = cos > 0 ? 1.14 : 0.9;
      const sulcusPinch =
        rIdx >= 1 && rIdx <= 3 && Math.abs(angle - Math.PI * 0.58) < 0.42 ? 0.88 : 1.0;

      const x = cfg.cx + cos * cfg.rx * leftBulge * sulcusPinch;
      const z = cfg.cz + sin * cfg.rz * sulcusPinch;
      const y = cfg.y + cos * cfg.tiltX + (rIdx === 0 && Math.abs(cos) < 0.35 ? 0.04 : 0);

      ring.push(addVertex(x, y, z));
    }
    rings.push(ring);
  }

  for (let r = 0; r < rings.length - 1; r++) {
    const curr = rings[r];
    const next = rings[r + 1];
    for (let s = 0; s < radialCount; s++) {
      const sNext = (s + 1) % radialCount;
      addTriangle(curr[s], next[s], next[sNext]);
      addTriangle(curr[s], next[sNext], curr[sNext]);
    }
  }

  const apexIdx = addVertex(0.25, 0.84, 0.01);
  const bottomRing = rings[rings.length - 1];
  for (let s = 0; s < radialCount; s++) {
    addTriangle(bottomRing[s], apexIdx, bottomRing[(s + 1) % radialCount]);
  }

  const topCenterIdx = addVertex(-0.02, -0.44, -0.02);
  const topRing = rings[0];
  for (let s = 0; s < radialCount; s++) {
    addTriangle(topCenterIdx, topRing[s], topRing[(s + 1) % radialCount]);
  }

  const addVesselTube = (
    centers: { x: number; y: number; z: number; r: number }[],
    sides = 6
  ) => {
    const vesselRings: number[][] = [];
    for (let c = 0; c < centers.length; c++) {
      const p = centers[c];
      const next = centers[Math.min(c + 1, centers.length - 1)];
      const prev = centers[Math.max(c - 1, 0)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, ty, tz) || 1;
      const nx = tx / len;
      const ny = ty / len;
      const nz = tz / len;

      const upX = Math.abs(ny) < 0.9 ? 0 : 1;
      const upY = Math.abs(ny) < 0.9 ? 1 : 0;

      let bx = -nz * upY;
      let by = nz * upX;
      let bz = nx * upY - ny * upX;
      const bLen = Math.hypot(bx, by, bz) || 1;
      bx /= bLen;
      by /= bLen;
      bz /= bLen;

      const cx = ny * bz - nz * by;
      const cy = nz * bx - nx * bz;
      const cz = nx * by - ny * bx;

      const ring: number[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const ca = Math.cos(a) * p.r;
        const sa = Math.sin(a) * p.r;
        ring.push(
          addVertex(p.x + bx * ca + cx * sa, p.y + by * ca + cy * sa, p.z + bz * ca + cz * sa)
        );
      }
      vesselRings.push(ring);
    }

    for (let c = 0; c < vesselRings.length - 1; c++) {
      const curr = vesselRings[c];
      const nxt = vesselRings[c + 1];
      for (let s = 0; s < sides; s++) {
        const sNext = (s + 1) % sides;
        addTriangle(curr[s], nxt[s], nxt[sNext]);
        addTriangle(curr[s], nxt[sNext], curr[sNext]);
      }
    }

    const lastRing = vesselRings[vesselRings.length - 1];
    const lastCenter = centers[centers.length - 1];
    const capIdx = addVertex(lastCenter.x, lastCenter.y, lastCenter.z);
    for (let s = 0; s < sides; s++) {
      addTriangle(lastRing[s], capIdx, lastRing[(s + 1) % sides]);
    }
  };

  addVesselTube(
    [
      { x: 0.02, y: -0.34, z: 0.02, r: 0.13 },
      { x: 0.06, y: -0.56, z: 0.04, r: 0.12 },
      { x: 0.0, y: -0.76, z: 0.0, r: 0.115 },
      { x: -0.14, y: -0.78, z: -0.06, r: 0.11 },
      { x: -0.22, y: -0.62, z: -0.12, r: 0.10 },
    ],
    6
  );

  addVesselTube(
    [
      { x: -0.02, y: -0.75, z: -0.01, r: 0.045 },
      { x: -0.05, y: -0.94, z: -0.01, r: 0.036 },
    ],
    5
  );
  addVesselTube(
    [
      { x: 0.06, y: -0.73, z: 0.01, r: 0.04 },
      { x: 0.08, y: -0.92, z: 0.01, r: 0.032 },
    ],
    5
  );
  addVesselTube(
    [
      { x: -0.12, y: -0.75, z: -0.05, r: 0.04 },
      { x: -0.16, y: -0.91, z: -0.06, r: 0.03 },
    ],
    5
  );

  addVesselTube(
    [
      { x: -0.27, y: -0.28, z: -0.03, r: 0.105 },
      { x: -0.31, y: -0.52, z: -0.04, r: 0.095 },
      { x: -0.33, y: -0.74, z: -0.05, r: 0.088 },
    ],
    6
  );

  addVesselTube(
    [
      { x: 0.12, y: -0.26, z: 0.15, r: 0.105 },
      { x: 0.16, y: -0.45, z: 0.14, r: 0.095 },
      { x: 0.28, y: -0.56, z: 0.06, r: 0.082 },
    ],
    6
  );

  return { vertices, edges };
}

function evalEcgSample(u: number): number {
  const gaussian = (center: number, width: number, amp: number) => {
    const d = (u - center) / width;
    return amp * Math.exp(-0.5 * d * d);
  };

  return (
    gaussian(0.11, 0.025, 0.16) +
    gaussian(0.19, 0.009, -0.18) +
    gaussian(0.22, 0.011, 1.0) +
    gaussian(0.25, 0.011, -0.28) +
    gaussian(0.39, 0.036, 0.28)
  );
}

function evalLubDubScale(u: number): number {
  const lub = Math.exp(-0.5 * Math.pow((u - 0.23) / 0.042, 2));
  const dub = 0.62 * Math.exp(-0.5 * Math.pow((u - 0.37) / 0.048, 2));
  return Math.min(1, lub + dub);
}

const LOGICAL_SIZE = 680;

export function AnatomicalHeartTelemetry({
  riskScore,
  riskLevel,
  isVisible,
}: AnatomicalHeartTelemetryProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mesh = useMemo(() => buildAnatomicalHeartMesh(), []);

  const telemetryParams = useMemo(() => {
    const score = Math.max(0, Math.min(100, riskScore || 0));
    const levelLower = (riskLevel || '').toLowerCase();

    if (score >= 70 || levelLower === 'high' || levelLower === 'critical') {
      return {
        bpm: 112,
        maxExpansion: 0.11,
        inkAlpha: 0.42,
        meshLineWidth: 1.55,
        accentRgb: '185, 28, 28',
        accentAlpha: 0.42,
        nodeRgb: '153, 27, 27',
        nodeAlpha: 0.65,
        nodeRadius: 2.8,
        ecgAlpha: 0.58,
        ecgLineWidth: 1.8,
        shadowRgb: '185, 28, 28',
        roseGlow: true,
      };
    }
    if (score >= 35 || levelLower === 'medium') {
      return {
        bpm: 84,
        maxExpansion: 0.075,
        inkAlpha: 0.38,
        meshLineWidth: 1.45,
        accentRgb: '180, 83, 9',
        accentAlpha: 0.34,
        nodeRgb: '12, 10, 9',
        nodeAlpha: 0.55,
        nodeRadius: 2.6,
        ecgAlpha: 0.50,
        ecgLineWidth: 1.7,
        shadowRgb: '12, 10, 9',
        roseGlow: false,
      };
    }
    return {
      bpm: 64,
      maxExpansion: 0.045,
      inkAlpha: 0.34,
      meshLineWidth: 1.35,
      accentRgb: '21, 128, 61',
      accentAlpha: 0.28,
      nodeRgb: '12, 10, 9',
      nodeAlpha: 0.50,
      nodeRadius: 2.4,
      ecgAlpha: 0.45,
      ecgLineWidth: 1.6,
      shadowRgb: '12, 10, 9',
      roseGlow: false,
    };
  }, [riskScore, riskLevel]);

  useEffect(() => {
    if (!isVisible) return;

    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = LOGICAL_SIZE;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    canvas.width = size * dpr;
    canvas.height = size * dpr;

    // Pre-allocated projection typed arrays (zero per-frame allocations)
    const vCount = mesh.vertices.length;
    const projX = new Float32Array(vCount);
    const projY = new Float32Array(vCount);
    const projZ = new Float32Array(vCount);

    let targetYaw = -0.18;
    let currentYaw = -0.18;
    let targetPitch = 0.04;
    let currentPitch = 0.04;

    const handleMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const rightWeight = Math.max(0, Math.min(1, (e.clientX - vw * 0.45) / (vw * 0.55)));
      const normX = (e.clientX / vw) * 2 - 1;
      const normY = (e.clientY / vh) * 2 - 1;
      const maxRad = (12 * Math.PI) / 180;
      targetYaw = -0.18 + normX * maxRad * (0.4 + 0.6 * rightWeight);
      targetPitch = 0.04 + normY * ((4 * Math.PI) / 180);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    let inView = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && !reducedMotion && rafId === null) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(wrapper);

    let rafId: number | null = null;
    let cyclePhase = 0;
    let ecgScroll = 0;
    let lastTime = performance.now();

    const cx = size * 0.52;
    const cy = size * 0.52;
    const ecgBaselineY = cy + 32;

    const traceGrad = ctx.createLinearGradient(0, ecgBaselineY, size, ecgBaselineY);
    traceGrad.addColorStop(0, `rgba(${telemetryParams.accentRgb}, 0)`);
    traceGrad.addColorStop(0.14, `rgba(${telemetryParams.accentRgb}, ${telemetryParams.ecgAlpha * 0.85})`);
    traceGrad.addColorStop(0.5, `rgba(${telemetryParams.accentRgb}, ${telemetryParams.ecgAlpha})`);
    traceGrad.addColorStop(0.86, `rgba(${telemetryParams.accentRgb}, ${telemetryParams.ecgAlpha * 0.85})`);
    traceGrad.addColorStop(1, `rgba(${telemetryParams.accentRgb}, 0)`);

    const drawScene = (scrollOffset: number, beatImpulse: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      if (telemetryParams.roseGlow) {
        const haloR = 230 + beatImpulse * 30;
        const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, haloR);
        grad.addColorStop(0, `rgba(232, 184, 196, ${0.22 + beatImpulse * 0.14})`);
        grad.addColorStop(0.65, `rgba(185, 28, 28, ${0.08 + beatImpulse * 0.06})`);
        grad.addColorStop(1, 'rgba(245, 245, 245, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1. Horizontal P-QRS-T ECG Trace (single path, 4px step)
      const ecgAmp = 58 + beatImpulse * 12;
      ctx.strokeStyle = traceGrad;
      ctx.lineWidth = telemetryParams.ecgLineWidth;
      ctx.beginPath();
      const cyclesVisible = 2.1;
      for (let px = 0; px <= size; px += 4) {
        const rawPhase = ((px / size) * cyclesVisible - scrollOffset) % 1;
        const sampleU = rawPhase < 0 ? rawPhase + 1 : rawPhase;
        const py = ecgBaselineY - evalEcgSample(sampleU) * ecgAmp;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 2. Project 3D Vertices into pre-allocated TypedArrays
      const baseScale = 236 * (1 + beatImpulse * telemetryParams.maxExpansion);
      const cosY = Math.cos(currentYaw);
      const sinY = Math.sin(currentYaw);
      const cosX = Math.cos(currentPitch);
      const sinX = Math.sin(currentPitch);
      const focal = 4.2;

      for (let i = 0; i < vCount; i++) {
        const v = mesh.vertices[i];
        const rx = v.x * cosY + v.z * sinY;
        const rz1 = -v.x * sinY + v.z * cosY;
        const ry = v.y * cosX - rz1 * sinX;
        const rz = v.y * sinX + rz1 * cosX;
        const persp = (focal / (focal - rz)) * baseScale;
        projX[i] = cx + rx * persp;
        projY[i] = cy + ry * persp;
        projZ[i] = rz;
      }

      // 3. Batched 3D Soft Shadow Pass (replaces 250+ expensive shadowBlur calls)
      ctx.lineCap = 'round';
      ctx.lineWidth = telemetryParams.meshLineWidth + 1.8;
      ctx.strokeStyle = `rgba(${telemetryParams.shadowRgb}, 0.08)`;
      ctx.beginPath();
      for (let i = 0; i < mesh.edges.length; i++) {
        const e = mesh.edges[i];
        if ((projZ[e.a] + projZ[e.b]) * 0.5 > 0) {
          ctx.moveTo(projX[e.a], projY[e.a] + 5);
          ctx.lineTo(projX[e.b], projY[e.b] + 5);
        }
      }
      ctx.stroke();

      // 4. Batched Back-Facing Wireframe Edges (#0c0a09)
      ctx.lineWidth = telemetryParams.meshLineWidth;
      ctx.strokeStyle = `rgba(12, 10, 9, ${telemetryParams.inkAlpha * 0.85})`;
      ctx.beginPath();
      for (let i = 0; i < mesh.edges.length; i++) {
        const e = mesh.edges[i];
        if ((projZ[e.a] + projZ[e.b]) * 0.5 <= 0.02) {
          ctx.moveTo(projX[e.a], projY[e.a]);
          ctx.lineTo(projX[e.b], projY[e.b]);
        }
      }
      ctx.stroke();

      // 5. Batched Front-Facing Risk-Tinted Wireframe Edges
      const frontAccentAlpha = Math.min(0.55, telemetryParams.accentAlpha * (0.9 + beatImpulse * 0.25));
      ctx.strokeStyle = `rgba(${telemetryParams.accentRgb}, ${frontAccentAlpha})`;
      ctx.beginPath();
      for (let i = 0; i < mesh.edges.length; i++) {
        const e = mesh.edges[i];
        if ((projZ[e.a] + projZ[e.b]) * 0.5 > 0.02) {
          ctx.moveTo(projX[e.a], projY[e.a]);
          ctx.lineTo(projX[e.b], projY[e.b]);
        }
      }
      ctx.stroke();

      // 6. Batched Vertex Nodes
      ctx.fillStyle = `rgba(${telemetryParams.nodeRgb}, ${telemetryParams.nodeAlpha})`;
      ctx.beginPath();
      const nr = telemetryParams.nodeRadius;
      for (let i = 0; i < vCount; i++) {
        if (projZ[i] >= -0.25) {
          ctx.moveTo(projX[i] + nr, projY[i]);
          ctx.arc(projX[i], projY[i], nr, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    const tick = (now: number) => {
      if (!inView) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const beatsPerSec = telemetryParams.bpm / 60;
      cyclePhase = (cyclePhase + dt * beatsPerSec) % 1;
      ecgScroll = (ecgScroll + dt * beatsPerSec) % 1;

      const tiltLerp = 1 - Math.pow(0.01, dt);
      currentYaw += (targetYaw - currentYaw) * tiltLerp;
      currentPitch += (targetPitch - currentPitch) * tiltLerp;

      drawScene(ecgScroll, evalLubDubScale(cyclePhase));

      rafId = requestAnimationFrame(tick);
    };

    if (reducedMotion) {
      drawScene(0.15, 0.35);
    } else {
      rafId = requestAnimationFrame(renderStart => {
        lastTime = renderStart;
        tick(renderStart);
      });
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [isVisible, mesh, telemetryParams]);

  if (!isVisible) return null;

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-x-clip"
    >
      <div className="sticky top-[12vh] ml-auto mr-[-40px] flex h-[420px] w-[420px] items-center justify-center md:h-[560px] md:w-[560px] xl:mr-[1%] xl:h-[680px] xl:w-[680px]">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </div>
  );
}
