'use client';

import { useRef, useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Play,
  Pause,
  Eye,
  EyeOff,
} from 'lucide-react';

interface GraphNode {
  id: string;
  label: string;
  type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
  x: number;
  y: number;
  z: number;
  color: string;
  size: number;
  connections: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  strength: number;
}

interface KnowledgeGraph3DProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onNodeSelect?: (node: GraphNode) => void;
  onNodeHover?: (node: GraphNode | null) => void;
}

const NODE_COLORS: Record<string, string> = {
  concept: '#3b82f6',
  paper: '#10b981',
  author: '#f59e0b',
  equation: '#8b5cf6',
  experiment: '#ef4444',
};

export function KnowledgeGraph3D({
  nodes,
  edges,
  onNodeSelect,
  onNodeHover,
}: KnowledgeGraph3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const [rotation, setRotation] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isAnimating, setIsAnimating] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);

  // Position nodes in 3D space using force-directed layout
  const positionedNodes = nodes.map((node, i) => {
    const phi = Math.acos(-1 + (2 * i) / nodes.length);
    const theta = Math.sqrt(nodes.length * Math.PI) * phi;
    const radius = 150 + (node.connections ?? 1) * 10;

    return {
      ...node,
      x: node.x ?? radius * Math.cos(theta) * Math.sin(phi),
      y: node.y ?? radius * Math.sin(theta) * Math.sin(phi),
      z: node.z ?? radius * Math.cos(phi),
      color: NODE_COLORS[node.type] ?? '#6b7280',
      size: 8 + (node.connections ?? 1) * 2,
    };
  });

  // Project 3D point to 2D
  const project = useCallback(
    (x: number, y: number, z: number, width: number, height: number) => {
      const cosX = Math.cos(rotation.x);
      const sinX = Math.sin(rotation.x);
      const cosY = Math.cos(rotation.y);
      const sinY = Math.sin(rotation.y);

      // Rotate around X axis
      const y1 = y * cosX - z * sinX;
      const z1 = y * sinX + z * cosX;

      // Rotate around Y axis
      const x2 = x * cosY + z1 * sinY;
      const z2 = -x * sinY + z1 * cosY;

      // Perspective projection
      const perspective = 500;
      const scale = perspective / (perspective + z2);

      return {
        x: width / 2 + x2 * scale * zoom,
        y: height / 2 + y1 * scale * zoom,
        scale: scale * zoom,
        z: z2,
      };
    },
    [rotation, zoom]
  );

  // Render the graph
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);

    // Sort nodes by z-depth for proper rendering order
    const sortedNodes = positionedNodes
      .map((node) => ({
        ...node,
        projected: project(node.x, node.y, node.z, width, height),
      }))
      .sort((a, b) => a.projected.z - b.projected.z);

    // Draw edges
    ctx.strokeStyle = 'rgba(100, 100, 100, 0.3)';
    ctx.lineWidth = 1;
    edges.forEach((edge) => {
      const source = sortedNodes.find((n) => n.id === edge.source);
      const target = sortedNodes.find((n) => n.id === edge.target);
      if (source && target) {
        ctx.beginPath();
        ctx.moveTo(source.projected.x, source.projected.y);
        ctx.lineTo(target.projected.x, target.projected.y);
        ctx.stroke();
      }
    });

    // Draw nodes
    sortedNodes.forEach((node) => {
      const { x, y, scale } = node.projected;
      const radius = node.size * scale;

      // Glow effect for hovered node
      if (hoveredNode?.id === node.id) {
        ctx.shadowColor = node.color;
        ctx.shadowBlur = 20;
      }

      // Draw node
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = node.color;
      ctx.fill();

      // Reset shadow
      ctx.shadowBlur = 0;

      // Draw label
      if (showLabels && scale > 0.5) {
        ctx.fillStyle = hoveredNode?.id === node.id ? '#fff' : 'rgba(255,255,255,0.8)';
        ctx.font = `${Math.max(10, 12 * scale)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = node.label.length > 15 ? node.label.slice(0, 12) + '...' : node.label;
        ctx.fillText(label, x, y + radius + 4);
      }
    });

    // Continue animation
    if (isAnimating) {
      setRotation((r) => ({
        x: r.x,
        y: r.y + 0.002,
      }));
      animationRef.current = requestAnimationFrame(render);
    }
  }, [positionedNodes, edges, project, showLabels, isAnimating, hoveredNode]);

  useEffect(() => {
    if (isAnimating) {
      animationRef.current = requestAnimationFrame(render);
    }
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [render, isAnimating]);

  // Trigger re-render when not animating
  useEffect(() => {
    if (!isAnimating) {
      render();
    }
  }, [rotation, zoom, showLabels, isAnimating, render]);

  // Handle mouse events
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Find hovered node
    const hovered = positionedNodes.find((node) => {
      const projected = project(node.x, node.y, node.z, canvas.width, canvas.height);
      const dx = mouseX - projected.x;
      const dy = mouseY - projected.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      return dist < node.size * projected.scale + 5;
    });

    setHoveredNode(hovered ?? null);
    onNodeHover?.(hovered ?? null);
  };

  const handleClick = () => {
    if (hoveredNode) {
      onNodeSelect?.(hoveredNode);
    }
  };

  const handleDrag = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.buttons !== 1 || isAnimating) return;

    setRotation((r) => ({
      x: r.x + e.movementY * 0.01,
      y: r.y + e.movementX * 0.01,
    }));
  };

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between py-2">
        <CardTitle className="text-sm">3D Knowledge Graph</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setIsAnimating(!isAnimating)}
            title={isAnimating ? 'Pause rotation' : 'Resume rotation'}
          >
            {isAnimating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setShowLabels(!showLabels)}
            title={showLabels ? 'Hide labels' : 'Show labels'}
          >
            {showLabels ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setZoom((z) => Math.min(z + 0.2, 3))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setZoom((z) => Math.max(z - 0.2, 0.3))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => {
              setZoom(1);
              setRotation({ x: 0, y: 0 });
            }}
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <canvas
          ref={canvasRef}
          width={800}
          height={600}
          className="w-full h-[600px] cursor-crosshair bg-gradient-to-b from-background to-secondary/20"
          onMouseMove={handleMouseMove}
          onMouseDown={handleDrag}
          onClick={handleClick}
        />
      </CardContent>
    </Card>
  );
}

export default KnowledgeGraph3D;
