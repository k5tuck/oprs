'use client';

import { useRef, useEffect, useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { RotateCcw, Play, Pause, Maximize2, Settings2 } from 'lucide-react';

interface SpacetimeCurvatureProps {
  className?: string;
  mass?: number;
  gridSize?: number;
  autoRotate?: boolean;
  showControls?: boolean;
}

interface Point3D {
  x: number;
  y: number;
  z: number;
}

export function SpacetimeCurvature({
  className,
  mass: initialMass = 5,
  gridSize = 40,
  autoRotate: initialAutoRotate = true,
  showControls = true,
}: SpacetimeCurvatureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const [mass, setMass] = useState(initialMass);
  const [autoRotate, setAutoRotate] = useState(initialAutoRotate);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Camera state
  const cameraRef = useRef({
    rotationX: 0.5,
    rotationY: 0,
    rotationZ: 0,
    distance: 300,
    targetRotationX: 0.5,
    targetRotationY: 0,
  });

  // Mouse interaction
  const mouseRef = useRef({
    isDown: false,
    lastX: 0,
    lastY: 0,
  });

  // Calculate space-time warping at a point
  const calculateWarp = useCallback((x: number, y: number, massValue: number): number => {
    const distanceFromCenter = Math.sqrt(x * x + y * y);
    const schwarzschildRadius = massValue * 2;

    if (distanceFromCenter < schwarzschildRadius) {
      return -massValue * 15;
    }

    // Gravitational potential well
    const warp = -massValue * 30 / (distanceFromCenter + 5);
    return warp;
  }, []);

  // Project 3D point to 2D screen coordinates
  const project = useCallback((point: Point3D, camera: typeof cameraRef.current, width: number, height: number): { x: number; y: number; z: number } | null => {
    // Apply rotations
    let { x, y, z } = point;

    // Rotate around X axis
    const cosX = Math.cos(camera.rotationX);
    const sinX = Math.sin(camera.rotationX);
    const y1 = y * cosX - z * sinX;
    const z1 = y * sinX + z * cosX;
    y = y1;
    z = z1;

    // Rotate around Y axis
    const cosY = Math.cos(camera.rotationY);
    const sinY = Math.sin(camera.rotationY);
    const x1 = x * cosY + z * sinY;
    const z2 = -x * sinY + z * cosY;
    x = x1;
    z = z2;

    // Perspective projection
    const fov = 500;
    const scale = fov / (fov + z + camera.distance);

    if (scale <= 0) return null;

    return {
      x: x * scale + width / 2,
      y: y * scale + height / 2,
      z: z + camera.distance,
    };
  }, []);

  // Main render function
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const camera = cameraRef.current;

    // Smooth camera movement
    camera.rotationX += (camera.targetRotationX - camera.rotationX) * 0.1;
    camera.rotationY += (camera.targetRotationY - camera.rotationY) * 0.1;

    // Auto-rotate
    if (autoRotate) {
      camera.targetRotationY += 0.003;
    }

    // Clear canvas with gradient background
    const gradient = ctx.createRadialGradient(
      width / 2, height / 2, 0,
      width / 2, height / 2, Math.max(width, height)
    );
    gradient.addColorStop(0, '#0a0a15');
    gradient.addColorStop(1, '#000005');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Generate grid points with warping
    const spacing = 15;
    const halfGrid = gridSize / 2;
    const lines: Array<{ points: Array<{ x: number; y: number; z: number }>; depth: number }> = [];

    // Create horizontal lines (along X)
    for (let iz = -halfGrid; iz <= halfGrid; iz++) {
      const linePoints: Array<{ x: number; y: number; z: number }> = [];
      let totalDepth = 0;

      for (let ix = -halfGrid; ix <= halfGrid; ix++) {
        const x = ix * spacing;
        const z = iz * spacing;
        const y = calculateWarp(x, z, mass);

        const projected = project({ x, y, z }, camera, width, height);
        if (projected) {
          linePoints.push(projected);
          totalDepth += projected.z;
        }
      }

      if (linePoints.length > 1) {
        lines.push({ points: linePoints, depth: totalDepth / linePoints.length });
      }
    }

    // Create vertical lines (along Z)
    for (let ix = -halfGrid; ix <= halfGrid; ix++) {
      const linePoints: Array<{ x: number; y: number; z: number }> = [];
      let totalDepth = 0;

      for (let iz = -halfGrid; iz <= halfGrid; iz++) {
        const x = ix * spacing;
        const z = iz * spacing;
        const y = calculateWarp(x, z, mass);

        const projected = project({ x, y, z }, camera, width, height);
        if (projected) {
          linePoints.push(projected);
          totalDepth += projected.z;
        }
      }

      if (linePoints.length > 1) {
        lines.push({ points: linePoints, depth: totalDepth / linePoints.length });
      }
    }

    // Sort lines by depth (draw far lines first)
    lines.sort((a, b) => b.depth - a.depth);

    // Draw lines
    for (const line of lines) {
      ctx.beginPath();

      for (let i = 0; i < line.points.length; i++) {
        const point = line.points[i];

        if (i === 0) {
          ctx.moveTo(point.x, point.y);
        } else {
          ctx.lineTo(point.x, point.y);
        }
      }

      // Color based on depth
      const depthFactor = Math.max(0, Math.min(1, (line.depth - 100) / 400));
      const alpha = 0.3 + depthFactor * 0.5;
      const brightness = Math.floor(100 + depthFactor * 155);

      ctx.strokeStyle = `rgba(${brightness * 0.3}, ${brightness * 0.7}, ${brightness}, ${alpha})`;
      ctx.lineWidth = 1 + depthFactor * 0.5;
      ctx.stroke();
    }

    // Draw central mass indicator (sphere wireframe)
    const sphereRadius = mass * 3;
    const sphereCenter = project({ x: 0, y: calculateWarp(0, 0, mass) + 10, z: 0 }, camera, width, height);

    if (sphereCenter) {
      // Draw sphere circles
      for (let i = 0; i < 3; i++) {
        const circlePoints: Array<{ x: number; y: number }> = [];

        for (let angle = 0; angle <= Math.PI * 2; angle += 0.1) {
          let x = 0, y = 0, z = 0;

          if (i === 0) {
            // XY plane
            x = Math.cos(angle) * sphereRadius;
            y = Math.sin(angle) * sphereRadius;
            z = 0;
          } else if (i === 1) {
            // XZ plane
            x = Math.cos(angle) * sphereRadius;
            y = 0;
            z = Math.sin(angle) * sphereRadius;
          } else {
            // YZ plane
            x = 0;
            y = Math.cos(angle) * sphereRadius;
            z = Math.sin(angle) * sphereRadius;
          }

          const centerY = calculateWarp(0, 0, mass) + 10;
          const projected = project({ x, y: y + centerY, z }, camera, width, height);
          if (projected) {
            circlePoints.push({ x: projected.x, y: projected.y });
          }
        }

        if (circlePoints.length > 2) {
          ctx.beginPath();
          ctx.moveTo(circlePoints[0].x, circlePoints[0].y);
          for (const pt of circlePoints) {
            ctx.lineTo(pt.x, pt.y);
          }
          ctx.closePath();
          ctx.strokeStyle = 'rgba(150, 200, 255, 0.8)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Glow effect
      const glowGradient = ctx.createRadialGradient(
        sphereCenter.x, sphereCenter.y, 0,
        sphereCenter.x, sphereCenter.y, sphereRadius * 3
      );
      glowGradient.addColorStop(0, 'rgba(100, 180, 255, 0.3)');
      glowGradient.addColorStop(0.5, 'rgba(50, 100, 200, 0.1)');
      glowGradient.addColorStop(1, 'rgba(0, 50, 150, 0)');
      ctx.fillStyle = glowGradient;
      ctx.beginPath();
      ctx.arc(sphereCenter.x, sphereCenter.y, sphereRadius * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw axis indicators
    const axisLength = 50;
    const origin = project({ x: 0, y: calculateWarp(0, 0, mass) + 10, z: 0 }, camera, width, height);

    if (origin) {
      const axes = [
        { end: { x: axisLength, y: calculateWarp(0, 0, mass) + 10, z: 0 }, color: '#ff4444' },
        { end: { x: 0, y: calculateWarp(0, 0, mass) + 10 + axisLength, z: 0 }, color: '#44ff44' },
        { end: { x: 0, y: calculateWarp(0, 0, mass) + 10, z: axisLength }, color: '#4444ff' },
      ];

      for (const axis of axes) {
        const endPoint = project(axis.end, camera, width, height);
        if (endPoint) {
          ctx.beginPath();
          ctx.moveTo(origin.x, origin.y);
          ctx.lineTo(endPoint.x, endPoint.y);
          ctx.strokeStyle = axis.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    animationRef.current = requestAnimationFrame(render);
  }, [mass, gridSize, autoRotate, calculateWarp, project]);

  // Handle resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = () => {
      const container = canvas.parentElement;
      if (container) {
        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${rect.height}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(dpr, dpr);
        }
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [isFullscreen]);

  // Start animation
  useEffect(() => {
    render();
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [render]);

  // Mouse handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    mouseRef.current.isDown = true;
    mouseRef.current.lastX = e.clientX;
    mouseRef.current.lastY = e.clientY;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!mouseRef.current.isDown) return;

    const deltaX = e.clientX - mouseRef.current.lastX;
    const deltaY = e.clientY - mouseRef.current.lastY;

    cameraRef.current.targetRotationY += deltaX * 0.005;
    cameraRef.current.targetRotationX += deltaY * 0.005;
    cameraRef.current.targetRotationX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, cameraRef.current.targetRotationX));

    mouseRef.current.lastX = e.clientX;
    mouseRef.current.lastY = e.clientY;
  };

  const handleMouseUp = () => {
    mouseRef.current.isDown = false;
  };

  const handleWheel = (e: React.WheelEvent) => {
    cameraRef.current.distance = Math.max(100, Math.min(600, cameraRef.current.distance + e.deltaY * 0.5));
  };

  const resetCamera = () => {
    cameraRef.current.targetRotationX = 0.5;
    cameraRef.current.targetRotationY = 0;
    cameraRef.current.distance = 300;
  };

  return (
    <div className={cn('relative overflow-hidden rounded-lg bg-black', className)}>
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      />

      {/* Title overlay */}
      <div className="absolute top-4 left-4 text-white/80">
        <h3 className="text-lg font-semibold">Space-Time Curvature</h3>
        <p className="text-xs text-white/50">3D Gravitational Field Visualization</p>
      </div>

      {showControls && (
        <>
          {/* Control buttons */}
          <div className="absolute top-4 right-4 flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 bg-white/10 hover:bg-white/20 text-white"
              onClick={() => setAutoRotate(!autoRotate)}
            >
              {autoRotate ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 bg-white/10 hover:bg-white/20 text-white"
              onClick={resetCamera}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 bg-white/10 hover:bg-white/20 text-white"
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          </div>

          {/* Settings panel */}
          {showSettings && (
            <div className="absolute bottom-4 left-4 right-4 p-4 bg-black/80 backdrop-blur-sm rounded-lg border border-white/10">
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm text-white/80">
                    <span>Mass (gravitational strength)</span>
                    <span>{mass.toFixed(1)}</span>
                  </div>
                  <Slider
                    value={[mass]}
                    onValueChange={([value]) => setMass(value)}
                    min={0}
                    max={15}
                    step={0.1}
                    className="w-full"
                  />
                </div>
                <p className="text-xs text-white/40">
                  Drag to rotate • Scroll to zoom • Adjust mass to see curvature changes
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Instructions hint */}
      {!showSettings && (
        <div className="absolute bottom-4 left-4 text-xs text-white/40">
          Drag to rotate • Scroll to zoom
        </div>
      )}
    </div>
  );
}

export default SpacetimeCurvature;
