'use client';

import { useState } from 'react';
import { useQuery, useMutation, QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { simulations, type Simulation } from '@/lib/api';
import { formatNumber } from '@/lib/utils';
import {
  Atom,
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  RefreshCw,
  Play,
  Eye,
  BarChart3,
  Calendar,
  Timer,
} from 'lucide-react';
import Link from 'next/link';

const queryClient = new QueryClient();

function HistoryPageContent() {
  const [selectedRun, setSelectedRun] = useState<Simulation | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const { data: simulationsData, isLoading, refetch } = useQuery({
    queryKey: ['simulations-history'],
    queryFn: () => simulations.list(),
    refetchInterval: (query) => {
      const data = query.state.data?.data;
      if (data?.some((s) => s.status === 'running' || s.status === 'pending')) {
        return 3000;
      }
      return false;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: simulations.delete,
    onSuccess: () => {
      refetch();
      if (selectedRun) {
        setSelectedRun(null);
      }
    },
  });

  const runs = simulationsData?.data || [];

  const filteredRuns = filter === 'all'
    ? runs
    : runs.filter(r => r.type === filter || r.status === filter);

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
      case 'completed': return 'text-green-500 bg-green-500/10';
      case 'failed': return 'text-red-500 bg-red-500/10';
      case 'running': return 'text-blue-500 bg-blue-500/10';
      case 'pending': return 'text-yellow-500 bg-yellow-500/10';
      default: return 'text-gray-500 bg-gray-500/10';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'casimir': return <Zap className="h-4 w-4 text-yellow-500" />;
      case 'fdtd': return <Atom className="h-4 w-4 text-blue-500" />;
      default: return <Atom className="h-4 w-4" />;
    }
  };

  const getResultsSummary = (sim: Simulation): string => {
    if (!sim.results) return '';
    if (sim.type === 'casimir') {
      if (sim.results.force_per_area_pa) {
        return `Force: ${formatNumber(sim.results.force_per_area_pa, 3)} Pa`;
      }
    }
    if (sim.type === 'fdtd') {
      if (sim.results.max_e_field) {
        return `Max E-field: ${formatNumber(sim.results.max_e_field, 3)} V/m`;
      }
    }
    return '';
  };

  const getDuration = (sim: Simulation): string | null => {
    if (!sim.completedAt) return null;
    const start = new Date(sim.createdAt);
    const end = new Date(sim.completedAt);
    const durationMs = end.getTime() - start.getTime();
    if (durationMs < 1000) return `${durationMs}ms`;
    if (durationMs < 60000) return `${(durationMs / 1000).toFixed(1)}s`;
    return `${Math.round(durationMs / 60000)}min`;
  };

  const stats = {
    total: runs.length,
    completed: runs.filter(r => r.status === 'completed').length,
    running: runs.filter(r => r.status === 'running').length,
    failed: runs.filter(r => r.status === 'failed').length,
  };

  return (
    <div className="container px-4 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Experiment History</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1 sm:mt-2">
            Browse past experiments, view results, and replay simulations
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4 sm:mr-2" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Runs</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-500/10">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold">{stats.completed}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10">
                <Loader2 className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Running</p>
                <p className="text-2xl font-bold">{stats.running}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-500/10">
                <XCircle className="h-5 w-5 text-red-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Failed</p>
                <p className="text-2xl font-bold">{stats.failed}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 sm:gap-6">
        {/* Filters sidebar */}
        <div className="w-full lg:w-64 shrink-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Filters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <button
                onClick={() => setFilter('all')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm ${filter === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                All Experiments
              </button>
              <div className="border-t my-2" />
              <p className="text-xs text-muted-foreground px-3">By Type</p>
              <button
                onClick={() => setFilter('casimir')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-2 ${filter === 'casimir' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                <Zap className="h-4 w-4" />
                Casimir Effect
              </button>
              <button
                onClick={() => setFilter('fdtd')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-2 ${filter === 'fdtd' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                <Atom className="h-4 w-4" />
                FDTD
              </button>
              <div className="border-t my-2" />
              <p className="text-xs text-muted-foreground px-3">By Status</p>
              <button
                onClick={() => setFilter('completed')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-2 ${filter === 'completed' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                Completed
              </button>
              <button
                onClick={() => setFilter('running')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-2 ${filter === 'running' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                <Loader2 className="h-4 w-4 text-blue-500" />
                Running
              </button>
              <button
                onClick={() => setFilter('failed')}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-2 ${filter === 'failed' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                <XCircle className="h-4 w-4 text-red-500" />
                Failed
              </button>
            </CardContent>
          </Card>
        </div>

        {/* Main content */}
        <div className="flex-1">
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Experiment Runs</CardTitle>
                <span className="text-sm text-muted-foreground">
                  {filteredRuns.length} experiment{filteredRuns.length !== 1 ? 's' : ''}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : filteredRuns.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Atom className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium">No experiments found</p>
                  <p className="text-sm mt-1">Run a simulation to see it here</p>
                </div>
              ) : (
                <div className="divide-y">
                  {filteredRuns.map((run) => (
                    <div
                      key={run.id}
                      onClick={() => setSelectedRun(run)}
                      className={`p-4 hover:bg-muted/50 cursor-pointer transition-colors ${selectedRun?.id === run.id ? 'bg-muted' : ''}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-3">
                          {getTypeIcon(run.type)}
                          <div>
                            <h4 className="font-medium">{run.name}</h4>
                            <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                              <span className="capitalize">{run.type}</span>
                              <span className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 ${getStatusColor(run.status)}`}>
                                {getStatusIcon(run.status)}
                                {run.status}
                              </span>
                              {run.status === 'running' && run.progress > 0 && (
                                <span>{run.progress}%</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-sm text-muted-foreground">
                          <div className="flex items-center gap-1 justify-end">
                            <Calendar className="h-3 w-3" />
                            {format(new Date(run.createdAt), 'MMM d, yyyy')}
                          </div>
                          <div className="flex items-center gap-1 justify-end mt-1">
                            <Clock className="h-3 w-3" />
                            {format(new Date(run.createdAt), 'h:mm a')}
                          </div>
                        </div>
                      </div>
                      {getResultsSummary(run) && (
                        <p className="mt-2 text-sm text-muted-foreground font-mono">
                          {getResultsSummary(run)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Details panel */}
        {selectedRun && (
          <div className="w-full lg:w-80 shrink-0">
            <Card className="sticky top-20">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Run Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground">Experiment ID</p>
                  <p className="font-mono text-xs truncate">{selectedRun.id}</p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Type</p>
                  <p className="text-sm capitalize">{selectedRun.type}</p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${getStatusColor(selectedRun.status)}`}>
                    {getStatusIcon(selectedRun.status)}
                    {selectedRun.status}
                  </span>
                </div>

                {getDuration(selectedRun) && (
                  <div>
                    <p className="text-xs text-muted-foreground">Duration</p>
                    <p className="text-sm flex items-center gap-1">
                      <Timer className="h-3 w-3" />
                      {getDuration(selectedRun)}
                    </p>
                  </div>
                )}

                <div>
                  <p className="text-xs text-muted-foreground mb-2">Parameters</p>
                  <pre className="text-xs bg-muted p-2 rounded-md overflow-x-auto max-h-32">
                    {JSON.stringify(selectedRun.parameters, null, 2)}
                  </pre>
                </div>

                {selectedRun.results && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Results</p>
                    <pre className="text-xs bg-muted p-2 rounded-md overflow-x-auto max-h-32">
                      {JSON.stringify(selectedRun.results, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedRun.errorMessage && (
                  <div>
                    <p className="text-xs text-red-500 mb-1">Error</p>
                    <p className="text-sm text-red-500">{selectedRun.errorMessage}</p>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <Link href={`/simulations?id=${selectedRun.id}`} className="flex-1">
                    <Button variant="default" size="sm" className="w-full">
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                  </Link>
                  <Link href={`/compare?ids=${selectedRun.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      <BarChart3 className="h-4 w-4 mr-1" />
                      Compare
                    </Button>
                  </Link>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-red-500 hover:text-red-600 hover:bg-red-50"
                  onClick={() => deleteMutation.mutate(selectedRun.id)}
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Delete
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <QueryClientProvider client={queryClient}>
      <HistoryPageContent />
    </QueryClientProvider>
  );
}
