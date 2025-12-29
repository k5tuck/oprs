import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, and } from 'drizzle-orm';
import { JWT_SECRET, ROOTSTAR_API_URL } from '../config';

export const visualizationRoutes = new Hono();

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

// Mesh data schema matching VTK format
const MeshDataSchema = z.object({
  points: z.array(z.array(z.number())), // [[x, y, z], ...]
  cells: z.array(z.array(z.number())),  // [[p0, p1, p2, ...], ...]
  scalars: z.object({
    name: z.string(),
    values: z.array(z.number()),
  }),
  vectors: z.object({
    name: z.string(),
    values: z.array(z.array(z.number())),
  }).optional(),
});

// Create visualization request schema
const CreateVisualizationSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  type: z.enum(['casimir_pressure', 'fdtd_field', 'casimir_sweep', 'custom']),
  format: z.enum(['vtk', 'openfoam', 'csv', 'json']).optional(),
  simulationId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  meshData: MeshDataSchema,
  colorMap: z.string().optional(),
  scalarRange: z.tuple([z.number(), z.number()]).optional(),
  cameraPosition: z.tuple([z.number(), z.number(), z.number()]).optional(),
  metadata: z.record(z.any()).optional(),
  thumbnail: z.string().optional(),
  tags: z.array(z.string()).optional(),
  isPublic: z.boolean().optional(),
});

// Update visualization request schema
const UpdateVisualizationSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  colorMap: z.string().optional(),
  scalarRange: z.tuple([z.number(), z.number()]).optional(),
  cameraPosition: z.tuple([z.number(), z.number(), z.number()]).optional(),
  metadata: z.record(z.any()).optional(),
  thumbnail: z.string().optional(),
  tags: z.array(z.string()).optional(),
  isPublic: z.boolean().optional(),
});

// Create a new visualization
visualizationRoutes.post('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  const body = await c.req.json();
  const validation = CreateVisualizationSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid visualization data',
        details: validation.error.issues,
      },
    }, 400);
  }

  const data = validation.data;

  try {
    const newViz = await db.insert(schema.visualizations).values({
      userId,
      simulationId: data.simulationId ?? null,
      projectId: data.projectId ?? null,
      name: data.name,
      description: data.description ?? null,
      type: data.type,
      format: data.format ?? 'json',
      meshData: data.meshData,
      colorMap: data.colorMap ?? 'coolToWarm',
      scalarRange: data.scalarRange ?? null,
      cameraPosition: data.cameraPosition ?? null,
      metadata: data.metadata ?? {},
      thumbnail: data.thumbnail ?? null,
      tags: data.tags ?? [],
      isPublic: data.isPublic ?? false,
    }).returning();

    const viz = newViz[0];

    return c.json({
      success: true,
      data: {
        id: viz.id,
        name: viz.name,
        type: viz.type,
        format: viz.format,
        simulationId: viz.simulationId,
        createdAt: viz.createdAt.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error('Create visualization error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create visualization' } }, 500);
  }
});

