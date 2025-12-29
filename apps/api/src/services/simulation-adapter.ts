/**
 * Simulation Adapter Service
 *
 * Routes simulation requests to the appropriate computational engines
 * based on domain and simulation type. Provides a unified interface
 * for Physics, Biology, and Chemistry simulations.
 */

import type {
  DomainId,
  SimulationType,
  SimulationEngine,
  SimulationOutputSchema,
} from '@oprs/types';
import { getDomain, PHYSICS_DOMAIN, BIOLOGY_DOMAIN, CHEMISTRY_DOMAIN } from '@oprs/types';

// Simulation result interface
export interface SimulationResult {
  id: string;
  simulationTypeId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  startedAt: Date;
  completedAt?: Date;
  parameters: Record<string, unknown>;
  outputs?: SimulationOutputData;
  error?: string;
  visualizationHints?: VisualizationHint[];
}

export interface SimulationOutputData {
  // Scalar outputs
  scalars?: Record<string, { value: number; unit?: string }>;
  // Time series data
  timeSeries?: Record<string, { times: number[]; values: number[]; unit?: string }>;
  // 1D data (spectra, profiles)
  arrays1D?: Record<string, { data: number[]; xLabel?: string; yLabel?: string; unit?: string }>;
  // 2D field data (heatmaps, contours)
  fields2D?: Record<string, {
    data: number[][];
    xRange: [number, number];
    yRange: [number, number];
    unit?: string;
  }>;
  // 3D field data (volumes, meshes)
  fields3D?: Record<string, {
    data: number[][][];
    xRange: [number, number];
    yRange: [number, number];
    zRange: [number, number];
    unit?: string;
  }>;
  // Point cloud / trajectory data
  points?: Record<string, {
    positions: [number, number, number][];
    properties?: Record<string, number[]>;
  }>;
  // Molecular structure data
  structures?: Record<string, {
    atoms: Array<{ element: string; x: number; y: number; z: number }>;
    bonds?: Array<{ from: number; to: number; order: number }>;
  }>;
  // Raw data for custom visualizations
  raw?: Record<string, unknown>;
}

export interface VisualizationHint {
  outputField: string;
  recommendedVisualization: string;
  config: Record<string, unknown>;
}

// Engine adapter interface
interface SimulationEngineAdapter {
  id: string;
  name: string;
  supports(simulationType: SimulationType): boolean;
  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] };
  runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData>;
}

// Internal FDTD Engine
class FDTDEngineAdapter implements SimulationEngineAdapter {
  id = 'fdtd-internal';
  name = 'Internal FDTD Engine';

  supports(simulationType: SimulationType): boolean {
    return simulationType.category === 'electromagnetic' &&
      simulationType.engine.type === 'internal';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    for (const param of schema.parameters) {
      if (param.required && !(param.name in params)) {
        errors.push(`Missing required parameter: ${param.name}`);
      }
      if (param.name in params && param.type === 'number') {
        const value = params[param.name] as number;
        if (param.min !== undefined && value < param.min) {
          errors.push(`${param.name} must be >= ${param.min}`);
        }
        if (param.max !== undefined && value > param.max) {
          errors.push(`${param.name} must be <= ${param.max}`);
        }
      }
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const { nx = 100, ny = 100, nz = 1, steps = 1000 } = parameters as {
      nx?: number; ny?: number; nz?: number; steps?: number;
    };

    // Simulate FDTD computation with progress
    const result: SimulationOutputData = {
      scalars: {},
      timeSeries: {},
      fields2D: {},
    };

    // Generate mock electromagnetic field data
    const Ez: number[][] = [];
    for (let i = 0; i < nx; i++) {
      Ez[i] = [];
      for (let j = 0; j < ny; j++) {
        // Simple Gaussian pulse
        const x = i - nx / 2;
        const y = j - ny / 2;
        Ez[i][j] = Math.exp(-(x * x + y * y) / (2 * 20 * 20));
      }
      if (onProgress) {
        onProgress((i / nx) * 100);
      }
    }

    result.fields2D = {
      Ez: {
        data: Ez,
        xRange: [0, nx],
        yRange: [0, ny],
        unit: 'V/m',
      },
    };

    result.scalars = {
      totalEnergy: { value: 1.5e-12, unit: 'J' },
      peakField: { value: 1.0, unit: 'V/m' },
    };

    return result;
  }
}

// Casimir Force Calculator
class CasimirEngineAdapter implements SimulationEngineAdapter {
  id = 'casimir-internal';
  name = 'Casimir Effect Calculator';

