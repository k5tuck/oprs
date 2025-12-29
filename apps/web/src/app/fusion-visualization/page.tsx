'use client';

import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { FusionReactorVisualizer } from '@/components/visualizations/fusion-reactor-visualizer';
import {
  fusionDrive,
  type FusionReactorType,
  type FusionFuelCycle,
  type FusionReactorConfig,
  type FusionAnalysisResult,
  type FusionReactorTypeInfo,
  type FusionFuelCycleInfo,
  type LawsonAnalysisResult,
} from '@/lib/api';
import {
  Flame,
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
  Gauge,
  BarChart3,
  RefreshCw,
  TrendingUp,
  Rocket,
  Thermometer,
  Waves,
  Shield,
  Timer,
  Scale,
  Target,
  Power,
  Sparkles,
} from 'lucide-react';
import { formatNumber, cn } from '@/lib/utils';

// Geometry mapping for visualizer
const reactorTypeToGeometry = (type: FusionReactorType): string => {
  const mapping: Record<string, string> = {
    tokamak: 'tokamak',
    spherical_tokamak: 'spherical_tokamak',
    stellarator: 'stellarator',
    mirror_machine: 'mirror',
    field_reversed_configuration: 'frc',
    spheromak: 'frc',
    z_pinch: 'z_pinch',
    dense_plasma_focus: 'dense_plasma_focus',
    inertial_confinement_laser: 'icf',
    inertial_confinement_ion: 'icf',
    inertial_electrostatic: 'polywell',
    polywell: 'polywell',
    avalanche_superconductor: 'generic',
    compact_fusion_reactor: 'tokamak',
    magneto_inertial_fusion: 'frc',
    magnetized_target_fusion: 'frc',
    colliding_beam_fusion: 'generic',
    muon_catalyzed: 'generic',
    lattice_confinement: 'generic',
    pyroelectric_fusion: 'generic',
    sonofusion: 'generic',
    migma: 'generic',
  };
  return mapping[type] || 'generic';
};

