'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  simulations,
  vacuumSimulations,
  type Simulation,
  type CasimirParams,
  type VacuumFieldParams,
  type WarpMetricParams,
  type FDTDParams,
} from '@/lib/api';
import { formatNumber } from '@/lib/utils';
import {
  Beaker,
  Zap,
  Atom,
  Rocket,
  Box,
  Loader2,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  Settings2,
} from 'lucide-react';

const queryClient = new QueryClient();

interface ExperimentTemplate {
  id: string;
  name: string;
  description: string;
  category: 'vacuum-physics' | 'cfd' | 'propulsion' | 'custom';
  apiEndpoint: 'casimir' | 'fdtd' | 'vacuum-field' | 'warp-metric' | 'geodesic';
  parameters: {
    name: string;
    key: string;
    type: 'number' | 'select' | 'range';
    default: number | string;
    options?: string[];
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
  }[];
  estimatedDuration: string;
}

const experimentTemplates: ExperimentTemplate[] = [
  {
    id: 'casimir-standard',
    name: 'Casimir Effect Simulation',
    description: 'Calculate Casimir force between parallel conducting plates at various separations.',
    category: 'vacuum-physics',
    apiEndpoint: 'casimir',
    parameters: [
      { name: 'Gap Distance', key: 'gap_nm', type: 'range', default: 100, min: 10, max: 1000, step: 10, unit: 'nm' },
      { name: 'Temperature', key: 'temperature_k', type: 'number', default: 0, unit: 'K' },
      { name: 'Material', key: 'material', type: 'select', default: 'gold', options: ['gold', 'aluminum', 'copper', 'silicon'] },
      { name: 'Geometry', key: 'geometry', type: 'select', default: 'parallel_plate', options: ['parallel_plate', 'sphere_plate', 'cylinder', 'asymmetric_plates'] },
    ],
    estimatedDuration: '2-5 seconds',
  },
  {
    id: 'vacuum-field-3d',
    name: 'Vacuum Field Gradient',
    description: 'Map vacuum energy density gradients around mass distributions.',
    category: 'vacuum-physics',
    apiEndpoint: 'vacuum-field',
    parameters: [
      { name: 'Grid Resolution', key: 'gridResolution', type: 'select', default: '128', options: ['64', '128', '256', '512'] },
      { name: 'Mass Distribution', key: 'massDistribution', type: 'select', default: 'spherical', options: ['spherical', 'toroidal', 'cylindrical', 'custom'] },
      { name: 'Mass', key: 'mass', type: 'number', default: 1e-10, unit: 'kg' },
      { name: 'Field Extent', key: 'fieldExtent', type: 'number', default: 1e-6, unit: 'm' },
    ],
    estimatedDuration: '5-15 seconds',
  },
  {
    id: 'alcubierre-metric',
    name: 'Alcubierre Warp Metric',
    description: 'Analyze spacetime curvature for warp bubble configurations.',
    category: 'propulsion',
    apiEndpoint: 'warp-metric',
    parameters: [
      { name: 'Bubble Radius', key: 'bubbleRadius', type: 'range', default: 10, min: 1, max: 100, step: 1, unit: 'm' },
      { name: 'Wall Thickness', key: 'wallThickness', type: 'number', default: 1, unit: 'm' },
      { name: 'Velocity', key: 'velocity', type: 'range', default: 0.1, min: 0.01, max: 1.0, step: 0.01, unit: 'c' },
      { name: 'Grid Points', key: 'gridPoints', type: 'select', default: '200', options: ['100', '200', '400', '800'] },
    ],
    estimatedDuration: '10-30 seconds',
  },
  {
    id: 'fdtd-basic',
    name: 'FDTD Electromagnetic',
    description: 'Finite-Difference Time-Domain electromagnetic wave propagation.',
    category: 'vacuum-physics',
    apiEndpoint: 'fdtd',
    parameters: [
      { name: 'Grid Size X', key: 'nx', type: 'range', default: 100, min: 50, max: 500, step: 10, unit: 'cells' },
      { name: 'Grid Size Y', key: 'ny', type: 'range', default: 100, min: 50, max: 500, step: 10, unit: 'cells' },
      { name: 'Cell Size', key: 'dx_nm', type: 'number', default: 10, unit: 'nm' },
      { name: 'Time Steps', key: 'steps', type: 'range', default: 500, min: 100, max: 2000, step: 100, unit: 'steps' },
      { name: 'Boundary', key: 'boundary', type: 'select', default: 'abc', options: ['abc', 'pec', 'pmc', 'periodic'] },
    ],
    estimatedDuration: '5-30 seconds',
  },
  {
    id: 'casimir-sweep',
    name: 'Casimir Gap Sweep',
    description: 'Parametric sweep of Casimir force across multiple gap distances.',
    category: 'vacuum-physics',
    apiEndpoint: 'casimir',
    parameters: [
      { name: 'Start Gap', key: 'gap_start', type: 'number', default: 10, unit: 'nm' },
      { name: 'End Gap', key: 'gap_end', type: 'number', default: 1000, unit: 'nm' },
      { name: 'Steps', key: 'sweep_steps', type: 'select', default: '10', options: ['5', '10', '20', '50'] },
      { name: 'Material', key: 'material', type: 'select', default: 'gold', options: ['gold', 'aluminum', 'copper', 'silicon'] },
    ],
    estimatedDuration: '10-30 seconds',
  },
];

