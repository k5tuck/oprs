'use client';

import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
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
  hypotheses,
  research,
  type Hypothesis,
  type HypothesisStatus,
  type HypothesisOrigin,
  type EquationDomain,
  type GeneratedHypothesis,
  type CreateHypothesisData,
  type Project,
} from '@/lib/api';
import { useRightSidebar } from '@/components/right-sidebar';
import { HypothesisSidebarContent } from '@/components/sidebar-content';
import {
  Beaker,
  Brain,
  Plus,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  FlaskConical,
  FileText,
  Target,
  Lightbulb,
  AlertTriangle,
  TrendingUp,
  Filter,
  ArrowRight,
  Save,
  RefreshCw,
  Eye,
  Edit3,
  Copy,
  BookOpen,
  Atom,
  Zap,
  Scale,
  GitBranch,
  BarChart3,
  PieChart,
} from 'lucide-react';

const DOMAINS: { value: EquationDomain; label: string }[] = [
  { value: 'quantum_mechanics', label: 'Quantum Mechanics' },
  { value: 'electromagnetism', label: 'Electromagnetism' },
  { value: 'thermodynamics', label: 'Thermodynamics' },
  { value: 'relativity', label: 'Relativity' },
  { value: 'classical_mechanics', label: 'Classical Mechanics' },
  { value: 'optics', label: 'Optics' },
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'other', label: 'Other' },
];

const STATUS_CONFIG: Record<HypothesisStatus, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  draft: { label: 'Draft', color: 'bg-gray-500/20 text-gray-600', icon: Edit3 },
  proposed: { label: 'Proposed', color: 'bg-blue-500/20 text-blue-600', icon: Lightbulb },
  testing: { label: 'Testing', color: 'bg-yellow-500/20 text-yellow-600', icon: FlaskConical },
  validated: { label: 'Validated', color: 'bg-green-500/20 text-green-600', icon: CheckCircle2 },
  refuted: { label: 'Refuted', color: 'bg-red-500/20 text-red-600', icon: XCircle },
  refined: { label: 'Refined', color: 'bg-purple-500/20 text-purple-600', icon: RefreshCw },
  archived: { label: 'Archived', color: 'bg-gray-400/20 text-gray-500', icon: FileText },
};

const ORIGIN_CONFIG: Record<HypothesisOrigin, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  manual: { label: 'Manual', icon: Edit3 },
  ai_generated: { label: 'AI Generated', icon: Sparkles },
  paper_derived: { label: 'Paper Derived', icon: BookOpen },
  experiment_derived: { label: 'Experiment Derived', icon: FlaskConical },
  synthesis: { label: 'Synthesis', icon: GitBranch },
};