export default function FusionVisualizationPage() {
  // Configuration state
  const [config, setConfig] = useState({
    reactorType: 'tokamak' as FusionReactorType,
    fuelCycle: 'd_t' as FusionFuelCycle,
    temperatureKev: 15,
    density1e20M3: 1.0,
    magneticFieldT: 5.0,
    plasmaRadiusM: 2.0,
    aspectRatio: 3.0,
    inputPowerMw: 50,
  });

  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedTab, setSelectedTab] = useState('config');

  // API Queries
  const reactorTypesQuery = useQuery({
    queryKey: ['fusion-reactor-types'],
    queryFn: () => fusionDrive.getReactorTypes(),
  });

  const fuelCyclesQuery = useQuery({
    queryKey: ['fusion-fuel-cycles'],
    queryFn: () => fusionDrive.getFuelCycles(),
  });

  const analyzeQuery = useMutation({
    mutationFn: fusionDrive.analyze,
  });

  const lawsonQuery = useMutation({
    mutationFn: fusionDrive.analyzeLawson,
  });

  const compareReactorsQuery = useMutation({
    mutationFn: fusionDrive.compareReactors,
  });

  // Run calculations
  const runAllCalculations = () => {
    const analysisConfig: Partial<FusionReactorConfig> = {
      reactorType: config.reactorType,
      fuelCycle: config.fuelCycle,
      temperatureKev: config.temperatureKev,
      densityM3: config.density1e20M3 * 1e20,
      magneticFieldT: config.magneticFieldT,
      plasmaRadiusM: config.plasmaRadiusM,
      aspectRatio: config.aspectRatio,
      inputPowerW: config.inputPowerMw * 1e6,
    };

    analyzeQuery.mutate(analysisConfig);
    lawsonQuery.mutate({
      fuelCycle: config.fuelCycle,
    });
    compareReactorsQuery.mutate({
      fuelCycle: config.fuelCycle,
      temperatureKev: config.temperatureKev,
      densityM3: config.density1e20M3 * 1e20,
    });
  };

  // Auto-refresh
  useEffect(() => {
    if (autoRefresh) {
      const timeout = setTimeout(runAllCalculations, 500);
      return () => clearTimeout(timeout);
    }
  }, [config, autoRefresh]);

  // Local fallback calculations
  const localMetrics = useMemo(() => {
    const n = config.density1e20M3 * 1e20;
    const T = config.temperatureKev;
    const B = config.magneticFieldT;
    const R = config.plasmaRadiusM;
    const a = R / config.aspectRatio;

    // Simplified confinement time (IPB98-like)
    const tau = 0.05 * Math.pow(R, 2) * Math.pow(B, 0.5) / Math.pow(T, 0.5);

    // Triple product
    const tripleProduct = n * T * tau;

    // Required triple product for D-T
    const requiredTriple = config.fuelCycle === 'p_b11' ? 5e23 : 3e21;
    const ignitionFraction = tripleProduct / requiredTriple;

    // Q factor
    const qFactor = Math.pow(Math.min(ignitionFraction, 1), 1.5) * 50;

    // Fusion power (simplified)
    const volume = 2 * Math.PI * R * Math.PI * a * a;
    const reactivity = 1e-22 * Math.exp(-20 / T);
    const fusionPower = n * n * reactivity * 17.6e6 * 1.6e-19 * volume;

    return {
      tripleProduct,
      requiredTriple,
      ignitionFraction: Math.min(ignitionFraction, 2),
      qFactor: Math.min(qFactor, 100),
      confinementTime: tau,
      fusionPower,
      isIgnited: ignitionFraction >= 1,
    };
  }, [config]);

  const analysisResult = analyzeQuery.data?.data;
  const lawsonResult = lawsonQuery.data?.data;
  const comparisonResult = compareReactorsQuery.data?.data;

  const isLoading = analyzeQuery.isPending || lawsonQuery.isPending || compareReactorsQuery.isPending;

  const getQColor = (q: number) => {
    if (q >= 10) return 'text-green-500';
    if (q >= 1) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getIgnitionColor = (fraction: number) => {
    if (fraction >= 1) return 'bg-green-500';
    if (fraction >= 0.5) return 'bg-yellow-500';
    if (fraction >= 0.1) return 'bg-orange-500';
    return 'bg-red-500';
  };

  // Get reactor info
  const currentReactorInfo = reactorTypesQuery.data?.data?.find(
    (r) => r.id === config.reactorType
  );
  const currentFuelInfo = fuelCyclesQuery.data?.data?.find(
    (f) => f.id === config.fuelCycle
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-3">
              <Flame className="h-8 w-8 text-orange-500" />
              Fusion Reactor Simulation
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              Interactive fusion physics simulation with 23+ reactor types and propulsion analysis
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
          <Card className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border-orange-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
                <Thermometer className="h-4 w-4" />
                <span className="text-xs font-medium">Temperature</span>
              </div>
              <div className="mt-1 font-mono text-lg">
                {config.temperatureKev.toFixed(0)} keV
              </div>
              <div className="text-xs text-muted-foreground">
                {(config.temperatureKev * 11.6e6).toExponential(1)} K
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 border-blue-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <Gauge className="h-4 w-4" />
                <span className="text-xs font-medium">Q Factor</span>
              </div>
              <div className={cn('mt-1 font-mono text-lg', getQColor(
                analysisResult?.energyBalance.qFactor || localMetrics.qFactor
              ))}>
                {(analysisResult?.energyBalance.qFactor || localMetrics.qFactor).toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground">
                {(analysisResult?.energyBalance.qFactor || localMetrics.qFactor) >= 1
                  ? 'Net energy gain'
                  : 'Below breakeven'}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border-green-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                <Target className="h-4 w-4" />
                <span className="text-xs font-medium">Ignition</span>
              </div>
              <div className="mt-1">
                <Badge className={cn(
                  'text-white',
                  getIgnitionColor(analysisResult?.confinement.ignitionFraction || localMetrics.ignitionFraction)
                )}>
                  {((analysisResult?.confinement.ignitionFraction || localMetrics.ignitionFraction) * 100).toFixed(1)}%
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {localMetrics.isIgnited ? 'Self-sustaining' : 'Requires input'}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border-purple-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                <Power className="h-4 w-4" />
                <span className="text-xs font-medium">Fusion Power</span>
              </div>
              <div className="mt-1 font-mono text-lg">
                {formatNumber(
                  (analysisResult?.reactions.fusionPowerW || localMetrics.fusionPower) / 1e6,
                  2
                )} MW
              </div>
              <div className="text-xs text-muted-foreground">
                Thermal output
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Main Visualization */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-orange-500" />
            {currentReactorInfo?.name || 'Fusion Reactor'} Simulation
          </CardTitle>
          <CardDescription>
            {currentReactorInfo?.description ||
              'Interactive 3D visualization of plasma confinement and fusion reactions. Press Play to start the animation.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <FusionReactorVisualizer
            initialConfig={{
              reactorType: reactorTypeToGeometry(config.reactorType) as any,
              plasmaRadius: config.plasmaRadiusM,
              temperature: config.temperatureKev,
              density: config.density1e20M3,
              magneticField: config.magneticFieldT,
              isAneutronic: config.fuelCycle === 'p_b11' ||
                           config.fuelCycle === 'd_he3',
            }}
            onConfigChange={(vizConfig) => {
              setConfig((prev) => ({
                ...prev,
                temperatureKev: vizConfig.temperature,
                density1e20M3: vizConfig.density,
                magneticFieldT: vizConfig.magneticField,
              }));
            }}
          />
        </CardContent>
      </Card>

      {/* Analysis Tabs */}
      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="config" className="flex items-center gap-1">
            <Calculator className="h-4 w-4" />
            <span className="hidden sm:inline">Config</span>
          </TabsTrigger>
          <TabsTrigger value="plasma" className="flex items-center gap-1">
            <Atom className="h-4 w-4" />
            <span className="hidden sm:inline">Plasma</span>
          </TabsTrigger>
          <TabsTrigger value="lawson" className="flex items-center gap-1">
            <Target className="h-4 w-4" />
            <span className="hidden sm:inline">Lawson</span>
          </TabsTrigger>
          <TabsTrigger value="propulsion" className="flex items-center gap-1">
            <Rocket className="h-4 w-4" />
            <span className="hidden sm:inline">Propulsion</span>
          </TabsTrigger>
          <TabsTrigger value="comparison" className="flex items-center gap-1">
            <Scale className="h-4 w-4" />
            <span className="hidden sm:inline">Compare</span>
          </TabsTrigger>
        </TabsList>

        {/* Configuration Tab */}
        <TabsContent value="config">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FlaskConical className="h-5 w-5" />
                  Reactor Configuration
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <label className="text-sm font-medium">Reactor Type</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                    value={config.reactorType}
                    onChange={(e) => setConfig((p) => ({ ...p, reactorType: e.target.value as FusionReactorType }))}
                  >
                    {reactorTypesQuery.data?.data?.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name} ({type.category})
                      </option>
                    )) || (
                      <>
                        <option value="tokamak">Tokamak</option>
                        <option value="stellarator">Stellarator</option>
                        <option value="spherical_tokamak">Spherical Tokamak</option>
                        <option value="field_reversed_configuration">FRC (TAE, Helion)</option>
                        <option value="inertial_laser">ICF (Laser)</option>
                        <option value="avalanche_superconductor">Avalanche Superconductor</option>
                        <option value="polywell">Polywell</option>
                        <option value="z_pinch">Z-Pinch</option>
                      </>
                    )}
                  </select>
                  {currentReactorInfo && (
                    <p className="text-xs text-muted-foreground mt-1">
                      TRL: {currentReactorInfo.trl} | {currentReactorInfo.description}
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-sm font-medium">Fuel Cycle</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3 bg-background"
                    value={config.fuelCycle}
                    onChange={(e) => setConfig((p) => ({ ...p, fuelCycle: e.target.value as FusionFuelCycle }))}
                  >
                    {fuelCyclesQuery.data?.data?.map((fuel) => (
                      <option key={fuel.id} value={fuel.id}>
                        {fuel.name} {fuel.aneutronic ? '(Aneutronic)' : ''}
                      </option>
                    )) || (
                      <>
                        <option value="d_t">D-T (Easiest)</option>
                        <option value="d_d">D-D</option>
                        <option value="d_he3">D-He3</option>
                        <option value="p_b11">p-B11 (Aneutronic)</option>
                        <option value="he3_he3">He3-He3</option>
                      </>
                    )}
                  </select>
                  {currentFuelInfo && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Energy: {currentFuelInfo.energyPerReaction} MeV | Optimal T: {currentFuelInfo.optimalTemp} keV
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Plasma Radius</label>
                    <span className="text-sm text-muted-foreground">{config.plasmaRadiusM.toFixed(1)} m</span>
                  </div>
                  <Slider
                    value={[config.plasmaRadiusM]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, plasmaRadiusM: v }))}
                    min={0.5}
                    max={10}
                    step={0.1}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Aspect Ratio</label>
                    <span className="text-sm text-muted-foreground">{config.aspectRatio.toFixed(1)}</span>
                  </div>
                  <Slider
                    value={[config.aspectRatio]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, aspectRatio: v }))}
                    min={1.5}
                    max={6}
                    step={0.1}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Input Power</label>
                    <span className="text-sm text-muted-foreground">{config.inputPowerMw.toFixed(0)} MW</span>
                  </div>
                  <Slider
                    value={[config.inputPowerMw]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, inputPowerMw: v }))}
                    min={1}
                    max={500}
                    step={1}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Atom className="h-5 w-5" />
                  Plasma Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Temperature</label>
                    <span className="text-sm text-muted-foreground">{config.temperatureKev.toFixed(0)} keV</span>
                  </div>
                  <Slider
                    value={[config.temperatureKev]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, temperatureKev: v }))}
                    min={1}
                    max={200}
                    step={1}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {(config.temperatureKev * 11.6e6).toExponential(1)} K
                  </p>
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Density</label>
                    <span className="text-sm text-muted-foreground">{config.density1e20M3.toFixed(2)} × 10²⁰ m⁻³</span>
                  </div>
                  <Slider
                    value={[config.density1e20M3]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, density1e20M3: v }))}
                    min={0.1}
                    max={10}
                    step={0.1}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium">Magnetic Field</label>
                    <span className="text-sm text-muted-foreground">{config.magneticFieldT.toFixed(1)} T</span>
                  </div>
                  <Slider
                    value={[config.magneticFieldT]}
                    onValueChange={([v]) => setConfig((p) => ({ ...p, magneticFieldT: v }))}
                    min={0.5}
                    max={30}
                    step={0.5}
                  />
                </div>

                {/* Quick info panel */}
                <div className="p-4 bg-muted/30 rounded-lg space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Confinement Time:</span>
                    <span className="font-mono">{formatNumber(localMetrics.confinementTime, 3)} s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Triple Product:</span>
                    <span className="font-mono">{formatNumber(localMetrics.tripleProduct, 2)} keV·s/m³</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Required:</span>
                    <span className="font-mono">{formatNumber(localMetrics.requiredTriple, 2)} keV·s/m³</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Plasma Analysis Tab */}
        <TabsContent value="plasma">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Atom className="h-5 w-5 text-purple-500" />
                Plasma Physics Analysis
              </CardTitle>
              <CardDescription>
                Detailed plasma parameters and reaction rates
              </CardDescription>
            </CardHeader>
            <CardContent>
              {analysisResult?.plasma ? (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {/* Plasma Properties */}
                  <div className="space-y-3">
                    <h4 className="font-semibold flex items-center gap-2">
                      <Thermometer className="h-4 w-4" />
                      Thermal Properties
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Temperature:</span>
                        <span className="font-mono">{((analysisResult.plasma.temperatureK || 0) / 11.6e6).toFixed(1)} keV</span>
                      </div>
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Pressure:</span>
                        <span className="font-mono">{formatNumber(analysisResult.plasma.pressurePa, 2)} Pa</span>
                      </div>
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Volume:</span>
                        <span className="font-mono">{formatNumber(analysisResult.plasma.volumeM3, 2)} m³</span>
                      </div>
                    </div>
                  </div>

                  {/* Plasma Scales */}
                  <div className="space-y-3">
                    <h4 className="font-semibold flex items-center gap-2">
                      <Waves className="h-4 w-4" />
                      Characteristic Scales
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Temperature:</span>
                        <span className="font-mono">{formatNumber(analysisResult.plasma.temperatureK, 2)} K</span>
                      </div>
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Pressure:</span>
                        <span className="font-mono">{formatNumber(analysisResult.plasma.pressurePa, 2)} Pa</span>
                      </div>
                      {analysisResult.plasma.beta && (
                        <div className="flex justify-between p-2 bg-muted/30 rounded">
                          <span>Beta (β):</span>
                          <span className="font-mono">{(analysisResult.plasma.beta * 100).toFixed(2)}%</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Plasma Frequencies */}
                  <div className="space-y-3">
                    <h4 className="font-semibold flex items-center gap-2">
                      <Activity className="h-4 w-4" />
                      Volume & Configuration
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between p-2 bg-muted/30 rounded">
                        <span>Volume:</span>
                        <span className="font-mono">{formatNumber(analysisResult.plasma.volumeM3, 2)} m³</span>
                      </div>
                      {analysisResult.plasma.beta && (
                        <div className="flex justify-between p-2 bg-muted/30 rounded">
                          <span>Beta (β):</span>
                          <span className="font-mono">{(analysisResult.plasma.beta * 100).toFixed(2)}%</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Atom className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to analyze plasma properties</p>
                </div>
              )}

              {/* Reactions Section */}
              {analysisResult?.reactions && (
                <div className="mt-6 pt-6 border-t">
                  <h4 className="font-semibold flex items-center gap-2 mb-4">
                    <Sparkles className="h-4 w-4" />
                    Fusion Reactions
                  </h4>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="p-4 bg-orange-500/10 rounded-lg border border-orange-500/30">
                      <div className="text-xs text-muted-foreground">Fusion Power</div>
                      <div className="text-xl font-mono mt-1">
                        {formatNumber(analysisResult.reactions.fusionPowerW / 1e6, 2)} MW
                      </div>
                    </div>
                    <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                      <div className="text-xs text-muted-foreground">Reaction Rate</div>
                      <div className="text-xl font-mono mt-1">
                        {formatNumber(analysisResult.reactions.totalRateS, 2)} /s
                      </div>
                    </div>
                    <div className="p-4 bg-yellow-500/10 rounded-lg border border-yellow-500/30">
                      <div className="text-xs text-muted-foreground">Neutron Power</div>
                      <div className="text-xl font-mono mt-1">
                        {formatNumber(analysisResult.reactions.neutronPowerW / 1e6, 2)} MW
                      </div>
                    </div>
                    <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/30">
                      <div className="text-xs text-muted-foreground">Charged Power</div>
                      <div className="text-xl font-mono mt-1">
                        {formatNumber(analysisResult.reactions.chargedPowerW / 1e6, 2)} MW
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Lawson Criterion Tab */}
        <TabsContent value="lawson">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5 text-green-500" />
                Lawson Criterion & Ignition Analysis
              </CardTitle>
              <CardDescription>
                Assessment of fusion ignition conditions and confinement quality
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {analysisResult?.confinement ? (
                <>
                  {/* Main Metrics */}
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className={cn(
                      'p-6 rounded-lg border text-center',
                      analysisResult.confinement.ignitionAchievable
                        ? 'bg-green-500/10 border-green-500/30'
                        : 'bg-yellow-500/10 border-yellow-500/30'
                    )}>
                      <div className="text-3xl font-mono mb-2">
                        {(analysisResult.confinement.ignitionFraction * 100).toFixed(1)}%
                      </div>
                      <div className="font-medium">Ignition Progress</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {analysisResult.confinement.ignitionAchievable
                          ? 'Self-sustaining possible!'
                          : 'Requires external heating'}
                      </div>
                    </div>

                    <div className="p-6 rounded-lg border bg-blue-500/10 border-blue-500/30 text-center">
                      <div className="text-3xl font-mono mb-2">
                        {formatNumber(analysisResult.confinement.tripleProduct, 2)}
                      </div>
                      <div className="font-medium">Triple Product</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        n × T × τ (keV·s/m³)
                      </div>
                    </div>

                    <div className="p-6 rounded-lg border bg-purple-500/10 border-purple-500/30 text-center">
                      <div className="text-3xl font-mono mb-2">
                        {formatNumber(analysisResult.confinement.confinementTimeS, 3)} s
                      </div>
                      <div className="font-medium">Confinement Time</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Calculated via scaling laws
                      </div>
                    </div>
                  </div>

                  {/* Confinement Details */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="p-4 bg-muted/30 rounded-lg">
                      <h4 className="font-semibold mb-3">Confinement Analysis</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span>Triple Product:</span>
                          <span className="font-mono">{formatNumber(analysisResult.confinement.tripleProduct, 2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Required Triple Product:</span>
                          <span className="font-mono">{formatNumber(analysisResult.confinement.requiredTripleProduct, 2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Ignition Fraction:</span>
                          <span className="font-mono">{(analysisResult.confinement.ignitionFraction * 100).toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Confinement Time:</span>
                          <span className="font-mono">{formatNumber(analysisResult.confinement.confinementTimeS, 3)} s</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-muted/30 rounded-lg">
                      <h4 className="font-semibold mb-3">Ignition Status</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2">
                          {analysisResult.confinement.ignitionAchievable ? (
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-yellow-500" />
                          )}
                          <span>{analysisResult.confinement.ignitionAchievable ? 'Ignition achievable' : 'Ignition not achievable'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Triple Product Diagram */}
                  <div className="p-4 bg-cyan-500/10 rounded-lg border border-cyan-500/30">
                    <h4 className="font-semibold mb-3 flex items-center gap-2">
                      <Info className="h-4 w-4" />
                      Understanding the Lawson Criterion
                    </h4>
                    <p className="text-sm text-muted-foreground mb-3">
                      The Lawson criterion states that for a fusion plasma to reach ignition
                      (self-sustaining fusion), the triple product n × T × τ must exceed a
                      fuel-dependent threshold. For D-T fuel, this is approximately 3×10²¹ keV·s/m³.
                    </p>
                    <div className="p-3 bg-background/50 rounded font-mono text-center">
                      n × T × τ_E {">"} 12kT / (E_fusion × {"<σv>"})
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Target className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to analyze ignition conditions</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Propulsion Tab */}
        <TabsContent value="propulsion">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Rocket className="h-5 w-5 text-blue-500" />
                Space Propulsion Analysis
              </CardTitle>
              <CardDescription>
                Thrust, specific impulse, and interplanetary mission capability
              </CardDescription>
            </CardHeader>
            <CardContent>
              {analysisResult?.propulsion ? (
                <div className="space-y-6">
                  {/* Main Propulsion Metrics */}
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30 text-center">
                      <div className="text-2xl font-mono">
                        {formatNumber(analysisResult.propulsion.thrustN, 2)} N
                      </div>
                      <div className="font-medium mt-1">Thrust</div>
                    </div>

                    <div className="p-4 bg-cyan-500/10 rounded-lg border border-cyan-500/30 text-center">
                      <div className="text-2xl font-mono">
                        {formatNumber(analysisResult.propulsion.specificImpulseS, 0)} s
                      </div>
                      <div className="font-medium mt-1">Specific Impulse</div>
                    </div>

                    <div className="p-4 bg-purple-500/10 rounded-lg border border-purple-500/30 text-center">
                      <div className="text-2xl font-mono">
                        {formatNumber(analysisResult.propulsion.exhaustVelocityMs / 1000, 1)} km/s
                      </div>
                      <div className="font-medium mt-1">Exhaust Velocity</div>
                    </div>

                    <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/30 text-center">
                      <div className="text-2xl font-mono">
                        {(analysisResult.propulsion.directConversionEfficiency * 100).toFixed(1)}%
                      </div>
                      <div className="font-medium mt-1">Efficiency</div>
                    </div>
                  </div>

                  {/* Mission Analysis */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="p-4 bg-muted/30 rounded-lg">
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <Rocket className="h-4 w-4" />
                        Propulsion Analysis
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span>Thrust:</span>
                          <span className="font-mono">
                            {formatNumber(analysisResult.propulsion.thrustN, 2)} N
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Specific Impulse:</span>
                          <span className="font-mono">
                            {formatNumber(analysisResult.propulsion.specificImpulseS, 0)} s
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Mass Flow Rate:</span>
                          <span className="font-mono">
                            {formatNumber(analysisResult.propulsion.massFlowKgS, 4)} kg/s
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Exhaust Velocity:</span>
                          <span className="font-mono">
                            {formatNumber(analysisResult.propulsion.exhaustVelocityMs / 1000, 2)} km/s
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-muted/30 rounded-lg">
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        Mission Capability
                      </h4>
                      <div className="space-y-3">
                        <div className={cn(
                          'p-2 rounded flex items-center gap-2',
                          analysisResult.propulsion.interplanetaryCapable
                            ? 'bg-green-500/20 text-green-600 dark:text-green-400'
                            : 'bg-red-500/20 text-red-600 dark:text-red-400'
                        )}>
                          {analysisResult.propulsion.interplanetaryCapable
                            ? <CheckCircle2 className="h-4 w-4" />
                            : <AlertTriangle className="h-4 w-4" />}
                          Interplanetary Travel
                        </div>
                        <div className={cn(
                          'p-2 rounded flex items-center gap-2',
                          analysisResult.propulsion.interstellarPrecursorCapable
                            ? 'bg-green-500/20 text-green-600 dark:text-green-400'
                            : 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400'
                        )}>
                          {analysisResult.propulsion.interstellarPrecursorCapable
                            ? <CheckCircle2 className="h-4 w-4" />
                            : <AlertTriangle className="h-4 w-4" />}
                          Interstellar Precursor
                        </div>
                        <div className="p-2 rounded bg-blue-500/20">
                          <span className="text-sm">Direct Conversion: </span>
                          <Badge variant="outline">{(analysisResult.propulsion.directConversionEfficiency * 100).toFixed(0)}%</Badge>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Propulsion Info */}
                  <div className="p-4 bg-blue-500/10 rounded-lg border border-blue-500/30">
                    <h4 className="font-semibold mb-2">Fusion Propulsion Characteristics</h4>
                    <p className="text-sm text-muted-foreground">
                      Fusion propulsion systems offer high specific impulse for deep space missions.
                      The exhaust velocity of {formatNumber(analysisResult.propulsion.exhaustVelocityMs / 1000, 1)} km/s
                      enables efficient interplanetary travel with reduced propellant requirements.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Rocket className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to analyze propulsion capability</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Comparison Tab */}
        <TabsContent value="comparison">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-purple-500" />
                Reactor Type Comparison
              </CardTitle>
              <CardDescription>
                Compare different fusion reactor approaches for your configuration
              </CardDescription>
            </CardHeader>
            <CardContent>
              {comparisonResult ? (
                <div className="space-y-6">
                  {/* Best Reactor Highlight */}
                  {comparisonResult.recommendation && (
                    <div className="p-4 bg-green-500/10 rounded-lg border border-green-500/30">
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="h-5 w-5 text-green-500" />
                        <span className="font-semibold text-green-600 dark:text-green-400">
                          Recommendation
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {comparisonResult.recommendation}
                      </p>
                    </div>
                  )}

                  {/* Comparison Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">Reactor</th>
                          <th className="text-right p-2">TRL</th>
                          <th className="text-right p-2">Category</th>
                          <th className="text-right p-2">Est. Q Factor</th>
                          <th className="text-right p-2">Propulsion</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparisonResult.reactors?.slice(0, 10).map((comp) => (
                          <tr
                            key={comp.id}
                            className="border-b"
                          >
                            <td className="p-2 font-medium">
                              {comp.name}
                            </td>
                            <td className="p-2 text-right font-mono">
                              {comp.trl}
                            </td>
                            <td className="p-2 text-right">
                              <Badge variant="outline">{comp.category}</Badge>
                            </td>
                            <td className="p-2 text-right font-mono">
                              {comp.estimatedQFactor.toFixed(2)}
                            </td>
                            <td className="p-2 text-right">
                              {comp.suitableForPropulsion ? (
                                <CheckCircle2 className="h-4 w-4 text-green-500 ml-auto" />
                              ) : (
                                <AlertTriangle className="h-4 w-4 text-yellow-500 ml-auto" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Feasibility Assessment */}
                  {analysisResult?.feasibility && (
                    <div className="grid gap-4 md:grid-cols-2 mt-6">
                      <div className="p-4 bg-muted/30 rounded-lg">
                        <h4 className="font-semibold mb-3 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                          Advantages
                        </h4>
                        <ul className="space-y-1">
                          {analysisResult.feasibility.advantages.map((adv, i) => (
                            <li key={i} className="text-sm flex items-start gap-2">
                              <span className="text-green-500">+</span>
                              {adv}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-4 bg-muted/30 rounded-lg">
                        <h4 className="font-semibold mb-3 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-yellow-500" />
                          Challenges
                        </h4>
                        <ul className="space-y-1">
                          {analysisResult.feasibility.challenges.map((challenge, i) => (
                            <li key={i} className="text-sm flex items-start gap-2">
                              <span className="text-yellow-500">!</span>
                              {challenge}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Scale className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Click Calculate to compare reactor types</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Energy Balance Summary */}
      {analysisResult?.energyBalance && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Energy Balance Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Q Factor</h4>
                <div className={cn('text-2xl font-mono', getQColor(analysisResult.energyBalance.qFactor))}>
                  {analysisResult.energyBalance.qFactor.toFixed(2)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {analysisResult.energyBalance.qFactor >= 10 ? 'Commercial viable' :
                   analysisResult.energyBalance.qFactor >= 1 ? 'Net energy gain' :
                   'Below breakeven'}
                </p>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Input Power</h4>
                <div className="text-2xl font-mono">
                  {formatNumber(analysisResult.energyBalance.inputPowerW / 1e6, 1)} MW
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  External heating
                </p>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Fusion Power</h4>
                <div className="text-2xl font-mono">
                  {formatNumber(analysisResult.energyBalance.fusionPowerW / 1e6, 1)} MW
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Total thermal output
                </p>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Status</h4>
                <div className="text-2xl font-mono">
                  {analysisResult.energyBalance.status}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Energy status
                </p>
              </div>
            </div>

            {/* Status Badges */}
            <div className="flex flex-wrap gap-2 mt-4">
              <Badge variant={analysisResult.energyBalance.breakevenAchieved ? 'default' : 'destructive'}>
                {analysisResult.energyBalance.breakevenAchieved ? 'At Breakeven' : 'Below Breakeven'}
              </Badge>
              <Badge variant={analysisResult.energyBalance.ignitionAchieved ? 'default' : 'secondary'}>
                {analysisResult.energyBalance.ignitionAchieved ? 'Ignited' : 'Not Ignited'}
              </Badge>
              <Badge variant={analysisResult.energyBalance.status === 'high_gain' ? 'default' : 'outline'}>
                {analysisResult.energyBalance.status === 'high_gain' ? 'Commercial Viable' : 'Pre-Commercial'}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
