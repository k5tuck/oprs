import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, ilike, or, sql, and, inArray } from 'drizzle-orm';
import { JWT_SECRET } from '../config';

export const equationRoutes = new Hono();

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

// Equation domains for validation
const EQUATION_DOMAINS = [
  'quantum_mechanics',
  'electromagnetism',
  'thermodynamics',
  'relativity',
  'classical_mechanics',
  'optics',
  'mathematics',
  'other',
] as const;

// Variable schema
const VariableSchema = z.object({
  symbol: z.string().min(1).max(10),
  name: z.string().min(1).max(100),
  unit: z.string().max(50).optional(),
  description: z.string().max(500).optional(),
});

// Constant schema
const ConstantSchema = z.object({
  symbol: z.string().min(1).max(10),
  name: z.string().min(1).max(100),
  value: z.number(),
  unit: z.string().max(50).optional(),
});

// Create equation schema
const CreateEquationSchema = z.object({
  name: z.string().min(1).max(255),
  latex: z.string().min(1).max(5000),
  description: z.string().min(1).max(5000),
  domain: z.enum(EQUATION_DOMAINS),
  variables: z.array(VariableSchema).default([]),
  constants: z.array(ConstantSchema).default([]),
  derivation: z.string().max(10000).optional(),
  assumptions: z.array(z.string()).default([]),
  applications: z.array(z.string()).default([]),
  relatedEquationIds: z.array(z.string().uuid()).default([]),
  tags: z.array(z.string()).default([]),
  source: z.string().max(500).optional(),
  sourceUrl: z.string().url().max(500).optional().or(z.literal('')),
  projectId: z.string().uuid().optional(),
});

// Update equation schema
const UpdateEquationSchema = CreateEquationSchema.partial().extend({
  isVerified: z.boolean().optional(),
});

// List all equations
equationRoutes.get('/', async (c) => {
  const domain = c.req.query('domain');
  const projectId = c.req.query('projectId');
  const search = c.req.query('search');
  const tag = c.req.query('tag');
  const limit = parseInt(c.req.query('limit') ?? '100', 10);
  const offset = parseInt(c.req.query('offset') ?? '0', 10);

  try {
    let query = db.select().from(schema.equations);

    const conditions = [];

    if (domain && EQUATION_DOMAINS.includes(domain as (typeof EQUATION_DOMAINS)[number])) {
      conditions.push(eq(schema.equations.domain, domain as (typeof EQUATION_DOMAINS)[number]));
    }

    if (projectId) {
      conditions.push(eq(schema.equations.projectId, projectId));
    }

    if (search) {
      conditions.push(
        or(
          ilike(schema.equations.name, `%${search}%`),
          ilike(schema.equations.description, `%${search}%`),
          ilike(schema.equations.latex, `%${search}%`)
        )
      );
    }

    if (tag) {
      conditions.push(sql`${schema.equations.tags} @> ${JSON.stringify([tag])}`);
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as typeof query;
    }

    const eqs = await query
      .orderBy(desc(schema.equations.usageCount), desc(schema.equations.createdAt))
      .limit(limit)
      .offset(offset);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.equations)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return c.json({
      success: true,
      data: eqs.map((eq) => ({
        id: eq.id,
        name: eq.name,
        latex: eq.latex,
        description: eq.description,
        domain: eq.domain,
        variables: eq.variables,
        constants: eq.constants,
        derivation: eq.derivation,
        assumptions: eq.assumptions,
        applications: eq.applications,
        relatedEquationIds: eq.relatedEquationIds,
        tags: eq.tags,
        source: eq.source,
        sourceUrl: eq.sourceUrl,
        projectId: eq.projectId,
        isVerified: eq.isVerified,
        usageCount: eq.usageCount,
        createdAt: eq.createdAt.toISOString(),
        updatedAt: eq.updatedAt.toISOString(),
      })),
      pagination: {
        total: Number(countResult[0]?.count ?? 0),
        limit,
        offset,
      },
    });
  } catch (error) {
    console.error('List equations error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch equations' } },
      500
    );
  }
});

