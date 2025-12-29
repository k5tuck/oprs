const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('auth_token');
  }
  return null;
}

async function request<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        ...headers,
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: {
          code: `HTTP_${response.status}`,
          message: errorData.message || response.statusText,
        },
      };
    }

    return response.json();
  } catch (error) {
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: error instanceof Error ? error.message : 'Network error',
      },
    };
  }
}

// Auth endpoints
export const auth = {
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  signup: (data: { name: string; email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
  },
  getProfile: () => request<UserProfile>('/api/auth/profile'),
  updateProfile: (data: { name?: string; email?: string; password?: string }) =>
    request<UserProfile>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  forgotPassword: (email: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, password: string) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
};

// Agent endpoints
export const agents = {
  list: () => request<AgentInfo[]>('/api/agents'),
  get: (role: string) => request<AgentInfo>(`/api/agents/${role}`),
  sendMessage: (role: string, content: string) =>
    request<AgentMessage>(`/api/agents/${role}/message`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  orchestrate: (query: string) =>
    request<AgentMessage>('/api/agents/orchestrate', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),
  orchestrateStream: async (
    query: string,
    callbacks: {
      onToken: (token: string) => void;
      onAgent: (agentName: string) => void;
      onComplete: (response: { id: string; content: string; agentName?: string; delegatedTo?: string }) => void;
      onError: (error: string) => void;
    }
  ) => {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(`${API_BASE}/api/agents/orchestrate/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        callbacks.onError(`HTTP error: ${response.status}`);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        callbacks.onError('No response body');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            const eventType = line.slice(7);
            const dataLine = lines[lines.indexOf(line) + 1];
            if (dataLine?.startsWith('data: ')) {
              const data = JSON.parse(dataLine.slice(6));
              switch (eventType) {
                case 'token':
                  callbacks.onToken(data.token);
                  break;
                case 'agent':
                  callbacks.onAgent(data.name);
                  break;
                case 'complete':
                  callbacks.onComplete(data);
                  break;
                case 'error':
                  callbacks.onError(data.message);
                  break;
              }
            }
          }
        }
      }
    } catch (error) {
      callbacks.onError(error instanceof Error ? error.message : 'Stream error');
    }
  },
};

// Research endpoints
export const research = {
  listProjects: () => request<Project[]>('/api/research/projects'),
  getProject: (id: string) => request<Project>(`/api/research/projects/${id}`),
  createProject: (data: CreateProjectData) =>
    request<Project>('/api/research/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteProject: (id: string) =>
    request<void>(`/api/research/projects/${id}`, {
      method: 'DELETE',
    }),
  getProjectPapers: (projectId: string) =>
    request<Paper[]>(`/api/research/projects/${projectId}/papers`),
  ingestPaper: (projectId: string, paper: IngestPaperData) =>
    request<Paper>(`/api/research/projects/${projectId}/papers`, {
      method: 'POST',
      body: JSON.stringify(paper),
    }),
  deletePaper: (paperId: string) =>
    request<null>(`/api/research/papers/${paperId}`, {
      method: 'DELETE',
    }),
  searchPapers: (query: string) =>
    request<Paper[]>(`/api/research/papers/search?q=${encodeURIComponent(query)}`),
  getDocuments: (projectId: string) =>
    request<Document[]>(`/api/research/projects/${projectId}/documents`),
  createDocument: (data: CreateDocumentData) =>
    request<Document>('/api/research/documents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// Simulation endpoints
export const simulations = {
  list: (type?: 'casimir' | 'fdtd') =>
    request<Simulation[]>(`/api/simulations${type ? `?type=${type}` : ''}`),
  get: (id: string) => request<Simulation>(`/api/simulations/fdtd/${id}`),
  delete: (id: string) =>
    request<null>(`/api/simulations/${id}`, { method: 'DELETE' }),
  calculateCasimir: (params: CasimirParams) =>
    request<CasimirResult>('/api/simulations/casimir', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  createFDTD: (params: FDTDParams) =>
    request<FDTDSimulation>('/api/simulations/fdtd', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getFDTD: (id: string) => request<FDTDSimulation>(`/api/simulations/fdtd/${id}`),
  listFDTD: () => request<FDTDSimulation[]>('/api/simulations/fdtd'),
  getMaterials: () => request<Material[]>('/api/simulations/materials'),
};

// ============================================================================
// CASIMIR-WARP COUPLING TYPES AND API
// ============================================================================

export type WarpMetricType = 'alcubierre' | 'van_den_broeck' | 'natario';
export type CavityArrangement = 'linear' | 'grid_2d' | 'lattice_3d' | 'spherical_shell' | 'cylindrical' | 'custom';
export type CouplingRegime = 'negligible' | 'weak' | 'moderate' | 'strong' | 'near_critical' | 'sufficient';

export interface CasimirWarpConfig {
  // Warp bubble parameters
  bubble_radius_m: number;
  wall_thickness_m: number;
  velocity_c: number; // fraction of c

  // Casimir cavity parameters
  cavity_separation_m: number;
  plate_area_m2: number;
  num_cavities: number;
  cavity_arrangement: CavityArrangement;

  // Material properties
  material: string;
  conductivity_factor?: number;

  // Metric type
  metric_type?: WarpMetricType;
}

export interface ExoticMatterRequirement {
  total_energy_j: number;
  energy_density_j_m3: number;
  mass_equivalent_kg: number;
  jupiter_masses: number;
}

export interface CasimirContribution {
  single_cavity_energy_j: number;
  total_energy_j: number;
  energy_density_j_m3: number;
  effective_volume_m3: number;
}

export interface CouplingResult {
  satisfaction_ratio: number;
  coupling_regime: CouplingRegime;
  scaling_factor_needed: number;
  is_theoretically_sufficient: boolean;
}

export interface CasimirWarpBridgeResult {
  config: CasimirWarpConfig;
  warp_requirement: ExoticMatterRequirement;
  casimir_contribution: CasimirContribution;
  coupling: CouplingResult;
  stress_energy_tensor?: number[][];
  recommendations: string[];
}

export interface EnergyCondition {
  name: string;
  satisfied: boolean;
  value: number;
  threshold: number;
  description: string;
}

export interface EnergyConditionsResult {
  weak_energy_condition: EnergyCondition;
  null_energy_condition: EnergyCondition;
  dominant_energy_condition: EnergyCondition;
  strong_energy_condition: EnergyCondition;
  all_satisfied: boolean;
  violations: string[];
  exotic_matter_required: boolean;
}

export interface TraversabilityResult {
  is_traversable: boolean;
  max_tidal_acceleration_g: number;
  tidal_safe_for_humans: boolean;
  has_horizons: boolean;
  horizon_locations?: number[];
  has_closed_timelike_curves: boolean;
  ctc_risk_level: 'none' | 'low' | 'medium' | 'high';
  stability_index: number;
  is_stable: boolean;
  warnings: string[];
  recommendations: string[];
}

export interface MetricComparison {
  metric_type: WarpMetricType;
  name: string;
  energy_requirement_j: number;
  energy_density_j_m3: number;
  satisfaction_ratio: number;
  advantages: string[];
  disadvantages: string[];
  feasibility_score: number;
}

export interface MetricComparisonResult {
  config: CasimirWarpConfig;
  metrics: MetricComparison[];
  best_metric: WarpMetricType;
  best_satisfaction_ratio: number;
  recommendation: string;
}

export interface ScalingPoint {
  parameter_name: string;
  parameter_value: number;
  satisfaction_ratio: number;
  energy_requirement_j: number;
  casimir_contribution_j: number;
}

export interface ScalingAnalysisResult {
  base_config: CasimirWarpConfig;
  parameter_sweeps: Record<string, ScalingPoint[]>;
  optimal_configuration: CasimirWarpConfig;
  optimal_satisfaction_ratio: number;
  scaling_laws: {
    velocity_exponent: number;
    radius_exponent: number;
    cavity_count_exponent: number;
    separation_exponent: number;
  };
  recommendations: string[];
}

// Casimir-Warp API endpoints
export const casimirWarp = {
  // Calculate full Casimir-Warp bridge coupling
  calculateBridge: (config: CasimirWarpConfig) =>
    request<CasimirWarpBridgeResult>('/api/vacuum-simulations/casimir-warp/bridge', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  // Check energy conditions
  checkEnergyConditions: (config: CasimirWarpConfig) =>
    request<EnergyConditionsResult>('/api/vacuum-simulations/casimir-warp/energy-conditions', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  // Analyze traversability
  analyzeTraversability: (config: CasimirWarpConfig) =>
    request<TraversabilityResult>('/api/vacuum-simulations/casimir-warp/traversability', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  // Compare different warp metrics
  compareMetrics: (config: CasimirWarpConfig) =>
    request<MetricComparisonResult>('/api/vacuum-simulations/casimir-warp/compare-metrics', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  // Perform scaling analysis
  analyzeScaling: (config: CasimirWarpConfig, parameters?: string[]) =>
    request<ScalingAnalysisResult>('/api/vacuum-simulations/casimir-warp/scaling', {
      method: 'POST',
      body: JSON.stringify({ config, parameters }),
    }),

  // Get available materials for Casimir cavities
  getMaterials: () =>
    request<Array<{ name: string; conductivity_factor: number; description: string }>>(
      '/api/vacuum-simulations/casimir-warp/materials'
    ),
};

// ============================================================================
// FUSION DRIVE TYPES AND API
// ============================================================================

export type FusionReactorType =
  | 'tokamak'
  | 'spherical_tokamak'
  | 'stellarator'
  | 'mirror_machine'
  | 'field_reversed_configuration'
  | 'spheromak'
  | 'z_pinch'
  | 'dense_plasma_focus'
  | 'inertial_laser'
  | 'inertial_ion'
  | 'magnetized_target'
  | 'inertial_electrostatic'
  | 'polywell'
  | 'avalanche_superconductor'
  | 'compact_fusion'
  | 'magneto_inertial'
  | 'colliding_beam'
  | 'muon_catalyzed'
  | 'lattice_confinement'
  | 'pyroelectric'
  | 'sonofusion';

export type FusionFuelCycle =
  | 'd_t'
  | 'd_d'
  | 'd_he3'
  | 'p_b11'
  | 'he3_he3';

export type FusionConfinementCategory = 'magnetic' | 'inertial' | 'electrostatic' | 'hybrid' | 'exotic';

export interface FusionReactorTypeInfo {
  id: FusionReactorType;
  name: string;
  trl: number;
  category: FusionConfinementCategory;
  description: string;
}

export interface FusionFuelCycleInfo {
  id: FusionFuelCycle;
  name: string;
  ignitionTemp: number;
  optimalTemp: number;
  energyPerReaction: number;
  chargedFraction: number;
  aneutronic: boolean;
}

export interface FusionReactorConfig {
  reactorType: FusionReactorType;
  fuelCycle: FusionFuelCycle;
  temperatureKev: number;
  densityM3: number;
  magneticFieldT: number;
  plasmaRadiusM: number;
  aspectRatio: number;
  inputPowerW: number;
  mode: 'power' | 'propulsion';
}

export interface FusionPlasmaAnalysis {
  temperatureK: number;
  pressurePa: number;
  beta: number | null;
  volumeM3: number;
}

export interface FusionReactionAnalysis {
  reactivityM3S: number;
  volumetricRateM3S: number;
  totalRateS: number;
  fusionPowerW: number;
  chargedPowerW: number;
  neutronPowerW: number;
  energyPerReactionJ: number;
  atOptimalTemperature: boolean;
}

export interface FusionConfinementAnalysis {
  confinementTimeS: number;
  tripleProduct: number;
  requiredTripleProduct: number;
  ignitionFraction: number;
  ignitionAchievable: boolean;
}

export interface FusionEnergyBalance {
  inputPowerW: number;
  fusionPowerW: number;
  qFactor: number;
  breakevenAchieved: boolean;
  ignitionAchieved: boolean;
  status: 'marginal' | 'sub_breakeven' | 'breakeven' | 'high_gain';
}

export interface FusionPropulsionAnalysis {
  exhaustVelocityMs: number;
  specificImpulseS: number;
  thrustN: number;
  massFlowKgS: number;
  directConversionEfficiency: number;
  interplanetaryCapable: boolean;
  interstellarPrecursorCapable: boolean;
}

export interface FusionFeasibility {
  overallScore: number;
  trl: number;
  challenges: string[];
  advantages: string[];
}

export interface FusionAnalysisResult {
  config: {
    reactorType: FusionReactorType;
    reactorName: string;
    fuelCycle: FusionFuelCycle;
    fuelName: string;
    temperatureKev: number;
    densityM3: number;
    magneticFieldT: number;
    plasmaRadiusM: number;
    aspectRatio: number;
    inputPowerW: number;
    mode: string;
  };
  plasma: FusionPlasmaAnalysis;
  reactions: FusionReactionAnalysis;
  confinement: FusionConfinementAnalysis;
  energyBalance: FusionEnergyBalance;
  propulsion: FusionPropulsionAnalysis | null;
  feasibility: FusionFeasibility;
}

export interface FusionReactorComparison {
  id: FusionReactorType;
  name: string;
  trl: number;
  category: string;
  description: string;
  estimatedQFactor: number;
  suitableForPropulsion: boolean;
  suitableForAneutronic: boolean;
}

export interface FusionFuelComparison {
  id: FusionFuelCycle;
  name: string;
  ignitionTemperatureKev: number;
  optimalTemperatureKev: number;
  energyPerReactionMev: number;
  chargedParticleFraction: number;
  isAneutronic: boolean;
  relativeDifficulty: number;
  advantages: string[];
  disadvantages: string[];
}

export interface LawsonPoint {
  temperatureKev: number;
  reactivity: number;
  requiredNTau: number | null;
  requiredTripleProduct: number | null;
}

export interface LawsonAnalysisResult {
  fuelCycle: FusionFuelCycle;
  fuelName: string;
  points: LawsonPoint[];
  optimalTemperatureKev: number;
  minimumNTau: number;
  minimumTripleProduct: number;
  formula: string;
}

export interface ScalingPoint {
  parameterValue: number;
  fusionPowerW: number;
  tripleProduct: number;
  confinementTimeS: number;
  estimatedQ: number;
}

export interface FusionScalingResult {
  reactorType: FusionReactorType;
  fuelCycle: FusionFuelCycle;
  parameter: string;
  range: { min: number; max: number };
  points: ScalingPoint[];
  scalingExponent: number;
  interpretation: string;
}

// Fusion Drive API endpoints
export const fusionDrive = {
  // Get all reactor types
  getReactorTypes: () =>
    request<FusionReactorTypeInfo[]>('/api/vacuum-simulations/fusion/reactor-types'),

  // Get all fuel cycles
  getFuelCycles: () =>
    request<FusionFuelCycleInfo[]>('/api/vacuum-simulations/fusion/fuel-cycles'),

  // Analyze a fusion reactor configuration
  analyze: (config: Partial<FusionReactorConfig>) =>
    request<FusionAnalysisResult>('/api/vacuum-simulations/fusion/analyze', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  // Compare reactor types
  compareReactors: (params?: { fuelCycle?: FusionFuelCycle; temperatureKev?: number; densityM3?: number }) =>
    request<{
      parameters: { fuelCycle: string; temperatureKev: number; densityM3: number };
      reactors: FusionReactorComparison[];
      recommendation: string;
      experimentalOptions: FusionReactorComparison[];
    }>('/api/vacuum-simulations/fusion/compare-reactors', {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    }),

  // Compare fuel cycles
  compareFuels: (reactorType?: FusionReactorType) =>
    request<{
      reactorType: string;
      fuels: FusionFuelComparison[];
      recommendedForPower: string;
      recommendedForPropulsion: string;
      recommendedForAneutronic: string;
    }>('/api/vacuum-simulations/fusion/compare-fuels', {
      method: 'POST',
      body: JSON.stringify({ reactorType }),
    }),

  // Lawson criterion analysis
  analyzeLawson: (params?: {
    fuelCycle?: FusionFuelCycle;
    temperatureKevMin?: number;
    temperatureKevMax?: number;
    numPoints?: number;
  }) =>
    request<LawsonAnalysisResult>('/api/vacuum-simulations/fusion/lawson', {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    }),

  // Scaling analysis
  analyzeScaling: (params: {
    reactorType?: FusionReactorType;
    fuelCycle?: FusionFuelCycle;
    parameter?: 'temperature' | 'density' | 'field' | 'radius';
    minValue?: number;
    maxValue?: number;
    numPoints?: number;
  }) =>
    request<FusionScalingResult>('/api/vacuum-simulations/fusion/scaling', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
};

// Knowledge graph endpoints
export const knowledge = {
  getGraph: () => request<GraphData>('/api/knowledge/graph'),
  getStats: () => request<KnowledgeStats>('/api/knowledge/stats'),
  searchNodes: (query: string) =>
    request<KnowledgeNode[]>(`/api/knowledge/search?q=${encodeURIComponent(query)}`),
  addNode: (node: AddNodeData) =>
    request<KnowledgeNode>('/api/knowledge/nodes', {
      method: 'POST',
      body: JSON.stringify(node),
    }),
  updateNode: (id: string, data: Partial<AddNodeData>) =>
    request<KnowledgeNode>(`/api/knowledge/nodes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteNode: (id: string) =>
    request<void>(`/api/knowledge/nodes/${id}`, {
      method: 'DELETE',
    }),
  linkNodes: (sourceId: string, targetId: string, type: string) =>
    request<KnowledgeEdge>('/api/knowledge/edges', {
      method: 'POST',
      body: JSON.stringify({ source_id: sourceId, target_id: targetId, type }),
    }),
  unlinkNodes: (edgeId: string) =>
    request<void>(`/api/knowledge/edges/${edgeId}`, {
      method: 'DELETE',
    }),
};

// Analytics endpoints
export const analytics = {
  getOverview: () => request<AnalyticsOverview>('/api/analytics/overview'),
  getUsageOverTime: (days?: number) =>
    request<UsageDataPoint[]>(`/api/analytics/usage${days ? `?days=${days}` : ''}`),
  getAgentUsage: () => request<AgentUsage[]>('/api/analytics/agents'),
  getCalculationStats: () => request<CalculationStats[]>('/api/analytics/calculations'),
};

// Settings endpoints
export const settings = {
  get: () => request<UserSettings>('/api/settings'),
  update: (data: Partial<UserSettings>) =>
    request<UserSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

// Insights endpoints
export const insights = {
  // Contradictions
  listContradictions: (severity?: string, status?: string) =>
    request<Contradiction[]>(
      `/api/insights/contradictions${severity || status ? '?' : ''}${
        severity ? `severity=${severity}` : ''
      }${severity && status ? '&' : ''}${status ? `status=${status}` : ''}`
    ),
  getContradiction: (id: string) =>
    request<Contradiction>(`/api/insights/contradictions/${id}`),
  createContradiction: (data: CreateContradictionData) =>
    request<Contradiction>('/api/insights/contradictions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateContradiction: (id: string, data: Partial<Contradiction>) =>
    request<Contradiction>(`/api/insights/contradictions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteContradiction: (id: string) =>
    request<null>(`/api/insights/contradictions/${id}`, {
      method: 'DELETE',
    }),

  // Ontological Candidates
  listCandidates: (category?: string, status?: string) =>
    request<OntologicalCandidate[]>(
      `/api/insights/candidates${category || status ? '?' : ''}${
        category ? `category=${category}` : ''
      }${category && status ? '&' : ''}${status ? `status=${status}` : ''}`
    ),
  createCandidate: (data: CreateCandidateData) =>
    request<OntologicalCandidate>('/api/insights/candidates', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCandidate: (id: string, data: Partial<OntologicalCandidate>) =>
    request<OntologicalCandidate>(`/api/insights/candidates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Research Unknowns
  listUnknowns: (level?: string, status?: string) =>
    request<ResearchUnknown[]>(
      `/api/insights/unknowns${level || status ? '?' : ''}${
        level ? `level=${level}` : ''
      }${level && status ? '&' : ''}${status ? `status=${status}` : ''}`
    ),
  createUnknown: (data: CreateUnknownData) =>
    request<ResearchUnknown>('/api/insights/unknowns', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateUnknown: (id: string, data: Partial<ResearchUnknown>) =>
    request<ResearchUnknown>(`/api/insights/unknowns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
};

// Vector search endpoints
export const vectors = {
  search: (query: string, collection?: string, limit?: number) =>
    request<VectorSearchResult[]>('/api/vectors/search', {
      method: 'POST',
      body: JSON.stringify({ query, collection, limit }),
    }),
  ingest: (data: VectorIngestData) =>
    request<{ id: string; collection: string }>('/api/vectors/ingest', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getCollections: () => request<VectorCollection[]>('/api/vectors/collections'),
};

// Messages endpoints
export const messages = {
  getHistory: (agent?: string, limit?: number) =>
    request<ChatMessage[]>(`/api/messages${agent ? `?agent=${agent}` : ''}${limit ? `&limit=${limit}` : ''}`),
  save: (data: { role: 'user' | 'assistant'; content: string; agentRole: string; metadata?: Record<string, unknown> }) =>
    request<ChatMessage>('/api/messages', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  clear: (agent?: string) =>
    request<null>(`/api/messages${agent ? `?agent=${agent}` : ''}`, {
      method: 'DELETE',
    }),
};

// Conversations endpoints
export const conversations = {
  list: () => request<Conversation[]>('/api/conversations'),
  get: (id: string) => request<ConversationWithMessages>(`/api/conversations/${id}`),
  create: (title?: string) =>
    request<Conversation>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  delete: (id: string) =>
    request<null>(`/api/conversations/${id}`, {
      method: 'DELETE',
    }),
  addMessage: (conversationId: string, data: { role: 'user' | 'assistant'; content: string; agentRole?: string }) =>
    request<ConversationMessage>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// Types
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentName?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}
export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'researcher' | 'viewer';
  created_at: string;
}

export interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  notifications: {
    email: boolean;
    push: boolean;
    research_updates: boolean;
    system_alerts: boolean;
  };
  api_keys: {
    anthropic: string;
    openai: string;
  };
  database: {
    postgres_url: string;
    neo4j_url: string;
    qdrant_url: string;
  };
}

export interface AgentInfo {
  id: string;
  name: string;
  role: string;
  status: 'idle' | 'working' | 'error';
  capabilities: string[];
  currentTask?: string;
}

export interface AgentMessage {
  id: string;
  agentId: string;
  type: 'request' | 'response' | 'status' | 'error';
  content: string;
  timestamp: string;
  agentName?: string;
  delegatedTo?: string;
}

export interface Project {
  id: string;
  name: string;
  title?: string;
  description: string;
  status: 'draft' | 'active' | 'completed' | 'archived';
  createdAt: string;
  created_at?: string;
  updatedAt: string;
  updated_at?: string;
  tags: string[];
  papers_count?: number;
  domainId?: 'physics' | 'biology' | 'chemistry' | 'materials_science' | 'earth_science' | 'interdisciplinary';
  subdomains?: string[];
}

export interface CreateProjectData {
  name: string;
  title?: string;
  description?: string;
  tags?: string[];
  domainId?: 'physics' | 'biology' | 'chemistry' | 'materials_science' | 'earth_science' | 'interdisciplinary';
  subdomains?: string[];
}

export interface Paper {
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
  publishedDate?: string;
  journal?: string;
  project_id: string;
  created_at: string;
  tags: string[];
}

export interface IngestPaperData {
  title: string;
  authors: string[];
  abstract: string;
  source: string;
  url?: string;
  tags?: string[];
}

export interface Document {
  id: string;
  projectId: string;
  title: string;
  content: string;
  type: 'paper' | 'note' | 'data' | 'simulation';
  createdAt: string;
  version: number;
}

export interface CreateDocumentData {
  projectId: string;
  title: string;
  content: string;
  type: 'paper' | 'note' | 'data' | 'simulation';
}

export type PlateShapeType = 'square' | 'rectangle' | 'triangle' | 'isosceles_triangle' | 'pentagon' | 'hexagon' | 'octagon' | 'circle' | 'ellipse';

export interface PlateShape {
  type: PlateShapeType;
  side_m?: number;
  width_m?: number;
  height_m?: number;
  base_m?: number;
  radius_m?: number;
  semi_major_m?: number;
  semi_minor_m?: number;
}

export interface CasimirParams {
  geometry: 'parallel_plate' | 'sphere_plate' | 'cylinder' | 'asymmetric_plates';
  gap_nm: number;
  material: string;
  temperature_k?: number;
  // Sphere-plate specific
  sphere_radius_nm?: number;
  // Cylinder specific
  inner_radius_nm?: number;
  outer_radius_nm?: number;
  length_nm?: number;
  // Asymmetric plates specific
  left_shape?: PlateShape;
  right_shape?: PlateShape;
}

export interface CasimirResult {
  id: string;
  geometry: string;
  gap_nm: number;
  gap_m: number;
  material: string;
  temperature_k: number;
  force_per_area_pa: number;
  energy_per_area_j_m2: number;
  // Field distribution for visualization (3D grid, row-major order)
  field_distribution?: number[];
  // Grid dimensions [nx, ny]
  field_dimensions?: [number, number];
  // Number of Z layers
  field_z_layers?: number;
  // Sphere-plate specific
  sphere_radius_m?: number;
  force_n?: number;
  force_corrected_n?: number;
  // Cylinder specific
  inner_radius_m?: number;
  outer_radius_m?: number;
  length_m?: number;
  pressure_pa?: number;
  // Asymmetric plates specific
  left_area_m2?: number;
  right_area_m2?: number;
  effective_area_m2?: number;
  total_force_n?: number;
  total_energy_j?: number;
  left_shape_type?: string;
  right_shape_type?: string;
}

export interface FDTDParams {
  name: string;
  nx: number;
  ny: number;
  nz?: number;
  dx_nm: number;
  steps: number;
  boundary?: 'pec' | 'pmc' | 'periodic' | 'abc';
}

export interface FDTDSimulation {
  id: string;
  name: string;
  parameters: {
    nx: number;
    ny: number;
    nz: number;
    dx: number;
    dt: number;
    steps: number;
    boundary: string;
  };
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress?: number;
  createdAt: string;
  completedAt?: string;
}

export interface Simulation {
  id: string;
  name: string;
  type: 'casimir' | 'fdtd';
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  parameters: Record<string, unknown>;
  config?: {
    nx?: number;
    ny?: number;
    nz?: number;
    dx_nm?: number;
    dt?: number;
    steps?: number;
    boundary?: string;
  };
  results?: {
    // Casimir results
    force_per_area_pa?: number;
    energy_per_area_j_m2?: number;
    gap_nm?: number;
    gap_m?: number;
    material?: string;
    temperature_k?: number;
    // Casimir field distribution (for all geometry types)
    field_distribution?: number[];
    field_z_layers?: number;
    // FDTD results
    max_e_field?: number;
    total_energy?: number;
    final_step?: number;
    simulation_time_s?: number;
    center_field_history?: number[];
    // 2D field snapshot at final time step (row-major order)
    field_snapshot?: number[];
    // Grid dimensions for field_snapshot [nx, ny]
    field_dimensions?: [number, number];
    // Multiple field snapshots for animation
    field_frames?: number[][];
    // Time values for each frame
    frame_times?: number[];
    elapsed_ms?: number;
  };
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface Material {
  name: string;
  description: string;
  model: string;
  omega_p?: number;
  gamma?: number;
}

export interface GraphData {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

export interface KnowledgeNode {
  id: string;
  label: string;
  type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
  properties: Record<string, unknown>;
  x?: number;
  y?: number;
}

export interface KnowledgeEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  properties: Record<string, unknown>;
}

export interface AddNodeData {
  label: string;
  type: 'concept' | 'paper' | 'author' | 'equation' | 'experiment';
  properties?: Record<string, unknown>;
}

export interface KnowledgeStats {
  total_nodes: number;
  total_edges: number;
  concepts: number;
  papers: number;
  authors: number;
  equations: number;
  experiments: number;
}

export interface AnalyticsOverview {
  total_queries: number;
  total_calculations: number;
  total_papers: number;
  active_agents: number;
  storage_used_gb: number;
  avg_response_time_ms: number;
}

export interface UsageDataPoint {
  date: string;
  queries: number;
  calculations: number;
}

export interface AgentUsage {
  agent: string;
  messages: number;
  avg_response_time: number;
}

export interface CalculationStats {
  type: string;
  count: number;
  percentage: number;
}

export interface VectorSearchResult {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  score: number;
}

export interface VectorIngestData {
  content: string;
  collection: string;
  metadata?: Record<string, unknown>;
}

export interface VectorCollection {
  name: string;
  count: number;
  dimensions: number;
}

export interface Conversation {
  id: string;
  title: string;
  lastMessageAt: string;
  messageCount: number;
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  agentRole?: string;
  content: string;
  createdAt: string;
}

export interface ConversationWithMessages extends Conversation {
  messages: ConversationMessage[];
}

// Insights types
export interface Contradiction {
  id: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  type: 'experimental' | 'theoretical' | 'methodological';
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  sources: unknown[];
  potentialResolutions: string[];
  relatedConcepts: string[];
  projectId?: string;
  discoveredAt: string;
}

export interface CreateContradictionData {
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  type: 'experimental' | 'theoretical' | 'methodological';
  sources?: unknown[];
  potentialResolutions?: string[];
  relatedConcepts?: string[];
  projectId?: string;
}

export interface OntologicalCandidate {
  id: string;
  name: string;
  description: string;
  category: 'entity' | 'process' | 'property' | 'relationship';
  status: 'proposed' | 'under_review' | 'accepted' | 'rejected';
  confidence: number;
  evidence: unknown[];
  implications: string[];
  experimentalTests: string[];
  proposedBy?: string;
  proposedAt: string;
}

export interface CreateCandidateData {
  name: string;
  description: string;
  category: 'entity' | 'process' | 'property' | 'relationship';
  confidence: number;
  evidence?: unknown[];
  implications?: string[];
  experimentalTests?: string[];
  proposedBy?: string;
  projectId?: string;
}

export interface ResearchUnknown {
  id: string;
  question: string;
  context: string;
  level: 'fundamental' | 'derived' | 'peripheral';
  status: 'open' | 'investigating' | 'partially_resolved' | 'resolved';
  relatedConcepts: string[];
  potentialApproaches: string[];
  parentId?: string;
  createdAt: string;
}

export interface CreateUnknownData {
  question: string;
  context: string;
  level: 'fundamental' | 'derived' | 'peripheral';
  relatedConcepts?: string[];
  potentialApproaches?: string[];
  parentId?: string;
  projectId?: string;
}

// Equation types
export type EquationDomain =
  | 'quantum_mechanics'
  | 'electromagnetism'
  | 'thermodynamics'
  | 'relativity'
  | 'classical_mechanics'
  | 'optics'
  | 'mathematics'
  | 'other';

export interface EquationVariable {
  symbol: string;
  name: string;
  unit?: string;
  description?: string;
}

export interface EquationConstant {
  symbol: string;
  name: string;
  value: number;
  unit?: string;
}

export interface Equation {
  id: string;
  name: string;
  latex: string;
  description: string;
  domain: EquationDomain;
  variables: EquationVariable[];
  constants: EquationConstant[];
  derivation?: string;
  assumptions: string[];
  applications: string[];
  relatedEquationIds: string[];
  tags: string[];
  source?: string;
  sourceUrl?: string;
  projectId?: string;
  createdBy?: string;
  isVerified: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEquationData {
  name: string;
  latex: string;
  description: string;
  domain: EquationDomain;
  variables?: EquationVariable[];
  constants?: EquationConstant[];
  derivation?: string;
  assumptions?: string[];
  applications?: string[];
  relatedEquationIds?: string[];
  tags?: string[];
  source?: string;
  sourceUrl?: string;
  projectId?: string;
}

export interface CommonEquation {
  name: string;
  latex: string;
  domain: string;
  description: string;
  variables: EquationVariable[];
  constants: EquationConstant[];
}

// Equations endpoints
export const equations = {
  list: (params?: { domain?: EquationDomain; projectId?: string; search?: string; tag?: string; limit?: number; offset?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.domain) searchParams.set('domain', params.domain);
    if (params?.projectId) searchParams.set('projectId', params.projectId);
    if (params?.search) searchParams.set('search', params.search);
    if (params?.tag) searchParams.set('tag', params.tag);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());
    const query = searchParams.toString();
    return request<Equation[]>(`/api/equations${query ? `?${query}` : ''}`);
  },
  get: (id: string) => request<Equation>(`/api/equations/${id}`),
  create: (data: CreateEquationData) =>
    request<Equation>('/api/equations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id: string, data: Partial<CreateEquationData> & { isVerified?: boolean }) =>
    request<Equation>(`/api/equations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  delete: (id: string) =>
    request<null>(`/api/equations/${id}`, { method: 'DELETE' }),
  getRelated: (id: string) => request<Equation[]>(`/api/equations/${id}/related`),
  getByDomain: (domain: EquationDomain) => request<Equation[]>(`/api/equations/domain/${domain}`),
  getCommonPhysics: () => request<CommonEquation[]>('/api/equations/common/physics'),
};

// Visualization types
export type VisualizationType = 'casimir_pressure' | 'fdtd_field' | 'casimir_sweep' | 'custom';
export type VisualizationFormat = 'vtk' | 'openfoam' | 'csv' | 'json';

export interface MeshData {
  points: number[][]; // [[x, y, z], ...]
  cells: number[][];  // [[p0, p1, p2, ...], ...]
  scalars: {
    name: string;
    values: number[];
  };
  vectors?: {
    name: string;
    values: number[][];
  };
}

export interface Visualization {
  id: string;
  name: string;
  description?: string;
  type: VisualizationType;
  format: VisualizationFormat;
  simulationId?: string;
  projectId?: string;
  meshData: MeshData;
  colorMap?: string;
  scalarRange?: [number, number];
  cameraPosition?: [number, number, number];
  metadata: Record<string, unknown>;
  thumbnail?: string;
  tags: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VisualizationListItem {
  id: string;
  name: string;
  description?: string;
  type: VisualizationType;
  format: VisualizationFormat;
  simulationId?: string;
  colorMap?: string;
  scalarRange?: [number, number];
  thumbnail?: string;
  tags: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVisualizationData {
  name: string;
  description?: string;
  type: VisualizationType;
  format?: VisualizationFormat;
  simulationId?: string;
  projectId?: string;
  meshData: MeshData;
  colorMap?: string;
  scalarRange?: [number, number];
  cameraPosition?: [number, number, number];
  metadata?: Record<string, unknown>;
  thumbnail?: string;
  tags?: string[];
  isPublic?: boolean;
}

export interface UpdateVisualizationData {
  name?: string;
  description?: string;
  colorMap?: string;
  scalarRange?: [number, number];
  cameraPosition?: [number, number, number];
  metadata?: Record<string, unknown>;
  thumbnail?: string;
  tags?: string[];
  isPublic?: boolean;
}

// Paper Analysis types
export interface PaperComparison {
  paper1: Paper;
  paper2: Paper;
  similarity: number;
  sharedConcepts: string[];
  methodologicalDifferences: string[];
  potentialContradictions: string[];
  synthesisOpportunities: string[];
  aiAnalysis?: {
    summary: string;
    keyDifferences: string[];
    complementaryFindings: string[];
    researchGaps: string[];
    futureDirections: string[];
  };
}

export interface PaperCluster {
  id: number;
  name: string;
  papers: Paper[];
  centroidPaperId?: string;
  topicKeywords: string[];
}

export interface ClusterResult {
  algorithm: 'kmeans' | 'hierarchical';
  numClusters: number;
  clusters: PaperCluster[];
}

export interface SimilarPaper {
  paper: Paper;
  similarity: number;
}

export interface PaperSimilarity {
  paperId1: string;
  paperId2: string;
  similarity: number;
  calculatedAt: string;
}

export interface GeneratedInsight {
  type: 'hypothesis' | 'research_gap' | 'synthesis' | 'contradiction';
  title: string;
  description: string;
  confidence: number;
  supportingPapers: string[];
  suggestedExperiments?: string[];
}

export interface InsightGenerationResult {
  projectId: string;
  papersAnalyzed: number;
  insights: GeneratedInsight[];
  savedCount?: number;
}

export interface DetectedContradiction {
  paper1Id: string;
  paper1Title: string;
  paper2Id: string;
  paper2Title: string;
  claim1: string;
  claim2: string;
  severity: 'high' | 'medium' | 'low';
  context: string;
  suggestedResolution?: string;
}

// Paper analysis endpoints
export const paperAnalysis = {
  // Compare two papers
  compare: (paperId1: string, paperId2: string, includeAiAnalysis = true) =>
    request<PaperComparison>('/api/papers/compare', {
      method: 'POST',
      body: JSON.stringify({ paperId1, paperId2, includeAiAnalysis }),
    }),

  // Compare a paper to all papers in a project
  compareToProject: (paperId: string, projectId: string) =>
    request<{ comparisons: PaperComparison[] }>(`/api/papers/compare/${paperId}/to-project/${projectId}`),

  // Cluster papers in a project
  cluster: (projectId: string, numClusters = 5, algorithm: 'kmeans' | 'hierarchical' = 'kmeans') =>
    request<ClusterResult>(`/api/papers/cluster/${projectId}`, {
      method: 'POST',
      body: JSON.stringify({ numClusters, algorithm }),
    }),

  // Find similar papers
  findSimilar: (paperId: string, limit = 10, projectOnly = false) => {
    const params = new URLSearchParams({
      limit: limit.toString(),
      projectOnly: projectOnly.toString(),
    });
    return request<{ results: SimilarPaper[] }>(`/api/papers/similar/${paperId}?${params}`);
  },

  // Semantic search
  search: (query: string, projectId?: string, limit = 20) => {
    const params = new URLSearchParams({ q: query, limit: limit.toString() });
    if (projectId) params.set('projectId', projectId);
    return request<{ results: Array<{ paper: Paper; score: number }> }>(`/api/papers/search?${params}`);
  },

  // Generate insights from papers
  generateInsights: (projectId: string, focusAreas?: string[], autoSave = false) =>
    request<InsightGenerationResult>(`/api/papers/generate-insights/${projectId}`, {
      method: 'POST',
      body: JSON.stringify({ focusAreas, autoSave }),
    }),

  // Detect contradictions in project
  detectContradictions: (projectId: string) =>
    request<{ contradictions: DetectedContradiction[] }>(`/api/papers/detect-contradictions/${projectId}`, {
      method: 'POST',
    }),

  // Get stored similarities for a paper
  getSimilarities: (paperId: string) =>
    request<{ similarities: PaperSimilarity[] }>(`/api/papers/similarities/${paperId}`),

  // Calculate all similarities in a project
  calculateAllSimilarities: (projectId: string) =>
    request<{ processed: number; similarities: PaperSimilarity[] }>(`/api/papers/calculate-all-similarities/${projectId}`, {
      method: 'POST',
    }),
};

// OpenFOAM export response type
export interface OpenFOAMExport {
  format: 'openfoam';
  files: Record<string, string>;
  instructions: string;
}

// Visualization stream data type
export interface VisualizationStreamData {
  buffers: {
    positions: number[];
    indices: number[];
    scalars: number[];
  };
  metadata: {
    numPoints: number;
    numCells: number;
    scalarName: string;
    scalarRange: [number, number];
    colorMap: string;
    cameraPosition?: [number, number, number];
  };
}

// Visualizations endpoints
export const visualizations = {
  list: (params?: { simulationId?: string; type?: VisualizationType; limit?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.simulationId) searchParams.set('simulationId', params.simulationId);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    const query = searchParams.toString();
    return request<VisualizationListItem[]>(`/api/visualizations${query ? `?${query}` : ''}`);
  },
  get: (id: string) => request<Visualization>(`/api/visualizations/${id}`),
  create: (data: CreateVisualizationData) =>
    request<{ id: string; name: string; type: VisualizationType; createdAt: string }>('/api/visualizations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id: string, data: UpdateVisualizationData) =>
    request<{ id: string; name: string; updatedAt: string }>(`/api/visualizations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  delete: (id: string) =>
    request<null>(`/api/visualizations/${id}`, { method: 'DELETE' }),
  // Export URLs and functions
  exportVTK: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/vtk`,
  exportCSV: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/csv`,
  exportParaViewScript: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/paraview-state`,
  exportOpenFOAM: (id: string) =>
    request<OpenFOAMExport>(`/api/visualizations/${id}/export/openfoam`),
  getStreamData: (id: string) =>
    request<VisualizationStreamData>(`/api/visualizations/${id}/stream`),
  createFromSimulation: (simulationId: string) =>
    request<{ id: string; name: string; type: VisualizationType; createdAt: string }>(
      `/api/visualizations/from-simulation/${simulationId}`,
      { method: 'POST' }
    ),
};

// External Papers types
export interface FetchedPaper {
  title: string;
  authors: string[];
  abstract: string;
  source: 'arxiv' | 'pubmed' | 'doi' | 'crossref';
  url: string;
  pdfUrl?: string;
  arxivId?: string;
  doi?: string;
  pubmedId?: string;
  publishedDate?: string;
  journal?: string;
  categories?: string[];
  citations?: number;
}

export interface ExternalSearchResult {
  results: FetchedPaper[];
  counts: {
    arxiv: number;
    pubmed: number;
    crossref: number;
    total: number;
  };
}

export interface ImportResult {
  imported: Array<{ id: string; title: string; pdfStored: boolean; alreadyExists: boolean }>;
  failed: Array<{ title: string; error: string }>;
  summary: {
    total: number;
    imported: number;
    alreadyExisted: number;
    pdfsStored: number;
    failed: number;
  };
}

// External Papers API - search and import from arXiv, PubMed, CrossRef
export const externalPapers = {
  // Search across multiple sources
  search: (query: string, options?: {
    sources?: ('arxiv' | 'pubmed' | 'crossref')[];
    maxResults?: number;
    sortBy?: 'relevance' | 'date'
  }) =>
    request<ExternalSearchResult>('/api/external-papers/search', {
      method: 'POST',
      body: JSON.stringify({ query, ...options }),
    }),

  // Search specific sources
  searchArxiv: (query: string, max = 20) =>
    request<FetchedPaper[]>(`/api/external-papers/search/arxiv?q=${encodeURIComponent(query)}&max=${max}`),

  searchPubmed: (query: string, max = 20) =>
    request<FetchedPaper[]>(`/api/external-papers/search/pubmed?q=${encodeURIComponent(query)}&max=${max}`),

  searchCrossref: (query: string, max = 20) =>
    request<FetchedPaper[]>(`/api/external-papers/search/crossref?q=${encodeURIComponent(query)}&max=${max}`),

  // Lookup by identifier
  lookupDoi: (doi: string) =>
    request<FetchedPaper>(`/api/external-papers/lookup/doi/${encodeURIComponent(doi)}`),

  lookupArxiv: (arxivId: string) =>
    request<FetchedPaper>(`/api/external-papers/lookup/arxiv/${encodeURIComponent(arxivId)}`),

  // Import papers to project
  import: (projectId: string, papers: FetchedPaper[], downloadPdfs = true) =>
    request<ImportResult>('/api/external-papers/import', {
      method: 'POST',
      body: JSON.stringify({ projectId, papers, downloadPdfs }),
    }),

  // Get PDF for a paper
  getPdf: (paperId: string) =>
    request<{ type: 'local' | 'external'; url: string; pdfUrl?: string | null }>(`/api/external-papers/${paperId}/pdf`),

  // Download PDF for existing paper
  downloadPdf: (paperId: string) =>
    request<{ message: string; pdfPath?: string; alreadyStored?: boolean }>(`/api/external-papers/${paperId}/download-pdf`, {
      method: 'POST',
    }),

  // Delete paper (including PDF)
  delete: (paperId: string) =>
    request<null>(`/api/external-papers/${paperId}`, { method: 'DELETE' }),
};

// Helper to get PDF viewer URL
export function getPdfViewerUrl(paperId: string): string {
  return `${API_BASE}/api/external-papers/${paperId}/pdf`;
}

// Hypothesis types
export type HypothesisStatus = 'draft' | 'proposed' | 'testing' | 'validated' | 'refuted' | 'refined' | 'archived';
export type HypothesisConfidenceLevel = 'speculative' | 'plausible' | 'probable' | 'highly_likely' | 'confirmed';
export type HypothesisOrigin = 'manual' | 'ai_generated' | 'paper_derived' | 'experiment_derived' | 'synthesis';

export interface ExperimentalPrediction {
  id: string;
  description: string;
  measurableOutcome: string;
  expectedRange?: { min: number; max: number; unit: string };
  status: 'untested' | 'in_progress' | 'confirmed' | 'refuted' | 'inconclusive';
  testResults?: string;
  testedAt?: string;
}

export interface HypothesisEvidence {
  id: string;
  type: 'supporting' | 'contradicting' | 'neutral';
  source: 'paper' | 'experiment' | 'simulation' | 'observation' | 'calculation';
  sourceId?: string;
  sourceTitle: string;
  description: string;
  weight: number; // 0-1 confidence weight
  addedAt: string;
}

export interface HypothesisRelation {
  id: string;
  targetHypothesisId: string;
  targetHypothesisTitle: string;
  type: 'builds_on' | 'contradicts' | 'refines' | 'alternative_to' | 'implies' | 'derived_from';
  description?: string;
}

export interface Hypothesis {
  id: string;
  title: string;
  statement: string;
  description: string;
  domain: EquationDomain;
  status: HypothesisStatus;
  confidence: number; // 0-1
  confidenceLevel: HypothesisConfidenceLevel;
  origin: HypothesisOrigin;
  // Core scientific content
  assumptions: string[];
  predictions: ExperimentalPrediction[];
  mathematicalFormulation?: string; // LaTeX
  theoreticalBasis: string;
  // Evidence and relations
  evidence: HypothesisEvidence[];
  relations: HypothesisRelation[];
  // Metadata
  tags: string[];
  keywords: string[];
  supportingPaperIds: string[];
  relatedEquationIds: string[];
  projectId?: string;
  createdBy?: string;
  // AI generation metadata
  aiGeneratedFrom?: {
    paperIds: string[];
    focusAreas: string[];
    model: string;
    prompt?: string;
  };
  // Timestamps
  createdAt: string;
  updatedAt: string;
  statusHistory: Array<{
    status: HypothesisStatus;
    changedAt: string;
    reason?: string;
  }>;
}

export interface CreateHypothesisData {
  title: string;
  statement: string;
  description: string;
  domain: EquationDomain;
  status?: HypothesisStatus;
  confidence?: number;
  origin?: HypothesisOrigin;
  assumptions?: string[];
  predictions?: Omit<ExperimentalPrediction, 'id'>[];
  mathematicalFormulation?: string;
  theoreticalBasis?: string;
  tags?: string[];
  keywords?: string[];
  supportingPaperIds?: string[];
  relatedEquationIds?: string[];
  projectId?: string;
  aiGeneratedFrom?: {
    paperIds: string[];
    focusAreas: string[];
    model: string;
    prompt?: string;
  };
}

export interface UpdateHypothesisData extends Partial<CreateHypothesisData> {
  statusChangeReason?: string;
}

export interface HypothesisGenerationRequest {
  projectId: string;
  paperIds?: string[];
  focusAreas?: string[];
  domains?: EquationDomain[];
  style?: 'conservative' | 'balanced' | 'speculative';
  maxHypotheses?: number;
  includeExisting?: boolean;
  buildOnHypothesisIds?: string[];
}

export interface GeneratedHypothesis {
  title: string;
  statement: string;
  description: string;
  domain: EquationDomain;
  confidence: number;
  confidenceLevel: HypothesisConfidenceLevel;
  assumptions: string[];
  predictions: Omit<ExperimentalPrediction, 'id' | 'status' | 'testedAt' | 'testResults'>[];
  mathematicalFormulation?: string;
  theoreticalBasis: string;
  tags: string[];
  keywords: string[];
  supportingPaperIds: string[];
  reasoning: string;
}

export interface HypothesisGenerationResult {
  projectId: string;
  papersAnalyzed: number;
  hypotheses: GeneratedHypothesis[];
  generationMetadata: {
    model: string;
    focusAreas: string[];
    style: string;
    timestamp: string;
  };
}

export interface HypothesisTestResult {
  hypothesisId: string;
  predictionId: string;
  status: 'confirmed' | 'refuted' | 'inconclusive';
  testResults: string;
  confidence?: number;
  suggestedStatusChange?: HypothesisStatus;
}

// Hypotheses API endpoints
export const hypotheses = {
  // List hypotheses with filters
  list: (params?: {
    projectId?: string;
    status?: HypothesisStatus;
    domain?: EquationDomain;
    origin?: HypothesisOrigin;
    search?: string;
    minConfidence?: number;
    limit?: number;
    offset?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.projectId) searchParams.set('projectId', params.projectId);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.domain) searchParams.set('domain', params.domain);
    if (params?.origin) searchParams.set('origin', params.origin);
    if (params?.search) searchParams.set('search', params.search);
    if (params?.minConfidence) searchParams.set('minConfidence', params.minConfidence.toString());
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());
    const query = searchParams.toString();
    return request<Hypothesis[]>(`/api/hypotheses${query ? `?${query}` : ''}`);
  },

  // Get single hypothesis
  get: (id: string) => request<Hypothesis>(`/api/hypotheses/${id}`),

  // Create hypothesis
  create: (data: CreateHypothesisData) =>
    request<Hypothesis>('/api/hypotheses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Update hypothesis
  update: (id: string, data: UpdateHypothesisData) =>
    request<Hypothesis>(`/api/hypotheses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Delete hypothesis
  delete: (id: string) =>
    request<null>(`/api/hypotheses/${id}`, { method: 'DELETE' }),

  // Change status with reason
  updateStatus: (id: string, status: HypothesisStatus, reason?: string) =>
    request<Hypothesis>(`/api/hypotheses/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  // Add evidence
  addEvidence: (id: string, evidence: Omit<HypothesisEvidence, 'id' | 'addedAt'>) =>
    request<Hypothesis>(`/api/hypotheses/${id}/evidence`, {
      method: 'POST',
      body: JSON.stringify(evidence),
    }),

  // Remove evidence
  removeEvidence: (hypothesisId: string, evidenceId: string) =>
    request<Hypothesis>(`/api/hypotheses/${hypothesisId}/evidence/${evidenceId}`, {
      method: 'DELETE',
    }),

  // Add prediction
  addPrediction: (id: string, prediction: Omit<ExperimentalPrediction, 'id' | 'status'>) =>
    request<Hypothesis>(`/api/hypotheses/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(prediction),
    }),

  // Update prediction test result
  updatePrediction: (hypothesisId: string, predictionId: string, result: HypothesisTestResult) =>
    request<Hypothesis>(`/api/hypotheses/${hypothesisId}/predictions/${predictionId}`, {
      method: 'PATCH',
      body: JSON.stringify(result),
    }),

  // Add relation
  addRelation: (id: string, relation: Omit<HypothesisRelation, 'id' | 'targetHypothesisTitle'>) =>
    request<Hypothesis>(`/api/hypotheses/${id}/relations`, {
      method: 'POST',
      body: JSON.stringify(relation),
    }),

  // Remove relation
  removeRelation: (hypothesisId: string, relationId: string) =>
    request<Hypothesis>(`/api/hypotheses/${hypothesisId}/relations/${relationId}`, {
      method: 'DELETE',
    }),

  // AI Theory Generation
  generate: (params: HypothesisGenerationRequest) =>
    request<HypothesisGenerationResult>('/api/hypotheses/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Save generated hypothesis
  saveGenerated: (projectId: string, hypothesis: GeneratedHypothesis) =>
    request<Hypothesis>('/api/hypotheses/save-generated', {
      method: 'POST',
      body: JSON.stringify({ projectId, hypothesis }),
    }),

  // Get related hypotheses
  getRelated: (id: string) =>
    request<Hypothesis[]>(`/api/hypotheses/${id}/related`),

  // Get hypotheses by paper
  getByPaper: (paperId: string) =>
    request<Hypothesis[]>(`/api/hypotheses/by-paper/${paperId}`),

  // Get validation metrics
  getMetrics: (projectId?: string) =>
    request<{
      total: number;
      byStatus: Record<HypothesisStatus, number>;
      byDomain: Record<string, number>;
      byOrigin: Record<HypothesisOrigin, number>;
      avgConfidence: number;
      validationRate: number;
      recentActivity: Array<{
        hypothesisId: string;
        title: string;
        action: string;
        timestamp: string;
      }>;
    }>(`/api/hypotheses/metrics${projectId ? `?projectId=${projectId}` : ''}`),

  // Refine hypothesis with AI
  refine: (id: string, feedback: string) =>
    request<GeneratedHypothesis>(`/api/hypotheses/${id}/refine`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    }),

  // Generate experimental design for testing
  generateExperimentDesign: (id: string, predictionId?: string) =>
    request<{
      hypothesisId: string;
      experimentalDesign: {
        title: string;
        objective: string;
        methodology: string;
        requiredEquipment: string[];
        procedure: string[];
        expectedResults: string;
        controlVariables: string[];
        independentVariables: string[];
        dependentVariables: string[];
        safetyConsiderations: string[];
        estimatedDuration: string;
      };
    }>(`/api/hypotheses/${id}/experiment-design`, {
      method: 'POST',
      body: JSON.stringify({ predictionId }),
    }),
};
