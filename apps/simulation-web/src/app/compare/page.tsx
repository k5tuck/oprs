'use client';

import { useState, useMemo } from 'react';
import { useQuery, QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { simulations, type Simulation } from '@/lib/api';
import { formatNumber } from '@/lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  Zap,
  Atom,
  Loader2,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
  GitCompare,
} from 'lucide-react';

const queryClient = new QueryClient();

interface ComparisonMetric {
  name: string;
  key: string;
  unit: string;
  getValue: (sim: Simulation) => number | undefined;
}

const casimirMetrics: ComparisonMetric[] = [
  { name: 'Force/Area', key: 'force_per_area_pa', unit: 'Pa', getValue: (sim) => sim.results?.force_per_area_pa },
  { name: 'Energy/Area', key: 'energy_per_area_j_m2', unit: 'J/m²', getValue: (sim) => sim.results?.energy_per_area_j_m2 },
  { name: 'Gap', key: 'gap_nm', unit: 'nm', getValue: (sim) => (sim.parameters?.gap_nm as number) || sim.results?.gap_nm },
  { name: 'Temperature', key: 'temperature_k', unit: 'K', getValue: (sim) => (sim.parameters?.temperature_k as number) || 0 },
];

const fdtdMetrics: ComparisonMetric[] = [
  { name: 'Max E-field', key: 'max_e_field', unit: 'V/m', getValue: (sim) => sim.results?.max_e_field },
  { name: 'Total Energy', key: 'total_energy', unit: 'J', getValue: (sim) => sim.results?.total_energy },
  { name: 'Grid X', key: 'nx', unit: 'cells', getValue: (sim) => (sim.parameters?.nx as number) || (sim.config?.nx as number) },
  { name: 'Grid Y', key: 'ny', unit: 'cells', getValue: (sim) => (sim.parameters?.ny as number) || (sim.config?.ny as number) },
  { name: 'Time Steps', key: 'steps', unit: 'steps', getValue: (sim) => (sim.parameters?.steps as number) || (sim.config?.steps as number) },
  { name: 'Elapsed', key: 'elapsed_ms', unit: 'ms', getValue: (sim) => sim.results?.elapsed_ms },
];

