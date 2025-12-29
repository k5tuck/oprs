'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  FileText,
  ExternalLink,
  BookOpen,
  Users,
  Calendar,
  Tag,
  Star,
  Bookmark,
  Share2,
} from 'lucide-react';

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  abstract: string;
  source: string;
  url?: string;
  arxiv_id?: string;
  doi?: string;
  published_date?: string;
  tags: string[];
  citations_count?: number;
  relevance_score?: number;
}

interface PaperCardProps {
  paper: Paper;
  onView?: (paper: Paper) => void;
  onSave?: (paper: Paper) => void;
  onCite?: (paper: Paper) => void;
  variant?: 'default' | 'compact';
  showAbstract?: boolean;
}

const SOURCE_COLORS: Record<string, string> = {
  arxiv: 'bg-red-500/10 text-red-600',
  pubmed: 'bg-blue-500/10 text-blue-600',
  doi: 'bg-green-500/10 text-green-600',
  manual: 'bg-gray-500/10 text-gray-600',
};

export function PaperCard({
  paper,
  onView,
  onSave,
  onCite,
  variant = 'default',
  showAbstract = true,
}: PaperCardProps) {
  const formatAuthors = (authors: string[]) => {
    if (authors.length <= 3) return authors.join(', ');
    return `${authors.slice(0, 3).join(', ')}, et al.`;
  };

  if (variant === 'compact') {
    return (
      <div
        className="p-3 border rounded-lg hover:bg-secondary/50 transition-colors cursor-pointer"
        onClick={() => onView?.(paper)}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-sm truncate">{paper.title}</h4>
            <p className="text-xs text-muted-foreground truncate">
              {formatAuthors(paper.authors)}
            </p>
          </div>
          <span
            className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${SOURCE_COLORS[paper.source] ?? SOURCE_COLORS.manual}`}
          >
            {paper.source}
          </span>
        </div>
      </div>
    );
  }

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg leading-tight hover:text-primary cursor-pointer"
              onClick={() => onView?.(paper)}
            >
              {paper.title}
            </CardTitle>
            <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              <span>{formatAuthors(paper.authors)}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span
              className={`text-xs px-2 py-1 rounded-full ${SOURCE_COLORS[paper.source] ?? SOURCE_COLORS.manual}`}
            >
              {paper.source}
            </span>
            {paper.relevance_score !== undefined && (
              <div className="flex items-center gap-1 text-xs text-yellow-600">
                <Star className="h-3 w-3 fill-yellow-500" />
                {(paper.relevance_score * 100).toFixed(0)}%
              </div>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Abstract */}
        {showAbstract && paper.abstract && (
          <p className="text-sm text-muted-foreground line-clamp-3">
            {paper.abstract}
          </p>
        )}

        {/* Metadata */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          {paper.published_date && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(paper.published_date).toLocaleDateString()}
            </span>
          )}
          {paper.citations_count !== undefined && (
            <span className="flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              {paper.citations_count} citations
            </span>
          )}
          {paper.arxiv_id && (
            <span className="font-mono">arXiv:{paper.arxiv_id}</span>
          )}
          {paper.doi && <span className="font-mono">DOI:{paper.doi}</span>}
        </div>

        {/* Tags */}
        {paper.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {paper.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs px-2 py-0.5 bg-secondary rounded-full flex items-center gap-1"
              >
                <Tag className="h-3 w-3" />
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => onView?.(paper)}
          >
            <FileText className="h-4 w-4 mr-1" />
            View
          </Button>
          {paper.url && (
            <Button
              variant="outline"
              size="sm"
              asChild
            >
              <a href={paper.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          )}
          {onSave && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSave(paper)}
            >
              <Bookmark className="h-4 w-4" />
            </Button>
          )}
          {onCite && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCite(paper)}
            >
              <Share2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default PaperCard;
