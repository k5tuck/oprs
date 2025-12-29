import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc } from 'drizzle-orm';
import { JWT_SECRET, ROOTSTAR_API_URL } from '../config';

export const simulationRoutes = new Hono();

// Interface for Casimir API response
interface CasimirResult {
  force_per_area_pa: number;
  energy_per_area_j_m2: number;
  gap_nm: number;
  gap_m: number;
  material: string;
  temperature_k: number;
}

// Interface for sphere-plate API response
interface SpherePlateResult {
  gap_m: number;
  gap_nm: number;
  sphere_radius_m: number;
  force_n: number;
  force_corrected_n: number;
  sphere_material: string;
  plate_material: string;
  temperature_k: number;
}

// Interface for cylinder API response
interface CylinderResult {
  inner_radius_m: number;
  outer_radius_m: number;
  gap_m: number;
  gap_nm: number;
  length_m: number;
  energy_j: number;
  pressure_pa: number;
  force_n: number;
  inner_material: string;
  outer_material: string;
}

// Interface for asymmetric plates API response
interface AsymmetricPlatesResult {
  gap_m: number;
  gap_nm: number;
  left_area_m2: number;
  right_area_m2: number;
  effective_area_m2: number;
  force_per_area_pa: number;
  total_force_n: number;
  energy_per_area_j_m2: number;
  total_energy_j: number;
  material: string;
  temperature_k: number;
  left_shape_type: string;
  right_shape_type: string;
}

// Available plate shapes
type PlateShapeType = 'square' | 'rectangle' | 'triangle' | 'isosceles_triangle' | 'pentagon' | 'hexagon' | 'octagon' | 'circle' | 'ellipse';

interface PlateShape {
  type: PlateShapeType;
  side_m?: number;
  width_m?: number;
  height_m?: number;
  base_m?: number;
  radius_m?: number;
  semi_major_m?: number;
  semi_minor_m?: number;
}

// Interface for FDTD API response
interface FDTDApiResponse {
  results: {
    max_e_field: number;
    total_energy: number;
    final_step: number;
    simulation_time_s: number;
    center_field_history: number[];
  };
  elapsed_ms: number;
}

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

const PlateShapeSchema = z.object({
  type: z.enum(['square', 'rectangle', 'triangle', 'isosceles_triangle', 'pentagon', 'hexagon', 'octagon', 'circle', 'ellipse']),
  side_m: z.number().positive().optional(),
  width_m: z.number().positive().optional(),
  height_m: z.number().positive().optional(),
  base_m: z.number().positive().optional(),
  radius_m: z.number().positive().optional(),
  semi_major_m: z.number().positive().optional(),
  semi_minor_m: z.number().positive().optional(),
});

const CasimirRequestSchema = z.object({
  geometry: z.enum(['parallel_plate', 'sphere_plate', 'cylinder', 'asymmetric_plates']),
  gap_nm: z.number().positive().max(1e6),
  material: z.enum(['perfect_conductor', 'gold', 'aluminum', 'silver', 'copper']),
  temperature_k: z.number().min(0).optional(),
  projectId: z.string().uuid().optional(),
  // Sphere-plate specific
  sphere_radius_nm: z.number().positive().optional(),
  // Cylinder specific
  inner_radius_nm: z.number().positive().optional(),
  outer_radius_nm: z.number().positive().optional(),
  length_nm: z.number().positive().optional(),
  // Asymmetric plates specific
  left_shape: PlateShapeSchema.optional(),
  right_shape: PlateShapeSchema.optional(),
});

const FDTDRequestSchema = z.object({
  name: z.string().min(1).max(100),
  nx: z.number().int().min(10).max(500),
  ny: z.number().int().min(10).max(500),
  nz: z.number().int().min(1).max(100).optional(),
  dx_nm: z.number().positive(),
  steps: z.number().int().min(1).max(10000),
  boundary: z.enum(['pec', 'pmc', 'periodic', 'abc']).optional(),
  projectId: z.string().uuid().optional(),
});

