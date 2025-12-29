// Agent types
export type AgentRole =
  | 'researcher'
  | 'analyst'
  | 'synthesizer'
  | 'validator'
  | 'coordinator';

export interface Agent {
  id: string;
  name: string;
  role: AgentRole;
  capabilities: string[];
  status: 'idle' | 'working' | 'error';
  currentTask?: string;
}

export interface AgentMessage {
  id: string;
  agentId: string;
  type: 'request' | 'response' | 'status' | 'error';
  content: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
  agentName?: string;
  delegatedTo?: string;
}

// Research types
export interface ResearchProject {
  id: string;
  title: string;
  description: string;
  status: 'draft' | 'active' | 'completed' | 'archived';
  createdAt: Date;
  updatedAt: Date;
  ownerId: string;
  collaboratorIds: string[];
  tags: string[];
}

export interface ResearchDocument {
  id: string;
  projectId: string;
  title: string;
  content: string;
  type: 'paper' | 'note' | 'data' | 'simulation';
  createdAt: Date;
  updatedAt: Date;
  version: number;
  metadata?: Record<string, unknown>;
}

// Physics simulation types
export interface CasimirCalculation {
  id: string;
  geometry: 'parallel_plate' | 'sphere_plate' | 'cylinder';
  parameters: {
    gap: number; // meters
    material: string;
    temperature?: number; // Kelvin
  };
  result?: {
    force: number; // Pascals or Newtons
    energy: number; // J/m² or Joules
  };
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: Date;
}

export interface FDTDSimulation {
  id: string;
  name: string;
  parameters: {
    nx: number;
    ny: number;
    nz: number;
    dx: number; // meters
    dt: number; // seconds
    steps: number;
    boundary: 'pec' | 'pmc' | 'periodic' | 'abc';
  };
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress?: number; // 0-100
  createdAt: Date;
  completedAt?: Date;
}

// Knowledge graph types
export interface KnowledgeNode {
  id: string;
  label: string;
  type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
  properties: Record<string, unknown>;
  embedding?: number[];
}

export interface KnowledgeEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  properties?: Record<string, unknown>;
}

// User and auth types
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'researcher' | 'viewer';
  createdAt: Date;
  lastLoginAt?: Date;
}

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  metadata?: {
    timestamp: Date;
    requestId: string;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
