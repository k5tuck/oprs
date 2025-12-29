import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema, createVectorService, createKnowledgeGraphService } from '@oprs/database';
import { eq, and, ilike } from 'drizzle-orm';
import { JWT_SECRET } from '../config';

export const researchRoutes = new Hono();

// Helper to get user ID from token (optional auth)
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

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(200),
  title: z.string().max(200).optional(),
  description: z.string().max(2000).optional(),
  tags: z.array(z.string()).optional(),
});

const IngestPaperSchema = z.object({
  title: z.string().min(1).max(500),
  authors: z.array(z.string()).min(1),
  abstract: z.string(),
  source: z.enum(['arxiv', 'pubmed', 'doi', 'manual']),
  url: z.string().url().optional(),
  arxiv_id: z.string().optional(),
  doi: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

// List projects
researchRoutes.get('/projects', async (c) => {
  try {
    const userId = await getUserId(c.req.header('Authorization'));

    const projectList = userId
      ? await db.select().from(schema.projects).where(eq(schema.projects.userId, userId))
      : await db.select().from(schema.projects).limit(50);

    // Count papers for each project
    const projectsWithCounts = await Promise.all(
      projectList.map(async (project) => {
        const paperCount = await db
          .select()
          .from(schema.papers)
          .where(eq(schema.papers.projectId, project.id));

        return {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          tags: project.tags,
          created_at: project.createdAt.toISOString(),
          updated_at: project.updatedAt.toISOString(),
          papers_count: paperCount.length,
        };
      })
    );

    return c.json({
      success: true,
      data: projectsWithCounts,
    });
  } catch (error) {
    console.error('List projects error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Create project
researchRoutes.post('/projects', async (c) => {
  try {
    const userId = await getUserId(c.req.header('Authorization'));

    if (!userId) {
      return c.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required to create projects' } },
        401
      );
    }

    return createProjectWithUser(c, userId);
  } catch (error) {
    console.error('Create project error:', error);
    return c.json(
      { success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create project' } },
      500
    );
  }
});

async function createProjectWithUser(c: any, userId: string) {
  const body = await c.req.json();
  const validation = CreateProjectSchema.safeParse(body);

  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid project data',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  const newProject = await db
    .insert(schema.projects)
    .values({
      userId,
      name: validation.data.name,
      description: validation.data.description ?? '',
      status: 'active',
      tags: validation.data.tags ?? [],
    })
    .returning();

  const project = newProject[0];

  return c.json(
    {
      success: true,
      data: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        tags: project.tags,
        created_at: project.createdAt.toISOString(),
        updated_at: project.updatedAt.toISOString(),
        papers_count: 0,
      },
    },
    201
  );
}

// Get project
researchRoutes.get('/projects/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const projectList = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id))
      .limit(1);

    if (projectList.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } },
        404
      );
    }

    const project = projectList[0];
    const paperCount = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.projectId, project.id));

    return c.json({
      success: true,
      data: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        tags: project.tags,
        created_at: project.createdAt.toISOString(),
        updated_at: project.updatedAt.toISOString(),
        papers_count: paperCount.length,
      },
    });
  } catch (error) {
    console.error('Get project error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch project' } },
      500
    );
  }
});