  supports(simulationType: SimulationType): boolean {
    return simulationType.id === 'casimir_effect';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!params.gap || (params.gap as number) <= 0) {
      errors.push('Gap distance must be positive');
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const { gap, geometry = 'parallel_plates', material = 'perfect_conductor' } = parameters as {
      gap: number; geometry?: string; material?: string;
    };

    onProgress?.(25);

    // Physical constants
    const hbar = 1.054571817e-34; // J·s
    const c = 299792458; // m/s
    const pi = Math.PI;

    // Calculate Casimir pressure for parallel plates
    // P = -π²ħc / (240 d⁴)
    let pressure = -(pi * pi * hbar * c) / (240 * Math.pow(gap, 4));

    // Apply geometry correction factor
    if (geometry === 'sphere_plate') {
      // Proximity force approximation correction
      const sphereRadius = (parameters.radius as number) || 1e-6;
      pressure = pressure * 2 * pi * sphereRadius / 3;
    }

    onProgress?.(75);

    // Generate force vs. distance curve
    const distances: number[] = [];
    const forces: number[] = [];
    for (let d = gap * 0.5; d <= gap * 2; d += gap * 0.05) {
      distances.push(d * 1e9); // Convert to nm
      forces.push(-(pi * pi * hbar * c) / (240 * Math.pow(d, 4)) * 1e6); // Convert to μPa
    }

    onProgress?.(100);

    return {
      scalars: {
        casimirPressure: { value: pressure, unit: 'Pa' },
        energyDensity: { value: pressure * gap, unit: 'J/m²' },
      },
      timeSeries: {
        forceVsDistance: {
          times: distances,
          values: forces,
          unit: 'μPa',
        },
      },
    };
  }
}

// Molecular Dynamics Engine (for Biology/Chemistry)
class MolecularDynamicsEngineAdapter implements SimulationEngineAdapter {
  id = 'md-internal';
  name = 'Molecular Dynamics Engine';

  supports(simulationType: SimulationType): boolean {
    return simulationType.category === 'molecular_dynamics';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!params.structure && !params.pdbId) {
      errors.push('Either structure file or PDB ID is required');
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const { steps = 10000, temperature = 300, timestep = 2 } = parameters as {
      steps?: number; temperature?: number; timestep?: number;
    };

    // Simulate molecular dynamics trajectory
    const times: number[] = [];
    const kineticEnergy: number[] = [];
    const potentialEnergy: number[] = [];
    const rmsd: number[] = [];

    for (let i = 0; i <= steps; i += steps / 100) {
      times.push(i * timestep * 1e-15); // Convert to seconds
      // Mock energy fluctuations around equilibrium
      const fluctuation = Math.sin(i / 1000) * 0.1;
      kineticEnergy.push((1.5 * 8.314 * temperature + fluctuation * 1000) * 1e-21);
      potentialEnergy.push(-100e-21 + fluctuation * 500e-21);
      rmsd.push(0.5 + Math.sqrt(i / steps) * 2);

      onProgress?.((i / steps) * 100);
    }

    // Generate mock final structure
    const atoms = [
      { element: 'N', x: 0, y: 0, z: 0 },
      { element: 'C', x: 1.47, y: 0, z: 0 },
      { element: 'C', x: 2.1, y: 1.2, z: 0 },
      { element: 'O', x: 1.5, y: 2.2, z: 0 },
    ];

    return {
      timeSeries: {
        kineticEnergy: { times, values: kineticEnergy, unit: 'J' },
        potentialEnergy: { times, values: potentialEnergy, unit: 'J' },
        rmsd: { times, values: rmsd, unit: 'Å' },
      },
      scalars: {
        finalTemperature: { value: temperature + 2, unit: 'K' },
        averageRMSD: { value: 1.5, unit: 'Å' },
      },
      structures: {
        finalStructure: { atoms, bonds: [{ from: 0, to: 1, order: 1 }, { from: 1, to: 2, order: 1 }, { from: 2, to: 3, order: 2 }] },
      },
    };
  }
}

// DFT Engine (for Chemistry)
class DFTEngineAdapter implements SimulationEngineAdapter {
  id = 'dft-internal';
  name = 'DFT Quantum Chemistry Engine';

