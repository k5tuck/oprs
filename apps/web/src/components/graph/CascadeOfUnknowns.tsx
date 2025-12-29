'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  HelpCircle,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  AlertTriangle,
  Link2,
} from 'lucide-react';

interface Unknown {
  id: string;
  question: string;
  context: string;
  level: 'fundamental' | 'derived' | 'peripheral';
  status: 'open' | 'investigating' | 'partially_resolved';
  relatedConcepts: string[];
  potentialApproaches: string[];
  children?: Unknown[];
}

interface CascadeOfUnknownsProps {
  unknowns: Unknown[];
  onUnknownSelect?: (unknown: Unknown) => void;
  onInvestigate?: (unknown: Unknown) => void;
}

const LEVEL_COLORS: Record<Unknown['level'], string> = {
  fundamental: 'bg-red-500/10 border-red-500/30 text-red-600',
  derived: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-600',
  peripheral: 'bg-blue-500/10 border-blue-500/30 text-blue-600',
};

const STATUS_ICONS: Record<Unknown['status'], React.ReactNode> = {
  open: <HelpCircle className="h-4 w-4" />,
  investigating: <Lightbulb className="h-4 w-4" />,
  partially_resolved: <AlertTriangle className="h-4 w-4" />,
};

function UnknownNode({
  unknown,
  depth = 0,
  onSelect,
  onInvestigate,
}: {
  unknown: Unknown;
  depth?: number;
  onSelect?: (unknown: Unknown) => void;
  onInvestigate?: (unknown: Unknown) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(depth < 2);

  const hasChildren = unknown.children && unknown.children.length > 0;

  return (
    <div className="space-y-2">
      <div
        className={`p-3 rounded-lg border ${LEVEL_COLORS[unknown.level]} transition-all hover:shadow-md cursor-pointer`}
        style={{ marginLeft: depth * 20 }}
        onClick={() => onSelect?.(unknown)}
      >
        <div className="flex items-start gap-3">
          {hasChildren && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              className="mt-1"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          )}
          {!hasChildren && <div className="w-4" />}

          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              {STATUS_ICONS[unknown.status]}
              <h4 className="font-medium text-sm">{unknown.question}</h4>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-2">
              {unknown.context}
            </p>

            {unknown.relatedConcepts.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {unknown.relatedConcepts.slice(0, 3).map((concept) => (
                  <span
                    key={concept}
                    className="text-xs px-2 py-0.5 bg-background/50 rounded-full flex items-center gap-1"
                  >
                    <Link2 className="h-3 w-3" />
                    {concept}
                  </span>
                ))}
              </div>
            )}

            {unknown.potentialApproaches.length > 0 && (
              <div className="mt-2 pt-2 border-t border-dashed">
                <p className="text-xs text-muted-foreground mb-1">
                  Potential approaches:
                </p>
                <ul className="text-xs space-y-1">
                  {unknown.potentialApproaches.slice(0, 2).map((approach, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="text-primary">-</span>
                      {approach}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              onInvestigate?.(unknown);
            }}
          >
            <Lightbulb className="h-4 w-4 mr-1" />
            Investigate
          </Button>
        </div>
      </div>

      {isExpanded && hasChildren && (
        <div className="space-y-2">
          {unknown.children!.map((child) => (
            <UnknownNode
              key={child.id}
              unknown={child}
              depth={depth + 1}
              onSelect={onSelect}
              onInvestigate={onInvestigate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function CascadeOfUnknowns({
  unknowns,
  onUnknownSelect,
  onInvestigate,
}: CascadeOfUnknownsProps) {
  const fundamentalCount = unknowns.filter((u) => u.level === 'fundamental').length;
  const derivedCount = unknowns.filter((u) => u.level === 'derived').length;
  const peripheralCount = unknowns.filter((u) => u.level === 'peripheral').length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5" />
          Cascade of Unknowns
        </CardTitle>
        <CardDescription>
          Open questions and research frontiers organized by importance
        </CardDescription>
        <div className="flex items-center gap-4 mt-2">
          <span className="text-xs flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-red-500/30" />
            Fundamental ({fundamentalCount})
          </span>
          <span className="text-xs flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-yellow-500/30" />
            Derived ({derivedCount})
          </span>
          <span className="text-xs flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-blue-500/30" />
            Peripheral ({peripheralCount})
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {unknowns.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <HelpCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No open questions yet</p>
            <p className="text-sm mt-1">
              Start research to discover unknowns in the field
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {unknowns.map((unknown) => (
              <UnknownNode
                key={unknown.id}
                unknown={unknown}
                onSelect={onUnknownSelect}
                onInvestigate={onInvestigate}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default CascadeOfUnknowns;