// Helper to convert plate shape to API format
function shapeToApiFormat(shape: z.infer<typeof PlateShapeSchema>): Record<string, unknown> {
  const base: Record<string, unknown> = { type: shape.type };
  switch (shape.type) {
    case 'square':
      base.side_m = shape.side_m ?? 0.001; // default 1mm
      break;
    case 'rectangle':
      base.width_m = shape.width_m ?? 0.001;
      base.height_m = shape.height_m ?? 0.001;
      break;
    case 'triangle':
      base.side_m = shape.side_m ?? 0.001;
      break;
    case 'isosceles_triangle':
      base.base_m = shape.base_m ?? 0.001;
      base.height_m = shape.height_m ?? 0.001;
      break;
    case 'pentagon':
    case 'hexagon':
    case 'octagon':
      base.side_m = shape.side_m ?? 0.001;
      break;
    case 'circle':
      base.radius_m = shape.radius_m ?? 0.0005;
      break;
    case 'ellipse':
      base.semi_major_m = shape.semi_major_m ?? 0.001;
      base.semi_minor_m = shape.semi_minor_m ?? 0.0005;
      break;
  }
  return base;
}

// Calculate Casimir force by calling rootstar-api
simulationRoutes.post('/casimir', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = CasimirRequestSchema.safeParse(body);

  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid calculation parameters',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  const {
    geometry, gap_nm, material, temperature_k, projectId,
    sphere_radius_nm, inner_radius_nm, outer_radius_nm, length_nm,
    left_shape, right_shape
  } = validation.data;
  const gap_m = gap_nm * 1e-9;

  try {
    let response: Response;
    let result: CasimirResult | SpherePlateResult | CylinderResult | AsymmetricPlatesResult;
    let simName: string;
    let simResults: Record<string, unknown>;

    switch (geometry) {
      case 'parallel_plate': {
        response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/parallel-plate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gap_m,
            material,
            temperature_k: temperature_k ?? 0,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
        result = await response.json() as CasimirResult;
        simName = `Casimir Parallel Plate - ${gap_nm}nm ${material}`;
        simResults = {
          force_per_area_pa: result.force_per_area_pa,
          energy_per_area_j_m2: result.energy_per_area_j_m2,
          gap_nm: result.gap_nm,
          gap_m: result.gap_m,
          material: result.material,
          temperature_k: result.temperature_k,
        };
        break;
      }

      case 'sphere_plate': {
        const sphere_radius_m = (sphere_radius_nm ?? 1000) * 1e-9;
        response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/sphere-plate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gap_m,
            sphere_radius_m,
            sphere_material: material,
            plate_material: material,
            temperature_k: temperature_k ?? 0,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
        const spResult = await response.json() as SpherePlateResult;
        simName = `Casimir Sphere-Plate - R=${sphere_radius_nm}nm gap=${gap_nm}nm`;
        simResults = {
          gap_nm: spResult.gap_nm,
          gap_m: spResult.gap_m,
          sphere_radius_m: spResult.sphere_radius_m,
          force_n: spResult.force_n,
          force_corrected_n: spResult.force_corrected_n,
          sphere_material: spResult.sphere_material,
          plate_material: spResult.plate_material,
          temperature_k: spResult.temperature_k,
        };
        result = spResult;
        break;
      }

      case 'cylinder': {
        const inner_m = (inner_radius_nm ?? 100) * 1e-9;
        const outer_m = (outer_radius_nm ?? 200) * 1e-9;
        const length_m = (length_nm ?? 10000) * 1e-9;
        response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/cylinder`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inner_radius_m: inner_m,
            outer_radius_m: outer_m,
            length_m,
            inner_material: material,
            outer_material: material,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
        const cylResult = await response.json() as CylinderResult;
        simName = `Casimir Cylinder - gap=${cylResult.gap_nm}nm`;
        simResults = {
          inner_radius_m: cylResult.inner_radius_m,
          outer_radius_m: cylResult.outer_radius_m,
          gap_m: cylResult.gap_m,
          gap_nm: cylResult.gap_nm,
          length_m: cylResult.length_m,
          energy_j: cylResult.energy_j,
          pressure_pa: cylResult.pressure_pa,
          force_n: cylResult.force_n,
          inner_material: cylResult.inner_material,
          outer_material: cylResult.outer_material,
        };
        result = cylResult;
        break;
      }

      case 'asymmetric_plates': {
        const leftShapeData = left_shape ?? { type: 'square' as const, side_m: 0.001 };
        const rightShapeData = right_shape ?? { type: 'square' as const, side_m: 0.001 };
        response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/asymmetric-plates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gap_m,
            left_shape: shapeToApiFormat(leftShapeData),
            right_shape: shapeToApiFormat(rightShapeData),
            material,
            temperature_k: temperature_k ?? 0,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
        const asymResult = await response.json() as AsymmetricPlatesResult;
        simName = `Casimir ${asymResult.left_shape_type}/${asymResult.right_shape_type} - ${gap_nm}nm`;
        simResults = {
          gap_m: asymResult.gap_m,
          gap_nm: asymResult.gap_nm,
          left_area_m2: asymResult.left_area_m2,
          right_area_m2: asymResult.right_area_m2,
          effective_area_m2: asymResult.effective_area_m2,
          force_per_area_pa: asymResult.force_per_area_pa,
          total_force_n: asymResult.total_force_n,
          energy_per_area_j_m2: asymResult.energy_per_area_j_m2,
          total_energy_j: asymResult.total_energy_j,
          material: asymResult.material,
          temperature_k: asymResult.temperature_k,
          left_shape_type: asymResult.left_shape_type,
          right_shape_type: asymResult.right_shape_type,
        };
        result = asymResult;
        break;
      }

      default:
        return c.json({
          success: false,
          error: { code: 'INVALID_GEOMETRY', message: `Unknown geometry: ${geometry}` },
        }, 400);
    }

    // Store simulation in database
    const newSim = await db
      .insert(schema.simulations)
      .values({
        userId: userId ?? SYSTEM_USER_ID,
        projectId: projectId ?? null,
        name: simName,
        type: 'casimir',
        parameters: {
          geometry,
          gap_nm,
          gap_m,
          material,
          temperature_k: temperature_k ?? 0,
          ...(sphere_radius_nm && { sphere_radius_nm }),
          ...(inner_radius_nm && { inner_radius_nm }),
          ...(outer_radius_nm && { outer_radius_nm }),
          ...(length_nm && { length_nm }),
          ...(left_shape && { left_shape }),
          ...(right_shape && { right_shape }),
        },
        results: simResults,
        status: 'completed',
        progress: 100,
        completedAt: new Date(),
      })
      .returning();

    const sim = newSim[0];

    return c.json({
      success: true,
      data: {
        id: sim.id,
        geometry,
        ...simResults,
      },
    });
  } catch (error) {
    console.error('Casimir calculation error:', error);
    return c.json(
      {
        success: false,
        error: { code: 'CALCULATION_FAILED', message: 'Failed to connect to physics engine' },
      },
      500
    );
  }
});

// Get Casimir calculation by ID
simulationRoutes.get('/casimir/:id', async (c) => {
  const id = c.req.param('id');

  try {
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.id, id))
      .limit(1);

    if (sims.length === 0) {
      return c.json(
        {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Calculation not found' },
        },
        404
      );
    }

    const sim = sims[0];
    return c.json({
      success: true,
      data: {
        id: sim.id,
        name: sim.name,
        type: sim.type,
        parameters: sim.parameters,
        results: sim.results,
        status: sim.status,
        createdAt: sim.createdAt.toISOString(),
        completedAt: sim.completedAt?.toISOString(),
      },
    });
  } catch (error) {
    console.error('Get casimir error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch calculation' } }, 500);
  }
});

// Create FDTD simulation by calling rootstar-api
simulationRoutes.post('/fdtd', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = FDTDRequestSchema.safeParse(body);

  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid simulation parameters',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  const { name, nx, ny, nz, dx_nm, steps, boundary, projectId } = validation.data;

  // Create pending simulation in database first
  const newSim = await db
    .insert(schema.simulations)
    .values({
      userId: userId ?? SYSTEM_USER_ID,
      projectId: projectId ?? null,
      name,
      type: 'fdtd',
      parameters: {
        nx,
        ny,
        nz: nz ?? 1,
        dx_nm,
        steps,
        boundary: boundary ?? 'abc',
      },
      status: 'pending',
      progress: 0,
    })
    .returning();

  const sim = newSim[0];

  // Start async simulation
  runFdtdSimulation(sim.id, { nx, ny, dx_nm, steps, boundary: boundary ?? 'abc' }).catch((err) => {
    console.error('FDTD simulation error:', err);
  });

  return c.json(
    {
      success: true,
      data: {
        id: sim.id,
        name: sim.name,
        status: sim.status,
        parameters: sim.parameters,
        createdAt: sim.createdAt.toISOString(),
      },
    },
    201
  );
});

// Async function to run FDTD simulation via rootstar-api
async function runFdtdSimulation(
  simId: string,
  params: { nx: number; ny: number; dx_nm: number; steps: number; boundary: string }
) {
  try {
    // Update status to running
    await db
      .update(schema.simulations)
      .set({ status: 'running', progress: 10 })
      .where(eq(schema.simulations.id, simId));

    // Call rootstar-api for FDTD simulation
    const response = await fetch(`${ROOTSTAR_API_URL}/api/v1/fdtd/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nx: params.nx,
        ny: params.ny,
        dx_nm: params.dx_nm,
        steps: params.steps,
        boundary: params.boundary,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      await db
        .update(schema.simulations)
        .set({
          status: 'failed',
          errorMessage: `Physics engine error: ${errorText}`,
        })
        .where(eq(schema.simulations.id, simId));
      return;
    }

    const result = await response.json() as FDTDApiResponse;

    // Update with results
    await db
      .update(schema.simulations)
      .set({
        status: 'completed',
        progress: 100,
        results: {
          max_e_field: result.results.max_e_field,
          total_energy: result.results.total_energy,
          final_step: result.results.final_step,
          simulation_time_s: result.results.simulation_time_s,
          center_field_history: result.results.center_field_history,
          elapsed_ms: result.elapsed_ms,
        },
        completedAt: new Date(),
      })
      .where(eq(schema.simulations.id, simId));
  } catch (error) {
    console.error('FDTD simulation error:', error);
    await db
      .update(schema.simulations)
      .set({
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      })
      .where(eq(schema.simulations.id, simId));
  }
}