function ComparePageContent() {
  const [selectedExperiments, setSelectedExperiments] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'chart' | 'radar'>('table');
  const [typeFilter, setTypeFilter] = useState<'all' | 'casimir' | 'fdtd'>('all');

  const { data: simulationsData, isLoading, refetch } = useQuery({
    queryKey: ['simulations-compare'],
    queryFn: () => simulations.list(),
    select: (data) => data.data?.filter(s => s.status === 'completed'),
  });

  const filteredSimulations = typeFilter === 'all'
    ? simulationsData || []
    : simulationsData?.filter(s => s.type === typeFilter) || [];

  const toggleExperiment = (id: string) => {
    setSelectedExperiments(prev =>
      prev.includes(id)
        ? prev.filter(e => e !== id)
        : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const selectedResults = (simulationsData || []).filter(r => selectedExperiments.includes(r.id));

  const dominantType = useMemo(() => {
    if (selectedResults.length === 0) return null;
    const types = selectedResults.map(r => r.type);
    const casimirCount = types.filter(t => t === 'casimir').length;
    const fdtdCount = types.filter(t => t === 'fdtd').length;
    return casimirCount >= fdtdCount ? 'casimir' : 'fdtd';
  }, [selectedResults]);

  const metrics = dominantType === 'casimir' ? casimirMetrics : fdtdMetrics;

  const chartData = useMemo(() => {
    if (selectedResults.length === 0) return [];
    return metrics.map(metric => {
      const dataPoint: Record<string, string | number> = { name: metric.name };
      selectedResults.forEach((sim, idx) => {
        const value = metric.getValue(sim);
        dataPoint[`exp${idx + 1}`] = value !== undefined ? Math.abs(value) : 0;
        dataPoint[`name${idx + 1}`] = sim.name.substring(0, 20);
      });
      return dataPoint;
    });
  }, [selectedResults, metrics]);

  const radarData = useMemo(() => {
    if (selectedResults.length === 0 || metrics.length === 0) return [];

    const allValues = metrics.map(metric => {
      const values = selectedResults.map(sim => Math.abs(metric.getValue(sim) || 0));
      return { max: Math.max(...values), min: Math.min(...values) };
    });

    return metrics.map((metric, idx) => {
      const dataPoint: Record<string, string | number> = { subject: metric.name };
      const range = allValues[idx].max - allValues[idx].min;

      selectedResults.forEach((sim, simIdx) => {
        const value = Math.abs(metric.getValue(sim) || 0);
        const normalized = range > 0 ? ((value - allValues[idx].min) / range) * 100 : 50;
        dataPoint[`exp${simIdx + 1}`] = normalized;
      });
      return dataPoint;
    });
  }, [selectedResults, metrics]);

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'casimir': return <Zap className="h-4 w-4 text-yellow-500" />;
      case 'fdtd': return <Atom className="h-4 w-4 text-blue-500" />;
      default: return <Atom className="h-4 w-4" />;
    }
  };

  const chartColors = ['#3b82f6', '#22c55e', '#a855f7', '#f97316'];

  return (
    <div className="container px-4 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Compare Experiments</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1 sm:mt-2">
            Select up to 4 experiments to compare side-by-side. Analyze metrics and identify trends.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4 sm:mr-2" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-4">
        {/* Experiment selector */}
        <div className="lg:col-span-1 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Select Experiments</CardTitle>
              <CardDescription>Select up to 4 to compare</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Button
                  variant={typeFilter === 'all' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTypeFilter('all')}
                  className="flex-1"
                >
                  All
                </Button>
                <Button
                  variant={typeFilter === 'casimir' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTypeFilter('casimir')}
                  className="flex-1"
                >
                  <Zap className="h-3 w-3 mr-1" />
                  Casimir
                </Button>
                <Button
                  variant={typeFilter === 'fdtd' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTypeFilter('fdtd')}
                  className="flex-1"
                >
                  <Atom className="h-3 w-3 mr-1" />
                  FDTD
                </Button>
              </div>

              {isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredSimulations.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No completed experiments found
                </div>
              ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {filteredSimulations.map((sim) => (
                    <label
                      key={sim.id}
                      className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                        selectedExperiments.includes(sim.id)
                          ? 'border-primary bg-primary/5'
                          : 'hover:bg-muted'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedExperiments.includes(sim.id)}
                        onChange={() => toggleExperiment(sim.id)}
                        disabled={!selectedExperiments.includes(sim.id) && selectedExperiments.length >= 4}
                        className="mt-1"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {getTypeIcon(sim.type)}
                          <p className="font-medium text-sm truncate">{sim.name}</p>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(sim.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {selectedResults.length >= 2 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Quick Stats</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {metrics.slice(0, 3).map(metric => {
                  const values = selectedResults.map(sim => metric.getValue(sim) || 0);
                  const max = Math.max(...values.map(Math.abs));
                  const min = Math.min(...values.map(Math.abs));
                  const diff = ((max - min) / (min || 1)) * 100;

                  return (
                    <div key={metric.key} className="p-2 bg-muted rounded-md">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{metric.name}</span>
                        <span className={`flex items-center gap-1 font-medium ${diff > 0 ? 'text-green-500' : 'text-muted-foreground'}`}>
                          {diff > 10 ? <TrendingUp className="h-3 w-3" /> : diff < -10 ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                          {diff.toFixed(1)}% spread
                        </span>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Comparison view */}
        <div className="lg:col-span-3">
          {selectedResults.length === 0 ? (
            <Card className="p-12 text-center">
              <div className="text-muted-foreground">
                <GitCompare className="mx-auto h-12 w-12 mb-4 opacity-50" />
                <p className="text-lg font-medium">No experiments selected</p>
                <p className="text-sm mt-1">Select experiments from the left panel to compare</p>
              </div>
            </Card>
          ) : (
            <div className="space-y-6">
              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as typeof viewMode)}>
                <div className="flex items-center justify-between mb-4">
                  <TabsList>
                    <TabsTrigger value="table">Table View</TabsTrigger>
                    <TabsTrigger value="chart">Bar Chart</TabsTrigger>
                    <TabsTrigger value="radar">Radar</TabsTrigger>
                  </TabsList>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedExperiments([])}
                  >
                    Clear selection
                  </Button>
                </div>

                <TabsContent value="table">
                  <Card>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b bg-muted/50">
                              <th className="text-left p-4 font-medium">Metric</th>
                              {selectedResults.map((result, idx) => (
                                <th key={result.id} className="text-left p-4 font-medium min-w-[150px]">
                                  <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: chartColors[idx] }} />
                                    <div className="truncate">{result.name}</div>
                                  </div>
                                  <div className="text-xs font-normal text-muted-foreground">
                                    {new Date(result.createdAt).toLocaleDateString()}
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {metrics.map((metric) => (
                              <tr key={metric.key} className="hover:bg-muted/30">
                                <td className="p-4 font-medium">
                                  {metric.name}
                                  <span className="text-xs text-muted-foreground ml-1">({metric.unit})</span>
                                </td>
                                {selectedResults.map((result) => {
                                  const value = metric.getValue(result);
                                  return (
                                    <td key={result.id} className="p-4 font-mono text-sm">
                                      {value !== undefined ? formatNumber(value, 4) : '-'}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Delta analysis for 2 experiments */}
                  {selectedResults.length === 2 && (
                    <Card className="mt-6">
                      <CardHeader>
                        <CardTitle className="text-base">Delta Analysis</CardTitle>
                        <CardDescription>
                          Comparing {selectedResults[0].name} vs {selectedResults[1].name}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                          {metrics.map((metric) => {
                            const val1 = metric.getValue(selectedResults[0]) || 0;
                            const val2 = metric.getValue(selectedResults[1]) || 0;
                            const delta = val2 - val1;
                            const percentChange = val1 !== 0 ? ((delta / Math.abs(val1)) * 100) : 0;

                            return (
                              <div key={metric.key} className="p-3 rounded-md bg-muted/30">
                                <p className="text-xs text-muted-foreground">{metric.name}</p>
                                <p className={`text-lg font-semibold ${percentChange > 0 ? 'text-green-500' : percentChange < 0 ? 'text-red-500' : ''}`}>
                                  {percentChange > 0 ? '+' : ''}{percentChange.toFixed(1)}%
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Δ = {formatNumber(delta, 3)} {metric.unit}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                <TabsContent value="chart">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Metric Comparison</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[400px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                            <XAxis type="number" tickFormatter={(v) => formatNumber(v, 1)} />
                            <YAxis dataKey="name" type="category" width={100} />
                            <Tooltip
                              formatter={(value: number) => formatNumber(value, 4)}
                              contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
                            />
                            <Legend />
                            {selectedResults.map((sim, idx) => (
                              <Bar
                                key={sim.id}
                                dataKey={`exp${idx + 1}`}
                                name={sim.name.substring(0, 20)}
                                fill={chartColors[idx]}
                              />
                            ))}
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="radar">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Normalized Comparison</CardTitle>
                      <CardDescription>Values normalized to 0-100 scale for comparison</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[400px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart data={radarData}>
                            <PolarGrid className="stroke-muted" />
                            <PolarAngleAxis dataKey="subject" className="text-xs" />
                            <PolarRadiusAxis angle={30} domain={[0, 100]} />
                            {selectedResults.map((sim, idx) => (
                              <Radar
                                key={sim.id}
                                name={sim.name.substring(0, 20)}
                                dataKey={`exp${idx + 1}`}
                                stroke={chartColors[idx]}
                                fill={chartColors[idx]}
                                fillOpacity={0.2}
                              />
                            ))}
                            <Legend />
                            <Tooltip
                              formatter={(value: number) => `${value.toFixed(1)}%`}
                              contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <QueryClientProvider client={queryClient}>
      <ComparePageContent />
    </QueryClientProvider>
  );
}
