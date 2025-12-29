'use client';

import { useRef, useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ZoomIn, ZoomOut, RotateCcw, Download, Filter } from 'lucide-react';

interface CitationNode {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  citations_count?: number;
  depth: number; // 0 = main paper, positive = cites, negative = cited by
}

interface CitationEdge {
  source: string;
  target: string;
  type: 'cites' | 'cited_by';
}

interface CitationGraphProps {
  mainPaper: CitationNode;
  citations: CitationNode[];
  citedBy: CitationNode[];
  edges: CitationEdge[];
  onNodeClick?: (node: CitationNode) => void;
  maxDepth?: number;
}

export function CitationGraph({
  mainPaper,
  citations,
  citedBy,
  edges,
  onNodeClick,
  maxDepth = 2,
}: CitationGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<CitationNode | null>(null);
  const [filterDepth, setFilterDepth] = useState(maxDepth);

  // Combine all nodes
  const allNodes = [
    { ...mainPaper, depth: 0 },
    ...citations.filter((n) => Math.abs(n.depth) <= filterDepth),
    ...citedBy.filter((n) => Math.abs(n.depth) <= filterDepth),
  ];

  // Position nodes in a hierarchical layout
  const positionedNodes = allNodes.map((node) => {
    const nodesAtDepth = allNodes.filter((n) => n.depth === node.depth);
    const index = nodesAtDepth.indexOf(node);
    const count = nodesAtDepth.length;

    const x = node.depth * 200;
    const y = (index - (count - 1) / 2) * 80;

    return {
      ...node,
      x,
      y,
      radius: node.depth === 0 ? 20 : 12 + Math.min(node.citations_count ?? 0, 50) / 10,
    };
  });

  // Render the graph
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + offset.x, height / 2 + offset.y);
    ctx.scale(zoom, zoom);

    // Draw edges
    edges.forEach((edge) => {
      const source = positionedNodes.find((n) => n.id === edge.source);
      const target = positionedNodes.find((n) => n.id === edge.target);

      if (source && target) {
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);

        // Curved line
        const midX = (source.x + target.x) / 2;
        const midY = (source.y + target.y) / 2;
        const controlX = midX;
        const controlY = midY + (source.depth < target.depth ? -20 : 20);

        ctx.quadraticCurveTo(controlX, controlY, target.x, target.y);
        ctx.strokeStyle =
          edge.type === 'cites' ? 'rgba(59, 130, 246, 0.4)' : 'rgba(16, 185, 129, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Arrow
        const angle = Math.atan2(target.y - controlY, target.x - controlX);
        const arrowLength = 8;
        ctx.beginPath();
        ctx.moveTo(
          target.x - target.radius * Math.cos(angle),
          target.y - target.radius * Math.sin(angle)
        );
        ctx.lineTo(
          target.x - target.radius * Math.cos(angle) - arrowLength * Math.cos(angle - 0.3),
          target.y - target.radius * Math.sin(angle) - arrowLength * Math.sin(angle - 0.3)
        );
        ctx.moveTo(
          target.x - target.radius * Math.cos(angle),
          target.y - target.radius * Math.sin(angle)
        );
        ctx.lineTo(
          target.x - target.radius * Math.cos(angle) - arrowLength * Math.cos(angle + 0.3),
          target.y - target.radius * Math.sin(angle) - arrowLength * Math.sin(angle + 0.3)
        );
        ctx.stroke();
      }
    });

    // Draw nodes
    positionedNodes.forEach((node) => {
      const isHovered = hoveredNode?.id === node.id;
      const isMain = node.depth === 0;

      // Glow for hovered
      if (isHovered) {
        ctx.shadowColor = isMain ? '#f59e0b' : '#3b82f6';
        ctx.shadowBlur = 15;
      }

      // Node circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = isMain
        ? '#f59e0b'
        : node.depth > 0
        ? '#3b82f6'
        : '#10b981';
      ctx.fill();

      ctx.shadowBlur = 0;

      // Border
      if (isHovered || isMain) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Label
      ctx.fillStyle = '#fff';
      ctx.font = `${isMain ? 11 : 9}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const label = node.title.length > 20 ? node.title.slice(0, 17) + '...' : node.title;
      ctx.fillText(label, node.x, node.y + node.radius + 12);

      // Year
      if (node.year) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '8px sans-serif';
        ctx.fillText(String(node.year), node.x, node.y);
      }
    });

    ctx.restore();
  }, [positionedNodes, edges, offset, zoom, hoveredNode]);

  useEffect(() => {
    render();
  }, [render]);

  // Mouse events
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left - canvas.width / 2 - offset.x) / zoom;
    const y = (e.clientY - rect.top - canvas.height / 2 - offset.y) / zoom;

    const hovered = positionedNodes.find((node) => {
      const dx = x - node.x;
      const dy = y - node.y;
      return Math.sqrt(dx * dx + dy * dy) < node.radius + 5;
    });

    setHoveredNode(hovered ?? null);
  };

  const handleClick = () => {
    if (hoveredNode) {
      onNodeClick?.(hoveredNode);
    }
  };

  return (
    <Card className="h-full">
      <CardHeader className="py-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Citation Graph</CardTitle>
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-2 mr-4 text-xs">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <span>Main</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-blue-500" />
              <span>Cites</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span>Cited by</span>
            </div>
          </div>
          <select
            className="h-8 text-xs rounded border px-2"
            value={filterDepth}
            onChange={(e) => setFilterDepth(Number(e.target.value))}
          >
            <option value={1}>Depth 1</option>
            <option value={2}>Depth 2</option>
            <option value={3}>Depth 3</option>
          </select>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setZoom((z) => Math.min(z + 0.2, 2))}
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
              setOffset({ x: 0, y: 0 });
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
          height={400}
          className="w-full h-[400px] cursor-crosshair bg-gradient-to-b from-background to-secondary/10"
          onMouseMove={handleMouseMove}
          onClick={handleClick}
        />
      </CardContent>
    </Card>
  );
}

export default CitationGraph;