// List visualizations
visualizationRoutes.get('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const simulationId = c.req.query('simulationId');
  const type = c.req.query('type');
  const limit = parseInt(c.req.query('limit') ?? '50');

  try {
    let query = db.select({
      id: schema.visualizations.id,
      name: schema.visualizations.name,
      description: schema.visualizations.description,
      type: schema.visualizations.type,
      format: schema.visualizations.format,
      simulationId: schema.visualizations.simulationId,
      colorMap: schema.visualizations.colorMap,
      scalarRange: schema.visualizations.scalarRange,
      thumbnail: schema.visualizations.thumbnail,
      tags: schema.visualizations.tags,
      isPublic: schema.visualizations.isPublic,
      createdAt: schema.visualizations.createdAt,
      updatedAt: schema.visualizations.updatedAt,
    }).from(schema.visualizations);

    // Filter by user's own or public visualizations
    if (userId) {
      query = query.where(
        eq(schema.visualizations.userId, userId)
      ) as typeof query;
    } else {
      query = query.where(eq(schema.visualizations.isPublic, true)) as typeof query;
    }

    // Additional filters
    if (simulationId) {
      query = query.where(eq(schema.visualizations.simulationId, simulationId)) as typeof query;
    }

    const vizs = await query.orderBy(desc(schema.visualizations.createdAt)).limit(limit);

    return c.json({
      success: true,
      data: vizs.map((v) => ({
        ...v,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List visualizations error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch visualizations' } }, 500);
  }
});

// Get visualization by ID (includes full mesh data)
visualizationRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access (owner or public)
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    return c.json({
      success: true,
      data: {
        id: viz.id,
        name: viz.name,
        description: viz.description,
        type: viz.type,
        format: viz.format,
        simulationId: viz.simulationId,
        projectId: viz.projectId,
        meshData: viz.meshData,
        colorMap: viz.colorMap,
        scalarRange: viz.scalarRange,
        cameraPosition: viz.cameraPosition,
        metadata: viz.metadata,
        thumbnail: viz.thumbnail,
        tags: viz.tags,
        isPublic: viz.isPublic,
        createdAt: viz.createdAt.toISOString(),
        updatedAt: viz.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Get visualization error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch visualization' } }, 500);
  }
});

// Update visualization
visualizationRoutes.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  const body = await c.req.json();
  const validation = UpdateVisualizationSchema.safeParse(body);

  if (!validation.success) {
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid update data',
        details: validation.error.issues,
      },
    }, 400);
  }

  try {
    // Check ownership
    const existing = await db.select().from(schema.visualizations)
      .where(and(eq(schema.visualizations.id, id), eq(schema.visualizations.userId, userId)))
      .limit(1);

    if (existing.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found or access denied' } }, 404);
    }

    const data = validation.data;
    const updated = await db.update(schema.visualizations)
      .set({
        ...(data.name && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.colorMap && { colorMap: data.colorMap }),
        ...(data.scalarRange && { scalarRange: data.scalarRange }),
        ...(data.cameraPosition && { cameraPosition: data.cameraPosition }),
        ...(data.metadata && { metadata: data.metadata }),
        ...(data.thumbnail !== undefined && { thumbnail: data.thumbnail }),
        ...(data.tags && { tags: data.tags }),
        ...(data.isPublic !== undefined && { isPublic: data.isPublic }),
        updatedAt: new Date(),
      })
      .where(eq(schema.visualizations.id, id))
      .returning();

    return c.json({
      success: true,
      data: {
        id: updated[0].id,
        name: updated[0].name,
        updatedAt: updated[0].updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Update visualization error:', error);
    return c.json({ success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update visualization' } }, 500);
  }
});

// Delete visualization
visualizationRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    // Check ownership
    const existing = await db.select().from(schema.visualizations)
      .where(and(eq(schema.visualizations.id, id), eq(schema.visualizations.userId, userId)))
      .limit(1);

    if (existing.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found or access denied' } }, 404);
    }

    await db.delete(schema.visualizations).where(eq(schema.visualizations.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete visualization error:', error);
    return c.json({ success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete visualization' } }, 500);
  }
});

// Export visualization to VTK format (calls Rust backend)
visualizationRoutes.get('/:id/export/vtk', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Call Rust backend to generate VTK file
    try {
      const response = await fetch(`${ROOTSTAR_API_URL}/api/v1/visualization/export/vtk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mesh_data: viz.meshData,
          name: viz.name,
        }),
      });

      if (response.ok) {
        const vtkContent = await response.text();
        return new Response(vtkContent, {
          headers: {
            'Content-Type': 'application/x-vtk',
            'Content-Disposition': `attachment; filename="${viz.name.replace(/[^a-zA-Z0-9]/g, '_')}.vtk"`,
          },
        });
      }
    } catch (rustErr) {
      console.warn('Rust backend unavailable, generating VTK locally');
    }

    // Fallback: Generate VTK format locally
    const meshData = viz.meshData as {
      points: number[][];
      cells: number[][];
      scalars: { name: string; values: number[] };
    };

    let vtk = `# vtk DataFile Version 3.0\n`;
    vtk += `${viz.name}\n`;
    vtk += `ASCII\n`;
    vtk += `DATASET UNSTRUCTURED_GRID\n\n`;

    // Points
    vtk += `POINTS ${meshData.points.length} float\n`;
    for (const p of meshData.points) {
      vtk += `${p[0]} ${p[1]} ${p[2]}\n`;
    }
    vtk += '\n';

    // Cells
    const totalInts = meshData.cells.reduce((sum, c) => sum + c.length + 1, 0);
    vtk += `CELLS ${meshData.cells.length} ${totalInts}\n`;
    for (const cell of meshData.cells) {
      vtk += `${cell.length} ${cell.join(' ')}\n`;
    }
    vtk += '\n';

    // Cell types
    vtk += `CELL_TYPES ${meshData.cells.length}\n`;
    for (const cell of meshData.cells) {
      const cellType = cell.length === 4 ? 10 : cell.length === 8 ? 12 : 7;
      vtk += `${cellType}\n`;
    }
    vtk += '\n';

    // Scalars
    if (meshData.scalars) {
      vtk += `CELL_DATA ${meshData.cells.length}\n`;
      vtk += `SCALARS ${meshData.scalars.name} float 1\n`;
      vtk += `LOOKUP_TABLE default\n`;
      for (const v of meshData.scalars.values) {
        vtk += `${v}\n`;
      }
    }

    return new Response(vtk, {
      headers: {
        'Content-Type': 'application/x-vtk',
        'Content-Disposition': `attachment; filename="${viz.name.replace(/[^a-zA-Z0-9]/g, '_')}.vtk"`,
      },
    });
  } catch (error) {
    console.error('Export VTK error:', error);
    return c.json({ success: false, error: { code: 'EXPORT_FAILED', message: 'Failed to export visualization' } }, 500);
  }
});

// Auto-save visualization from simulation (called after simulation completes)
visualizationRoutes.post('/from-simulation/:simulationId', async (c) => {
  const simulationId = c.req.param('simulationId');
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    // Get simulation
    const sims = await db.select().from(schema.simulations)
      .where(eq(schema.simulations.id, simulationId))
      .limit(1);

    if (sims.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Simulation not found' } }, 404);
    }

    const sim = sims[0];

    // Generate mesh data based on simulation type
    let meshData: { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } };
    let vizType: 'casimir_pressure' | 'fdtd_field';

    if (sim.type === 'casimir') {
      const params = sim.parameters as { gap_nm: number };
      const results = sim.results as { force_per_area_pa: number } | null;

      if (!results) {
        return c.json({ success: false, error: { code: 'NO_RESULTS', message: 'Simulation has no results' } }, 400);
      }

      const gap = (params.gap_nm || 100) * 1e-9;
      const plateSize = 1e-6;
      const resolution = 20;
      const pressure = Math.abs(results.force_per_area_pa || 0);

      meshData = generateCasimirMesh(gap, plateSize, pressure, resolution);
      vizType = 'casimir_pressure';
    } else if (sim.type === 'fdtd') {
      const params = sim.parameters as { nx: number; ny: number; dx_nm: number };
      const results = sim.results as { field_snapshot?: number[] } | null;

      if (!results?.field_snapshot) {
        return c.json({ success: false, error: { code: 'NO_RESULTS', message: 'Simulation has no field data' } }, 400);
      }

      const nx = params.nx || 10;
      const ny = params.ny || 10;
      const dx = (params.dx_nm || 10) * 1e-9;

      meshData = generateFDTDMesh(nx, ny, dx, results.field_snapshot);
      vizType = 'fdtd_field';
    } else {
      return c.json({ success: false, error: { code: 'UNSUPPORTED', message: 'Unsupported simulation type' } }, 400);
    }

    // Create visualization
    const newViz = await db.insert(schema.visualizations).values({
      userId,
      simulationId,
      projectId: sim.projectId,
      name: `${sim.name} - 3D View`,
      description: `Auto-generated visualization from ${sim.type} simulation`,
      type: vizType,
      format: 'json',
      meshData,
      colorMap: 'coolToWarm',
      metadata: { autoGenerated: true, simulationType: sim.type },
      tags: [sim.type, 'auto-generated'],
    }).returning();

    return c.json({
      success: true,
      data: {
        id: newViz[0].id,
        name: newViz[0].name,
        type: newViz[0].type,
        createdAt: newViz[0].createdAt.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error('Create visualization from simulation error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create visualization' } }, 500);
  }
});

// Helper: Generate Casimir mesh data
function generateCasimirMesh(
  gap: number,
  plateSize: number,
  pressure: number,
  resolution: number
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  const dx = plateSize / resolution;
  const dy = plateSize / resolution;

  // Bottom plate (z = 0)
  for (let j = 0; j <= resolution; j++) {
    for (let i = 0; i <= resolution; i++) {
      points.push([i * dx, j * dy, 0]);
    }
  }

  // Top plate (z = gap)
  for (let j = 0; j <= resolution; j++) {
    for (let i = 0; i <= resolution; i++) {
      points.push([i * dx, j * dy, gap]);
    }
  }

  const numPointsPerPlate = (resolution + 1) * (resolution + 1);

  // Bottom plate cells
  for (let j = 0; j < resolution; j++) {
    for (let i = 0; i < resolution; i++) {
      const p0 = j * (resolution + 1) + i;
      const p1 = p0 + 1;
      const p2 = p0 + (resolution + 1) + 1;
      const p3 = p0 + (resolution + 1);
      cells.push([p0, p1, p2, p3]);
      scalars.push(pressure);
    }
  }

  // Top plate cells
  for (let j = 0; j < resolution; j++) {
    for (let i = 0; i < resolution; i++) {
      const p0 = numPointsPerPlate + j * (resolution + 1) + i;
      const p1 = p0 + 1;
      const p2 = p0 + (resolution + 1) + 1;
      const p3 = p0 + (resolution + 1);
      cells.push([p0, p1, p2, p3]);
      scalars.push(-pressure);
    }
  }

  return { points, cells, scalars: { name: 'CasimirPressure', values: scalars } };
}

// Helper: Generate FDTD mesh data
function generateFDTDMesh(
  nx: number,
  ny: number,
  dx: number,
  fieldSnapshot: number[]
): { points: number[][]; cells: number[][]; scalars: { name: string; values: number[] } } {
  const points: number[][] = [];
  const cells: number[][] = [];
  const scalars: number[] = [];

  // Generate points (2D grid at z=0)
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      points.push([i * dx, j * dx, 0]);
    }
  }

  // Generate quad cells
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p0 = j * (nx + 1) + i;
      const p1 = p0 + 1;
      const p2 = p0 + (nx + 1) + 1;
      const p3 = p0 + (nx + 1);
      cells.push([p0, p1, p2, p3]);

      // Get field value
      const idx = j * nx + i;
      scalars.push(fieldSnapshot[idx] ?? 0);
    }
  }

  return { points, cells, scalars: { name: 'E_field_magnitude', values: scalars } };
}

