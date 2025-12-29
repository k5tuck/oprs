'use client';

import { useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  research,
  paperAnalysis,
  equations,
  knowledge,
  hypotheses,
  externalPapers,
  type Paper,
  type Equation,
  type KnowledgeNode,
  type SimilarPaper,
  type GeneratedInsight,
  type Hypothesis,
} from '@/lib/api';
import { PdfViewerModal } from '@/components/pdf-viewer';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Users,
  Tag,
  Calendar,
  ExternalLink,
  Link2,
  Loader2,
  Brain,
  Atom,
  Network,
  Lightbulb,
  FunctionSquare,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  Eye,
  Download,
  Share2,
  Copy,
  CheckCircle2,
  Search,
  AlertTriangle,
  RefreshCw,
  Bookmark,
  Star,
} from 'lucide-react';
import { format } from 'date-fns';

interface ExtractedConcept {
  id: string;
  name: string;
  type: 'entity' | 'property' | 'process' | 'relationship';
  description: string;
  confidence: number;
  mentions: number;
  relatedConcepts: string[];
}

interface ExtractedEquation {
  id: string;
  name: string;
  latex: string;
  context: string;
  pageNumber?: number;
  variables: Array<{ symbol: string; meaning: string }>;
  existingEquationId?: string;
}

export default function PaperDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const paperId = params.id as string;

  const [activeTab, setActiveTab] = useState('overview');
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [expandedConcept, setExpandedConcept] = useState<string | null>(null);
  const [expandedEquation, setExpandedEquation] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Mock extracted data - in production, this would come from the API
  const extractedConcepts: ExtractedConcept[] = useMemo(() => [
    {
      id: '1',
      name: 'Casimir Effect',
      type: 'process',
      description: 'Quantum mechanical force between two closely spaced uncharged conducting surfaces',
      confidence: 0.95,
      mentions: 12,
      relatedConcepts: ['Vacuum Fluctuations', 'Quantum Electrodynamics', 'Zero-Point Energy'],
    },
    {
      id: '2',
      name: 'Vacuum Fluctuations',
      type: 'property',
      description: 'Random fluctuations of energy in empty space arising from the uncertainty principle',
      confidence: 0.88,
      mentions: 8,
      relatedConcepts: ['Heisenberg Uncertainty', 'Quantum Field Theory'],
    },
    {
      id: '3',
      name: 'Metamaterials',
      type: 'entity',
      description: 'Engineered materials with properties not found in nature',
      confidence: 0.92,
      mentions: 15,
      relatedConcepts: ['Negative Refraction', 'Photonic Crystals'],
    },
    {
      id: '4',
      name: 'Plate Separation',
      type: 'property',
      description: 'Distance between conducting plates in Casimir configuration',
      confidence: 0.85,
      mentions: 6,
      relatedConcepts: ['Force Scaling', 'Nanoscale'],
    },
  ], []);

  const extractedEquations: ExtractedEquation[] = useMemo(() => [
    {
      id: '1',
      name: 'Casimir Force Formula',
      latex: 'F = -\\frac{\\pi^2 \\hbar c}{240 d^4} A',
      context: 'The attractive force per unit area between two perfectly conducting plates',
      pageNumber: 3,
      variables: [
        { symbol: 'F', meaning: 'Casimir force' },
        { symbol: '\\hbar', meaning: 'Reduced Planck constant' },
        { symbol: 'c', meaning: 'Speed of light' },
        { symbol: 'd', meaning: 'Plate separation' },
        { symbol: 'A', meaning: 'Plate area' },
      ],
    },
    {
      id: '2',
      name: 'Energy Density',
      latex: 'u = -\\frac{\\pi^2 \\hbar c}{720 d^3}',
      context: 'The Casimir energy density between the plates',
      pageNumber: 4,
      variables: [
        { symbol: 'u', meaning: 'Energy density' },
        { symbol: 'd', meaning: 'Plate separation' },
      ],
    },
    {
      id: '3',
      name: 'Temperature Correction',
      latex: 'F_T = F_0 \\left[1 + \\frac{45 \\zeta(3)}{\\pi^3} \\left(\\frac{k_B T d}{\\hbar c}\\right)^3\\right]',
      context: 'Finite temperature correction to the Casimir force',
      pageNumber: 7,
      variables: [
        { symbol: 'F_T', meaning: 'Temperature-corrected force' },
        { symbol: 'T', meaning: 'Temperature' },
        { symbol: 'k_B', meaning: 'Boltzmann constant' },
        { symbol: '\\zeta(3)', meaning: 'Riemann zeta function at 3' },
      ],
    },
  ], []);

  // Queries
  const { data: paperData, isLoading: loadingPaper } = useQuery({
    queryKey: ['paper', paperId],
    queryFn: async () => {
      // Try to get the paper from search results or fetch by ID
      const searchResult = await research.searchPapers(paperId);
      if (searchResult.success && searchResult.data && searchResult.data.length > 0) {
        return searchResult.data.find((p: Paper) => p.id === paperId);
      }
      return null;
    },
    enabled: !!paperId,
  });

  const { data: similarPapersData, isLoading: loadingSimilar } = useQuery({
    queryKey: ['similar-papers', paperId],
    queryFn: () => paperAnalysis.findSimilar(paperId, 5, false),
    enabled: !!paperId,
  });

  const { data: relatedEquationsData, isLoading: loadingEquations } = useQuery({
    queryKey: ['related-equations', paperId],
    queryFn: () => equations.list({ limit: 10 }),
    enabled: !!paperId,
  });

  const { data: hypothesesData, isLoading: loadingHypotheses } = useQuery({
    queryKey: ['paper-hypotheses', paperId],
    queryFn: () => hypotheses.getByPaper(paperId),
    enabled: !!paperId,
  });

  const { data: knowledgeData, isLoading: loadingKnowledge } = useQuery({
    queryKey: ['paper-knowledge', paperId],
    queryFn: () => knowledge.searchNodes(paperData?.title?.split(' ').slice(0, 3).join(' ') || ''),
    enabled: !!paperData?.title,
  });

  const generateInsightsMutation = useMutation({
    mutationFn: () => paperAnalysis.generateInsights(paperData?.project_id || '', undefined, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paper-hypotheses', paperId] });
    },
  });

  const paper = paperData;
  const similarPapers = similarPapersData?.data?.results || [];
  const relatedEquations = relatedEquationsData?.data || [];
  const paperHypotheses = hypothesesData?.data || [];
  const knowledgeNodes = knowledgeData?.data || [];

  const handleViewPdf = async () => {
    if (!paper) return;
    try {
      const response = await externalPapers.getPdf(paper.id);
      if (response.success && response.data) {
        setPdfUrl(response.data.url);
        setShowPdfViewer(true);
      }
    } catch (error) {
      console.error('Failed to get PDF:', error);
    }
  };

  const handleCopyBibTeX = () => {
    if (!paper) return;
    const bibtex = `@article{${paper.id},
  title = {${paper.title}},
  author = {${paper.authors.join(' and ')}},
  year = {${new Date(paper.created_at).getFullYear()}},
  abstract = {${paper.abstract.substring(0, 200)}...}
}`;
    navigator.clipboard.writeText(bibtex);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getConceptTypeColor = (type: string) => {
    switch (type) {
      case 'entity': return 'bg-blue-500/20 text-blue-600';
      case 'property': return 'bg-green-500/20 text-green-600';
      case 'process': return 'bg-purple-500/20 text-purple-600';
      case 'relationship': return 'bg-orange-500/20 text-orange-600';
      default: return 'bg-gray-500/20 text-gray-600';
    }
  };

  if (loadingPaper) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!paper) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="font-medium">Paper not found</p>
            <p className="text-sm mt-1">The paper you&apos;re looking for doesn&apos;t exist or has been removed</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <Button variant="ghost" size="sm" onClick={() => router.back()} className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Research
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">{paper.title}</h1>
          <div className="flex items-center gap-4 mt-2 text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" />
              {paper.authors.join(', ')}
            </span>
            {paper.publishedDate && (
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {paper.publishedDate}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-3">
            <span className="text-xs px-2 py-1 bg-secondary rounded-full capitalize">
              {paper.source}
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
        </div>
        <div className="flex gap-2">
          {paper.pdfPath && (
            <Button onClick={handleViewPdf}>
              <Eye className="h-4 w-4 mr-2" />
              View PDF
            </Button>
          )}
          {paper.url && (
            <Button variant="outline" asChild>
              <a href={paper.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 mr-2" />
                Original
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={handleCopyBibTeX}>
            {copied ? (
              <CheckCircle2 className="h-4 w-4 mr-2" />
            ) : (
              <Copy className="h-4 w-4 mr-2" />
            )}
            {copied ? 'Copied!' : 'BibTeX'}
          </Button>
        </div>
      </div>

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="concepts" className="flex items-center gap-2">
            <Brain className="h-4 w-4" />
            Concepts ({extractedConcepts.length})
          </TabsTrigger>
          <TabsTrigger value="equations" className="flex items-center gap-2">
            <FunctionSquare className="h-4 w-4" />
            Equations ({extractedEquations.length})
          </TabsTrigger>
          <TabsTrigger value="relations" className="flex items-center gap-2">
            <Network className="h-4 w-4" />
            Relations
          </TabsTrigger>
          <TabsTrigger value="hypotheses" className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4" />
            Hypotheses ({paperHypotheses.length})
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid md:grid-cols-3 gap-6">
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Abstract</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed">{paper.abstract}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground">Source</p>
                  <p className="text-sm font-medium capitalize">{paper.source}</p>
                </div>
                {paper.journal && (
                  <div>
                    <p className="text-xs text-muted-foreground">Journal</p>
                    <p className="text-sm font-medium">{paper.journal}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Added</p>
                  <p className="text-sm font-medium">
                    {format(new Date(paper.created_at), 'MMM d, yyyy')}
                  </p>
                </div>
                {paper.tags && paper.tags.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Tags</p>
                    <div className="flex flex-wrap gap-1">
                      {paper.tags.map((tag, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-blue-500/10">
                    <Brain className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{extractedConcepts.length}</p>
                    <p className="text-xs text-muted-foreground">Concepts</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-purple-500/10">
                    <FunctionSquare className="h-5 w-5 text-purple-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{extractedEquations.length}</p>
                    <p className="text-xs text-muted-foreground">Equations</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-green-500/10">
                    <Link2 className="h-5 w-5 text-green-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{similarPapers.length}</p>
                    <p className="text-xs text-muted-foreground">Similar Papers</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-yellow-500/10">
                    <Lightbulb className="h-5 w-5 text-yellow-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{paperHypotheses.length}</p>
                    <p className="text-xs text-muted-foreground">Hypotheses</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Concepts Tab */}
        <TabsContent value="concepts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Extracted Concepts</span>
                <Button variant="outline" size="sm">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Re-extract
                </Button>
              </CardTitle>
              <CardDescription>
                Key concepts identified from this paper using NLP analysis
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {extractedConcepts.map((concept) => (
                  <div
                    key={concept.id}
                    className={`p-4 border rounded-lg transition-colors ${
                      expandedConcept === concept.id ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                    }`}
                  >
                    <div
                      className="flex items-center justify-between cursor-pointer"
                      onClick={() => setExpandedConcept(expandedConcept === concept.id ? null : concept.id)}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${getConceptTypeColor(concept.type)}`}>
                          {concept.type}
                        </span>
                        <h4 className="font-medium">{concept.name}</h4>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span>{concept.mentions} mentions</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="w-16 h-1.5 rounded-full bg-secondary overflow-hidden">
                            <div
                              className="h-full bg-primary"
                              style={{ width: `${concept.confidence * 100}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {(concept.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                        {expandedConcept === concept.id ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    {expandedConcept === concept.id && (
                      <div className="mt-4 pt-4 border-t space-y-3">
                        <p className="text-sm text-muted-foreground">{concept.description}</p>
                        {concept.relatedConcepts.length > 0 && (
                          <div>
                            <p className="text-xs font-medium mb-2">Related Concepts</p>
                            <div className="flex flex-wrap gap-2">
                              {concept.relatedConcepts.map((related, i) => (
                                <span
                                  key={i}
                                  className="text-xs px-2 py-1 bg-secondary rounded-full cursor-pointer hover:bg-primary/10"
                                >
                                  {related}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline">
                            <Network className="h-3 w-3 mr-1" />
                            View in Graph
                          </Button>
                          <Button size="sm" variant="outline">
                            <Search className="h-3 w-3 mr-1" />
                            Find Papers
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Equations Tab */}
        <TabsContent value="equations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Extracted Equations</span>
                <Button variant="outline" size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  Add to Database
                </Button>
              </CardTitle>
              <CardDescription>
                Mathematical equations identified from this paper
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {extractedEquations.map((eq) => (
                  <div
                    key={eq.id}
                    className={`p-4 border rounded-lg transition-colors ${
                      expandedEquation === eq.id ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                    }`}
                  >
                    <div
                      className="flex items-start justify-between cursor-pointer"
                      onClick={() => setExpandedEquation(expandedEquation === eq.id ? null : eq.id)}
                    >
                      <div className="flex-1">
                        <h4 className="font-medium">{eq.name}</h4>
                        <div className="mt-2 p-3 bg-muted rounded-md font-mono text-sm">
                          {eq.latex}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 ml-4">
                        {eq.pageNumber && (
                          <span className="text-xs text-muted-foreground">
                            Page {eq.pageNumber}
                          </span>
                        )}
                        {expandedEquation === eq.id ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    {expandedEquation === eq.id && (
                      <div className="mt-4 pt-4 border-t space-y-3">
                        <p className="text-sm text-muted-foreground">{eq.context}</p>
                        {eq.variables.length > 0 && (
                          <div>
                            <p className="text-xs font-medium mb-2">Variables</p>
                            <div className="grid grid-cols-2 gap-2">
                              {eq.variables.map((v, i) => (
                                <div key={i} className="flex items-center gap-2 text-sm">
                                  <code className="px-1.5 py-0.5 bg-muted rounded">{v.symbol}</code>
                                  <span className="text-muted-foreground">= {v.meaning}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline">
                            <Copy className="h-3 w-3 mr-1" />
                            Copy LaTeX
                          </Button>
                          <Button size="sm" variant="outline">
                            <FunctionSquare className="h-3 w-3 mr-1" />
                            Add to Database
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Related Equations from Database */}
          {relatedEquations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Related Equations in Database</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {relatedEquations.slice(0, 5).map((eq: Equation) => (
                    <Link
                      key={eq.id}
                      href={`/equations?id=${eq.id}`}
                      className="block p-3 border rounded-lg hover:bg-secondary/30 transition-colors"
                    >
                      <h4 className="font-medium text-sm">{eq.name}</h4>
                      <code className="text-xs text-muted-foreground block mt-1 truncate">
                        {eq.latex}
                      </code>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Relations Tab */}
        <TabsContent value="relations" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Similar Papers */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Link2 className="h-5 w-5" />
                  Similar Papers
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingSimilar ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : similarPapers.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    No similar papers found
                  </p>
                ) : (
                  <div className="space-y-3">
                    {similarPapers.map((item: SimilarPaper, i: number) => (
                      <div
                        key={i}
                        className="p-3 border rounded-lg hover:bg-secondary/30 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm line-clamp-2">{item.paper.title}</h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              {item.paper.authors?.slice(0, 2).join(', ')}
                            </p>
                          </div>
                          <span className={`shrink-0 px-2 py-0.5 rounded text-xs ${
                            item.similarity > 0.8 ? 'bg-green-100 text-green-700' :
                            item.similarity > 0.5 ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {(item.similarity * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Knowledge Graph Nodes */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Network className="h-5 w-5" />
                  Knowledge Graph
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingKnowledge ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : knowledgeNodes.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    No knowledge nodes linked yet
                  </p>
                ) : (
                  <div className="space-y-3">
                    {knowledgeNodes.slice(0, 6).map((node: KnowledgeNode) => (
                      <div
                        key={node.id}
                        className="p-3 border rounded-lg hover:bg-secondary/30 transition-colors flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs px-2 py-0.5 bg-secondary rounded capitalize">
                            {node.type}
                          </span>
                          <span className="text-sm font-medium">{node.label}</span>
                        </div>
                        <Link href="/knowledge">
                          <Button variant="ghost" size="sm">
                            <Network className="h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Hypotheses Tab */}
        <TabsContent value="hypotheses" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Derived Hypotheses</span>
                <Button
                  onClick={() => generateInsightsMutation.mutate()}
                  disabled={generateInsightsMutation.isPending}
                >
                  {generateInsightsMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  Generate Hypotheses
                </Button>
              </CardTitle>
              <CardDescription>
                Scientific hypotheses derived from or related to this paper
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingHypotheses ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : paperHypotheses.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Lightbulb className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium">No hypotheses yet</p>
                  <p className="text-sm mt-1">
                    Use the AI to generate hypotheses from this paper
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {paperHypotheses.map((hyp: Hypothesis) => (
                    <Link
                      key={hyp.id}
                      href={`/hypotheses?id=${hyp.id}`}
                      className="block p-4 border rounded-lg hover:bg-secondary/30 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h4 className="font-medium">{hyp.title}</h4>
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {hyp.statement}
                          </p>
                          <div className="flex items-center gap-3 mt-2">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${
                              hyp.status === 'validated' ? 'bg-green-100 text-green-700' :
                              hyp.status === 'testing' ? 'bg-yellow-100 text-yellow-700' :
                              hyp.status === 'refuted' ? 'bg-red-100 text-red-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {hyp.status}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {(hyp.confidence * 100).toFixed(0)}% confidence
                            </span>
                          </div>
                        </div>
                        <Lightbulb className="h-5 w-5 text-yellow-500 shrink-0 ml-4" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* PDF Viewer Modal */}
      <PdfViewerModal
        isOpen={showPdfViewer}
        onClose={() => setShowPdfViewer(false)}
        url={pdfUrl}
        title={paper.title}
        externalUrl={paper.url || ''}
      />
    </div>
  );
}
