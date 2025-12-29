/**
 * AI Tools Registry - Comprehensive tools for full OPRS/Sim feature access
 *
 * This module provides all the tools necessary for AI agents to interact with:
 * - Simulations (Casimir, FDTD, Vacuum, Warp Metric)
 * - Project Management (CRUD operations)
 * - Paper Search (arXiv, PubMed, Crossref)
 * - Knowledge Graph queries
 * - Hypothesis Management
 * - Equation Management
 * - Experiment Comparison
 * - Analytics & Visualization
 */

import type { ToolDefinition } from '../agents/base-agent';

// API base URL - configurable via environment
const getApiBase = () => process.env.API_BASE_URL ?? 'http://localhost:8080';

/**
 * Helper function to make API calls
 */
async function apiCall(endpoint: string, options: RequestInit = {}): Promise<unknown> {
  const apiBase = getApiBase();
  const response = await fetch(`${apiBase}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API call failed: ${response.status} - ${errorText}`);
  }

  return response.json();
}

// ============================================================================
// SIMULATION TOOLS
// ============================================================================

export const simulationTools: ToolDefinition[] = [
  // --- Casimir Simulations ---
  {
    name: 'run_casimir_simulation',
    description: `Run a Casimir force simulation. Calculates vacuum fluctuation forces between surfaces.

Supported geometries:
- parallel_plate: Two infinite parallel plates
- sphere_plate: Sphere above an infinite plate (uses Proximity Force Approximation)
- cylinder: Two coaxial cylindrical shells
- asymmetric_plates: Two plates with different shapes (supports polygons, circles, ellipses)

Materials: perfect_conductor, gold, aluminum, silver, copper

Returns force/energy calculations with the simulation stored for later retrieval.`,
    inputSchema: {
      type: 'object',
      properties: {
        geometry: {
          type: 'string',
          enum: ['parallel_plate', 'sphere_plate', 'cylinder', 'asymmetric_plates'],
          description: 'Geometry configuration for the Casimir calculation',
        },
        gap_nm: {
          type: 'number',
          description: 'Gap distance between surfaces in nanometers (1-1000000)',
        },
        material: {
          type: 'string',
          enum: ['perfect_conductor', 'gold', 'aluminum', 'silver', 'copper'],
          description: 'Material type for the surfaces',
        },
        temperature_k: {
          type: 'number',
          description: 'Temperature in Kelvin. Use 0 for quantum limit (T=0)',
          default: 0,
        },
        projectId: {
          type: 'string',
          description: 'Optional project ID to associate this simulation with',
        },
        // Sphere-plate specific
        sphere_radius_nm: {
          type: 'number',
          description: 'Sphere radius in nanometers (for sphere_plate geometry)',
        },
        // Cylinder specific
        inner_radius_nm: {
          type: 'number',
          description: 'Inner cylinder radius in nanometers (for cylinder geometry)',
        },
        outer_radius_nm: {
          type: 'number',
          description: 'Outer cylinder radius in nanometers (for cylinder geometry)',
        },
        length_nm: {
          type: 'number',
          description: 'Cylinder length in nanometers (for cylinder geometry)',
        },
        // Asymmetric plates specific
        left_shape: {
          type: 'object',
          description: 'Left plate shape configuration (for asymmetric_plates). Type can be: square, rectangle, triangle, pentagon, hexagon, octagon, circle, ellipse',
        },
        right_shape: {
          type: 'object',
          description: 'Right plate shape configuration (for asymmetric_plates)',
        },
      },
      required: ['geometry', 'gap_nm', 'material'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/simulations/casimir', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Casimir simulation failed',
        };
      }
    },
  },

  // --- FDTD Simulations ---
  {
    name: 'run_fdtd_simulation',
    description: `Run an FDTD (Finite-Difference Time-Domain) electromagnetic simulation.

This simulates electromagnetic field propagation using the Yee algorithm.
The simulation runs asynchronously - use get_simulation to check status and retrieve results.

Boundary conditions:
- pec: Perfect Electric Conductor
- pmc: Perfect Magnetic Conductor
- periodic: Periodic boundaries
- abc: Absorbing Boundary Condition (default)`,
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Descriptive name for this simulation',
        },
        nx: {
          type: 'number',
          description: 'Grid size in x-direction (10-500)',
        },
        ny: {
          type: 'number',
          description: 'Grid size in y-direction (10-500)',
        },
        nz: {
          type: 'number',
          description: 'Grid size in z-direction (1-100, optional for 2D)',
        },
        dx_nm: {
          type: 'number',
          description: 'Grid spacing in nanometers',
        },
        steps: {
          type: 'number',
          description: 'Number of time steps to simulate (1-10000)',
        },
        boundary: {
          type: 'string',
          enum: ['pec', 'pmc', 'periodic', 'abc'],
          description: 'Boundary condition type',
          default: 'abc',
        },
        projectId: {
          type: 'string',
          description: 'Optional project ID to associate this simulation with',
        },
      },
      required: ['name', 'nx', 'ny', 'dx_nm', 'steps'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/simulations/fdtd', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'FDTD simulation failed',
        };
      }
    },
  },

  // --- Vacuum Field Simulations ---
  {
    name: 'run_vacuum_field_simulation',
    description: `Run a vacuum field simulation to compute vacuum energy density around a mass distribution.

Mass distributions:
- spherical: Spherical mass distribution
- toroidal: Toroidal (donut-shaped) distribution
- cylindrical: Cylindrical distribution
- custom: Custom distribution`,
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Descriptive name for this simulation',
        },
        gridResolution: {
          type: 'number',
          description: 'Grid resolution (32-512)',
          default: 128,
        },
        massDistribution: {
          type: 'string',
          enum: ['spherical', 'toroidal', 'cylindrical', 'custom'],
          description: 'Type of mass distribution',
          default: 'spherical',
        },
        mass: {
          type: 'number',
          description: 'Mass in kilograms',
          default: 1e-10,
        },
        fieldExtent: {
          type: 'number',
          description: 'Field extent in meters',
          default: 1e-6,
        },
        projectId: {
          type: 'string',
          description: 'Optional project ID',
        },
      },
      required: ['name'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/vacuum-field', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Vacuum field simulation failed',
        };
      }
    },
  },

  // --- Warp Metric Simulations ---
  {
    name: 'run_warp_metric_simulation',
    description: `Run an Alcubierre warp metric simulation.

Simulates the spacetime geometry of an Alcubierre warp bubble configuration.
Used for studying theoretical faster-than-light travel concepts.`,
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Descriptive name for this simulation',
        },
        bubbleRadius: {
          type: 'number',
          description: 'Warp bubble radius in meters (1-100)',
          default: 10,
        },
        wallThickness: {
          type: 'number',
          description: 'Bubble wall thickness in meters',
          default: 1,
        },
        velocity: {
          type: 'number',
          description: 'Bubble velocity as fraction of speed of light (0-1)',
          default: 0.1,
        },
        gridPoints: {
          type: 'number',
          description: 'Number of grid points (50-1000)',
          default: 200,
        },
        projectId: {
          type: 'string',
          description: 'Optional project ID',
        },
      },
      required: ['name'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/warp-metric', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Warp metric simulation failed',
        };
      }
    },
  },

  // --- Get Simulation ---
  {
    name: 'get_simulation',
    description: 'Get details and results of a simulation by its ID. Use this to check status and retrieve results of async simulations.',
    inputSchema: {
      type: 'object',
      properties: {
        simulationId: {
          type: 'string',
          description: 'The simulation ID to retrieve',
        },
      },
      required: ['simulationId'],
    },
    execute: async (input) => {
      const { simulationId } = input as { simulationId: string };
      try {
        const result = await apiCall(`/api/simulations/${simulationId}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get simulation',
        };
      }
    },
  },

  // --- List Simulations ---
  {
    name: 'list_simulations',
    description: 'List all simulations, optionally filtered by type. Returns recent simulations with their status and parameters.',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['casimir', 'fdtd', 'vacuum-field', 'warp-metric'],
          description: 'Filter by simulation type',
        },
        projectId: {
          type: 'string',
          description: 'Filter by project ID',
        },
      },
    },
    execute: async (input) => {
      const { type, projectId } = input as { type?: string; projectId?: string };
      try {
        const params = new URLSearchParams();
        if (type) params.set('type', type);
        if (projectId) params.set('projectId', projectId);
        const query = params.toString() ? `?${params}` : '';
        const result = await apiCall(`/api/simulations${query}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to list simulations',
        };
      }
    },
  },

  // --- Compare Simulations ---
  {
    name: 'compare_simulations',
    description: 'Compare two simulations to analyze differences in parameters and results.',
    inputSchema: {
      type: 'object',
      properties: {
        simulationId1: {
          type: 'string',
          description: 'First simulation ID',
        },
        simulationId2: {
          type: 'string',
          description: 'Second simulation ID',
        },
      },
      required: ['simulationId1', 'simulationId2'],
    },
    execute: async (input) => {
      const { simulationId1, simulationId2 } = input as {
        simulationId1: string;
        simulationId2: string;
      };
      try {
        // Fetch both simulations
        const [sim1, sim2] = await Promise.all([
          apiCall(`/api/simulations/${simulationId1}`),
          apiCall(`/api/simulations/${simulationId2}`),
        ]);

        const s1 = (sim1 as { data: Record<string, unknown> }).data;
        const s2 = (sim2 as { data: Record<string, unknown> }).data;

        return {
          status: 'success',
          comparison: {
            simulation1: { id: simulationId1, ...s1 },
            simulation2: { id: simulationId2, ...s2 },
            sameType: s1.type === s2.type,
            parameterDifferences: compareObjects(
              s1.parameters as Record<string, unknown>,
              s2.parameters as Record<string, unknown>
            ),
          },
        };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to compare simulations',
        };
      }
    },
  },

  // --- Get Available Materials ---
  {
    name: 'get_simulation_materials',
    description: 'Get list of available materials for Casimir simulations with their properties.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/simulations/materials');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get materials',
        };
      }
    },
  },

  // --- Get Available Geometries ---
  {
    name: 'get_simulation_geometries',
    description: 'Get list of available geometries for Casimir simulations.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/simulations/geometries');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get geometries',
        };
      }
    },
  },
];

