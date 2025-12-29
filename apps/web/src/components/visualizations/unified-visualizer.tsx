'use client';

import React, { useMemo, useState, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Download,
  Maximize2,
  Settings,
  ChevronDown,
  LineChart,
  BarChart3,
  Grid3X3,
  Box,
  Atom,
  Share2,
} from 'lucide-react';
import type {
  DomainId,
  VisualizationType,
  VisualizationConfig,
  VisualizationPreset,
} from '@oprs/types';

// Lazy load heavy visualization components
const FusionReactorVisualizer = dynamic(
  () => import('./fusion-reactor-visualizer').then((mod) => mod.FusionReactorVisualizer),
  { ssr: false, loading: () => <VisualizationSkeleton /> }
);

const SpacetimeCurvature = dynamic(
  () => import('./spacetime-curvature').then((mod) => mod.SpacetimeCurvature),
  { ssr: false, loading: () => <VisualizationSkeleton /> }
);

const WarpBubbleVisualizer = dynamic(
  () => import('./warp-bubble-visualizer').then((mod) => mod.WarpBubbleVisualizer),
  { ssr: false, loading: () => <VisualizationSkeleton /> }
);

// ============================================================================
// TYPES
// ============================================================================

export interface VisualizationData {
  // Scalar data
  scalars?: Record<string, { value: number; unit?: string }>;
  // Time series data
  timeSeries?: Record<string, { times: number[]; values: number[]; unit?: string }>;
  // 1D array data
  arrays1D?: Record<string, { data: number[]; xLabel?: string; yLabel?: string; unit?: string }>;
  // 2D field data
  fields2D?: Record<string, {
    data: number[][];
    xRange: [number, number];
    yRange: [number, number];
    unit?: string;
  }>;
  // 3D field data
  fields3D?: Record<string, {
    data: number[][][];
    xRange: [number, number];
    yRange: [number, number];
    zRange: [number, number];
    unit?: string;
  }>;
  // Molecular structures
  structures?: Record<string, {
    atoms: Array<{ element: string; x: number; y: number; z: number }>;
    bonds?: Array<{ from: number; to: number; order: number }>;
  }>;
  // Graph/network data
  graph?: {
    nodes: Array<{ id: string; label: string; type?: string; properties?: Record<string, unknown> }>;
    edges: Array<{ source: string; target: string; type?: string; weight?: number }>;
  };
}

export interface UnifiedVisualizerProps {
  domainId: DomainId;
  visualizationType: VisualizationType;
  data: VisualizationData;
  config?: VisualizationConfig;
  title?: string;
  description?: string;
  className?: string;
  onExport?: (format: 'png' | 'svg' | 'json') => void;
  onFullscreen?: () => void;
}

interface VisualizationHint {
  outputField: string;
  recommendedVisualization: VisualizationType;
  config: Record<string, unknown>;
}

// ============================================================================
// VISUALIZATION SKELETON
// ============================================================================

function VisualizationSkeleton() {
  return (
    <div className="w-full h-[400px] flex items-center justify-center bg-muted rounded-lg">
      <div className="flex flex-col items-center gap-4">
        <Skeleton className="h-32 w-32 rounded-full" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-4 w-32" />
      </div>
    </div>
  );
}

// ============================================================================
// CHART COMPONENTS (Simple implementations, could use Recharts/Plotly)
// ============================================================================

