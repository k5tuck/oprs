'use client';

import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { WarpBubbleVisualizer } from '@/components/visualizations/warp-bubble-visualizer';
import {
  casimirWarp,
  type CasimirWarpConfig,
  type CasimirWarpBridgeResult,
  type EnergyConditionsResult,
  type TraversabilityResult,
  type MetricComparisonResult,
  type WarpMetricType,
  type CavityArrangement,
} from '@/lib/api';
import {
  Rocket,
  Zap,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Info,
  Calculator,
  Atom,
  FlaskConical,
  ChevronRight,
  Loader2,
  Shield,
  Gauge,
  BarChart3,
  RefreshCw,
  TrendingUp,
  Scale,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { formatNumber, cn } from '@/lib/utils';

export default function WarpVisualizationPage() {
  // Configuration state
  const [config, setConfig] = useState<CasimirWarpConfig>({
    bubble_radius_m: 10,
    wall_thickness_m: 1,
    velocity_c: 0.1,
    cavity_separation_m: 100e-9, // 100nm
    plate_area_m2: 0.01 * 0.01, // 1cm²
    num_cavities: 1000,
    cavity_arrangement: 'spherical_shell',
    material: 'gold',
    metric_type: 'alcubierre',
  });

  const [selectedMetric, setSelectedMetric] = useState<WarpMetricType>('alcubierre');
  const [autoRefresh, setAutoRefresh] = useState(false);

  // API Queries
  const bridgeQuery = useMutation({
    mutationFn: casimirWarp.calculateBridge,
  });

  const energyConditionsQuery = useMutation({
    mutationFn: casimirWarp.checkEnergyConditions,
  });

  const traversabilityQuery = useMutation({
    mutationFn: casimirWarp.analyzeTraversability,
  });

  const metricsQuery = useMutation({
    mutationFn: casimirWarp.compareMetrics,
  });

  // Materials query
  const materialsQuery = useQuery({
    queryKey: ['casimir-warp-materials'],
    queryFn: () => casimirWarp.getMaterials(),
  });

  // Calculate on config change
  const runAllCalculations = () => {
    const apiConfig = { ...config, metric_type: selectedMetric };
    bridgeQuery.mutate(apiConfig);
    energyConditionsQuery.mutate(apiConfig);
    traversabilityQuery.mutate(apiConfig);
    metricsQuery.mutate(apiConfig);
  };

  // Auto-refresh when config changes
  useEffect(() => {
    if (autoRefresh) {
      const timeout = setTimeout(runAllCalculations, 500);
      return () => clearTimeout(timeout);
    }
  }, [config, selectedMetric, autoRefresh]);

  // Fallback local calculations when API not available
  const localMetrics = useMemo(() => {
    const HBAR = 1.054571817e-34;
    const C = 299792458;
    const G = 6.6743e-11;
    const PI = Math.PI;

    const a = config.cavity_separation_m;
    const casimirDensity = -(PI * PI * HBAR * C) / (720 * Math.pow(a, 4));

    const v = config.velocity_c * C;
    const R = config.bubble_radius_m;
    const sigma = config.wall_thickness_m;
    const warpEnergyRequired = -(Math.pow(C, 4) / G) * Math.pow(v, 2) * Math.pow(R, 2) / sigma;

    const cavityVolume = config.plate_area_m2 * a;
    const totalCasimirEnergy = casimirDensity * cavityVolume * config.num_cavities;
    const satisfactionRatio = Math.abs(totalCasimirEnergy) / Math.abs(warpEnergyRequired);

    let couplingRegime = 'negligible';
    if (satisfactionRatio > 1e-20) couplingRegime = 'weak';
    if (satisfactionRatio > 1e-10) couplingRegime = 'moderate';
    if (satisfactionRatio > 0.01) couplingRegime = 'strong';
    if (satisfactionRatio > 0.5) couplingRegime = 'near-critical';
    if (satisfactionRatio >= 1) couplingRegime = 'sufficient';

    return {
      casimirDensity,
      warpEnergyRequired,
      satisfactionRatio,
      couplingRegime,
      scalingFactor: 1 / satisfactionRatio,
    };
  }, [config]);

  // Use API results if available, otherwise use local calculations
  const bridgeResult = bridgeQuery.data?.data;
  const energyConditions = energyConditionsQuery.data?.data;
  const traversability = traversabilityQuery.data?.data;
  const metricsComparison = metricsQuery.data?.data;

  const isLoading = bridgeQuery.isPending || energyConditionsQuery.isPending ||
                    traversabilityQuery.isPending || metricsQuery.isPending;

  const getRegimeColor = (regime: string) => {
    switch (regime) {
      case 'sufficient': return 'bg-green-500';
      case 'near-critical': case 'near_critical': return 'bg-emerald-500';
      case 'strong': return 'bg-blue-500';
      case 'moderate': return 'bg-yellow-500';
      case 'weak': return 'bg-orange-500';
      default: return 'bg-red-500';
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-3">
              <Rocket className="h-8 w-8 text-cyan-500" />
              Warp Drive Visualization
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              Interactive 3D visualization with full Casimir-Alcubierre coupling analysis
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={autoRefresh ? 'default' : 'outline'}
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
            >
              <RefreshCw className={cn('h-4 w-4 mr-1', autoRefresh && 'animate-spin')} />
              {autoRefresh ? 'Auto' : 'Manual'}
            </Button>
            <Button onClick={runAllCalculations} disabled={isLoading}>
              {isLoading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Calculator className="h-4 w-4 mr-2" />
              )}
              Calculate
            </Button>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border-cyan-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400">
                <Atom className="h-4 w-4" />
                <span className="text-xs font-medium">Casimir Density</span>
              </div>
              <div className="mt-1 font-mono text-lg">
                {bridgeResult
                  ? formatNumber(bridgeResult.casimir_contribution.energy_density_j_m3, 2)
                  : formatNumber(localMetrics.casimirDensity, 2)} J/m³
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border-purple-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                <Zap className="h-4 w-4" />
                <span className="text-xs font-medium">Warp Energy</span>
              </div>
              <div className="mt-1 font-mono text-lg">
                {bridgeResult
                  ? formatNumber(bridgeResult.warp_requirement.total_energy_j, 2)
                  : formatNumber(localMetrics.warpEnergyRequired, 2)} J
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border-green-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                <Activity className="h-4 w-4" />
                <span className="text-xs font-medium">Satisfaction</span>
              </div>
              <div className="mt-1 font-mono text-lg">
                {bridgeResult
                  ? formatNumber(bridgeResult.coupling.satisfaction_ratio * 100, 4)
                  : formatNumber(localMetrics.satisfactionRatio * 100, 4)}%
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border-orange-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
                <FlaskConical className="h-4 w-4" />
                <span className="text-xs font-medium">Coupling Regime</span>
              </div>
              <div className="mt-1">
                <Badge className={cn(
                  'text-white',
                  getRegimeColor(bridgeResult?.coupling.coupling_regime || localMetrics.couplingRegime)
                )}>
                  {(bridgeResult?.coupling.coupling_regime || localMetrics.couplingRegime).replace('_', '-').toUpperCase()}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Main Visualization */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <Rocket className="h-5 w-5 text-cyan-500" />
            Warp Bubble Simulation
          </CardTitle>
          <CardDescription>
            Animated visualization of Casimir cavity array powering an Alcubierre warp bubble.
            Press Play to see the full animation sequence.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <WarpBubbleVisualizer
            initialConfig={{
              bubbleRadius: config.bubble_radius_m,
              wallThickness: config.wall_thickness_m,
              velocity: config.velocity_c,
              cavitySeparation: config.cavity_separation_m * 1e9, // Convert to nm for display
              numCavities: config.num_cavities,
            }}
          />
        </CardContent>
      </Card>

      {/* Analysis Tabs */}
      <Tabs defaultValue="config" className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="config" className="flex items-center gap-1">
            <Calculator className="h-4 w-4" />
            <span className="hidden sm:inline">Config</span>
          </TabsTrigger>
          <TabsTrigger value="energy" className="flex items-center gap-1">
            <AlertTriangle className="h-4 w-4" />
            <span className="hidden sm:inline">Energy</span>
          </TabsTrigger>
          <TabsTrigger value="traversability" className="flex items-center gap-1">
            <Shield className="h-4 w-4" />
            <span className="hidden sm:inline">Safety</span>
          </TabsTrigger>
          <TabsTrigger value="metrics" className="flex items-center gap-1">
            <Scale className="h-4 w-4" />
            <span className="hidden sm:inline">Metrics</span>
          </TabsTrigger>
          <TabsTrigger value="interpretations" className="flex items-center gap-1">
            <FlaskConical className="h-4 w-4" />
            <span className="hidden sm:inline">Theory</span>
          </TabsTrigger>
          <TabsTrigger value="physics" className="flex items-center gap-1">
            <Info className="h-4 w-4" />
            <span className="hidden sm:inline">Physics</span>
          </TabsTrigger>
        </TabsList>

        {/* Configuration Tab */}
        <TabsContent value="config">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Rocket className="h-5 w-5" />
                  Warp Bubble Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Bubble Radius</label>
                    <span className="text-sm text-muted-foreground">{config.bubble_radius_m} m</span>
                  </div>
                  <Slider
                    value={[config.bubble_radius_m]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, bubble_radius_m: v }))}
                    min={5}
                    max={100}
                    step={1}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Wall Thickness</label>
                    <span className="text-sm text-muted-foreground">{config.wall_thickness_m} m</span>
                  </div>
                  <Slider
                    value={[config.wall_thickness_m]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, wall_thickness_m: v }))}
                    min={0.1}
                    max={5}
                    step={0.1}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Velocity</label>
                    <span className="text-sm text-muted-foreground">{(config.velocity_c * 100).toFixed(0)}% c</span>
                  </div>
                  <Slider
                    value={[config.velocity_c * 100]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, velocity_c: v / 100 }))}
                    min={1}
                    max={200}
                    step={1}
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Warp Metric Type</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                    value={selectedMetric}
                    onChange={(e) => setSelectedMetric(e.target.value as WarpMetricType)}
                  >
                    <option value="alcubierre">Alcubierre (Original)</option>
                    <option value="van_den_broeck">Van den Broeck (Reduced Energy)</option>
                    <option value="natario">Natário (Zero Expansion)</option>
                  </select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Atom className="h-5 w-5" />
                  Casimir Cavity Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Cavity Separation</label>
                    <span className="text-sm text-muted-foreground">{(config.cavity_separation_m * 1e9).toFixed(0)} nm</span>
                  </div>
                  <Slider
                    value={[config.cavity_separation_m * 1e9]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, cavity_separation_m: v * 1e-9 }))}
                    min={10}
                    max={1000}
                    step={10}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Number of Cavities</label>
                    <span className="text-sm text-muted-foreground">{config.num_cavities.toLocaleString()}</span>
                  </div>
                  <Slider
                    value={[config.num_cavities]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, num_cavities: v }))}
                    min={100}
                    max={1000000}
                    step={1000}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Plate Area</label>
                    <span className="text-sm text-muted-foreground">{(config.plate_area_m2 * 1e4).toFixed(2)} cm²</span>
                  </div>
                  <Slider
                    value={[config.plate_area_m2 * 1e4]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, plate_area_m2: v * 1e-4 }))}
                    min={0.01}
                    max={100}
                    step={0.1}
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Material</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                    value={config.material}
                    onChange={(e) => setConfig((p) => ({ ...p, material: e.target.value }))}
                  >
                    {materialsQuery.data?.data?.map((mat) => (
                      <option key={mat.name} value={mat.name}>{mat.name} ({mat.description})</option>
                    )) || (
                      <>
                        <option value="gold">Gold (High Conductivity)</option>
                        <option value="aluminum">Aluminum (Standard)</option>
                        <option value="silver">Silver (Best Conductivity)</option>
                        <option value="copper">Copper</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium">Cavity Arrangement</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                    value={config.cavity_arrangement}
                    onChange={(e) => setConfig((p) => ({ ...p, cavity_arrangement: e.target.value as CavityArrangement }))}
                  >
                    <option value="spherical_shell">Spherical Shell</option>
                    <option value="lattice_3d">3D Lattice</option>
                    <option value="cylindrical">Cylindrical</option>
                    <option value="grid_2d">2D Grid</option>
                    <option value="linear">Linear Array</option>
                  </select>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Energy Conditions Tab */}
        <TabsContent value="energy">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-500" />
                General Relativity Energy Conditions
              </CardTitle>
              <CardDescription>
                Analysis of classical energy condition violations required for warp drive
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Weak Energy Condition */}
                <div className={cn(
                  'p-4 rounded-lg border',
                  energyConditions?.weak_energy_condition.satisfied
                    ? 'bg-green-500/10 border-green-500/30'
                    : 'bg-red-500/10 border-red-500/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    {energyConditions?.weak_energy_condition.satisfied ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-500" />
                    )}
                    <span className="font-medium">Weak EC</span>
                  </div>
                  <p className="text-xs text-muted-foreground">ρ ≥ 0</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {energyConditions?.weak_energy_condition.description || 'Energy density must be non-negative'}
                  </p>
                </div>

                {/* Null Energy Condition */}
                <div className={cn(
                  'p-4 rounded-lg border',
                  energyConditions?.null_energy_condition.satisfied
                    ? 'bg-green-500/10 border-green-500/30'
                    : 'bg-red-500/10 border-red-500/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    {energyConditions?.null_energy_condition.satisfied ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-500" />
                    )}
                    <span className="font-medium">Null EC</span>
                  </div>
                  <p className="text-xs text-muted-foreground">T_μν k^μ k^ν ≥ 0</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {energyConditions?.null_energy_condition.description || 'Energy along null geodesics'}
                  </p>
                </div>

                {/* Dominant Energy Condition */}
                <div className={cn(
                  'p-4 rounded-lg border',
                  energyConditions?.dominant_energy_condition.satisfied
                    ? 'bg-green-500/10 border-green-500/30'
                    : 'bg-red-500/10 border-red-500/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    {energyConditions?.dominant_energy_condition.satisfied ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-500" />
                    )}
                    <span className="font-medium">Dominant EC</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Causal energy flow</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {energyConditions?.dominant_energy_condition.description || 'Energy cannot flow faster than light'}
                  </p>
                </div>

                {/* Strong Energy Condition */}
                <div className={cn(
                  'p-4 rounded-lg border',
                  energyConditions?.strong_energy_condition.satisfied
                    ? 'bg-green-500/10 border-green-500/30'
                    : 'bg-red-500/10 border-red-500/30'
                )}>
                  <div className="flex items-center gap-2 mb-2">
                    {energyConditions?.strong_energy_condition.satisfied ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-500" />
                    )}
                    <span className="font-medium">Strong EC</span>
                  </div>
                  <p className="text-xs text-muted-foreground">R_μν V^μ V^ν ≥ 0</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {energyConditions?.strong_energy_condition.description || 'Gravity is always attractive'}
                  </p>
                </div>
              </div>

              {/* Violations List */}
              {energyConditions?.violations && energyConditions.violations.length > 0 && (
                <div className="p-4 bg-yellow-500/10 rounded-lg border border-yellow-500/30">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-yellow-600 dark:text-yellow-400">
                        Energy Condition Violations
                      </h4>
                      <ul className="mt-2 space-y-1">
                        {energyConditions.violations.map((violation, i) => (
                          <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                            <ChevronRight className="h-4 w-4 mt-0.5 text-yellow-500" />
                            {violation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Exotic Matter Info */}
              <div className="p-4 bg-cyan-500/10 rounded-lg border border-cyan-500/30">
                <div className="flex items-start gap-2">
                  <Info className="h-5 w-5 text-cyan-500 mt-0.5" />
                  <div>
                    <h4 className="font-semibold text-cyan-600 dark:text-cyan-400">
                      Exotic Matter Requirement
                    </h4>
                    <p className="text-sm text-muted-foreground mt-1">
                      The Alcubierre warp drive fundamentally requires violation of classical energy conditions.
                      The Casimir effect naturally produces negative energy density, making it a candidate
                      source for the required exotic matter, though current technology produces quantities
                      far below what&apos;s needed.
                    </p>
                    {bridgeResult && (
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div className="p-2 bg-background/50 rounded">
                          <span className="text-muted-foreground">Mass Equivalent:</span>
                          <span className="ml-2 font-mono">{formatNumber(bridgeResult.warp_requirement.mass_equivalent_kg, 2)} kg</span>
                        </div>
                        <div className="p-2 bg-background/50 rounded">
                          <span className="text-muted-foreground">Jupiter Masses:</span>
                          <span className="ml-2 font-mono">{formatNumber(bridgeResult.warp_requirement.jupiter_masses, 2)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Traversability Tab */}
        <TabsContent value="traversability">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-blue-500" />
                Traversability & Safety Analysis
              </CardTitle>
              <CardDescription>
                Assessment of whether the warp bubble is safe for human passengers
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {traversability ? (
                <>
                  {/* Safety Overview */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className={cn(
                      'p-4 rounded-lg border text-center',
                      traversability.is_traversable ? 'bg-green-500/10 border-green-500/30' : 'bg-red-500/10 border-red-500/30'
                    )}>
                      <div className="text-2xl mb-1">
                        {traversability.is_traversable ? '✓' : '✗'}
                      </div>
                      <div className="font-medium">Traversable</div>
                    </div>

                    <div className={cn(
                      'p-4 rounded-lg border text-center',
                      traversability.tidal_safe_for_humans ? 'bg-green-500/10 border-green-500/30' : 'bg-yellow-500/10 border-yellow-500/30'
                    )}>
                      <div className="text-2xl font-mono mb-1">
                        {formatNumber(traversability.max_tidal_acceleration_g, 1)}g
                      </div>
                      <div className="font-medium">Max Tidal Force</div>
                    </div>

                    <div className={cn(
                      'p-4 rounded-lg border text-center',
                      !traversability.has_horizons ? 'bg-green-500/10 border-green-500/30' : 'bg-red-500/10 border-red-500/30'
                    )}>
                      <div className="text-2xl mb-1">
                        {traversability.has_horizons ? '⚠' : '✓'}
                      </div>
                      <div className="font-medium">No Horizons</div>
                    </div>

                    <div className={cn(
                      'p-4 rounded-lg border text-center',
                      traversability.is_stable ? 'bg-green-500/10 border-green-500/30' : 'bg-yellow-500/10 border-yellow-500/30'
                    )}>
                      <div className="text-2xl font-mono mb-1">
                        {(traversability.stability_index * 100).toFixed(0)}%
                      </div>
                      <div className="font-medium">Stability</div>
                    </div>
                  </div>

                  {/* CTC Risk */}
                  <div className={cn(
                    'p-4 rounded-lg border',
                    traversability.ctc_risk_level === 'none' ? 'bg-green-500/10 border-green-500/30' :
                    traversability.ctc_risk_level === 'low' ? 'bg-yellow-500/10 border-yellow-500/30' :
                    'bg-red-500/10 border-red-500/30'
                  )}>
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="h-5 w-5" />
                      <span className="font-medium">Closed Timelike Curve Risk</span>
                      <Badge variant={traversability.ctc_risk_level === 'none' ? 'default' : 'destructive'}>
                        {traversability.ctc_risk_level.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {traversability.has_closed_timelike_curves
                        ? 'Warning: This configuration may allow time travel paradoxes'
                        : 'No closed timelike curves detected in this configuration'}
                    </p>
                  </div>

                  {/* Warnings */}
                  {traversability.warnings.length > 0 && (
                    <div className="p-4 bg-yellow-500/10 rounded-lg border border-yellow-500/30">
                      <h4 className="font-semibold text-yellow-600 dark:text-yellow-400 mb-2">Warnings</h4>
                      <ul className="space-y-1">
                        {traversability.warnings.map((warning, i) => (
                          <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                            <AlertTriangle className="h-4 w-4 mt-0.5 text-yellow-500" />
                            {warning}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Recommendations */}
                  {traversability.recommendations.length > 0 && (
                    <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                      <h4 className="font-semibold text-blue-600 dark:text-blue-400 mb-2">Recommendations</h4>
                      <ul className="space-y-1">
                        {traversability.recommendations.map((rec, i) => (
                          <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 mt-0.5 text-blue-500" />
                            {rec}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to analyze traversability</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Metrics Comparison Tab */}
        <TabsContent value="metrics">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-purple-500" />
                Warp Metric Comparison
              </CardTitle>
              <CardDescription>
                Compare different warp drive solutions for energy efficiency
              </CardDescription>
            </CardHeader>
            <CardContent>
              {metricsComparison ? (
                <div className="space-y-4">
                  {/* Best Metric Highlight */}
                  <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/30">
                    <div className="flex items-center gap-2 mb-2">
                      <TrendingUp className="h-5 w-5 text-green-500" />
                      <span className="font-semibold text-green-600 dark:text-green-400">
                        Optimal Choice: {metricsComparison.best_metric.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{metricsComparison.recommendation}</p>
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid gap-4 md:grid-cols-3">
                    {metricsComparison.metrics.map((metric) => (
                      <div
                        key={metric.metric_type}
                        className={cn(
                          'p-4 rounded-lg border',
                          metric.metric_type === metricsComparison.best_metric
                            ? 'bg-green-500/5 border-green-500/30'
                            : 'bg-muted/30'
                        )}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="font-semibold">{metric.name}</h4>
                          {metric.metric_type === metricsComparison.best_metric && (
                            <Badge className="bg-green-500 text-white">Best</Badge>
                          )}
                        </div>

                        <div className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Energy:</span>
                            <span className="font-mono">{formatNumber(metric.energy_requirement_j, 2)} J</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Satisfaction:</span>
                            <span className="font-mono">{formatNumber(metric.satisfaction_ratio * 100, 4)}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Feasibility:</span>
                            <div className="w-20 h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary"
                                style={{ width: `${metric.feasibility_score * 100}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t">
                          <div className="text-xs text-green-600 dark:text-green-400 mb-1">Advantages:</div>
                          <ul className="text-xs text-muted-foreground space-y-0.5">
                            {metric.advantages.slice(0, 2).map((adv, i) => (
                              <li key={i} className="flex items-start gap-1">
                                <span className="text-green-500">+</span> {adv}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="mt-2">
                          <div className="text-xs text-red-600 dark:text-red-400 mb-1">Disadvantages:</div>
                          <ul className="text-xs text-muted-foreground space-y-0.5">
                            {metric.disadvantages.slice(0, 2).map((dis, i) => (
                              <li key={i} className="flex items-start gap-1">
                                <span className="text-red-500">-</span> {dis}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Scale className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to compare warp metrics</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Interpretations Tab - Vacuum Energy vs Van der Waals Debate */}
        <TabsContent value="interpretations">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-amber-500" />
                Theoretical Interpretations: Does This Actually Work?
              </CardTitle>
              <CardDescription>
                Critical analysis of whether Casimir-based warp drives are theoretically valid
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* The Core Debate */}
              <div className="p-4 bg-amber-500/10 rounded-lg border border-amber-500/30">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-amber-500 mt-0.5" />
                  <div>
                    <h4 className="font-semibold text-amber-600 dark:text-amber-400">
                      The Fundamental Question
                    </h4>
                    <p className="text-sm text-muted-foreground mt-1">
                      Is the Casimir effect evidence of real vacuum energy that gravitates,
                      or is it simply the retarded van der Waals force between materials
                      with no actual vacuum energy component?
                    </p>
                  </div>
                </div>
              </div>

              {/* Two Interpretations Side by Side */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Vacuum Fluctuation Interpretation */}
                <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/30">
                  <div className="flex items-center gap-2 mb-3">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <h4 className="font-semibold text-green-600 dark:text-green-400">
                      Vacuum Fluctuation View
                    </h4>
                  </div>
                  <div className="space-y-3 text-sm">
                    <p className="text-muted-foreground">
                      The traditional interpretation (Casimir 1948): Zero-point energy of
                      the quantum vacuum is real and physical.
                    </p>
                    <div className="p-2 bg-background/50 rounded">
                      <span className="font-medium">Claim:</span> Boundaries alter vacuum mode structure,
                      creating measurable negative energy density.
                    </div>
                    <div className="p-2 bg-background/50 rounded">
                      <span className="font-medium">Warp Implication:</span> Casimir cavities
                      could provide the exotic matter needed for warp drives.
                    </div>
                    <div className="flex items-center gap-2 p-2 bg-green-500/20 rounded">
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                      <span>Supports vacuum-energy-based propulsion</span>
                    </div>
                  </div>
                </div>

                {/* Van der Waals Interpretation */}
                <div className="p-4 bg-red-500/10 rounded-lg border border-red-500/30">
                  <div className="flex items-center gap-2 mb-3">
                    <XCircle className="h-5 w-5 text-red-500" />
                    <h4 className="font-semibold text-red-600 dark:text-red-400">
                      Van der Waals / Source Theory View
                    </h4>
                  </div>
                  <div className="space-y-3 text-sm">
                    <p className="text-muted-foreground">
                      The alternative interpretation (Jaffe 2005, Lifshitz 1956): Casimir forces
                      arise purely from electromagnetic interactions between materials.
                    </p>
                    <div className="p-2 bg-background/50 rounded">
                      <span className="font-medium">Claim:</span> No vacuum energy exists independent
                      of the materials. The &quot;negative energy&quot; is a mathematical artifact.
                    </div>
                    <div className="p-2 bg-background/50 rounded">
                      <span className="font-medium">Warp Implication:</span> There is no exotic matter
                      to extract—only EM forces between materials.
                    </div>
                    <div className="flex items-center gap-2 p-2 bg-red-500/20 rounded">
                      <XCircle className="h-4 w-4 text-red-500" />
                      <span>Vacuum-energy propulsion is fundamentally impossible</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Key Quote from Jaffe */}
              <div className="p-4 bg-muted/50 rounded-lg border">
                <blockquote className="italic text-muted-foreground">
                  &quot;Casimir effects can be formulated and Casimir forces can be computed
                  without reference to zero-point energies. They are relativistic, quantum
                  forces between charges and currents... No known phenomenon, including the
                  Casimir effect, demonstrates that zero point energies are &apos;real&apos;.&quot;
                </blockquote>
                <p className="text-xs text-muted-foreground mt-2 text-right">
                  — Robert Jaffe, MIT (2005)
                </p>
              </div>

              {/* Energy Condition Analysis */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 bg-purple-500/10 rounded-lg border border-purple-500/30">
                  <h4 className="font-semibold text-purple-600 dark:text-purple-400 mb-2">
                    Energy Condition Check
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between p-2 bg-background/50 rounded">
                      <span>Weak Energy Condition (ρ ≥ 0):</span>
                      <Badge variant="destructive">VIOLATED</Badge>
                    </div>
                    <div className="flex justify-between p-2 bg-background/50 rounded">
                      <span>Null Energy Condition:</span>
                      <Badge variant="default">SATISFIED</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Casimir violates WEC but NOT NEC. For warp drives, NEC violation
                      is typically required, which standard Casimir doesn&apos;t provide.
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-cyan-500/10 rounded-lg border border-cyan-500/30">
                  <h4 className="font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                    2024 Alternative: Non-Exotic Warp
                  </h4>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>
                      Jared Fuchs et al. (2024) designed a subluminal warp drive that
                      satisfies ALL energy conditions—no exotic matter required.
                    </p>
                    <div className="flex items-center gap-2 p-2 bg-cyan-500/20 rounded">
                      <CheckCircle2 className="h-4 w-4 text-cyan-500" />
                      <span>May bypass the interpretation debate entirely</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Practical Implications */}
              <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                <h4 className="font-semibold text-blue-600 dark:text-blue-400 mb-2">
                  What This Means for Your Simulation
                </h4>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <div className="flex items-start gap-2">
                    <ChevronRight className="h-4 w-4 mt-0.5 text-blue-500" />
                    <span>
                      <strong>If vacuum fluctuation view is correct:</strong> This simulation
                      models real physics, though energy requirements are astronomical.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ChevronRight className="h-4 w-4 mt-0.5 text-blue-500" />
                    <span>
                      <strong>If van der Waals view is correct:</strong> The negative energy
                      shown here is a mathematical convenience, not a physical reality you can harvest.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ChevronRight className="h-4 w-4 mt-0.5 text-blue-500" />
                    <span>
                      <strong>Pragmatic approach:</strong> The geometry and force predictions
                      are identical—focus on what&apos;s measurable and explore non-exotic alternatives.
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Physics Reference Tab */}
        <TabsContent value="physics">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="h-5 w-5" />
                Physics Background
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-3">
                  <h4 className="font-semibold">Casimir Effect</h4>
                  <p className="text-sm text-muted-foreground">
                    Quantum vacuum fluctuations between closely-spaced conducting plates create a
                    measurable attractive force. The energy density between the plates is <em>negative</em>
                    relative to the surrounding vacuum:
                  </p>
                  <div className="p-3 bg-muted rounded-lg font-mono text-sm text-center">
                    ρ = -π²ℏc / (720a⁴)
                  </div>
                  <p className="text-xs text-muted-foreground">
                    where a is the plate separation. At 100nm: ρ ≈ -0.013 J/m³
                  </p>
                </div>

                <div className="space-y-3">
                  <h4 className="font-semibold">Alcubierre Warp Drive</h4>
                  <p className="text-sm text-muted-foreground">
                    Miguel Alcubierre&apos;s 1994 solution to Einstein&apos;s field equations describes a
                    &quot;warp bubble&quot; that contracts space ahead and expands it behind,
                    allowing effective FTL travel:
                  </p>
                  <div className="p-3 bg-muted rounded-lg font-mono text-sm text-center">
                    E ≈ -(c⁴/G) × v² × R² / σ
                  </div>
                  <p className="text-xs text-muted-foreground">
                    At 10% c with 10m radius: E ≈ -10⁶⁵ J (comparable to Jupiter&apos;s mass-energy)
                  </p>
                </div>

                <div className="space-y-3">
                  <h4 className="font-semibold">Van den Broeck Modification</h4>
                  <p className="text-sm text-muted-foreground">
                    Chris Van den Broeck&apos;s 1999 modification creates a microscopic exterior with
                    macroscopic interior volume, dramatically reducing energy requirements:
                  </p>
                  <div className="p-3 bg-muted rounded-lg font-mono text-sm text-center">
                    E_VdB ≈ E_Alc × (R_ext/R_int)²
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Potential reduction of ~10⁶² in energy requirements
                  </p>
                </div>

                <div className="space-y-3">
                  <h4 className="font-semibold">Natário Zero-Expansion Drive</h4>
                  <p className="text-sm text-muted-foreground">
                    José Natário&apos;s 2002 variant achieves warp travel without volume expansion,
                    potentially avoiding some causality issues:
                  </p>
                  <div className="p-3 bg-muted rounded-lg font-mono text-sm text-center">
                    θ = ∇·β = 0 (zero expansion)
                  </div>
                  <p className="text-xs text-muted-foreground">
                    May have advantages for avoiding closed timelike curves
                  </p>
                </div>
              </div>

              <div className="mt-6 p-4 bg-cyan-500/10 rounded-lg border border-cyan-500/30">
                <h4 className="font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                  The Coupling Hypothesis
                </h4>
                <p className="text-sm text-muted-foreground">
                  This visualization explores whether the negative energy density from Casimir cavities
                  could theoretically supply the exotic matter requirements for a warp drive.
                  While current technology produces energy densities many orders of magnitude below
                  requirements, this platform allows you to explore the parameter space and understand
                  the scaling relationships involved.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Scaling Analysis Summary */}
      {bridgeResult && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Scaling Analysis
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Scaling Factor Needed</h4>
                <div className="text-2xl font-mono">
                  {formatNumber(bridgeResult.coupling.scaling_factor_needed, 2)}×
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Improvement in Casimir energy extraction efficiency
                </p>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Current Casimir Energy</h4>
                <div className="text-2xl font-mono">
                  {formatNumber(bridgeResult.casimir_contribution.total_energy_j, 2)} J
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  From {config.num_cavities.toLocaleString()} cavities
                </p>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Target Warp Energy</h4>
                <div className="text-2xl font-mono">
                  {formatNumber(bridgeResult.warp_requirement.total_energy_j, 2)} J
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  For {(config.velocity_c * 100).toFixed(0)}% c velocity
                </p>
              </div>
            </div>

            {/* Recommendations */}
            {bridgeResult.recommendations.length > 0 && (
              <div className="mt-4 p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                <h4 className="font-semibold text-blue-600 dark:text-blue-400 mb-2">Optimization Recommendations</h4>
                <ul className="space-y-1">
                  {bridgeResult.recommendations.map((rec, i) => (
                    <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                      <ChevronRight className="h-4 w-4 mt-0.5 text-blue-500" />
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