  supports(simulationType: SimulationType): boolean {
    return simulationType.id === 'dft_calculation';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!params.molecule && !params.smiles) {
      errors.push('Molecule structure or SMILES is required');
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const { functional = 'B3LYP', basisSet = '6-31G*' } = parameters as {
      functional?: string; basisSet?: string;
    };

    onProgress?.(20);

    // Mock SCF convergence
    const scfIterations: number[] = [];
    const scfEnergies: number[] = [];
    let energy = -1000;
    for (let i = 0; i < 20; i++) {
      scfIterations.push(i);
      energy = energy - Math.exp(-i * 0.5) * 10;
      scfEnergies.push(energy);
      onProgress?.(20 + (i / 20) * 60);
    }

    onProgress?.(90);

    // Mock orbital energies
    const orbitalEnergies = [-20.5, -11.2, -10.8, -0.9, -0.5, 0.3, 0.8, 1.5];

    onProgress?.(100);

    return {
      scalars: {
        totalEnergy: { value: energy, unit: 'Ha' },
        homoEnergy: { value: -0.5, unit: 'Ha' },
        lumoEnergy: { value: 0.3, unit: 'Ha' },
        homoLumoGap: { value: 0.8, unit: 'Ha' },
        dipoleMoment: { value: 2.5, unit: 'D' },
      },
      timeSeries: {
        scfConvergence: {
          times: scfIterations,
          values: scfEnergies,
          unit: 'Ha',
        },
      },
      arrays1D: {
        orbitalEnergies: {
          data: orbitalEnergies,
          xLabel: 'Orbital Index',
          yLabel: 'Energy',
          unit: 'Ha',
        },
      },
    };
  }
}

// Fusion Plasma Engine
class FusionPlasmaEngineAdapter implements SimulationEngineAdapter {
  id = 'fusion-internal';
  name = 'Fusion Plasma Simulation Engine';

  supports(simulationType: SimulationType): boolean {
    return simulationType.id === 'fusion_plasma';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!params.reactorType) {
      errors.push('Reactor type is required');
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const {
      reactorType = 'tokamak',
      plasmaDensity = 1e20,
      temperature = 1e8,
      magneticField = 5,
      duration = 1,
    } = parameters as {
      reactorType?: string;
      plasmaDensity?: number;
      temperature?: number;
      magneticField?: number;
      duration?: number;
    };

    onProgress?.(10);

    // Generate plasma evolution time series
    const times: number[] = [];
    const temperatures: number[] = [];
    const densities: number[] = [];
    const fusionPower: number[] = [];
    const betaValues: number[] = [];

    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * duration;
      times.push(t);

      // Simulate plasma heating and confinement
      const heatingFactor = 1 - Math.exp(-t / 0.2);
      const confinementDecay = Math.exp(-t / 2);
      const temp = temperature * heatingFactor * (0.9 + 0.1 * confinementDecay);
      temperatures.push(temp);

      const dens = plasmaDensity * (0.95 + 0.05 * Math.sin(t * 10));
      densities.push(dens);

      // Fusion reaction rate: P ∝ n² <σv>(T)
      const sigmav = 1.1e-24 * Math.pow(temp / 1e8, 2); // Simplified reactivity
      const power = 0.25 * dens * dens * sigmav * 17.6e6 * 1.6e-19;
      fusionPower.push(power);

      // Plasma beta (ratio of plasma pressure to magnetic pressure)
      const plasmaPressure = dens * 1.38e-23 * temp;
      const magneticPressure = magneticField * magneticField / (2 * 4 * Math.PI * 1e-7);
      betaValues.push(plasmaPressure / magneticPressure);

      onProgress?.(10 + (i / steps) * 70);
    }

    onProgress?.(90);

    // Generate 2D plasma density profile
    const nx = 50;
    const ny = 50;
    const densityProfile: number[][] = [];
    for (let i = 0; i < nx; i++) {
      densityProfile[i] = [];
      for (let j = 0; j < ny; j++) {
        const x = (i - nx / 2) / (nx / 2);
        const y = (j - ny / 2) / (ny / 2);
        const r = Math.sqrt(x * x + y * y);
        // Parabolic density profile typical of tokamaks
        densityProfile[i][j] = r < 1 ? plasmaDensity * (1 - r * r) : 0;
      }
    }

    onProgress?.(100);

    // Calculate key metrics
    const avgFusionPower = fusionPower.reduce((a, b) => a + b) / fusionPower.length;
    const maxBeta = Math.max(...betaValues);
    const lawsonCriterion = plasmaDensity * (duration * 1e20); // Simplified

