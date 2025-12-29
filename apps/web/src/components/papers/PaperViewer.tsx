'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  X,
  ExternalLink,
  Download,
  BookOpen,
  Users,
  Calendar,
  Tag,
  Quote,
  Link2,
  ChevronDown,
  ChevronUp,
  Highlighter,
  MessageSquare,
} from 'lucide-react';
import type { Paper } from './PaperCard';

interface PaperViewerProps {
  paper: Paper;
  onClose?: () => void;
  onAddToProject?: (paper: Paper) => void;
  onCreateNote?: (paper: Paper, selection: string) => void;
  onLinkConcept?: (paper: Paper, concept: string) => void;
  relatedPapers?: Paper[];
}

export function PaperViewer({
  paper,
  onClose,
  onAddToProject,
  onCreateNote,
  onLinkConcept,
  relatedPapers = [],
}: PaperViewerProps) {
  const [showFullAbstract, setShowFullAbstract] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [showActions, setShowActions] = useState(false);
  const [activeTab, setActiveTab] = useState<'abstract' | 'citations' | 'related'>('abstract');

  const handleTextSelect = () => {
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (text && text.length > 0) {
      setSelectedText(text);
      setShowActions(true);
    } else {
      setShowActions(false);
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="border-b">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-xl leading-tight">{paper.title}</CardTitle>
            <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              <span>{paper.authors.join(', ')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-sm">
              {paper.published_date && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  {new Date(paper.published_date).toLocaleDateString()}
                </span>
              )}
              {paper.citations_count !== undefined && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <BookOpen className="h-4 w-4" />
                  {paper.citations_count} citations
                </span>
              )}
              <span className="px-2 py-0.5 bg-secondary rounded-full text-xs capitalize">
                {paper.source}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {paper.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={paper.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-1" />
                  Open
                </a>
              </Button>
            )}
            {onAddToProject && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onAddToProject(paper)}
              >
                <Download className="h-4 w-4 mr-1" />
                Add to Project
              </Button>
            )}
            {onClose && (
              <Button variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <div className="flex-1 overflow-hidden flex flex-col">
        {/* Tabs */}
        <div className="flex border-b">
          {[
            { id: 'abstract', label: 'Abstract' },
            { id: 'citations', label: 'Citations' },
            { id: 'related', label: 'Related Papers' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-b-2 border-primary text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <CardContent
          className="flex-1 overflow-y-auto p-4"
          onMouseUp={handleTextSelect}
        >
          {/* Selection actions popup */}
          {showActions && selectedText && (
            <div className="fixed z-50 bg-background border rounded-lg shadow-lg p-2 flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onCreateNote?.(paper, selectedText);
                  setShowActions(false);
                }}
              >
                <MessageSquare className="h-4 w-4 mr-1" />
                Note
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onLinkConcept?.(paper, selectedText);
                  setShowActions(false);
                }}
              >
                <Link2 className="h-4 w-4 mr-1" />
                Link
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(selectedText);
                  setShowActions(false);
                }}
              >
                <Quote className="h-4 w-4 mr-1" />
                Copy
              </Button>
            </div>
          )}

          {activeTab === 'abstract' && (
            <div className="space-y-4">
              {/* Abstract */}
              <div>
                <h3 className="font-semibold mb-2">Abstract</h3>
                <p
                  className={`text-sm leading-relaxed ${!showFullAbstract && 'line-clamp-6'}`}
                >
                  {paper.abstract}
                </p>
                {paper.abstract.length > 500 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    onClick={() => setShowFullAbstract(!showFullAbstract)}
                  >
                    {showFullAbstract ? (
                      <>
                        <ChevronUp className="h-4 w-4 mr-1" />
                        Show less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4 mr-1" />
                        Read more
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* IDs */}
              <div className="space-y-1">
                {paper.arxiv_id && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">arXiv ID:</span>{' '}
                    <span className="font-mono">{paper.arxiv_id}</span>
                  </p>
                )}
                {paper.doi && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">DOI:</span>{' '}
                    <span className="font-mono">{paper.doi}</span>
                  </p>
                )}
              </div>

              {/* Tags */}
              {paper.tags.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Tags</h3>
                  <div className="flex flex-wrap gap-2">
                    {paper.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 bg-secondary rounded-full text-sm flex items-center gap-1"
                      >
                        <Tag className="h-3 w-3" />
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'citations' && (
            <div className="space-y-4">
              <p className="text-muted-foreground text-sm">
                Citation information and references will be displayed here once
                the paper is fully indexed.
              </p>
            </div>
          )}

          {activeTab === 'related' && (
            <div className="space-y-4">
              {relatedPapers.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No related papers found. Related papers will appear here based
                  on semantic similarity and citations.
                </p>
              ) : (
                relatedPapers.map((related) => (
                  <div
                    key={related.id}
                    className="p-3 border rounded-lg hover:bg-secondary/50 cursor-pointer"
                  >
                    <h4 className="font-medium text-sm">{related.title}</h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      {related.authors.slice(0, 3).join(', ')}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </div>
    </Card>
  );
}

export default PaperViewer;
