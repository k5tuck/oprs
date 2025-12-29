'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Sparkles,
  ChevronDown,
  ChevronRight,
  FileText,
  Beaker,
  Calculator,
  Target,
  CheckCircle,
  Clock,
  AlertCircle,
} from 'lucide-react';

interface OntologicalCandidate {
  id: string;
  name: string;
  description: string;
  category: 'entity' | 'process' | 'property' | 'relationship';
  confidence: number;
  evidence: {
    type: 'paper' | 'experiment' | 'calculation';
    sourceId: string;
    sourceTitle: string;
    excerpt: string;
  }[];
  implications: string[];
  experimentalTests: string[];
  status: 'proposed' | 'under_review' | 'accepted' | 'rejected';
  proposedBy: string;
  proposedAt: string;
}

interface OntologicalCandidatesProps {
  candidates: OntologicalCandidate[];
  onCandidateSelect?: (candidate: OntologicalCandidate) => void;
  onPropose?: () => void;
  onAccept?: (candidateId: string) => void;
  onReject?: (candidateId: string) => void;
}

const CATEGORY_ICONS: Record<OntologicalCandidate['category'], React.ReactNode> = {
  entity: <Target className="h-4 w-4" />,
  process: <Clock className="h-4 w-4" />,
  property: <Sparkles className="h-4 w-4" />,
  relationship: <AlertCircle className="h-4 w-4" />,
};

const CATEGORY_COLORS: Record<OntologicalCandidate['category'], string> = {
  entity: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  process: 'bg-green-500/10 text-green-600 border-green-500/30',
  property: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
  relationship: 'bg-orange-500/10 text-orange-600 border-orange-500/30',
};

const STATUS_COLORS: Record<OntologicalCandidate['status'], string> = {
  proposed: 'bg-yellow-500/20 text-yellow-600',
  under_review: 'bg-blue-500/20 text-blue-600',
  accepted: 'bg-green-500/20 text-green-600',
  rejected: 'bg-red-500/20 text-red-600',
};

const EVIDENCE_ICONS: Record<OntologicalCandidate['evidence'][0]['type'], React.ReactNode> = {
  paper: <FileText className="h-3 w-3" />,
  experiment: <Beaker className="h-3 w-3" />,
  calculation: <Calculator className="h-3 w-3" />,
};

function CandidateCard({
  candidate,
  onSelect,
  onAccept,
  onReject,
}: {
  candidate: OntologicalCandidate;
  onSelect?: () => void;
  onAccept?: () => void;
  onReject?: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div
      className={`border rounded-lg p-4 transition-all ${CATEGORY_COLORS[candidate.category]} hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          className="flex items-start gap-3 text-left flex-1"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? (
            <ChevronDown className="h-5 w-5 mt-0.5 shrink-0" />
          ) : (
            <ChevronRight className="h-5 w-5 mt-0.5 shrink-0" />
          )}
          <div className="flex items-center gap-2">
            {CATEGORY_ICONS[candidate.category]}
            <div>
              <h4 className="font-medium">{candidate.name}</h4>
              <p className="text-sm text-muted-foreground mt-1 capitalize">
                {candidate.category}
              </p>
            </div>
          </div>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className="text-sm font-medium">
              {(candidate.confidence * 100).toFixed(0)}%
            </div>
            <div className="text-xs text-muted-foreground">confidence</div>
          </div>
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[candidate.status]}`}
          >
            {candidate.status.replace('_', ' ')}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="mt-4 space-y-4 pl-9">
          {/* Description */}
          <p className="text-sm">{candidate.description}</p>

          {/* Evidence */}
          <div>
            <h5 className="text-sm font-medium mb-2">Supporting Evidence</h5>
            <div className="space-y-2">
              {candidate.evidence.map((ev, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-sm bg-background/50 rounded p-2"
                >
                  {EVIDENCE_ICONS[ev.type]}
                  <div>
                    <p className="font-medium">{ev.sourceTitle}</p>
                    <p className="text-xs text-muted-foreground mt-1 italic">
                      "{ev.excerpt}"
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Implications */}
          {candidate.implications.length > 0 && (
            <div>
              <h5 className="text-sm font-medium mb-2">Implications</h5>
              <ul className="text-sm space-y-1">
                {candidate.implications.map((impl, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Sparkles className="h-3 w-3 mt-1 shrink-0" />
                    {impl}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Experimental tests */}
          {candidate.experimentalTests.length > 0 && (
            <div>
              <h5 className="text-sm font-medium mb-2">Proposed Tests</h5>
              <ul className="text-sm space-y-1">
                {candidate.experimentalTests.map((test, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Beaker className="h-3 w-3 mt-1 shrink-0" />
                    {test}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Metadata */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t">
            <span>Proposed by: {candidate.proposedBy}</span>
            <span>
              {new Date(candidate.proposedAt).toLocaleDateString()}
            </span>
          </div>

          {/* Actions */}
          {candidate.status === 'proposed' && (
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => onSelect?.()}
              >
                Review
              </Button>
              {onAccept && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-green-600 hover:bg-green-500/10"
                  onClick={onAccept}
                >
                  <CheckCircle className="h-4 w-4" />
                </Button>
              )}
              {onReject && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:bg-red-500/10"
                  onClick={onReject}
                >
                  <AlertCircle className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function OntologicalCandidates({
  candidates,
  onCandidateSelect,
  onPropose,
  onAccept,
  onReject,
}: OntologicalCandidatesProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | OntologicalCandidate['category']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OntologicalCandidate['status']>('all');

  const filtered = candidates.filter((c) => {
    if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    return true;
  });

  const proposedCount = candidates.filter((c) => c.status === 'proposed').length;
  const acceptedCount = candidates.filter((c) => c.status === 'accepted').length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Ontological Candidates
            </CardTitle>
            <CardDescription>
              Proposed additions to the physics ontology
            </CardDescription>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm">
              <span className="text-yellow-600">{proposedCount} pending</span>
              {' / '}
              <span className="text-green-600">{acceptedCount} accepted</span>
            </div>
            {onPropose && (
              <Button size="sm" onClick={onPropose}>
                <Sparkles className="h-4 w-4 mr-1" />
                Propose New
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <select
            className="h-8 text-sm rounded border px-2"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
          >
            <option value="all">All Categories</option>
            <option value="entity">Entities</option>
            <option value="process">Processes</option>
            <option value="property">Properties</option>
            <option value="relationship">Relationships</option>
          </select>
          <select
            className="h-8 text-sm rounded border px-2"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="all">All Statuses</option>
            <option value="proposed">Proposed</option>
            <option value="under_review">Under Review</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Sparkles className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No ontological candidates found</p>
            <p className="text-sm mt-1">
              Propose new entities, processes, or relationships to expand the
              ontology
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                onSelect={() => onCandidateSelect?.(candidate)}
                onAccept={() => onAccept?.(candidate.id)}
                onReject={() => onReject?.(candidate.id)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default OntologicalCandidates;