// Get equation by ID
equationRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');

  try {
    const eqs = await db
      .select()
      .from(schema.equations)
      .where(eq(schema.equations.id, id))
      .limit(1);

    if (eqs.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Equation not found' } },
        404
      );
    }

    const equation = eqs[0];

    // Increment usage count
    await db
      .update(schema.equations)
      .set({ usageCount: equation.usageCount + 1 })
      .where(eq(schema.equations.id, id));

    return c.json({
      success: true,
      data: {
        id: equation.id,
        name: equation.name,
        latex: equation.latex,
        description: equation.description,
        domain: equation.domain,
        variables: equation.variables,
        constants: equation.constants,
        derivation: equation.derivation,
        assumptions: equation.assumptions,
        applications: equation.applications,
        relatedEquationIds: equation.relatedEquationIds,
        tags: equation.tags,
        source: equation.source,
        sourceUrl: equation.sourceUrl,
        projectId: equation.projectId,
        createdBy: equation.createdBy,
        isVerified: equation.isVerified,
        usageCount: equation.usageCount + 1,
        createdAt: equation.createdAt.toISOString(),
        updatedAt: equation.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Get equation error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch equation' } },
      500
    );
  }
});

// Create equation
equationRoutes.post('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = CreateEquationSchema.safeParse(body);

  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid equation data',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  const data = validation.data;

  try {
    const newEq = await db
      .insert(schema.equations)
      .values({
        name: data.name,
        latex: data.latex,
        description: data.description,
        domain: data.domain,
        variables: data.variables,
        constants: data.constants,
        derivation: data.derivation ?? null,
        assumptions: data.assumptions,
        applications: data.applications,
        relatedEquationIds: data.relatedEquationIds,
        tags: data.tags,
        source: data.source ?? null,
        sourceUrl: data.sourceUrl || null,
        projectId: data.projectId ?? null,
        createdBy: userId ?? null,
      })
      .returning();

    const equation = newEq[0];

    return c.json(
      {
        success: true,
        data: {
          id: equation.id,
          name: equation.name,
          latex: equation.latex,
          description: equation.description,
          domain: equation.domain,
          variables: equation.variables,
          constants: equation.constants,
          derivation: equation.derivation,
          assumptions: equation.assumptions,
          applications: equation.applications,
          relatedEquationIds: equation.relatedEquationIds,
          tags: equation.tags,
          source: equation.source,
          sourceUrl: equation.sourceUrl,
          projectId: equation.projectId,
          createdBy: equation.createdBy,
          isVerified: equation.isVerified,
          usageCount: equation.usageCount,
          createdAt: equation.createdAt.toISOString(),
          updatedAt: equation.updatedAt.toISOString(),
        },
      },
      201
    );
  } catch (error) {
    console.error('Create equation error:', error);
    return c.json(
      { success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create equation' } },
      500
    );
  }
});

// Update equation
equationRoutes.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const validation = UpdateEquationSchema.safeParse(body);

  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid equation data',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  try {
    // Check if equation exists
    const existing = await db
      .select()
      .from(schema.equations)
      .where(eq(schema.equations.id, id))
      .limit(1);

    if (existing.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Equation not found' } },
        404
      );
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    const data = validation.data;
    if (data.name !== undefined) updateData.name = data.name;
    if (data.latex !== undefined) updateData.latex = data.latex;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.domain !== undefined) updateData.domain = data.domain;
    if (data.variables !== undefined) updateData.variables = data.variables;
    if (data.constants !== undefined) updateData.constants = data.constants;
    if (data.derivation !== undefined) updateData.derivation = data.derivation;
    if (data.assumptions !== undefined) updateData.assumptions = data.assumptions;
    if (data.applications !== undefined) updateData.applications = data.applications;
    if (data.relatedEquationIds !== undefined) updateData.relatedEquationIds = data.relatedEquationIds;
    if (data.tags !== undefined) updateData.tags = data.tags;
    if (data.source !== undefined) updateData.source = data.source;
    if (data.sourceUrl !== undefined) updateData.sourceUrl = data.sourceUrl || null;
    if (data.projectId !== undefined) updateData.projectId = data.projectId;
    if (data.isVerified !== undefined) updateData.isVerified = data.isVerified;

    const updatedEq = await db
      .update(schema.equations)
      .set(updateData)
      .where(eq(schema.equations.id, id))
      .returning();

    const equation = updatedEq[0];

    return c.json({
      success: true,
      data: {
        id: equation.id,
        name: equation.name,
        latex: equation.latex,
        description: equation.description,
        domain: equation.domain,
        variables: equation.variables,
        constants: equation.constants,
        derivation: equation.derivation,
        assumptions: equation.assumptions,
        applications: equation.applications,
        relatedEquationIds: equation.relatedEquationIds,
        tags: equation.tags,
        source: equation.source,
        sourceUrl: equation.sourceUrl,
        projectId: equation.projectId,
        createdBy: equation.createdBy,
        isVerified: equation.isVerified,
        usageCount: equation.usageCount,
        createdAt: equation.createdAt.toISOString(),
        updatedAt: equation.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Update equation error:', error);
    return c.json(
      { success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update equation' } },
      500
    );
  }
});

// Delete equation
equationRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const existing = await db
      .select()
      .from(schema.equations)
      .where(eq(schema.equations.id, id))
      .limit(1);

    if (existing.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Equation not found' } },
        404
      );
    }

    await db.delete(schema.equations).where(eq(schema.equations.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete equation error:', error);
    return c.json(
      { success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete equation' } },
      500
    );
  }
});

