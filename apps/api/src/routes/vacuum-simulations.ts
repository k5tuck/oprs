import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, and } from 'drizzle-orm';
import { JWT_SECRET, SIMULATION_API_URL } from '../config';

export const vacuumSimulationRoutes = new Hono();

// Default system user ID for anonymous simulations
const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';

// Helper to get user ID from token
async function getUserId(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  try {
    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    return payload.sub as string;
  } catch {
    return null;
  }
}

// Vacuum Field simulation request schema
const VacuumFieldRequestSchema = z.object({
  name: z.string().min(1).max(200),
  gridResolution: z.number().int().min(32).max(512).default(128),
  massDistribution: z.enum(['spherical', 'toroidal', 'cylindrical', 'custom']).default('spherical'),
  mass: z.number().positive().default(1e-10),
  fieldExtent: z.number().positive().default(1e-6),
  projectId: z.string().uuid().optional(),
});

// Warp metric simulation request schema
const WarpMetricRequestSchema = z.object({
  name: z.string().min(1).max(200),
  bubbleRadius: z.number().positive().min(1).max(100).default(10),
  wallThickness: z.number().positive().default(1),
  velocity: z.number().positive().max(1).default(0.1),
  gridPoints: z.number().int().min(50).max(1000).default(200),
  projectId: z.string().uuid().optional(),
});

// Health check for simulation API
vacuumSimulationRoutes.get('/health', async (c) => {
  try {
    const response = await fetch(`${SIMULATION_API_URL}/health`, {
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const data = await response.json();
      return c.json({
        success: true,
        data: {
          status: 'healthy',
          simulationApi: data,
        },
      });
    } else {
      return c.json({
        success: false,
        error: { code: 'UNHEALTHY', message: 'Simulation API is not responding correctly' },
      }, 503);
    }
  } catch (error) {
    return c.json({
      success: false,
      error: { code: 'UNREACHABLE', message: 'Cannot reach simulation API' },
    }, 503);
  }
});

// Create vacuum field simulation
vacuumSimulationRoutes.post('/vacuum-field', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = VacuumFieldRequestSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid simulation parameters',
        details: validation.error.issues,
      },
    }, 400);
  }

  const { name, gridResolution, massDistribution, mass, fieldExtent, projectId } = validation.data;

  // Create pending simulation in database
  const newSim = await db
    .insert(schema.simulations)
    .values({
      userId: userId ?? SYSTEM_USER_ID,
      projectId: projectId ?? null,
      name,
      type: 'vacuum-field',
      parameters: {
        gridResolution,
        massDistribution,
        mass,
        fieldExtent,
      },
      status: 'pending',
      progress: 0,
    })
    .returning();

  const sim = newSim[0];

  // Start async simulation
  runVacuumFieldSimulation(sim.id, validation.data).catch((err) => {
    console.error('Vacuum field simulation error:', err);
  });

  return c.json({
    success: true,
    data: {
      id: sim.id,
      name: sim.name,
      status: sim.status,
      parameters: sim.parameters,
      createdAt: sim.createdAt.toISOString(),
    },
  }, 201);
});

// Async function to run vacuum field simulation
async function runVacuumFieldSimulation(
  simId: string,
  params: z.infer<typeof VacuumFieldRequestSchema>
) {
  try {
    // Update status to running
    await db
      .update(schema.simulations)
      .set({ status: 'running', progress: 10 })
      .where(eq(schema.simulations.id, simId));

    // Call simulation API
    const response = await fetch(`${SIMULATION_API_URL}/api/v1/vacuum-field/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grid_resolution: params.gridResolution,
        mass_distribution: params.massDistribution,
        mass_kg: params.mass,
        field_extent_m: params.fieldExtent,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      await db
        .update(schema.simulations)
        .set({
          status: 'failed',
          errorMessage: `Simulation API error: ${errorText}`,
        })
        .where(eq(schema.simulations.id, simId));
      return;
    }

    const result = await response.json();

    // Update with results
    await db
      .update(schema.simulations)
      .set({
        status: 'completed',
        progress: 100,
        results: result,
        completedAt: new Date(),
      })
      .where(eq(schema.simulations.id, simId));
  } catch (error) {
    console.error('Vacuum field simulation error:', error);
    await db
      .update(schema.simulations)
      .set({
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      })
      .where(eq(schema.simulations.id, simId));
  }
}

// Create warp metric simulation
vacuumSimulationRoutes.post('/warp-metric', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = WarpMetricRequestSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid simulation parameters',
        details: validation.error.issues,
      },
    }, 400);
  }

  const { name, bubbleRadius, wallThickness, velocity, gridPoints, projectId } = validation.data;

  // Create pending simulation in database
  const newSim = await db
    .insert(schema.simulations)
    .values({
      userId: userId ?? SYSTEM_USER_ID,
      projectId: projectId ?? null,
      name,
      type: 'warp-metric',
      parameters: {
        bubbleRadius,
        wallThickness,
        velocity,
        gridPoints,
      },
      status: 'pending',
      progress: 0,
    })
    .returning();

  const sim = newSim[0];

  // Start async simulation
  runWarpMetricSimulation(sim.id, validation.data).catch((err) => {
    console.error('Warp metric simulation error:', err);
  });

  return c.json({
    success: true,
    data: {
      id: sim.id,
      name: sim.name,
      status: sim.status,
      parameters: sim.parameters,
      createdAt: sim.createdAt.toISOString(),
    },
  }, 201);
});

// Async function to run warp metric simulation
async function runWarpMetricSimulation(
  simId: string,
  params: z.infer<typeof WarpMetricRequestSchema>
) {
  try {
    // Update status to running
    await db
      .update(schema.simulations)
      .set({ status: 'running', progress: 10 })
      .where(eq(schema.simulations.id, simId));

    // Call simulation API
    const response = await fetch(`${SIMULATION_API_URL}/api/v1/warp-metric/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bubble_radius_m: params.bubbleRadius,
        wall_thickness_m: params.wallThickness,
        velocity_c: params.velocity,
        grid_points: params.gridPoints,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      await db
        .update(schema.simulations)
        .set({
          status: 'failed',
          errorMessage: `Simulation API error: ${errorText}`,
        })
        .where(eq(schema.simulations.id, simId));
      return;
    }

    const result = await response.json();

    // Update with results
    await db
      .update(schema.simulations)
      .set({
        status: 'completed',
        progress: 100,
        results: result,
        completedAt: new Date(),
      })
      .where(eq(schema.simulations.id, simId));
  } catch (error) {
    console.error('Warp metric simulation error:', error);
    await db
      .update(schema.simulations)
      .set({
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      })
      .where(eq(schema.simulations.id, simId));
  }
}

