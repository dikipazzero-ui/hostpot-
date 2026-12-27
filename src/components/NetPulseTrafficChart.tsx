import React, { useEffect, useRef } from 'react';
import { TransformerFaction } from './TransformerIcons';

interface NetPulseTrafficChartProps {
  labels: string[];
  downData: number[];
  upData: number[];
  faction: TransformerFaction;
  maxDataPoints?: number;
}

export const NetPulseTrafficChart: React.FC<NetPulseTrafficChartProps> = ({
  labels,
  downData,
  upData,
  faction,
  maxDataPoints = 26,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const draw = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = rect.width;
      const height = rect.height;

      const downStroke = faction === 'decepticon' ? '#e879f9' : '#00e5ff';
      const downTop = faction === 'decepticon' ? 'rgba(232, 121, 249, 0.34)' : 'rgba(0, 229, 255, 0.34)';
      const upStroke = faction === 'decepticon' ? '#38bdf8' : '#f59e0b';
      const upTop = faction === 'decepticon' ? 'rgba(56, 189, 248, 0.25)' : 'rgba(245, 158, 11, 0.26)';
      const gridColor = faction === 'decepticon' ? 'rgba(168, 85, 247, 0.16)' : 'rgba(0, 229, 255, 0.12)';

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const padLeft = 48;
      const padRight = 18;
      const padTop = 20;
      const padBottom = 26;
      const plotW = width - padLeft - padRight;
      const plotH = height - padTop - padBottom;

      const maxVal = Math.max(40, ...downData, ...upData) * 1.15;

      // Grid Horizontal & Partikel Titik Grid
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      const gridSteps = 4;
      for (let i = 0; i <= gridSteps; i++) {
        const y = padTop + (plotH / gridSteps) * i;
        const val = Math.round(maxVal * (1 - i / gridSteps));
        ctx.beginPath();
        ctx.setLineDash([4, 6]);
        ctx.moveTo(padLeft, y);
        ctx.lineTo(width - padRight, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText(`${val}M`, padLeft - 8, y);
      }

      // Label X (Waktu)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const stepX = plotW / Math.max(1, maxDataPoints - 1);
      for (let i = 0; i < labels.length; i += 5) {
        const x = padLeft + i * stepX;
        ctx.fillText(labels[i], x, height - padBottom + 8);
      }

      const drawDiamondNode = (x: number, y: number, r: number, color: string) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.restore();
      };

      const drawSmoothSeries = (
        dataArr: number[],
        strokeColor: string,
        fillTop: string,
        fillBottom: string
      ) => {
        if (dataArr.length < 2) return;
        const points = dataArr.map((v, idx) => ({
          x: padLeft + idx * stepX,
          y: padTop + plotH - (v / maxVal) * plotH,
        }));

        const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
        grad.addColorStop(0, fillTop);
        grad.addColorStop(1, fillBottom);

        ctx.beginPath();
        ctx.moveTo(points[0].x, padTop + plotH);
        ctx.lineTo(points[0].x, points[0].y);

        for (let i = 0; i < points.length - 1; i++) {
          const xc = (points[i].x + points[i + 1].x) / 2;
          const yc = (points[i].y + points[i + 1].y) / 2;
          ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }
        const last = points[points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.lineTo(last.x, padTop + plotH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 0; i < points.length - 1; i++) {
          const xc = (points[i].x + points[i + 1].x) / 2;
          const yc = (points[i].y + points[i + 1].y) / 2;
          ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }
        ctx.lineTo(last.x, last.y);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = strokeColor;
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.restore();

        // Particle trail diamond nodes along the line
        for (let i = 0; i < points.length; i += 4) {
          drawDiamondNode(points[i].x, points[i].y, 2.4, strokeColor);
        }
        drawDiamondNode(last.x, last.y, 4.8, strokeColor);
      };

      drawSmoothSeries(downData, downStroke, downTop, 'rgba(0, 0, 0, 0)');
      drawSmoothSeries(upData, upStroke, upTop, 'rgba(0, 0, 0, 0)');

      ctx.restore();
    };

    draw();

    const observer = new ResizeObserver(draw);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    window.addEventListener('resize', draw);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', draw);
    };
  }, [labels, downData, upData, faction, maxDataPoints]);

  return (
    <div
      ref={containerRef}
      className="tf-panel-sm relative w-full h-52 sm:h-64 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
