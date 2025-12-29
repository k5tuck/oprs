import { Hono } from 'hono';
import { z } from 'zod';
import { db, schema } from '@oprs/database';
import { eq, desc, and } from 'drizzle-orm';

export const insightsRoutes = new Hono();

// ========== Contradictions ==========

const ContradictionSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().min(1),
  severity: z.enum(['high', 'medium', 'low']),
  type: z.enum(['experimental', 'theoretical', 'methodological']),
  sources: z.array(z.any()).optional(),
  potentialResolutions: z.array(z.string()).optional(),
  relatedConcepts: z.array(z.string()).optional(),
  projectId: z.string().uuid().optional(),
});

// List contradictions
insightsRoutes.get('/contradictions', async (c) => {
  try {
    const severity = c.req.query('severity') as 'high' | 'medium' | 'low' | undefined;
    const status = c.req.query('status') as 'open' | 'investigating' | 'resolved' | 'dismissed' | undefined;

    let query = db.select().from(schema.contradictions);

    const conditions = [];
    if (severity) {
      conditions.push(eq(schema.contradictions.severity, severity));
    }
    if (status) {
      conditions.push(eq(schema.contradictions.status, status));
    }

    const result = conditions.length > 0
      ? await query.where(and(...conditions)).orderBy(desc(schema.contradictions.discoveredAt))
      : await query.orderBy(desc(schema.contradictions.discoveredAt));

    return c.json({
      success: true,
      data: result.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        severity: r.severity,
        type: r.type,
        status: r.status,
        sources: r.sources,
        potentialResolutions: r.potentialResolutions,
        relatedConcepts: r.relatedConcepts,
        projectId: r.projectId,
        discoveredAt: r.discoveredAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List contradictions error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch contradictions' } }, 500);
  }
});

// Create contradiction
insightsRoutes.post('/contradictions', async (c) => {
  try {
    const body = await c.req.json();
    const validation = ContradictionSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid data', details: validation.error.issues },
      }, 400);
    }

    const newContradiction = await db
      .insert(schema.contradictions)
      .values({
        title: validation.data.title,
        description: validation.data.description,
        severity: validation.data.severity,
        type: validation.data.type,
        sources: validation.data.sources ?? [],
        potentialResolutions: validation.data.potentialResolutions ?? [],
        relatedConcepts: validation.data.relatedConcepts ?? [],
        projectId: validation.data.projectId ?? null,
      })
      .returning();

    const contradiction = newContradiction[0];

    return c.json({
      success: true,
      data: {
        id: contradiction.id,
        title: contradiction.title,
        description: contradiction.description,
        severity: contradiction.severity,
        type: contradiction.type,
        status: contradiction.status,
        sources: contradiction.sources,
        potentialResolutions: contradiction.potentialResolutions,
        relatedConcepts: contradiction.relatedConcepts,
        discoveredAt: contradiction.discoveredAt.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error('Create contradiction error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create contradiction' } }, 500);
  }
});

// Update contradiction status
insightsRoutes.patch('/contradictions/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { status, potentialResolutions } = await c.req.json<{ status?: string; potentialResolutions?: string[] }>();

    const existing = await db.select().from(schema.contradictions).where(eq(schema.contradictions.id, id)).limit(1);
    if (existing.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Contradiction not found' } }, 404);
    }

    const updates: Partial<typeof schema.contradictions.$inferInsert> = { updatedAt: new Date() };
    if (status) updates.status = status as any;
    if (potentialResolutions) updates.potentialResolutions = potentialResolutions;

    const updated = await db
      .update(schema.contradictions)
      .set(updates)
      .where(eq(schema.contradictions.id, id))
      .returning();

    return c.json({ success: true, data: updated[0] });
  } catch (error) {
    console.error('Update contradiction error:', error);
    return c.json({ success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update contradiction' } }, 500);
  }
});

// Delete contradiction
insightsRoutes.delete('/contradictions/:id', async (c) => {
  try {
    const id = c.req.param('id');
    await db.delete(schema.contradictions).where(eq(schema.contradictions.id, id));
    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete contradiction error:', error);
    return c.json({ success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete contradiction' } }, 500);
  }
});

// ========== Ontological Candidates ==========

const CandidateSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().min(1),
  category: z.enum(['entity', 'process', 'property', 'relationship']),
  confidence: z.number().min(0).max(1),
  evidence: z.array(z.any()).optional(),
  implications: z.array(z.string()).optional(),
  experimentalTests: z.array(z.string()).optional(),
  proposedBy: z.string().optional(),
  projectId: z.string().uuid().optional(),
});

