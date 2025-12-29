'use client';

import { useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BookOpen,
  Beaker,
  Lightbulb,
  GitCompare,
  Search,
  FileText,
  Brain,
  TrendingUp,
  Database,
  AlertTriangle,
  BarChart3,
  Layers,
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Play,
  Eye,
  MessageSquare,
} from 'lucide-react';

// Workflow step component
function WorkflowStep({
  number,
  title,
  description,
  icon: Icon,
  tools,
  isLast = false,
}: {
  number: number;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tools: string[];
  isLast?: boolean;
}) {
  return (
    <div className="relative">
      <div className="flex gap-4">
        {/* Number and connector line */}
        <div className="flex flex-col items-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
            {number}
          </div>
          {!isLast && (
            <div className="w-0.5 h-full min-h-[60px] bg-border mt-2" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 pb-8">
          <div className="flex items-center gap-2 mb-2">
            <Icon className="h-5 w-5 text-primary" />
            <h4 className="font-semibold text-lg">{title}</h4>
          </div>
          <p className="text-muted-foreground mb-3">{description}</p>
          <div className="flex flex-wrap gap-2">
            {tools.map((tool) => (
              <span
                key={tool}
                className="px-2 py-1 bg-secondary text-secondary-foreground rounded-md text-xs font-mono"
              >
                {tool}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Visual workflow diagram component
function WorkflowDiagram() {
  return (
    <div className="relative p-6 bg-muted/30 rounded-lg overflow-x-auto">
      <div className="min-w-[800px]">
        {/* Row 1: Research Phase */}
        <div className="flex items-center justify-center gap-4 mb-8">
          <DiagramBox icon={Search} label="Search Papers" color="blue" />
          <ArrowRight className="h-6 w-6 text-muted-foreground" />
          <DiagramBox icon={FileText} label="Import Papers" color="blue" />
          <ArrowRight className="h-6 w-6 text-muted-foreground" />
          <DiagramBox icon={Lightbulb} label="Generate Hypothesis" color="yellow" />
        </div>

        {/* Arrow down */}
        <div className="flex justify-center mb-8">
          <ArrowDown className="h-8 w-8 text-muted-foreground" />
        </div>

        {/* Row 2: Experimentation Phase */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="border-2 border-dashed border-primary/30 rounded-lg p-4">
            <p className="text-xs text-muted-foreground text-center mb-3">Run Simulations</p>
            <div className="flex gap-2">
              <DiagramBox icon={Beaker} label="Sim 1" color="green" size="sm" />
              <DiagramBox icon={Beaker} label="Sim 2" color="green" size="sm" />
              <DiagramBox icon={Beaker} label="Sim 3" color="green" size="sm" />
              <DiagramBox icon={Beaker} label="..." color="green" size="sm" />
            </div>
          </div>
        </div>

        {/* Arrow down */}
        <div className="flex justify-center mb-8">
          <ArrowDown className="h-8 w-8 text-muted-foreground" />
        </div>

        {/* Row 3: Analysis Phase */}
        <div className="flex items-center justify-center gap-4 mb-8">
          <DiagramBox icon={GitCompare} label="Compare Results" color="purple" />
          <ArrowRight className="h-6 w-6 text-muted-foreground" />
          <DiagramBox icon={Eye} label="Visualize" color="purple" />
          <ArrowRight className="h-6 w-6 text-muted-foreground" />
          <DiagramBox icon={CheckCircle2} label="Add Evidence" color="purple" />
        </div>

        {/* Arrow down */}
        <div className="flex justify-center mb-8">
          <ArrowDown className="h-8 w-8 text-muted-foreground" />
        </div>

        {/* Row 4: Iteration */}
        <div className="flex items-center justify-center gap-4">
          <DiagramBox icon={RefreshCw} label="Refine Hypothesis" color="orange" />
          <div className="flex items-center gap-2">
            <ArrowRight className="h-6 w-6 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Iterate</span>
            <ArrowRight className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="border-2 border-dashed border-orange-500/30 rounded-lg p-3">
            <p className="text-xs text-center text-muted-foreground">Back to Simulations</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Diagram box component
function DiagramBox({
  icon: Icon,
  label,
  color,
  size = 'md',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  color: 'blue' | 'green' | 'yellow' | 'purple' | 'orange';
  size?: 'sm' | 'md';
}) {
  const colorClasses = {
    blue: 'bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400',
    green: 'bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400',
    yellow: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-600 dark:text-yellow-400',
    purple: 'bg-purple-500/10 border-purple-500/30 text-purple-600 dark:text-purple-400',
    orange: 'bg-orange-500/10 border-orange-500/30 text-orange-600 dark:text-orange-400',
  };

  const sizeClasses = {
    sm: 'px-3 py-2',
    md: 'px-4 py-3',
  };

  return (
    <div
      className={`flex items-center gap-2 rounded-lg border-2 ${colorClasses[color]} ${sizeClasses[size]}`}
    >
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
      <span className={size === 'sm' ? 'text-xs font-medium' : 'text-sm font-medium'}>
        {label}
      </span>
    </div>
  );
}

// Workflow card component
function WorkflowCard({
  title,
  description,
  icon: Icon,
  steps,
  color,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: string[];
  color: string;
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-lg">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {steps.map((step, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                {i + 1}
              </span>
              <span className="text-muted-foreground">{step}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

// AI capability card
function AICapabilityCard({
  title,
  description,
  examples,
  icon: Icon,
}: {
  title: string;
  description: string;
  examples: string[];
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          {examples.map((example, i) => (
            <p key={i} className="text-sm text-muted-foreground flex items-center gap-2">
              <Sparkles className="h-3 w-3 text-primary" />
              {example}
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function GuidePage() {
  const [selectedWorkflow, setSelectedWorkflow] = useState('research');

  return (
    <div className="space-y-8 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <BookOpen className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Workflow Guide</h1>
            <p className="text-muted-foreground">
              Learn how to use OPRS for physics research, simulations, and hypothesis testing
            </p>
          </div>
        </div>
      </div>

      {/* Main Workflow Diagram */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Research Cycle Overview
          </CardTitle>
          <CardDescription>
            The complete workflow from research question to validated hypothesis
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WorkflowDiagram />
        </CardContent>
      </Card>

      {/* Detailed Workflow Tabs */}
      <Tabs defaultValue="research" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 h-auto gap-2 bg-transparent p-0">
          <TabsTrigger
            value="research"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Search className="h-4 w-4 mr-2" />
            Research
          </TabsTrigger>
          <TabsTrigger
            value="hypothesis"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Lightbulb className="h-4 w-4 mr-2" />
            Hypothesis
          </TabsTrigger>
          <TabsTrigger
            value="simulation"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Beaker className="h-4 w-4 mr-2" />
            Simulation
          </TabsTrigger>
          <TabsTrigger
            value="analysis"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            Analysis
          </TabsTrigger>
          <TabsTrigger
            value="ai"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Brain className="h-4 w-4 mr-2" />
            AI Features
          </TabsTrigger>
        </TabsList>

        {/* Research Workflow */}
        <TabsContent value="research" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Research & Literature Workflow</CardTitle>
              <CardDescription>
                Discover, organize, and analyze scientific papers
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <WorkflowStep
                number={1}
                title="Create a Research Project"
                description="Start by creating a project to organize all your papers, simulations, and hypotheses around a specific research topic."
                icon={Layers}
                tools={['create_project', 'list_projects']}
              />
              <WorkflowStep
                number={2}
                title="Search for Papers"
                description="Search across arXiv, PubMed, and Crossref to find relevant scientific literature. Use natural language or specific identifiers."
                icon={Search}
                tools={['search_arxiv', 'search_pubmed', 'search_crossref']}
              />
              <WorkflowStep
                number={3}
                title="Import Papers"
                description="Import papers into your project. The system will extract metadata, create embeddings for semantic search, and add them to the knowledge graph."
                icon={FileText}
                tools={['import_external_paper', 'add_paper_to_project']}
              />
              <WorkflowStep
                number={4}
                title="Analyze & Compare"
                description="Use AI to analyze papers, detect contradictions, and find connections in the knowledge graph."
                icon={GitCompare}
                tools={['search_knowledge_graph', 'get_contradictions']}
                isLast
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Hypothesis Workflow */}
        <TabsContent value="hypothesis" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Hypothesis Development Workflow</CardTitle>
              <CardDescription>
                Generate, refine, and validate scientific hypotheses
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <WorkflowStep
                number={1}
                title="Generate Hypotheses"
                description="Use AI to analyze your papers and generate novel hypotheses. Choose conservative, exploratory, or speculative generation styles."
                icon={Sparkles}
                tools={['generate_hypotheses']}
              />
              <WorkflowStep
                number={2}
                title="Create Manual Hypotheses"
                description="Create your own hypotheses with testable predictions and mathematical formulations."
                icon={Lightbulb}
                tools={['create_hypothesis']}
              />
              <WorkflowStep
                number={3}
                title="Design Experiments"
                description="Use AI to suggest simulation parameters and experimental designs to test your hypotheses."
                icon={Beaker}
                tools={['generate_experiment_design']}
              />
              <WorkflowStep
                number={4}
                title="Add Evidence"
                description="Link simulation results and paper findings as supporting or contradicting evidence."
                icon={CheckCircle2}
                tools={['add_hypothesis_evidence']}
              />
              <WorkflowStep
                number={5}
                title="Refine & Iterate"
                description="Use AI to refine hypotheses based on new evidence and feedback. Track the refinement history."
                icon={RefreshCw}
                tools={['refine_hypothesis']}
                isLast
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Simulation Workflow */}
        <TabsContent value="simulation" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Simulation Workflow</CardTitle>
              <CardDescription>
                Run physics simulations and analyze results
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <WorkflowStep
                number={1}
                title="Choose Simulation Type"
                description="Select from Casimir effect (various geometries), FDTD electromagnetic, vacuum field, or warp metric simulations."
                icon={Layers}
                tools={['get_simulation_geometries', 'get_simulation_materials']}
              />
              <WorkflowStep
                number={2}
                title="Configure Parameters"
                description="Set up simulation parameters: geometry, materials, gap distances, grid resolution, boundary conditions, etc."
                icon={Play}
                tools={['run_casimir_simulation', 'run_fdtd_simulation', 'run_vacuum_field_simulation']}
              />
              <WorkflowStep
                number={3}
                title="Run Simulation"
                description="Execute the simulation. Results are stored automatically and linked to your project."
                icon={Beaker}
                tools={['get_simulation', 'list_simulations']}
              />
              <WorkflowStep
                number={4}
                title="Visualize Results"
                description="Create pressure maps, field visualizations, and 3D mesh views of your simulation results."
                icon={Eye}
                tools={['create_visualization', 'get_visualization']}
              />
              <WorkflowStep
                number={5}
                title="Compare & Analyze"
                description="Compare multiple simulations to understand parameter effects and validate hypotheses."
                icon={GitCompare}
                tools={['compare_simulations']}
                isLast
              />
            </CardContent>
          </Card>

          {/* Simulation Types Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <div className="p-1 bg-blue-500/10 rounded">
                    <Beaker className="h-4 w-4 text-blue-500" />
                  </div>
                  Casimir Simulations
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p><strong>Geometries:</strong> Parallel plate, sphere-plate, cylinder, asymmetric</p>
                <p><strong>Materials:</strong> Perfect conductor, gold, aluminum, silver, copper</p>
                <p><strong>Features:</strong> Temperature effects, gap sweeps, force calculations</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <div className="p-1 bg-green-500/10 rounded">
                    <Beaker className="h-4 w-4 text-green-500" />
                  </div>
                  FDTD Simulations
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p><strong>Dimensions:</strong> 2D and 3D grid support</p>
                <p><strong>Boundaries:</strong> PEC, PMC, ABC, Periodic</p>
                <p><strong>Features:</strong> Field propagation, cavity analysis</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <div className="p-1 bg-purple-500/10 rounded">
                    <Beaker className="h-4 w-4 text-purple-500" />
                  </div>
                  Vacuum Field Simulations
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p><strong>Distributions:</strong> Spherical, toroidal, cylindrical, custom</p>
                <p><strong>Output:</strong> Vacuum energy density calculations</p>
                <p><strong>Features:</strong> Configurable grid resolution and field extent</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <div className="p-1 bg-orange-500/10 rounded">
                    <Beaker className="h-4 w-4 text-orange-500" />
                  </div>
                  Warp Metric Simulations
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p><strong>Type:</strong> Alcubierre warp bubble configurations</p>
                <p><strong>Parameters:</strong> Bubble radius, wall thickness, velocity</p>
                <p><strong>Features:</strong> Spacetime geometry visualization</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Analysis Workflow */}
        <TabsContent value="analysis" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Analysis & Documentation Workflow</CardTitle>
              <CardDescription>
                Analyze results, document findings, and track progress
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <WorkflowStep
                number={1}
                title="Compare Experiments"
                description="Compare simulation results side-by-side to identify parameter effects and trends."
                icon={GitCompare}
                tools={['compare_simulations', 'list_simulations']}
              />
              <WorkflowStep
                number={2}
                title="Document Equations"
                description="Record important equations with LaTeX, including variables, constants, and derivations."
                icon={FileText}
                tools={['create_equation', 'get_common_physics_equations']}
              />
              <WorkflowStep
                number={3}
                title="Track Contradictions"
                description="Monitor detected contradictions and investigate discrepancies between papers or results."
                icon={AlertTriangle}
                tools={['get_contradictions', 'report_contradiction']}
              />
              <WorkflowStep
                number={4}
                title="View Analytics"
                description="Track your research progress with system-wide analytics and hypothesis metrics."
                icon={BarChart3}
                tools={['get_system_analytics', 'get_usage_trends', 'get_hypothesis_metrics']}
              />
              <WorkflowStep
                number={5}
                title="Query Knowledge Graph"
                description="Explore relationships between concepts, papers, and equations in the knowledge graph."
                icon={Database}
                tools={['search_knowledge_graph', 'get_knowledge_graph']}
                isLast
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* AI Features */}
        <TabsContent value="ai" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Brain className="h-5 w-5" />
                AI Agent Capabilities
              </CardTitle>
              <CardDescription>
                The AI can perform all of these tasks through natural conversation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <AICapabilityCard
                  icon={Search}
                  title="Research Assistant"
                  description="Find and analyze papers"
                  examples={[
                    '"Search for papers on Casimir effect"',
                    '"Find contradictions in my project"',
                    '"What papers cite this work?"',
                  ]}
                />
                <AICapabilityCard
                  icon={Lightbulb}
                  title="Hypothesis Generator"
                  description="Create and refine hypotheses"
                  examples={[
                    '"Generate hypotheses from my papers"',
                    '"Refine this hypothesis based on results"',
                    '"Design an experiment to test this"',
                  ]}
                />
                <AICapabilityCard
                  icon={Beaker}
                  title="Simulation Runner"
                  description="Execute physics simulations"
                  examples={[
                    '"Run a Casimir simulation with gold plates"',
                    '"Compare 50nm and 100nm gap results"',
                    '"Sweep temperature from 0K to 300K"',
                  ]}
                />
                <AICapabilityCard
                  icon={BarChart3}
                  title="Data Analyst"
                  description="Analyze and compare results"
                  examples={[
                    '"Compare these two simulations"',
                    '"What trends do you see?"',
                    '"Visualize the pressure distribution"',
                  ]}
                />
                <AICapabilityCard
                  icon={FileText}
                  title="Documentation Writer"
                  description="Document equations and findings"
                  examples={[
                    '"Document the Casimir force equation"',
                    '"What equations relate to this?"',
                    '"Add this finding as evidence"',
                  ]}
                />
                <AICapabilityCard
                  icon={Layers}
                  title="Project Manager"
                  description="Organize research projects"
                  examples={[
                    '"Create a project for vacuum energy"',
                    '"Import this paper to my project"',
                    '"Show my project progress"',
                  ]}
                />
              </div>
            </CardContent>
          </Card>

          {/* Example Conversation */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Example AI Conversation
              </CardTitle>
              <CardDescription>
                A complete research workflow through natural conversation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4 text-sm">
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                    <span className="text-xs font-medium">You</span>
                  </div>
                  <div className="bg-muted rounded-lg p-3 max-w-lg">
                    I want to study how Casimir forces scale with gap distance for gold plates
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                    <Brain className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <div className="bg-primary/10 rounded-lg p-3 max-w-lg">
                    <p className="mb-2">I'll help you with that! Let me:</p>
                    <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                      <li>Create a project for this study</li>
                      <li>Search for relevant papers on Casimir force scaling</li>
                      <li>Run simulations at different gap distances</li>
                      <li>Compare the results and document findings</li>
                    </ol>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                    <Brain className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <div className="bg-primary/10 rounded-lg p-3 max-w-lg">
                    <p className="mb-2">I've run simulations at 50nm, 100nm, 200nm, and 500nm gaps. Here's what I found:</p>
                    <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                      <li>Force scales as 1/d⁴ as expected from theory</li>
                      <li>Temperature corrections become significant above 200nm</li>
                      <li>Results match published experimental data within 3%</li>
                    </ul>
                    <p className="mt-2">Would you like me to generate a hypothesis about the temperature effects?</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* All Workflows Grid */}
      <div>
        <h2 className="text-2xl font-bold mb-4">All Available Workflows</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WorkflowCard
            icon={Search}
            title="Literature Review"
            description="Comprehensive paper discovery and analysis"
            color="bg-blue-500/10 text-blue-500"
            steps={[
              'Search arXiv, PubMed, Crossref',
              'Import papers to project',
              'Analyze for key findings',
              'Build knowledge graph',
              'Detect contradictions',
            ]}
          />
          <WorkflowCard
            icon={Lightbulb}
            title="Hypothesis Testing"
            description="From idea to validated hypothesis"
            color="bg-yellow-500/10 text-yellow-500"
            steps={[
              'Generate or create hypothesis',
              'Define testable predictions',
              'Design experiments',
              'Run simulations',
              'Add evidence and refine',
            ]}
          />
          <WorkflowCard
            icon={Beaker}
            title="Simulation Study"
            description="Parameter exploration and analysis"
            color="bg-green-500/10 text-green-500"
            steps={[
              'Set up baseline simulation',
              'Run parameter variations',
              'Compare results',
              'Create visualizations',
              'Document equations',
            ]}
          />
          <WorkflowCard
            icon={AlertTriangle}
            title="Contradiction Investigation"
            description="Resolve conflicts in research"
            color="bg-red-500/10 text-red-500"
            steps={[
              'Identify contradictions',
              'Search related papers',
              'Compare methodologies',
              'Run verification simulations',
              'Document resolution',
            ]}
          />
          <WorkflowCard
            icon={Database}
            title="Knowledge Exploration"
            description="Discover connections and patterns"
            color="bg-purple-500/10 text-purple-500"
            steps={[
              'Query knowledge graph',
              'Find related concepts',
              'Trace citation networks',
              'Identify research gaps',
              'Generate new directions',
            ]}
          />
          <WorkflowCard
            icon={TrendingUp}
            title="Research Tracking"
            description="Monitor progress and metrics"
            color="bg-cyan-500/10 text-cyan-500"
            steps={[
              'View system analytics',
              'Track hypothesis status',
              'Monitor simulation history',
              'Review usage trends',
              'Export reports',
            ]}
          />
        </div>
      </div>

      {/* Quick Start Tips */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Start Tips</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <MessageSquare className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium mb-1">Start with AI Agents</h4>
                <p className="text-sm text-muted-foreground">
                  Use natural language to describe what you want to do. The AI will handle the details.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <Layers className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium mb-1">Organize with Projects</h4>
                <p className="text-sm text-muted-foreground">
                  Create projects to keep related papers, simulations, and hypotheses together.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <RefreshCw className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium mb-1">Iterate Often</h4>
                <p className="text-sm text-muted-foreground">
                  Refine hypotheses as you gather more evidence. The system tracks your refinement history.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <GitCompare className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h4 className="font-medium mb-1">Compare Everything</h4>
                <p className="text-sm text-muted-foreground">
                  Use comparison tools to understand how parameters affect results.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