function LineChartVisualization({
  data,
  xLabel,
  yLabel,
  unit,
  colorMap = 'blue',
}: {
  data: { times: number[]; values: number[] };
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  colorMap?: string;
}) {
  const { times, values } = data;
  const minY = Math.min(...values);
  const maxY = Math.max(...values);
  const range = maxY - minY || 1;

  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * 100;
    const y = 100 - ((v - minY) / range) * 100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="w-full h-full p-4">
      <svg viewBox="0 0 120 110" className="w-full h-full">
        {/* Axes */}
        <line x1="10" y1="100" x2="110" y2="100" stroke="currentColor" strokeOpacity={0.3} />
        <line x1="10" y1="0" x2="10" y2="100" stroke="currentColor" strokeOpacity={0.3} />

        {/* Grid lines */}
        {[0, 25, 50, 75, 100].map((y) => (
          <line key={y} x1="10" y1={y} x2="110" y2={y} stroke="currentColor" strokeOpacity={0.1} />
        ))}

        {/* Data line */}
        <polyline
          points={points.split(' ').map((p, i) => {
            const [x, y] = p.split(',').map(Number);
            return `${10 + x},${y}`;
          }).join(' ')}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2"
        />

        {/* Labels */}
        <text x="60" y="108" textAnchor="middle" fontSize="6" fill="currentColor" opacity={0.7}>
          {xLabel || 'X'}
        </text>
        <text x="5" y="50" textAnchor="middle" fontSize="6" fill="currentColor" opacity={0.7} transform="rotate(-90 5 50)">
          {yLabel || 'Y'}{unit ? ` (${unit})` : ''}
        </text>
      </svg>
    </div>
  );
}

function HeatmapVisualization({
  data,
  xRange,
  yRange,
  colorMap = 'viridis',
}: {
  data: number[][];
  xRange: [number, number];
  yRange: [number, number];
  colorMap?: string;
}) {
  const flatData = data.flat();
  const minVal = Math.min(...flatData);
  const maxVal = Math.max(...flatData);
  const range = maxVal - minVal || 1;

  const getColor = (value: number) => {
    const normalized = (value - minVal) / range;
    // Simple viridis-like color mapping
    const r = Math.floor(68 + normalized * 187);
    const g = Math.floor(1 + normalized * 147);
    const b = Math.floor(84 + normalized * 83);
    return `rgb(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)})`;
  };

  const rows = data.length;
  const cols = data[0]?.length || 0;

  return (
    <div className="w-full h-full p-4">
      <svg viewBox={`0 0 ${cols + 20} ${rows + 20}`} className="w-full h-full">
        {data.map((row, i) =>
          row.map((val, j) => (
            <rect
              key={`${i}-${j}`}
              x={j + 10}
              y={i + 10}
              width="1"
              height="1"
              fill={getColor(val)}
            />
          ))
        )}
        {/* Color bar */}
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={cols + 12}
            y={10 + (rows / 5) * i}
            width="3"
            height={rows / 5}
            fill={getColor(maxVal - (i / 4) * range)}
          />
        ))}
      </svg>
    </div>
  );
}

function ScalarDisplay({
  scalars,
}: {
  scalars: Record<string, { value: number; unit?: string }>;
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4">
      {Object.entries(scalars).map(([key, { value, unit }]) => (
        <Card key={key} className="p-4">
          <div className="text-sm text-muted-foreground capitalize">
            {key.replace(/_/g, ' ')}
          </div>
          <div className="text-2xl font-bold">
            {typeof value === 'number' ? value.toExponential(3) : value}
            {unit && <span className="text-sm font-normal ml-1">{unit}</span>}
          </div>
        </Card>
      ))}
    </div>
  );
}