// Get related equations
equationRoutes.get('/:id/related', async (c) => {
  const id = c.req.param('id');

  try {
    const eqs = await db
      .select()
      .from(schema.equations)
      .where(eq(schema.equations.id, id))
      .limit(1);

    if (eqs.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Equation not found' } },
        404
      );
    }

    const equation = eqs[0];
    const relatedIds = equation.relatedEquationIds as string[];

    if (relatedIds.length === 0) {
      return c.json({ success: true, data: [] });
    }

    const relatedEqs = await db
      .select()
      .from(schema.equations)
      .where(inArray(schema.equations.id, relatedIds));

    return c.json({
      success: true,
      data: relatedEqs.map((eq) => ({
        id: eq.id,
        name: eq.name,
        latex: eq.latex,
        description: eq.description,
        domain: eq.domain,
        isVerified: eq.isVerified,
      })),
    });
  } catch (error) {
    console.error('Get related equations error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch related equations' } },
      500
    );
  }
});

// Get equations by domain
equationRoutes.get('/domain/:domain', async (c) => {
  const domain = c.req.param('domain');

  if (!EQUATION_DOMAINS.includes(domain as (typeof EQUATION_DOMAINS)[number])) {
    return c.json(
      { success: false, error: { code: 'INVALID_DOMAIN', message: `Invalid domain: ${domain}` } },
      400
    );
  }

  try {
    const eqs = await db
      .select()
      .from(schema.equations)
      .where(eq(schema.equations.domain, domain as (typeof EQUATION_DOMAINS)[number]))
      .orderBy(desc(schema.equations.usageCount))
      .limit(100);

    return c.json({
      success: true,
      data: eqs.map((eq) => ({
        id: eq.id,
        name: eq.name,
        latex: eq.latex,
        description: eq.description,
        domain: eq.domain,
        variables: eq.variables,
        isVerified: eq.isVerified,
        usageCount: eq.usageCount,
      })),
    });
  } catch (error) {
    console.error('Get equations by domain error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch equations' } },
      500
    );
  }
});