// Export visualization to OpenFOAM format
visualizationRoutes.get('/:id/export/openfoam', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const meshData = viz.meshData as {
      points: number[][];
      cells: number[][];
      scalars: { name: string; values: number[] };
    };

    // Generate OpenFOAM polyMesh format
    const openfoamFiles: Record<string, string> = {};

    // points file
    let pointsFile = `FoamFile\n{\n    version     2.0;\n    format      ascii;\n    class       vectorField;\n    object      points;\n}\n\n`;
    pointsFile += `${meshData.points.length}\n(\n`;
    for (const p of meshData.points) {
      pointsFile += `    (${p[0]} ${p[1]} ${p[2]})\n`;
    }
    pointsFile += `)\n`;
    openfoamFiles['points'] = pointsFile;

    // faces file (derive from cells)
    const faces: number[][] = [];
    const owner: number[] = [];
    const neighbour: number[] = [];
    const faceMap = new Map<string, number>();

    meshData.cells.forEach((cell, cellIdx) => {
      // For quad cells, create 4 edges/faces
      for (let i = 0; i < cell.length; i++) {
        const p1 = cell[i];
        const p2 = cell[(i + 1) % cell.length];
        const faceKey = [Math.min(p1, p2), Math.max(p1, p2)].join('-');

        if (!faceMap.has(faceKey)) {
          faceMap.set(faceKey, faces.length);
          faces.push([p1, p2]);
          owner.push(cellIdx);
        } else {
          neighbour.push(cellIdx);
        }
      }
    });

    let facesFile = `FoamFile\n{\n    version     2.0;\n    format      ascii;\n    class       faceList;\n    object      faces;\n}\n\n`;
    facesFile += `${faces.length}\n(\n`;
    for (const face of faces) {
      facesFile += `    ${face.length}(${face.join(' ')})\n`;
    }
    facesFile += `)\n`;
    openfoamFiles['faces'] = facesFile;

    // owner file
    let ownerFile = `FoamFile\n{\n    version     2.0;\n    format      ascii;\n    class       labelList;\n    object      owner;\n}\n\n`;
    ownerFile += `${owner.length}\n(\n`;
    for (const o of owner) {
      ownerFile += `    ${o}\n`;
    }
    ownerFile += `)\n`;
    openfoamFiles['owner'] = ownerFile;

    // scalar field file
    let scalarFile = `FoamFile\n{\n    version     2.0;\n    format      ascii;\n    class       volScalarField;\n    object      ${meshData.scalars.name};\n}\n\n`;
    scalarFile += `dimensions      [0 0 0 0 0 0 0];\n\n`;
    scalarFile += `internalField   nonuniform List<scalar>\n`;
    scalarFile += `${meshData.scalars.values.length}\n(\n`;
    for (const v of meshData.scalars.values) {
      scalarFile += `    ${v}\n`;
    }
    scalarFile += `)\n;\n\n`;
    scalarFile += `boundaryField\n{\n}\n`;
    openfoamFiles[meshData.scalars.name] = scalarFile;

    // Return as JSON with all files
    return c.json({
      success: true,
      data: {
        format: 'openfoam',
        files: openfoamFiles,
        instructions: 'Extract these files into an OpenFOAM case directory structure: constant/polyMesh/ for mesh files, and 0/ for field files.',
      },
    });
  } catch (error) {
    console.error('Export OpenFOAM error:', error);
    return c.json({ success: false, error: { code: 'EXPORT_FAILED', message: 'Failed to export visualization' } }, 500);
  }
});