// List vacuum simulations
vacuumSimulationRoutes.get('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const type = c.req.query('type');

  try {
    let query = db
      .select()
      .from(schema.simulations)
      .where(
        type
          ? eq(schema.simulations.type, type)
          : undefined
      );

    const sims = await query
      .orderBy(desc(schema.simulations.createdAt))
      .limit(100);

    // Filter to vacuum-related types
    const vacuumTypes = ['vacuum-field', 'warp-metric', 'casimir-vacuum', 'geodesic'];
    const filteredSims = type
      ? sims
      : sims.filter(s => vacuumTypes.includes(s.type));

    return c.json({
      success: true,
      data: filteredSims.map((sim) => ({
        id: sim.id,
        name: sim.name,
        type: sim.type,
        status: sim.status,
        progress: sim.progress,
        parameters: sim.parameters,
        results: sim.status === 'completed' ? sim.results : undefined,
        createdAt: sim.createdAt.toISOString(),
        completedAt: sim.completedAt?.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List vacuum simulations error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch simulations' },
    }, 500);
  }
});

// Get simulation by ID
vacuumSimulationRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');

  try {
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.id, id))
      .limit(1);

    if (sims.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Simulation not found' },
      }, 404);
    }

    const sim = sims[0];
    return c.json({
      success: true,
      data: {
        id: sim.id,
        name: sim.name,
        type: sim.type,
        status: sim.status,
        progress: sim.progress,
        parameters: sim.parameters,
        results: sim.results,
        errorMessage: sim.errorMessage,
        createdAt: sim.createdAt.toISOString(),
        completedAt: sim.completedAt?.toISOString(),
      },
    });
  } catch (error) {
    console.error('Get simulation error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch simulation' },
    }, 500);
  }
});

// Proxy route to simulation API for geodesic computation
vacuumSimulationRoutes.post('/geodesic', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();

  try {
    const response = await fetch(`${SIMULATION_API_URL}/api/v1/geodesic/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return c.json({
        success: false,
        error: { code: 'SIMULATION_ERROR', message: errorText },
      }, response.status as 400 | 401 | 403 | 404 | 500 | 502 | 503);
    }

    const result = await response.json();
    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Geodesic computation error:', error);
    return c.json({
      success: false,
      error: { code: 'SIMULATION_UNREACHABLE', message: 'Cannot reach simulation API' },
    }, 503);
  }
});

// Proxy route to simulation API for spacetime metrics
vacuumSimulationRoutes.post('/spacetime', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();

  try {
    const response = await fetch(`${SIMULATION_API_URL}/api/v1/spacetime/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return c.json({
        success: false,
        error: { code: 'SIMULATION_ERROR', message: errorText },
      }, response.status as 400 | 401 | 403 | 404 | 500 | 502 | 503);
    }

    const result = await response.json();
    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Spacetime computation error:', error);
    return c.json({
      success: false,
      error: { code: 'SIMULATION_UNREACHABLE', message: 'Cannot reach simulation API' },
    }, 503);
  }
});

// Get available experiment templates from simulation API
vacuumSimulationRoutes.get('/templates', async (c) => {
  try {
    const response = await fetch(`${SIMULATION_API_URL}/api/v1/templates`);

    if (!response.ok) {
      // Return default templates if simulation API is unavailable
      return c.json({
        success: true,
        data: [
          {
            id: 'vacuum-field-spherical',
            name: 'Spherical Vacuum Field',
            type: 'vacuum-field',
            description: 'Compute vacuum energy density around a spherical mass distribution',
            defaultParams: { gridResolution: 128, massDistribution: 'spherical', mass: 1e-10, fieldExtent: 1e-6 },
          },
          {
            id: 'alcubierre-standard',
            name: 'Alcubierre Warp Metric',
            type: 'warp-metric',
            description: 'Standard Alcubierre warp bubble configuration',
            defaultParams: { bubbleRadius: 10, wallThickness: 1, velocity: 0.1, gridPoints: 200 },
          },
          {
            id: 'casimir-parallel',
            name: 'Casimir Parallel Plates',
            type: 'casimir',
            description: 'Casimir effect between parallel conducting plates',
            defaultParams: { gap_nm: 100, material: 'gold', temperature_k: 300 },
          },
        ],
      });
    }

    const result = await response.json() as { templates?: unknown[] };
    return c.json({ success: true, data: result.templates ?? result });
  } catch (error) {
    console.error('Get templates error:', error);
    return c.json({
      success: true,
      data: [
        {
          id: 'vacuum-field-spherical',
          name: 'Spherical Vacuum Field',
          type: 'vacuum-field',
          description: 'Compute vacuum energy density around a spherical mass distribution',
          defaultParams: { gridResolution: 128, massDistribution: 'spherical', mass: 1e-10, fieldExtent: 1e-6 },
        },
        {
          id: 'alcubierre-standard',
          name: 'Alcubierre Warp Metric',
          type: 'warp-metric',
          description: 'Standard Alcubierre warp bubble configuration',
          defaultParams: { bubbleRadius: 10, wallThickness: 1, velocity: 0.1, gridPoints: 200 },
        },
      ],
    });
  }
});

// Delete a simulation
vacuumSimulationRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.id, id))
      .limit(1);

    if (sims.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Simulation not found' },
      }, 404);
    }

    await db.delete(schema.simulations).where(eq(schema.simulations.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete simulation error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete simulation' },
    }, 500);
  }
});

// ============================================================================
// CASIMIR-WARP COUPLING ENDPOINTS
// ============================================================================

// Casimir-Warp bridge calculation schema
const CasimirWarpBridgeSchema = z.object({
  name: z.string().min(1).max(200),
  bubbleRadius: z.number().positive().default(10),
  wallThickness: z.number().positive().default(1),
  velocityFraction: z.number().positive().max(1).default(0.1),
  plateSeparation: z.number().positive().default(100e-9),
  plateArea: z.number().positive().default(1.0),
  numCavities: z.number().int().positive().default(1000),
  material: z.enum(['perfect_conductor', 'gold', 'aluminum', 'silver', 'copper', 'silicon']).default('gold'),
  temperature: z.number().positive().default(300),
  projectId: z.string().uuid().optional(),
});