    return {
      scalars: {
        averageFusionPower: { value: avgFusionPower, unit: 'W/m³' },
        peakTemperature: { value: Math.max(...temperatures), unit: 'K' },
        maxBeta: { value: maxBeta * 100, unit: '%' },
        lawsonProduct: { value: lawsonCriterion, unit: 'm⁻³·s' },
        energyConfinementTime: { value: 0.5, unit: 's' },
        qFactor: { value: avgFusionPower / (1e6), unit: '' }, // Simplified Q
      },
      timeSeries: {
        plasmaTemperature: { times, values: temperatures, unit: 'K' },
        plasmaDensity: { times, values: densities, unit: 'm⁻³' },
        fusionPower: { times, values: fusionPower, unit: 'W/m³' },
        plasmaBeta: { times, values: betaValues.map(b => b * 100), unit: '%' },
      },
      fields2D: {
        densityProfile: {
          data: densityProfile,
          xRange: [-1, 1],
          yRange: [-1, 1],
          unit: 'm⁻³',
        },
      },
    };
  }
}

// Fluid Dynamics Engine
class FluidDynamicsEngineAdapter implements SimulationEngineAdapter {
  id = 'cfd-internal';
  name = 'Computational Fluid Dynamics Engine';

  supports(simulationType: SimulationType): boolean {
    return simulationType.category === 'fluid';
  }

  validateParameters(params: Record<string, unknown>, schema: SimulationType['parameterSchema']): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];
    if (!params.domainSize) {
      errors.push('Domain size is required');
    }
    return { valid: errors.length === 0, errors: errors.length > 0 ? errors : undefined };
  }

  async runSimulation(
    simulationType: SimulationType,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationOutputData> {
    const {
      nx = 64,
      ny = 64,
      reynoldsNumber = 100,
      steps = 1000,
    } = parameters as {
      nx?: number;
      ny?: number;
      reynoldsNumber?: number;
      steps?: number;
    };

    onProgress?.(10);

    // Generate velocity field (simplified 2D cavity flow)
    const velocityX: number[][] = [];
    const velocityY: number[][] = [];
    const pressure: number[][] = [];
    const vorticity: number[][] = [];

    for (let i = 0; i < nx; i++) {
      velocityX[i] = [];
      velocityY[i] = [];
      pressure[i] = [];
      vorticity[i] = [];

      for (let j = 0; j < ny; j++) {
        const x = i / (nx - 1);
        const y = j / (ny - 1);

        // Lid-driven cavity flow pattern
        velocityX[i][j] = y * (1 - y) * Math.sin(Math.PI * x);
        velocityY[i][j] = -x * (1 - x) * Math.sin(Math.PI * y) * 0.5;
        pressure[i][j] = 0.5 * (velocityX[i][j] ** 2 + velocityY[i][j] ** 2);
        vorticity[i][j] = (velocityY[i][j] - velocityX[i][j]) * reynoldsNumber / 1000;
      }

      onProgress?.(10 + (i / nx) * 80);
    }

    onProgress?.(100);

    return {
      scalars: {
        reynoldsNumber: { value: reynoldsNumber, unit: '' },
        maxVelocity: { value: 0.25, unit: 'm/s' },
        averagePressure: { value: 0.1, unit: 'Pa' },
      },
      fields2D: {
        velocityX: { data: velocityX, xRange: [0, 1], yRange: [0, 1], unit: 'm/s' },
        velocityY: { data: velocityY, xRange: [0, 1], yRange: [0, 1], unit: 'm/s' },
        pressure: { data: pressure, xRange: [0, 1], yRange: [0, 1], unit: 'Pa' },
        vorticity: { data: vorticity, xRange: [0, 1], yRange: [0, 1], unit: '1/s' },
      },
    };
  }
}

/**
 * Main Simulation Adapter Service
 *
 * Routes simulation requests to appropriate engines based on
 * domain and simulation type.
 */
class SimulationAdapterService {
  private engines: SimulationEngineAdapter[] = [];
  private runningSimulations: Map<string, SimulationResult> = new Map();

  constructor() {
    // Register all available engines
    this.engines = [
      new FDTDEngineAdapter(),
      new CasimirEngineAdapter(),
      new MolecularDynamicsEngineAdapter(),
      new DFTEngineAdapter(),
      new FusionPlasmaEngineAdapter(),
      new FluidDynamicsEngineAdapter(),
    ];
  }

  /**
   * Get available simulation types for a domain
   */
  getAvailableSimulations(domainId: DomainId): SimulationType[] {
    const domain = getDomain(domainId);
    if (!domain) return [];
    return domain.simulationTypes;
  }

  /**
   * Get simulation type by ID
   */
  getSimulationType(domainId: DomainId, simulationTypeId: string): SimulationType | undefined {
    const simulations = this.getAvailableSimulations(domainId);
    return simulations.find(s => s.id === simulationTypeId);
  }