function ExperimentsPageContent() {
  const [selectedTemplate, setSelectedTemplate] = useState<ExperimentTemplate | null>(null);
  const [paramValues, setParamValues] = useState<Record<string, number | string>>({});
  const [experimentName, setExperimentName] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [recentResults, setRecentResults] = useState<Array<{
    id: string;
    template: string;
    status: 'success' | 'error';
    result?: unknown;
    error?: string;
    timestamp: Date;
  }>>([]);

  const filteredTemplates = activeCategory === 'all'
    ? experimentTemplates
    : experimentTemplates.filter(t => t.category === activeCategory);

  const { data: materialsData } = useQuery({
    queryKey: ['materials'],
    queryFn: () => simulations.getMaterials(),
  });

  const { data: templatesData } = useQuery({
    queryKey: ['experiment-templates'],
    queryFn: () => vacuumSimulations.getTemplates(),
  });

  const casimirMutation = useMutation({
    mutationFn: simulations.calculateCasimir,
    onSuccess: (data) => {
      setRecentResults(prev => [{
        id: data.data?.id || Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'success',
        result: data.data,
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
    onError: (error) => {
      setRecentResults(prev => [{
        id: Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
  });

  const fdtdMutation = useMutation({
    mutationFn: simulations.createFDTD,
    onSuccess: (data) => {
      setRecentResults(prev => [{
        id: data.data?.id || Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'success',
        result: data.data,
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
    onError: (error) => {
      setRecentResults(prev => [{
        id: Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
  });

  const vacuumFieldMutation = useMutation({
    mutationFn: vacuumSimulations.createVacuumField,
    onSuccess: (data) => {
      setRecentResults(prev => [{
        id: data.data?.id || Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'success',
        result: data.data,
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
    onError: (error) => {
      setRecentResults(prev => [{
        id: Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
  });

  const warpMetricMutation = useMutation({
    mutationFn: vacuumSimulations.createWarpMetric,
    onSuccess: (data) => {
      setRecentResults(prev => [{
        id: data.data?.id || Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'success',
        result: data.data,
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
    onError: (error) => {
      setRecentResults(prev => [{
        id: Date.now().toString(),
        template: selectedTemplate?.name || 'Unknown',
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      }, ...prev.slice(0, 9)]);
    },
  });

  const isRunning = casimirMutation.isPending || fdtdMutation.isPending ||
                    vacuumFieldMutation.isPending || warpMetricMutation.isPending;

  const handleSelectTemplate = (template: ExperimentTemplate) => {
    setSelectedTemplate(template);
    const defaults: Record<string, number | string> = {};
    template.parameters.forEach(p => {
      defaults[p.key] = p.default;
    });
    setParamValues(defaults);
    setExperimentName(`${template.name} - ${new Date().toLocaleTimeString()}`);
  };

  const handleParamChange = (key: string, value: number | string) => {
    setParamValues(prev => ({ ...prev, [key]: value }));
  };

  const handleRunExperiment = async () => {
    if (!selectedTemplate) return;

    switch (selectedTemplate.apiEndpoint) {
      case 'casimir':
        if (selectedTemplate.id === 'casimir-sweep') {
          const startGap = Number(paramValues.gap_start) || 10;
          const endGap = Number(paramValues.gap_end) || 1000;
          const steps = Number(paramValues.sweep_steps) || 10;
          const gapStep = (endGap - startGap) / (steps - 1);

          for (let i = 0; i < steps; i++) {
            const gap_nm = startGap + gapStep * i;
            await casimirMutation.mutateAsync({
              geometry: 'parallel_plate',
              gap_nm,
              material: String(paramValues.material) || 'gold',
              temperature_k: 0,
            });
          }
        } else {
          casimirMutation.mutate({
            geometry: (paramValues.geometry as CasimirParams['geometry']) || 'parallel_plate',
            gap_nm: Number(paramValues.gap_nm) || 100,
            material: String(paramValues.material) || 'gold',
            temperature_k: Number(paramValues.temperature_k) || 0,
          });
        }
        break;

      case 'fdtd':
        fdtdMutation.mutate({
          name: experimentName,
          nx: Number(paramValues.nx) || 100,
          ny: Number(paramValues.ny) || 100,
          dx_nm: Number(paramValues.dx_nm) || 10,
          steps: Number(paramValues.steps) || 500,
          boundary: (paramValues.boundary as FDTDParams['boundary']) || 'abc',
        });
        break;

      case 'vacuum-field':
        vacuumFieldMutation.mutate({
          name: experimentName,
          gridResolution: Number(paramValues.gridResolution) || 128,
          massDistribution: (paramValues.massDistribution as VacuumFieldParams['massDistribution']) || 'spherical',
          mass: Number(paramValues.mass) || 1e-10,
          fieldExtent: Number(paramValues.fieldExtent) || 1e-6,
        });
        break;

      case 'warp-metric':
        warpMetricMutation.mutate({
          name: experimentName,
          bubbleRadius: Number(paramValues.bubbleRadius) || 10,
          wallThickness: Number(paramValues.wallThickness) || 1,
          velocity: Number(paramValues.velocity) || 0.1,
          gridPoints: Number(paramValues.gridPoints) || 200,
        });
        break;
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'vacuum-physics': return <Atom className="h-4 w-4" />;
      case 'cfd': return <Box className="h-4 w-4" />;
      case 'propulsion': return <Rocket className="h-4 w-4" />;
      default: return <Beaker className="h-4 w-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'vacuum-physics': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'cfd': return 'bg-green-500/10 text-green-500 border-green-500/20';
      case 'propulsion': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
      case 'custom': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
      default: return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
    }
  };

  return (
    <div className="container px-4 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Experiments</h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Configure and run physics simulations from templates or create custom experiments
        </p>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        {/* Template selector */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs value={activeCategory} onValueChange={setActiveCategory}>
            <TabsList className="mb-4 flex-wrap h-auto gap-1">
              <TabsTrigger value="all" className="text-xs sm:text-sm">All</TabsTrigger>
              <TabsTrigger value="vacuum-physics" className="text-xs sm:text-sm">Vacuum Physics</TabsTrigger>
              <TabsTrigger value="propulsion" className="text-xs sm:text-sm">Propulsion</TabsTrigger>
              <TabsTrigger value="cfd" className="text-xs sm:text-sm">CFD</TabsTrigger>
            </TabsList>

            <TabsContent value={activeCategory}>
              <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2">
                {filteredTemplates.map((template) => (
                  <Card
                    key={template.id}
                    onClick={() => handleSelectTemplate(template)}
                    className={`cursor-pointer transition-all hover:border-primary ${
                      selectedTemplate?.id === template.id ? 'border-primary ring-1 ring-primary' : ''
                    }`}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <CardTitle className="text-base font-semibold">{template.name}</CardTitle>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${getCategoryColor(template.category)}`}>
                          {getCategoryIcon(template.category)}
                          {template.category.replace('-', ' ')}
                        </span>
                      </div>
                      <CardDescription className="text-sm">
                        {template.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Settings2 className="h-3 w-3" />
                          {template.parameters.length} parameters
                        </span>
                        <span>Est. {template.estimatedDuration}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          </Tabs>

          {/* Recent Results */}
          {recentResults.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Recent Results</CardTitle>
                <CardDescription>Latest experiment runs and their outcomes</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {recentResults.slice(0, 5).map((result) => (
                    <div
                      key={result.id}
                      className="flex items-center justify-between p-3 border rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        {result.status === 'success' ? (
                          <CheckCircle2 className="h-5 w-5 text-green-500" />
                        ) : (
                          <AlertCircle className="h-5 w-5 text-red-500" />
                        )}
                        <div>
                          <div className="font-medium text-sm">{result.template}</div>
                          <div className="text-xs text-muted-foreground">
                            {result.timestamp.toLocaleTimeString()}
                          </div>
                        </div>
                      </div>
                      {result.status === 'success' && Boolean(result.result) && (
                        <div className="text-right text-xs">
                          {(result.result as { force_per_area_pa?: number }).force_per_area_pa && (
                            <div className="font-mono">
                              {formatNumber((result.result as { force_per_area_pa: number }).force_per_area_pa, 3)} Pa
                            </div>
                          )}
                          {(result.result as { status?: string }).status && (
                            <div className="text-muted-foreground capitalize">
                              {(result.result as { status: string }).status}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Parameter configuration */}
        <div className="lg:col-span-1">
          <Card className="sticky top-20">
            <CardHeader>
              {selectedTemplate ? (
                <>
                  <CardTitle className="text-lg">{selectedTemplate.name}</CardTitle>
                  <CardDescription>Configure parameters below</CardDescription>
                </>
              ) : (
                <>
                  <CardTitle className="text-lg">Configuration</CardTitle>
                  <CardDescription>Select an experiment template to begin</CardDescription>
                </>
              )}
            </CardHeader>
            <CardContent>
              {selectedTemplate ? (
                <div className="space-y-5">
                  <div>
                    <label className="text-sm font-medium">Experiment Name</label>
                    <Input
                      value={experimentName}
                      onChange={(e) => setExperimentName(e.target.value)}
                      placeholder="My Experiment"
                      className="mt-1"
                    />
                  </div>

                  {selectedTemplate.parameters.map((param) => (
                    <div key={param.key}>
                      <label className="text-sm font-medium flex items-center justify-between">
                        <span>{param.name}</span>
                        {param.unit && (
                          <span className="text-xs text-muted-foreground font-normal">{param.unit}</span>
                        )}
                      </label>

                      {param.type === 'number' && (
                        <Input
                          type="number"
                          value={paramValues[param.key] ?? param.default}
                          onChange={(e) => handleParamChange(param.key, parseFloat(e.target.value) || 0)}
                          className="mt-1"
                        />
                      )}

                      {param.type === 'select' && (
                        <select
                          value={String(paramValues[param.key] ?? param.default)}
                          onChange={(e) => handleParamChange(param.key, e.target.value)}
                          className="mt-1 w-full h-10 rounded-md border bg-background px-3 text-sm"
                        >
                          {param.options?.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      )}

                      {param.type === 'range' && (
                        <div className="mt-1">
                          <input
                            type="range"
                            min={param.min}
                            max={param.max}
                            step={param.step || (param.max! - param.min!) / 100}
                            value={Number(paramValues[param.key] ?? param.default)}
                            onChange={(e) => handleParamChange(param.key, parseFloat(e.target.value))}
                            className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
                          />
                          <div className="flex justify-between text-xs text-muted-foreground mt-1">
                            <span>{param.min}</span>
                            <span className="font-mono font-medium text-foreground">
                              {paramValues[param.key] ?? param.default}
                            </span>
                            <span>{param.max}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <Button
                    onClick={handleRunExperiment}
                    disabled={isRunning}
                    className="w-full"
                    size="lg"
                  >
                    {isRunning ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Running...
                      </>
                    ) : (
                      <>
                        <PlayCircle className="mr-2 h-4 w-4" />
                        Run Experiment
                      </>
                    )}
                  </Button>

                  <p className="text-xs text-muted-foreground text-center">
                    Estimated duration: {selectedTemplate.estimatedDuration}
                  </p>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Beaker className="mx-auto h-12 w-12 mb-4 opacity-50" />
                  <p className="font-medium">Select an experiment template</p>
                  <p className="text-sm mt-1">Choose from the list to configure parameters</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Available Materials */}
      {materialsData?.data && materialsData.data.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Available Materials</CardTitle>
            <CardDescription>Supported materials with Drude model parameters</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {materialsData.data.map((material) => (
                <div key={material.name} className="p-3 border rounded-lg">
                  <h4 className="font-medium capitalize">{material.name}</h4>
                  <p className="text-xs text-muted-foreground">{material.description}</p>
                  {material.omega_p && (
                    <div className="mt-2 text-xs font-mono">
                      ω_p = {formatNumber(material.omega_p, 2)} rad/s
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ExperimentsPage() {
  return (
    <QueryClientProvider client={queryClient}>
      <ExperimentsPageContent />
    </QueryClientProvider>
  );
}
