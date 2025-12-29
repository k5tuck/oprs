/**
 * Hypothesis Management API Routes
 * Full CRUD for scientific hypotheses with AI generation support
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, and, inArray, or, ilike, sql } from 'drizzle-orm';
import { JWT_SECRET, ANTHROPIC_API_KEY, USE_LOCAL_LLM, OLLAMA_URL, OLLAMA_MODEL } from '../config';

export const hypothesesRoutes = new Hono();

// Validation schemas
const HypothesisStatusSchema = z.enum(['draft', 'proposed', 'testing', 'validated', 'refuted', 'refined', 'archived']);
const HypothesisOriginSchema = z.enum(['manual', 'ai_generated', 'paper_derived', 'experiment_derived', 'synthesis']);
const EquationDomainSchema = z.enum(['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other']);

const CreateHypothesisSchema = z.object({
  title: z.string().min(1).max(500),
  statement: z.string().min(1),
  description: z.string().optional(),
  domain: EquationDomainSchema,
  status: HypothesisStatusSchema.optional().default('draft'),
  origin: HypothesisOriginSchema.optional().default('manual'),
  confidence: z.number().min(0).max(1).optional().default(0.5),
  predictions: z.array(z.object({
    id: z.string(),
    description: z.string(),
    testable: z.boolean(),
    expectedOutcome: z.string().optional(),
    status: z.enum(['pending', 'confirmed', 'refuted']).optional(),
  })).optional().default([]),
  evidence: z.array(z.any()).optional().default([]),
  relations: z.array(z.any()).optional().default([]),
  sourcePaperId: z.string().uuid().optional(),
  sourceExperimentId: z.string().uuid().optional(),
  mathematicalFormulation: z.string().optional(),
  implications: z.array(z.string()).optional().default([]),
  suggestedExperiments: z.array(z.any()).optional().default([]),
  tags: z.array(z.string()).optional().default([]),
  projectId: z.string().uuid().optional(),
  generationPrompt: z.string().optional(),
  generationStyle: z.string().optional(),
});

const UpdateHypothesisSchema = CreateHypothesisSchema.partial();

const EvidenceSchema = z.object({
  type: z.enum(['supporting', 'contradicting', 'neutral']),
  description: z.string(),
  sourceType: z.enum(['paper', 'experiment', 'observation', 'calculation']),
  sourceId: z.string().optional(),
  impact: z.enum(['high', 'medium', 'low']),
});

const PredictionSchema = z.object({
  description: z.string(),
  testable: z.boolean(),
  expectedOutcome: z.string().optional(),
});

const RelationSchema = z.object({
  targetId: z.string().uuid(),
  relationType: z.enum(['derived_from', 'supports', 'contradicts', 'refines', 'generalizes']),
  description: z.string().optional(),
});

const GenerateHypothesisSchema = z.object({
  projectId: z.string().uuid(),
  focusAreas: z.array(z.string()).optional().default([]),
  domain: EquationDomainSchema.optional(),
  style: z.enum(['conservative', 'speculative', 'exploratory']).optional().default('exploratory'),
  maxHypotheses: z.number().min(1).max(10).optional().default(3),
});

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

// Helper to call AI for hypothesis generation
async function callAI(prompt: string): Promise<string | null> {
  try {
    if (USE_LOCAL_LLM) {
      // Try Ollama first
      try {
        const response = await fetch(`${OLLAMA_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: OLLAMA_MODEL,
            messages: [{ role: 'user', content: prompt }],
            stream: false,
          }),
        });
        if (response.ok) {
          const data = await response.json() as { message?: { content?: string } };
          return data.message?.content || null;
        }
      } catch {
        console.log('Ollama not available, falling back to Anthropic');
      }
    }

    // Use Anthropic Claude
    if (!ANTHROPIC_API_KEY) {
      console.warn('No AI API key available');
      return null;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      console.error('Anthropic API error:', response.status);
      return null;
    }

    const data = await response.json() as { content?: Array<{ type: string; text?: string }> };
    return data.content?.find((c) => c.type === 'text')?.text || null;
  } catch (error) {
    console.error('AI call failed:', error);
    return null;
  }
}

// List hypotheses with filtering
hypothesesRoutes.get('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const { projectId, status, domain, origin, search, limit = '50', offset = '0' } = c.req.query();

    const conditions = [];

    if (projectId) {
      conditions.push(eq(schema.hypotheses.projectId, projectId));
    }
    if (status) {
      conditions.push(eq(schema.hypotheses.status, status as typeof schema.hypotheses.status.enumValues[number]));
    }
    if (domain) {
      conditions.push(eq(schema.hypotheses.domain, domain as typeof schema.hypotheses.domain.enumValues[number]));
    }
    if (origin) {
      conditions.push(eq(schema.hypotheses.origin, origin as typeof schema.hypotheses.origin.enumValues[number]));
    }
    if (search) {
      conditions.push(
        or(
          ilike(schema.hypotheses.title, `%${search}%`),
          ilike(schema.hypotheses.statement, `%${search}%`)
        )
      );
    }
    if (userId) {
      conditions.push(eq(schema.hypotheses.createdBy, userId));
    }

    const query = conditions.length > 0
      ? db.select().from(schema.hypotheses).where(and(...conditions))
      : db.select().from(schema.hypotheses);

    const hypothesesList = await query
      .orderBy(desc(schema.hypotheses.createdAt))
      .limit(parseInt(limit))
      .offset(parseInt(offset));

    // Get total count
    const countResult = await db.select({ count: sql<number>`count(*)` })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return c.json({
      success: true,
      data: hypothesesList,
      pagination: {
        total: Number(countResult[0]?.count || 0),
        limit: parseInt(limit),
        offset: parseInt(offset),
      },
    });
  } catch (error) {
    console.error('List hypotheses error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch hypotheses' },
    }, 500);
  }
});

// Get a single hypothesis
hypothesesRoutes.get('/:id', async (c) => {
  const hypothesisId = c.req.param('id');

  try {
    const result = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (result.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Get hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch hypothesis' },
    }, 500);
  }
});

// Create a new hypothesis
hypothesesRoutes.post('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = CreateHypothesisSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const result = await db.insert(schema.hypotheses)
      .values({
        ...validation.data,
        createdBy: userId,
      })
      .returning();

    return c.json({ success: true, data: result[0] }, 201);
  } catch (error) {
    console.error('Create hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'CREATE_FAILED', message: 'Failed to create hypothesis' },
    }, 500);
  }
});

// Update a hypothesis
hypothesesRoutes.patch('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    // Verify ownership
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const body = await c.req.json();
    const validation = UpdateHypothesisSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const result = await db.update(schema.hypotheses)
      .set({
        ...validation.data,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Update hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to update hypothesis' },
    }, 500);
  }
});

// Delete a hypothesis
hypothesesRoutes.delete('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    // Verify ownership
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    await db.delete(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete hypothesis' },
    }, 500);
  }
});

// Update hypothesis status
hypothesesRoutes.patch('/:id/status', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const { status, notes } = body as { status: string; notes?: string };

    const validation = HypothesisStatusSchema.safeParse(status);
    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid status' },
      }, 400);
    }

    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    // Add status change to refinement history if notes provided
    const refinementHistory = existing[0].refinementHistory as Array<Record<string, unknown>> || [];
    if (notes) {
      refinementHistory.push({
        version: refinementHistory.length + 1,
        statement: `Status changed to ${status}: ${notes}`,
        refinedAt: new Date().toISOString(),
        refinementNotes: notes,
      });
    }

    const result = await db.update(schema.hypotheses)
      .set({
        status: validation.data,
        refinementHistory,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Update hypothesis status error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to update status' },
    }, 500);
  }
});

// Add evidence to hypothesis
hypothesesRoutes.post('/:id/evidence', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = EvidenceSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const evidence = existing[0].evidence as Array<Record<string, unknown>> || [];
    const newEvidence = {
      id: crypto.randomUUID(),
      ...validation.data,
      addedAt: new Date().toISOString(),
    };
    evidence.push(newEvidence);

    // Update confidence based on evidence impact
    let confidenceAdjustment = 0;
    if (validation.data.type === 'supporting') {
      confidenceAdjustment = validation.data.impact === 'high' ? 0.1 : validation.data.impact === 'medium' ? 0.05 : 0.02;
    } else if (validation.data.type === 'contradicting') {
      confidenceAdjustment = -(validation.data.impact === 'high' ? 0.1 : validation.data.impact === 'medium' ? 0.05 : 0.02);
    }
    const newConfidence = Math.max(0, Math.min(1, existing[0].confidence + confidenceAdjustment));

    const result = await db.update(schema.hypotheses)
      .set({
        evidence,
        confidence: newConfidence,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: { evidence: newEvidence, hypothesis: result[0] } });
  } catch (error) {
    console.error('Add evidence error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to add evidence' },
    }, 500);
  }
});

// Remove evidence from hypothesis
hypothesesRoutes.delete('/:id/evidence/:evidenceId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');
  const evidenceId = c.req.param('evidenceId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const evidence = (existing[0].evidence as Array<{ id: string }> || []).filter(e => e.id !== evidenceId);

    const result = await db.update(schema.hypotheses)
      .set({
        evidence,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Remove evidence error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to remove evidence' },
    }, 500);
  }
});

// Add prediction to hypothesis
hypothesesRoutes.post('/:id/predictions', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = PredictionSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const predictions = existing[0].predictions as Array<Record<string, unknown>> || [];
    const newPrediction = {
      id: crypto.randomUUID(),
      ...validation.data,
      status: 'pending',
    };
    predictions.push(newPrediction);

    const result = await db.update(schema.hypotheses)
      .set({
        predictions,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: { prediction: newPrediction, hypothesis: result[0] } });
  } catch (error) {
    console.error('Add prediction error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to add prediction' },
    }, 500);
  }
});

// Update prediction status
hypothesesRoutes.patch('/:id/predictions/:predictionId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');
  const predictionId = c.req.param('predictionId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const { status, notes } = body as { status?: string; notes?: string };

    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const predictions = (existing[0].predictions as Array<{ id: string; status?: string; notes?: string }> || []).map(p => {
      if (p.id === predictionId) {
        return { ...p, status: status || p.status, notes: notes || p.notes };
      }
      return p;
    });

    const result = await db.update(schema.hypotheses)
      .set({
        predictions,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Update prediction error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to update prediction' },
    }, 500);
  }
});

// Add relation to another hypothesis
hypothesesRoutes.post('/:id/relations', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = RelationSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    // Verify target hypothesis exists
    const target = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, validation.data.targetId))
      .limit(1);

    if (target.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Target hypothesis not found' },
      }, 404);
    }

    const relations = existing[0].relations as Array<Record<string, unknown>> || [];
    const newRelation = {
      id: crypto.randomUUID(),
      ...validation.data,
    };
    relations.push(newRelation);

    const result = await db.update(schema.hypotheses)
      .set({
        relations,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: { relation: newRelation, hypothesis: result[0] } });
  } catch (error) {
    console.error('Add relation error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to add relation' },
    }, 500);
  }
});

// Remove relation
hypothesesRoutes.delete('/:id/relations/:relationId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');
  const relationId = c.req.param('relationId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const relations = (existing[0].relations as Array<{ id: string }> || []).filter(r => r.id !== relationId);

    const result = await db.update(schema.hypotheses)
      .set({
        relations,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Remove relation error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to remove relation' },
    }, 500);
  }
});

// Generate hypotheses using AI
hypothesesRoutes.post('/generate', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = GenerateHypothesisSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const { projectId, focusAreas, domain, style, maxHypotheses } = validation.data;

    // Verify project exists and belongs to user
    const project = await db.select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);

    if (project.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Project not found' },
      }, 404);
    }

    if (project[0].userId !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    // Get papers from the project
    const papersList = await db.select()
      .from(schema.papers)
      .where(eq(schema.papers.projectId, projectId))
      .limit(20);

    if (papersList.length < 2) {
      return c.json({
        success: false,
        error: { code: 'INSUFFICIENT_DATA', message: 'Need at least 2 papers in the project to generate hypotheses' },
      }, 400);
    }

    // Build the AI prompt
    const styleGuide = style === 'conservative'
      ? 'Focus on well-supported hypotheses that extend existing work incrementally.'
      : style === 'speculative'
      ? 'Explore bold, novel hypotheses that challenge conventional understanding.'
      : 'Balance between established patterns and new directions.';

    const prompt = `You are a theoretical physicist helping to generate novel scientific hypotheses based on research papers.

Project: ${project[0].name}
Description: ${project[0].description || 'No description'}
Number of papers: ${papersList.length}

Paper summaries:
${papersList.map((p, i) => `${i + 1}. "${p.title}" - ${(p.abstract || '').substring(0, 300)}...`).join('\n\n')}

${focusAreas.length > 0 ? `Focus areas: ${focusAreas.join(', ')}` : ''}
${domain ? `Domain: ${domain}` : ''}

Generation style: ${style}
${styleGuide}

Generate exactly ${maxHypotheses} scientific hypotheses based on synthesizing the knowledge from these papers.

For each hypothesis, provide:
1. title: A concise title
2. statement: A clear, testable hypothesis statement
3. description: Extended explanation of the hypothesis
4. domain: The physics domain (quantum_mechanics, electromagnetism, thermodynamics, relativity, classical_mechanics, optics, mathematics, or other)
5. confidence: A number between 0 and 1 indicating initial confidence
6. predictions: Array of testable predictions (each with description and testable: true/false)
7. implications: Array of research implications
8. mathematicalFormulation: Any relevant mathematical expressions (LaTeX format)

Respond in valid JSON format as an array of hypothesis objects.`;

    const aiResponse = await callAI(prompt);

    if (!aiResponse) {
      return c.json({
        success: false,
        error: { code: 'AI_FAILED', message: 'Failed to generate hypotheses' },
      }, 500);
    }

    // Parse the AI response
    let generatedHypotheses;
    try {
      // Try to extract JSON from the response
      const jsonMatch = aiResponse.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        generatedHypotheses = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON array found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse AI response:', parseError);
      return c.json({
        success: false,
        error: { code: 'PARSE_FAILED', message: 'Failed to parse generated hypotheses' },
      }, 500);
    }

    // Format and return the generated hypotheses (not saved yet)
    const formattedHypotheses = generatedHypotheses.map((h: Record<string, unknown>) => ({
      id: crypto.randomUUID(),
      title: h.title || 'Untitled Hypothesis',
      statement: h.statement || '',
      description: h.description || '',
      domain: h.domain || domain || 'other',
      status: 'draft',
      origin: 'ai_generated',
      confidence: typeof h.confidence === 'number' ? h.confidence : 0.5,
      predictions: Array.isArray(h.predictions) ? h.predictions.map((p: Record<string, unknown>) => ({
        id: crypto.randomUUID(),
        description: p.description || '',
        testable: p.testable !== false,
        expectedOutcome: p.expectedOutcome,
        status: 'pending',
      })) : [],
      implications: Array.isArray(h.implications) ? h.implications : [],
      mathematicalFormulation: h.mathematicalFormulation || null,
      generationPrompt: prompt,
      generationStyle: style,
      projectId,
    }));

    return c.json({
      success: true,
      data: {
        hypotheses: formattedHypotheses,
        metadata: {
          projectId,
          papersAnalyzed: papersList.length,
          style,
          focusAreas,
          generatedAt: new Date().toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Generate hypotheses error:', error);
    return c.json({
      success: false,
      error: { code: 'GENERATION_FAILED', message: 'Failed to generate hypotheses' },
    }, 500);
  }
});

// Save a generated hypothesis
hypothesesRoutes.post('/save-generated', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = CreateHypothesisSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: validation.error.issues },
      }, 400);
    }

    const result = await db.insert(schema.hypotheses)
      .values({
        ...validation.data,
        origin: 'ai_generated',
        createdBy: userId,
      })
      .returning();

    return c.json({ success: true, data: result[0] }, 201);
  } catch (error) {
    console.error('Save generated hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'SAVE_FAILED', message: 'Failed to save hypothesis' },
    }, 500);
  }
});

// Get related hypotheses
hypothesesRoutes.get('/:id/related', async (c) => {
  const hypothesisId = c.req.param('id');

  try {
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    // Get related hypotheses based on relations
    const relations = existing[0].relations as Array<{ targetId: string }> || [];
    const relatedIds = relations.map(r => r.targetId);

    let relatedHypotheses: typeof schema.hypotheses.$inferSelect[] = [];
    if (relatedIds.length > 0) {
      relatedHypotheses = await db.select()
        .from(schema.hypotheses)
        .where(inArray(schema.hypotheses.id, relatedIds));
    }

    // Also find hypotheses with the same domain
    const sameDomainHypotheses = await db.select()
      .from(schema.hypotheses)
      .where(
        and(
          eq(schema.hypotheses.domain, existing[0].domain),
          sql`${schema.hypotheses.id} != ${hypothesisId}`
        )
      )
      .limit(5);

    return c.json({
      success: true,
      data: {
        directlyRelated: relatedHypotheses,
        sameDomain: sameDomainHypotheses,
      },
    });
  } catch (error) {
    console.error('Get related hypotheses error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch related hypotheses' },
    }, 500);
  }
});

// Get hypotheses by paper
hypothesesRoutes.get('/by-paper/:paperId', async (c) => {
  const paperId = c.req.param('paperId');

  try {
    const hypothesesList = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.sourcePaperId, paperId))
      .orderBy(desc(schema.hypotheses.createdAt));

    return c.json({ success: true, data: hypothesesList });
  } catch (error) {
    console.error('Get hypotheses by paper error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch hypotheses' },
    }, 500);
  }
});

// Get hypothesis metrics
hypothesesRoutes.get('/metrics', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  try {
    const conditions = userId ? [eq(schema.hypotheses.createdBy, userId)] : [];

    // Get total count
    const totalResult = await db.select({ count: sql<number>`count(*)` })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    // Get count by status
    const statusCounts = await db.select({
      status: schema.hypotheses.status,
      count: sql<number>`count(*)`,
    })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .groupBy(schema.hypotheses.status);

    // Get count by domain
    const domainCounts = await db.select({
      domain: schema.hypotheses.domain,
      count: sql<number>`count(*)`,
    })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .groupBy(schema.hypotheses.domain);

    // Get count by origin
    const originCounts = await db.select({
      origin: schema.hypotheses.origin,
      count: sql<number>`count(*)`,
    })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .groupBy(schema.hypotheses.origin);

    // Get average confidence
    const avgConfidenceResult = await db.select({
      avgConfidence: sql<number>`avg(${schema.hypotheses.confidence})`,
    })
      .from(schema.hypotheses)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return c.json({
      success: true,
      data: {
        total: Number(totalResult[0]?.count || 0),
        byStatus: Object.fromEntries(statusCounts.map(s => [s.status, Number(s.count)])),
        byDomain: Object.fromEntries(domainCounts.map(d => [d.domain, Number(d.count)])),
        byOrigin: Object.fromEntries(originCounts.map(o => [o.origin, Number(o.count)])),
        averageConfidence: avgConfidenceResult[0]?.avgConfidence || 0,
      },
    });
  } catch (error) {
    console.error('Get hypothesis metrics error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch metrics' },
    }, 500);
  }
});

// Refine a hypothesis using AI
hypothesesRoutes.post('/:id/refine', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    if (existing[0].createdBy !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    const body = await c.req.json();
    const { feedback, newEvidence } = body as { feedback?: string; newEvidence?: string[] };

    const hypothesis = existing[0];
    const evidence = hypothesis.evidence as Array<{ description: string }> || [];

    const prompt = `You are a theoretical physicist helping to refine a scientific hypothesis.

Current hypothesis:
Title: ${hypothesis.title}
Statement: ${hypothesis.statement}
Description: ${hypothesis.description}
Domain: ${hypothesis.domain}
Current confidence: ${hypothesis.confidence}

Current evidence:
${evidence.map((e, i) => `${i + 1}. ${e.description}`).join('\n') || 'None'}

${newEvidence?.length ? `New evidence to consider:\n${newEvidence.map((e, i) => `${i + 1}. ${e}`).join('\n')}` : ''}

${feedback ? `User feedback: ${feedback}` : ''}

Please refine this hypothesis based on the evidence and feedback. Provide:
1. refinedStatement: An improved, more precise hypothesis statement
2. refinedDescription: Updated description incorporating new insights
3. newPredictions: Array of any new testable predictions
4. confidenceAdjustment: A number between -0.3 and 0.3 to adjust the confidence
5. refinementNotes: Explanation of changes made

Respond in valid JSON format.`;

    const aiResponse = await callAI(prompt);

    if (!aiResponse) {
      return c.json({
        success: false,
        error: { code: 'AI_FAILED', message: 'Failed to refine hypothesis' },
      }, 500);
    }

    // Parse the AI response
    let refinement;
    try {
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        refinement = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON object found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse AI response:', parseError);
      return c.json({
        success: false,
        error: { code: 'PARSE_FAILED', message: 'Failed to parse refinement' },
      }, 500);
    }

    // Update the hypothesis
    const refinementHistory = hypothesis.refinementHistory as Array<Record<string, unknown>> || [];
    refinementHistory.push({
      version: refinementHistory.length + 1,
      statement: hypothesis.statement,
      refinedAt: new Date().toISOString(),
      refinementNotes: refinement.refinementNotes || 'AI refinement',
    });

    const newPredictions = hypothesis.predictions as Array<Record<string, unknown>> || [];
    if (Array.isArray(refinement.newPredictions)) {
      for (const pred of refinement.newPredictions) {
        newPredictions.push({
          id: crypto.randomUUID(),
          description: pred.description || pred,
          testable: true,
          status: 'pending',
        });
      }
    }

    const newConfidence = Math.max(0, Math.min(1,
      hypothesis.confidence + (refinement.confidenceAdjustment || 0)
    ));

    const result = await db.update(schema.hypotheses)
      .set({
        statement: refinement.refinedStatement || hypothesis.statement,
        description: refinement.refinedDescription || hypothesis.description,
        predictions: newPredictions,
        confidence: newConfidence,
        status: 'refined',
        refinementHistory,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId))
      .returning();

    return c.json({
      success: true,
      data: {
        hypothesis: result[0],
        refinementNotes: refinement.refinementNotes,
      },
    });
  } catch (error) {
    console.error('Refine hypothesis error:', error);
    return c.json({
      success: false,
      error: { code: 'REFINEMENT_FAILED', message: 'Failed to refine hypothesis' },
    }, 500);
  }
});

// Generate experiment design for hypothesis
hypothesesRoutes.post('/:id/experiment-design', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const hypothesisId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const existing = await db.select()
      .from(schema.hypotheses)
      .where(eq(schema.hypotheses.id, hypothesisId))
      .limit(1);

    if (existing.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Hypothesis not found' },
      }, 404);
    }

    const hypothesis = existing[0];
    const predictions = hypothesis.predictions as Array<{ description: string }> || [];

    const prompt = `You are an experimental physicist helping to design experiments to test a scientific hypothesis.

Hypothesis:
Title: ${hypothesis.title}
Statement: ${hypothesis.statement}
Description: ${hypothesis.description}
Domain: ${hypothesis.domain}

Predictions to test:
${predictions.map((p, i) => `${i + 1}. ${p.description}`).join('\n') || 'None specified'}

${hypothesis.mathematicalFormulation ? `Mathematical formulation: ${hypothesis.mathematicalFormulation}` : ''}

Please design experiments to test this hypothesis. For each experiment, provide:
1. title: Experiment name
2. description: Detailed description of the experimental setup
3. methodology: Step-by-step methodology
4. parameters: Key parameters to measure/control (array of { name, description, suggestedRange })
5. expectedResults: What results would confirm or refute the hypothesis
6. equipment: Required equipment and resources
7. estimatedDuration: Estimated time to complete
8. feasibility: 'high', 'medium', or 'low'

Provide 2-3 experiments of varying complexity. Respond in valid JSON format as an array.`;

    const aiResponse = await callAI(prompt);

    if (!aiResponse) {
      return c.json({
        success: false,
        error: { code: 'AI_FAILED', message: 'Failed to generate experiment design' },
      }, 500);
    }

    // Parse the AI response
    let experiments;
    try {
      const jsonMatch = aiResponse.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        experiments = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON array found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse AI response:', parseError);
      return c.json({
        success: false,
        error: { code: 'PARSE_FAILED', message: 'Failed to parse experiment designs' },
      }, 500);
    }

    // Format experiments with IDs
    const formattedExperiments = experiments.map((exp: Record<string, unknown>) => ({
      id: crypto.randomUUID(),
      ...exp,
    }));

    // Optionally save to suggested experiments
    const suggestedExperiments = hypothesis.suggestedExperiments as Array<Record<string, unknown>> || [];
    suggestedExperiments.push(...formattedExperiments);

    await db.update(schema.hypotheses)
      .set({
        suggestedExperiments,
        updatedAt: new Date(),
      })
      .where(eq(schema.hypotheses.id, hypothesisId));

    return c.json({
      success: true,
      data: {
        experiments: formattedExperiments,
        hypothesisId,
      },
    });
  } catch (error) {
    console.error('Generate experiment design error:', error);
    return c.json({
      success: false,
      error: { code: 'GENERATION_FAILED', message: 'Failed to generate experiment design' },
    }, 500);
  }
});

export default hypothesesRoutes;