// Calculate Casimir-Warp bridge
vacuumSimulationRoutes.post('/casimir-warp/bridge', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = CasimirWarpBridgeSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid parameters',
        details: validation.error.issues,
      },
    }, 400);
  }

  const params = validation.data;

  // Physical constants
  const HBAR = 1.054571817e-34;
  const C = 299792458;
  const G = 6.6743e-11;
  const PI = Math.PI;

  // Material conductivity factors
  const materialFactors: Record<string, number> = {
    perfect_conductor: 1.0,
    gold: 0.85,
    aluminum: 0.90,
    silver: 0.88,
    copper: 0.82,
    silicon: 0.50,
  };

  const materialFactor = materialFactors[params.material] ?? 1.0;

  // Casimir energy density: ρ = -π²ℏc/(720a⁴)
  const casimirDensity = -(Math.pow(PI, 2) * HBAR * C) / (720 * Math.pow(params.plateSeparation, 4)) * materialFactor;

  // Total Casimir energy
  const cavityVolume = params.plateArea * params.plateSeparation;
  const totalCasimirEnergy = casimirDensity * cavityVolume * params.numCavities;

  // Alcubierre exotic matter requirement
  const v = params.velocityFraction * C;
  const warpEnergy = -(Math.pow(C, 4) / G) * Math.pow(v, 2) * Math.pow(params.bubbleRadius, 2) / params.wallThickness;

  // Analysis
  const satisfactionRatio = Math.abs(totalCasimirEnergy) / Math.abs(warpEnergy);
  const cavitiesNeeded = params.numCavities / satisfactionRatio;

  // Coupling regime
  let regime = 'negligible';
  if (satisfactionRatio > 1e-30) regime = 'negligible';
  if (satisfactionRatio > 1e-20) regime = 'weak';
  if (satisfactionRatio > 1e-10) regime = 'moderate';
  if (satisfactionRatio > 0.01) regime = 'strong';
  if (satisfactionRatio > 0.1) regime = 'maximal';

  // Scale comparisons
  const jupiterMass = 1.898e27;
  const solarMass = 1.989e30;
  const massEquivalent = warpEnergy / Math.pow(C, 2);

  // Save to database
  const newSim = await db
    .insert(schema.simulations)
    .values({
      userId: userId ?? SYSTEM_USER_ID,
      projectId: params.projectId ?? null,
      name: params.name,
      type: 'casimir-warp-bridge',
      parameters: params,
      status: 'completed',
      progress: 100,
      results: {
        casimirEnergyDensity: casimirDensity,
        totalCasimirEnergy,
        warpEnergyRequired: warpEnergy,
        satisfactionRatio,
        cavitiesNeeded: isFinite(cavitiesNeeded) ? cavitiesNeeded : null,
        couplingRegime: regime,
        massEquivalent,
        scaleComparison: {
          jupiterMasses: Math.abs(massEquivalent) / jupiterMass,
          solarMasses: Math.abs(massEquivalent) / solarMass,
        },
        isViable: satisfactionRatio > 1e-20 && cavitiesNeeded < 1e30,
      },
      completedAt: new Date(),
    })
    .returning();

  const results = newSim[0].results as Record<string, unknown> | null;
  return c.json({
    success: true,
    data: {
      id: newSim[0].id,
      ...(results ?? {}),
    },
  });
});

// Energy conditions check schema
const EnergyConditionsSchema = z.object({
  plateSeparation: z.number().positive().default(100e-9),
  material: z.enum(['perfect_conductor', 'gold', 'aluminum']).default('perfect_conductor'),
  checkType: z.enum(['casimir', 'alcubierre', 'custom']).default('casimir'),
  customEnergyDensity: z.number().optional(),
  customPressures: z.array(z.number()).length(3).optional(),
  bubbleRadius: z.number().positive().optional(),
  wallThickness: z.number().positive().optional(),
  velocity: z.number().positive().max(1).optional(),
});

// Check energy conditions
vacuumSimulationRoutes.post('/casimir-warp/energy-conditions', async (c) => {
  const body = await c.req.json();
  const validation = EnergyConditionsSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid parameters', details: validation.error.issues },
    }, 400);
  }

  const params = validation.data;
  const HBAR = 1.054571817e-34;
  const C = 299792458;
  const G = 6.6743e-11;
  const PI = Math.PI;

  let rho: number;
  let pressures: [number, number, number];

  if (params.checkType === 'casimir') {
    const a = params.plateSeparation;
    rho = -(Math.pow(PI, 2) * HBAR * C) / (720 * Math.pow(a, 4));
    // Casimir: T = diag(ρ, ρ, ρ, -3ρ)
    pressures = [rho, rho, -3 * rho];
  } else if (params.checkType === 'alcubierre') {
    const r = params.bubbleRadius ?? 10;
    const sigma = params.wallThickness ?? 1;
    const v = (params.velocity ?? 0.1) * C;
    rho = -(Math.pow(C, 4) / (32 * PI * G)) * Math.pow(v / C, 2) / Math.pow(sigma, 2);
    pressures = [rho, -rho, -rho];
  } else {
    rho = params.customEnergyDensity ?? 0;
    pressures = (params.customPressures ?? [0, 0, 0]) as [number, number, number];
  }

  // Check energy conditions
  const checkWeak = () => {
    const densityOk = rho >= 0;
    const pressureOk = pressures.every(p => rho + p >= 0);
    return { satisfied: densityOk && pressureOk, minValue: Math.min(rho, ...pressures.map(p => rho + p)) };
  };

  const checkNull = () => {
    const values = pressures.map(p => rho + p);
    return { satisfied: values.every(v => v >= 0), minValue: Math.min(...values) };
  };

  const checkDominant = () => {
    const densityOk = rho >= 0;
    const pressureOk = pressures.every(p => rho >= Math.abs(p));
    return { satisfied: densityOk && pressureOk, minValue: rho - Math.max(...pressures.map(Math.abs)) };
  };

  const checkStrong = () => {
    const traceOk = rho + pressures[0] + pressures[1] + pressures[2] >= 0;
    const individualOk = pressures.every(p => rho + p >= 0);
    return { satisfied: traceOk && individualOk, minValue: rho + pressures[0] + pressures[1] + pressures[2] };
  };

  const weak = checkWeak();
  const nullCond = checkNull();
  const dominant = checkDominant();
  const strong = checkStrong();

  const violatedConditions = [];
  if (!weak.satisfied) violatedConditions.push('weak');
  if (!nullCond.satisfied) violatedConditions.push('null');
  if (!dominant.satisfied) violatedConditions.push('dominant');
  if (!strong.satisfied) violatedConditions.push('strong');

  return c.json({
    success: true,
    data: {
      energyDensity: rho,
      pressures,
      trace: rho + pressures[0] + pressures[1] + pressures[2],
      conditions: {
        weak: { ...weak, inequality: 'ρ ≥ 0 AND ρ + p_i ≥ 0' },
        null: { ...nullCond, inequality: 'ρ + p_i ≥ 0' },
        dominant: { ...dominant, inequality: 'ρ ≥ 0 AND ρ ≥ |p_i|' },
        strong: { ...strong, inequality: 'ρ + Σp_i ≥ 0 AND ρ + p_i ≥ 0' },
      },
      violatedConditions,
      requiresExoticMatter: violatedConditions.length > 0,
      interpretation: violatedConditions.length > 0
        ? 'Configuration requires exotic matter (negative energy density). Casimir effect can provide this.'
        : 'All energy conditions satisfied. Normal matter configuration.',
    },
  });
});

