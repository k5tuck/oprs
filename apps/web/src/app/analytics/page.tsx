'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { analytics } from '@/lib/api';
import {
  BarChart3,
  TrendingUp,
  Activity,
  Clock,
  Cpu,
  Database,
  MessageSquare,
  FileText,
  Users,
  Loader2,
} from 'lucide-react';

interface AnalyticsData {
  overview: {
    total_queries: number;
    total_calculations: number;
    total_papers: number;
    active_agents: number;
    storage_used_gb: number;
    avg_response_time_ms: number;
  };
  usage_over_time: {
    date: string;
    queries: number;
    calculations: number;
  }[];
  agent_usage: {
    agent: string;
    messages: number;
    avg_response_time: number;
  }[];
  top_queries: {
    query: string;
    count: number;
  }[];
  calculation_types: {
    type: string;
    count: number;
    percentage: number;
  }[];
}

function SimpleBarChart({
  data,
  dataKey,
  label,
}: {
  data: { name: string; value: number }[];
  dataKey: string;
  label: string;
}) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-3">
      {data.map((item, i) => (
        <div key={i} className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="truncate">{item.name}</span>
            <span className="font-medium">{item.value}</span>
          </div>
          <div className="h-2 bg-secondary rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{ width: `${(item.value / maxValue) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function SimpleLineChart({
  data,
  lines,
}: {
  data: { date: string; [key: string]: number | string }[];
  lines: { key: string; color: string }[];
}) {
  if (data.length === 0) {
    return (
      <div className="h-[300px] flex items-center justify-center text-muted-foreground">
        No data available
      </div>
    );
  }

  const maxValue = Math.max(
    ...data.flatMap((d) => lines.map((l) => Number(d[l.key]) || 0)),
    1
  );

  const width = 800;
  const height = 300;
  const padding = { top: 30, right: 120, bottom: 50, left: 60 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  return (
    <div className="w-full h-[300px]">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((tick, i) => (
          <g key={i}>
            <line
              x1={padding.left}
              y1={padding.top + chartHeight * (1 - tick)}
              x2={width - padding.right}
              y2={padding.top + chartHeight * (1 - tick)}
              stroke="currentColor"
              strokeOpacity={0.1}
            />
            <text
              x={padding.left - 10}
              y={padding.top + chartHeight * (1 - tick)}
              textAnchor="end"
              alignmentBaseline="middle"
              className="fill-muted-foreground"
              fontSize="12"
            >
              {Math.round(maxValue * tick)}
            </text>
          </g>
        ))}

        {/* Lines */}
        {lines.map((line) => {
          const points = data
            .map((d, i) => {
              const x = padding.left + (i / Math.max(data.length - 1, 1)) * chartWidth;
              const y =
                padding.top +
                chartHeight * (1 - (Number(d[line.key]) || 0) / maxValue);
              return `${x},${y}`;
            })
            .join(' ');

          return (
            <polyline
              key={line.key}
              points={points}
              fill="none"
              stroke={line.color}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Data points */}
        {lines.map((line) =>
          data.map((d, i) => {
            const x = padding.left + (i / Math.max(data.length - 1, 1)) * chartWidth;
            const y = padding.top + chartHeight * (1 - (Number(d[line.key]) || 0) / maxValue);
            return (
              <circle
                key={`${line.key}-${i}`}
                cx={x}
                cy={y}
                r={3}
                fill={line.color}
              />
            );
          })
        )}

        {/* X-axis labels */}
        {data
          .filter((_, i) => i % Math.ceil(data.length / 6) === 0 || i === data.length - 1)
          .map((d) => {
            const idx = data.indexOf(d);
            return (
              <text
                key={idx}
                x={padding.left + (idx / Math.max(data.length - 1, 1)) * chartWidth}
                y={height - 15}
                textAnchor="middle"
                className="fill-muted-foreground"
                fontSize="11"
              >
                {d.date}
              </text>
            );
          })}

        {/* Legend */}
        <g transform={`translate(${width - 110}, ${padding.top})`}>
          {lines.map((line, i) => (
            <g key={line.key} transform={`translate(0, ${i * 25})`}>
              <line x1={0} y1={0} x2={20} y2={0} stroke={line.color} strokeWidth={3} />
              <text x={28} y={0} alignmentBaseline="middle" className="fill-current" fontSize="13">
                {line.key}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

export default function AnalyticsPage() {
  const { data: overviewData, isLoading } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => analytics.getOverview(),
  });

  const { data: usageData } = useQuery({
    queryKey: ['analytics-usage'],
    queryFn: () => analytics.getUsageOverTime(),
  });

  const { data: agentData } = useQuery({
    queryKey: ['analytics-agents'],
    queryFn: () => analytics.getAgentUsage(),
  });

  const overview = overviewData?.data ?? {
    total_queries: 0,
    total_calculations: 0,
    total_papers: 0,
    active_agents: 0,
    storage_used_gb: 0,
    avg_response_time_ms: 0,
  };

  const data: AnalyticsData = {
    overview,
    usage_over_time: usageData?.data ?? [],
    agent_usage: agentData?.data ?? [],
    top_queries: [],
    calculation_types: [],
  };

  const usageOverTime = data.usage_over_time;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Monitor usage patterns and system performance
        </p>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Queries</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.overview.total_queries.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Agent interactions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Calculations</CardTitle>
            <Cpu className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.overview.total_calculations.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Physics simulations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Papers</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.overview.total_papers.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Research papers ingested
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Agents</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data.overview.active_agents}</div>
            <p className="text-xs text-muted-foreground">
              AI agents available
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Storage</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.overview.storage_used_gb.toFixed(2)} GB
            </div>
            <p className="text-xs text-muted-foreground">
              Database storage used
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Response Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.overview.avg_response_time_ms.toFixed(0)} ms
            </div>
            <p className="text-xs text-muted-foreground">
              Average response
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Usage Over Time */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Usage Over Time
            </CardTitle>
            <CardDescription>
              Queries and calculations per day
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SimpleLineChart
              data={usageOverTime.map((d: { date: string; queries: number; calculations: number }) => ({
                date: new Date(d.date).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                }),
                queries: d.queries,
                calculations: d.calculations,
              }))}
              lines={[
                { key: 'queries', color: '#3b82f6' },
                { key: 'calculations', color: '#10b981' },
              ]}
            />
          </CardContent>
        </Card>

        {/* Agent Usage */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Agent Usage
            </CardTitle>
            <CardDescription>
              Messages per agent
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.agent_usage.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No agent usage data yet
              </p>
            ) : (
              <SimpleBarChart
                data={data.agent_usage.map((a) => ({
                  name: a.agent,
                  value: a.messages,
                }))}
                dataKey="messages"
                label="Messages"
              />
            )}
          </CardContent>
        </Card>

        {/* Calculation Types */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Calculation Types
            </CardTitle>
            <CardDescription>
              Distribution of physics calculations
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.calculation_types.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No calculation data yet
              </p>
            ) : (
              <div className="space-y-4">
                {data.calculation_types.map((calc) => (
                  <div key={calc.type} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{calc.type}</span>
                      <span className="text-sm text-muted-foreground">
                        {calc.count} ({calc.percentage.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${calc.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Queries */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Top Queries
            </CardTitle>
            <CardDescription>
              Most frequently asked questions
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.top_queries.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No query data yet. Start chatting with agents to see popular topics.
              </p>
            ) : (
              <div className="space-y-3">
                {data.top_queries.map((query, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-3 rounded-lg bg-secondary/50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-muted-foreground">
                        #{i + 1}
                      </span>
                      <span className="text-sm">{query.query}</span>
                    </div>
                    <span className="text-sm font-medium">{query.count} times</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
