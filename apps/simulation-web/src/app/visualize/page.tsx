'use client';

import { useState, useMemo } from 'react';
import { useQuery, QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  VTKDataViewer,
  VolumeViewer,
  HeatMap2D,
  GeodesicViz,
  casimirDataToVTK,
  fdtdWaveToVTK,
  vacuumFieldToVTK,
  type CasimirGeometry,
} from '@/components/visualization';
import type { SimulationData } from '@/components/visualization/vtk-viewer-client';
import { simulations, visualizations, vacuumSimulations, type Simulation, type Visualization } from '@/lib/api';
import { formatNumber } from '@/lib/utils';
import {
  Box,
  Layers,
  Activity,
  Download,
  RotateCcw,
  Camera,
  Maximize2,
  RefreshCw,
  Eye,
  Loader2,
} from 'lucide-react';

const queryClient = new QueryClient();

interface VisualizationPreset {
  id: string;
  name: string;
  type: 'vtk' | 'volume' | '2d' | 'geodesic';
  description: string;
  dataSource: 'casimir' | 'vacuum-field' | 'warp-metric' | 'fdtd' | 'custom';
  params?: Record<string, unknown>;
}

const presets: VisualizationPreset[] = [
  {
    id: 'vacuum-field-3d',
    name: 'Vacuum Energy Field',
    type: 'volume',
    description: '3D volume rendering of vacuum energy density distribution',
    dataSource: 'vacuum-field',
    params: { gridResolution: 64, massDistribution: 'spherical', mass: 1e-10, fieldExtent: 1e-6 },
  },
  {
    id: 'casimir-plates',
    name: 'Casimir Configuration',
    type: 'vtk',
    description: 'Parallel plate arrangement with pressure field visualization',
    dataSource: 'casimir',
    params: { geometry: 'parallel_plate', gap_nm: 100, material: 'gold' },
  },
  {
    id: 'casimir-sphere',
    name: 'Sphere-Plate Casimir',
    type: 'vtk',
    description: 'Sphere-plate Casimir force with proximity visualization',
    dataSource: 'casimir',
    params: { geometry: 'sphere_plate', gap_nm: 50, sphereRadius: 1000 },
  },
  {
    id: 'fdtd-wave',
    name: 'FDTD Wave Propagation',
    type: 'vtk',
    description: 'Electromagnetic wave propagation from point source',
    dataSource: 'fdtd',
    params: { nx: 100, ny: 100, dx_nm: 10, steps: 500 },
  },
  {
    id: 'warp-metric',
    name: 'Warp Bubble Geometry',
    type: 'geodesic',
    description: 'Alcubierre metric spacetime curvature visualization',
    dataSource: 'warp-metric',
    params: { bubbleRadius: 10, wallThickness: 1, velocity: 0.1 },
  },
  {
    id: 'vacuum-toroidal',
    name: 'Toroidal Vacuum Field',
    type: 'volume',
    description: 'Vacuum energy density around toroidal mass distribution',
    dataSource: 'vacuum-field',
    params: { gridResolution: 64, massDistribution: 'toroidal', mass: 1e-10, fieldExtent: 1e-6 },
  },
];

