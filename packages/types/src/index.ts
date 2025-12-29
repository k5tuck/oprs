// Domain system exports
export * from './domains';
export * from './domain-registry';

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
  // Domain configuration
  domainId: import('./domains').DomainId;
  subdomains: import('./domains').SubdomainId[];
  domainConfig?: import('./domains').ProjectDomainConfig;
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
  type: string; // Domain-specific entity type (e.g., 'gene', 'molecule', 'vacuum_field')
  category: 'concept' | 'entity' | 'process' | 'property' | 'measurement' | 'structure';
  domainId: import('./domains').DomainId;
  properties: Record<string, unknown>;
  embedding?: number[];
}

export interface KnowledgeEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: string; // Domain-specific relationship type
  semanticType: 'causes' | 'contains' | 'transforms' | 'measures' | 'describes' | 'contradicts' | 'supports' | 'requires' | 'produces' | 'inhibits' | 'catalyzes' | 'binds' | 'interacts';
  domainId: import('./domains').DomainId;
  properties?: Record<string, unknown>;
  confidence?: number;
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
