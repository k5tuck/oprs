'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { simulations, visualizations, type Simulation, type VisualizationListItem, type Visualization, type PlateShapeType, type PlateShape } from '@/lib/api';
import { formatNumber, cn } from '@/lib/utils';
import { useRightSidebar } from '@/components/right-sidebar';
import { SimulationSidebarContent } from '@/components/sidebar-content';
import { SpacetimeCurvature } from '@/components/visualizations/spacetime-curvature';
import {
  VTKViewer,
  casimirDataToVTK,
  fdtdWaveToVTK,
  fdtdSnapshotToVTK,
  fdtdFrameToVTK,
  casimirFieldToVTK,
  type SimulationData,
  type CasimirGeometry,
} from '@/components/visualization';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';
import {
  Atom,
  Calculator,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  RefreshCw,
  Box,
  Save,
  Download,
  Eye,
  FolderOpen,
  FileCode,
  FileSpreadsheet,
  FileText,
  ChevronDown,
} from 'lucide-react';

export default function SimulationsPage() {
  const queryClient = useQueryClient();
  const { setContent, open } = useRightSidebar();

  const [casimirParams, setCasimirParams] = useState({
    geometry: 'parallel_plate' as 'parallel_plate' | 'sphere_plate' | 'cylinder' | 'asymmetric_plates',
    gap_nm: 100,
    material: 'gold',
    temperature_k: 0,
    // Sphere-plate specific
    sphere_radius_nm: 1000,
    // Cylinder specific
    inner_radius_nm: 100,
    outer_radius_nm: 200,
    length_nm: 10000,
    // Asymmetric plates specific
    left_shape: { type: 'square' as PlateShapeType, side_m: 0.001 } as PlateShape,
    right_shape: { type: 'square' as PlateShapeType, side_m: 0.001 } as PlateShape,
  });

  const [fdtdParams, setFdtdParams] = useState({
    name: 'My Simulation',
    nx: 100,
    ny: 100,
    dx_nm: 10,
    steps: 1000,
    boundary: 'abc' as const,
  });

  // Casimir sweep data for visualization
  const [casimirSweep, setCasimirSweep] = useState<
    Array<{ gap_nm: number; force_pa: number; energy_j_m2: number }>
  >([]);

  const { data: materialsData } = useQuery({
    queryKey: ['materials'],
    queryFn: () => simulations.getMaterials(),
  });

  const { data: simulationsData, refetch: refetchSimulations } = useQuery({
    queryKey: ['simulations'],
    queryFn: () => simulations.list(),
    refetchInterval: (query) => {
      // Refetch every 2s if any simulation is running
      const data = query.state.data?.data;
      if (data?.some((s) => s.status === 'running' || s.status === 'pending')) {
        return 2000;
      }
      return false;
    },
  });

  const casimirMutation = useMutation({
    mutationFn: simulations.calculateCasimir,
    onSuccess: (data) => {
      if (data.data) {
        setCasimirSweep((prev) => {
          const newPoint = {
            gap_nm: data.data!.gap_nm,
            force_pa: Math.abs(data.data!.force_per_area_pa),
            energy_j_m2: Math.abs(data.data!.energy_per_area_j_m2),
          };
          // Add new point and sort by gap
          const updated = [...prev.filter((p) => p.gap_nm !== newPoint.gap_nm), newPoint];
          return updated.sort((a, b) => a.gap_nm - b.gap_nm);
        });
        // Auto-select the new simulation to show its visualization
        if (data.data.id) {
          setSelectedSimId(data.data.id);
          setShow3DViewer(true);
        }
        refetchSimulations();
      }
    },
  });

  const fdtdMutation = useMutation({
    mutationFn: simulations.createFDTD,
    onSuccess: (data) => {
      // Auto-select the new FDTD simulation
      if (data.data?.id) {
        setSelectedSimId(data.data.id);
      }
      refetchSimulations();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: simulations.delete,
    onSuccess: () => {
      refetchSimulations();
    },
  });

  const handleCasimirCalculation = () => {
    casimirMutation.mutate(casimirParams);
  };

  const handleCasimirSweep = async () => {
    // Calculate force at multiple gap distances
    const gaps = [10, 20, 50, 100, 200, 500, 1000];
    setCasimirSweep([]);
    for (const gap_nm of gaps) {
      await casimirMutation.mutateAsync({ ...casimirParams, gap_nm });
    }
  };

  const handleFdtdSimulation = () => {
    fdtdMutation.mutate(fdtdParams);
  };

  // Get the selected simulation for viewing results
  const [selectedSimId, setSelectedSimId] = useState<string | null>(null);
  const selectedSim = simulationsData?.data?.find((s) => s.id === selectedSimId);

  // 3D Visualization state
  const [show3DViewer, setShow3DViewer] = useState(false);
  const [colorMap, setColorMap] = useState<'coolToWarm' | 'rainbow' | 'grayscale' | 'plasma'>('coolToWarm');
  const [selectedVizId, setSelectedVizId] = useState<string | null>(null);
  const [loadedVizData, setLoadedVizData] = useState<SimulationData | null>(null);
  const [exportingVizId, setExportingVizId] = useState<string | null>(null);
  const [exportDropdownOpen, setExportDropdownOpen] = useState<string | null>(null);

  // FDTD Animation state
  const [fdtdAnimationTime, setFdtdAnimationTime] = useState(0);
  const [fdtdIsPlaying, setFdtdIsPlaying] = useState(false);
  const [fdtdAnimationSpeed, setFdtdAnimationSpeed] = useState(1);
  const animationRef = useRef<number | null>(null);

  // Animation loop for FDTD visualization
  useEffect(() => {
    if (!fdtdIsPlaying) {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      return;
    }

    let lastTime = performance.now();
    const animate = (currentTime: number) => {
      const deltaTime = (currentTime - lastTime) / 1000; // Convert to seconds
      lastTime = currentTime;

      setFdtdAnimationTime((prev) => {
        const newTime = prev + deltaTime * fdtdAnimationSpeed * 0.5;
        // Loop animation between 0 and 1
        return newTime > 1 ? 0 : newTime;
      });

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [fdtdIsPlaying, fdtdAnimationSpeed]);

  // Reset animation when simulation changes
  useEffect(() => {
    setFdtdAnimationTime(0);
    setFdtdIsPlaying(false);
  }, [selectedSimId]);

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-export-dropdown]')) {
        setExportDropdownOpen(null);
      }
    };
    if (exportDropdownOpen) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [exportDropdownOpen]);

  // Auto-show 3D viewer when a completed simulation is selected
  useEffect(() => {
    if (selectedSim && selectedSim.status === 'completed') {
      setShow3DViewer(true);
    }
  }, [selectedSim]);

  // Saved visualizations query
  const { data: savedVisualizationsData, refetch: refetchVisualizations } = useQuery({
    queryKey: ['visualizations'],
    queryFn: () => visualizations.list({ limit: 50 }),
  });

  // Save visualization mutation
  const saveVisualizationMutation = useMutation({
    mutationFn: async (data: { name: string; meshData: SimulationData; type: 'casimir_pressure' | 'fdtd_field'; simulationId?: string }) => {
      return visualizations.create({
        name: data.name,
        type: data.type,
        simulationId: data.simulationId,
        meshData: data.meshData,
        colorMap,
        tags: [data.type],
      });
    },
    onSuccess: () => {
      refetchVisualizations();
    },
  });

  // Delete visualization mutation
  const deleteVisualizationMutation = useMutation({
    mutationFn: visualizations.delete,
    onSuccess: () => {
      refetchVisualizations();
      if (selectedVizId) {
        setSelectedVizId(null);
        setLoadedVizData(null);
      }
    },
  });

  // Update sidebar content when simulation is selected
  useEffect(() => {
    if (selectedSim) {
      setContent(
        <SimulationSidebarContent
          simulation={{
            id: selectedSim.id,
            name: selectedSim.name,
            type: selectedSim.type as 'casimir' | 'fdtd',
            status: selectedSim.status as 'pending' | 'running' | 'completed' | 'failed',
            progress: selectedSim.progress,
            results: selectedSim.results,
            parameters: selectedSim.parameters,
            errorMessage: selectedSim.errorMessage,
          }}
          onDelete={() => {
            deleteMutation.mutate(selectedSim.id);
            setSelectedSimId(null);
          }}
          onViewVisualization={() => setShow3DViewer(!show3DViewer)}
          onSaveVisualization={() => {
            if (selectedSim.type === 'casimir') {
              handleSaveVisualization('casimir');
            } else {
              handleSaveVisualization('fdtd');
            }
          }}
          isVisualizationVisible={show3DViewer}
          isSaving={saveVisualizationMutation.isPending}
        />
      );
      open();
    }
  }, [selectedSim, show3DViewer, saveVisualizationMutation.isPending]);

  // Load visualization handler
  const handleLoadVisualization = async (vizId: string) => {
    try {
      const result = await visualizations.get(vizId);
      if (result.success && result.data) {
        setSelectedVizId(vizId);
        setLoadedVizData(result.data.meshData as SimulationData);
        setColorMap((result.data.colorMap as typeof colorMap) || 'coolToWarm');
        setShow3DViewer(true);
      }
    } catch (error) {
      console.error('Failed to load visualization:', error);
    }
  };

  // Save current visualization handler
  const handleSaveVisualization = (type: 'casimir' | 'fdtd') => {
    const meshData = type === 'casimir' ? casimirVTKData : fdtdVTKData;
    if (!meshData) return;

    const name = type === 'casimir'
      ? `Casimir ${casimirParams.geometry} - ${casimirParams.gap_nm}nm`
      : `FDTD ${selectedSim?.name || 'Simulation'}`;

    saveVisualizationMutation.mutate({
      name,
      meshData,
      type: type === 'casimir' ? 'casimir_pressure' : 'fdtd_field',
      simulationId: type === 'fdtd' ? selectedSim?.id : undefined,
    });
  };

  // Export handlers for ParaView/OpenFOAM
  const handleExportOpenFOAM = async (vizId: string) => {
    setExportingVizId(vizId);
    try {
      const result = await visualizations.exportOpenFOAM(vizId);
      if (result.success && result.data) {
        // Create a zip-like download with all files
        const files = result.data.files;
        const content = Object.entries(files)
          .map(([name, data]) => `=== ${name} ===\n${data}\n\n`)
          .join('');

        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `openfoam_case_${vizId.slice(0, 8)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Export OpenFOAM error:', error);
    } finally {
      setExportingVizId(null);
      setExportDropdownOpen(null);
    }
  };

  // Generate VTK data from current Casimir parameters (after new calculation)
  // Uses real field_distribution data from backend if available
  const casimirVTKData = useMemo(() => {
    if (!casimirMutation.data?.data) return null;
    const resultData = casimirMutation.data.data;

    // Check if we have real field distribution data from the backend
    if (resultData.field_distribution &&
        resultData.field_dimensions &&
        resultData.field_z_layers) {
      return casimirFieldToVTK(
        resultData.field_distribution,
        resultData.field_dimensions,
        resultData.field_z_layers
      );
    }

    // Fall back to synthetic visualization
    const plateSize = 1e-6; // 1 micron visualization scale
    const geometry = casimirParams.geometry as CasimirGeometry;
    return casimirDataToVTK(
      casimirParams.gap_nm * 1e-9,
      plateSize,
      Math.abs(resultData.force_per_area_pa),
      20,
      geometry,
      {
        sphereRadius: casimirParams.sphere_radius_nm * 1e-9,
        innerRadius: casimirParams.inner_radius_nm * 1e-9,
        outerRadius: casimirParams.outer_radius_nm * 1e-9,
        length: casimirParams.length_nm * 1e-9,
        leftShapeType: casimirParams.left_shape.type,
        rightShapeType: casimirParams.right_shape.type,
      }
    );
  }, [casimirMutation.data?.data, casimirParams]);

  // Generate VTK data from a selected Casimir simulation in history
  // Uses real field_distribution data from backend if available
  const selectedCasimirVTKData = useMemo(() => {
    if (!selectedSim || selectedSim.type !== 'casimir' || selectedSim.status !== 'completed') return null;
    if (!selectedSim.results?.force_per_area_pa) return null;

    // Check if we have real field distribution data from the backend
    const results = selectedSim.results;
    if (results.field_distribution &&
        results.field_dimensions &&
        results.field_z_layers) {
      return casimirFieldToVTK(
        results.field_distribution,
        results.field_dimensions as [number, number],
        results.field_z_layers
      );
    }

    // Fall back to synthetic visualization
    const plateSize = 1e-6; // 1 micron visualization scale
    const gap_nm = (selectedSim.parameters?.gap_nm as number | undefined) ?? 100;
    const gap_m = (results.gap_m as number | undefined) ?? gap_nm * 1e-9;
    const geometry = ((selectedSim.parameters?.geometry as string) || 'parallel_plate') as CasimirGeometry;
    return casimirDataToVTK(
      gap_m,
      plateSize,
      Math.abs(results.force_per_area_pa ?? 0),
      20,
      geometry,
      {
        sphereRadius: (selectedSim.parameters?.sphere_radius_nm as number | undefined) ? (selectedSim.parameters.sphere_radius_nm as number) * 1e-9 : undefined,
        innerRadius: (selectedSim.parameters?.inner_radius_nm as number | undefined) ? (selectedSim.parameters.inner_radius_nm as number) * 1e-9 : undefined,
        outerRadius: (selectedSim.parameters?.outer_radius_nm as number | undefined) ? (selectedSim.parameters.outer_radius_nm as number) * 1e-9 : undefined,
        length: (selectedSim.parameters?.length_nm as number | undefined) ? (selectedSim.parameters.length_nm as number) * 1e-9 : undefined,
        leftShapeType: (selectedSim.parameters?.left_shape as { type?: string } | undefined)?.type,
        rightShapeType: (selectedSim.parameters?.right_shape as { type?: string } | undefined)?.type,
      }
    );
  }, [selectedSim]);

  // Generate VTK data from FDTD simulation
  // Uses real field_snapshot data from backend if available, falls back to synthetic wave visualization
  const fdtdVTKData = useMemo(() => {
    if (!selectedSim || selectedSim.type !== 'fdtd' || selectedSim.status !== 'completed') return null;

    // Get simulation parameters
    const nx = (selectedSim.config?.nx ?? selectedSim.parameters?.nx ?? 50) as number;
    const ny = (selectedSim.config?.ny ?? selectedSim.parameters?.ny ?? 50) as number;
    const dx_nm = (selectedSim.config?.dx_nm ?? selectedSim.parameters?.dx_nm ?? 10) as number;
    const maxEField = selectedSim.results?.max_e_field ?? 1.0;

    // Check if we have real field data from the backend
    const hasFieldFrames = selectedSim.results?.field_frames && selectedSim.results.field_frames.length > 0;
    const hasFieldSnapshot = selectedSim.results?.field_snapshot && selectedSim.results.field_snapshot.length > 0;
    const fieldDimensions = selectedSim.results?.field_dimensions ?? [nx, ny] as [number, number];

    // Use animation frames if available
    if (hasFieldFrames && selectedSim.results?.field_frames) {
      const frameCount = selectedSim.results.field_frames.length;
      const frameIndex = Math.min(
        Math.floor(fdtdAnimationTime * frameCount),
        frameCount - 1
      );
      const frame = selectedSim.results.field_frames[frameIndex];
      if (frame) {
        return fdtdFrameToVTK(frame, fieldDimensions);
      }
    }

    // Use static field snapshot if no animation frames
    if (hasFieldSnapshot && selectedSim.results?.field_snapshot) {
      return fdtdSnapshotToVTK(selectedSim.results.field_snapshot, fieldDimensions);
    }

    // Fall back to synthetic wave visualization
    return fdtdWaveToVTK({
      nx,
      ny,
      dx_nm,
      sourceX: nx / 2,
      sourceY: ny / 2,
      timeStep: fdtdAnimationTime,
      maxAmplitude: maxEField,
      wavelengthCells: 10,
    });
  }, [selectedSim, fdtdAnimationTime]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'running':
        return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400';
      case 'running':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400';
      case 'completed':
        return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
      case 'failed':
        return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-6">
        <div className="flex-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Simulations</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Run physics calculations and electromagnetic simulations
          </p>
        </div>
        {/* Decorative Space-Time Curvature Visualization */}
        <div className="hidden lg:block w-[280px] h-[160px] rounded-lg overflow-hidden shadow-lg flex-shrink-0">
          <SpacetimeCurvature
            mass={3}
            gridSize={30}
            autoRotate={true}
            showControls={false}
            className="w-full h-full"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Casimir Calculator */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Casimir Force Calculator
            </CardTitle>
            <CardDescription>
              Calculate Casimir force between surfaces using Lifshitz theory
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="text-sm font-medium">Geometry</label>
                <select
                  className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                  value={casimirParams.geometry}
                  onChange={(e) =>
                    setCasimirParams({
                      ...casimirParams,
                      geometry: e.target.value as typeof casimirParams.geometry,
                    })
                  }
                >
                  <option value="parallel_plate">Parallel Plates</option>
                  <option value="sphere_plate">Sphere-Plate</option>
                  <option value="cylinder">Concentric Cylinders</option>
                  <option value="asymmetric_plates">Asymmetric Plates (Polygons)</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Material</label>
                <select
                  className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                  value={casimirParams.material}
                  onChange={(e) =>
                    setCasimirParams({ ...casimirParams, material: e.target.value })
                  }
                >
                  {materialsData?.data?.map((mat) => (
                    <option key={mat.name} value={mat.name}>
                      {mat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Gap (nm)</label>
                <Input
                  type="number"
                  value={casimirParams.gap_nm}
                  onChange={(e) =>
                    setCasimirParams({
                      ...casimirParams,
                      gap_nm: parseFloat(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="text-sm font-medium">Temperature (K)</label>
                <Input
                  type="number"
                  value={casimirParams.temperature_k}
                  onChange={(e) =>
                    setCasimirParams({
                      ...casimirParams,
                      temperature_k: parseFloat(e.target.value),
                    })
                  }
                />
              </div>

              {/* Sphere-Plate specific controls */}
              {casimirParams.geometry === 'sphere_plate' && (
                <div className="col-span-2">
                  <label className="text-sm font-medium">Sphere Radius (nm)</label>
                  <Input
                    type="number"
                    value={casimirParams.sphere_radius_nm}
                    onChange={(e) =>
                      setCasimirParams({
                        ...casimirParams,
                        sphere_radius_nm: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
              )}

              {/* Cylinder specific controls */}
              {casimirParams.geometry === 'cylinder' && (
                <>
                  <div>
                    <label className="text-sm font-medium">Inner Radius (nm)</label>
                    <Input
                      type="number"
                      value={casimirParams.inner_radius_nm}
                      onChange={(e) =>
                        setCasimirParams({
                          ...casimirParams,
                          inner_radius_nm: parseFloat(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Outer Radius (nm)</label>
                    <Input
                      type="number"
                      value={casimirParams.outer_radius_nm}
                      onChange={(e) =>
                        setCasimirParams({
                          ...casimirParams,
                          outer_radius_nm: parseFloat(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Length (nm)</label>
                    <Input
                      type="number"
                      value={casimirParams.length_nm}
                      onChange={(e) =>
                        setCasimirParams({
                          ...casimirParams,
                          length_nm: parseFloat(e.target.value),
                        })
                      }
                    />
                  </div>
                </>
              )}

              {/* Asymmetric Plates specific controls */}
              {casimirParams.geometry === 'asymmetric_plates' && (
                <>
                  <div className="col-span-2 border-t pt-3 mt-2">
                    <h4 className="text-sm font-semibold mb-3">Left Plate Shape</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-sm font-medium">Shape</label>
                        <select
                          className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                          value={casimirParams.left_shape.type}
                          onChange={(e) =>
                            setCasimirParams({
                              ...casimirParams,
                              left_shape: { ...casimirParams.left_shape, type: e.target.value as PlateShapeType },
                            })
                          }
                        >
                          <option value="square">Square</option>
                          <option value="rectangle">Rectangle</option>
                          <option value="triangle">Triangle</option>
                          <option value="isosceles_triangle">Isosceles Triangle</option>
                          <option value="pentagon">Pentagon</option>
                          <option value="hexagon">Hexagon</option>
                          <option value="octagon">Octagon</option>
                          <option value="circle">Circle</option>
                          <option value="ellipse">Ellipse</option>
                        </select>
                      </div>
                      {(casimirParams.left_shape.type === 'square' ||
                        casimirParams.left_shape.type === 'triangle' ||
                        casimirParams.left_shape.type === 'pentagon' ||
                        casimirParams.left_shape.type === 'hexagon' ||
                        casimirParams.left_shape.type === 'octagon') && (
                        <div>
                          <label className="text-sm font-medium">Side (mm)</label>
                          <Input
                            type="number"
                            step="0.1"
                            value={(casimirParams.left_shape.side_m ?? 0.001) * 1000}
                            onChange={(e) =>
                              setCasimirParams({
                                ...casimirParams,
                                left_shape: { ...casimirParams.left_shape, side_m: parseFloat(e.target.value) / 1000 },
                              })
                            }
                          />
                        </div>
                      )}
                      {casimirParams.left_shape.type === 'rectangle' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Width (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.width_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, width_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Height (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.height_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, height_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                      {casimirParams.left_shape.type === 'isosceles_triangle' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Base (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.base_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, base_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Height (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.height_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, height_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                      {casimirParams.left_shape.type === 'circle' && (
                        <div>
                          <label className="text-sm font-medium">Radius (mm)</label>
                          <Input
                            type="number"
                            step="0.1"
                            value={(casimirParams.left_shape.radius_m ?? 0.0005) * 1000}
                            onChange={(e) =>
                              setCasimirParams({
                                ...casimirParams,
                                left_shape: { ...casimirParams.left_shape, radius_m: parseFloat(e.target.value) / 1000 },
                              })
                            }
                          />
                        </div>
                      )}
                      {casimirParams.left_shape.type === 'ellipse' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Semi-Major (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.semi_major_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, semi_major_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Semi-Minor (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.left_shape.semi_minor_m ?? 0.0005) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  left_shape: { ...casimirParams.left_shape, semi_minor_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="col-span-2 border-t pt-3">
                    <h4 className="text-sm font-semibold mb-3">Right Plate Shape</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-sm font-medium">Shape</label>
                        <select
                          className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                          value={casimirParams.right_shape.type}
                          onChange={(e) =>
                            setCasimirParams({
                              ...casimirParams,
                              right_shape: { ...casimirParams.right_shape, type: e.target.value as PlateShapeType },
                            })
                          }
                        >
                          <option value="square">Square</option>
                          <option value="rectangle">Rectangle</option>
                          <option value="triangle">Triangle</option>
                          <option value="isosceles_triangle">Isosceles Triangle</option>
                          <option value="pentagon">Pentagon</option>
                          <option value="hexagon">Hexagon</option>
                          <option value="octagon">Octagon</option>
                          <option value="circle">Circle</option>
                          <option value="ellipse">Ellipse</option>
                        </select>
                      </div>
                      {(casimirParams.right_shape.type === 'square' ||
                        casimirParams.right_shape.type === 'triangle' ||
                        casimirParams.right_shape.type === 'pentagon' ||
                        casimirParams.right_shape.type === 'hexagon' ||
                        casimirParams.right_shape.type === 'octagon') && (
                        <div>
                          <label className="text-sm font-medium">Side (mm)</label>
                          <Input
                            type="number"
                            step="0.1"
                            value={(casimirParams.right_shape.side_m ?? 0.001) * 1000}
                            onChange={(e) =>
                              setCasimirParams({
                                ...casimirParams,
                                right_shape: { ...casimirParams.right_shape, side_m: parseFloat(e.target.value) / 1000 },
                              })
                            }
                          />
                        </div>
                      )}
                      {casimirParams.right_shape.type === 'rectangle' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Width (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.width_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, width_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Height (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.height_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, height_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                      {casimirParams.right_shape.type === 'isosceles_triangle' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Base (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.base_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, base_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Height (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.height_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, height_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                      {casimirParams.right_shape.type === 'circle' && (
                        <div>
                          <label className="text-sm font-medium">Radius (mm)</label>
                          <Input
                            type="number"
                            step="0.1"
                            value={(casimirParams.right_shape.radius_m ?? 0.0005) * 1000}
                            onChange={(e) =>
                              setCasimirParams({
                                ...casimirParams,
                                right_shape: { ...casimirParams.right_shape, radius_m: parseFloat(e.target.value) / 1000 },
                              })
                            }
                          />
                        </div>
                      )}
                      {casimirParams.right_shape.type === 'ellipse' && (
                        <>
                          <div>
                            <label className="text-sm font-medium">Semi-Major (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.semi_major_m ?? 0.001) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, semi_major_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium">Semi-Minor (mm)</label>
                            <Input
                              type="number"
                              step="0.1"
                              value={(casimirParams.right_shape.semi_minor_m ?? 0.0005) * 1000}
                              onChange={(e) =>
                                setCasimirParams({
                                  ...casimirParams,
                                  right_shape: { ...casimirParams.right_shape, semi_minor_m: parseFloat(e.target.value) / 1000 },
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleCasimirCalculation}
                disabled={casimirMutation.isPending}
                className="flex-1"
              >
                <Calculator className="mr-2 h-4 w-4" />
                {casimirMutation.isPending ? 'Calculating...' : 'Calculate'}
              </Button>
              <Button
                onClick={handleCasimirSweep}
                disabled={casimirMutation.isPending}
                variant="outline"
                className="flex-1"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Gap Sweep
              </Button>
            </div>

            {casimirMutation.data?.data && (
              <div className="mt-4 p-4 bg-secondary rounded-lg space-y-2">
                <h4 className="font-semibold">Results</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Geometry:</span>
                    <span className="ml-2 font-mono">{casimirMutation.data.data.geometry}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Gap:</span>
                    <span className="ml-2 font-mono">{casimirMutation.data.data.gap_nm} nm</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Force/Area:</span>
                    <span className="ml-2 font-mono">
                      {formatNumber(casimirMutation.data.data.force_per_area_pa, 4)} Pa
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Energy/Area:</span>
                    <span className="ml-2 font-mono">
                      {formatNumber(casimirMutation.data.data.energy_per_area_j_m2, 4)} J/m²
                    </span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* FDTD Simulation */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Atom className="h-5 w-5" />
              FDTD Simulation
            </CardTitle>
            <CardDescription>
              Finite-Difference Time-Domain electromagnetic simulation
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="sm:col-span-2">
                <label className="text-sm font-medium">Simulation Name</label>
                <Input
                  value={fdtdParams.name}
                  onChange={(e) => setFdtdParams({ ...fdtdParams, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Grid Size X</label>
                <Input
                  type="number"
                  value={fdtdParams.nx}
                  onChange={(e) => setFdtdParams({ ...fdtdParams, nx: parseInt(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Grid Size Y</label>
                <Input
                  type="number"
                  value={fdtdParams.ny}
                  onChange={(e) => setFdtdParams({ ...fdtdParams, ny: parseInt(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Cell Size (nm)</label>
                <Input
                  type="number"
                  value={fdtdParams.dx_nm}
                  onChange={(e) =>
                    setFdtdParams({
                      ...fdtdParams,
                      dx_nm: parseFloat(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="text-sm font-medium">Time Steps</label>
                <Input
                  type="number"
                  value={fdtdParams.steps}
                  onChange={(e) =>
                    setFdtdParams({
                      ...fdtdParams,
                      steps: parseInt(e.target.value),
                    })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-sm font-medium">Boundary</label>
                <select
                  className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                  value={fdtdParams.boundary}
                  onChange={(e) =>
                    setFdtdParams({
                      ...fdtdParams,
                      boundary: e.target.value as typeof fdtdParams.boundary,
                    })
                  }
                >
                  <option value="abc">Absorbing (ABC)</option>
                  <option value="pec">Perfect Electric Conductor</option>
                  <option value="pmc">Perfect Magnetic Conductor</option>
                  <option value="periodic">Periodic</option>
                </select>
              </div>
            </div>

            <Button
              onClick={handleFdtdSimulation}
              disabled={fdtdMutation.isPending}
              className="w-full"
              variant="secondary"
            >
              <Play className="mr-2 h-4 w-4" />
              {fdtdMutation.isPending ? 'Starting...' : 'Start Simulation'}
            </Button>

            {fdtdMutation.data?.data && (
              <div className="mt-4 p-4 bg-secondary rounded-lg space-y-2">
                <h4 className="font-semibold">Simulation Started</h4>
                <div className="text-sm space-y-1">
                  <div>
                    <span className="text-muted-foreground">ID:</span>
                    <span className="ml-2 font-mono text-xs">{fdtdMutation.data.data.id}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Status:</span>
                    <span className="ml-2 capitalize">{fdtdMutation.data.data.status}</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Casimir Force vs Gap Chart */}
      {casimirSweep.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Casimir Force vs Gap Distance</CardTitle>
            <CardDescription>
              Force per unit area as a function of separation distance (log scale)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={casimirSweep}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis
                    dataKey="gap_nm"
                    scale="log"
                    domain={['dataMin', 'dataMax']}
                    label={{ value: 'Gap (nm)', position: 'bottom', offset: -5 }}
                    tickFormatter={(v) => v.toString()}
                  />
                  <YAxis
                    scale="log"
                    domain={['auto', 'auto']}
                    label={{ value: 'Force (Pa)', angle: -90, position: 'insideLeft' }}
                    tickFormatter={(v) => formatNumber(v, 1)}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatNumber(value, 4), 'Force (Pa)']}
                    labelFormatter={(label) => `Gap: ${label} nm`}
                    contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="force_pa"
                    name="Casimir Force"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={{ fill: 'hsl(var(--primary))' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* FDTD Field History Chart */}
      {selectedSim?.results?.center_field_history && selectedSim.results.center_field_history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Electric Field Time Evolution</CardTitle>
            <CardDescription>
              Center point E-field magnitude over simulation time steps
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={selectedSim.results.center_field_history.map((value, idx) => ({
                    step: idx * 10, // Assuming data is sampled every 10 steps
                    field: value,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis
                    dataKey="step"
                    label={{ value: 'Time Step', position: 'bottom', offset: -5 }}
                  />
                  <YAxis
                    label={{ value: 'E-field (V/m)', angle: -90, position: 'insideLeft' }}
                    tickFormatter={(v) => formatNumber(v, 2)}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatNumber(value, 6), 'E-field (V/m)']}
                    labelFormatter={(label) => `Step: ${label}`}
                    contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="field"
                    stroke="hsl(var(--primary))"
                    fill="hsl(var(--primary) / 0.2)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3D Visualization Section */}
      {(casimirVTKData || selectedCasimirVTKData || fdtdVTKData || loadedVizData) && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Box className="h-5 w-5" />
                  3D Visualization
                </CardTitle>
                <CardDescription>
                  Interactive 3D view with export to ParaView (VTK), OpenFOAM, and CSV formats
                </CardDescription>
              </div>
              <div className="flex items-center gap-3">
                <select
                  className="h-9 rounded-md border px-3 bg-background text-sm"
                  value={colorMap}
                  onChange={(e) => setColorMap(e.target.value as typeof colorMap)}
                >
                  <option value="coolToWarm">Cool to Warm</option>
                  <option value="rainbow">Rainbow</option>
                  <option value="plasma">Plasma</option>
                  <option value="grayscale">Grayscale</option>
                </select>
                <Button
                  variant={show3DViewer ? "secondary" : "default"}
                  size="sm"
                  onClick={() => setShow3DViewer(!show3DViewer)}
                >
                  <Box className="mr-2 h-4 w-4" />
                  {show3DViewer ? 'Hide 3D View' : 'Show 3D View'}
                </Button>
              </div>
            </div>
          </CardHeader>
          {show3DViewer && (
            <CardContent>
              <div className="space-y-4">
                {/* Loaded visualization from saved list */}
                {loadedVizData && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium">Loaded Visualization</h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedVizId(null);
                          setLoadedVizData(null);
                        }}
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        Close
                      </Button>
                    </div>
                    <VTKViewer
                      data={loadedVizData}
                      colorMap={colorMap}
                      showScalarBar={true}
                      className="h-[400px] border rounded-lg"
                    />
                  </div>
                )}

                {/* Casimir visualization from new calculation */}
                {casimirVTKData && !loadedVizData && !selectedCasimirVTKData && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium">Casimir Pressure Distribution (New Calculation)</h4>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSaveVisualization('casimir')}
                        disabled={saveVisualizationMutation.isPending}
                      >
                        <Save className="h-4 w-4 mr-1" />
                        {saveVisualizationMutation.isPending ? 'Saving...' : 'Save'}
                      </Button>
                    </div>
                    <VTKViewer
                      data={casimirVTKData}
                      colorMap={colorMap}
                      showScalarBar={true}
                      className="h-[400px] border rounded-lg"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Showing pressure distribution on parallel plates. Blue: attraction toward gap, Red: repulsion away from gap.
                      Use mouse to rotate, scroll to zoom, shift+drag to pan.
                    </p>
                  </div>
                )}

                {/* Casimir visualization from selected simulation in history */}
                {selectedCasimirVTKData && !loadedVizData && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium">
                        Casimir Visualization: {selectedSim?.name}
                      </h4>
                      <div className="flex gap-2">
                        <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded">
                          {String(selectedSim?.parameters?.geometry ?? 'parallel_plate').replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <VTKViewer
                      data={selectedCasimirVTKData}
                      colorMap={colorMap}
                      showScalarBar={true}
                      className="h-[400px] border rounded-lg"
                    />
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2 bg-muted rounded">
                        <span className="text-muted-foreground">Gap:</span>{' '}
                        <span className="font-mono">{Number(selectedSim?.results?.gap_nm ?? selectedSim?.parameters?.gap_nm ?? 100).toFixed(1)} nm</span>
                      </div>
                      <div className="p-2 bg-muted rounded">
                        <span className="text-muted-foreground">Force:</span>{' '}
                        <span className="font-mono">{formatNumber(Number(selectedSim?.results?.force_per_area_pa ?? 0), 3)} Pa</span>
                      </div>
                      <div className="p-2 bg-muted rounded">
                        <span className="text-muted-foreground">Material:</span>{' '}
                        <span className="font-mono">{String(selectedSim?.results?.material ?? selectedSim?.parameters?.material ?? 'gold')}</span>
                      </div>
                      <div className="p-2 bg-muted rounded">
                        <span className="text-muted-foreground">Temperature:</span>{' '}
                        <span className="font-mono">{Number(selectedSim?.results?.temperature_k ?? selectedSim?.parameters?.temperature_k ?? 0)} K</span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Use mouse to rotate, scroll to zoom, shift+drag to pan.
                    </p>
                  </div>
                )}

                {/* FDTD visualization */}
                {fdtdVTKData && selectedSim?.type === 'fdtd' && !loadedVizData && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium">FDTD Wave Propagation</h4>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSaveVisualization('fdtd')}
                        disabled={saveVisualizationMutation.isPending}
                      >
                        <Save className="h-4 w-4 mr-1" />
                        {saveVisualizationMutation.isPending ? 'Saving...' : 'Save'}
                      </Button>
                    </div>

                    {/* Animation Controls */}
                    <div className="flex items-center gap-3 mb-3 p-3 bg-muted/50 rounded-lg">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setFdtdIsPlaying(!fdtdIsPlaying)}
                          title={fdtdIsPlaying ? 'Pause' : 'Play'}
                        >
                          {fdtdIsPlaying ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFdtdAnimationTime(0);
                            setFdtdIsPlaying(false);
                          }}
                          title="Reset"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setFdtdAnimationTime((prev) => Math.min(prev + 0.05, 1))}
                          disabled={fdtdIsPlaying}
                          title="Step Forward"
                        >
                          <SkipForward className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-2 flex-1">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">Speed:</span>
                        <input
                          type="range"
                          min="0.25"
                          max="3"
                          step="0.25"
                          value={fdtdAnimationSpeed}
                          onChange={(e) => setFdtdAnimationSpeed(parseFloat(e.target.value))}
                          className="w-20 h-2 accent-primary"
                        />
                        <span className="text-xs font-mono w-8">{fdtdAnimationSpeed}x</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Time:</span>
                        <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-75"
                            style={{ width: `${fdtdAnimationTime * 100}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono w-12">{(fdtdAnimationTime * 100).toFixed(0)}%</span>
                      </div>
                    </div>

                    <VTKViewer
                      data={fdtdVTKData}
                      colorMap={colorMap}
                      showScalarBar={true}
                      className="h-[400px] border rounded-lg"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Animated wave propagation from FDTD simulation. Shows electromagnetic wave spreading from point source.
                      Red/Blue indicate positive/negative field values. Use mouse to rotate, scroll to zoom.
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Saved Visualizations */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FolderOpen className="h-5 w-5" />
                Saved Visualizations
              </CardTitle>
              <CardDescription>Load, view, or export to ParaView/OpenFOAM/CSV formats</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetchVisualizations()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!savedVisualizationsData?.data || savedVisualizationsData.data.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No saved visualizations yet. Run a simulation and save its 3D view to see it here.
            </div>
          ) : (
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {savedVisualizationsData.data.map((viz) => (
                <div
                  key={viz.id}
                  className={cn(
                    'p-4 border rounded-lg transition-colors',
                    selectedVizId === viz.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                  )}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      {viz.type === 'casimir_pressure' ? (
                        <Zap className="h-4 w-4 text-yellow-500" />
                      ) : (
                        <Atom className="h-4 w-4 text-blue-500" />
                      )}
                      <div>
                        <div className="font-medium text-sm">{viz.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(viz.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleLoadVisualization(viz.id)}
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      View
                    </Button>
                    {/* Export dropdown for ParaView/OpenFOAM */}
                    <div className="relative" data-export-dropdown>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setExportDropdownOpen(exportDropdownOpen === viz.id ? null : viz.id)}
                        disabled={exportingVizId === viz.id}
                      >
                        {exportingVizId === viz.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <Download className="h-3 w-3 mr-1" />
                            <ChevronDown className="h-3 w-3" />
                          </>
                        )}
                      </Button>
                      {exportDropdownOpen === viz.id && (
                        <div className="absolute right-0 top-full mt-1 z-50 bg-background border rounded-md shadow-lg min-w-[160px]">
                          <div className="p-1 space-y-0.5">
                            <a
                              href={visualizations.exportVTK(viz.id)}
                              download
                              className="flex items-center gap-2 px-3 py-2 text-sm rounded hover:bg-muted w-full"
                              onClick={() => setExportDropdownOpen(null)}
                            >
                              <FileCode className="h-4 w-4 text-blue-500" />
                              <div>
                                <div className="font-medium">VTK</div>
                                <div className="text-xs text-muted-foreground">ParaView format</div>
                              </div>
                            </a>
                            <button
                              onClick={() => handleExportOpenFOAM(viz.id)}
                              className="flex items-center gap-2 px-3 py-2 text-sm rounded hover:bg-muted w-full text-left"
                            >
                              <FileText className="h-4 w-4 text-green-500" />
                              <div>
                                <div className="font-medium">OpenFOAM</div>
                                <div className="text-xs text-muted-foreground">CFD mesh format</div>
                              </div>
                            </button>
                            <a
                              href={visualizations.exportCSV(viz.id)}
                              download
                              className="flex items-center gap-2 px-3 py-2 text-sm rounded hover:bg-muted w-full"
                              onClick={() => setExportDropdownOpen(null)}
                            >
                              <FileSpreadsheet className="h-4 w-4 text-orange-500" />
                              <div>
                                <div className="font-medium">CSV</div>
                                <div className="text-xs text-muted-foreground">Data analysis</div>
                              </div>
                            </a>
                            <a
                              href={visualizations.exportParaViewScript(viz.id)}
                              download
                              className="flex items-center gap-2 px-3 py-2 text-sm rounded hover:bg-muted w-full"
                              onClick={() => setExportDropdownOpen(null)}
                            >
                              <FileCode className="h-4 w-4 text-purple-500" />
                              <div>
                                <div className="font-medium">ParaView Script</div>
                                <div className="text-xs text-muted-foreground">Python automation</div>
                              </div>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteVisualizationMutation.mutate(viz.id)}
                    >
                      <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Simulation History */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Simulation History</CardTitle>
              <CardDescription>Recent calculations and simulations</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetchSimulations()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!simulationsData?.data || simulationsData.data.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No simulations yet. Run a calculation above to get started.
            </div>
          ) : (
            <div className="space-y-3">
              {simulationsData.data.map((sim) => (
                <div
                  key={sim.id}
                  className={cn(
                    'flex items-center justify-between p-4 border rounded-lg cursor-pointer transition-colors',
                    selectedSimId === sim.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                  )}
                  onClick={() => setSelectedSimId(sim.id === selectedSimId ? null : sim.id)}
                >
                  <div className="flex items-center gap-3">
                    {sim.type === 'casimir' ? (
                      <Zap className="h-5 w-5 text-yellow-500" />
                    ) : (
                      <Atom className="h-5 w-5 text-blue-500" />
                    )}
                    <div>
                      <div className="font-medium">{sim.name}</div>
                      <div className="text-sm text-muted-foreground">
                        {new Date(sim.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
                        getStatusColor(sim.status)
                      )}
                    >
                      {getStatusIcon(sim.status)}
                      {sim.status}
                    </span>
                    {sim.status === 'running' && (
                      <span className="text-sm text-muted-foreground">{sim.progress}%</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteMutation.mutate(sim.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Simulation Details */}
      {selectedSim && (
        <Card>
          <CardHeader>
            <CardTitle>Simulation Details</CardTitle>
            <CardDescription>{selectedSim.name}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="p-3 bg-muted rounded-lg">
                <div className="text-sm text-muted-foreground">Type</div>
                <div className="font-mono capitalize">{selectedSim.type}</div>
              </div>
              <div className="p-3 bg-muted rounded-lg">
                <div className="text-sm text-muted-foreground">Status</div>
                <div className="font-mono capitalize">{selectedSim.status}</div>
              </div>
              {selectedSim.type === 'casimir' && selectedSim.results && (
                <>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Force/Area</div>
                    <div className="font-mono">
                      {formatNumber(selectedSim.results.force_per_area_pa ?? 0, 4)} Pa
                    </div>
                  </div>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Energy/Area</div>
                    <div className="font-mono">
                      {formatNumber(selectedSim.results.energy_per_area_j_m2 ?? 0, 4)} J/m²
                    </div>
                  </div>
                </>
              )}
              {selectedSim.type === 'fdtd' && selectedSim.results && (
                <>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Max E-field</div>
                    <div className="font-mono">
                      {formatNumber(selectedSim.results.max_e_field ?? 0, 4)} V/m
                    </div>
                  </div>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Total Energy</div>
                    <div className="font-mono">
                      {formatNumber(selectedSim.results.total_energy ?? 0, 4)} J
                    </div>
                  </div>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Sim Time</div>
                    <div className="font-mono">
                      {formatNumber(selectedSim.results.simulation_time_s ?? 0, 6)} s
                    </div>
                  </div>
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="text-sm text-muted-foreground">Runtime</div>
                    <div className="font-mono">{selectedSim.results.elapsed_ms ?? 0} ms</div>
                  </div>
                </>
              )}
            </div>
            {selectedSim.errorMessage && (
              <div className="mt-4 p-3 bg-red-100 dark:bg-red-900/30 rounded-lg text-red-800 dark:text-red-400">
                <strong>Error:</strong> {selectedSim.errorMessage}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Materials Reference */}
      <Card>
        <CardHeader>
          <CardTitle>Available Materials</CardTitle>
          <CardDescription>Material properties using Drude model parameters</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {materialsData?.data?.map((material) => (
              <div key={material.name} className="p-4 border rounded-lg space-y-2">
                <h4 className="font-medium capitalize">{material.name}</h4>
                <p className="text-sm text-muted-foreground">{material.description}</p>
                {material.omega_p && (
                  <div className="text-xs font-mono">
                    <div>ω_p = {formatNumber(material.omega_p)} rad/s</div>
                    <div>γ = {formatNumber(material.gamma ?? 0)} rad/s</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
