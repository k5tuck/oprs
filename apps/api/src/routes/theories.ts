/**
 * Theory Formation API Routes
 * Endpoints for synthesizing and managing physics theories
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, and } from 'drizzle-orm';
import { JWT_SECRET } from '../config';
import {
  runTheoryFormationPipeline,
  extractTheoreticalComponents,
  synthesizeTheory,
  refineTheory,
  generateExperimentalProtocols,
  validateTheoryConsistency,
  findTheoryConnections,
  type FormulatedTheory,
  type TheoryComponent,
  type ExperimentalTest,
} from '../services/theory-formation';

export const theoryRoutes = new Hono();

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

// In-memory storage for theories (in production, would use database)
const theoriesStore = new Map<string, FormulatedTheory & { userId: string; projectId: string }>();

// Generate a new theory from a project's papers
theoryRoutes.post('/generate/:projectId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const projectId = c.req.param('projectId');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const body = await c.req.json();
    const { domain, focusAreas } = body as { domain?: string; focusAreas?: string[] };

    if (!domain) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Domain is required' },
      }, 400);
    }

    // Verify project exists and belongs to user
    const projects = await db.select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);

    if (projects.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } }, 404);
    }

    if (projects[0].userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Run the theory formation pipeline
    const theory = await runTheoryFormationPipeline(projectId, domain, focusAreas || []);

    if (!theory) {
      return c.json({
        success: false,
        error: { code: 'GENERATION_FAILED', message: 'Failed to generate theory. Ensure the project has at least 2 papers.' },
      }, 400);
    }

    // Store the theory
    theoriesStore.set(theory.id, { ...theory, userId, projectId });

    return c.json({
      success: true,
      data: theory,
    }, 201);
  } catch (error) {
    console.error('Generate theory error:', error);
    return c.json({
      success: false,
      error: { code: 'GENERATION_FAILED', message: 'Failed to generate theory' },
    }, 500);
  }
});

// List theories for a project
theoryRoutes.get('/project/:projectId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const projectId = c.req.param('projectId');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    // Filter theories for this project and user
    const theories = Array.from(theoriesStore.values())
      .filter(t => t.projectId === projectId && t.userId === userId)
      .map(({ userId: _, projectId: __, ...theory }) => theory)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return c.json({
      success: true,
      data: theories,
    });
  } catch (error) {
    console.error('List theories error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch theories' },
    }, 500);
  }
});

// Get a specific theory
theoryRoutes.get('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const { userId: _, projectId: __, ...theoryData } = theory;
    return c.json({
      success: true,
      data: theoryData,
    });
  } catch (error) {
    console.error('Get theory error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch theory' },
    }, 500);
  }
});

// Refine a theory with new evidence
theoryRoutes.post('/:id/refine', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const body = await c.req.json();
    const { newEvidence, feedback } = body as { newEvidence?: string[]; feedback?: string };

    if (!newEvidence?.length && !feedback) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Provide newEvidence array and/or feedback' },
      }, 400);
    }

    const refinedTheory = await refineTheory(
      theory,
      newEvidence || [],
      feedback || 'Please refine this theory based on the new evidence.'
    );

    if (!refinedTheory) {
      return c.json({
        success: false,
        error: { code: 'REFINEMENT_FAILED', message: 'Failed to refine theory' },
      }, 500);
    }

    // Update stored theory
    theoriesStore.set(theoryId, { ...refinedTheory, userId, projectId: theory.projectId });

    return c.json({
      success: true,
      data: refinedTheory,
    });
  } catch (error) {
    console.error('Refine theory error:', error);
    return c.json({
      success: false,
      error: { code: 'REFINEMENT_FAILED', message: 'Failed to refine theory' },
    }, 500);
  }
});

// Generate experimental protocols for a theory
theoryRoutes.post('/:id/experiments', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const experiments = await generateExperimentalProtocols(theory);

    // Update theory with new experiments
    theory.experimentalTests = [...theory.experimentalTests, ...experiments];
    theory.updatedAt = new Date().toISOString();
    theoriesStore.set(theoryId, theory);

    return c.json({
      success: true,
      data: {
        experiments,
        totalExperiments: theory.experimentalTests.length,
      },
    });
  } catch (error) {
    console.error('Generate experiments error:', error);
    return c.json({
      success: false,
      error: { code: 'GENERATION_FAILED', message: 'Failed to generate experiments' },
    }, 500);
  }
});

// Validate theory consistency
theoryRoutes.post('/:id/validate', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const validation = await validateTheoryConsistency(theory);

    // Update theory status based on validation
    if (validation.isConsistent) {
      theory.status = 'validated';
    } else {
      // Add discovered issues to contradictions
      for (const gap of validation.logicalGaps) {
        theory.contradictions.push({
          id: crypto.randomUUID(),
          description: `Logical gap: ${gap}`,
        });
      }
      for (const claim of validation.unsupportedClaims) {
        theory.contradictions.push({
          id: crypto.randomUUID(),
          description: `Unsupported claim: ${claim}`,
        });
      }
    }
    theory.updatedAt = new Date().toISOString();
    theoriesStore.set(theoryId, theory);

    return c.json({
      success: true,
      data: validation,
    });
  } catch (error) {
    console.error('Validate theory error:', error);
    return c.json({
      success: false,
      error: { code: 'VALIDATION_FAILED', message: 'Failed to validate theory' },
    }, 500);
  }
});

// Find connections to other theories/research
theoryRoutes.get('/:id/connections', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const connections = await findTheoryConnections(theory, theory.projectId);

    return c.json({
      success: true,
      data: connections,
    });
  } catch (error) {
    console.error('Find connections error:', error);
    return c.json({
      success: false,
      error: { code: 'CONNECTION_FAILED', message: 'Failed to find connections' },
    }, 500);
  }
});

// Delete a theory
theoryRoutes.delete('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    theoriesStore.delete(theoryId);

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete theory error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete theory' },
    }, 500);
  }
});

// Update theory status
theoryRoutes.patch('/:id/status', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const theoryId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const theory = theoriesStore.get(theoryId);

    if (!theory) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Theory not found' } }, 404);
    }

    if (theory.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    const body = await c.req.json();
    const { status } = body as { status?: string };

    if (!status || !['draft', 'under_review', 'refined', 'validated'].includes(status)) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid status' },
      }, 400);
    }

    theory.status = status as FormulatedTheory['status'];
    theory.updatedAt = new Date().toISOString();
    theoriesStore.set(theoryId, theory);

    return c.json({
      success: true,
      data: { id: theory.id, status: theory.status, updatedAt: theory.updatedAt },
    });
  } catch (error) {
    console.error('Update theory status error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_FAILED', message: 'Failed to update theory status' },
    }, 500);
  }
});

// Extract components from custom papers (not in project)
theoryRoutes.post('/extract-components', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const body = await c.req.json();
    const { papers, domain } = body as {
      papers: Array<{ id: string; title: string; abstract: string }>;
      domain: string;
    };

    if (!papers?.length || !domain) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Papers array and domain required' },
      }, 400);
    }

    const components = await extractTheoreticalComponents(papers, domain);

    return c.json({
      success: true,
      data: {
        domain,
        papersAnalyzed: papers.length,
        components,
      },
    });
  } catch (error) {
    console.error('Extract components error:', error);
    return c.json({
      success: false,
      error: { code: 'EXTRACTION_FAILED', message: 'Failed to extract components' },
    }, 500);
  }
});

export default theoryRoutes;
