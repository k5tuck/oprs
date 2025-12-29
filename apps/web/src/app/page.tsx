'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import type { Route } from 'next';
import { agents, research, simulations, knowledge, hypotheses as hypothesesApi } from '@/lib/api';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { Skeleton, SkeletonStatsCard } from '@/components/ui/skeleton';
import {
  Atom,
  BookOpen,
  Bot,
  ChevronRight,
  Layers,
  Zap,
  Lightbulb,
  TrendingUp,
  Activity,
  FileText,
  Brain,
  Users,
  AlertCircle,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  isLoading,
}: {
  title: string;
  value: number | string;
  subtitle: string;
  icon: typeof Atom;
  trend?: { value: number; isPositive: boolean };
  isLoading?: boolean;
}) {
  if (isLoading) {
    return <SkeletonStatsCard />;
  }

  return (
    <Card className="relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold">{value}</span>
          {trend && (
            <span
              className={`text-xs font-medium ${
                trend.isPositive ? 'text-green-600' : 'text-red-600'
              }`}
            >
              {trend.isPositive ? '+' : ''}{trend.value}%
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

function QuickActionCard({
  title,
  description,
  icon: Icon,
  href,
  variant = 'default',
}: {
  title: string;
  description: string;
  icon: typeof Zap;
  href: Route;
  variant?: 'default' | 'secondary' | 'outline';
}) {
  return (
    <Card className="group hover:shadow-md transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted group-hover:bg-primary/10 transition-colors">
            <Icon className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
        </div>
        <CardTitle className="text-lg mt-4">{title}</CardTitle>
        <CardDescription className="line-clamp-2">{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href={href}>
          <Button variant={variant} className="w-full group-hover:shadow-sm">
            Get Started
            <ChevronRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { data: agentsData, isLoading: loadingAgents } = useQuery({
    queryKey: ['agents'],
    queryFn: () => agents.list(),
  });

  const { data: projectsData, isLoading: loadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: () => research.listProjects(),
  });

  const { data: materialsData, isLoading: loadingMaterials } = useQuery({
    queryKey: ['materials'],
    queryFn: () => simulations.getMaterials(),
  });

  const { data: knowledgeStats, isLoading: loadingKnowledge } = useQuery({
    queryKey: ['knowledge-stats'],
    queryFn: () => knowledge.getStats(),
  });

  const { data: hypothesesData, isLoading: loadingHypotheses } = useQuery({
    queryKey: ['hypotheses-metrics'],
    queryFn: () => hypothesesApi.getMetrics(),
  });

  const agentCount = agentsData?.data?.length ?? 0;
  const projectCount = projectsData?.data?.length ?? 0;
  const materialCount = materialsData?.data?.length ?? 0;
  const knowledgeNodeCount = knowledgeStats?.data?.total_nodes ?? 0;
  const hypothesisCount = hypothesesData?.data?.total ?? 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome to OPRS - Ontological Physics Research System
        </p>
      </div>

      {/* Simulation Lab CTA */}
      <Card className="bg-gradient-to-r from-blue-600/10 via-purple-600/10 to-pink-600/10 border-blue-500/20">
        <CardContent className="flex flex-col sm:flex-row items-center justify-between gap-4 py-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg">
              <Sparkles className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-lg">OPRS Simulation Lab</h3>
              <p className="text-sm text-muted-foreground">
                Run advanced physics simulations with 3D visualizations, geodesic analysis, and vacuum energy field computations
              </p>
            </div>
          </div>
          <a
            href="https://sim.binelek.io"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            <Button size="lg" className="gap-2 shadow-md">
              <Zap className="h-4 w-4" />
              View Simulations
              <ExternalLink className="h-4 w-4" />
            </Button>
          </a>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatsCard
          title="Active Agents"
          value={agentCount}
          subtitle="AI agents ready"
          icon={Bot}
          isLoading={loadingAgents}
        />
        <StatsCard
          title="Projects"
          value={projectCount}
          subtitle="Research projects"
          icon={BookOpen}
          isLoading={loadingProjects}
        />
        <StatsCard
          title="Hypotheses"
          value={hypothesisCount}
          subtitle="Scientific hypotheses"
          icon={Lightbulb}
          isLoading={loadingHypotheses}
        />
        <StatsCard
          title="Materials"
          value={materialCount}
          subtitle="For simulation"
          icon={Atom}
          isLoading={loadingMaterials}
        />
        <StatsCard
          title="Knowledge"
          value={knowledgeNodeCount}
          subtitle="Graph nodes"
          icon={Layers}
          isLoading={loadingKnowledge}
        />
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Quick Actions</h2>
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <QuickActionCard
            title="Run Simulation"
            description="Calculate Casimir force or run FDTD simulations with custom parameters"
            icon={Zap}
            href={'/simulations' as Route}
            variant="default"
          />
          <QuickActionCard
            title="Chat with AI"
            description="Ask the research coordinator about physics topics"
            icon={Bot}
            href={'/agents' as Route}
            variant="secondary"
          />
          <QuickActionCard
            title="New Hypothesis"
            description="Generate or create scientific hypotheses from your research"
            icon={Brain}
            href={'/hypotheses' as Route}
            variant="outline"
          />
          <QuickActionCard
            title="New Project"
            description="Create a new research project to organize your work"
            icon={BookOpen}
            href={'/research' as Route}
            variant="outline"
          />
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Agent Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                AI Agent Status
              </CardTitle>
              <CardDescription>Current status of research agents</CardDescription>
            </div>
            <Link href={'/agents' as Route}>
              <Button variant="ghost" size="sm">
                View All
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {loadingAgents ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-4 p-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : agentsData?.data?.length ? (
              <div className="space-y-2">
                {agentsData.data.slice(0, 5).map((agent) => (
                  <div
                    key={agent.id}
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                        <Bot className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{agent.name}</p>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {agent.role} • {agent.capabilities.slice(0, 2).join(', ')}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      status={agent.status === 'idle' ? 'active' : agent.status === 'working' ? 'running' : 'failed'}
                      size="sm"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Bot}
                title="No agents connected"
                description="Start the API server to see AI research agents"
                compact
              />
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Research Overview
              </CardTitle>
              <CardDescription>Your research at a glance</CardDescription>
            </div>
            <Link href={'/analytics' as Route}>
              <Button variant="ghost" size="sm">
                Analytics
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {loadingProjects ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center justify-between p-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-6 w-16 rounded-full" />
                  </div>
                ))}
              </div>
            ) : projectCount > 0 || hypothesisCount > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="flex items-center gap-2 text-muted-foreground mb-2">
                      <FileText className="h-4 w-4" />
                      <span className="text-xs font-medium">Projects</span>
                    </div>
                    <p className="text-2xl font-bold">{projectCount}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="flex items-center gap-2 text-muted-foreground mb-2">
                      <Lightbulb className="h-4 w-4" />
                      <span className="text-xs font-medium">Hypotheses</span>
                    </div>
                    <p className="text-2xl font-bold">{hypothesisCount}</p>
                  </div>
                </div>

                {hypothesesData?.data?.byStatus && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Hypothesis Status</p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(hypothesesData.data.byStatus).map(([status, count]) => (
                        <div key={status} className="flex items-center gap-1.5 text-sm">
                          <StatusBadge status={status} size="sm" showIcon={false} />
                          <span className="text-muted-foreground">{count as number}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <Link href={'/research' as Route}>
                    <Button variant="outline" size="sm" className="w-full">
                      View All Research
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No research yet"
                description="Create your first project to get started"
                action={{
                  label: 'Create Project',
                  onClick: () => window.location.href = '/research',
                }}
                compact
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Getting Started Guide (for new users) */}
      {projectCount === 0 && agentCount === 0 && (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-muted-foreground" />
              Getting Started
            </CardTitle>
            <CardDescription>
              New to OPRS? Here&apos;s how to get started with your research
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted/50">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                  1
                </div>
                <div>
                  <p className="font-medium text-sm">Create a Project</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Organize your research with projects
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted/50">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                  2
                </div>
                <div>
                  <p className="font-medium text-sm">Add Papers</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Import research papers from arXiv
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted/50">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                  3
                </div>
                <div>
                  <p className="font-medium text-sm">Generate Hypotheses</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Use AI to create hypotheses
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
