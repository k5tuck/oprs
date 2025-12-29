'use client';

import { type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  Zap,
  Atom,
  Play,
  Pause,
  RotateCcw,
  Box,
  Save,
  Download,
  Eye,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  FileText,
  BookOpen,
  Brain,
  Lightbulb,
  FlaskConical,
  GitBranch,
  Network,
  Focus,
  ChevronRight,
  Sparkles,
  Activity,
  BarChart3,
  Settings,
} from 'lucide-react';
import { formatNumber } from '@/lib/utils';

// ===== Simulation Sidebar Content =====
interface SimulationSidebarProps {
  simulation: {
    id: string;
    name: string;
    type: 'casimir' | 'fdtd';
    status: 'pending' | 'running' | 'completed' | 'failed';
    progress?: number;
    results?: Record<string, unknown>;
    parameters?: Record<string, unknown>;
    errorMessage?: string;
  } | null;
  onDelete?: () => void;
  onViewVisualization?: () => void;
  onSaveVisualization?: () => void;
  isVisualizationVisible?: boolean;
  isSaving?: boolean;
}

export function SimulationSidebarContent({
  simulation,
  onDelete,
  onViewVisualization,
  onSaveVisualization,
  isVisualizationVisible,
  isSaving,
}: SimulationSidebarProps) {
  if (!simulation) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Atom className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p className="font-medium">No simulation selected</p>
        <p className="text-sm mt-1">Select a simulation from the history to view details</p>
      </div>
    );
  }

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          {simulation.type === 'casimir' ? (
            <Zap className="h-5 w-5 text-yellow-500" />
          ) : (
            <Atom className="h-5 w-5 text-blue-500" />
          )}
          <span className="font-medium capitalize">{simulation.type}</span>
        </div>
        <h3 className="font-semibold text-lg">{simulation.name}</h3>
        <div className="flex items-center gap-2 mt-2">
          {getStatusIcon(simulation.status)}
          <span className="capitalize text-sm">{simulation.status}</span>
          {simulation.status === 'running' && simulation.progress !== undefined && (
            <span className="text-xs text-muted-foreground">({simulation.progress}%)</span>
          )}
        </div>
      </div>

      {/* Parameters */}
      {simulation.parameters && Object.keys(simulation.parameters).length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Parameters
          </h4>
          <div className="space-y-1">
            {Object.entries(simulation.parameters).slice(0, 6).map(([key, value]) => (
              <div key={key} className="flex justify-between text-sm">
                <span className="text-muted-foreground capitalize">{key.replace(/_/g, ' ')}</span>
                <span className="font-mono">{typeof value === 'object' ? JSON.stringify(value) : String(value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {simulation.status === 'completed' && simulation.results && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Results
          </h4>
          <div className="space-y-1">
            {simulation.type === 'casimir' && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Force/Area</span>
                  <span className="font-mono">{formatNumber(Number(simulation.results.force_per_area_pa ?? 0), 4)} Pa</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Energy/Area</span>
                  <span className="font-mono">{formatNumber(Number(simulation.results.energy_per_area_j_m2 ?? 0), 4)} J/m²</span>
                </div>
              </>
            )}
            {simulation.type === 'fdtd' && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Max E-field</span>
                  <span className="font-mono">{formatNumber(Number(simulation.results.max_e_field ?? 0), 4)} V/m</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Energy</span>
                  <span className="font-mono">{formatNumber(Number(simulation.results.total_energy ?? 0), 4)} J</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Runtime</span>
                  <span className="font-mono">{String(simulation.results.elapsed_ms ?? 0)} ms</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Error */}
      {simulation.errorMessage && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-sm text-red-400">
          <strong>Error:</strong> {simulation.errorMessage}
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2 pt-4 border-t">
        {simulation.status === 'completed' && (
          <>
            <Button
              variant="default"
              size="sm"
              className="w-full"
              onClick={onViewVisualization}
            >
              <Box className="h-4 w-4 mr-2" />
              {isVisualizationVisible ? 'Hide 3D View' : 'View 3D Visualization'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={onSaveVisualization}
              disabled={isSaving}
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Visualization
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete Simulation
        </Button>
      </div>
    </div>
  );
}

// ===== Paper Sidebar Content =====
interface PaperSidebarProps {
  paper: {
    id: string;
    title: string;
    authors: string[];
    abstract: string;
    source: string;
    url?: string;
    pdfUrl?: string;
    pdfPath?: string;
    arxivId?: string;
    doi?: string;
    publishedDate?: string;
    journal?: string;
    tags: string[];
  } | null;
  onViewPdf?: () => void;
  onDownloadPdf?: () => void;
  onDelete?: () => void;
  onFindSimilar?: () => void;
  isLoadingPdf?: boolean;
}

export function PaperSidebarContent({
  paper,
  onViewPdf,
  onDownloadPdf,
  onDelete,
  onFindSimilar,
  isLoadingPdf,
}: PaperSidebarProps) {
  if (!paper) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p className="font-medium">No paper selected</p>
        <p className="text-sm mt-1">Select a paper to view details</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <h3 className="font-semibold text-lg leading-tight">{paper.title}</h3>
        <p className="text-sm text-muted-foreground mt-2">
          {paper.authors.slice(0, 3).join(', ')}
          {paper.authors.length > 3 && ` +${paper.authors.length - 3} more`}
        </p>
      </div>

      {/* Metadata */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Source:</span>
          <span className="capitalize">{paper.source}</span>
        </div>
        {paper.publishedDate && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Published:</span>
            <span>{paper.publishedDate}</span>
          </div>
        )}
        {paper.journal && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Journal:</span>
            <span>{paper.journal}</span>
          </div>
        )}
        {paper.arxivId && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">arXiv:</span>
            <span className="font-mono text-xs">{paper.arxivId}</span>
          </div>
        )}
        {paper.doi && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">DOI:</span>
            <span className="font-mono text-xs">{paper.doi}</span>
          </div>
        )}
      </div>

      {/* Tags */}
      {paper.tags.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Tags
          </h4>
          <div className="flex flex-wrap gap-1">
            {paper.tags.map((tag, i) => (
              <span key={i} className="px-2 py-0.5 bg-secondary rounded-full text-xs">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Abstract preview */}
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Abstract
        </h4>
        <p className="text-sm text-muted-foreground line-clamp-4">{paper.abstract}</p>
      </div>

      {/* Actions */}
      <div className="space-y-2 pt-4 border-t">
        {paper.pdfPath ? (
          <Button
            variant="default"
            size="sm"
            className="w-full"
            onClick={onViewPdf}
            disabled={isLoadingPdf}
          >
            {isLoadingPdf ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Eye className="h-4 w-4 mr-2" />
            )}
            View PDF
          </Button>
        ) : paper.pdfUrl ? (
          <Button
            variant="default"
            size="sm"
            className="w-full"
            onClick={onDownloadPdf}
          >
            <Download className="h-4 w-4 mr-2" />
            Download PDF
          </Button>
        ) : null}

        {paper.url && (
          <a href={paper.url} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="outline" size="sm" className="w-full">
              <ExternalLink className="h-4 w-4 mr-2" />
              Open Source
            </Button>
          </a>
        )}

        <Button variant="outline" size="sm" className="w-full" onClick={onFindSimilar}>
          <Network className="h-4 w-4 mr-2" />
          Find Similar Papers
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete Paper
        </Button>
      </div>
    </div>
  );
}

// ===== Hypothesis Sidebar Content =====
interface HypothesisSidebarProps {
  hypothesis: {
    id: string;
    title: string;
    statement: string;
    description?: string;
    status: string;
    origin: string;
    domain: string;
    confidence: number;
    assumptions: string[];
    predictions: Array<{ id: string; description: string; status: string }>;
    evidence: Array<{ type: string }>;
    tags: string[];
    mathematicalFormulation?: string;
    createdAt: string;
  } | null;
  onUpdateStatus?: (status: string) => void;
  onDesignExperiment?: () => void;
  onViewDetails?: () => void;
  onDelete?: () => void;
}

const HYPOTHESIS_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-gray-500/20 text-gray-600' },
  proposed: { label: 'Proposed', color: 'bg-blue-500/20 text-blue-600' },
  testing: { label: 'Testing', color: 'bg-yellow-500/20 text-yellow-600' },
  validated: { label: 'Validated', color: 'bg-green-500/20 text-green-600' },
  refuted: { label: 'Refuted', color: 'bg-red-500/20 text-red-600' },
  refined: { label: 'Refined', color: 'bg-purple-500/20 text-purple-600' },
  archived: { label: 'Archived', color: 'bg-gray-400/20 text-gray-500' },
};

export function HypothesisSidebarContent({
  hypothesis,
  onUpdateStatus,
  onDesignExperiment,
  onViewDetails,
  onDelete,
}: HypothesisSidebarProps) {
  if (!hypothesis) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p className="font-medium">No hypothesis selected</p>
        <p className="text-sm mt-1">Select a hypothesis to view details</p>
      </div>
    );
  }

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'bg-green-500';
    if (confidence >= 0.6) return 'bg-blue-500';
    if (confidence >= 0.4) return 'bg-yellow-500';
    if (confidence >= 0.2) return 'bg-orange-500';
    return 'bg-red-500';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="font-semibold text-lg leading-tight">{hypothesis.title}</h3>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <span className={`text-xs px-2 py-0.5 rounded-full ${HYPOTHESIS_STATUS_CONFIG[hypothesis.status]?.color || 'bg-gray-500/20 text-gray-600'}`}>
            {HYPOTHESIS_STATUS_CONFIG[hypothesis.status]?.label || hypothesis.status}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-secondary capitalize">
            {hypothesis.domain.replace('_', ' ')}
          </span>
        </div>
      </div>

      {/* Confidence */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Confidence</span>
          <span className="font-medium">{(hypothesis.confidence * 100).toFixed(0)}%</span>
        </div>
        <div className="h-2 rounded-full bg-secondary overflow-hidden">
          <div
            className={`h-full ${getConfidenceColor(hypothesis.confidence)}`}
            style={{ width: `${hypothesis.confidence * 100}%` }}
          />
        </div>
      </div>

      {/* Evidence */}
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Evidence
        </h4>
        <div className="flex gap-2">
          <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-600">
            {hypothesis.evidence.filter(e => e.type === 'supporting').length} supporting
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-600">
            {hypothesis.evidence.filter(e => e.type === 'contradicting').length} contradicting
          </span>
        </div>
      </div>

      {/* Predictions */}
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Predictions
        </h4>
        <div className="text-sm">
          <span className="font-medium">{hypothesis.predictions.length}</span> total
          {hypothesis.predictions.some(p => p.status === 'untested') && (
            <span className="text-muted-foreground">
              {' '}({hypothesis.predictions.filter(p => p.status === 'untested').length} untested)
            </span>
          )}
        </div>
        {hypothesis.predictions.length > 0 && (
          <div className="space-y-1 mt-2">
            {hypothesis.predictions.slice(0, 3).map((p) => (
              <div key={p.id} className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full ${
                  p.status === 'confirmed' ? 'bg-green-500' :
                  p.status === 'refuted' ? 'bg-red-500' :
                  p.status === 'in_progress' ? 'bg-yellow-500' :
                  'bg-gray-400'
                }`} />
                <span className="line-clamp-1">{p.description}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tags */}
      {hypothesis.tags.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Tags
          </h4>
          <div className="flex flex-wrap gap-1">
            {hypothesis.tags.map((tag, i) => (
              <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Status Update */}
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Update Status
        </h4>
        <div className="flex flex-wrap gap-1">
          {(['draft', 'proposed', 'testing', 'validated', 'refuted'] as const).map((status) => (
            <button
              key={status}
              onClick={() => onUpdateStatus?.(status)}
              className={`px-2 py-0.5 rounded text-xs ${
                hypothesis.status === status
                  ? HYPOTHESIS_STATUS_CONFIG[status].color
                  : 'bg-secondary hover:bg-secondary/80'
              }`}
            >
              {HYPOTHESIS_STATUS_CONFIG[status].label}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2 pt-4 border-t">
        <Button variant="default" size="sm" className="w-full" onClick={onViewDetails}>
          <Eye className="h-4 w-4 mr-2" />
          View Full Details
        </Button>
        <Button variant="outline" size="sm" className="w-full" onClick={onDesignExperiment}>
          <FlaskConical className="h-4 w-4 mr-2" />
          Design Experiment
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete
        </Button>
      </div>
    </div>
  );
}

// ===== Knowledge Node Sidebar Content =====
interface KnowledgeNodeSidebarProps {
  node: {
    id: string;
    label: string;
    type: string;
    connectionCount: number;
    properties: Record<string, unknown>;
  } | null;
  onFocusNode?: () => void;
  onViewPaper?: () => void;
  nodeColors?: Record<string, string>;
}

export function KnowledgeNodeSidebarContent({
  node,
  onFocusNode,
  onViewPaper,
  nodeColors = {
    concept: '#3b82f6',
    paper: '#10b981',
    author: '#f59e0b',
    equation: '#8b5cf6',
    experiment: '#ef4444',
  },
}: KnowledgeNodeSidebarProps) {
  if (!node) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Network className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p className="font-medium">No node selected</p>
        <p className="text-sm mt-1">Click on a node in the graph to view details</p>
      </div>
    );
  }

  const nodeType = (node.type || '').toLowerCase();
  const color = nodeColors[nodeType] || '#6b7280';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <div
            className="w-4 h-4 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span className="text-sm capitalize text-muted-foreground">{node.type}</span>
        </div>
        <h3 className="font-semibold text-lg">{node.label}</h3>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-3 rounded-lg bg-muted/50">
          <p className="text-xs text-muted-foreground">Connections</p>
          <p className="text-xl font-bold">{node.connectionCount}</p>
        </div>
        <div className="p-3 rounded-lg bg-muted/50">
          <p className="text-xs text-muted-foreground">Type</p>
          <p className="text-sm font-medium capitalize">{node.type}</p>
        </div>
      </div>

      {/* Properties */}
      {Object.keys(node.properties || {}).length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Properties
          </h4>
          <div className="space-y-2">
            {Object.entries(node.properties || {}).map(([key, value]) => {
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
                  <span className="text-xs text-muted-foreground capitalize block">
                    {key.replace(/_/g, ' ')}
                  </span>
                  <p className="text-sm break-words">{displayValue}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2 pt-4 border-t">
        <Button variant="default" size="sm" className="w-full" onClick={onFocusNode}>
          <Focus className="h-4 w-4 mr-2" />
          Focus on this Node
        </Button>

        {nodeType === 'paper' && Boolean(node.properties?.url || node.properties?.arxiv_id) && (
          <Button variant="outline" size="sm" className="w-full" onClick={onViewPaper}>
            <ExternalLink className="h-4 w-4 mr-2" />
            View Paper
          </Button>
        )}
      </div>
    </div>
  );
}

// ===== Quick Stats Sidebar =====
interface QuickStatsSidebarProps {
  stats: {
    agents?: number;
    projects?: number;
    hypotheses?: number;
    papers?: number;
    simulations?: number;
  };
  recentActivity?: Array<{
    title: string;
    description: string;
    time: string;
    type: 'simulation' | 'hypothesis' | 'paper' | 'agent';
  }>;
}

export function QuickStatsSidebarContent({ stats, recentActivity }: QuickStatsSidebarProps) {
  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'simulation':
        return <Zap className="h-4 w-4 text-yellow-500" />;
      case 'hypothesis':
        return <Lightbulb className="h-4 w-4 text-purple-500" />;
      case 'paper':
        return <FileText className="h-4 w-4 text-green-500" />;
      case 'agent':
        return <Activity className="h-4 w-4 text-blue-500" />;
      default:
        return <Sparkles className="h-4 w-4 text-gray-500" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Stats */}
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Quick Stats
        </h4>
        <div className="grid grid-cols-2 gap-2">
          {stats.agents !== undefined && (
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Agents</p>
              <p className="text-xl font-bold">{stats.agents}</p>
            </div>
          )}
          {stats.projects !== undefined && (
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Projects</p>
              <p className="text-xl font-bold">{stats.projects}</p>
            </div>
          )}
          {stats.hypotheses !== undefined && (
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Hypotheses</p>
              <p className="text-xl font-bold">{stats.hypotheses}</p>
            </div>
          )}
          {stats.papers !== undefined && (
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Papers</p>
              <p className="text-xl font-bold">{stats.papers}</p>
            </div>
          )}
          {stats.simulations !== undefined && (
            <div className="p-3 rounded-lg bg-muted/50">
              <p className="text-xs text-muted-foreground">Simulations</p>
              <p className="text-xl font-bold">{stats.simulations}</p>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      {recentActivity && recentActivity.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Recent Activity
          </h4>
          <div className="space-y-2">
            {recentActivity.map((activity, i) => (
              <div key={i} className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                  {getActivityIcon(activity.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{activity.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{activity.description}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{activity.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