// Export visualization to CSV format (for data analysis)
visualizationRoutes.get('/:id/export/csv', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const meshData = viz.meshData as {
      points: number[][];
      cells: number[][];
      scalars: { name: string; values: number[] };
      vectors?: { name: string; values: number[][] };
    };

    // Generate CSV with cell centroids and scalar values
    let csv = `cell_id,centroid_x,centroid_y,centroid_z,${meshData.scalars.name}`;
    if (meshData.vectors) {
      csv += `,${meshData.vectors.name}_x,${meshData.vectors.name}_y,${meshData.vectors.name}_z`;
    }
    csv += '\n';

    meshData.cells.forEach((cell, cellIdx) => {
      // Calculate cell centroid
      let cx = 0, cy = 0, cz = 0;
      for (const pIdx of cell) {
        const p = meshData.points[pIdx];
        cx += p[0];
        cy += p[1];
        cz += p[2];
      }
      cx /= cell.length;
      cy /= cell.length;
      cz /= cell.length;

      csv += `${cellIdx},${cx},${cy},${cz},${meshData.scalars.values[cellIdx] ?? 0}`;

      if (meshData.vectors && meshData.vectors.values[cellIdx]) {
        const v = meshData.vectors.values[cellIdx];
        csv += `,${v[0]},${v[1]},${v[2]}`;
      }
      csv += '\n';
    });

    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${viz.name.replace(/[^a-zA-Z0-9]/g, '_')}.csv"`,
      },
    });
  } catch (error) {
    console.error('Export CSV error:', error);
    return c.json({ success: false, error: { code: 'EXPORT_FAILED', message: 'Failed to export visualization' } }, 500);
  }
});