// ============================================================================
// PROJECT MANAGEMENT TOOLS
// ============================================================================

export const projectTools: ToolDefinition[] = [
  {
    name: 'create_project',
    description: 'Create a new research project to organize papers, simulations, and hypotheses.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Project name (1-200 characters)',
        },
        description: {
          type: 'string',
          description: 'Project description (up to 2000 characters)',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorizing the project',
        },
      },
      required: ['name'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/research/projects', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to create project',
        };
      }
    },
  },

  {
    name: 'list_projects',
    description: 'List all research projects with their paper counts.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/research/projects');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to list projects',
        };
      }
    },
  },

  {
    name: 'get_project',
    description: 'Get details of a specific project including paper count.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID',
        },
      },
      required: ['projectId'],
    },
    execute: async (input) => {
      const { projectId } = input as { projectId: string };
      try {
        const result = await apiCall(`/api/research/projects/${projectId}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get project',
        };
      }
    },
  },

  {
    name: 'get_project_papers',
    description: 'Get all papers associated with a project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID',
        },
      },
      required: ['projectId'],
    },
    execute: async (input) => {
      const { projectId } = input as { projectId: string };
      try {
        const result = await apiCall(`/api/research/projects/${projectId}/papers`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get project papers',
        };
      }
    },
  },

  {
    name: 'delete_project',
    description: 'Delete a project and all associated papers.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID to delete',
        },
      },
      required: ['projectId'],
    },
    execute: async (input) => {
      const { projectId } = input as { projectId: string };
      try {
        const result = await apiCall(`/api/research/projects/${projectId}`, {
          method: 'DELETE',
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to delete project',
        };
      }
    },
  },

  {
    name: 'add_paper_to_project',
    description: 'Add a paper to a project. The paper will be indexed for semantic search and added to the knowledge graph.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID to add the paper to',
        },
        title: {
          type: 'string',
          description: 'Paper title',
        },
        authors: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of author names',
        },
        abstract: {
          type: 'string',
          description: 'Paper abstract',
        },
        source: {
          type: 'string',
          enum: ['arxiv', 'pubmed', 'doi', 'manual'],
          description: 'Source of the paper',
        },
        url: {
          type: 'string',
          description: 'URL to the paper',
        },
        arxiv_id: {
          type: 'string',
          description: 'arXiv ID if applicable',
        },
        doi: {
          type: 'string',
          description: 'DOI if applicable',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorizing the paper',
        },
      },
      required: ['projectId', 'title', 'authors', 'abstract', 'source'],
    },
    execute: async (input) => {
      const { projectId, ...paperData } = input as { projectId: string } & Record<string, unknown>;
      try {
        const result = await apiCall(`/api/research/projects/${projectId}/papers`, {
          method: 'POST',
          body: JSON.stringify(paperData),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to add paper',
        };
      }
    },
  },
];

// ============================================================================
// EXTERNAL PAPER SEARCH TOOLS
// ============================================================================

export const paperSearchTools: ToolDefinition[] = [
  {
    name: 'search_arxiv',
    description: `Search arXiv for scientific papers. Returns papers with title, authors, abstract, and arXiv ID.

Best for: Physics, Mathematics, Computer Science, Quantitative Biology, Quantitative Finance, Statistics papers.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query - can be natural language or arXiv category codes',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results (1-100)',
          default: 20,
        },
        sortBy: {
          type: 'string',
          enum: ['relevance', 'lastUpdatedDate', 'submittedDate'],
          description: 'Sort order for results',
          default: 'relevance',
        },
      },
      required: ['query'],
    },
    execute: async (input) => {
      const { query, maxResults = 20, sortBy = 'relevance' } = input as {
        query: string;
        maxResults?: number;
        sortBy?: string;
      };
      try {
        const params = new URLSearchParams({
          source: 'arxiv',
          q: query,
          limit: maxResults.toString(),
          sort: sortBy,
        });
        const result = await apiCall(`/api/external-papers/search?${params}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'arXiv search failed',
        };
      }
    },
  },

  {
    name: 'search_pubmed',
    description: `Search PubMed for biomedical and life science papers.

Best for: Medicine, Biology, Biochemistry, Biotechnology, Healthcare papers.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results (1-100)',
          default: 20,
        },
      },
      required: ['query'],
    },
    execute: async (input) => {
      const { query, maxResults = 20 } = input as { query: string; maxResults?: number };
      try {
        const params = new URLSearchParams({
          source: 'pubmed',
          q: query,
          limit: maxResults.toString(),
        });
        const result = await apiCall(`/api/external-papers/search?${params}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'PubMed search failed',
        };
      }
    },
  },

  {
    name: 'search_crossref',
    description: `Search Crossref for scholarly articles across all disciplines.

Best for: Cross-disciplinary searches, finding papers by DOI, comprehensive academic searches.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results (1-100)',
          default: 20,
        },
      },
      required: ['query'],
    },
    execute: async (input) => {
      const { query, maxResults = 20 } = input as { query: string; maxResults?: number };
      try {
        const params = new URLSearchParams({
          source: 'crossref',
          q: query,
          limit: maxResults.toString(),
        });
        const result = await apiCall(`/api/external-papers/search?${params}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Crossref search failed',
        };
      }
    },
  },

  {
    name: 'import_external_paper',
    description: 'Import an external paper into a project. This fetches the full paper metadata and adds it to the project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID to import the paper into',
        },
        arxivId: {
          type: 'string',
          description: 'arXiv ID (e.g., "2301.12345")',
        },
        doi: {
          type: 'string',
          description: 'DOI of the paper',
        },
        pubmedId: {
          type: 'string',
          description: 'PubMed ID',
        },
      },
      required: ['projectId'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/external-papers/import', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Paper import failed',
        };
      }
    },
  },
];

// ============================================================================
// HYPOTHESIS MANAGEMENT TOOLS
// ============================================================================

export const hypothesisTools: ToolDefinition[] = [
  {
    name: 'create_hypothesis',
    description: `Create a new scientific hypothesis. Hypotheses can be linked to papers, experiments, and have testable predictions.

Domains: quantum_mechanics, electromagnetism, thermodynamics, relativity, classical_mechanics, optics, mathematics, other
Status: draft, proposed, testing, validated, refuted, refined, archived
Origin: manual, ai_generated, paper_derived, experiment_derived, synthesis`,
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Concise title for the hypothesis',
        },
        statement: {
          type: 'string',
          description: 'Clear, testable hypothesis statement',
        },
        description: {
          type: 'string',
          description: 'Extended explanation of the hypothesis',
        },
        domain: {
          type: 'string',
          enum: ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other'],
          description: 'Physics domain',
        },
        confidence: {
          type: 'number',
          description: 'Initial confidence level (0-1)',
          default: 0.5,
        },
        predictions: {
          type: 'array',
          description: 'Array of testable predictions with description and testable boolean',
        },
        mathematicalFormulation: {
          type: 'string',
          description: 'LaTeX mathematical formulation',
        },
        projectId: {
          type: 'string',
          description: 'Project ID to associate with',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorization',
        },
      },
      required: ['title', 'statement', 'domain'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/hypotheses', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to create hypothesis',
        };
      }
    },
  },

  {
    name: 'generate_hypotheses',
    description: `Use AI to generate scientific hypotheses from papers in a project.

The AI analyzes the papers and synthesizes novel hypotheses based on the research.

Styles:
- conservative: Focus on well-supported hypotheses that extend existing work
- speculative: Explore bold, novel hypotheses that challenge conventions
- exploratory: Balance between established patterns and new directions`,
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Project ID containing papers to analyze',
        },
        focusAreas: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific areas to focus the analysis on',
        },
        domain: {
          type: 'string',
          enum: ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other'],
          description: 'Target domain for hypotheses',
        },
        style: {
          type: 'string',
          enum: ['conservative', 'speculative', 'exploratory'],
          description: 'Generation style',
          default: 'exploratory',
        },
        maxHypotheses: {
          type: 'number',
          description: 'Number of hypotheses to generate (1-10)',
          default: 3,
        },
      },
      required: ['projectId'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/hypotheses/generate', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to generate hypotheses',
        };
      }
    },
  },

  {
    name: 'list_hypotheses',
    description: 'List hypotheses with optional filtering by project, status, domain, or search query.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Filter by project ID',
        },
        status: {
          type: 'string',
          enum: ['draft', 'proposed', 'testing', 'validated', 'refuted', 'refined', 'archived'],
          description: 'Filter by status',
        },
        domain: {
          type: 'string',
          description: 'Filter by domain',
        },
        search: {
          type: 'string',
          description: 'Search in title and statement',
        },
        limit: {
          type: 'number',
          description: 'Maximum results',
          default: 50,
        },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined) queryParams.set(key, String(value));
        });
        const result = await apiCall(`/api/hypotheses?${queryParams}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to list hypotheses',
        };
      }
    },
  },

  {
    name: 'get_hypothesis',
    description: 'Get detailed information about a specific hypothesis.',
    inputSchema: {
      type: 'object',
      properties: {
        hypothesisId: {
          type: 'string',
          description: 'Hypothesis ID',
        },
      },
      required: ['hypothesisId'],
    },
    execute: async (input) => {
      const { hypothesisId } = input as { hypothesisId: string };
      try {
        const result = await apiCall(`/api/hypotheses/${hypothesisId}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get hypothesis',
        };
      }
    },
  },

  {
    name: 'add_hypothesis_evidence',
    description: 'Add evidence to a hypothesis. Evidence can be supporting, contradicting, or neutral.',
    inputSchema: {
      type: 'object',
      properties: {
        hypothesisId: {
          type: 'string',
          description: 'Hypothesis ID',
        },
        type: {
          type: 'string',
          enum: ['supporting', 'contradicting', 'neutral'],
          description: 'Type of evidence',
        },
        description: {
          type: 'string',
          description: 'Description of the evidence',
        },
        sourceType: {
          type: 'string',
          enum: ['paper', 'experiment', 'observation', 'calculation'],
          description: 'Source of the evidence',
        },
        sourceId: {
          type: 'string',
          description: 'ID of the source (paper ID, simulation ID, etc.)',
        },
        impact: {
          type: 'string',
          enum: ['high', 'medium', 'low'],
          description: 'Impact level of the evidence',
        },
      },
      required: ['hypothesisId', 'type', 'description', 'sourceType', 'impact'],
    },
    execute: async (input) => {
      const { hypothesisId, ...evidence } = input as { hypothesisId: string } & Record<string, unknown>;
      try {
        const result = await apiCall(`/api/hypotheses/${hypothesisId}/evidence`, {
          method: 'POST',
          body: JSON.stringify(evidence),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to add evidence',
        };
      }
    },
  },

  {
    name: 'refine_hypothesis',
    description: 'Use AI to refine a hypothesis based on feedback and new evidence.',
    inputSchema: {
      type: 'object',
      properties: {
        hypothesisId: {
          type: 'string',
          description: 'Hypothesis ID to refine',
        },
        feedback: {
          type: 'string',
          description: 'User feedback for refinement',
        },
        newEvidence: {
          type: 'array',
          items: { type: 'string' },
          description: 'New evidence to consider',
        },
      },
      required: ['hypothesisId'],
    },
    execute: async (input) => {
      const { hypothesisId, ...params } = input as { hypothesisId: string } & Record<string, unknown>;
      try {
        const result = await apiCall(`/api/hypotheses/${hypothesisId}/refine`, {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to refine hypothesis',
        };
      }
    },
  },

  {
    name: 'generate_experiment_design',
    description: 'Generate experiment designs to test a hypothesis using AI.',
    inputSchema: {
      type: 'object',
      properties: {
        hypothesisId: {
          type: 'string',
          description: 'Hypothesis ID to design experiments for',
        },
      },
      required: ['hypothesisId'],
    },
    execute: async (input) => {
      const { hypothesisId } = input as { hypothesisId: string };
      try {
        const result = await apiCall(`/api/hypotheses/${hypothesisId}/experiment-design`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to generate experiment design',
        };
      }
    },
  },
];

// ============================================================================
// EQUATION MANAGEMENT TOOLS
// ============================================================================

export const equationTools: ToolDefinition[] = [
  {
    name: 'search_equations',
    description: 'Search for equations by name, description, or domain.',
    inputSchema: {
      type: 'object',
      properties: {
        search: {
          type: 'string',
          description: 'Search query',
        },
        domain: {
          type: 'string',
          enum: ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other'],
          description: 'Filter by domain',
        },
        tag: {
          type: 'string',
          description: 'Filter by tag',
        },
        limit: {
          type: 'number',
          description: 'Maximum results',
          default: 50,
        },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined) queryParams.set(key, String(value));
        });
        const result = await apiCall(`/api/equations?${queryParams}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to search equations',
        };
      }
    },
  },

  {
    name: 'get_equation',
    description: 'Get detailed information about a specific equation including variables, constants, and derivation.',
    inputSchema: {
      type: 'object',
      properties: {
        equationId: {
          type: 'string',
          description: 'Equation ID',
        },
      },
      required: ['equationId'],
    },
    execute: async (input) => {
      const { equationId } = input as { equationId: string };
      try {
        const result = await apiCall(`/api/equations/${equationId}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get equation',
        };
      }
    },
  },

  {
    name: 'create_equation',
    description: 'Create a new equation entry with LaTeX representation, variables, and documentation.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Equation name (e.g., "Schrödinger Equation")',
        },
        latex: {
          type: 'string',
          description: 'LaTeX representation of the equation',
        },
        description: {
          type: 'string',
          description: 'Description of what the equation represents',
        },
        domain: {
          type: 'string',
          enum: ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other'],
          description: 'Physics domain',
        },
        variables: {
          type: 'array',
          description: 'Array of variables with symbol, name, unit, and description',
        },
        constants: {
          type: 'array',
          description: 'Array of constants with symbol, name, value, and unit',
        },
        derivation: {
          type: 'string',
          description: 'LaTeX or text derivation of the equation',
        },
        assumptions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Assumptions made in deriving/using this equation',
        },
        applications: {
          type: 'array',
          items: { type: 'string' },
          description: 'Applications of this equation',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorization',
        },
        source: {
          type: 'string',
          description: 'Source/reference for this equation',
        },
        sourceUrl: {
          type: 'string',
          description: 'URL to source',
        },
        projectId: {
          type: 'string',
          description: 'Project ID to associate with',
        },
      },
      required: ['name', 'latex', 'description', 'domain'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/equations', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to create equation',
        };
      }
    },
  },

  {
    name: 'get_common_physics_equations',
    description: 'Get a list of common physics equations including Casimir force, Maxwell equations, Schrödinger equation, FDTD equations, etc.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/equations/common/physics');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get common equations',
        };
      }
    },
  },

  {
    name: 'get_equations_by_domain',
    description: 'Get all equations in a specific physics domain.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          enum: ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other'],
          description: 'Physics domain',
        },
      },
      required: ['domain'],
    },
    execute: async (input) => {
      const { domain } = input as { domain: string };
      try {
        const result = await apiCall(`/api/equations/domain/${domain}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get equations by domain',
        };
      }
    },
  },
];

