'use client';

import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { research, paperAnalysis, externalPapers } from '@/lib/api';
import { useRightSidebar } from '@/components/right-sidebar';
import { PaperSidebarContent } from '@/components/sidebar-content';
import type {
  PaperComparison,
  ClusterResult,
  SimilarPaper,
  GeneratedInsight,
  DetectedContradiction,
  FetchedPaper,
} from '@/lib/api';
import { PdfViewerModal } from '@/components/pdf-viewer';
import {
  BookOpen,
  Plus,
  Search,
  FileText,
  Calendar,
  Tag,
  Trash2,
  Upload,
  Loader2,
  ExternalLink,
  GitCompare,
  Layers,
  Lightbulb,
  AlertTriangle,
  Sparkles,
  Network,
  ChevronDown,
  ChevronUp,
  Save,
  Download,
  Check,
  X,
  FileDown,
  Eye,
  Database,
  Globe,
} from 'lucide-react';

interface Project {
  id: string;
  name: string;
  description: string;
  status: 'draft' | 'active' | 'completed' | 'archived';
  tags: string[];
  created_at?: string;
  updated_at?: string;
  papers_count?: number;
}

interface Paper {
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
  pubmedId?: string;
  publishedDate?: string;
  journal?: string;
  project_id: string;
  created_at: string;
  tags: string[];
}

