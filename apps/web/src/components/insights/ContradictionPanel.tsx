'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  Scale,
  Search,
  X,
} from 'lucide-react';

interface Contradiction {
  id: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  type: 'experimental' | 'theoretical' | 'methodological';
  sources: {
    id: string;
    title: string;
    authors: string[];
    position: string;
  }[];
  potentialResolutions: string[];
  relatedConcepts: string[];
  status: 'open' | 'investigating' | 'resolved' | 'false_positive';
  discoveredAt: string;
}

interface ContradictionPanelProps {
  contradictions: Contradiction[];
  onContradictionSelect?: (contradiction: Contradiction) => void;
  onInvestigate?: (contradiction: Contradiction) => void;
  onDismiss?: (contradictionId: string) => void;
}

const SEVERITY_COLORS: Record<Contradiction['severity'], string> = {
  high: 'border-red-500/50 bg-red-500/5',
  medium: 'border-yellow-500/50 bg-yellow-500/5',
  low: 'border-blue-500/50 bg-blue-500/5',
};

const SEVERITY_BADGES: Record<Contradiction['severity'], string> = {
  high: 'bg-red-500/20 text-red-600',
  medium: 'bg-yellow-500/20 text-yellow-600',
  low: 'bg-blue-500/20 text-blue-600',
};

const TYPE_LABELS: Record<Contradiction['type'], string> = {
  experimental: 'Experimental Conflict',
  theoretical: 'Theoretical Conflict',
  methodological: 'Methodology Difference',
};

function ContradictionCard({
  contradiction,
  onSelect,
  onInvestigate,
  onDismiss,
}: {
  contradiction: Contradiction;
  onSelect?: () => void;
  onInvestigate?: () => void;
  onDismiss?: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div
      className={`border rounded-lg p-4 transition-all ${SEVERITY_COLORS[contradiction.severity]} hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          className="flex items-start gap-2 text-left flex-1"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? (
            <ChevronDown className="h-5 w-5 mt-0.5 shrink-0" />
          ) : (
            <ChevronRight className="h-5 w-5 mt-0.5 shrink-0" />
          )}
          <div>
            <h4 className="font-medium">{contradiction.title}</h4>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {contradiction.description}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${SEVERITY_BADGES[contradiction.severity]}`}
          >
            {contradiction.severity}
          </span>
          {onDismiss && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss();
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="mt-4 space-y-4 pl-7">
          {/* Type and status */}
          <div className="flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1 text-muted-foreground">
              <Scale className="h-4 w-4" />
              {TYPE_LABELS[contradiction.type]}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs ${
                contradiction.status === 'resolved'
                  ? 'bg-green-500/20 text-green-600'
                  : contradiction.status === 'investigating'
                  ? 'bg-yellow-500/20 text-yellow-600'
                  : contradiction.status === 'false_positive'
                  ? 'bg-gray-500/20 text-gray-600'
                  : 'bg-red-500/20 text-red-600'
              }`}
            >
              {contradiction.status.replace('_', ' ')}
            </span>
          </div>

          {/* Sources */}
          <div>
            <h5 className="text-sm font-medium mb-2">Conflicting Sources</h5>
            <div className="space-y-2">
              {contradiction.sources.map((source, i) => (
                <div key={source.id} className="flex items-start gap-2 text-sm">
                  <span className="text-muted-foreground shrink-0">
                    {i + 1}.
                  </span>
                  <div>
                    <p className="font-medium">{source.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {source.authors.slice(0, 3).join(', ')}
                    </p>
                    <p className="text-xs mt-1">
                      Position: <em>{source.position}</em>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Potential resolutions */}
          {contradiction.potentialResolutions.length > 0 && (
            <div>
              <h5 className="text-sm font-medium mb-2 flex items-center gap-1">
                <Lightbulb className="h-4 w-4" />
                Potential Resolutions
              </h5>
              <ul className="text-sm space-y-1">
                {contradiction.potentialResolutions.map((resolution, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-primary">-</span>
                    {resolution}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Related concepts */}
          {contradiction.relatedConcepts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {contradiction.relatedConcepts.map((concept) => (
                <span
                  key={concept}
                  className="text-xs px-2 py-0.5 bg-secondary rounded-full"
                >
                  {concept}
                </span>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onInvestigate?.()}
            >
              <Search className="h-4 w-4 mr-1" />
              Investigate
            </Button>
            <Button variant="outline" size="sm" onClick={() => onSelect?.()}>
              <ExternalLink className="h-4 w-4 mr-1" />
              View Details
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ContradictionPanel({
  contradictions,
  onContradictionSelect,
  onInvestigate,
  onDismiss,
}: ContradictionPanelProps) {
  const [filter, setFilter] = useState<'all' | Contradiction['severity']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | Contradiction['status']>('all');

  const filtered = contradictions.filter((c) => {
    if (filter !== 'all' && c.severity !== filter) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    return true;
  });

  const highCount = contradictions.filter((c) => c.severity === 'high').length;
  const mediumCount = contradictions.filter((c) => c.severity === 'medium').length;
  const lowCount = contradictions.filter((c) => c.severity === 'low').length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Contradictions & Conflicts
            </CardTitle>
            <CardDescription>
              Identified inconsistencies in the research literature
            </CardDescription>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-red-600">{highCount} high</span>
            <span className="text-yellow-600">{mediumCount} medium</span>
            <span className="text-blue-600">{lowCount} low</span>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <select
            className="h-8 text-sm rounded border px-2"
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
          >
            <option value="all">All Severities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            className="h-8 text-sm rounded border px-2"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
            <option value="false_positive">False Positive</option>
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No contradictions found</p>
            <p className="text-sm mt-1">
              The system will identify conflicts as more papers are ingested
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((contradiction) => (
              <ContradictionCard
                key={contradiction.id}
                contradiction={contradiction}
                onSelect={() => onContradictionSelect?.(contradiction)}
                onInvestigate={() => onInvestigate?.(contradiction)}
                onDismiss={() => onDismiss?.(contradiction.id)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default ContradictionPanel;
