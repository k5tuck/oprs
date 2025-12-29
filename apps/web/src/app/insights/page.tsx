'use client';

import { useState } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { insights, Contradiction, OntologicalCandidate, ResearchUnknown } from '@/lib/api';
import {
  AlertTriangle,
  Lightbulb,
  HelpCircle,
  Plus,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function InsightsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('contradictions');
  const [showNewContradiction, setShowNewContradiction] = useState(false);
  const [showNewCandidate, setShowNewCandidate] = useState(false);
  const [showNewUnknown, setShowNewUnknown] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  // Query data
  const { data: contradictionsData, isLoading: loadingContradictions } = useQuery({
    queryKey: ['contradictions'],
    queryFn: () => insights.listContradictions(),
  });

  const { data: candidatesData, isLoading: loadingCandidates } = useQuery({
    queryKey: ['candidates'],
    queryFn: () => insights.listCandidates(),
  });

  const { data: unknownsData, isLoading: loadingUnknowns } = useQuery({
    queryKey: ['unknowns'],
    queryFn: () => insights.listUnknowns(),
  });

  // Form state
  const [newContradiction, setNewContradiction] = useState<{
    title: string;
    description: string;
    severity: 'high' | 'medium' | 'low';
    type: 'experimental' | 'theoretical' | 'methodological';
    potentialResolutions: string;
    relatedConcepts: string;
  }>({
    title: '',
    description: '',
    severity: 'medium',
    type: 'theoretical',
    potentialResolutions: '',
    relatedConcepts: '',
  });

  const [newCandidate, setNewCandidate] = useState<{
    name: string;
    description: string;
    category: 'entity' | 'process' | 'property' | 'relationship';
    confidence: number;
    implications: string;
    experimentalTests: string;
  }>({
    name: '',
    description: '',
    category: 'entity',
    confidence: 0.5,
    implications: '',
    experimentalTests: '',
  });

  const [newUnknown, setNewUnknown] = useState<{
    question: string;
    context: string;
    level: 'fundamental' | 'derived' | 'peripheral';
    potentialApproaches: string;
    relatedConcepts: string;
  }>({
    question: '',
    context: '',
    level: 'derived',
    potentialApproaches: '',
    relatedConcepts: '',
  });

  // Mutations
  const createContradictionMutation = useMutation({
    mutationFn: insights.createContradiction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contradictions'] });
      setShowNewContradiction(false);
      setNewContradiction({
        title: '',
        description: '',
        severity: 'medium',
        type: 'theoretical',
        potentialResolutions: '',
        relatedConcepts: '',
      });
    },
  });

  const createCandidateMutation = useMutation({
    mutationFn: insights.createCandidate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
      setShowNewCandidate(false);
      setNewCandidate({
        name: '',
        description: '',
        category: 'entity',
        confidence: 0.5,
        implications: '',
        experimentalTests: '',
      });
    },
  });

  const createUnknownMutation = useMutation({
    mutationFn: insights.createUnknown,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unknowns'] });
      setShowNewUnknown(false);
      setNewUnknown({
        question: '',
        context: '',
        level: 'derived',
        potentialApproaches: '',
        relatedConcepts: '',
      });
    },
  });

  const deleteContradictionMutation = useMutation({
    mutationFn: insights.deleteContradiction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contradictions'] });
    },
  });

  const updateContradictionMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Contradiction> }) =>
      insights.updateContradiction(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contradictions'] });
    },
  });

  const updateCandidateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<OntologicalCandidate> }) =>
      insights.updateCandidate(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
    },
  });

  const updateUnknownMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ResearchUnknown> }) =>
      insights.updateUnknown(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unknowns'] });
    },
  });

  const toggleExpand = (id: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const contradictions = contradictionsData?.data ?? [];
  const candidates = candidatesData?.data ?? [];
  const unknowns = unknownsData?.data ?? [];

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'bg-red-500/20 text-red-600 dark:text-red-400';
      case 'medium':
        return 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400';
      case 'low':
        return 'bg-green-500/20 text-green-600 dark:text-green-400';
      default:
        return 'bg-gray-500/20 text-gray-600';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'bg-blue-500/20 text-blue-600 dark:text-blue-400';
      case 'investigating':
        return 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400';
      case 'resolved':
      case 'accepted':
        return 'bg-green-500/20 text-green-600 dark:text-green-400';
      case 'dismissed':
      case 'rejected':
        return 'bg-gray-500/20 text-gray-600';
      default:
        return 'bg-gray-500/20 text-gray-600';
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Research Insights</h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Track contradictions, ontological candidates, and research unknowns
        </p>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <AlertTriangle className="h-8 w-8 text-yellow-500" />
              <div>
                <p className="text-2xl font-bold">{contradictions.length}</p>
                <p className="text-muted-foreground text-sm">Contradictions</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <Lightbulb className="h-8 w-8 text-blue-500" />
              <div>
                <p className="text-2xl font-bold">{candidates.length}</p>
                <p className="text-muted-foreground text-sm">Ontological Candidates</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <HelpCircle className="h-8 w-8 text-purple-500" />
              <div>
                <p className="text-2xl font-bold">{unknowns.length}</p>
                <p className="text-muted-foreground text-sm">Research Unknowns</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="contradictions" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <AlertTriangle className="h-4 w-4" />
            <span className="hidden xs:inline">Contradictions</span>
          </TabsTrigger>
          <TabsTrigger value="candidates" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <Lightbulb className="h-4 w-4" />
            <span className="hidden xs:inline">Candidates</span>
          </TabsTrigger>
          <TabsTrigger value="unknowns" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <HelpCircle className="h-4 w-4" />
            <span className="hidden xs:inline">Unknowns</span>
          </TabsTrigger>
        </TabsList>

        {/* Contradictions Tab */}
        <TabsContent value="contradictions" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-muted-foreground">
              Research conflicts and experimental discrepancies
            </p>
            <Button onClick={() => setShowNewContradiction(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add Contradiction
            </Button>
          </div>

          {showNewContradiction && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle>New Contradiction</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder="Title"
                  value={newContradiction.title}
                  onChange={(e) =>
                    setNewContradiction({ ...newContradiction, title: e.target.value })
                  }
                />
                <textarea
                  className="w-full min-h-[100px] rounded-md border px-3 py-2 text-sm"
                  placeholder="Description"
                  value={newContradiction.description}
                  onChange={(e) =>
                    setNewContradiction({ ...newContradiction, description: e.target.value })
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="text-sm font-medium">Severity</label>
                    <select
                      className="w-full mt-1 h-10 rounded-md border px-3"
                      value={newContradiction.severity}
                      onChange={(e) =>
                        setNewContradiction({
                          ...newContradiction,
                          severity: e.target.value as 'high' | 'medium' | 'low',
                        })
                      }
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Type</label>
                    <select
                      className="w-full mt-1 h-10 rounded-md border px-3"
                      value={newContradiction.type}
                      onChange={(e) =>
                        setNewContradiction({
                          ...newContradiction,
                          type: e.target.value as 'experimental' | 'theoretical' | 'methodological',
                        })
                      }
                    >
                      <option value="experimental">Experimental</option>
                      <option value="theoretical">Theoretical</option>
                      <option value="methodological">Methodological</option>
                    </select>
                  </div>
                </div>
                <Input
                  placeholder="Potential resolutions (comma-separated)"
                  value={newContradiction.potentialResolutions}
                  onChange={(e) =>
                    setNewContradiction({ ...newContradiction, potentialResolutions: e.target.value })
                  }
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      createContradictionMutation.mutate({
                        title: newContradiction.title,
                        description: newContradiction.description,
                        severity: newContradiction.severity,
                        type: newContradiction.type,
                        potentialResolutions: newContradiction.potentialResolutions
                          .split(',')
                          .map((r) => r.trim())
                          .filter(Boolean),
                        relatedConcepts: newContradiction.relatedConcepts
                          .split(',')
                          .map((c) => c.trim())
                          .filter(Boolean),
                      });
                    }}
                    disabled={createContradictionMutation.isPending}
                  >
                    {createContradictionMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Create
                  </Button>
                  <Button variant="outline" onClick={() => setShowNewContradiction(false)}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {loadingContradictions ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : contradictions.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No contradictions recorded yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {contradictions.map((item) => (
                <Card key={item.id} className="hover:bg-secondary/50 transition-colors">
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{item.title}</h4>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${getSeverityColor(item.severity)}`}>
                            {item.severity}
                          </span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className={`text-sm text-muted-foreground mt-1 ${expandedItems.has(item.id) ? '' : 'line-clamp-2'}`}>
                          {item.description}
                        </p>
                        {expandedItems.has(item.id) && item.potentialResolutions?.length > 0 && (
                          <div className="mt-3">
                            <p className="text-sm font-medium">Potential Resolutions:</p>
                            <ul className="text-sm text-muted-foreground list-disc ml-4">
                              {item.potentialResolutions.map((res, idx) => (
                                <li key={idx}>{res}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 ml-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleExpand(item.id)}
                        >
                          {expandedItems.has(item.id) ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                        {item.status === 'open' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateContradictionMutation.mutate({
                                id: item.id,
                                data: { status: 'investigating' },
                              })
                            }
                          >
                            <Clock className="h-4 w-4" />
                          </Button>
                        )}
                        {item.status === 'investigating' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateContradictionMutation.mutate({
                                id: item.id,
                                data: { status: 'resolved' },
                              })
                            }
                          >
                            <CheckCircle className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => deleteContradictionMutation.mutate(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Candidates Tab */}
        <TabsContent value="candidates" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-muted-foreground">
              Proposed ontological entities and concepts
            </p>
            <Button onClick={() => setShowNewCandidate(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add Candidate
            </Button>
          </div>

          {showNewCandidate && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle>New Ontological Candidate</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder="Name"
                  value={newCandidate.name}
                  onChange={(e) =>
                    setNewCandidate({ ...newCandidate, name: e.target.value })
                  }
                />
                <textarea
                  className="w-full min-h-[100px] rounded-md border px-3 py-2 text-sm"
                  placeholder="Description"
                  value={newCandidate.description}
                  onChange={(e) =>
                    setNewCandidate({ ...newCandidate, description: e.target.value })
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="text-sm font-medium">Category</label>
                    <select
                      className="w-full mt-1 h-10 rounded-md border px-3"
                      value={newCandidate.category}
                      onChange={(e) =>
                        setNewCandidate({
                          ...newCandidate,
                          category: e.target.value as 'entity' | 'process' | 'property' | 'relationship',
                        })
                      }
                    >
                      <option value="entity">Entity</option>
                      <option value="process">Process</option>
                      <option value="property">Property</option>
                      <option value="relationship">Relationship</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Confidence: {(newCandidate.confidence * 100).toFixed(0)}%</label>
                    <input
                      type="range"
                      className="w-full mt-3"
                      min="0"
                      max="1"
                      step="0.05"
                      value={newCandidate.confidence}
                      onChange={(e) =>
                        setNewCandidate({ ...newCandidate, confidence: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <Input
                  placeholder="Implications (comma-separated)"
                  value={newCandidate.implications}
                  onChange={(e) =>
                    setNewCandidate({ ...newCandidate, implications: e.target.value })
                  }
                />
                <Input
                  placeholder="Experimental tests (comma-separated)"
                  value={newCandidate.experimentalTests}
                  onChange={(e) =>
                    setNewCandidate({ ...newCandidate, experimentalTests: e.target.value })
                  }
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      createCandidateMutation.mutate({
                        name: newCandidate.name,
                        description: newCandidate.description,
                        category: newCandidate.category,
                        confidence: newCandidate.confidence,
                        implications: newCandidate.implications
                          .split(',')
                          .map((i) => i.trim())
                          .filter(Boolean),
                        experimentalTests: newCandidate.experimentalTests
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      });
                    }}
                    disabled={createCandidateMutation.isPending}
                  >
                    {createCandidateMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Create
                  </Button>
                  <Button variant="outline" onClick={() => setShowNewCandidate(false)}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {loadingCandidates ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : candidates.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <Lightbulb className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No ontological candidates proposed yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2">
              {candidates.map((item) => (
                <Card key={item.id}>
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{item.name}</h4>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-600">
                            {item.category}
                          </span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                          {item.description}
                        </p>
                        <div className="mt-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">Confidence:</span>
                            <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary"
                                style={{ width: `${item.confidence * 100}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium">{(item.confidence * 100).toFixed(0)}%</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 ml-4">
                        {item.status === 'proposed' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateCandidateMutation.mutate({
                                id: item.id,
                                data: { status: 'under_review' },
                              })
                            }
                          >
                            <Clock className="h-4 w-4" />
                          </Button>
                        )}
                        {item.status === 'under_review' && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateCandidateMutation.mutate({
                                  id: item.id,
                                  data: { status: 'accepted' },
                                })
                              }
                            >
                              <CheckCircle className="h-4 w-4 text-green-500" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateCandidateMutation.mutate({
                                  id: item.id,
                                  data: { status: 'rejected' },
                                })
                              }
                            >
                              <XCircle className="h-4 w-4 text-red-500" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Unknowns Tab */}
        <TabsContent value="unknowns" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-muted-foreground">
              Open research questions and knowledge gaps
            </p>
            <Button onClick={() => setShowNewUnknown(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add Unknown
            </Button>
          </div>

          {showNewUnknown && (
            <Card className="border-primary">
              <CardHeader>
                <CardTitle>New Research Unknown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder="Question"
                  value={newUnknown.question}
                  onChange={(e) =>
                    setNewUnknown({ ...newUnknown, question: e.target.value })
                  }
                />
                <textarea
                  className="w-full min-h-[100px] rounded-md border px-3 py-2 text-sm"
                  placeholder="Context"
                  value={newUnknown.context}
                  onChange={(e) =>
                    setNewUnknown({ ...newUnknown, context: e.target.value })
                  }
                />
                <div>
                  <label className="text-sm font-medium">Level</label>
                  <select
                    className="w-full mt-1 h-10 rounded-md border px-3"
                    value={newUnknown.level}
                    onChange={(e) =>
                      setNewUnknown({
                        ...newUnknown,
                        level: e.target.value as 'fundamental' | 'derived' | 'peripheral',
                      })
                    }
                  >
                    <option value="fundamental">Fundamental</option>
                    <option value="derived">Derived</option>
                    <option value="peripheral">Peripheral</option>
                  </select>
                </div>
                <Input
                  placeholder="Potential approaches (comma-separated)"
                  value={newUnknown.potentialApproaches}
                  onChange={(e) =>
                    setNewUnknown({ ...newUnknown, potentialApproaches: e.target.value })
                  }
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      createUnknownMutation.mutate({
                        question: newUnknown.question,
                        context: newUnknown.context,
                        level: newUnknown.level,
                        potentialApproaches: newUnknown.potentialApproaches
                          .split(',')
                          .map((a) => a.trim())
                          .filter(Boolean),
                        relatedConcepts: newUnknown.relatedConcepts
                          .split(',')
                          .map((c) => c.trim())
                          .filter(Boolean),
                      });
                    }}
                    disabled={createUnknownMutation.isPending}
                  >
                    {createUnknownMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Create
                  </Button>
                  <Button variant="outline" onClick={() => setShowNewUnknown(false)}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {loadingUnknowns ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : unknowns.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <HelpCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No research unknowns recorded yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {unknowns.map((item) => (
                <Card key={item.id}>
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{item.question}</h4>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            item.level === 'fundamental'
                              ? 'bg-red-500/20 text-red-600'
                              : item.level === 'derived'
                              ? 'bg-yellow-500/20 text-yellow-600'
                              : 'bg-gray-500/20 text-gray-600'
                          }`}>
                            {item.level}
                          </span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {item.context}
                        </p>
                        {item.potentialApproaches?.length > 0 && (
                          <div className="mt-2">
                            <span className="text-xs text-muted-foreground">Approaches: </span>
                            {item.potentialApproaches.map((approach, idx) => (
                              <span key={idx} className="text-xs bg-secondary px-2 py-0.5 rounded-full mr-1">
                                {approach}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 ml-4">
                        {item.status === 'open' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateUnknownMutation.mutate({
                                id: item.id,
                                data: { status: 'investigating' },
                              })
                            }
                          >
                            <Clock className="h-4 w-4" />
                          </Button>
                        )}
                        {item.status === 'investigating' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateUnknownMutation.mutate({
                                id: item.id,
                                data: { status: 'resolved' },
                              })
                            }
                          >
                            <CheckCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