  /**
   * Find the appropriate engine for a simulation type
   */
  private findEngine(simulationType: SimulationType): SimulationEngineAdapter | undefined {
    return this.engines.find(engine => engine.supports(simulationType));
  }

  /**
   * Validate simulation parameters
   */
  validateParameters(
    domainId: DomainId,
    simulationTypeId: string,
    parameters: Record<string, unknown>
  ): { valid: boolean; errors?: string[] } {
    const simulationType = this.getSimulationType(domainId, simulationTypeId);
    if (!simulationType) {
      return { valid: false, errors: [`Unknown simulation type: ${simulationTypeId}`] };
    }

    const engine = this.findEngine(simulationType);
    if (!engine) {
      return { valid: false, errors: [`No engine available for simulation type: ${simulationTypeId}`] };
    }

    return engine.validateParameters(parameters, simulationType.parameterSchema);
  }

  /**
   * Run a simulation
   */
  async runSimulation(
    domainId: DomainId,
    simulationTypeId: string,
    parameters: Record<string, unknown>,
    onProgress?: (progress: number) => void
  ): Promise<SimulationResult> {
    const simulationType = this.getSimulationType(domainId, simulationTypeId);
    if (!simulationType) {
      throw new Error(`Unknown simulation type: ${simulationTypeId}`);
    }

    const engine = this.findEngine(simulationType);
    if (!engine) {
      throw new Error(`No engine available for simulation type: ${simulationTypeId}`);
    }

    // Create simulation result entry
    const simulationId = `sim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const result: SimulationResult = {
      id: simulationId,
      simulationTypeId,
      status: 'running',
      progress: 0,
      startedAt: new Date(),
      parameters,
    };

    this.runningSimulations.set(simulationId, result);

    try {
      // Run the simulation
      const outputs = await engine.runSimulation(
        simulationType,
        parameters,
        (progress) => {
          result.progress = progress;
          if (onProgress) onProgress(progress);
        }
      );

      // Update result
      result.status = 'completed';
      result.progress = 100;
      result.completedAt = new Date();
      result.outputs = outputs;

      // Add visualization hints based on output schema
      result.visualizationHints = this.generateVisualizationHints(simulationType, outputs);

      return result;
    } catch (error) {
      result.status = 'failed';
      result.error = error instanceof Error ? error.message : 'Unknown error';
      throw error;
    }
  }

  /**
   * Generate visualization hints based on output data
   */
  private generateVisualizationHints(
    simulationType: SimulationType,
    outputs: SimulationOutputData
  ): VisualizationHint[] {
    const hints: VisualizationHint[] = [];

    // Use simulation type's visualization mappings
    for (const mapping of simulationType.visualizationMappings) {
      hints.push({
        outputField: mapping.outputField,
        recommendedVisualization: mapping.visualizationType,
        config: mapping.defaultConfig,
      });
    }

    // Add automatic hints based on output structure
    if (outputs.fields2D) {
      for (const fieldName of Object.keys(outputs.fields2D)) {
        if (!hints.some(h => h.outputField === fieldName)) {
          hints.push({
            outputField: fieldName,
            recommendedVisualization: 'heatmap',
            config: { colorMap: 'viridis' },
          });
        }
      }
    }

    if (outputs.timeSeries) {
      for (const fieldName of Object.keys(outputs.timeSeries)) {
        if (!hints.some(h => h.outputField === fieldName)) {
          hints.push({
            outputField: fieldName,
            recommendedVisualization: 'line_chart',
            config: { showGrid: true },
          });
        }
      }
    }

    if (outputs.structures) {
      for (const fieldName of Object.keys(outputs.structures)) {
        if (!hints.some(h => h.outputField === fieldName)) {
          hints.push({
            outputField: fieldName,
            recommendedVisualization: 'molecular_structure',
            config: { style: 'ball-and-stick' },
          });
        }
      }
    }

    return hints;
  }

  /**
   * Get simulation result by ID
   */
  getSimulationResult(simulationId: string): SimulationResult | undefined {
    return this.runningSimulations.get(simulationId);
  }

  /**
   * List available engines
   */
  listEngines(): Array<{ id: string; name: string }> {
    return this.engines.map(e => ({ id: e.id, name: e.name }));
  }
}

// Singleton instance
let simulationService: SimulationAdapterService | null = null;

export function getSimulationService(): SimulationAdapterService {
  if (!simulationService) {
    simulationService = new SimulationAdapterService();
  }
  return simulationService;
}

export { SimulationAdapterService };
