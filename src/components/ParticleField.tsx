import React, { useEffect, useRef } from 'react';
import { TransformerFaction } from './TransformerIcons';

interface ParticleFieldProps {
  faction: TransformerFaction;
  enabled: boolean;
}

interface EnergyNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  shape: 'hex' | 'diamond' | 'spark';
  colorIdx: 0 | 1 | 2;
  alpha: number;
  rot: number;
  vrot: number;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const FACTION_PALETTES: Record<TransformerFaction, [string, string, string]> = {
  autobot: ['#00e5ff', '#ef4444', '#f59e0b'],
  decepticon: ['#a855f7', '#e879f9', '#38bdf8'],
};

/**
 * Mesin partikel Energon Cybertronian ringan (HTML5 Canvas) yang berjalan
 * di seluruh latar belakang aplikasi serta memicu percikan saat disentuh/diklik.
 */
export const ParticleField: React.FC<ParticleFieldProps> = ({ faction, enabled }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const factionRef = useRef<TransformerFaction>(faction);

  useEffect(() => {
    factionRef.current = faction;
  }, [faction]);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    const targetCount = Math.min(68, Math.max(28, Math.floor((width * height) / 22000)));
    const shapes: Array<'hex' | 'diamond' | 'spark'> = ['hex', 'diamond', 'spark', 'spark', 'diamond'];

    const nodes: EnergyNode[] = Array.from({ length: targetCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: -0.18 - Math.random() * 0.42,
      size: 1.8 + Math.random() * 3.8,
      shape: shapes[Math.floor(Math.random() * shapes.length)],
      colorIdx: (Math.floor(Math.random() * 3) as 0 | 1 | 2),
      alpha: 0.25 + Math.random() * 0.55,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.025,
    }));

    const bursts: BurstSpark[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (prefersReduced) return;
      const palette = FACTION_PALETTES[factionRef.current];
      for (let i = 0; i < 12; i++) {
        const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
        const speed = 1.1 + Math.random() * 2.8;
        bursts.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 24 + Math.random() * 20,
          size: 1.5 + Math.random() * 2.4,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
      if (bursts.length > 96) {
        bursts.splice(0, bursts.length - 96);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    const drawHex = (x: number, y: number, r: number, rot: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rot + (Math.PI / 3) * i;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const drawDiamond = (x: number, y: number, r: number, rot: number) => {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = rot + (Math.PI / 2) * i;
        const rad = i % 2 === 0 ? r * 1.35 : r * 0.72;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    let rafId = 0;
    const render = () => {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const palette = FACTION_PALETTES[factionRef.current];
      const linkDist = width < 640 ? 92 : 128;

      // Update nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          n.rot += n.vrot;

          if (pointer.active) {
            const dx = n.x - pointer.x;
            const dy = n.y - pointer.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 14000 && d2 > 4) {
              const force = (1 - Math.sqrt(d2) / 118) * 0.35;
              n.x += (dx / Math.sqrt(d2)) * force;
              n.y += (dy / Math.sqrt(d2)) * force;
            }
          }

          if (n.y < -12) {
            n.y = height + 12;
            n.x = Math.random() * width;
          }
          if (n.x < -12) n.x = width + 12;
          if (n.x > width + 12) n.x = -12;
        }
      }

      // Draw energy lattice lines
      ctx.lineWidth = 0.75;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const opacity = (1 - dist / linkDist) * 0.16;
            ctx.strokeStyle = palette[a.colorIdx];
            ctx.globalAlpha = opacity;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw particles (hex shards, diamond energon, sparks)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const color = palette[n.colorIdx];
        ctx.globalAlpha = n.alpha;
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;

        if (n.shape === 'hex') {
          drawHex(n.x, n.y, n.size, n.rot);
          ctx.stroke();
        } else if (n.shape === 'diamond') {
          drawDiamond(n.x, n.y, n.size, n.rot);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw tap/click burst sparks
      for (let i = bursts.length - 1; i >= 0; i--) {
        const s = bursts[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.94;
        s.vy *= 0.94;
        s.life += 1;

        const ratio = 1 - s.life / s.maxLife;
        if (ratio <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = ratio * 0.85;
        ctx.fillStyle = s.color;
        drawDiamond(s.x, s.y, s.size * ratio + 0.6, s.life * 0.18);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.restore();

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
};