// Export visualization to ParaView state file (.pvsm)
visualizationRoutes.get('/:id/export/paraview-state', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const scalarRange = viz.scalarRange as [number, number] | null;
    const cameraPosition = viz.cameraPosition as [number, number, number] | null;

    // Generate ParaView Python script for visualization
    const pythonScript = `# ParaView Python script for ${viz.name}
# Generated by OPRS

from paraview.simple import *

# Load the VTK file
reader = LegacyVTKReader(FileNames=['${viz.name.replace(/[^a-zA-Z0-9]/g, '_')}.vtk'])

# Show the data
display = Show(reader, GetActiveView())

# Apply color map
ColorBy(display, ('CELLS', '${((viz.meshData as { scalars?: { name: string } })?.scalars?.name) || 'scalars'}'))

# Set scalar range
${scalarRange ? `display.RescaleTransferFunctionToDataRange(False)
lut = GetColorTransferFunction('${((viz.meshData as { scalars?: { name: string } })?.scalars?.name) || 'scalars'}')
lut.RescaleTransferFunction(${scalarRange[0]}, ${scalarRange[1]})` : ''}

# Set camera position
${cameraPosition ? `view = GetActiveView()
view.CameraPosition = [${cameraPosition.join(', ')}]
view.CameraFocalPoint = [0, 0, 0]
view.CameraViewUp = [0, 0, 1]` : ''}

# Apply color map preset
${viz.colorMap === 'coolToWarm' ? `lut = GetColorTransferFunction('${((viz.meshData as { scalars?: { name: string } })?.scalars?.name) || 'scalars'}')
lut.ApplyPreset('Cool to Warm', True)` : ''}

# Show color bar
display.SetScalarBarVisibility(GetActiveView(), True)

# Reset view
ResetCamera()

Render()
`;

    return new Response(pythonScript, {
      headers: {
        'Content-Type': 'text/x-python',
        'Content-Disposition': `attachment; filename="${viz.name.replace(/[^a-zA-Z0-9]/g, '_')}_paraview.py"`,
      },
    });
  } catch (error) {
    console.error('Export ParaView state error:', error);
    return c.json({ success: false, error: { code: 'EXPORT_FAILED', message: 'Failed to export ParaView state' } }, 500);
  }
});

