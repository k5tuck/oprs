const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';
const SIMULATION_API_URL = process.env.NEXT_PUBLIC_SIMULATION_API_URL ?? 'http://localhost:8082';

// ============== Auth Types ==============

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'researcher' | 'viewer';
  created_at: string;
}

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
  options?: RequestInit,
  baseUrl: string = API_BASE
): Promise<ApiResponse<T>> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${baseUrl}${endpoint}`, {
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

// ============== Types ==============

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
  sphere_radius_nm?: number;
  inner_radius_nm?: number;
  outer_radius_nm?: number;
  length_nm?: number;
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
  field_distribution?: number[];
  field_dimensions?: [number, number];
  field_z_layers?: number;
  sphere_radius_m?: number;
  force_n?: number;
  force_corrected_n?: number;
  inner_radius_m?: number;
  outer_radius_m?: number;
  length_m?: number;
  pressure_pa?: number;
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

export interface Simulation {
  id: string;
  name: string;
  type: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  parameters: Record<string, unknown>;
  config?: Record<string, unknown>;
  results?: {
    force_per_area_pa?: number;
    energy_per_area_j_m2?: number;
    gap_nm?: number;
    gap_m?: number;
    material?: string;
    temperature_k?: number;
    field_distribution?: number[];
    field_z_layers?: number;
    max_e_field?: number;
    total_energy?: number;
    simulation_time_s?: number;
    center_field_history?: number[];
    field_snapshot?: number[];
    field_dimensions?: [number, number];
    field_frames?: number[][];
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

export interface VacuumFieldParams {
  name: string;
  gridResolution?: number;
  massDistribution?: 'spherical' | 'toroidal' | 'cylindrical' | 'custom';
  mass?: number;
  fieldExtent?: number;
  projectId?: string;
}

export interface WarpMetricParams {
  name: string;
  bubbleRadius?: number;
  wallThickness?: number;
  velocity?: number;
  gridPoints?: number;
  projectId?: string;
}

export interface ExperimentTemplate {
  id: string;
  name: string;
  type: string;
  description: string;
  defaultParams: Record<string, unknown>;
}

export type VisualizationType = 'casimir_pressure' | 'fdtd_field' | 'casimir_sweep' | 'vacuum_field' | 'warp_metric' | 'custom';
export type VisualizationFormat = 'vtk' | 'openfoam' | 'csv' | 'json';

export interface MeshData {
  points: number[][];
  cells: number[][];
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

// ============== Simulation Endpoints (via OPRS API Gateway) ==============

export const simulations = {
  list: (type?: string) =>
    request<Simulation[]>(`/api/simulations${type ? `?type=${type}` : ''}`),

  get: (id: string) =>
    request<Simulation>(`/api/simulations/fdtd/${id}`),

  delete: (id: string) =>
    request<null>(`/api/simulations/${id}`, { method: 'DELETE' }),

  calculateCasimir: (params: CasimirParams) =>
    request<CasimirResult>('/api/simulations/casimir', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  createFDTD: (params: FDTDParams) =>
    request<Simulation>('/api/simulations/fdtd', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getFDTD: (id: string) =>
    request<Simulation>(`/api/simulations/fdtd/${id}`),

  listFDTD: () =>
    request<Simulation[]>('/api/simulations/fdtd'),

  getMaterials: () =>
    request<Material[]>('/api/simulations/materials'),

  getGeometries: () =>
    request<Array<{ id: string; name: string; description: string }>>('/api/simulations/geometries'),

  getPlateShapes: () =>
    request<Array<{ id: string; name: string; description: string; parameters: string[] }>>('/api/simulations/plate-shapes'),
};

// ============== Vacuum Simulations (via OPRS API Gateway) ==============

export const vacuumSimulations = {
  health: () =>
    request<{ status: string; simulationApi: unknown }>('/api/vacuum-simulations/health'),

  list: (type?: string) =>
    request<Simulation[]>(`/api/vacuum-simulations${type ? `?type=${type}` : ''}`),

  get: (id: string) =>
    request<Simulation>(`/api/vacuum-simulations/${id}`),

  delete: (id: string) =>
    request<null>(`/api/vacuum-simulations/${id}`, { method: 'DELETE' }),

  createVacuumField: (params: VacuumFieldParams) =>
    request<Simulation>('/api/vacuum-simulations/vacuum-field', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  createWarpMetric: (params: WarpMetricParams) =>
    request<Simulation>('/api/vacuum-simulations/warp-metric', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  computeGeodesic: (params: Record<string, unknown>) =>
    request<unknown>('/api/vacuum-simulations/geodesic', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  computeSpacetime: (params: Record<string, unknown>) =>
    request<unknown>('/api/vacuum-simulations/spacetime', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getTemplates: () =>
    request<ExperimentTemplate[]>('/api/vacuum-simulations/templates'),
};

// ============== Visualizations (via OPRS API) ==============

export const visualizations = {
  list: (params?: { simulationId?: string; type?: VisualizationType; limit?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.simulationId) searchParams.set('simulationId', params.simulationId);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    const query = searchParams.toString();
    return request<Visualization[]>(`/api/visualizations${query ? `?${query}` : ''}`);
  },

  get: (id: string) =>
    request<Visualization>(`/api/visualizations/${id}`),

  create: (data: CreateVisualizationData) =>
    request<{ id: string; name: string; type: VisualizationType; createdAt: string }>('/api/visualizations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<null>(`/api/visualizations/${id}`, { method: 'DELETE' }),

  exportVTK: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/vtk`,

  exportCSV: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/csv`,

  exportOpenFOAM: (id: string) =>
    request<{ format: string; files: Record<string, string>; instructions: string }>(`/api/visualizations/${id}/export/openfoam`),

  exportParaViewScript: (id: string) =>
    `${API_BASE}/api/visualizations/${id}/export/paraview-state`,

  createFromSimulation: (simulationId: string) =>
    request<{ id: string; name: string; type: VisualizationType; createdAt: string }>(
      `/api/visualizations/from-simulation/${simulationId}`,
      { method: 'POST' }
    ),
};

// ============== Direct Simulation API Access (for real-time/streaming) ==============

export const directSimulationApi = {
  health: () =>
    request<unknown>('/health', undefined, SIMULATION_API_URL),

  computeVacuumField: (params: Record<string, unknown>) =>
    request<unknown>('/api/v1/vacuum-field/compute', {
      method: 'POST',
      body: JSON.stringify(params),
    }, SIMULATION_API_URL),

  computeWarpMetric: (params: Record<string, unknown>) =>
    request<unknown>('/api/v1/warp-metric/compute', {
      method: 'POST',
      body: JSON.stringify(params),
    }, SIMULATION_API_URL),

  computeGeodesic: (params: Record<string, unknown>) =>
    request<unknown>('/api/v1/geodesic/compute', {
      method: 'POST',
      body: JSON.stringify(params),
    }, SIMULATION_API_URL),

  computeSpacetime: (params: Record<string, unknown>) =>
    request<unknown>('/api/v1/spacetime/compute', {
      method: 'POST',
      body: JSON.stringify(params),
    }, SIMULATION_API_URL),
};

// ============== Auth Endpoints ==============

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