// ============================================================================
// KNOWLEDGE GRAPH TOOLS
// ============================================================================

export const knowledgeGraphTools: ToolDefinition[] = [
  {
    name: 'search_knowledge_graph',
    description: 'Search the knowledge graph for concepts, papers, authors, and their relationships.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query',
        },
        nodeTypes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by node types: Paper, Concept, Author, Equation',
        },
      },
      required: ['query'],
    },
    execute: async (input) => {
      const { query, nodeTypes } = input as { query: string; nodeTypes?: string[] };
      try {
        const params = new URLSearchParams({ q: query });
        if (nodeTypes) params.set('types', nodeTypes.join(','));
        const result = await apiCall(`/api/knowledge/search?${params}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Knowledge graph search failed',
        };
      }
    },
  },

  {
    name: 'get_knowledge_graph',
    description: 'Get the full knowledge graph or a filtered subset.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Filter by project ID',
        },
      },
    },
    execute: async (input) => {
      const { projectId } = input as { projectId?: string };
      try {
        const endpoint = projectId
          ? `/api/knowledge/projects/${projectId}/graph`
          : '/api/knowledge/graph';
        const result = await apiCall(endpoint);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get knowledge graph',
        };
      }
    },
  },

  {
    name: 'get_knowledge_stats',
    description: 'Get statistics about the knowledge graph.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/knowledge/stats');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get knowledge stats',
        };
      }
    },
  },
];

// ============================================================================
// INSIGHTS & CONTRADICTIONS TOOLS
// ============================================================================

export const insightTools: ToolDefinition[] = [
  {
    name: 'get_contradictions',
    description: 'Get detected contradictions in the research. Contradictions are automatically identified when analyzing papers.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['open', 'investigating', 'resolved', 'dismissed'],
          description: 'Filter by status',
        },
        severity: {
          type: 'string',
          enum: ['high', 'medium', 'low'],
          description: 'Filter by severity',
        },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined) queryParams.set(key, String(value));
        });
        const query = queryParams.toString() ? `?${queryParams}` : '';
        const result = await apiCall(`/api/insights/contradictions${query}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get contradictions',
        };
      }
    },
  },

  {
    name: 'report_contradiction',
    description: 'Report a new contradiction found in the research.',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Title describing the contradiction',
        },
        description: {
          type: 'string',
          description: 'Detailed description of the contradiction',
        },
        type: {
          type: 'string',
          enum: ['experimental', 'theoretical', 'methodological'],
          description: 'Type of contradiction',
        },
        severity: {
          type: 'string',
          enum: ['high', 'medium', 'low'],
          description: 'Severity level',
        },
        sourcePaper1Id: {
          type: 'string',
          description: 'First paper ID involved',
        },
        sourcePaper2Id: {
          type: 'string',
          description: 'Second paper ID involved',
        },
        potentialResolution: {
          type: 'string',
          description: 'Suggested resolution',
        },
      },
      required: ['title', 'description', 'type', 'severity'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/insights/contradictions', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to report contradiction',
        };
      }
    },
  },
];