// Traversability analysis schema
const TraversabilitySchema = z.object({
  bubbleRadius: z.number().positive().default(10),
  wallThickness: z.number().positive().default(1),
  velocityFraction: z.number().positive().max(10).default(0.1),
});

// Analyze traversability
vacuumSimulationRoutes.post('/casimir-warp/traversability', async (c) => {
  const body = await c.req.json();
  const validation = TraversabilitySchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid parameters', details: validation.error.issues },
    }, 400);
  }

  const { bubbleRadius, wallThickness, velocityFraction } = validation.data;
  const C = 299792458;
  const v = velocityFraction * C;

  // Tidal forces
  const tidalAccel = (Math.pow(v, 2) / bubbleRadius) * Math.pow(bubbleRadius / wallThickness, 2);
  const gEarth = 9.81;
  const isTidalSurvivable = tidalAccel < 100 * gEarth;

  // Horizon analysis
  const hasHorizon = velocityFraction >= 1.0;

  // Causality (CTCs)
  const hasCTCs = velocityFraction > 1.0;

  // Stability
  const wallRatio = wallThickness / bubbleRadius;
  const isStable = wallRatio > 0.1 && velocityFraction < 0.5;

  const isTraversable = isTidalSurvivable && !hasHorizon && !hasCTCs && isStable;

  return c.json({
    success: true,
    data: {
      isTraversable,
      tidalForces: {
        maxAcceleration: tidalAccel,
        earthGravityRatio: tidalAccel / gEarth,
        isSurvivable: isTidalSurvivable,
      },
      horizons: {
        hasHorizon,
        type: hasHorizon ? 'apparent' : null,
        allowsOutgoingSignals: !hasHorizon,
      },
      causality: {
        hasCTCs,
        causalityPreserved: !hasCTCs,
        notes: hasCTCs
          ? 'Superluminal travel may allow closed timelike curves (time travel paradoxes possible)'
          : 'Subluminal configuration preserves causality',
      },
      stability: {
        isStable,
        wallRatio,
        recommendation: wallRatio < 0.1
          ? 'Increase wall thickness for stability'
          : velocityFraction >= 0.5
            ? 'Reduce velocity for stability'
            : 'Configuration is stable',
      },
    },
  });
});

// Metric comparison
vacuumSimulationRoutes.post('/casimir-warp/compare-metrics', async (c) => {
  const body = await c.req.json();
  const { bubbleRadius = 10, wallThickness = 1, velocity = 0.1 } = body;

  const C = 299792458;
  const G = 6.6743e-11;
  const v = velocity * C;
  const sigma = wallThickness;

  // Standard Alcubierre
  const alcubierreEnergy = -(Math.pow(C, 4) / G) * Math.pow(v, 2) * Math.pow(bubbleRadius, 2) / sigma;

  // Van den Broeck (uses much smaller external radius)
  const externalRadius = 1e-20;
  const vdbEnergy = -(Math.pow(C, 4) / G) * Math.pow(v, 2) * Math.pow(externalRadius, 2) / (externalRadius * 0.1);

  // Natário (similar magnitude, different distribution)
  const natarioEnergy = alcubierreEnergy / 2;

  // White toroidal (~10x improvement)
  const whiteEnergy = alcubierreEnergy / 10;

  const metrics = [
    {
      name: 'Alcubierre',
      energy: alcubierreEnergy,
      relativeToAlcubierre: 1.0,
      features: ['Original warp drive', 'Simplest analysis', 'Highest energy'],
    },
    {
      name: 'Van den Broeck',
      energy: vdbEnergy,
      relativeToAlcubierre: vdbEnergy / alcubierreEnergy,
      features: ['Microscopic exterior', 'Dramatically reduced energy', 'Higher local density'],
    },
    {
      name: 'Natário',
      energy: natarioEnergy,
      relativeToAlcubierre: natarioEnergy / alcubierreEnergy,
      features: ['Zero expansion', 'No apparent horizon', 'Reduced quantum instabilities'],
    },
    {
      name: 'White Toroidal',
      energy: whiteEnergy,
      relativeToAlcubierre: whiteEnergy / alcubierreEnergy,
      features: ['Toroidal geometry', 'Oscillating walls', '~10x energy reduction'],
    },
  ].sort((a, b) => Math.abs(a.energy) - Math.abs(b.energy));

  return c.json({
    success: true,
    data: {
      parameters: { bubbleRadius, wallThickness, velocity },
      metrics,
      recommended: metrics[0].name,
      summary: `For a ${bubbleRadius}m bubble at ${velocity}c, ${metrics[0].name} requires the least exotic matter.`,
    },
  });
});