// Stream visualization data for real-time display
visualizationRoutes.get('/:id/stream', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const vizs = await db.select().from(schema.visualizations)
      .where(eq(schema.visualizations.id, id))
      .limit(1);

    if (vizs.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Visualization not found' } }, 404);
    }

    const viz = vizs[0];

    // Check access
    if (viz.userId !== userId && !viz.isPublic) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Return streaming-optimized JSON format for WebGL rendering
    const meshData = viz.meshData as {
      points: number[][];
      cells: number[][];
      scalars: { name: string; values: number[] };
    };

    // Flatten arrays for efficient WebGL buffer creation
    const flatPoints = new Float32Array(meshData.points.flat());
    const flatCells = new Uint32Array(meshData.cells.flat());
    const flatScalars = new Float32Array(meshData.scalars.values);

    // Calculate min/max for normalization
    const scalarMin = Math.min(...meshData.scalars.values);
    const scalarMax = Math.max(...meshData.scalars.values);

    return c.json({
      success: true,
      data: {
        buffers: {
          positions: Array.from(flatPoints),
          indices: Array.from(flatCells),
          scalars: Array.from(flatScalars),
        },
        metadata: {
          numPoints: meshData.points.length,
          numCells: meshData.cells.length,
          scalarName: meshData.scalars.name,
          scalarRange: [scalarMin, scalarMax],
          colorMap: viz.colorMap,
          cameraPosition: viz.cameraPosition,
        },
      },
    });
  } catch (error) {
    console.error('Stream visualization error:', error);
    return c.json({ success: false, error: { code: 'STREAM_FAILED', message: 'Failed to stream visualization' } }, 500);
  }
});

export default visualizationRoutes;