// Delete project
researchRoutes.delete('/projects/:id', async (c) => {
  try {
    const id = c.req.param('id');

    // Delete associated papers first
    await db.delete(schema.papers).where(eq(schema.papers.projectId, id));

    // Delete project
    await db.delete(schema.projects).where(eq(schema.projects.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete project error:', error);
    return c.json(
      { success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete project' } },
      500
    );
  }
});

// Get papers for project
researchRoutes.get('/projects/:id/papers', async (c) => {
  try {
    const projectId = c.req.param('id');

    const paperList = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.projectId, projectId));

    return c.json({
      success: true,
      data: paperList.map((paper) => ({
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        abstract: paper.abstract,
        source: paper.source,
        url: paper.url,
        project_id: paper.projectId,
        created_at: paper.createdAt.toISOString(),
        tags: paper.tags,
      })),
    });
  } catch (error) {
    console.error('Get papers error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Ingest paper into project
researchRoutes.post('/projects/:id/papers', async (c) => {
  try {
    const projectId = c.req.param('id');

    // Verify project exists
    const projectList = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);

    if (projectList.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } },
        404
      );
    }

    const body = await c.req.json();
    const validation = IngestPaperSchema.safeParse(body);

    if (!validation.success) {
      return c.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid paper data',
            details: validation.error.issues,
          },
        },
        400
      );
    }

    // Create paper in database
    const newPaper = await db
      .insert(schema.papers)
      .values({
        projectId,
        title: validation.data.title,
        authors: validation.data.authors,
        abstract: validation.data.abstract,
        source: validation.data.source,
        url: validation.data.url,
        arxivId: validation.data.arxiv_id,
        doi: validation.data.doi,
        tags: validation.data.tags ?? [],
      })
      .returning();

    const paper = newPaper[0];

    // Index in vector database for semantic search
    try {
      const vectorService = createVectorService();
      const vectorResult = await vectorService.ingest({
        content: `${paper.title}\n\n${paper.abstract}`,
        collection: 'papers',
        metadata: {
          paper_id: paper.id,
          project_id: projectId,
          title: paper.title,
          authors: paper.authors,
          source: paper.source,
        },
      });

      // Update paper with vector ID
      await db
        .update(schema.papers)
        .set({ vectorId: vectorResult.id })
        .where(eq(schema.papers.id, paper.id));
    } catch (vectorError) {
      console.warn('Vector indexing failed:', vectorError);
      // Continue without vector indexing
    }

    // Add to Neo4j knowledge graph
    try {
      const kgService = createKnowledgeGraphService();
      await kgService.ingestPaper({
        id: paper.id,
        title: paper.title,
        authors: (paper.authors ?? []) as string[],
        abstract: paper.abstract ?? '',
        source: paper.source,
        url: paper.url ?? undefined,
        arxivId: paper.arxivId ?? undefined,
        doi: paper.doi ?? undefined,
        projectId,
      });
      await kgService.close();
      console.log(`Paper "${paper.title}" added to knowledge graph`);
    } catch (kgError) {
      console.warn('Knowledge graph indexing failed:', kgError);
      // Continue without knowledge graph indexing
    }

    return c.json(
      {
        success: true,
        data: {
          id: paper.id,
          title: paper.title,
          authors: paper.authors,
          abstract: paper.abstract,
          source: paper.source,
          url: paper.url,
          project_id: paper.projectId,
          created_at: paper.createdAt.toISOString(),
          tags: paper.tags,
        },
      },
      201
    );
  } catch (error) {
    console.error('Ingest paper error:', error);
    return c.json(
      { success: false, error: { code: 'INGEST_FAILED', message: 'Failed to ingest paper' } },
      500
    );
  }
});

// Delete paper
researchRoutes.delete('/papers/:id', async (c) => {
  try {
    const id = c.req.param('id');

    // Get paper first
    const paperList = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.id, id))
      .limit(1);

    if (paperList.length === 0) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } },
        404
      );
    }

    // Delete from vector store if indexed
    const paper = paperList[0];
    if (paper.vectorId) {
      try {
        const vectorService = createVectorService();
        await vectorService.delete(paper.vectorId, 'papers');
      } catch (vectorError) {
        console.warn('Vector deletion failed:', vectorError);
      }
    }

    // Delete from database
    await db.delete(schema.papers).where(eq(schema.papers.id, id));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete paper error:', error);
    return c.json(
      { success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete paper' } },
      500
    );
  }
});

// Search papers across all projects
researchRoutes.get('/papers/search', async (c) => {
  try {
    const query = c.req.query('q') ?? '';

    if (!query) {
      return c.json({ success: true, data: [] });
    }

    // Try vector search first
    try {
      const vectorService = createVectorService();
      const results = await vectorService.search(query, 'papers', 20);

      if (results.length > 0) {
        // Get paper details from database
        const paperIds = results
          .map((r) => (r.metadata?.paper_id as string) ?? null)
          .filter(Boolean);

        const papers = await Promise.all(
          paperIds.map(async (id) => {
            const paperList = await db
              .select()
              .from(schema.papers)
              .where(eq(schema.papers.id, id))
              .limit(1);
            return paperList[0];
          })
        );

        return c.json({
          success: true,
          data: papers
            .filter(Boolean)
            .map((paper) => ({
              id: paper.id,
              title: paper.title,
              authors: paper.authors,
              abstract: paper.abstract,
              source: paper.source,
              url: paper.url,
              project_id: paper.projectId,
              created_at: paper.createdAt.toISOString(),
              tags: paper.tags,
            })),
        });
      }
    } catch (vectorError) {
      console.warn('Vector search failed, falling back to text search:', vectorError);
    }

    // Fallback to text search
    const papers = await db
      .select()
      .from(schema.papers)
      .where(ilike(schema.papers.title, `%${query}%`))
      .limit(20);

    return c.json({
      success: true,
      data: papers.map((paper) => ({
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        abstract: paper.abstract,
        source: paper.source,
        url: paper.url,
        project_id: paper.projectId,
        created_at: paper.createdAt.toISOString(),
        tags: paper.tags,
      })),
    });
  } catch (error) {
    console.error('Search papers error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Legacy document endpoints (for backwards compatibility)
researchRoutes.get('/projects/:id/documents', async (c) => {
  // Redirect to papers
  return c.json({ success: true, data: [] });
});

researchRoutes.post('/documents', async (c) => {
  return c.json(
    { success: false, error: { code: 'DEPRECATED', message: 'Use /projects/:id/papers instead' } },
    410
  );
});

export default researchRoutes;