// Scaling analysis
vacuumSimulationRoutes.post('/casimir-warp/scaling', async (c) => {
  const body = await c.req.json();
  const {
    separationMin = 10e-9,
    separationMax = 1000e-9,
    radiusMin = 1,
    radiusMax = 100,
    numPoints = 20,
  } = body;

  const HBAR = 1.054571817e-34;
  const C = 299792458;
  const G = 6.6743e-11;
  const PI = Math.PI;

  const points = [];
  for (let i = 0; i < numPoints; i++) {
    const t = i / (numPoints - 1);
    const separation = separationMin * Math.pow(separationMax / separationMin, t);
    const radius = radiusMin + t * (radiusMax - radiusMin);

    const casimirDensity = Math.pow(PI, 2) * HBAR * C / (720 * Math.pow(separation, 4));
    const warpDensity = (Math.pow(C, 4) / G) * 0.01 / (radius * 1.0);
    const ratio = casimirDensity / warpDensity;

    const cavityArea = 0.01 * 0.01;
    const bubbleSurface = 4 * PI * Math.pow(radius, 2);
    const baseCavities = bubbleSurface / cavityArea;
    const cavitiesNeeded = baseCavities / ratio;

    points.push({
      separation,
      separationNm: separation * 1e9,
      bubbleRadius: radius,
      casimirDensity: -casimirDensity,
      satisfactionRatio: ratio,
      cavitiesNeeded: isFinite(cavitiesNeeded) ? cavitiesNeeded : null,
      isFeasible: cavitiesNeeded < 1e20 && separation > 5e-9,
    });
  }

  // Find optimal
  const feasiblePoints = points.filter(p => p.isFeasible);
  const optimal = feasiblePoints.reduce((best, p) =>
    p.satisfactionRatio > (best?.satisfactionRatio ?? 0) ? p : best,
    feasiblePoints[0]
  );

  return c.json({
    success: true,
    data: {
      scalingLaws: {
        casimir: { formula: 'ρ = -π²ℏc/(720a⁴)', exponent: -4, parameter: 'plate separation' },
        warp: { formula: 'E = -(c⁴/G) × v² × R² / σ', exponent: 2, parameter: 'bubble radius' },
      },
      points,
      optimal: optimal ?? null,
      limitingFactors: [
        'Minimum plate separation limited by atomic spacing (~1nm)',
        'Casimir effect is inherently weak compared to GR energy scales',
        'Large bubbles require exponentially more cavities',
      ],
    },
  });
});

// ============================================================================
// FUSION DRIVE ENDPOINTS
// ============================================================================

// Fusion reactor types with metadata
const REACTOR_TYPES = {
  tokamak: { name: 'Tokamak', trl: 7, category: 'magnetic', description: 'Toroidal magnetic confinement with plasma current. Most mature (ITER, JET).' },
  spherical_tokamak: { name: 'Spherical Tokamak', trl: 6, category: 'magnetic', description: 'Compact tokamak with low aspect ratio.' },
  stellarator: { name: 'Stellarator', trl: 6, category: 'magnetic', description: 'Twisted 3D magnetic geometry without plasma current (W7-X).' },
  mirror_machine: { name: 'Mirror Machine', trl: 5, category: 'magnetic', description: 'Linear magnetic bottle with end mirrors.' },
  field_reversed_configuration: { name: 'Field-Reversed Configuration (FRC)', trl: 5, category: 'magnetic', description: 'Compact toroid, ideal for propulsion (TAE, Helion).' },
  spheromak: { name: 'Spheromak', trl: 4, category: 'magnetic', description: 'Compact toroid with both toroidal and poloidal fields.' },
  z_pinch: { name: 'Z-Pinch', trl: 4, category: 'magnetic', description: 'Uses plasma current for magnetic compression.' },
  dense_plasma_focus: { name: 'Dense Plasma Focus', trl: 4, category: 'magnetic', description: 'Pulsed device creating extremely dense plasma (Focus Fusion).' },
  inertial_laser: { name: 'Laser ICF', trl: 6, category: 'inertial', description: 'Laser-driven compression. NIF achieved ignition in 2022.' },
  inertial_ion: { name: 'Heavy Ion ICF', trl: 3, category: 'inertial', description: 'Heavy ion beams compress fuel.' },
  magnetized_target: { name: 'Magnetized Target Fusion', trl: 4, category: 'hybrid', description: 'Compression of magnetized plasma (General Fusion).' },
  inertial_electrostatic: { name: 'Inertial Electrostatic (IEC)', trl: 3, category: 'electrostatic', description: 'Ions accelerated by electrostatic fields (Fusor).' },
  polywell: { name: 'Polywell', trl: 3, category: 'electrostatic', description: 'Polyhedral magnetic cusp with virtual cathode.' },
  avalanche_superconductor: { name: 'Avalanche Superconductor', trl: 2, category: 'hybrid', description: 'Novel superconductor-based static confinement for modular aneutronic fusion.' },
  compact_fusion: { name: 'Compact Fusion Reactor', trl: 3, category: 'hybrid', description: 'Lockheed Martin cusp confinement design.' },
  magneto_inertial: { name: 'Magneto-Inertial Fusion', trl: 4, category: 'hybrid', description: 'Hybrid magnetic/inertial approach (Helion).' },
  colliding_beam: { name: 'Colliding Beam Fusion', trl: 4, category: 'hybrid', description: 'Accelerated ion beams collide head-on (TAE).' },
  muon_catalyzed: { name: 'Muon-Catalyzed Fusion', trl: 3, category: 'exotic', description: 'Muons catalyze fusion at low temperatures.' },
  lattice_confinement: { name: 'Lattice Confinement', trl: 2, category: 'exotic', description: 'Fusion in metal lattice structures (NASA).' },
  pyroelectric: { name: 'Pyroelectric Fusion', trl: 2, category: 'exotic', description: 'Pyroelectric crystals accelerate ions.' },
  sonofusion: { name: 'Sonofusion', trl: 1, category: 'exotic', description: 'Acoustic cavitation-driven fusion.' },
};

