'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  forceSimulation,
  forceManyBody,
  forceLink,
  forceCenter,
  forceCollide,
  type Simulation,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from 'd3-force';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { knowledge } from '@/lib/api';
import { useRightSidebar } from '@/components/right-sidebar';
import { KnowledgeNodeSidebarContent } from '@/components/sidebar-content';
import {
  Network,
  Search,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Loader2,
  ExternalLink,
  Focus,
  Globe,
} from 'lucide-react';

// Types for force simulation
interface ForceNode extends SimulationNodeDatum {
  id: string;
  label: string;
  type: string;
  properties: Record<string, unknown>;
  connectionCount: number;
}

interface ForceLink extends SimulationLinkDatum<ForceNode> {
  id: string;
  type: string;
}

interface KnowledgeNode {
  id: string;
  label: string;
  type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
  properties: Record<string, unknown>;
}

interface KnowledgeEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  properties: Record<string, unknown>;
}

const NODE_COLORS: Record<string, string> = {
  concept: '#3b82f6',
  paper: '#10b981',
  author: '#f59e0b',
  equation: '#8b5cf6',
  experiment: '#ef4444',
};

const MIN_NODE_RADIUS = 20;
const MAX_NODE_RADIUS = 45;

export default function KnowledgePage() {
  const queryClient = useQueryClient();
  const { setContent, open } = useRightSidebar();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<Simulation<ForceNode, ForceLink> | null>(null);
  const animationRef = useRef<number | null>(null);

  const [nodes, setNodes] = useState<ForceNode[]>([]);
  const [links, setLinks] = useState<ForceLink[]>([]);
  const [selectedNode, setSelectedNode] = useState<ForceNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<ForceNode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [draggedNode, setDraggedNode] = useState<ForceNode | null>(null);
  const [localGraphMode, setLocalGraphMode] = useState(false);
  const [localGraphCenter, setLocalGraphCenter] = useState<string | null>(null);

  const { data: graphData, isLoading: graphLoading } = useQuery({
    queryKey: ['knowledge-graph'],
    queryFn: () => knowledge.getGraph(),
  });

  const { data: statsData } = useQuery({
    queryKey: ['knowledge-stats'],
    queryFn: () => knowledge.getStats(),
  });

  const searchMutation = useMutation({
    mutationFn: knowledge.searchNodes,
  });

  // Calculate node radius based on connection count
  const getNodeRadius = useCallback((connectionCount: number, maxConnections: number) => {
    if (maxConnections === 0) return MIN_NODE_RADIUS;
    const ratio = connectionCount / maxConnections;
    return MIN_NODE_RADIUS + ratio * (MAX_NODE_RADIUS - MIN_NODE_RADIUS);
  }, []);

  // Initialize force simulation when data loads
  useEffect(() => {
    const rawNodes = graphData?.data?.nodes ?? [];
    const rawEdges = graphData?.data?.edges ?? [];

    if (rawNodes.length === 0) {
      setNodes([]);
      setLinks([]);
      return;
    }

    // Count connections for each node
    const connectionCounts: Record<string, number> = {};
    rawNodes.forEach((n: KnowledgeNode) => {
      connectionCounts[n.id] = 0;
    });
    rawEdges.forEach((e: KnowledgeEdge) => {
      if (connectionCounts[e.source] !== undefined) connectionCounts[e.source]++;
      if (connectionCounts[e.target] !== undefined) connectionCounts[e.target]++;
    });

    // Filter for local graph mode
    let filteredNodes = rawNodes;
    let filteredEdges = rawEdges;

    if (localGraphMode && localGraphCenter) {
      const connectedIds = new Set<string>([localGraphCenter]);
      rawEdges.forEach((e: KnowledgeEdge) => {
        if (e.source === localGraphCenter) connectedIds.add(e.target);
        if (e.target === localGraphCenter) connectedIds.add(e.source);
      });
      filteredNodes = rawNodes.filter((n: KnowledgeNode) => connectedIds.has(n.id));
      filteredEdges = rawEdges.filter((e: KnowledgeEdge) =>
        connectedIds.has(e.source) && connectedIds.has(e.target)
      );
    }

    // Apply type filter
    if (filter !== 'all') {
      const filteredNodeIds = new Set(
        filteredNodes
          .filter((n: KnowledgeNode) => n.type.toLowerCase() === filter)
          .map((n: KnowledgeNode) => n.id)
      );
      filteredNodes = filteredNodes.filter((n: KnowledgeNode) => filteredNodeIds.has(n.id));
      filteredEdges = filteredEdges.filter((e: KnowledgeEdge) =>
        filteredNodeIds.has(e.source) && filteredNodeIds.has(e.target)
      );
    }

    // Create force nodes
    const forceNodes: ForceNode[] = filteredNodes.map((n: KnowledgeNode) => ({
      id: n.id,
      label: n.label,
      type: n.type,
      properties: n.properties,
      connectionCount: connectionCounts[n.id] || 0,
      x: undefined,
      y: undefined,
    }));

    // Create force links
    const nodeIdSet = new Set(forceNodes.map(n => n.id));
    const forceLinks: ForceLink[] = filteredEdges
      .filter((e: KnowledgeEdge) => nodeIdSet.has(e.source) && nodeIdSet.has(e.target))
      .map((e: KnowledgeEdge) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type,
      }));

    setNodes(forceNodes);
    setLinks(forceLinks);

    // Stop previous simulation
    if (simulationRef.current) {
      simulationRef.current.stop();
    }

    // Create new simulation
    const maxConnections = Math.max(...Object.values(connectionCounts), 1);

    const simulation = forceSimulation<ForceNode>(forceNodes)
      .force('charge', forceManyBody<ForceNode>()
        .strength((d) => -150 - d.connectionCount * 20)
        .distanceMax(400)
      )
      .force('link', forceLink<ForceNode, ForceLink>(forceLinks)
        .id(d => d.id)
        .distance(100)
        .strength(0.5)
      )
      .force('center', forceCenter(0, 0))
      .force('collision', forceCollide<ForceNode>()
        .radius((d) => getNodeRadius(d.connectionCount, maxConnections) + 10)
        .strength(0.8)
      )
      .alphaDecay(0.02)
      .velocityDecay(0.3);

    simulation.on('tick', () => {
      setNodes([...forceNodes]);
    });

    simulationRef.current = simulation;

    return () => {
      simulation.stop();
    };
  }, [graphData, filter, localGraphMode, localGraphCenter, getNodeRadius]);

  // Animation loop for rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const maxConnections = Math.max(...nodes.map(n => n.connectionCount), 1);

      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Apply transformations
      ctx.save();
      ctx.translate(canvas.width / 2 + offset.x, canvas.height / 2 + offset.y);
      ctx.scale(zoom, zoom);

      // Draw edges
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1;
      links.forEach((link) => {
        const source = typeof link.source === 'object' ? link.source : nodes.find(n => n.id === link.source);
        const target = typeof link.target === 'object' ? link.target : nodes.find(n => n.id === link.target);
        if (source?.x !== undefined && source?.y !== undefined &&
            target?.x !== undefined && target?.y !== undefined) {
          ctx.beginPath();
          ctx.moveTo(source.x, source.y);
          ctx.lineTo(target.x, target.y);

          // Highlight edges for selected/hovered node
          if (selectedNode && (source.id === selectedNode.id || target.id === selectedNode.id)) {
            ctx.strokeStyle = '#60a5fa';
            ctx.lineWidth = 2;
          } else if (hoveredNode && (source.id === hoveredNode.id || target.id === hoveredNode.id)) {
            ctx.strokeStyle = '#9ca3af';
            ctx.lineWidth = 1.5;
          } else {
            ctx.strokeStyle = '#374151';
            ctx.lineWidth = 1;
          }
          ctx.stroke();
        }
      });

      // Draw nodes
      nodes.forEach((node) => {
        if (node.x === undefined || node.y === undefined) return;

        const isSelected = selectedNode?.id === node.id;
        const isHovered = hoveredNode?.id === node.id;
        const isDragged = draggedNode?.id === node.id;
        const isLocalCenter = localGraphMode && localGraphCenter === node.id;
        const nodeType = (node.type || '').toLowerCase();
        const color = NODE_COLORS[nodeType] || '#6b7280';
        const radius = getNodeRadius(node.connectionCount, maxConnections);

        // Node glow for selected/hovered
        if (isSelected || isHovered || isLocalCenter) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius + 8, 0, 2 * Math.PI);
          const gradient = ctx.createRadialGradient(node.x, node.y, radius, node.x, node.y, radius + 12);
          gradient.addColorStop(0, isLocalCenter ? 'rgba(251, 191, 36, 0.4)' : 'rgba(96, 165, 250, 0.4)');
          gradient.addColorStop(1, 'rgba(96, 165, 250, 0)');
          ctx.fillStyle = gradient;
          ctx.fill();
        }

        // Node shadow
        ctx.beginPath();
        ctx.arc(node.x + 2, node.y + 2, radius, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fill();

        // Node circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();

        // Border
        ctx.strokeStyle = isSelected ? '#fff' : isDragged ? '#fbbf24' : isLocalCenter ? '#fbbf24' : 'rgba(255,255,255,0.3)';
        ctx.lineWidth = isSelected || isDragged || isLocalCenter ? 3 : 1;
        ctx.stroke();

        // Node label
        ctx.fillStyle = '#fff';
        const fontSize = Math.max(10, Math.min(14, radius * 0.5));
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const maxLabelWidth = radius * 1.6;
        let label = node.label;
        while (ctx.measureText(label).width > maxLabelWidth && label.length > 3) {
          label = label.slice(0, -4) + '...';
        }
        ctx.fillText(label, node.x, node.y);

        // Connection count badge for nodes with many connections
        if (node.connectionCount >= 3) {
          const badgeX = node.x + radius * 0.7;
          const badgeY = node.y - radius * 0.7;
          ctx.beginPath();
          ctx.arc(badgeX, badgeY, 10, 0, 2 * Math.PI);
          ctx.fillStyle = '#1f2937';
          ctx.fill();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 9px sans-serif';
          ctx.fillText(String(node.connectionCount), badgeX, badgeY);
        }
      });

      // Draw hover preview
      if (hoveredNode && hoveredNode.x !== undefined && hoveredNode.y !== undefined && !draggedNode) {
        const previewX = hoveredNode.x + 60;
        const previewY = hoveredNode.y - 40;
        const previewWidth = 180;
        const previewHeight = 80;

        // Background
        ctx.fillStyle = 'rgba(17, 24, 39, 0.95)';
        ctx.beginPath();
        ctx.roundRect(previewX, previewY, previewWidth, previewHeight, 8);
        ctx.fill();
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Content
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(hoveredNode.label.slice(0, 20), previewX + 10, previewY + 10);

        ctx.fillStyle = '#9ca3af';
        ctx.font = '10px sans-serif';
        ctx.fillText(`Type: ${hoveredNode.type}`, previewX + 10, previewY + 30);
        ctx.fillText(`Connections: ${hoveredNode.connectionCount}`, previewX + 10, previewY + 45);

        ctx.fillStyle = '#60a5fa';
        ctx.fillText('Click to select • Double-click for local view', previewX + 10, previewY + 62);
      }

      ctx.restore();

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [nodes, links, selectedNode, hoveredNode, draggedNode, zoom, offset, localGraphMode, localGraphCenter, getNodeRadius]);

  // Convert screen coordinates to graph coordinates
  const screenToGraph = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: ((clientX - rect.left) * scaleX - canvas.width / 2 - offset.x) / zoom,
      y: ((clientY - rect.top) * scaleY - canvas.height / 2 - offset.y) / zoom,
    };
  }, [offset, zoom]);

  // Find node at position
  const findNodeAt = useCallback((graphX: number, graphY: number): ForceNode | null => {
    const maxConnections = Math.max(...nodes.map(n => n.connectionCount), 1);
    // Check in reverse order so top nodes are found first
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (node.x === undefined || node.y === undefined) continue;
      const radius = getNodeRadius(node.connectionCount, maxConnections);
      const dist = Math.sqrt((graphX - node.x) ** 2 + (graphY - node.y) ** 2);
      if (dist < radius + 5) return node;
    }
    return null;
  }, [nodes, getNodeRadius]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const graphPos = screenToGraph(e.clientX, e.clientY);
    const clickedNode = findNodeAt(graphPos.x, graphPos.y);

    if (clickedNode) {
      setDraggedNode(clickedNode);
      setSelectedNode(clickedNode);

      // Fix node position during drag
      clickedNode.fx = clickedNode.x;
      clickedNode.fy = clickedNode.y;

      // Reheat simulation slightly
      if (simulationRef.current) {
        simulationRef.current.alphaTarget(0.1).restart();
      }
    } else {
      setIsPanning(true);
      setPanStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    }
  }, [screenToGraph, findNodeAt, offset]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const graphPos = screenToGraph(e.clientX, e.clientY);

    if (draggedNode) {
      // Update dragged node position
      draggedNode.fx = graphPos.x;
      draggedNode.fy = graphPos.y;
      setNodes([...nodes]);
    } else if (isPanning) {
      setOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    } else {
      // Update hovered node
      const hovered = findNodeAt(graphPos.x, graphPos.y);
      setHoveredNode(hovered);
    }
  }, [draggedNode, isPanning, panStart, nodes, screenToGraph, findNodeAt]);

  const handleMouseUp = useCallback(() => {
    if (draggedNode) {
      // Release node - let it settle
      draggedNode.fx = null;
      draggedNode.fy = null;

      // Cool down simulation
      if (simulationRef.current) {
        simulationRef.current.alphaTarget(0);
      }
    }
    setDraggedNode(null);
    setIsPanning(false);
  }, [draggedNode]);

  const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const graphPos = screenToGraph(e.clientX, e.clientY);
    const clickedNode = findNodeAt(graphPos.x, graphPos.y);

    if (clickedNode) {
      // Toggle local graph mode for this node
      if (localGraphMode && localGraphCenter === clickedNode.id) {
        setLocalGraphMode(false);
        setLocalGraphCenter(null);
      } else {
        setLocalGraphMode(true);
        setLocalGraphCenter(clickedNode.id);
      }
    }
  }, [screenToGraph, findNodeAt, localGraphMode, localGraphCenter]);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.1, Math.min(5, z * delta)));
  }, []);

  const handleSearch = () => {
    if (!searchQuery.trim()) return;
    searchMutation.mutate(searchQuery);
  };

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLocalGraphMode(false);
    setLocalGraphCenter(null);
  }, []);

  // Update sidebar content when a node is selected
  useEffect(() => {
    if (selectedNode) {
      setContent(
        <KnowledgeNodeSidebarContent
          node={{
            id: selectedNode.id,
            label: selectedNode.label,
            type: selectedNode.type,
            connectionCount: selectedNode.connectionCount,
            properties: selectedNode.properties,
          }}
          onFocusNode={() => {
            setLocalGraphMode(true);
            setLocalGraphCenter(selectedNode.id);
          }}
          onViewPaper={() => {
            const nodeType = (selectedNode.type || '').toLowerCase();
            if (nodeType === 'paper') {
              const url = selectedNode.properties?.url as string | undefined;
              const arxivId = selectedNode.properties?.arxiv_id as string | undefined;
              const targetUrl = url || (arxivId ? `https://arxiv.org/abs/${arxivId}` : null);
              if (targetUrl) window.open(targetUrl, '_blank');
            }
          }}
          nodeColors={NODE_COLORS}
        />
      );
      open();
    }
  }, [selectedNode, localGraphMode, localGraphCenter]);

  const stats = statsData?.data ?? {
    total_nodes: 0,
    total_edges: 0,
    concepts: 0,
    papers: 0,
    authors: 0,
  };

  const nodeTypes = ['concept', 'paper', 'author', 'equation', 'experiment'];
  const searchResults = searchMutation.data?.data ?? [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Knowledge Graph</h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Explore the research knowledge network built from ingested papers
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.total_nodes}</div>
            <p className="text-xs text-muted-foreground">Total Nodes</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.total_edges}</div>
            <p className="text-xs text-muted-foreground">Connections</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.concepts}</div>
            <p className="text-xs text-muted-foreground">Concepts</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.papers}</div>
            <p className="text-xs text-muted-foreground">Papers</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.authors}</div>
            <p className="text-xs text-muted-foreground">Authors</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-4">
        {/* Graph Canvas */}
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Network className="h-5 w-5" />
                Graph Visualization
                {localGraphMode && (
                  <span className="text-xs bg-amber-500/20 text-amber-500 px-2 py-1 rounded-full">
                    Local View
                  </span>
                )}
              </CardTitle>
              <CardDescription>
                Drag nodes to reposition. Double-click for local view. Scroll to zoom.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <select
                className="h-9 rounded-md border px-3 text-sm bg-background"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All Types</option>
                {nodeTypes.map((type) => (
                  <option key={type} value={type}>
                    {type.charAt(0).toUpperCase() + type.slice(1)}s
                  </option>
                ))}
              </select>
              {localGraphMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLocalGraphMode(false);
                    setLocalGraphCenter(null);
                  }}
                >
                  <Globe className="h-4 w-4 mr-1" />
                  Show All
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                onClick={() => setZoom((z) => Math.min(z * 1.2, 5))}
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setZoom((z) => Math.max(z * 0.8, 0.1))}
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={resetView}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div ref={containerRef} className="relative">
              {graphLoading ? (
                <div className="flex items-center justify-center h-[500px]">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : nodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[500px] text-muted-foreground">
                  <Network className="h-16 w-16 mb-4 opacity-50" />
                  <p>No knowledge nodes yet</p>
                  <p className="text-sm">Start by adding concepts or ingesting papers</p>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  width={900}
                  height={500}
                  className="w-full border rounded-lg bg-gray-950 cursor-grab active:cursor-grabbing"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onDoubleClick={handleDoubleClick}
                  onWheel={handleWheel}
                  style={{ touchAction: 'none' }}
                />
              )}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 mt-4 flex-wrap">
              {nodeTypes.map((type) => (
                <div key={type} className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: NODE_COLORS[type] }}
                  />
                  <span className="text-xs capitalize">{type}</span>
                </div>
              ))}
              <div className="text-xs text-muted-foreground ml-4">
                Node size = connection count
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Search */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Search Nodes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                <Button
                  size="icon"
                  onClick={handleSearch}
                  disabled={searchMutation.isPending}
                >
                  {searchMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {searchResults.length > 0 && (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {searchResults.map((node: KnowledgeNode) => (
                    <button
                      key={node.id}
                      onClick={() => {
                        const forceNode = nodes.find(n => n.id === node.id);
                        if (forceNode) {
                          setSelectedNode(forceNode);
                          // Center on node
                          if (forceNode.x !== undefined && forceNode.y !== undefined) {
                            setOffset({ x: -forceNode.x * zoom, y: -forceNode.y * zoom });
                          }
                        }
                      }}
                      className="w-full p-2 text-left text-sm rounded hover:bg-secondary"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: NODE_COLORS[node.type] }}
                        />
                        <span>{node.label}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Selected Node Details */}
          {selectedNode && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: NODE_COLORS[selectedNode.type] || '#6b7280' }}
                  />
                  Node Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">Label</span>
                  <p className="font-medium">{selectedNode.label}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Type</span>
                  <p className="capitalize">{selectedNode.type}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Connections</span>
                  <p>{selectedNode.connectionCount}</p>
                </div>
                {Object.entries(selectedNode.properties || {}).map(
                  ([key, value]) => {
                    let displayValue: string;
                    if (value === null || value === undefined) {
                      displayValue = '-';
                    } else if (typeof value === 'object') {
                      if (value instanceof Date) {
                        displayValue = value.toLocaleDateString();
                      } else if (Array.isArray(value)) {
                        displayValue = value.join(', ');
                      } else {
                        displayValue = JSON.stringify(value);
                      }
                    } else {
                      displayValue = String(value);
                    }
                    return (
                      <div key={key}>
                        <span className="text-xs text-muted-foreground capitalize">
                          {key.replace(/_/g, ' ')}
                        </span>
                        <p className="text-sm break-words">{displayValue}</p>
                      </div>
                    );
                  }
                )}

                {/* View Paper button for paper nodes */}
                {(() => {
                  const isPaper = (selectedNode.type || '').toLowerCase() === 'paper';
                  const paperUrl = selectedNode.properties?.url as string | undefined;
                  const arxivId = selectedNode.properties?.arxiv_id as string | undefined;
                  if (!isPaper || (!paperUrl && !arxivId)) return null;
                  return (
                    <Button
                      variant="default"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        const url = paperUrl || (arxivId ? `https://arxiv.org/abs/${arxivId}` : null);
                        if (url) window.open(url, '_blank');
                      }}
                    >
                      <ExternalLink className="mr-1 h-3 w-3" />
                      View Paper
                    </Button>
                  );
                })()}

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setLocalGraphMode(true);
                    setLocalGraphCenter(selectedNode.id);
                  }}
                >
                  <Focus className="mr-1 h-3 w-3" />
                  Focus on this node
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