// List all FDTD simulations
simulationRoutes.get('/fdtd', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.type, 'fdtd'))
      .orderBy(desc(schema.simulations.createdAt))
      .limit(100);

    return c.json({
      success: true,
      data: sims.map((sim) => ({
        id: sim.id,
        name: sim.name,
        status: sim.status,
        progress: sim.progress,
        parameters: sim.parameters,
        createdAt: sim.createdAt.toISOString(),
        completedAt: sim.completedAt?.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List FDTD error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch simulations' } }, 500);
  }
});

// Get FDTD simulation by ID
simulationRoutes.get('/fdtd/:id', async (c) => {
  const id = c.req.param('id');

  try {
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.id, id))
      .limit(1);

    if (sims.length === 0) {
      return c.json(
        {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Simulation not found' },
        },
        404
      );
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
    console.error('Get FDTD error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch simulation' } }, 500);
  }
});

// List all simulations (both Casimir and FDTD)
simulationRoutes.get('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const type = c.req.query('type'); // optional filter

  try {
    let query = db.select().from(schema.simulations);

    if (type) {
      query = query.where(eq(schema.simulations.type, type)) as typeof query;
    }

    const sims = await query.orderBy(desc(schema.simulations.createdAt)).limit(100);

    return c.json({
      success: true,
      data: sims.map((sim) => ({
        id: sim.id,
        name: sim.name,
        type: sim.type,
        status: sim.status,
        progress: sim.progress,
        parameters: sim.parameters,
        results: sim.results,
        createdAt: sim.createdAt.toISOString(),
        completedAt: sim.completedAt?.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List simulations error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch simulations' } }, 500);
  }
});

// List available materials (proxy to rootstar-api)
simulationRoutes.get('/materials', async (c) => {
  try {
    const response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/materials`);

    if (!response.ok) {
      // Fallback to static list if rootstar-api is unavailable
      return c.json({
        success: true,
        data: [
          {
            name: 'perfect_conductor',
            description: 'Idealized perfect conductor',
            model: 'ideal',
          },
          {
            name: 'gold',
            description: 'Gold using Drude model',
            model: 'drude',
          },
          {
            name: 'aluminum',
            description: 'Aluminum using Drude model',
            model: 'drude',
          },
          {
            name: 'silver',
            description: 'Silver using Drude model',
            model: 'drude',
          },
          {
            name: 'copper',
            description: 'Copper using Drude model',
            model: 'drude',
          },
        ],
      });
    }

    const result = await response.json() as { materials: Array<{ name: string; description: string; model: string }> };
    return c.json({ success: true, data: result.materials });
  } catch (error) {
    console.error('Get materials error:', error);
    // Fallback to static list
    return c.json({
      success: true,
      data: [
        { name: 'perfect_conductor', description: 'Idealized perfect conductor', model: 'ideal' },
        { name: 'gold', description: 'Gold using Drude model', model: 'drude' },
        { name: 'aluminum', description: 'Aluminum using Drude model', model: 'drude' },
        { name: 'silver', description: 'Silver using Drude model', model: 'drude' },
        { name: 'copper', description: 'Copper using Drude model', model: 'drude' },
      ],
    });
  }
});

// List available geometries (proxy to rootstar-api)
simulationRoutes.get('/geometries', async (c) => {
  try {
    const response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/geometries`);

    if (!response.ok) {
      // Fallback to static list
      return c.json({
        success: true,
        data: [
          { id: 'parallel_plate', name: 'Parallel Plates', description: 'Two infinite parallel plates with uniform gap' },
          { id: 'sphere_plate', name: 'Sphere-Plate', description: 'Sphere above an infinite plate (uses PFA)' },
          { id: 'cylinder', name: 'Concentric Cylinders', description: 'Two coaxial cylindrical shells' },
          { id: 'asymmetric_plates', name: 'Asymmetric Plates', description: 'Two plates with different shapes (polygon support)' },
        ],
      });
    }

    const result = await response.json() as { geometries: Array<{ id: string; name: string; description: string }> };
    return c.json({ success: true, data: result.geometries });
  } catch (error) {
    console.error('Get geometries error:', error);
    return c.json({
      success: true,
      data: [
        { id: 'parallel_plate', name: 'Parallel Plates', description: 'Two infinite parallel plates with uniform gap' },
        { id: 'sphere_plate', name: 'Sphere-Plate', description: 'Sphere above an infinite plate (uses PFA)' },
        { id: 'cylinder', name: 'Concentric Cylinders', description: 'Two coaxial cylindrical shells' },
        { id: 'asymmetric_plates', name: 'Asymmetric Plates', description: 'Two plates with different shapes (polygon support)' },
      ],
    });
  }
});

// List available plate shapes for asymmetric plates (proxy to rootstar-api)
simulationRoutes.get('/plate-shapes', async (c) => {
  try {
    const response = await fetch(`${ROOTSTAR_API_URL}/api/v1/casimir/plate-shapes`);

    if (!response.ok) {
      // Fallback to static list
      return c.json({
        success: true,
        data: [
          { id: 'square', name: 'Square', description: 'Square plate with equal sides', parameters: ['side_m'] },
          { id: 'rectangle', name: 'Rectangle', description: 'Rectangular plate', parameters: ['width_m', 'height_m'] },
          { id: 'triangle', name: 'Equilateral Triangle', description: 'Equilateral triangle plate', parameters: ['side_m'] },
          { id: 'isosceles_triangle', name: 'Isosceles Triangle', description: 'Isosceles triangle plate', parameters: ['base_m', 'height_m'] },
          { id: 'pentagon', name: 'Pentagon', description: 'Regular pentagon plate', parameters: ['side_m'] },
          { id: 'hexagon', name: 'Hexagon', description: 'Regular hexagon plate', parameters: ['side_m'] },
          { id: 'octagon', name: 'Octagon', description: 'Regular octagon plate', parameters: ['side_m'] },
          { id: 'circle', name: 'Circle', description: 'Circular plate', parameters: ['radius_m'] },
          { id: 'ellipse', name: 'Ellipse', description: 'Elliptical plate', parameters: ['semi_major_m', 'semi_minor_m'] },
        ],
      });
    }

    const result = await response.json() as { shapes: Array<{ id: string; name: string; description: string; parameters: string[] }> };
    return c.json({ success: true, data: result.shapes });
  } catch (error) {
    console.error('Get plate shapes error:', error);
    return c.json({
      success: true,
      data: [
        { id: 'square', name: 'Square', description: 'Square plate with equal sides', parameters: ['side_m'] },
        { id: 'rectangle', name: 'Rectangle', description: 'Rectangular plate', parameters: ['width_m', 'height_m'] },
        { id: 'triangle', name: 'Equilateral Triangle', description: 'Equilateral triangle plate', parameters: ['side_m'] },
        { id: 'isosceles_triangle', name: 'Isosceles Triangle', description: 'Isosceles triangle plate', parameters: ['base_m', 'height_m'] },
        { id: 'pentagon', name: 'Pentagon', description: 'Regular pentagon plate', parameters: ['side_m'] },
        { id: 'hexagon', name: 'Hexagon', description: 'Regular hexagon plate', parameters: ['side_m'] },
        { id: 'octagon', name: 'Octagon', description: 'Regular octagon plate', parameters: ['side_m'] },
        { id: 'circle', name: 'Circle', description: 'Circular plate', parameters: ['radius_m'] },
        { id: 'ellipse', name: 'Ellipse', description: 'Elliptical plate', parameters: ['semi_major_m', 'semi_minor_m'] },
      ],
    });
  }
});

// Delete a simulation
simulationRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    // Check if simulation exists
    const sims = await db
      .select()
      .from(schema.simulations)
      .where(eq(schema.simulations.id, id))
      .limit(1);

    if (sims.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Simulation not found' } }, 404);
    }

    // Delete simulation
    await db.delete(schema.simulations).where(eq(schema.simulations.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete simulation error:', error);
    return c.json({ success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete simulation' } }, 500);
  }
});

export default simulationRoutes;