function VisualizePageContent() {
  const [activePreset, setActivePreset] = useState<VisualizationPreset | null>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'geodesic' | 'volume'>('3d');
  const [colormap, setColormap] = useState<'coolToWarm' | 'rainbow' | 'plasma' | 'viridis' | 'grayscale'>('coolToWarm');
  const [opacity, setOpacity] = useState(0.8);
  const [showGrid, setShowGrid] = useState(true);
  const [animationTime, setAnimationTime] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [selectedVisualizationId, setSelectedVisualizationId] = useState<string | null>(null);

  const { data: simulationsData, isLoading: simulationsLoading } = useQuery({
    queryKey: ['simulations-completed'],
    queryFn: () => simulations.list(),
    select: (data) => data.data?.filter(s => s.status === 'completed'),
  });

  const { data: savedVisualizationsData, isLoading: visualizationsLoading, refetch: refetchVisualizations } = useQuery({
    queryKey: ['visualizations'],
    queryFn: () => visualizations.list({ limit: 20 }),
  });

  const selectedVisualization = savedVisualizationsData?.data?.find(v => v.id === selectedVisualizationId);

  const presetVTKData = useMemo((): SimulationData | null => {
    if (!activePreset) return null;

    switch (activePreset.dataSource) {
      case 'casimir':
        const casimirParams = activePreset.params as { geometry: CasimirGeometry; gap_nm: number; sphereRadius?: number };
        return casimirDataToVTK(
          (casimirParams.gap_nm || 100) * 1e-9,
          1e-6,
          1000,
          30,
          casimirParams.geometry || 'parallel_plate',
          { sphereRadius: (casimirParams.sphereRadius || 1000) * 1e-9 }
        );

      case 'fdtd':
        const fdtdParams = activePreset.params as { nx: number; ny: number; dx_nm: number };
        return fdtdWaveToVTK({
          nx: fdtdParams.nx || 100,
          ny: fdtdParams.ny || 100,
          dx_nm: fdtdParams.dx_nm || 10,
          timeStep: animationTime,
          maxAmplitude: 1.0,
          wavelengthCells: 10,
        });

      case 'vacuum-field':
        const vfParams = activePreset.params as {
          gridResolution: number;
          massDistribution: 'spherical' | 'toroidal' | 'cylindrical' | 'custom';
          mass: number;
          fieldExtent: number;
        };
        return vacuumFieldToVTK({
          gridResolution: vfParams.gridResolution || 64,
          massDistribution: vfParams.massDistribution || 'spherical',
          mass: vfParams.mass || 1e-10,
          fieldExtent: vfParams.fieldExtent || 1e-6,
        });

      default:
        return null;
    }
  }, [activePreset, animationTime]);

  const handlePresetSelect = (preset: VisualizationPreset) => {
    setActivePreset(preset);
    setSelectedVisualizationId(null);
    setViewMode(preset.type === 'volume' ? 'volume' : preset.type === 'geodesic' ? 'geodesic' : '3d');
    setAnimationTime(0);
    setIsAnimating(false);
  };

  const handleLoadVisualization = (viz: Visualization) => {
    setSelectedVisualizationId(viz.id);
    setActivePreset(null);
    if (viz.colorMap) {
      setColormap(viz.colorMap as typeof colormap);
    }
  };

  const colormapGradients: Record<string, string> = {
    coolToWarm: 'from-blue-600 via-white to-red-600',
    rainbow: 'from-violet-600 via-green-400 to-red-500',
    plasma: 'from-blue-900 via-purple-500 to-yellow-300',
    viridis: 'from-purple-900 via-green-500 to-yellow-300',
    grayscale: 'from-black via-gray-500 to-white',
  };

  return (
    <div className="container px-4 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8">
      <div className="simulation-header">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Visualize</h1>
        <p className="text-sm sm:text-base text-muted-foreground page-description">
          Interactive 3D visualization with VTK.js. Explore simulation results in real-time.
        </p>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-4 landscape-grid-horizontal">
        {/* Controls sidebar */}
        <div className="lg:col-span-1 space-y-4">
          {/* Presets */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Visualization Presets</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handlePresetSelect(preset)}
                  className={`w-full text-left p-3 rounded-md transition-colors ${
                    activePreset?.id === preset.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{preset.name}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${
                      activePreset?.id === preset.id
                        ? 'bg-primary-foreground/20'
                        : 'bg-muted'
                    }`}>
                      {preset.type}
                    </span>
                  </div>
                  <p className={`text-xs mt-1 ${
                    activePreset?.id === preset.id
                      ? 'text-primary-foreground/70'
                      : 'text-muted-foreground'
                  }`}>
                    {preset.description}
                  </p>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Saved Visualizations */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Saved</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => refetchVisualizations()}>
                  <RefreshCw className="h-3 w-3" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {visualizationsLoading ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : savedVisualizationsData?.data && savedVisualizationsData.data.length > 0 ? (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {savedVisualizationsData.data.map((viz) => (
                    <button
                      key={viz.id}
                      onClick={() => handleLoadVisualization(viz)}
                      className={`w-full text-left p-2 rounded-md transition-colors text-sm ${
                        selectedVisualizationId === viz.id
                          ? 'bg-primary text-primary-foreground'
                          : 'hover:bg-muted'
                      }`}
                    >
                      <div className="font-medium truncate">{viz.name}</div>
                      <div className="text-xs opacity-70">{viz.type}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No saved visualizations
                </p>
              )}
            </CardContent>
          </Card>

          {/* Rendering options */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Rendering Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Colormap</label>
                <select
                  value={colormap}
                  onChange={(e) => setColormap(e.target.value as typeof colormap)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="coolToWarm">Cool-Warm</option>
                  <option value="rainbow">Rainbow</option>
                  <option value="plasma">Plasma</option>
                  <option value="viridis">Viridis</option>
                  <option value="grayscale">Grayscale</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium flex items-center justify-between">
                  <span>Opacity</span>
                  <span className="text-xs text-muted-foreground">{(opacity * 100).toFixed(0)}%</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => setOpacity(parseFloat(e.target.value))}
                  className="mt-1 w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>

              {activePreset?.dataSource === 'fdtd' && (
                <div>
                  <label className="text-sm font-medium flex items-center justify-between">
                    <span>Animation Time</span>
                    <span className="text-xs text-muted-foreground">{(animationTime * 100).toFixed(0)}%</span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={animationTime}
                    onChange={(e) => setAnimationTime(parseFloat(e.target.value))}
                    className="mt-1 w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>
              )}

              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Show Grid</label>
                <button
                  onClick={() => setShowGrid(!showGrid)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    showGrid ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      showGrid ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Data info */}
          {(activePreset || selectedVisualization) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Data Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Source</span>
                  <span className="font-mono text-xs">{activePreset?.dataSource || selectedVisualization?.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <span>{activePreset?.type?.toUpperCase() || 'VTK'}</span>
                </div>
                {presetVTKData && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Points</span>
                      <span>{presetVTKData.points.length.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Cells</span>
                      <span>{presetVTKData.cells.length.toLocaleString()}</span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Main visualization area */}
        <div className="lg:col-span-3">
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as typeof viewMode)}>
                  <TabsList>
                    <TabsTrigger value="3d" className="gap-1">
                      <Box className="h-4 w-4" />
                      3D Surface
                    </TabsTrigger>
                    <TabsTrigger value="volume" className="gap-1">
                      <Layers className="h-4 w-4" />
                      Volume
                    </TabsTrigger>
                    <TabsTrigger value="2d" className="gap-1">
                      <Activity className="h-4 w-4" />
                      2D Slice
                    </TabsTrigger>
                    <TabsTrigger value="geodesic" className="gap-1">
                      <Activity className="h-4 w-4" />
                      Geodesics
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" title="Reset Camera">
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" title="Screenshot">
                    <Camera className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" title="Fullscreen">
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4">
              {activePreset || selectedVisualization ? (
                <div className="space-y-4">
                  {viewMode === '3d' && presetVTKData && (
                    <VTKDataViewer
                      data={presetVTKData}
                      colorMap={colormap}
                      showScalarBar={true}
                      className="h-[600px] rounded-md border vtk-viewer-landscape simulation-viz-container"
                    />
                  )}

                  {viewMode === 'volume' && (
                    <div className="h-[600px] w-full rounded-md border bg-black vtk-viewer-landscape simulation-viz-container">
                      <VolumeViewer experimentId={activePreset?.id || selectedVisualizationId} />
                    </div>
                  )}

                  {viewMode === '2d' && (
                    <div className="h-[600px] w-full vtk-viewer-landscape simulation-viz-container">
                      <HeatMap2D experimentId={activePreset?.id || selectedVisualizationId} />
                    </div>
                  )}

                  {viewMode === 'geodesic' && (
                    <div className="h-[600px] w-full rounded-md border vtk-viewer-landscape simulation-viz-container">
                      <GeodesicViz experimentId={activePreset?.id || selectedVisualizationId} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-[600px] w-full flex items-center justify-center rounded-md border bg-muted/30 vtk-viewer-landscape">
                  <div className="text-center text-muted-foreground">
                    <Box className="mx-auto h-16 w-16 mb-4 opacity-50" />
                    <p className="text-lg font-medium">No visualization selected</p>
                    <p className="text-sm mt-1">Choose a preset or saved visualization to begin</p>
                  </div>
                </div>
              )}
            </CardContent>

            {/* Color scale legend */}
            {(activePreset || selectedVisualization) && (
              <div className="p-4 border-t">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Color Scale</span>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs">min</span>
                    <div className={`h-3 w-48 rounded bg-gradient-to-r ${colormapGradients[colormap]}`} />
                    <span className="font-mono text-xs">max</span>
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Completed Simulations */}
          {simulationsData && simulationsData.length > 0 && (
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-lg">Completed Simulations</CardTitle>
                <CardDescription>Click to visualize results</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                  {simulationsData.slice(0, 6).map((sim) => (
                    <button
                      key={sim.id}
                      onClick={() => {
                        setActivePreset({
                          id: sim.id,
                          name: sim.name,
                          type: 'vtk',
                          description: `${sim.type} simulation`,
                          dataSource: sim.type === 'casimir' ? 'casimir' : 'fdtd',
                          params: sim.parameters,
                        });
                        setSelectedVisualizationId(null);
                      }}
                      className="p-3 border rounded-lg text-left hover:bg-muted transition-colors"
                    >
                      <div className="font-medium text-sm truncate">{sim.name}</div>
                      <div className="text-xs text-muted-foreground capitalize">{sim.type}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(sim.createdAt).toLocaleDateString()}
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VisualizePage() {
  return (
    <QueryClientProvider client={queryClient}>
      <VisualizePageContent />
    </QueryClientProvider>
  );
}