export default function HypothesesPage() {
  const queryClient = useQueryClient();
  const { setContent, open } = useRightSidebar();
  const [activeTab, setActiveTab] = useState('browse');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [selectedHypothesis, setSelectedHypothesis] = useState<Hypothesis | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HypothesisStatus | 'all'>('all');
  const [domainFilter, setDomainFilter] = useState<EquationDomain | 'all'>('all');
  const [originFilter, setOriginFilter] = useState<HypothesisOrigin | 'all'>('all');

  // Theory Generator State
  const [generatorProjectId, setGeneratorProjectId] = useState<string>('');
  const [generatorStyle, setGeneratorStyle] = useState<'conservative' | 'balanced' | 'speculative'>('balanced');
  const [generatorFocusAreas, setGeneratorFocusAreas] = useState('');
  const [generatorDomains, setGeneratorDomains] = useState<EquationDomain[]>([]);
  const [generatorMaxHypotheses, setGeneratorMaxHypotheses] = useState(5);
  const [generatedHypotheses, setGeneratedHypotheses] = useState<GeneratedHypothesis[]>([]);
  const [selectedGenerated, setSelectedGenerated] = useState<Set<number>>(new Set());

  // New Hypothesis Form State
  const [showNewForm, setShowNewForm] = useState(false);
  const [newHypothesis, setNewHypothesis] = useState<Partial<CreateHypothesisData>>({
    title: '',
    statement: '',
    description: '',
    domain: 'quantum_mechanics',
    assumptions: [],
    theoreticalBasis: '',
    tags: [],
    keywords: [],
  });
  const [newAssumption, setNewAssumption] = useState('');
  const [newTag, setNewTag] = useState('');

  // Queries
  const { data: hypothesesData, isLoading: loadingHypotheses, refetch } = useQuery({
    queryKey: ['hypotheses', statusFilter, domainFilter, originFilter, searchQuery],
    queryFn: () => hypotheses.list({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      domain: domainFilter !== 'all' ? domainFilter : undefined,
      origin: originFilter !== 'all' ? originFilter : undefined,
      search: searchQuery || undefined,
    }),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => research.listProjects(),
  });

  const { data: metricsData } = useQuery({
    queryKey: ['hypothesis-metrics'],
    queryFn: () => hypotheses.getMetrics(),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: hypotheses.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hypotheses'] });
      queryClient.invalidateQueries({ queryKey: ['hypothesis-metrics'] });
      setShowNewForm(false);
      setNewHypothesis({
        title: '',
        statement: '',
        description: '',
        domain: 'quantum_mechanics',
        assumptions: [],
        theoreticalBasis: '',
        tags: [],
        keywords: [],
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: hypotheses.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hypotheses'] });
      queryClient.invalidateQueries({ queryKey: ['hypothesis-metrics'] });
      setSelectedHypothesis(null);
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: HypothesisStatus; reason?: string }) =>
      hypotheses.updateStatus(id, status, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hypotheses'] });
      queryClient.invalidateQueries({ queryKey: ['hypothesis-metrics'] });
    },
  });

  const generateMutation = useMutation({
    mutationFn: hypotheses.generate,
    onSuccess: (result) => {
      if (result.data) {
        setGeneratedHypotheses(result.data.hypotheses);
        setSelectedGenerated(new Set());
      }
    },
  });

  const saveGeneratedMutation = useMutation({
    mutationFn: ({ projectId, hypothesis }: { projectId: string; hypothesis: GeneratedHypothesis }) =>
      hypotheses.saveGenerated(projectId, hypothesis),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hypotheses'] });
      queryClient.invalidateQueries({ queryKey: ['hypothesis-metrics'] });
    },
  });

  const hypothesesList = hypothesesData?.data ?? [];
  const projects = projectsData?.data ?? [];
  const metrics = metricsData?.data;

  const toggleExpand = (id: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'text-green-600 bg-green-500';
    if (confidence >= 0.6) return 'text-blue-600 bg-blue-500';
    if (confidence >= 0.4) return 'text-yellow-600 bg-yellow-500';
    if (confidence >= 0.2) return 'text-orange-600 bg-orange-500';
    return 'text-red-600 bg-red-500';
  };

  const handleAddAssumption = () => {
    if (newAssumption.trim()) {
      setNewHypothesis({
        ...newHypothesis,
        assumptions: [...(newHypothesis.assumptions || []), newAssumption.trim()],
      });
      setNewAssumption('');
    }
  };

  const handleRemoveAssumption = (index: number) => {
    setNewHypothesis({
      ...newHypothesis,
      assumptions: (newHypothesis.assumptions || []).filter((_, i) => i !== index),
    });
  };

  const handleAddTag = () => {
    if (newTag.trim()) {
      setNewHypothesis({
        ...newHypothesis,
        tags: [...(newHypothesis.tags || []), newTag.trim()],
      });
      setNewTag('');
    }
  };

  const handleGenerate = () => {
    if (!generatorProjectId) return;
    generateMutation.mutate({
      projectId: generatorProjectId,
      focusAreas: generatorFocusAreas.split(',').map(s => s.trim()).filter(Boolean),
      domains: generatorDomains.length > 0 ? generatorDomains : undefined,
      style: generatorStyle,
      maxHypotheses: generatorMaxHypotheses,
    });
  };

  const handleSaveSelected = async () => {
    if (!generatorProjectId) return;
    for (const idx of selectedGenerated) {
      const hyp = generatedHypotheses[idx];
      if (hyp) {
        await saveGeneratedMutation.mutateAsync({ projectId: generatorProjectId, hypothesis: hyp });
      }
    }
    setSelectedGenerated(new Set());
    setGeneratedHypotheses([]);
    setActiveTab('browse');
  };

  const toggleGeneratedSelection = (idx: number) => {
    const newSelected = new Set(selectedGenerated);
    if (newSelected.has(idx)) {
      newSelected.delete(idx);
    } else {
      newSelected.add(idx);
    }
    setSelectedGenerated(newSelected);
  };

  // Update sidebar content when hypothesis is selected
  useEffect(() => {
    if (selectedHypothesis) {
      setContent(
        <HypothesisSidebarContent
          hypothesis={{
            id: selectedHypothesis.id,
            title: selectedHypothesis.title,
            statement: selectedHypothesis.statement,
            description: selectedHypothesis.description,
            status: selectedHypothesis.status,
            origin: selectedHypothesis.origin,
            domain: selectedHypothesis.domain,
            confidence: selectedHypothesis.confidence,
            assumptions: selectedHypothesis.assumptions,
            predictions: selectedHypothesis.predictions,
            evidence: selectedHypothesis.evidence,
            tags: selectedHypothesis.tags,
            mathematicalFormulation: selectedHypothesis.mathematicalFormulation,
            createdAt: selectedHypothesis.createdAt,
          }}
          onUpdateStatus={(status) => updateStatusMutation.mutate({
            id: selectedHypothesis.id,
            status: status as HypothesisStatus,
          })}
          onDesignExperiment={() => {
            // TODO: implement experiment design
          }}
          onViewDetails={() => {
            // Expand the hypothesis in the list
            const newExpanded = new Set(expandedItems);
            newExpanded.add(selectedHypothesis.id);
            setExpandedItems(newExpanded);
          }}
          onDelete={() => {
            if (confirm('Delete this hypothesis?')) {
              deleteMutation.mutate(selectedHypothesis.id);
            }
          }}
        />
      );
      open();
    }
  }, [selectedHypothesis, expandedItems]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Hypothesis Management</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Create, test, and validate scientific hypotheses with AI assistance
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button size="sm" onClick={() => setShowNewForm(true)}>
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">New Hypothesis</span>
          </Button>
        </div>
      </div>

      {/* Metrics Overview */}
      {metrics && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Brain className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{metrics.total}</p>
                  <p className="text-muted-foreground text-sm">Total Hypotheses</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-green-500/10">
                  <CheckCircle2 className="h-6 w-6 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{metrics.byStatus?.validated || 0}</p>
                  <p className="text-muted-foreground text-sm">Validated</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-yellow-500/10">
                  <FlaskConical className="h-6 w-6 text-yellow-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{metrics.byStatus?.testing || 0}</p>
                  <p className="text-muted-foreground text-sm">In Testing</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-purple-500/10">
                  <Sparkles className="h-6 w-6 text-purple-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{metrics.byOrigin?.ai_generated || 0}</p>
                  <p className="text-muted-foreground text-sm">AI Generated</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <TrendingUp className="h-6 w-6 text-blue-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{((metrics.validationRate || 0) * 100).toFixed(0)}%</p>
                  <p className="text-muted-foreground text-sm">Validation Rate</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="browse" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <Brain className="h-4 w-4" />
            <span className="hidden xs:inline">Browse</span>
          </TabsTrigger>
          <TabsTrigger value="generate" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <Sparkles className="h-4 w-4" />
            <span className="hidden xs:inline">Generator</span>
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden xs:inline">Analytics</span>
          </TabsTrigger>
        </TabsList>

        {/* Browse Tab */}
        <TabsContent value="browse" className="space-y-4">
          {/* Filters */}
          <Card>
            <CardContent className="pt-4">
              <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 sm:items-center">
                <div className="flex-1 min-w-0 sm:min-w-[200px]">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search hypotheses..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
                <select
                  className="h-10 rounded-md border px-3 text-sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as HypothesisStatus | 'all')}
                >
                  <option value="all">All Statuses</option>
                  {Object.entries(STATUS_CONFIG).map(([key, { label }]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
                <select
                  className="h-10 rounded-md border px-3 text-sm"
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value as EquationDomain | 'all')}
                >
                  <option value="all">All Domains</option>
                  {DOMAINS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                <select
                  className="h-10 rounded-md border px-3 text-sm"
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value as HypothesisOrigin | 'all')}
                >
                  <option value="all">All Origins</option>
                  {Object.entries(ORIGIN_CONFIG).map(([key, { label }]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {/* New Hypothesis Form */}
          {showNewForm && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  New Hypothesis
                </CardTitle>
                <CardDescription>
                  Create a new scientific hypothesis with testable predictions
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="text-sm font-medium">Title</label>
                    <Input
                      placeholder="Concise hypothesis title"
                      value={newHypothesis.title}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, title: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Statement (Falsifiable claim)</label>
                    <textarea
                      className="w-full mt-1 min-h-[80px] rounded-md border px-3 py-2 text-sm"
                      placeholder="A clear, falsifiable statement that can be tested..."
                      value={newHypothesis.statement}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, statement: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Description</label>
                    <textarea
                      className="w-full mt-1 min-h-[100px] rounded-md border px-3 py-2 text-sm"
                      placeholder="Detailed explanation of the hypothesis, its context, and significance..."
                      value={newHypothesis.description}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Domain</label>
                    <select
                      className="w-full mt-1 h-10 rounded-md border px-3"
                      value={newHypothesis.domain}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, domain: e.target.value as EquationDomain })}
                    >
                      {DOMAINS.map(({ value, label }) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Initial Confidence</label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="range"
                        className="flex-1"
                        min="0"
                        max="1"
                        step="0.05"
                        value={newHypothesis.confidence || 0.5}
                        onChange={(e) => setNewHypothesis({ ...newHypothesis, confidence: parseFloat(e.target.value) })}
                      />
                      <span className="text-sm font-medium w-12">
                        {((newHypothesis.confidence || 0.5) * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Theoretical Basis</label>
                    <textarea
                      className="w-full mt-1 min-h-[80px] rounded-md border px-3 py-2 text-sm"
                      placeholder="The theoretical foundation supporting this hypothesis..."
                      value={newHypothesis.theoreticalBasis}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, theoreticalBasis: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Mathematical Formulation (LaTeX)</label>
                    <textarea
                      className="w-full mt-1 min-h-[60px] rounded-md border px-3 py-2 text-sm font-mono"
                      placeholder="E = mc^2 or other LaTeX equations..."
                      value={newHypothesis.mathematicalFormulation || ''}
                      onChange={(e) => setNewHypothesis({ ...newHypothesis, mathematicalFormulation: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Assumptions</label>
                    <div className="flex gap-2 mt-1">
                      <Input
                        placeholder="Add an assumption..."
                        value={newAssumption}
                        onChange={(e) => setNewAssumption(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddAssumption())}
                      />
                      <Button type="button" variant="outline" onClick={handleAddAssumption}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                    {(newHypothesis.assumptions || []).length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {newHypothesis.assumptions?.map((assumption, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-sm"
                          >
                            {assumption}
                            <button
                              type="button"
                              onClick={() => handleRemoveAssumption(idx)}
                              className="hover:text-destructive"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Tags</label>
                    <div className="flex gap-2 mt-1">
                      <Input
                        placeholder="Add a tag..."
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
                      />
                      <Button type="button" variant="outline" onClick={handleAddTag}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                    {(newHypothesis.tags || []).length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {newHypothesis.tags?.map((tag, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-full text-xs"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => setNewHypothesis({
                                ...newHypothesis,
                                tags: newHypothesis.tags?.filter((_, i) => i !== idx),
                              })}
                              className="hover:text-destructive"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 pt-4">
                  <Button
                    onClick={() => {
                      if (newHypothesis.title && newHypothesis.statement && newHypothesis.description && newHypothesis.domain) {
                        createMutation.mutate({
                          ...newHypothesis as CreateHypothesisData,
                          origin: 'manual',
                        });
                      }
                    }}
                    disabled={createMutation.isPending || !newHypothesis.title || !newHypothesis.statement}
                  >
                    {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Hypothesis
                  </Button>
                  <Button variant="outline" onClick={() => setShowNewForm(false)}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Hypotheses List */}
          <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
            <div className="flex-1 min-w-0">
              {loadingHypotheses ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : hypothesesList.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center text-muted-foreground">
                    <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium">No hypotheses found</p>
                    <p className="text-sm mt-1">Create a new hypothesis or use the Theory Generator</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {hypothesesList.map((hyp) => {
                    const StatusIcon = STATUS_CONFIG[hyp.status].icon;
                    const OriginIcon = ORIGIN_CONFIG[hyp.origin].icon;
                    const isExpanded = expandedItems.has(hyp.id);
                    const isSelected = selectedHypothesis?.id === hyp.id;

                    return (
                      <Card
                        key={hyp.id}
                        className={`hover:bg-secondary/50 transition-colors cursor-pointer ${isSelected ? 'ring-2 ring-primary' : ''}`}
                        onClick={() => setSelectedHypothesis(hyp)}
                      >
                        <CardContent className="pt-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-medium">{hyp.title}</h4>
                                <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 ${STATUS_CONFIG[hyp.status].color}`}>
                                  <StatusIcon className="h-3 w-3" />
                                  {STATUS_CONFIG[hyp.status].label}
                                </span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-secondary flex items-center gap-1">
                                  <OriginIcon className="h-3 w-3" />
                                  {ORIGIN_CONFIG[hyp.origin].label}
                                </span>
                              </div>
                              <p className={`text-sm text-muted-foreground mt-1 ${isExpanded ? '' : 'line-clamp-2'}`}>
                                {hyp.statement}
                              </p>
                              {isExpanded && (
                                <div className="mt-3 space-y-3">
                                  <div>
                                    <p className="text-xs text-muted-foreground">Description</p>
                                    <p className="text-sm">{hyp.description}</p>
                                  </div>
                                  {hyp.assumptions.length > 0 && (
                                    <div>
                                      <p className="text-xs text-muted-foreground">Assumptions</p>
                                      <ul className="text-sm list-disc ml-4">
                                        {hyp.assumptions.map((a, i) => (
                                          <li key={i}>{a}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {hyp.predictions.length > 0 && (
                                    <div>
                                      <p className="text-xs text-muted-foreground">Predictions ({hyp.predictions.length})</p>
                                      <div className="space-y-1 mt-1">
                                        {hyp.predictions.slice(0, 3).map((p) => (
                                          <div key={p.id} className="flex items-center gap-2 text-sm">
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
                                    </div>
                                  )}
                                  {hyp.mathematicalFormulation && (
                                    <div>
                                      <p className="text-xs text-muted-foreground">Mathematical Formulation</p>
                                      <code className="text-sm font-mono bg-muted px-2 py-1 rounded block mt-1">
                                        {hyp.mathematicalFormulation}
                                      </code>
                                    </div>
                                  )}
                                </div>
                              )}
                              <div className="flex items-center gap-4 mt-2">
                                <div className="flex items-center gap-1">
                                  <div className={`w-16 h-1.5 rounded-full bg-secondary overflow-hidden`}>
                                    <div
                                      className={`h-full ${getConfidenceColor(hyp.confidence)}`}
                                      style={{ width: `${hyp.confidence * 100}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    {(hyp.confidence * 100).toFixed(0)}%
                                  </span>
                                </div>
                                <span className="text-xs text-muted-foreground capitalize">
                                  {hyp.domain.replace('_', ' ')}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(hyp.createdAt), 'MMM d, yyyy')}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 ml-4">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpand(hyp.id);
                                }}
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Details Panel */}
            {selectedHypothesis && (
              <div className="w-full lg:w-80 shrink-0">
                <Card className="sticky top-20">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Hypothesis Details</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-xs text-muted-foreground">ID</p>
                      <p className="font-mono text-xs truncate">{selectedHypothesis.id}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Status</p>
                      <div className="flex items-center gap-2 mt-1">
                        {(Object.keys(STATUS_CONFIG) as HypothesisStatus[])
                          .filter(s => s !== 'archived')
                          .slice(0, 4)
                          .map((status) => (
                            <button
                              key={status}
                              onClick={() => updateStatusMutation.mutate({
                                id: selectedHypothesis.id,
                                status,
                              })}
                              className={`px-2 py-0.5 rounded text-xs ${
                                selectedHypothesis.status === status
                                  ? STATUS_CONFIG[status].color
                                  : 'bg-secondary hover:bg-secondary/80'
                              }`}
                            >
                              {STATUS_CONFIG[status].label}
                            </button>
                          ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Confidence</p>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-2 rounded-full bg-secondary overflow-hidden">
                          <div
                            className={`h-full ${getConfidenceColor(selectedHypothesis.confidence)}`}
                            style={{ width: `${selectedHypothesis.confidence * 100}%` }}
                          />
                        </div>
                        <span className="text-sm font-medium">
                          {(selectedHypothesis.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Evidence</p>
                      <div className="flex gap-2 mt-1">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-600">
                          {selectedHypothesis.evidence.filter(e => e.type === 'supporting').length} supporting
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-600">
                          {selectedHypothesis.evidence.filter(e => e.type === 'contradicting').length} contradicting
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Predictions</p>
                      <div className="text-sm mt-1">
                        <span className="font-medium">{selectedHypothesis.predictions.length}</span> total
                        {selectedHypothesis.predictions.some(p => p.status === 'untested') && (
                          <span className="text-muted-foreground">
                            {' '}({selectedHypothesis.predictions.filter(p => p.status === 'untested').length} untested)
                          </span>
                        )}
                      </div>
                    </div>
                    {selectedHypothesis.tags.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground">Tags</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {selectedHypothesis.tags.map((tag, i) => (
                            <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-col gap-2 pt-2">
                      <Button variant="default" size="sm" className="w-full">
                        <Eye className="h-4 w-4 mr-1" />
                        View Full Details
                      </Button>
                      <Button variant="outline" size="sm" className="w-full">
                        <FlaskConical className="h-4 w-4 mr-1" />
                        Design Experiment
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => deleteMutation.mutate(selectedHypothesis.id)}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Theory Generator Tab */}
        <TabsContent value="generate" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* Generator Configuration */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-purple-500" />
                  AI Theory Generator
                </CardTitle>
                <CardDescription>
                  Generate novel scientific hypotheses from your research papers using AI
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Project</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3"
                    value={generatorProjectId}
                    onChange={(e) => setGeneratorProjectId(e.target.value)}
                  >
                    <option value="">Select a project...</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name || p.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Generation Style</label>
                  <div className="flex gap-2 mt-1">
                    {(['conservative', 'balanced', 'speculative'] as const).map((style) => (
                      <button
                        key={style}
                        onClick={() => setGeneratorStyle(style)}
                        className={`flex-1 px-3 py-2 rounded-md text-sm capitalize ${
                          generatorStyle === style
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary hover:bg-secondary/80'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {generatorStyle === 'conservative' && 'Focus on well-supported, incremental hypotheses'}
                    {generatorStyle === 'balanced' && 'Mix of grounded and exploratory hypotheses'}
                    {generatorStyle === 'speculative' && 'Generate bold, novel hypotheses pushing boundaries'}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium">Focus Areas (optional)</label>
                  <Input
                    placeholder="e.g., Casimir effect, vacuum energy, quantum fluctuations"
                    value={generatorFocusAreas}
                    onChange={(e) => setGeneratorFocusAreas(e.target.value)}
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Comma-separated topics to focus on</p>
                </div>
                <div>
                  <label className="text-sm font-medium">Domains</label>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {DOMAINS.map(({ value, label }) => (
                      <button
                        key={value}
                        onClick={() => {
                          if (generatorDomains.includes(value)) {
                            setGeneratorDomains(generatorDomains.filter(d => d !== value));
                          } else {
                            setGeneratorDomains([...generatorDomains, value]);
                          }
                        }}
                        className={`px-2 py-1 rounded text-xs ${
                          generatorDomains.includes(value)
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary hover:bg-secondary/80'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">Max Hypotheses: {generatorMaxHypotheses}</label>
                  <input
                    type="range"
                    className="w-full mt-1"
                    min="1"
                    max="10"
                    value={generatorMaxHypotheses}
                    onChange={(e) => setGeneratorMaxHypotheses(parseInt(e.target.value))}
                  />
                </div>
                <Button
                  className="w-full"
                  onClick={handleGenerate}
                  disabled={!generatorProjectId || generateMutation.isPending}
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4" />
                      Generate Hypotheses
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Generated Results */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-yellow-500" />
                    Generated Hypotheses
                  </span>
                  {generatedHypotheses.length > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      {selectedGenerated.size} selected
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {generatedHypotheses.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No hypotheses generated yet</p>
                    <p className="text-sm mt-1">Configure and run the generator</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {generatedHypotheses.map((hyp, idx) => (
                      <Card
                        key={idx}
                        className={`cursor-pointer transition-all ${
                          selectedGenerated.has(idx) ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-secondary/50'
                        }`}
                        onClick={() => toggleGeneratedSelection(idx)}
                      >
                        <CardContent className="pt-4">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={selectedGenerated.has(idx)}
                              onChange={() => toggleGeneratedSelection(idx)}
                              className="mt-1"
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div className="flex-1">
                              <h4 className="font-medium">{hyp.title}</h4>
                              <p className="text-sm text-muted-foreground mt-1">
                                {hyp.statement}
                              </p>
                              <div className="flex items-center gap-3 mt-2">
                                <div className="flex items-center gap-1">
                                  <div className="w-12 h-1.5 rounded-full bg-secondary overflow-hidden">
                                    <div
                                      className={`h-full ${getConfidenceColor(hyp.confidence)}`}
                                      style={{ width: `${hyp.confidence * 100}%` }}
                                    />
                                  </div>
                                  <span className="text-xs">{(hyp.confidence * 100).toFixed(0)}%</span>
                                </div>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-secondary capitalize">
                                  {hyp.domain.replace('_', ' ')}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {hyp.predictions.length} predictions
                                </span>
                              </div>
                              {hyp.reasoning && (
                                <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                                  <span className="font-medium">Reasoning:</span> {hyp.reasoning}
                                </p>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    {selectedGenerated.size > 0 && (
                      <Button
                        className="w-full"
                        onClick={handleSaveSelected}
                        disabled={saveGeneratedMutation.isPending}
                      >
                        {saveGeneratedMutation.isPending ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="mr-2 h-4 w-4" />
                        )}
                        Save {selectedGenerated.size} Selected
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChart className="h-5 w-5" />
                  Status Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                {metrics?.byStatus ? (
                  <div className="space-y-3">
                    {(Object.entries(metrics.byStatus) as [HypothesisStatus, number][]).map(([status, count]) => {
                      const config = STATUS_CONFIG[status];
                      const percentage = metrics.total > 0 ? (count / metrics.total) * 100 : 0;
                      return (
                        <div key={status} className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full ${config.color.split(' ')[0]}`} />
                          <span className="text-sm flex-1">{config.label}</span>
                          <span className="text-sm font-medium">{count}</span>
                          <div className="w-24 h-2 rounded-full bg-secondary overflow-hidden">
                            <div
                              className={`h-full ${config.color.split(' ')[0]}`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-10">
                            {percentage.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Domain Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Atom className="h-5 w-5" />
                  Domain Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                {metrics?.byDomain && Object.keys(metrics.byDomain).length > 0 ? (
                  <div className="space-y-3">
                    {Object.entries(metrics.byDomain).map(([domain, count]) => {
                      const percentage = metrics.total > 0 ? (count / metrics.total) * 100 : 0;
                      return (
                        <div key={domain} className="flex items-center gap-3">
                          <span className="text-sm flex-1 capitalize">{domain.replace('_', ' ')}</span>
                          <span className="text-sm font-medium">{count}</span>
                          <div className="w-24 h-2 rounded-full bg-secondary overflow-hidden">
                            <div
                              className="h-full bg-primary"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-10">
                            {percentage.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Origin Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GitBranch className="h-5 w-5" />
                  Origin Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                {metrics?.byOrigin ? (
                  <div className="space-y-3">
                    {(Object.entries(metrics.byOrigin) as [HypothesisOrigin, number][]).map(([origin, count]) => {
                      const config = ORIGIN_CONFIG[origin];
                      const OriginIcon = config.icon;
                      const percentage = metrics.total > 0 ? (count / metrics.total) * 100 : 0;
                      return (
                        <div key={origin} className="flex items-center gap-3">
                          <OriginIcon className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm flex-1">{config.label}</span>
                          <span className="text-sm font-medium">{count}</span>
                          <div className="w-24 h-2 rounded-full bg-secondary overflow-hidden">
                            <div
                              className="h-full bg-purple-500"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-10">
                            {percentage.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {metrics?.recentActivity && metrics.recentActivity.length > 0 ? (
                  <div className="space-y-3">
                    {metrics.recentActivity.slice(0, 8).map((activity, idx) => (
                      <div key={idx} className="flex items-center gap-3 text-sm">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        <span className="flex-1 truncate">{activity.title}</span>
                        <span className="text-xs text-muted-foreground capitalize">
                          {activity.action}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(activity.timestamp), 'MMM d')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No recent activity
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