export default function ResearchPage() {
  const queryClient = useQueryClient();
  const { setContent, open } = useRightSidebar();
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showNewPaper, setShowNewPaper] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newProject, setNewProject] = useState({
    name: '',
    description: '',
    tags: '',
    domainId: 'physics' as 'physics' | 'biology' | 'chemistry' | 'materials_science' | 'earth_science' | 'interdisciplinary',
    subdomains: [] as string[],
  });
  const [newPaper, setNewPaper] = useState({
    title: '',
    authors: '',
    abstract: '',
    source: 'arxiv',
    url: '',
  });

  // External search state
  const [externalSearchQuery, setExternalSearchQuery] = useState('');
  const [selectedSources, setSelectedSources] = useState<('arxiv' | 'pubmed' | 'crossref')[]>(['arxiv', 'pubmed', 'crossref']);
  const [externalSearchResults, setExternalSearchResults] = useState<FetchedPaper[]>([]);
  const [selectedPapersForImport, setSelectedPapersForImport] = useState<Set<number>>(new Set());
  const [isSearchingExternal, setIsSearchingExternal] = useState(false);
  const [showExternalSearch, setShowExternalSearch] = useState(false);
  const [importingPapers, setImportingPapers] = useState(false);

  // PDF viewer state
  const [pdfViewerOpen, setPdfViewerOpen] = useState(false);
  const [currentPdfUrl, setCurrentPdfUrl] = useState('');
  const [currentPdfTitle, setCurrentPdfTitle] = useState('');
  const [currentExternalUrl, setCurrentExternalUrl] = useState('');
  const [loadingPdfFor, setLoadingPdfFor] = useState<string | null>(null);

  // Paper analysis state
  const [activeAnalysisTab, setActiveAnalysisTab] = useState<'compare' | 'cluster' | 'similar' | 'insights' | 'contradictions'>('compare');
  const [selectedPaperForComparison1, setSelectedPaperForComparison1] = useState<string | null>(null);
  const [selectedPaperForComparison2, setSelectedPaperForComparison2] = useState<string | null>(null);
  const [comparisonResult, setComparisonResult] = useState<PaperComparison | null>(null);
  const [clusterResult, setClusterResult] = useState<ClusterResult | null>(null);
  const [numClusters, setNumClusters] = useState(5);
  const [clusterAlgorithm, setClusterAlgorithm] = useState<'kmeans' | 'hierarchical'>('kmeans');
  const [selectedPaperForSimilar, setSelectedPaperForSimilar] = useState<string | null>(null);
  const [similarPapers, setSimilarPapers] = useState<SimilarPaper[]>([]);
  const [generatedInsights, setGeneratedInsights] = useState<GeneratedInsight[]>([]);
  const [focusAreas, setFocusAreas] = useState('');
  const [detectedContradictions, setDetectedContradictions] = useState<DetectedContradiction[]>([]);
  const [showAnalysisPanel, setShowAnalysisPanel] = useState(false);
  const [expandedInsight, setExpandedInsight] = useState<number | null>(null);

  const { data: projectsData, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => research.listProjects(),
  });

  const { data: papersData, isLoading: papersLoading } = useQuery({
    queryKey: ['papers', selectedProject],
    queryFn: () =>
      selectedProject ? research.getProjectPapers(selectedProject) : null,
    enabled: !!selectedProject,
  });

  const createProjectMutation = useMutation({
    mutationFn: research.createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setShowNewProject(false);
      setNewProject({ name: '', description: '', tags: '', domainId: 'physics', subdomains: [] });
    },
  });

  const ingestPaperMutation = useMutation({
    mutationFn: (data: { projectId: string; paper: typeof newPaper }) =>
      research.ingestPaper(data.projectId, {
        ...data.paper,
        authors: data.paper.authors.split(',').map((a) => a.trim()),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['papers', selectedProject] });
      setShowNewPaper(false);
      setNewPaper({
        title: '',
        authors: '',
        abstract: '',
        source: 'arxiv',
        url: '',
      });
    },
  });

  const searchPapersMutation = useMutation({
    mutationFn: research.searchPapers,
  });

  const deletePaperMutation = useMutation({
    mutationFn: research.deletePaper,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['papers', selectedProject] });
    },
  });

  // Paper analysis mutations
  const comparePapersMutation = useMutation({
    mutationFn: ({ paperId1, paperId2 }: { paperId1: string; paperId2: string }) =>
      paperAnalysis.compare(paperId1, paperId2, true),
    onSuccess: (response) => {
      if (response.data) {
        setComparisonResult(response.data);
      }
    },
  });

  const clusterPapersMutation = useMutation({
    mutationFn: ({ projectId, numClusters, algorithm }: { projectId: string; numClusters: number; algorithm: 'kmeans' | 'hierarchical' }) =>
      paperAnalysis.cluster(projectId, numClusters, algorithm),
    onSuccess: (response) => {
      if (response.data) {
        setClusterResult(response.data);
      }
    },
  });

  const findSimilarMutation = useMutation({
    mutationFn: ({ paperId }: { paperId: string }) =>
      paperAnalysis.findSimilar(paperId, 10, !!selectedProject),
    onSuccess: (response) => {
      if (response.data?.results) {
        setSimilarPapers(response.data.results);
      }
    },
  });

  const generateInsightsMutation = useMutation({
    mutationFn: ({ projectId, focusAreas, autoSave }: { projectId: string; focusAreas?: string[]; autoSave?: boolean }) =>
      paperAnalysis.generateInsights(projectId, focusAreas, autoSave),
    onSuccess: (response) => {
      if (response.data?.insights) {
        setGeneratedInsights(response.data.insights);
      }
    },
  });

  const detectContradictionsMutation = useMutation({
    mutationFn: ({ projectId }: { projectId: string }) =>
      paperAnalysis.detectContradictions(projectId),
    onSuccess: (response) => {
      if (response.data?.contradictions) {
        setDetectedContradictions(response.data.contradictions);
      }
    },
  });

  const handleCreateProject = () => {
    if (!newProject.name.trim()) return;
    createProjectMutation.mutate({
      name: newProject.name,
      description: newProject.description,
      tags: newProject.tags.split(',').map((t) => t.trim()).filter(Boolean),
      domainId: newProject.domainId,
      subdomains: newProject.subdomains,
    });
  };

  const handleIngestPaper = () => {
    if (!selectedProject || !newPaper.title.trim()) return;
    ingestPaperMutation.mutate({
      projectId: selectedProject,
      paper: newPaper,
    });
  };

  const handleSearch = () => {
    if (!searchQuery.trim()) return;
    searchPapersMutation.mutate(searchQuery);
  };

  // External paper search
  const handleExternalSearch = async () => {
    if (!externalSearchQuery.trim()) return;
    setIsSearchingExternal(true);
    setExternalSearchResults([]);
    setSelectedPapersForImport(new Set());

    try {
      const response = await externalPapers.search(externalSearchQuery, {
        sources: selectedSources,
        maxResults: 30,
        sortBy: 'relevance',
      });

      if (response.success && response.data) {
        setExternalSearchResults(response.data.results);
      }
    } catch (error) {
      console.error('External search failed:', error);
    } finally {
      setIsSearchingExternal(false);
    }
  };

  // Toggle paper selection for import
  const togglePaperSelection = (index: number) => {
    const newSelection = new Set(selectedPapersForImport);
    if (newSelection.has(index)) {
      newSelection.delete(index);
    } else {
      newSelection.add(index);
    }
    setSelectedPapersForImport(newSelection);
  };

  // Select all papers
  const selectAllPapers = () => {
    if (selectedPapersForImport.size === externalSearchResults.length) {
      setSelectedPapersForImport(new Set());
    } else {
      setSelectedPapersForImport(new Set(externalSearchResults.map((_, i) => i)));
    }
  };

  // Import selected papers
  const handleImportPapers = async () => {
    if (!selectedProject || selectedPapersForImport.size === 0) return;
    setImportingPapers(true);

    try {
      const papersToImport = Array.from(selectedPapersForImport).map(
        (index) => externalSearchResults[index]
      );

      const response = await externalPapers.import(selectedProject, papersToImport, true);

      if (response.success) {
        queryClient.invalidateQueries({ queryKey: ['papers', selectedProject] });
        setExternalSearchResults([]);
        setSelectedPapersForImport(new Set());
        setShowExternalSearch(false);
      }
    } catch (error) {
      console.error('Import failed:', error);
    } finally {
      setImportingPapers(false);
    }
  };

  // View PDF
  const handleViewPdf = async (paper: Paper) => {
    setLoadingPdfFor(paper.id);
    try {
      const response = await externalPapers.getPdf(paper.id);
      if (response.success && response.data) {
        if (response.data.type === 'local') {
          setCurrentPdfUrl(response.data.url);
        } else {
          setCurrentPdfUrl(response.data.url);
        }
        setCurrentPdfTitle(paper.title);
        setCurrentExternalUrl(paper.url || '');
        setPdfViewerOpen(true);
      }
    } catch (error) {
      console.error('Failed to get PDF:', error);
    } finally {
      setLoadingPdfFor(null);
    }
  };

  // Download PDF
  const handleDownloadPdf = async (paperId: string) => {
    try {
      const response = await externalPapers.downloadPdf(paperId);
      if (response.success) {
        queryClient.invalidateQueries({ queryKey: ['papers', selectedProject] });
      }
    } catch (error) {
      console.error('Failed to download PDF:', error);
    }
  };

  const handleComparePapers = () => {
    if (!selectedPaperForComparison1 || !selectedPaperForComparison2) return;
    setComparisonResult(null);
    comparePapersMutation.mutate({
      paperId1: selectedPaperForComparison1,
      paperId2: selectedPaperForComparison2,
    });
  };

  const handleClusterPapers = () => {
    if (!selectedProject) return;
    setClusterResult(null);
    clusterPapersMutation.mutate({
      projectId: selectedProject,
      numClusters,
      algorithm: clusterAlgorithm,
    });
  };

  const handleFindSimilar = (paperId: string) => {
    setSelectedPaperForSimilar(paperId);
    setSimilarPapers([]);
    findSimilarMutation.mutate({ paperId });
  };

  const handleGenerateInsights = (autoSave = false) => {
    if (!selectedProject) return;
    setGeneratedInsights([]);
    const areas = focusAreas.split(',').map(a => a.trim()).filter(Boolean);
    generateInsightsMutation.mutate({
      projectId: selectedProject,
      focusAreas: areas.length > 0 ? areas : undefined,
      autoSave,
    });
  };

  const handleDetectContradictions = () => {
    if (!selectedProject) return;
    setDetectedContradictions([]);
    detectContradictionsMutation.mutate({ projectId: selectedProject });
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getInsightTypeIcon = (type: string) => {
    switch (type) {
      case 'hypothesis': return <Lightbulb className="h-4 w-4" />;
      case 'research_gap': return <Search className="h-4 w-4" />;
      case 'synthesis': return <Network className="h-4 w-4" />;
      case 'contradiction': return <AlertTriangle className="h-4 w-4" />;
      default: return <Sparkles className="h-4 w-4" />;
    }
  };

  const getSourceIcon = (source: string) => {
    switch (source) {
      case 'arxiv': return '📄';
      case 'pubmed': return '🏥';
      case 'crossref': return '🔗';
      case 'doi': return '🔖';
      default: return '📝';
    }
  };

  const projects = projectsData?.data ?? [];
  const papers = papersData?.data ?? [];
  const searchResults = searchPapersMutation.data?.data ?? [];

  // Memoized counts
  const importStats = useMemo(() => {
    const total = selectedPapersForImport.size;
    const withPdf = Array.from(selectedPapersForImport).filter(
      i => externalSearchResults[i]?.pdfUrl
    ).length;
    return { total, withPdf };
  }, [selectedPapersForImport, externalSearchResults]);

  // Update sidebar content when a paper is selected
  useEffect(() => {
    if (selectedPaper) {
      setContent(
        <PaperSidebarContent
          paper={{
            id: selectedPaper.id,
            title: selectedPaper.title,
            authors: selectedPaper.authors,
            abstract: selectedPaper.abstract,
            source: selectedPaper.source,
            url: selectedPaper.url,
            pdfUrl: selectedPaper.pdfUrl,
            pdfPath: selectedPaper.pdfPath,
            arxivId: selectedPaper.arxivId,
            doi: selectedPaper.doi,
            publishedDate: selectedPaper.publishedDate,
            journal: selectedPaper.journal,
            tags: selectedPaper.tags,
          }}
          onViewPdf={() => handleViewPdf(selectedPaper)}
          onDownloadPdf={() => handleDownloadPdf(selectedPaper.id)}
          onDelete={() => {
            if (confirm('Delete this paper?')) {
              deletePaperMutation.mutate(selectedPaper.id);
              setSelectedPaper(null);
            }
          }}
          onFindSimilar={() => {
            setActiveAnalysisTab('similar');
            setShowAnalysisPanel(true);
            handleFindSimilar(selectedPaper.id);
          }}
          isLoadingPdf={loadingPdfFor === selectedPaper.id}
        />
      );
      open();
    }
  }, [selectedPaper, loadingPdfFor]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Research</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Manage research projects, search and import papers from arXiv, PubMed, and CrossRef
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={() => setShowExternalSearch(!showExternalSearch)}>
            <Globe className="mr-2 h-4 w-4" />
            <span className="hidden xs:inline">External</span> Search
          </Button>
          <Button size="sm" className="flex-1 sm:flex-none" onClick={() => setShowNewProject(true)}>
            <Plus className="mr-2 h-4 w-4" />
            <span className="hidden xs:inline">New</span> Project
          </Button>
        </div>
      </div>

      {/* External Paper Search Section */}
      {showExternalSearch && (
        <Card className="border-2 border-primary/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              Search External Sources
            </CardTitle>
            <CardDescription>
              Search arXiv, PubMed, and CrossRef for papers to import
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Source selection */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span className="text-sm font-medium">Sources:</span>
              <div className="flex flex-wrap gap-2">
                {(['arxiv', 'pubmed', 'crossref'] as const).map((source) => (
                  <Button
                    key={source}
                    variant={selectedSources.includes(source) ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => {
                      if (selectedSources.includes(source)) {
                        if (selectedSources.length > 1) {
                          setSelectedSources(selectedSources.filter(s => s !== source));
                        }
                      } else {
                        setSelectedSources([...selectedSources, source]);
                      }
                    }}
                  >
                    {getSourceIcon(source)} {source.charAt(0).toUpperCase() + source.slice(1)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Search input */}
            <div className="flex gap-2">
              <Input
                placeholder="Search for papers (e.g., 'Casimir effect metamaterials', 'quantum vacuum fluctuations')..."
                value={externalSearchQuery}
                onChange={(e) => setExternalSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleExternalSearch()}
                className="flex-1"
              />
              <Button
                onClick={handleExternalSearch}
                disabled={isSearchingExternal}
              >
                {isSearchingExternal ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Search results */}
            {externalSearchResults.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <h4 className="text-sm font-medium">
                      Found {externalSearchResults.length} papers
                    </h4>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={selectAllPapers}
                    >
                      {selectedPapersForImport.size === externalSearchResults.length ? (
                        <>
                          <X className="mr-1 h-3 w-3" />
                          Deselect All
                        </>
                      ) : (
                        <>
                          <Check className="mr-1 h-3 w-3" />
                          Select All
                        </>
                      )}
                    </Button>
                  </div>
                  {selectedPapersForImport.size > 0 && selectedProject && (
                    <Button
                      onClick={handleImportPapers}
                      disabled={importingPapers}
                    >
                      {importingPapers ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="mr-2 h-4 w-4" />
                      )}
                      Import {importStats.total} papers ({importStats.withPdf} with PDF)
                    </Button>
                  )}
                  {selectedPapersForImport.size > 0 && !selectedProject && (
                    <span className="text-sm text-yellow-600">
                      Select a project first to import papers
                    </span>
                  )}
                </div>

                <div className="max-h-96 overflow-auto space-y-2">
                  {externalSearchResults.map((paper, index) => (
                    <div
                      key={index}
                      className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedPapersForImport.has(index)
                          ? 'bg-primary/10 border-primary'
                          : 'hover:bg-secondary'
                      }`}
                      onClick={() => togglePaperSelection(index)}
                    >
                      <div className="flex items-start gap-3">
                        <div className="pt-1">
                          <div
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                              selectedPapersForImport.has(index)
                                ? 'bg-primary border-primary text-primary-foreground'
                                : 'border-muted-foreground'
                            }`}
                          >
                            {selectedPapersForImport.has(index) && (
                              <Check className="h-3 w-3" />
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h5 className="font-medium text-sm line-clamp-2">{paper.title}</h5>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <span className="text-xs px-1.5 py-0.5 bg-secondary rounded">
                                {getSourceIcon(paper.source)} {paper.source}
                              </span>
                              {paper.pdfUrl && (
                                <span className="text-xs px-1.5 py-0.5 bg-green-100 text-green-700 rounded flex items-center gap-1">
                                  <FileText className="h-3 w-3" />
                                  PDF
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {paper.authors.slice(0, 3).join(', ')}
                            {paper.authors.length > 3 && ` +${paper.authors.length - 3} more`}
                          </p>
                          {paper.publishedDate && (
                            <p className="text-xs text-muted-foreground">
                              {paper.publishedDate}
                              {paper.journal && ` • ${paper.journal}`}
                            </p>
                          )}
                          <p className="text-xs mt-1 line-clamp-2 text-muted-foreground">
                            {paper.abstract}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            {paper.arxivId && (
                              <span className="text-xs text-muted-foreground">
                                arXiv:{paper.arxivId}
                              </span>
                            )}
                            {paper.doi && (
                              <span className="text-xs text-muted-foreground">
                                DOI:{paper.doi}
                              </span>
                            )}
                            {paper.url && (
                              <a
                                href={paper.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                              >
                                <ExternalLink className="h-3 w-3" />
                                View
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isSearchingExternal && (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                <span>Searching {selectedSources.join(', ')}...</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Internal Search Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Search Stored Papers
          </CardTitle>
          <CardDescription>
            Search your imported papers using semantic search
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              placeholder="Search your papers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="flex-1"
            />
            <Button
              onClick={handleSearch}
              disabled={searchPapersMutation.isPending}
            >
              {searchPapersMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </Button>
          </div>

          {searchResults.length > 0 && (
            <div className="mt-4 space-y-2">
              <h4 className="text-sm font-medium">Search Results</h4>
              {searchResults.map((paper: Paper) => (
                <div
                  key={paper.id}
                  className="p-3 border rounded-lg hover:bg-secondary transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h5 className="font-medium">{paper.title}</h5>
                      <p className="text-sm text-muted-foreground">
                        {paper.authors.join(', ')}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {paper.abstract}
                      </p>
                    </div>
                    <div className="flex gap-1 ml-2">
                      {paper.pdfPath && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleViewPdf(paper)}
                          disabled={loadingPdfFor === paper.id}
                          title="View PDF"
                        >
                          {loadingPdfFor === paper.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                      {paper.url && (
                        <a
                          href={paper.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button variant="ghost" size="icon">
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* New Project Modal */}
      {showNewProject && (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle>Create New Project</CardTitle>
            <CardDescription>
              Start a new research project to organize your work
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Project Name</label>
              <Input
                value={newProject.name}
                onChange={(e) =>
                  setNewProject({ ...newProject, name: e.target.value })
                }
                placeholder="e.g., Casimir Effect in Metamaterials"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Description</label>
              <textarea
                className="w-full mt-1 min-h-[100px] rounded-md border px-3 py-2 text-sm"
                value={newProject.description}
                onChange={(e) =>
                  setNewProject({ ...newProject, description: e.target.value })
                }
                placeholder="Describe the research objectives..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Research Domain</label>
                <select
                  className="w-full mt-1 h-10 rounded-md border px-3"
                  value={newProject.domainId}
                  onChange={(e) =>
                    setNewProject({
                      ...newProject,
                      domainId: e.target.value as typeof newProject.domainId,
                      subdomains: [], // Reset subdomains when domain changes
                    })
                  }
                >
                  <option value="physics">Physics</option>
                  <option value="biology">Biology</option>
                  <option value="chemistry">Chemistry</option>
                  <option value="materials_science">Materials Science</option>
                  <option value="earth_science">Earth Science</option>
                  <option value="interdisciplinary">Interdisciplinary</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Subdomains</label>
                <select
                  className="w-full mt-1 h-10 rounded-md border px-3"
                  multiple={false}
                  value={newProject.subdomains[0] || ''}
                  onChange={(e) =>
                    setNewProject({
                      ...newProject,
                      subdomains: e.target.value ? [e.target.value] : [],
                    })
                  }
                >
                  <option value="">Select subdomain...</option>
                  {newProject.domainId === 'physics' && (
                    <>
                      <option value="quantum_mechanics">Quantum Mechanics</option>
                      <option value="electromagnetism">Electromagnetism</option>
                      <option value="thermodynamics">Thermodynamics</option>
                      <option value="plasma_physics">Plasma Physics</option>
                      <option value="fluid_dynamics">Fluid Dynamics</option>
                      <option value="condensed_matter">Condensed Matter</option>
                      <option value="particle_physics">Particle Physics</option>
                      <option value="astrophysics">Astrophysics</option>
                    </>
                  )}
                  {newProject.domainId === 'biology' && (
                    <>
                      <option value="molecular_biology">Molecular Biology</option>
                      <option value="genetics">Genetics</option>
                      <option value="cell_biology">Cell Biology</option>
                      <option value="physiology">Physiology</option>
                      <option value="neuroscience">Neuroscience</option>
                      <option value="ecology">Ecology</option>
                      <option value="bioinformatics">Bioinformatics</option>
                      <option value="structural_biology">Structural Biology</option>
                    </>
                  )}
                  {newProject.domainId === 'chemistry' && (
                    <>
                      <option value="organic_chemistry">Organic Chemistry</option>
                      <option value="inorganic_chemistry">Inorganic Chemistry</option>
                      <option value="physical_chemistry">Physical Chemistry</option>
                      <option value="biochemistry">Biochemistry</option>
                      <option value="computational_chemistry">Computational Chemistry</option>
                      <option value="materials_chemistry">Materials Chemistry</option>
                      <option value="electrochemistry">Electrochemistry</option>
                    </>
                  )}
                  {newProject.domainId === 'materials_science' && (
                    <>
                      <option value="nanomaterials">Nanomaterials</option>
                      <option value="polymers">Polymers</option>
                      <option value="ceramics">Ceramics</option>
                      <option value="metals">Metals</option>
                      <option value="composites">Composites</option>
                    </>
                  )}
                  {newProject.domainId === 'earth_science' && (
                    <>
                      <option value="geology">Geology</option>
                      <option value="meteorology">Meteorology</option>
                      <option value="oceanography">Oceanography</option>
                      <option value="climate_science">Climate Science</option>
                    </>
                  )}
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Tags (comma-separated)</label>
              <Input
                value={newProject.tags}
                onChange={(e) =>
                  setNewProject({ ...newProject, tags: e.target.value })
                }
                placeholder="e.g., quantum, casimir, metamaterials"
              />
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleCreateProject}
                disabled={createProjectMutation.isPending}
              >
                {createProjectMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Create Project
              </Button>
              <Button variant="outline" onClick={() => setShowNewProject(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Projects and Papers Grid */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        {/* Projects List */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Projects
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {projectsLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : projects.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">
                No projects yet. Create one to get started.
              </p>
            ) : (
              projects.map((project: Project) => (
                <button
                  key={project.id}
                  onClick={() => setSelectedProject(project.id)}
                  className={`w-full p-3 rounded-lg text-left transition-colors ${
                    selectedProject === project.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{project.name}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        project.status === 'active'
                          ? 'bg-green-500/20 text-green-600'
                          : project.status === 'completed'
                          ? 'bg-blue-500/20 text-blue-600'
                          : 'bg-gray-500/20 text-gray-600'
                      }`}
                    >
                      {project.status}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 line-clamp-2 ${
                      selectedProject === project.id
                        ? 'text-primary-foreground/80'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {project.description}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <FileText className="h-3 w-3" />
                    <span className="text-xs">{project.papers_count ?? 0} papers</span>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Papers List */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Papers
              </CardTitle>
              <CardDescription>
                {selectedProject
                  ? `Papers in ${projects.find((p: Project) => p.id === selectedProject)?.name ?? 'selected project'}`
                  : 'Select a project to view papers'}
              </CardDescription>
            </div>
            {selectedProject && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowNewPaper(true)}
              >
                <Upload className="mr-2 h-4 w-4" />
                Manual Add
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {!selectedProject ? (
              <div className="text-center py-8 text-muted-foreground">
                <BookOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Select a project to view its papers</p>
              </div>
            ) : papersLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : papers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No papers in this project yet</p>
                <div className="flex gap-2 justify-center mt-4">
                  <Button
                    variant="outline"
                    onClick={() => setShowExternalSearch(true)}
                  >
                    <Globe className="mr-2 h-4 w-4" />
                    Search External
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setShowNewPaper(true)}
                  >
                    Manual Add
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {papers.map((paper: Paper) => (
                  <div
                    key={paper.id}
                    className={`p-4 border rounded-lg transition-colors cursor-pointer ${
                      selectedPaper?.id === paper.id
                        ? 'bg-primary/10 border-primary'
                        : 'hover:bg-secondary/50'
                    }`}
                    onClick={() => setSelectedPaper(paper)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-start gap-2">
                          <h4 className="font-medium flex-1">{paper.title}</h4>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-xs px-1.5 py-0.5 bg-secondary rounded">
                              {getSourceIcon(paper.source)} {paper.source}
                            </span>
                            {paper.pdfPath && (
                              <span className="text-xs px-1.5 py-0.5 bg-green-100 text-green-700 rounded flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                PDF
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {paper.authors.join(', ')}
                        </p>
                        <p className="text-sm mt-2 line-clamp-3">
                          {paper.abstract}
                        </p>
                        <div className="flex items-center gap-4 mt-3">
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Tag className="h-3 w-3" />
                            {paper.source}
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {paper.publishedDate || new Date(paper.created_at).toLocaleDateString()}
                          </span>
                          {paper.arxivId && (
                            <span className="text-xs text-muted-foreground">
                              arXiv:{paper.arxivId}
                            </span>
                          )}
                          {paper.doi && (
                            <span className="text-xs text-muted-foreground">
                              DOI:{paper.doi}
                            </span>
                          )}
                        </div>
                        {paper.tags?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {paper.tags.map((tag) => (
                              <span
                                key={tag}
                                className="text-xs px-2 py-0.5 bg-secondary rounded-full"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 ml-4">
                        {paper.pdfPath ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewPdf(paper)}
                            disabled={loadingPdfFor === paper.id}
                            title="View PDF"
                          >
                            {loadingPdfFor === paper.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                        ) : paper.pdfUrl ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDownloadPdf(paper.id)}
                            title="Download PDF"
                          >
                            <FileDown className="h-4 w-4" />
                          </Button>
                        ) : null}
                        {paper.url && (
                          <a
                            href={paper.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 hover:bg-secondary rounded"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        <button
                          className="p-2 hover:bg-destructive/10 rounded text-destructive"
                          onClick={() => {
                            if (confirm('Delete this paper?')) {
                              deletePaperMutation.mutate(paper.id);
                            }
                          }}
                          title="Delete paper"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* New Paper Form */}
            {showNewPaper && selectedProject && (
              <div className="mt-6 p-4 border-2 border-primary rounded-lg">
                <h4 className="font-medium mb-4">Add Paper Manually</h4>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Title</label>
                    <Input
                      value={newPaper.title}
                      onChange={(e) =>
                        setNewPaper({ ...newPaper, title: e.target.value })
                      }
                      placeholder="Paper title"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Authors (comma-separated)
                    </label>
                    <Input
                      value={newPaper.authors}
                      onChange={(e) =>
                        setNewPaper({ ...newPaper, authors: e.target.value })
                      }
                      placeholder="Author 1, Author 2, ..."
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Abstract</label>
                    <textarea
                      className="w-full mt-1 min-h-[100px] rounded-md border px-3 py-2 text-sm"
                      value={newPaper.abstract}
                      onChange={(e) =>
                        setNewPaper({ ...newPaper, abstract: e.target.value })
                      }
                      placeholder="Paper abstract..."
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Source</label>
                      <select
                        className="w-full mt-1 h-10 rounded-md border px-3"
                        value={newPaper.source}
                        onChange={(e) =>
                          setNewPaper({ ...newPaper, source: e.target.value })
                        }
                      >
                        <option value="arxiv">arXiv</option>
                        <option value="pubmed">PubMed</option>
                        <option value="doi">DOI</option>
                        <option value="manual">Manual Entry</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">URL</label>
                      <Input
                        value={newPaper.url}
                        onChange={(e) =>
                          setNewPaper({ ...newPaper, url: e.target.value })
                        }
                        placeholder="https://arxiv.org/abs/..."
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleIngestPaper}
                      disabled={ingestPaperMutation.isPending}
                    >
                      {ingestPaperMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="mr-2 h-4 w-4" />
                      )}
                      Add Paper
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowNewPaper(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Paper Analysis Panel */}
      {selectedProject && papers.length > 0 && (
        <Card className="mt-6">
          <CardHeader className="cursor-pointer" onClick={() => setShowAnalysisPanel(!showAnalysisPanel)}>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5" />
                  Paper Analysis
                </CardTitle>
                <CardDescription>
                  Compare papers, cluster by topic, find similar papers, and generate insights
                </CardDescription>
              </div>
              {showAnalysisPanel ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </div>
          </CardHeader>

          {showAnalysisPanel && (
            <CardContent>
              {/* Analysis Tabs */}
              <div className="flex gap-2 mb-6 border-b pb-4 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
                <Button
                  variant={activeAnalysisTab === 'compare' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveAnalysisTab('compare')}
                >
                  <GitCompare className="mr-2 h-4 w-4" />
                  Compare
                </Button>
                <Button
                  variant={activeAnalysisTab === 'cluster' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveAnalysisTab('cluster')}
                >
                  <Layers className="mr-2 h-4 w-4" />
                  Cluster
                </Button>
                <Button
                  variant={activeAnalysisTab === 'similar' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveAnalysisTab('similar')}
                >
                  <Network className="mr-2 h-4 w-4" />
                  Similar
                </Button>
                <Button
                  variant={activeAnalysisTab === 'insights' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveAnalysisTab('insights')}
                >
                  <Lightbulb className="mr-2 h-4 w-4" />
                  Insights
                </Button>
                <Button
                  variant={activeAnalysisTab === 'contradictions' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setActiveAnalysisTab('contradictions')}
                >
                  <AlertTriangle className="mr-2 h-4 w-4" />
                  Contradictions
                </Button>
              </div>

              {/* Compare Tab */}
              {activeAnalysisTab === 'compare' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Paper 1</label>
                      <select
                        className="w-full mt-1 h-10 rounded-md border px-3"
                        value={selectedPaperForComparison1 || ''}
                        onChange={(e) => setSelectedPaperForComparison1(e.target.value || null)}
                      >
                        <option value="">Select a paper...</option>
                        {papers.map((paper: Paper) => (
                          <option key={paper.id} value={paper.id}>
                            {paper.title.substring(0, 60)}...
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Paper 2</label>
                      <select
                        className="w-full mt-1 h-10 rounded-md border px-3"
                        value={selectedPaperForComparison2 || ''}
                        onChange={(e) => setSelectedPaperForComparison2(e.target.value || null)}
                      >
                        <option value="">Select a paper...</option>
                        {papers.filter((p: Paper) => p.id !== selectedPaperForComparison1).map((paper: Paper) => (
                          <option key={paper.id} value={paper.id}>
                            {paper.title.substring(0, 60)}...
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Button
                    onClick={handleComparePapers}
                    disabled={!selectedPaperForComparison1 || !selectedPaperForComparison2 || comparePapersMutation.isPending}
                  >
                    {comparePapersMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <GitCompare className="mr-2 h-4 w-4" />
                    )}
                    Compare Papers
                  </Button>

                  {/* Comparison Result */}
                  {comparisonResult && (
                    <div className="mt-6 p-4 border rounded-lg space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium">Comparison Result</h4>
                        <span className={`px-3 py-1 rounded-full text-sm ${
                          comparisonResult.similarity > 0.7 ? 'bg-green-100 text-green-700' :
                          comparisonResult.similarity > 0.4 ? 'bg-yellow-100 text-yellow-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {(comparisonResult.similarity * 100).toFixed(1)}% Similar
                        </span>
                      </div>

                      {comparisonResult.sharedConcepts.length > 0 && (
                        <div>
                          <h5 className="text-sm font-medium text-muted-foreground mb-2">Shared Concepts</h5>
                          <div className="flex flex-wrap gap-2">
                            {comparisonResult.sharedConcepts.map((concept, i) => (
                              <span key={i} className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                                {concept}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {comparisonResult.methodologicalDifferences.length > 0 && (
                        <div>
                          <h5 className="text-sm font-medium text-muted-foreground mb-2">Methodological Differences</h5>
                          <ul className="list-disc list-inside text-sm space-y-1">
                            {comparisonResult.methodologicalDifferences.map((diff, i) => (
                              <li key={i}>{diff}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {comparisonResult.potentialContradictions.length > 0 && (
                        <div>
                          <h5 className="text-sm font-medium text-red-600 mb-2">Potential Contradictions</h5>
                          <ul className="list-disc list-inside text-sm space-y-1 text-red-700">
                            {comparisonResult.potentialContradictions.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {comparisonResult.aiAnalysis && (
                        <div className="mt-4 p-4 bg-secondary/50 rounded-lg">
                          <h5 className="text-sm font-medium mb-2 flex items-center gap-2">
                            <Sparkles className="h-4 w-4" />
                            AI Analysis
                          </h5>
                          <p className="text-sm mb-3">{comparisonResult.aiAnalysis.summary}</p>

                          {comparisonResult.aiAnalysis.keyDifferences.length > 0 && (
                            <div className="mb-2">
                              <span className="text-xs font-medium">Key Differences:</span>
                              <ul className="list-disc list-inside text-xs ml-2">
                                {comparisonResult.aiAnalysis.keyDifferences.map((d, i) => (
                                  <li key={i}>{d}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {comparisonResult.aiAnalysis.futureDirections.length > 0 && (
                            <div>
                              <span className="text-xs font-medium">Future Directions:</span>
                              <ul className="list-disc list-inside text-xs ml-2">
                                {comparisonResult.aiAnalysis.futureDirections.map((d, i) => (
                                  <li key={i}>{d}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Cluster Tab */}
              {activeAnalysisTab === 'cluster' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Number of Clusters</label>
                      <Input
                        type="number"
                        min={2}
                        max={Math.min(10, papers.length)}
                        value={numClusters}
                        onChange={(e) => setNumClusters(parseInt(e.target.value) || 5)}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Algorithm</label>
                      <select
                        className="w-full mt-1 h-10 rounded-md border px-3"
                        value={clusterAlgorithm}
                        onChange={(e) => setClusterAlgorithm(e.target.value as 'kmeans' | 'hierarchical')}
                      >
                        <option value="kmeans">K-Means</option>
                        <option value="hierarchical">Hierarchical</option>
                      </select>
                    </div>
                  </div>
                  <Button
                    onClick={handleClusterPapers}
                    disabled={clusterPapersMutation.isPending || papers.length < 2}
                  >
                    {clusterPapersMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Layers className="mr-2 h-4 w-4" />
                    )}
                    Cluster Papers
                  </Button>

                  {/* Cluster Result */}
                  {clusterResult && (
                    <div className="mt-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium">Clustering Result</h4>
                        <span className="text-sm text-muted-foreground">
                          {clusterResult.numClusters} clusters using {clusterResult.algorithm}
                        </span>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        {clusterResult.clusters.map((cluster) => (
                          <div key={cluster.id} className="p-4 border rounded-lg">
                            <h5 className="font-medium mb-2">{cluster.name}</h5>
                            <div className="flex flex-wrap gap-1 mb-3">
                              {cluster.topicKeywords.map((kw, i) => (
                                <span key={i} className="px-2 py-0.5 bg-secondary rounded text-xs">
                                  {kw}
                                </span>
                              ))}
                            </div>
                            <p className="text-sm text-muted-foreground mb-2">
                              {cluster.papers.length} papers
                            </p>
                            <ul className="text-xs space-y-1">
                              {cluster.papers.slice(0, 3).map((paper) => (
                                <li key={paper.id} className="truncate">
                                  • {paper.title}
                                </li>
                              ))}
                              {cluster.papers.length > 3 && (
                                <li className="text-muted-foreground">
                                  +{cluster.papers.length - 3} more
                                </li>
                              )}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Similar Tab */}
              {activeAnalysisTab === 'similar' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Select a Paper</label>
                    <select
                      className="w-full mt-1 h-10 rounded-md border px-3"
                      value={selectedPaperForSimilar || ''}
                      onChange={(e) => {
                        const paperId = e.target.value;
                        if (paperId) handleFindSimilar(paperId);
                      }}
                    >
                      <option value="">Select a paper to find similar...</option>
                      {papers.map((paper: Paper) => (
                        <option key={paper.id} value={paper.id}>
                          {paper.title.substring(0, 80)}...
                        </option>
                      ))}
                    </select>
                  </div>

                  {findSimilarMutation.isPending && (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  )}

                  {similarPapers.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-medium">Similar Papers</h4>
                      {similarPapers.map((item, i) => (
                        <div key={i} className="p-3 border rounded-lg flex items-start justify-between">
                          <div className="flex-1">
                            <h5 className="font-medium text-sm">{item.paper.title}</h5>
                            <p className="text-xs text-muted-foreground">
                              {item.paper.authors?.join(', ')}
                            </p>
                          </div>
                          <span className={`ml-2 px-2 py-1 rounded text-xs ${
                            item.similarity > 0.8 ? 'bg-green-100 text-green-700' :
                            item.similarity > 0.5 ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {(item.similarity * 100).toFixed(0)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Insights Tab */}
              {activeAnalysisTab === 'insights' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Focus Areas (optional, comma-separated)</label>
                    <Input
                      value={focusAreas}
                      onChange={(e) => setFocusAreas(e.target.value)}
                      placeholder="e.g., Casimir effect, metamaterials, quantum vacuum"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleGenerateInsights(false)}
                      disabled={generateInsightsMutation.isPending}
                    >
                      {generateInsightsMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Lightbulb className="mr-2 h-4 w-4" />
                      )}
                      Generate Insights
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleGenerateInsights(true)}
                      disabled={generateInsightsMutation.isPending}
                    >
                      <Save className="mr-2 h-4 w-4" />
                      Generate & Save
                    </Button>
                  </div>

                  {generatedInsights.length > 0 && (
                    <div className="space-y-3 mt-4">
                      <h4 className="font-medium">Generated Insights ({generatedInsights.length})</h4>
                      {generatedInsights.map((insight, i) => (
                        <div
                          key={i}
                          className="p-4 border rounded-lg cursor-pointer hover:bg-secondary/30"
                          onClick={() => setExpandedInsight(expandedInsight === i ? null : i)}
                        >
                          <div className="flex items-start gap-3">
                            <span className={`p-2 rounded ${
                              insight.type === 'hypothesis' ? 'bg-purple-100 text-purple-600' :
                              insight.type === 'research_gap' ? 'bg-blue-100 text-blue-600' :
                              insight.type === 'synthesis' ? 'bg-green-100 text-green-600' :
                              'bg-orange-100 text-orange-600'
                            }`}>
                              {getInsightTypeIcon(insight.type)}
                            </span>
                            <div className="flex-1">
                              <div className="flex items-center justify-between">
                                <h5 className="font-medium">{insight.title}</h5>
                                <span className="text-xs text-muted-foreground">
                                  {(insight.confidence * 100).toFixed(0)}% confidence
                                </span>
                              </div>
                              <p className="text-sm text-muted-foreground mt-1 capitalize">{insight.type.replace('_', ' ')}</p>

                              {expandedInsight === i && (
                                <div className="mt-3 space-y-2">
                                  <p className="text-sm">{insight.description}</p>
                                  {insight.suggestedExperiments && insight.suggestedExperiments.length > 0 && (
                                    <div>
                                      <span className="text-xs font-medium">Suggested Experiments:</span>
                                      <ul className="list-disc list-inside text-xs ml-2">
                                        {insight.suggestedExperiments.map((exp, j) => (
                                          <li key={j}>{exp}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            {expandedInsight === i ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Contradictions Tab */}
              {activeAnalysisTab === 'contradictions' && (
                <div className="space-y-4">
                  <Button
                    onClick={handleDetectContradictions}
                    disabled={detectContradictionsMutation.isPending}
                  >
                    {detectContradictionsMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <AlertTriangle className="mr-2 h-4 w-4" />
                    )}
                    Detect Contradictions
                  </Button>

                  {detectedContradictions.length > 0 && (
                    <div className="space-y-3 mt-4">
                      <h4 className="font-medium">Detected Contradictions ({detectedContradictions.length})</h4>
                      {detectedContradictions.map((contradiction, i) => (
                        <div key={i} className="p-4 border border-red-200 rounded-lg bg-red-50/50">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="h-4 w-4 text-red-500" />
                            <span className={`px-2 py-0.5 rounded text-xs ${getSeverityColor(contradiction.severity)}`}>
                              {contradiction.severity} severity
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                            <div className="p-2 bg-white rounded">
                              <p className="text-xs text-muted-foreground mb-1">{contradiction.paper1Title}</p>
                              <p className="text-sm">&ldquo;{contradiction.claim1}&rdquo;</p>
                            </div>
                            <div className="p-2 bg-white rounded">
                              <p className="text-xs text-muted-foreground mb-1">{contradiction.paper2Title}</p>
                              <p className="text-sm">&ldquo;{contradiction.claim2}&rdquo;</p>
                            </div>
                          </div>
                          <p className="text-sm text-muted-foreground">{contradiction.context}</p>
                          {contradiction.suggestedResolution && (
                            <p className="text-sm mt-2 p-2 bg-green-50 rounded">
                              <strong>Suggested Resolution:</strong> {contradiction.suggestedResolution}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {detectedContradictions.length === 0 && !detectContradictionsMutation.isPending && (
                    <p className="text-muted-foreground text-center py-8">
                      Click the button above to analyze papers for contradictions
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* PDF Viewer Modal */}
      <PdfViewerModal
        isOpen={pdfViewerOpen}
        onClose={() => setPdfViewerOpen(false)}
        url={currentPdfUrl}
        title={currentPdfTitle}
        externalUrl={currentExternalUrl}
      />
    </div>
  );
}