function MolecularStructureVisualization({
  structure,
}: {
  structure: {
    atoms: Array<{ element: string; x: number; y: number; z: number }>;
    bonds?: Array<{ from: number; to: number; order: number }>;
  };
}) {
  // Simple 2D projection of 3D structure
  const { atoms, bonds = [] } = structure;

  const xCoords = atoms.map(a => a.x);
  const yCoords = atoms.map(a => a.y);
  const minX = Math.min(...xCoords) - 1;
  const maxX = Math.max(...xCoords) + 1;
  const minY = Math.min(...yCoords) - 1;
  const maxY = Math.max(...yCoords) + 1;

  const scaleX = (x: number) => ((x - minX) / (maxX - minX)) * 80 + 10;
  const scaleY = (y: number) => ((y - minY) / (maxY - minY)) * 80 + 10;

  const elementColors: Record<string, string> = {
    C: '#333333',
    N: '#3050F8',
    O: '#FF0D0D',
    H: '#FFFFFF',
    S: '#FFFF30',
    P: '#FF8000',
    default: '#999999',
  };

  return (
    <div className="w-full h-full p-4">
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {/* Bonds */}
        {bonds.map((bond, i) => {
          const from = atoms[bond.from];
          const to = atoms[bond.to];
          if (!from || !to) return null;
          return (
            <line
              key={i}
              x1={scaleX(from.x)}
              y1={scaleY(from.y)}
              x2={scaleX(to.x)}
              y2={scaleY(to.y)}
              stroke="#666"
              strokeWidth={bond.order === 2 ? 2 : 1}
            />
          );
        })}
        {/* Atoms */}
        {atoms.map((atom, i) => (
          <g key={i}>
            <circle
              cx={scaleX(atom.x)}
              cy={scaleY(atom.y)}
              r="4"
              fill={elementColors[atom.element] || elementColors.default}
              stroke="#000"
              strokeWidth="0.5"
            />
            <text
              x={scaleX(atom.x)}
              y={scaleY(atom.y) + 1}
              textAnchor="middle"
              fontSize="3"
              fill="#fff"
            >
              {atom.element}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function GraphVisualization({
  graph,
}: {
  graph: {
    nodes: Array<{ id: string; label: string; type?: string }>;
    edges: Array<{ source: string; target: string; type?: string }>;
  };
}) {
  // Simple force-directed-like layout (static positions for demo)
  const nodePositions = useMemo(() => {
    const positions: Record<string, { x: number; y: number }> = {};
    const n = graph.nodes.length;
    graph.nodes.forEach((node, i) => {
      const angle = (2 * Math.PI * i) / n;
      positions[node.id] = {
        x: 50 + 35 * Math.cos(angle),
        y: 50 + 35 * Math.sin(angle),
      };
    });
    return positions;
  }, [graph.nodes]);

  return (
    <div className="w-full h-full p-4">
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {/* Edges */}
        {graph.edges.map((edge, i) => {
          const from = nodePositions[edge.source];
          const to = nodePositions[edge.target];
          if (!from || !to) return null;
          return (
            <line
              key={i}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="#666"
              strokeWidth="0.5"
              markerEnd="url(#arrowhead)"
            />
          );
        })}
        {/* Arrow marker */}
        <defs>
          <marker
            id="arrowhead"
            markerWidth="10"
            markerHeight="7"
            refX="10"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 10 3.5, 0 7" fill="#666" />
          </marker>
        </defs>
        {/* Nodes */}
        {graph.nodes.map((node) => {
          const pos = nodePositions[node.id];
          return (
            <g key={node.id}>
              <circle cx={pos.x} cy={pos.y} r="5" fill="#3b82f6" />
              <text
                x={pos.x}
                y={pos.y + 10}
                textAnchor="middle"
                fontSize="4"
                fill="currentColor"
              >
                {node.label.slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ============================================================================
// VISUALIZATION DISPATCHER
// ============================================================================

function VisualizationRenderer({
  domainId,
  visualizationType,
  data,
  config,
}: {
  domainId: DomainId;
  visualizationType: VisualizationType;
  data: VisualizationData;
  config?: VisualizationConfig;
}) {
  // Handle specialized 3D visualizations for physics
  if (domainId === 'physics') {
    switch (visualizationType) {
      case 'volume_render':
        if (data.fields3D?.densityProfile) {
          return (
            <div className="w-full h-[400px]">
              <Suspense fallback={<VisualizationSkeleton />}>
                <FusionReactorVisualizer />
              </Suspense>
            </div>
          );
        }
        break;
      case 'surface_3d':
        return (
          <div className="w-full h-[400px]">
            <Suspense fallback={<VisualizationSkeleton />}>
              <SpacetimeCurvature />
            </Suspense>
          </div>
        );
    }
  }

  // Handle common visualization types
  switch (visualizationType) {
    case 'line_chart':
    case 'time_series':
      if (data.timeSeries) {
        const firstSeries = Object.entries(data.timeSeries)[0];
        if (firstSeries) {
          const [key, seriesData] = firstSeries;
          return (
            <LineChartVisualization
              data={{ times: seriesData.times, values: seriesData.values }}
              yLabel={key}
              unit={seriesData.unit}
            />
          );
        }
      }
      break;

    case 'heatmap':
    case 'contour':
    case 'density_2d':
      if (data.fields2D) {
        const firstField = Object.entries(data.fields2D)[0];
        if (firstField) {
          const [, fieldData] = firstField;
          return (
            <HeatmapVisualization
              data={fieldData.data}
              xRange={fieldData.xRange}
              yRange={fieldData.yRange}
              colorMap={config?.colorMap as string}
            />
          );
        }
      }
      break;

    case 'molecular_structure':
    case 'protein_ribbon':
      if (data.structures) {
        const firstStructure = Object.values(data.structures)[0];
        if (firstStructure) {
          return <MolecularStructureVisualization structure={firstStructure} />;
        }
      }
      break;

    case 'force_directed_graph':
    case 'hierarchical_graph':
    case 'reaction_network':
      if (data.graph) {
        return <GraphVisualization graph={data.graph} />;
      }
      break;
  }

  // Default: show scalars if available
  if (data.scalars && Object.keys(data.scalars).length > 0) {
    return <ScalarDisplay scalars={data.scalars} />;
  }

  // Fallback message
  return (
    <div className="w-full h-[200px] flex items-center justify-center text-muted-foreground">
      No visualization available for this data type
    </div>
  );
}

// ============================================================================
// UNIFIED VISUALIZER MAIN COMPONENT
// ============================================================================

export function UnifiedVisualizer({
  domainId,
  visualizationType,
  data,
  config,
  title,
  description,
  className,
  onExport,
  onFullscreen,
}: UnifiedVisualizerProps) {
  const [activeTab, setActiveTab] = useState<string>('main');

  // Determine available visualization tabs based on data
  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: string; label: string; icon: React.ReactNode }> = [];

    if (data.scalars && Object.keys(data.scalars).length > 0) {
      tabs.push({ id: 'scalars', label: 'Values', icon: <BarChart3 className="h-4 w-4" /> });
    }
    if (data.timeSeries && Object.keys(data.timeSeries).length > 0) {
      tabs.push({ id: 'timeSeries', label: 'Time Series', icon: <LineChart className="h-4 w-4" /> });
    }
    if (data.fields2D && Object.keys(data.fields2D).length > 0) {
      tabs.push({ id: 'fields2D', label: '2D Fields', icon: <Grid3X3 className="h-4 w-4" /> });
    }
    if (data.fields3D && Object.keys(data.fields3D).length > 0) {
      tabs.push({ id: 'fields3D', label: '3D Fields', icon: <Box className="h-4 w-4" /> });
    }
    if (data.structures && Object.keys(data.structures).length > 0) {
      tabs.push({ id: 'structures', label: 'Structures', icon: <Atom className="h-4 w-4" /> });
    }
    if (data.graph) {
      tabs.push({ id: 'graph', label: 'Network', icon: <Share2 className="h-4 w-4" /> });
    }

    return tabs;
  }, [data]);

  const getDomainBadgeColor = useCallback((domain: DomainId) => {
    switch (domain) {
      case 'physics':
        return 'bg-blue-500';
      case 'biology':
        return 'bg-green-500';
      case 'chemistry':
        return 'bg-purple-500';
      case 'materials_science':
        return 'bg-orange-500';
      case 'earth_science':
        return 'bg-amber-500';
      default:
        return 'bg-gray-500';
    }
  }, []);

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">{title || 'Visualization'}</CardTitle>
            <Badge variant="outline" className={getDomainBadgeColor(domainId)}>
              {domainId}
            </Badge>
          </div>
          {description && (
            <CardDescription className="mt-1">{description}</CardDescription>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onExport && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-1" />
                  Export
                  <ChevronDown className="h-4 w-4 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => onExport('png')}>
                  Export as PNG
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExport('svg')}>
                  Export as SVG
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExport('json')}>
                  Export Data (JSON)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {onFullscreen && (
            <Button variant="outline" size="sm" onClick={onFullscreen}>
              <Maximize2 className="h-4 w-4" />
            </Button>
          )}
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {availableTabs.length > 1 ? (
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="main">Main</TabsTrigger>
              {availableTabs.map((tab) => (
                <TabsTrigger key={tab.id} value={tab.id} className="gap-1">
                  {tab.icon}
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="main" className="mt-4">
              <VisualizationRenderer
                domainId={domainId}
                visualizationType={visualizationType}
                data={data}
                config={config}
              />
            </TabsContent>
            {availableTabs.map((tab) => (
              <TabsContent key={tab.id} value={tab.id} className="mt-4">
                {tab.id === 'scalars' && data.scalars && (
                  <ScalarDisplay scalars={data.scalars} />
                )}
                {tab.id === 'timeSeries' && data.timeSeries && (
                  <div className="grid gap-4">
                    {Object.entries(data.timeSeries).map(([key, series]) => (
                      <div key={key}>
                        <div className="text-sm font-medium mb-2 capitalize">
                          {key.replace(/_/g, ' ')}
                        </div>
                        <div className="h-[200px] border rounded-lg">
                          <LineChartVisualization
                            data={{ times: series.times, values: series.values }}
                            yLabel={key}
                            unit={series.unit}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {tab.id === 'fields2D' && data.fields2D && (
                  <div className="grid gap-4">
                    {Object.entries(data.fields2D).map(([key, field]) => (
                      <div key={key}>
                        <div className="text-sm font-medium mb-2 capitalize">
                          {key.replace(/_/g, ' ')}
                        </div>
                        <div className="h-[300px] border rounded-lg">
                          <HeatmapVisualization
                            data={field.data}
                            xRange={field.xRange}
                            yRange={field.yRange}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {tab.id === 'structures' && data.structures && (
                  <div className="grid gap-4">
                    {Object.entries(data.structures).map(([key, structure]) => (
                      <div key={key}>
                        <div className="text-sm font-medium mb-2 capitalize">
                          {key.replace(/_/g, ' ')}
                        </div>
                        <div className="h-[300px] border rounded-lg">
                          <MolecularStructureVisualization structure={structure} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {tab.id === 'graph' && data.graph && (
                  <div className="h-[400px] border rounded-lg">
                    <GraphVisualization graph={data.graph} />
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          <VisualizationRenderer
            domainId={domainId}
            visualizationType={visualizationType}
            data={data}
            config={config}
          />
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// HELPER: Auto-select visualization from hints
// ============================================================================

export function selectVisualization(
  hints: VisualizationHint[],
  data: VisualizationData
): { type: VisualizationType; config: VisualizationConfig } | null {
  // First, try to use provided hints
  for (const hint of hints) {
    if (hint.outputField in (data.timeSeries || {})) {
      return { type: hint.recommendedVisualization, config: hint.config };
    }
    if (hint.outputField in (data.fields2D || {})) {
      return { type: hint.recommendedVisualization, config: hint.config };
    }
    if (hint.outputField in (data.structures || {})) {
      return { type: hint.recommendedVisualization, config: hint.config };
    }
  }

  // Auto-detect based on data
  if (data.fields3D && Object.keys(data.fields3D).length > 0) {
    return { type: 'volume_render', config: { colorMap: 'viridis' } };
  }
  if (data.fields2D && Object.keys(data.fields2D).length > 0) {
    return { type: 'heatmap', config: { colorMap: 'viridis' } };
  }
  if (data.timeSeries && Object.keys(data.timeSeries).length > 0) {
    return { type: 'line_chart', config: { showGrid: true } };
  }
  if (data.structures && Object.keys(data.structures).length > 0) {
    return { type: 'molecular_structure', config: { style: 'ball-and-stick' } };
  }
  if (data.graph) {
    return { type: 'force_directed_graph', config: {} };
  }

  return null;
}

export default UnifiedVisualizer;
