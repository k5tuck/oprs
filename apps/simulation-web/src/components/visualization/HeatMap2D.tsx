'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { formatEnergyDensity } from '@/lib/utils';

interface HeatMap2DProps {
  experimentId: string | null;
  width?: number;
  height?: number;
  resolution?: number;
  axis?: 'x' | 'y' | 'z';
  slicePosition?: number;
}

interface SliceData {
  values: number[][];
  min: number;
  max: number;
  xLabel: string;
  yLabel: string;
}

export function HeatMap2D({
  experimentId,
  width = 500,
  height = 500,
  resolution = 64,
  axis = 'z',
  slicePosition = 0.5,
}: HeatMap2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredValue, setHoveredValue] = useState<{
    x: number;
    y: number;
    value: number;
  } | null>(null);
  const [currentAxis, setCurrentAxis] = useState(axis);
  const [currentSlice, setCurrentSlice] = useState(slicePosition);

  // Generate slice data based on current parameters
  const sliceData = useMemo<SliceData>(() => {
    const values: number[][] = [];
    let min = Infinity;
    let max = -Infinity;

    for (let j = 0; j < resolution; j++) {
      const row: number[] = [];
      for (let i = 0; i < resolution; i++) {
        // Normalized coordinates [-1, 1]
        const u = (i / (resolution - 1)) * 2 - 1;
        const v = (j / (resolution - 1)) * 2 - 1;
        const w = currentSlice * 2 - 1;

        let x: number, y: number, z: number;
        switch (currentAxis) {
          case 'x':
            x = w; y = u; z = v;
            break;
          case 'y':
            x = u; y = w; z = v;
            break;
          case 'z':
          default:
            x = u; y = v; z = w;
        }

        // Calculate Casimir-like vacuum energy density
        const radial = Math.sqrt(x * x + y * y);
        const zDistance = Math.abs(z);

        let value = 0;
        if (zDistance < 0.3 && radial < 0.8) {
          // Casimir suppression region
          value = -1 / Math.pow(Math.max(zDistance, 0.05), 4) * 0.001;
        } else {
          // Ambient region with slight gradient
          value = 0.05 * Math.exp(-radial * 1.5);
        }

        row.push(value);
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      values.push(row);
    }

    const labels: Record<string, { x: string; y: string }> = {
      x: { x: 'Y', y: 'Z' },
      y: { x: 'X', y: 'Z' },
      z: { x: 'X', y: 'Y' },
    };

    return {
      values,
      min,
      max,
      xLabel: labels[currentAxis].x,
      yLabel: labels[currentAxis].y,
    };
  }, [resolution, currentAxis, currentSlice, experimentId]);

  // Render heat map
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { values, min, max } = sliceData;
    const range = max - min;
    const cellWidth = width / resolution;
    const cellHeight = height / resolution;

    // Clear canvas
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);

    // Draw heat map cells
    for (let j = 0; j < resolution; j++) {
      for (let i = 0; i < resolution; i++) {
        const value = values[j][i];
        const normalized = range !== 0 ? (value - min) / range : 0.5;

        // Diverging colormap: blue -> white -> red
        let r: number, g: number, b: number;
        if (normalized < 0.5) {
          // Blue to white
          const t = normalized * 2;
          r = Math.round(t * 255);
          g = Math.round(t * 255);
          b = 255;
        } else {
          // White to red
          const t = (normalized - 0.5) * 2;
          r = 255;
          g = Math.round((1 - t) * 255);
          b = Math.round((1 - t) * 255);
        }

        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(
          i * cellWidth,
          (resolution - 1 - j) * cellHeight, // Flip Y axis
          cellWidth + 0.5,
          cellHeight + 0.5
        );
      }
    }

    // Draw grid lines (sparse)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    const gridStep = resolution / 8;
    for (let i = 0; i <= 8; i++) {
      const pos = (i * gridStep / resolution) * width;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(width, pos);
      ctx.stroke();
    }

    // Draw axis labels
    ctx.fillStyle = 'white';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(sliceData.xLabel, width / 2, height - 5);
    ctx.save();
    ctx.translate(12, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(sliceData.yLabel, 0, 0);
    ctx.restore();

  }, [sliceData, width, height, resolution]);

  // Handle mouse move for hover info
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const i = Math.floor((x / width) * resolution);
    const j = resolution - 1 - Math.floor((y / height) * resolution);

    if (i >= 0 && i < resolution && j >= 0 && j < resolution) {
      setHoveredValue({
        x: (i / (resolution - 1)) * 2 - 1,
        y: (j / (resolution - 1)) * 2 - 1,
        value: sliceData.values[j][i],
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Controls */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">Slice Axis:</label>
          <select
            value={currentAxis}
            onChange={(e) => setCurrentAxis(e.target.value as 'x' | 'y' | 'z')}
            className="rounded border bg-background px-2 py-1 text-sm"
          >
            <option value="x">X (YZ plane)</option>
            <option value="y">Y (XZ plane)</option>
            <option value="z">Z (XY plane)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">Position:</label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={currentSlice}
            onChange={(e) => setCurrentSlice(parseFloat(e.target.value))}
            className="w-24"
          />
          <span className="text-sm text-muted-foreground w-12">
            {((currentSlice * 2 - 1)).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Canvas */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredValue(null)}
          className="rounded border cursor-crosshair"
        />

        {/* Hover tooltip */}
        {hoveredValue && (
          <div className="absolute top-2 right-2 rounded bg-black/80 p-2 text-xs text-white">
            <div>
              {sliceData.xLabel}: {hoveredValue.x.toFixed(3)}
            </div>
            <div>
              {sliceData.yLabel}: {hoveredValue.y.toFixed(3)}
            </div>
            <div className="mt-1 border-t border-white/20 pt-1">
              Energy: {formatEnergyDensity(hoveredValue.value)}
            </div>
          </div>
        )}
      </div>

      {/* Colorbar */}
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <div
            className="h-4 rounded"
            style={{
              background: 'linear-gradient(to right, blue, white, red)',
            }}
          />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{formatEnergyDensity(sliceData.min)}</span>
            <span>0</span>
            <span>{formatEnergyDensity(sliceData.max)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