// Fuel cycle data
const FUEL_CYCLES = {
  d_t: {
    name: 'D-T (Deuterium-Tritium)',
    ignitionTemp: 4, // keV
    optimalTemp: 15,
    energyPerReaction: 17.6, // MeV
    chargedFraction: 0.20,
    aneutronic: false,
  },
  d_d: {
    name: 'D-D (Deuterium-Deuterium)',
    ignitionTemp: 15,
    optimalTemp: 50,
    energyPerReaction: 3.65,
    chargedFraction: 0.66,
    aneutronic: false,
  },
  d_he3: {
    name: 'D-He³ (Deuterium-Helium-3)',
    ignitionTemp: 60,
    optimalTemp: 100,
    energyPerReaction: 18.3,
    chargedFraction: 0.95,
    aneutronic: true,
  },
  p_b11: {
    name: 'p-B¹¹ (Proton-Boron-11)',
    ignitionTemp: 300,
    optimalTemp: 550,
    energyPerReaction: 8.7,
    chargedFraction: 1.0,
    aneutronic: true,
  },
  he3_he3: {
    name: 'He³-He³',
    ignitionTemp: 100,
    optimalTemp: 200,
    energyPerReaction: 12.86,
    chargedFraction: 1.0,
    aneutronic: true,
  },
};

// Physical constants for fusion calculations
const FUSION_CONSTANTS = {
  K_B: 1.380649e-23,      // Boltzmann constant (J/K)
  KEV: 1.602176634e-16,   // keV in Joules
  EV: 1.602176634e-19,    // eV in Joules
  MU_0: 1.25663706212e-6, // Vacuum permeability
  M_D: 3.344e-27,         // Deuterium mass (kg)
  C: 299792458,           // Speed of light
  G_0: 9.80665,           // Standard gravity
};

// Calculate reactivity <σv> for D-T fusion
function calculateReactivity(fuelType: string, temperatureKev: number): number {
  const t = temperatureKev;

  if (fuelType === 'd_t') {
    if (t < 0.2 || t > 100) return 1e-30;
    // Bosch-Hale approximation
    const bg = 34.3827;
    const c1 = 1.17302e-9;
    const c2 = 1.51361e-2;
    const theta = t / (1.0 - t * c2 / (1.0 + t * 0.0));
    const xi = Math.pow(bg * bg / (4.0 * theta), 1.0 / 3.0);
    return c1 * Math.sqrt(xi / Math.pow(t, 3)) * Math.exp(-3.0 * xi);
  }

  if (fuelType === 'd_d') {
    if (t < 0.5 || t > 200) return 1e-30;
    return 2.33e-14 * Math.pow(t, -2/3) * Math.exp(-18.76 * Math.pow(t, -1/3)) * (1 + 0.0571 * t) * 1e-6;
  }

  if (fuelType === 'd_he3') {
    if (t < 1 || t > 500) return 1e-30;
    return 5.51e-14 * Math.pow(t, -2/3) * Math.exp(-37.0 * Math.pow(t, -1/3)) * (1 + 0.018 * t) * 1e-6;
  }

  if (fuelType === 'p_b11') {
    if (t < 10 || t > 1000) return 1e-32;
    return 3.0e-16 * Math.pow(t, -2/3) * Math.exp(-148.0 * Math.pow(t, -1/3)) * (1 + 0.001 * t) * 1e-6;
  }

  return 1e-30;
}

// List available reactor types
vacuumSimulationRoutes.get('/fusion/reactor-types', async (c) => {
  return c.json({
    success: true,
    data: Object.entries(REACTOR_TYPES).map(([id, info]) => ({
      id,
      ...info,
    })),
  });
});

// List available fuel cycles
vacuumSimulationRoutes.get('/fusion/fuel-cycles', async (c) => {
  return c.json({
    success: true,
    data: Object.entries(FUEL_CYCLES).map(([id, info]) => ({
      id,
      ...info,
    })),
  });
});

