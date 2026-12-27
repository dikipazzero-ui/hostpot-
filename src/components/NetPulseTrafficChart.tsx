import React, { useEffect, useRef } from 'react';

interface NetPulseTrafficChartProps {
  labels: string[];
  downData: number[];
  upData: number[];
  maxDataPoints?: number;
}

export const NetPulseTrafficChart: React.FC<NetPulseTrafficChartProps> = ({
  labels,
  downData,
  upData,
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

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const padLeft = 46;
      const padRight = 16;
      const padTop = 18;
      const padBottom = 26;
      const plotW = width - padLeft - padRight;
      const plotH = height - padTop - padBottom;

      const maxVal = Math.max(40, ...downData, ...upData) * 1.15;

      // Grid Horizontal & Label Y (Mbps)
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#64748b';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      const gridSteps = 4;
      for (let i = 0; i <= gridSteps; i++) {
        const y = padTop + (plotH / gridSteps) * i;
        const val = Math.round(maxVal * (1 - i / gridSteps));
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(width - padRight, y);
        ctx.stroke();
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
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = strokeColor;
        ctx.fill();
      };

      drawSmoothSeries(downData, '#06b6d4', 'rgba(6, 182, 212, 0.32)', 'rgba(6, 182, 212, 0.0)');
      drawSmoothSeries(upData, '#10b981', 'rgba(16, 185, 129, 0.25)', 'rgba(16, 185, 129, 0.0)');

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
  }, [labels, downData, upData, maxDataPoints]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-52 sm:h-64 rounded-xl bg-slate-950/60 border border-slate-800/80 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
