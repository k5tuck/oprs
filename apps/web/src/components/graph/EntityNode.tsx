'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  X,
  Link2,
  ExternalLink,
  Tag,
  Clock,
  Edit,
  Trash2,
  ChevronRight,
} from 'lucide-react';

interface EntityNodeProps {
  entity: {
    id: string;
    label: string;
    type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
    properties: Record<string, unknown>;
    connections?: {
      id: string;
      label: string;
      type: string;
      relationshipType: string;
    }[];
    createdAt?: string;
    updatedAt?: string;
  };
  onClose?: () => void;
  onEdit?: (entity: EntityNodeProps['entity']) => void;
  onDelete?: (id: string) => void;
  onConnectionClick?: (connectionId: string) => void;
}

const TYPE_COLORS: Record<string, string> = {
  concept: 'bg-blue-500',
  paper: 'bg-green-500',
  author: 'bg-yellow-500',
  equation: 'bg-purple-500',
  experiment: 'bg-red-500',
};

const TYPE_ICONS: Record<string, string> = {
  concept: 'C',
  paper: 'P',
  author: 'A',
  equation: 'E',
  experiment: 'X',
};

export function EntityNode({
  entity,
  onClose,
  onEdit,
  onDelete,
  onConnectionClick,
}: EntityNodeProps) {
  const [showAllConnections, setShowAllConnections] = useState(false);

  const connections = entity.connections ?? [];
  const displayedConnections = showAllConnections
    ? connections
    : connections.slice(0, 5);

  const formatValue = (value: unknown): string => {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  };

  return (
    <Card className="w-full max-w-md shadow-lg border-2">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full ${TYPE_COLORS[entity.type]} flex items-center justify-center text-white font-bold`}
            >
              {TYPE_ICONS[entity.type]}
            </div>
            <div>
              <CardTitle className="text-lg">{entity.label}</CardTitle>
              <p className="text-sm text-muted-foreground capitalize">
                {entity.type}
              </p>
            </div>
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Properties */}
        <div>
          <h4 className="text-sm font-medium mb-2">Properties</h4>
          <div className="space-y-2">
            {Object.entries(entity.properties).map(([key, value]) => (
              <div
                key={key}
                className="flex items-start justify-between text-sm"
              >
                <span className="text-muted-foreground capitalize">
                  {key.replace(/_/g, ' ')}
                </span>
                <span className="text-right max-w-[60%] truncate font-mono text-xs">
                  {formatValue(value)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Connections */}
        {connections.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-medium flex items-center gap-1">
                <Link2 className="h-4 w-4" />
                Connections ({connections.length})
              </h4>
            </div>
            <div className="space-y-1">
              {displayedConnections.map((conn) => (
                <button
                  key={conn.id}
                  onClick={() => onConnectionClick?.(conn.id)}
                  className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-secondary text-left text-sm transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-6 h-6 rounded-full ${TYPE_COLORS[conn.type as keyof typeof TYPE_COLORS] ?? 'bg-gray-500'} flex items-center justify-center text-white text-xs`}
                    >
                      {TYPE_ICONS[conn.type as keyof typeof TYPE_ICONS] ?? '?'}
                    </div>
                    <div>
                      <p className="font-medium truncate max-w-[150px]">
                        {conn.label}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {conn.relationshipType}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
            {connections.length > 5 && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full mt-2"
                onClick={() => setShowAllConnections(!showAllConnections)}
              >
                {showAllConnections
                  ? 'Show less'
                  : `Show ${connections.length - 5} more`}
              </Button>
            )}
          </div>
        )}

        {/* Metadata */}
        {(entity.createdAt || entity.updatedAt) && (
          <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t">
            {entity.createdAt && (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Created {new Date(entity.createdAt).toLocaleDateString()}
              </span>
            )}
            {entity.updatedAt && entity.updatedAt !== entity.createdAt && (
              <span>
                Updated {new Date(entity.updatedAt).toLocaleDateString()}
              </span>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-2 border-t">
          {onEdit && (
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => onEdit(entity)}
            >
              <Edit className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
          {onDelete && (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => onDelete(entity.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default EntityNode;