// List candidates
insightsRoutes.get('/candidates', async (c) => {
  try {
    const category = c.req.query('category') as 'entity' | 'process' | 'property' | 'relationship' | undefined;
    const status = c.req.query('status') as 'proposed' | 'under_review' | 'accepted' | 'rejected' | undefined;

    let query = db.select().from(schema.ontologicalCandidates);

    const conditions = [];
    if (category) {
      conditions.push(eq(schema.ontologicalCandidates.category, category));
    }
    if (status) {
      conditions.push(eq(schema.ontologicalCandidates.status, status));
    }

    const result = conditions.length > 0
      ? await query.where(and(...conditions)).orderBy(desc(schema.ontologicalCandidates.confidence))
      : await query.orderBy(desc(schema.ontologicalCandidates.confidence));

    return c.json({
      success: true,
      data: result.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        category: r.category,
        status: r.status,
        confidence: r.confidence,
        evidence: r.evidence,
        implications: r.implications,
        experimentalTests: r.experimentalTests,
        proposedBy: r.proposedBy,
        proposedAt: r.proposedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List candidates error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch candidates' } }, 500);
  }
});

// Create candidate
insightsRoutes.post('/candidates', async (c) => {
  try {
    const body = await c.req.json();
    const validation = CandidateSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid data', details: validation.error.issues },
      }, 400);
    }

    const newCandidate = await db
      .insert(schema.ontologicalCandidates)
      .values({
        name: validation.data.name,
        description: validation.data.description,
        category: validation.data.category,
        confidence: validation.data.confidence,
        evidence: validation.data.evidence ?? [],
        implications: validation.data.implications ?? [],
        experimentalTests: validation.data.experimentalTests ?? [],
        proposedBy: validation.data.proposedBy ?? null,
        projectId: validation.data.projectId ?? null,
      })
      .returning();

    return c.json({ success: true, data: newCandidate[0] }, 201);
  } catch (error) {
    console.error('Create candidate error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create candidate' } }, 500);
  }
});

// Update candidate status
insightsRoutes.patch('/candidates/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { status, confidence } = await c.req.json<{ status?: string; confidence?: number }>();

    const existing = await db.select().from(schema.ontologicalCandidates).where(eq(schema.ontologicalCandidates.id, id)).limit(1);
    if (existing.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Candidate not found' } }, 404);
    }

    const updates: Partial<typeof schema.ontologicalCandidates.$inferInsert> = { updatedAt: new Date() };
    if (status) updates.status = status as any;
    if (confidence !== undefined) updates.confidence = confidence;

    const updated = await db
      .update(schema.ontologicalCandidates)
      .set(updates)
      .where(eq(schema.ontologicalCandidates.id, id))
      .returning();

    return c.json({ success: true, data: updated[0] });
  } catch (error) {
    console.error('Update candidate error:', error);
    return c.json({ success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update candidate' } }, 500);
  }
});

// ========== Unknowns (Research Questions) ==========

const UnknownSchema = z.object({
  question: z.string().min(1),
  context: z.string().min(1),
  level: z.enum(['fundamental', 'derived', 'peripheral']),
  relatedConcepts: z.array(z.string()).optional(),
  potentialApproaches: z.array(z.string()).optional(),
  parentId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
});

// List unknowns
insightsRoutes.get('/unknowns', async (c) => {
  try {
    const level = c.req.query('level') as 'fundamental' | 'derived' | 'peripheral' | undefined;
    const status = c.req.query('status') as 'open' | 'investigating' | 'partially_resolved' | 'resolved' | undefined;

    let query = db.select().from(schema.researchUnknowns);

    const conditions = [];
    if (level) {
      conditions.push(eq(schema.researchUnknowns.level, level));
    }
    if (status) {
      conditions.push(eq(schema.researchUnknowns.status, status));
    }

    const result = conditions.length > 0
      ? await query.where(and(...conditions)).orderBy(desc(schema.researchUnknowns.createdAt))
      : await query.orderBy(desc(schema.researchUnknowns.createdAt));

    return c.json({
      success: true,
      data: result.map((r) => ({
        id: r.id,
        question: r.question,
        context: r.context,
        level: r.level,
        status: r.status,
        relatedConcepts: r.relatedConcepts,
        potentialApproaches: r.potentialApproaches,
        parentId: r.parentId,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List unknowns error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch unknowns' } }, 500);
  }
});

// Create unknown
insightsRoutes.post('/unknowns', async (c) => {
  try {
    const body = await c.req.json();
    const validation = UnknownSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid data', details: validation.error.issues },
      }, 400);
    }

    const newUnknown = await db
      .insert(schema.researchUnknowns)
      .values({
        question: validation.data.question,
        context: validation.data.context,
        level: validation.data.level,
        relatedConcepts: validation.data.relatedConcepts ?? [],
        potentialApproaches: validation.data.potentialApproaches ?? [],
        parentId: validation.data.parentId ?? null,
        projectId: validation.data.projectId ?? null,
      })
      .returning();

    return c.json({ success: true, data: newUnknown[0] }, 201);
  } catch (error) {
    console.error('Create unknown error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create unknown' } }, 500);
  }
});

// Update unknown
insightsRoutes.patch('/unknowns/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const { status, potentialApproaches } = await c.req.json<{ status?: string; potentialApproaches?: string[] }>();

    const existing = await db.select().from(schema.researchUnknowns).where(eq(schema.researchUnknowns.id, id)).limit(1);
    if (existing.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Unknown not found' } }, 404);
    }

    const updates: Partial<typeof schema.researchUnknowns.$inferInsert> = { updatedAt: new Date() };
    if (status) updates.status = status as any;
    if (potentialApproaches) updates.potentialApproaches = potentialApproaches;

    const updated = await db
      .update(schema.researchUnknowns)
      .set(updates)
      .where(eq(schema.researchUnknowns.id, id))
      .returning();

    return c.json({ success: true, data: updated[0] });
  } catch (error) {
    console.error('Update unknown error:', error);
    return c.json({ success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update unknown' } }, 500);
  }
});

export default insightsRoutes;