// Main fusion reactor analysis endpoint
vacuumSimulationRoutes.post('/fusion/analyze', async (c) => {
  const body = await c.req.json();
  const {
    reactorType = 'tokamak',
    fuelCycle = 'd_t',
    temperatureKev = 15,
    densityM3 = 1e20,
    magneticFieldT = 5,
    plasmaRadiusM = 2,
    aspectRatio = 3,
    inputPowerW = 50e6,
    mode = 'power', // 'power' or 'propulsion'
  } = body;

  const reactor = REACTOR_TYPES[reactorType as keyof typeof REACTOR_TYPES] || REACTOR_TYPES.tokamak;
  const fuel = FUEL_CYCLES[fuelCycle as keyof typeof FUEL_CYCLES] || FUEL_CYCLES.d_t;

  // Plasma analysis
  const tJ = temperatureKev * FUSION_CONSTANTS.KEV;
  const tK = tJ / FUSION_CONSTANTS.K_B;
  const pressurePa = 2 * densityM3 * FUSION_CONSTANTS.K_B * tK;
  const beta = magneticFieldT > 0
    ? 2 * FUSION_CONSTANTS.MU_0 * pressurePa / (magneticFieldT * magneticFieldT)
    : null;

  // Volume calculation (toroidal for tokamak/stellarator)
  const majorRadius = aspectRatio * plasmaRadiusM;
  const volume = 2 * Math.PI * Math.PI * majorRadius * plasmaRadiusM * plasmaRadiusM;

  // Reactivity and reaction rate
  const sigmaV = calculateReactivity(fuelCycle, temperatureKev);
  const volumetricRate = densityM3 * densityM3 * sigmaV / 4;
  const totalRate = volumetricRate * volume;

  // Power calculations
  const energyJ = fuel.energyPerReaction * 1e6 * FUSION_CONSTANTS.EV;
  const fusionPowerW = totalRate * energyJ;
  const chargedPowerW = fusionPowerW * fuel.chargedFraction;
  const neutronPowerW = fusionPowerW * (1 - fuel.chargedFraction);

  // Q factor
  const qFactor = fusionPowerW / Math.max(inputPowerW, 1);

  // Confinement time estimate (simplified IPB98 for tokamak)
  const pMW = inputPowerW / 1e6;
  const iP = 15; // Assumed plasma current in MA
  let tauE = 0.1;
  if (reactorType === 'tokamak' || reactorType === 'spherical_tokamak') {
    tauE = 0.0562 * Math.pow(iP, 0.93) * Math.pow(magneticFieldT, 0.15)
      * Math.pow(densityM3 / 1e19, 0.41) * Math.pow(plasmaRadiusM, 1.97)
      * Math.pow(1 / aspectRatio, 0.58) * Math.pow(pMW, -0.69);
  } else if (reactorType === 'stellarator') {
    tauE = 0.134 * Math.pow(plasmaRadiusM, 2.28) * Math.pow(densityM3 / 1e19, 0.54)
      * Math.pow(magneticFieldT, 0.84) * Math.pow(pMW, -0.61);
  } else if (reactorType === 'field_reversed_configuration') {
    tauE = 1e-3 * plasmaRadiusM * plasmaRadiusM * magneticFieldT / Math.sqrt(temperatureKev);
  } else {
    tauE = 1e-4 * plasmaRadiusM * plasmaRadiusM;
  }

  // Triple product
  const tripleProduct = densityM3 * temperatureKev * tauE;
  const requiredTriple = fuelCycle === 'd_t' ? 3e21 : fuelCycle === 'd_d' ? 1e23 : 5e23;
  const ignitionFraction = tripleProduct / requiredTriple;

  // Propulsion calculations (if applicable)
  let propulsion = null;
  if (mode === 'propulsion') {
    const directConvEff = fuel.aneutronic ? 0.8 : 0.4;
    const availablePower = chargedPowerW * directConvEff;

    // Exhaust velocity for charged particle direct exhaust
    const vExhaust = fuel.aneutronic
      ? Math.sqrt(2 * energyJ / (6.646e-27 * 3)) // Alpha particles
      : 50000; // Heated propellant

    const massFlow = 2 * availablePower / (vExhaust * vExhaust);
    const thrust = massFlow * vExhaust;
    const isp = vExhaust / FUSION_CONSTANTS.G_0;

    propulsion = {
      exhaustVelocityMs: vExhaust,
      specificImpulseS: isp,
      thrustN: thrust,
      massFlowKgS: massFlow,
      directConversionEfficiency: directConvEff,
      interplanetaryCapable: isp > 1000 && thrust > 0.1,
      interstellarPrecursorCapable: isp > 10000 && thrust > 1,
    };
  }

  // Feasibility assessment
  const challenges = [];
  if (qFactor < 1) challenges.push(`Need ${(1/qFactor).toFixed(0)}× improvement in Q to reach breakeven`);
  if (ignitionFraction < 1) challenges.push('Triple product below ignition threshold');
  if (temperatureKev < fuel.ignitionTemp) challenges.push(`Temperature below ignition threshold (${fuel.ignitionTemp} keV)`);
  if (beta && beta > 0.1) challenges.push('Beta exceeds stability limits');

  const advantages = [];
  if (fuel.aneutronic) advantages.push('Aneutronic: minimal neutron damage');
  if (reactorType === 'field_reversed_configuration') advantages.push('Compact, good for propulsion');
  if (reactorType === 'stellarator') advantages.push('Inherently steady-state');
  if (reactor.trl >= 6) advantages.push('High technology readiness');

  return c.json({
    success: true,
    data: {
      config: {
        reactorType,
        reactorName: reactor.name,
        fuelCycle,
        fuelName: fuel.name,
        temperatureKev,
        densityM3,
        magneticFieldT,
        plasmaRadiusM,
        aspectRatio,
        inputPowerW,
        mode,
      },
      plasma: {
        temperatureK: tK,
        pressurePa,
        beta,
        volumeM3: volume,
      },
      reactions: {
        reactivityM3S: sigmaV,
        volumetricRateM3S: volumetricRate,
        totalRateS: totalRate,
        fusionPowerW,
        chargedPowerW,
        neutronPowerW,
        energyPerReactionJ: energyJ,
        atOptimalTemperature: Math.abs(temperatureKev - fuel.optimalTemp) / fuel.optimalTemp < 0.2,
      },
      confinement: {
        confinementTimeS: tauE,
        tripleProduct,
        requiredTripleProduct: requiredTriple,
        ignitionFraction,
        ignitionAchievable: ignitionFraction >= 1,
      },
      energyBalance: {
        inputPowerW,
        fusionPowerW,
        qFactor,
        breakevenAchieved: qFactor >= 1,
        ignitionAchieved: ignitionFraction >= 1 && qFactor >= 5,
        status: qFactor < 0.1 ? 'marginal' : qFactor < 1 ? 'sub_breakeven' : qFactor >= 10 ? 'high_gain' : 'breakeven',
      },
      propulsion,
      feasibility: {
        overallScore: Math.min(1, (reactor.trl / 9) * 0.3 + Math.min(1, qFactor) * 0.3 + ignitionFraction * 0.4),
        trl: reactor.trl,
        challenges,
        advantages,
      },
    },
  });
});

// Compare reactor types for same parameters
vacuumSimulationRoutes.post('/fusion/compare-reactors', async (c) => {
  const body = await c.req.json();
  const { fuelCycle = 'd_t', temperatureKev = 15, densityM3 = 1e20 } = body;

  const results = Object.entries(REACTOR_TYPES).map(([id, reactor]) => {
    // Simplified Q factor estimate based on TRL and characteristics
    const baseFactor = reactor.trl / 9;
    const categoryBonus = reactor.category === 'magnetic' ? 1.2 : reactor.category === 'hybrid' ? 1.0 : 0.8;
    const estimatedQ = baseFactor * categoryBonus * Math.random() * 0.5; // Placeholder

    return {
      id,
      name: reactor.name,
      trl: reactor.trl,
      category: reactor.category,
      description: reactor.description,
      estimatedQFactor: estimatedQ,
      suitableForPropulsion: ['field_reversed_configuration', 'magneto_inertial', 'colliding_beam'].includes(id),
      suitableForAneutronic: ['field_reversed_configuration', 'colliding_beam', 'avalanche_superconductor'].includes(id),
    };
  });

  // Sort by TRL
  results.sort((a, b) => b.trl - a.trl);

  return c.json({
    success: true,
    data: {
      parameters: { fuelCycle, temperatureKev, densityM3 },
      reactors: results,
      recommendation: results[0].name,
      experimentalOptions: results.filter(r => r.trl <= 4),
    },
  });
});