// ============================================================================
// ANALYTICS TOOLS
// ============================================================================

export const analyticsTools: ToolDefinition[] = [
  {
    name: 'get_system_analytics',
    description: 'Get system-wide analytics including total queries, calculations, papers, projects, and agent activity.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/analytics/overview');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get analytics',
        };
      }
    },
  },

  {
    name: 'get_usage_trends',
    description: 'Get usage trends over time.',
    inputSchema: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          enum: ['day', 'week', 'month'],
          description: 'Time period for trends',
          default: 'week',
        },
      },
    },
    execute: async (input) => {
      const { period = 'week' } = input as { period?: string };
      try {
        const result = await apiCall(`/api/analytics/usage?period=${period}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get usage trends',
        };
      }
    },
  },

  {
    name: 'get_hypothesis_metrics',
    description: 'Get metrics about hypotheses including counts by status, domain, and average confidence.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    execute: async () => {
      try {
        const result = await apiCall('/api/hypotheses/metrics');
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get hypothesis metrics',
        };
      }
    },
  },
];

// ============================================================================
// VISUALIZATION TOOLS
// ============================================================================

export const visualizationTools: ToolDefinition[] = [
  {
    name: 'create_visualization',
    description: 'Create a visualization from simulation results or data.',
    inputSchema: {
      type: 'object',
      properties: {
        simulationId: {
          type: 'string',
          description: 'Simulation ID to visualize',
        },
        type: {
          type: 'string',
          enum: ['field', 'pressure', 'energy', '3d-mesh', 'graph'],
          description: 'Type of visualization',
        },
        options: {
          type: 'object',
          description: 'Visualization options (colormap, scale, etc.)',
        },
      },
      required: ['simulationId', 'type'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/visualizations', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to create visualization',
        };
      }
    },
  },

  {
    name: 'get_visualization',
    description: 'Get a visualization by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        visualizationId: {
          type: 'string',
          description: 'Visualization ID',
        },
      },
      required: ['visualizationId'],
    },
    execute: async (input) => {
      const { visualizationId } = input as { visualizationId: string };
      try {
        const result = await apiCall(`/api/visualizations/${visualizationId}`);
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return {
          status: 'error',
          message: error instanceof Error ? error.message : 'Failed to get visualization',
        };
      }
    },
  },
];

// ============================================================================
// CASIMIR-WARP COUPLING TOOLS
// ============================================================================

export const casimirWarpTools: ToolDefinition[] = [
  {
    name: 'casimir_warp_bridge',
    description: `Calculate the Casimir-Warp bridge - analyzes whether Casimir cavities can provide
the exotic matter (negative energy density) required for an Alcubierre warp bubble.

This tool computes:
- Casimir energy density from cavity configuration
- Warp bubble exotic matter requirements
- Satisfaction ratio (how much of the requirement Casimir provides)
- Number of cavities needed for full coverage
- Coupling regime assessment

Use this to explore the feasibility of using quantum vacuum effects for warp drive research.`,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name for this calculation' },
        bubbleRadius: { type: 'number', description: 'Warp bubble radius in meters (default: 10)' },
        wallThickness: { type: 'number', description: 'Bubble wall thickness in meters (default: 1)' },
        velocityFraction: { type: 'number', description: 'Target velocity as fraction of c (0-1, default: 0.1)' },
        plateSeparation: { type: 'number', description: 'Casimir plate separation in meters (default: 100e-9 = 100nm)' },
        plateArea: { type: 'number', description: 'Plate area per cavity in m² (default: 1.0)' },
        numCavities: { type: 'number', description: 'Number of cavities (default: 1000)' },
        material: {
          type: 'string',
          enum: ['perfect_conductor', 'gold', 'aluminum', 'silver', 'copper', 'silicon'],
          description: 'Cavity plate material (default: gold)'
        },
        temperature: { type: 'number', description: 'Temperature in Kelvin (default: 300)' },
        projectId: { type: 'string', description: 'Optional project ID to associate with' },
      },
      required: ['name'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/casimir-warp/bridge', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return { status: 'error', message: error instanceof Error ? error.message : 'Casimir-Warp bridge calculation failed' };
      }
    },
  },
  {
    name: 'check_energy_conditions',
    description: `Check whether a configuration violates the classical energy conditions from General Relativity.

Energy Conditions:
- Weak (WEC): Energy density is non-negative for all observers
- Null (NEC): Energy density along light rays is non-negative
- Dominant (DEC): Energy doesn't flow faster than light
- Strong (SEC): Gravity is attractive

Warp drives REQUIRE violating these conditions (they need exotic/negative energy matter).
The Casimir effect naturally violates these conditions, making it relevant for warp research.

Check types:
- 'casimir': Analyze Casimir parallel plate configuration
- 'alcubierre': Analyze Alcubierre warp bubble configuration
- 'custom': Provide custom energy density and pressures`,
    inputSchema: {
      type: 'object',
      properties: {
        checkType: {
          type: 'string',
          enum: ['casimir', 'alcubierre', 'custom'],
          description: 'Type of configuration to check'
        },
        plateSeparation: { type: 'number', description: 'For casimir: plate separation in meters' },
        material: { type: 'string', enum: ['perfect_conductor', 'gold', 'aluminum'], description: 'For casimir: plate material' },
        bubbleRadius: { type: 'number', description: 'For alcubierre: bubble radius in meters' },
        wallThickness: { type: 'number', description: 'For alcubierre: wall thickness in meters' },
        velocity: { type: 'number', description: 'For alcubierre: velocity as fraction of c' },
        customEnergyDensity: { type: 'number', description: 'For custom: energy density in J/m³' },
        customPressures: {
          type: 'array',
          items: { type: 'number' },
          description: 'For custom: [p_x, p_y, p_z] pressures in Pa'
        },
      },
      required: ['checkType'],
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/casimir-warp/energy-conditions', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return { status: 'error', message: error instanceof Error ? error.message : 'Energy conditions check failed' };
      }
    },
  },
  {
    name: 'analyze_traversability',
    description: `Analyze whether a warp bubble configuration is physically traversable.

Checks:
- Tidal forces: Are they survivable for passengers?
- Horizons: Does an event/apparent horizon form (blocking signals)?
- Causality: Are closed timelike curves (CTCs) possible? (time travel paradoxes)
- Stability: Is the configuration dynamically stable?

Key insights:
- Subluminal (v < c) configurations avoid most problems
- Superluminal (v > c) configurations may have horizons and CTCs
- Thin walls (small σ/R ratio) tend to be unstable`,
    inputSchema: {
      type: 'object',
      properties: {
        bubbleRadius: { type: 'number', description: 'Bubble radius in meters (default: 10)' },
        wallThickness: { type: 'number', description: 'Wall thickness in meters (default: 1)' },
        velocityFraction: { type: 'number', description: 'Velocity as fraction of c (default: 0.1)' },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/casimir-warp/traversability', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return { status: 'error', message: error instanceof Error ? error.message : 'Traversability analysis failed' };
      }
    },
  },
  {
    name: 'compare_warp_metrics',
    description: `Compare different warp drive metrics to find the most efficient configuration.

Metrics compared:
- Alcubierre: Original warp drive (1994), highest energy requirement
- Van den Broeck: Microscopic exterior, macroscopic interior - dramatically reduced energy
- Natário: Zero-expansion metric, no apparent horizon, reduced quantum instabilities
- White Toroidal: Harold White's oscillating toroidal bubble, ~10x energy reduction

Returns energy requirements for each and recommends the most efficient option.`,
    inputSchema: {
      type: 'object',
      properties: {
        bubbleRadius: { type: 'number', description: 'Internal bubble radius in meters (default: 10)' },
        wallThickness: { type: 'number', description: 'Wall thickness in meters (default: 1)' },
        velocity: { type: 'number', description: 'Target velocity as fraction of c (default: 0.1)' },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/casimir-warp/compare-metrics', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return { status: 'error', message: error instanceof Error ? error.message : 'Metric comparison failed' };
      }
    },
  },
  {
    name: 'analyze_casimir_warp_scaling',
    description: `Analyze how Casimir energy and warp requirements scale with different parameters.

Scaling laws:
- Casimir energy density scales as 1/a⁴ (stronger at smaller plate separations)
- Warp bubble energy scales as R² (larger bubbles need more energy)

This tool sweeps parameter space to find:
- Optimal plate separation
- Optimal bubble size
- Number of cavities needed at each configuration
- Feasibility assessment

Use this to understand the fundamental scaling challenges and find the best operating regime.`,
    inputSchema: {
      type: 'object',
      properties: {
        separationMin: { type: 'number', description: 'Minimum plate separation in meters (default: 10e-9 = 10nm)' },
        separationMax: { type: 'number', description: 'Maximum plate separation in meters (default: 1000e-9 = 1μm)' },
        radiusMin: { type: 'number', description: 'Minimum bubble radius in meters (default: 1)' },
        radiusMax: { type: 'number', description: 'Maximum bubble radius in meters (default: 100)' },
        numPoints: { type: 'number', description: 'Number of points to sample (default: 20)' },
      },
    },
    execute: async (input) => {
      const params = input as Record<string, unknown>;
      try {
        const result = await apiCall('/api/vacuum-simulations/casimir-warp/scaling', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        return { status: 'success', ...(result as object) };
      } catch (error) {
        return { status: 'error', message: error instanceof Error ? error.message : 'Scaling analysis failed' };
      }
    },
  },
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function compareObjects(
  obj1: Record<string, unknown>,
  obj2: Record<string, unknown>
): Record<string, { value1: unknown; value2: unknown }> {
  const differences: Record<string, { value1: unknown; value2: unknown }> = {};
  const allKeys = new Set([...Object.keys(obj1 || {}), ...Object.keys(obj2 || {})]);

  for (const key of allKeys) {
    if (JSON.stringify(obj1?.[key]) !== JSON.stringify(obj2?.[key])) {
      differences[key] = {
        value1: obj1?.[key],
        value2: obj2?.[key],
      };
    }
  }

  return differences;
}

// ============================================================================
// COMBINED TOOL REGISTRY
// ============================================================================

/**
 * All available tools for AI agents
 */
export const allTools: ToolDefinition[] = [
  ...simulationTools,
  ...projectTools,
  ...paperSearchTools,
  ...hypothesisTools,
  ...equationTools,
  ...knowledgeGraphTools,
  ...insightTools,
  ...analyticsTools,
  ...visualizationTools,
  ...casimirWarpTools,
];

/**
 * Tools organized by category for selective registration
 */
export const toolCategories = {
  simulation: simulationTools,
  project: projectTools,
  paperSearch: paperSearchTools,
  hypothesis: hypothesisTools,
  equation: equationTools,
  knowledgeGraph: knowledgeGraphTools,
  insight: insightTools,
  analytics: analyticsTools,
  visualization: visualizationTools,
  casimirWarp: casimirWarpTools,
};

/**
 * Get tools by category names
 */
export function getToolsByCategories(categories: (keyof typeof toolCategories)[]): ToolDefinition[] {
  return categories.flatMap((cat) => toolCategories[cat] || []);
}

export default allTools;
