'use client';

import { useQuery } from '@tanstack/react-query';
import { agents } from '@/lib/api';
import { Bot, Loader2, CheckCircle, XCircle, Clock } from 'lucide-react';

interface AgentStatusProps {
  role: string;
  isActive?: boolean;
  showDetails?: boolean;
}

export function AgentStatus({
  role,
  isActive = false,
  showDetails = false,
}: AgentStatusProps) {
  const { data: agentData, isLoading } = useQuery({
    queryKey: ['agent', role],
    queryFn: () => agents.get(role),
    refetchInterval: isActive ? 5000 : false,
  });

  const agent = agentData?.data;
  const status = agent?.status ?? (isActive ? 'working' : 'idle');

  const statusConfig = {
    idle: {
      icon: CheckCircle,
      color: 'text-green-500',
      bgColor: 'bg-green-500',
      label: 'Ready',
    },
    working: {
      icon: Loader2,
      color: 'text-yellow-500',
      bgColor: 'bg-yellow-500',
      label: 'Working',
    },
    error: {
      icon: XCircle,
      color: 'text-red-500',
      bgColor: 'bg-red-500',
      label: 'Error',
    },
  };

  const config = statusConfig[status as keyof typeof statusConfig] ?? statusConfig.idle;
  const Icon = config.icon;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading...</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1.5">
        <div className={`w-2 h-2 rounded-full ${config.bgColor} ${status === 'working' ? 'animate-pulse' : ''}`} />
        <Icon
          className={`h-4 w-4 ${config.color} ${status === 'working' ? 'animate-spin' : ''}`}
        />
      </div>
      <span className={`text-sm ${config.color}`}>{config.label}</span>

      {showDetails && agent && (
        <div className="ml-4 flex items-center gap-4 text-xs text-muted-foreground">
          {agent.currentTask && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {agent.currentTask}
            </span>
          )}
          {agent.capabilities && (
            <span className="hidden sm:inline">
              {agent.capabilities.slice(0, 3).join(', ')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default AgentStatus;