// Get common physics equations (seeded equations)
equationRoutes.get('/common/physics', async (c) => {
  // Return common physics equations - these could be seeded in DB or returned as constants
  const commonEquations = [
    {
      name: 'Casimir Force (Parallel Plates)',
      latex: 'F/A = -\\frac{\\pi^2 \\hbar c}{240 d^4}',
      domain: 'quantum_mechanics',
      description: 'Force per unit area between two parallel conducting plates due to vacuum fluctuations',
      variables: [
        { symbol: 'F', name: 'Force', unit: 'N' },
        { symbol: 'A', name: 'Area', unit: 'm²' },
        { symbol: 'd', name: 'Separation distance', unit: 'm' },
      ],
      constants: [
        { symbol: 'ℏ', name: 'Reduced Planck constant', value: 1.054571817e-34, unit: 'J·s' },
        { symbol: 'c', name: 'Speed of light', value: 299792458, unit: 'm/s' },
      ],
    },
    {
      name: "Maxwell's Equations (Differential Form)",
      latex: '\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\epsilon_0}, \\quad \\nabla \\cdot \\mathbf{B} = 0, \\quad \\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}, \\quad \\nabla \\times \\mathbf{B} = \\mu_0 \\mathbf{J} + \\mu_0 \\epsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t}',
      domain: 'electromagnetism',
      description: 'Fundamental equations describing electromagnetic fields',
      variables: [
        { symbol: 'E', name: 'Electric field', unit: 'V/m' },
        { symbol: 'B', name: 'Magnetic field', unit: 'T' },
        { symbol: 'ρ', name: 'Charge density', unit: 'C/m³' },
        { symbol: 'J', name: 'Current density', unit: 'A/m²' },
      ],
      constants: [
        { symbol: 'ε₀', name: 'Vacuum permittivity', value: 8.854187817e-12, unit: 'F/m' },
        { symbol: 'μ₀', name: 'Vacuum permeability', value: 1.256637062e-6, unit: 'H/m' },
      ],
    },
    {
      name: 'Schrödinger Equation',
      latex: 'i\\hbar \\frac{\\partial}{\\partial t} |\\psi(t)\\rangle = \\hat{H} |\\psi(t)\\rangle',
      domain: 'quantum_mechanics',
      description: 'Fundamental equation describing quantum state evolution',
      variables: [
        { symbol: 'ψ', name: 'Wave function', unit: '' },
        { symbol: 'H', name: 'Hamiltonian operator', unit: 'J' },
        { symbol: 't', name: 'Time', unit: 's' },
      ],
      constants: [
        { symbol: 'ℏ', name: 'Reduced Planck constant', value: 1.054571817e-34, unit: 'J·s' },
        { symbol: 'i', name: 'Imaginary unit', value: 0, unit: '' },
      ],
    },
    {
      name: 'FDTD Update Equations',
      latex: 'E^{n+1}_{z}(i,j) = E^{n}_{z}(i,j) + \\frac{\\Delta t}{\\epsilon} \\left( \\frac{H^{n+1/2}_{y}(i+1/2,j) - H^{n+1/2}_{y}(i-1/2,j)}{\\Delta x} - \\frac{H^{n+1/2}_{x}(i,j+1/2) - H^{n+1/2}_{x}(i,j-1/2)}{\\Delta y} \\right)',
      domain: 'electromagnetism',
      description: 'Finite-Difference Time-Domain update equation for electric field (Yee algorithm)',
      variables: [
        { symbol: 'E_z', name: 'Electric field z-component', unit: 'V/m' },
        { symbol: 'H_x', name: 'Magnetic field x-component', unit: 'A/m' },
        { symbol: 'H_y', name: 'Magnetic field y-component', unit: 'A/m' },
        { symbol: 'Δt', name: 'Time step', unit: 's' },
        { symbol: 'Δx', name: 'Spatial step x', unit: 'm' },
        { symbol: 'Δy', name: 'Spatial step y', unit: 'm' },
      ],
      constants: [
        { symbol: 'ε', name: 'Permittivity', value: 8.854187817e-12, unit: 'F/m' },
      ],
    },
    {
      name: 'Courant-Friedrichs-Lewy Condition',
      latex: '\\Delta t \\leq \\frac{1}{c\\sqrt{\\frac{1}{\\Delta x^2} + \\frac{1}{\\Delta y^2} + \\frac{1}{\\Delta z^2}}}',
      domain: 'mathematics',
      description: 'Stability condition for FDTD simulations',
      variables: [
        { symbol: 'Δt', name: 'Time step', unit: 's' },
        { symbol: 'Δx', name: 'Spatial step x', unit: 'm' },
        { symbol: 'Δy', name: 'Spatial step y', unit: 'm' },
        { symbol: 'Δz', name: 'Spatial step z', unit: 'm' },
      ],
      constants: [
        { symbol: 'c', name: 'Speed of light', value: 299792458, unit: 'm/s' },
      ],
    },
    {
      name: 'Drude Model (Dielectric Function)',
      latex: '\\epsilon(\\omega) = 1 - \\frac{\\omega_p^2}{\\omega^2 + i\\gamma\\omega}',
      domain: 'electromagnetism',
      description: 'Frequency-dependent dielectric function for metals',
      variables: [
        { symbol: 'ε', name: 'Dielectric function', unit: '' },
        { symbol: 'ω', name: 'Angular frequency', unit: 'rad/s' },
        { symbol: 'ω_p', name: 'Plasma frequency', unit: 'rad/s' },
        { symbol: 'γ', name: 'Damping rate', unit: 'rad/s' },
      ],
      constants: [],
    },
  ];

  return c.json({
    success: true,
    data: commonEquations,
  });
});

export default equationRoutes;