// Compare fuel cycles
vacuumSimulationRoutes.post('/fusion/compare-fuels', async (c) => {
  const body = await c.req.json();
  const { reactorType = 'tokamak' } = body;

  const results = Object.entries(FUEL_CYCLES).map(([id, fuel]) => {
    const difficulty = fuel.ignitionTemp / 4; // Relative to D-T

    return {
      id,
      name: fuel.name,
      ignitionTemperatureKev: fuel.ignitionTemp,
      optimalTemperatureKev: fuel.optimalTemp,
      energyPerReactionMev: fuel.energyPerReaction,
      chargedParticleFraction: fuel.chargedFraction,
      isAneutronic: fuel.aneutronic,
      relativeDifficulty: difficulty,
      advantages: fuel.aneutronic
        ? ['No neutron damage', 'Direct energy conversion', 'Simpler shielding']
        : fuel.chargedFraction > 0.5
          ? ['Some direct conversion possible']
          : ['Easiest to ignite'],
      disadvantages: fuel.ignitionTemp > 50
        ? ['Very high temperature required', 'Lower reactivity']
        : [],
    };
  });

  return c.json({
    success: true,
    data: {
      reactorType,
      fuels: results,
      recommendedForPower: 'd_t',
      recommendedForPropulsion: 'd_he3',
      recommendedForAneutronic: 'p_b11',
    },
  });
});

// Lawson criterion analysis
vacuumSimulationRoutes.post('/fusion/lawson', async (c) => {
  const body = await c.req.json();
  const {
    fuelCycle = 'd_t',
    temperatureKevMin = 1,
    temperatureKevMax = 100,
    numPoints = 50,
  } = body;

  const fuel = FUEL_CYCLES[fuelCycle as keyof typeof FUEL_CYCLES] || FUEL_CYCLES.d_t;
  const points = [];

  for (let i = 0; i < numPoints; i++) {
    const t = i / (numPoints - 1);
    const tempKev = temperatureKevMin + t * (temperatureKevMax - temperatureKevMin);

    const sigmaV = calculateReactivity(fuelCycle, tempKev);
    const energyJ = fuel.energyPerReaction * 1e6 * FUSION_CONSTANTS.EV;

    // Lawson criterion: n*τ > 12 kT / (E_fusion * <σv>)
    const requiredNTau = 12 * FUSION_CONSTANTS.K_B * tempKev * 1e3 / (energyJ * sigmaV);

    // Triple product requirement
    const requiredTriple = requiredNTau * tempKev;

    points.push({
      temperatureKev: tempKev,
      reactivity: sigmaV,
      requiredNTau: isFinite(requiredNTau) ? requiredNTau : null,
      requiredTripleProduct: isFinite(requiredTriple) ? requiredTriple : null,
    });
  }

  // Find minimum
  const validPoints = points.filter(p => p.requiredNTau !== null && isFinite(p.requiredNTau as number));
  const minPoint = validPoints.reduce((min, p) =>
    (p.requiredNTau as number) < (min.requiredNTau as number) ? p : min,
    validPoints[0]
  );

  return c.json({
    success: true,
    data: {
      fuelCycle,
      fuelName: fuel.name,
      points,
      optimalTemperatureKev: minPoint?.temperatureKev,
      minimumNTau: minPoint?.requiredNTau,
      minimumTripleProduct: minPoint?.requiredTripleProduct,
      formula: 'nτ > 12kT / (E_fusion × <σv>)',
    },
  });
});

// Scaling analysis for fusion
vacuumSimulationRoutes.post('/fusion/scaling', async (c) => {
  const body = await c.req.json();
  const {
    reactorType = 'tokamak',
    fuelCycle = 'd_t',
    parameter = 'temperature', // temperature, density, field, radius
    minValue,
    maxValue,
    numPoints = 20,
  } = body;

  const reactor = REACTOR_TYPES[reactorType as keyof typeof REACTOR_TYPES] || REACTOR_TYPES.tokamak;
  const fuel = FUEL_CYCLES[fuelCycle as keyof typeof FUEL_CYCLES] || FUEL_CYCLES.d_t;

  // Default ranges
  const ranges: Record<string, [number, number]> = {
    temperature: [1, 100],
    density: [1e19, 1e22],
    field: [1, 20],
    radius: [0.5, 10],
  };

  const [defaultMin, defaultMax] = ranges[parameter] || [1, 100];
  const min = minValue ?? defaultMin;
  const max = maxValue ?? defaultMax;

  const points = [];
  for (let i = 0; i < numPoints; i++) {
    const t = i / (numPoints - 1);
    const value = parameter === 'density'
      ? min * Math.pow(max / min, t)
      : min + t * (max - min);

    // Base parameters
    let temp = 15, density = 1e20, field = 5, radius = 2;

    switch (parameter) {
      case 'temperature': temp = value; break;
      case 'density': density = value; break;
      case 'field': field = value; break;
      case 'radius': radius = value; break;
    }

    const sigmaV = calculateReactivity(fuelCycle, temp);
    const energyJ = fuel.energyPerReaction * 1e6 * FUSION_CONSTANTS.EV;
    const volume = 2 * Math.PI * Math.PI * 3 * radius * radius * radius;
    const fusionPower = density * density * sigmaV / 4 * volume * energyJ;

    // Simplified confinement scaling
    const tauE = 0.05 * Math.pow(radius, 2) * Math.pow(field, 0.3) * Math.pow(density / 1e20, 0.4);
    const tripleProduct = density * temp * tauE;
    const qFactor = fusionPower / 50e6;

    points.push({
      parameterValue: value,
      fusionPowerW: fusionPower,
      tripleProduct,
      confinementTimeS: tauE,
      estimatedQ: qFactor,
    });
  }

  // Calculate scaling exponent
  const p1 = points[0];
  const p2 = points[points.length - 1];
  const scalingExponent = p1.estimatedQ > 0 && p2.estimatedQ > 0
    ? Math.log(p2.estimatedQ / p1.estimatedQ) / Math.log(p2.parameterValue / p1.parameterValue)
    : 0;

  return c.json({
    success: true,
    data: {
      reactorType,
      fuelCycle,
      parameter,
      range: { min, max },
      points,
      scalingExponent,
      interpretation: scalingExponent > 0
        ? `Q increases with ${parameter} (exponent: ${scalingExponent.toFixed(2)})`
        : `Q decreases with ${parameter} (exponent: ${scalingExponent.toFixed(2)})`,
    },
  });
});

export default vacuumSimulationRoutes;
