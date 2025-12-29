import { Hono } from 'hono';
import { createKnowledgeGraphService } from '@oprs/database';

export const knowledgeRoutes = new Hono();

// Get knowledge graph
knowledgeRoutes.get('/graph', async (c) => {
  try {
    const limit = parseInt(c.req.query('limit') ?? '100');
    const filter = c.req.query('filter'); // Optional filter by node type
    const kg = createKnowledgeGraphService();
    const data = await kg.getGraph(limit);
    await kg.close();

    // Apply filter if specified
    if (filter && data.nodes.length > 0) {
      const filterTypes = filter.split(',').map((t) => t.trim().toLowerCase());
      data.nodes = data.nodes.filter((node) =>
        filterTypes.includes(node.type?.toLowerCase() ?? '')
      );
      // Filter edges to only include those with valid source/target
      const nodeIds = new Set(data.nodes.map((n) => n.id));
      data.edges = data.edges.filter(
        (edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target)
      );
    }

    return c.json({ success: true, data });
  } catch (error) {
    console.error('Get graph error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'FETCH_FAILED',
          message: error instanceof Error ? error.message : 'Failed to fetch knowledge graph',
        },
      },
      500
    );
  }
});

// Get graph stats
knowledgeRoutes.get('/stats', async (c) => {
  try {
    const kg = createKnowledgeGraphService();
    const stats = await kg.getStats();
    await kg.close();
    return c.json({ success: true, data: stats });
  } catch (error) {
    console.error('Get stats error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'FETCH_FAILED',
          message: error instanceof Error ? error.message : 'Failed to fetch stats',
        },
      },
      500
    );
  }
});

// Search nodes
knowledgeRoutes.get('/search', async (c) => {
  try {
    const query = c.req.query('q') ?? '';
    if (!query) {
      return c.json({ success: true, data: [] });
    }

    const kg = createKnowledgeGraphService();
    const nodes = await kg.searchNodes(query);
    await kg.close();
    return c.json({ success: true, data: nodes });
  } catch (error) {
    console.error('Search nodes error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'SEARCH_FAILED',
          message: error instanceof Error ? error.message : 'Failed to search nodes',
        },
      },
      500
    );
  }
});

// Add node
knowledgeRoutes.post('/nodes', async (c) => {
  try {
    const { label, type, properties } = await c.req.json<{
      label: string;
      type: string;
      properties?: Record<string, unknown>;
    }>();

    if (!label || !type) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'Label and type required' } },
        400
      );
    }

    const kg = createKnowledgeGraphService();
    const node = await kg.addNode(label, type, properties ?? {});
    await kg.close();
    return c.json({ success: true, data: node }, 201);
  } catch (error) {
    console.error('Add node error:', error);
    // Check for validation errors (invalid node type)
    const message = error instanceof Error ? error.message : 'Failed to add node';
    const code = message.includes('Invalid node type') ? 'VALIDATION_ERROR' : 'ADD_FAILED';
    const status = code === 'VALIDATION_ERROR' ? 400 : 500;

    return c.json({ success: false, error: { code, message } }, status);
  }
});

// Update node
knowledgeRoutes.put('/nodes/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const properties = await c.req.json<Record<string, unknown>>();

    const kg = createKnowledgeGraphService();
    const node = await kg.updateNode(id, properties);
    await kg.close();
    return c.json({ success: true, data: node });
  } catch (error) {
    console.error('Update node error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'UPDATE_FAILED',
          message: error instanceof Error ? error.message : 'Failed to update node',
        },
      },
      500
    );
  }
});

// Delete node
knowledgeRoutes.delete('/nodes/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const kg = createKnowledgeGraphService();
    await kg.deleteNode(id);
    await kg.close();
    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete node error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'DELETE_FAILED',
          message: error instanceof Error ? error.message : 'Failed to delete node',
        },
      },
      500
    );
  }
});

// Link nodes (create edge)
knowledgeRoutes.post('/edges', async (c) => {
  try {
    const { source_id, target_id, type, properties } = await c.req.json<{
      source_id: string;
      target_id: string;
      type: string;
      properties?: Record<string, unknown>;
    }>();

    if (!source_id || !target_id || !type) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'Source, target, and type required' } },
        400
      );
    }

    const kg = createKnowledgeGraphService();
    const edge = await kg.linkNodes(source_id, target_id, type, properties ?? {});
    await kg.close();
    return c.json({ success: true, data: edge }, 201);
  } catch (error) {
    console.error('Link nodes error:', error);
    // Check for validation errors (invalid edge type)
    const message = error instanceof Error ? error.message : 'Failed to link nodes';
    const code = message.includes('Invalid edge type') ? 'VALIDATION_ERROR' : 'LINK_FAILED';
    const status = code === 'VALIDATION_ERROR' ? 400 : 500;

    return c.json({ success: false, error: { code, message } }, status);
  }
});

// Delete edge
knowledgeRoutes.delete('/edges/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const kg = createKnowledgeGraphService();
    await kg.unlinkNodes(id);
    await kg.close();
    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete edge error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'DELETE_FAILED',
          message: error instanceof Error ? error.message : 'Failed to delete edge',
        },
      },
      500
    );
  }
});

// Get project-specific graph
knowledgeRoutes.get('/projects/:projectId/graph', async (c) => {
  try {
    const projectId = c.req.param('projectId');
    const kg = createKnowledgeGraphService();
    const data = await kg.getProjectGraph(projectId);
    await kg.close();
    return c.json({ success: true, data });
  } catch (error) {
    console.error('Get project graph error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'FETCH_FAILED',
          message: error instanceof Error ? error.message : 'Failed to fetch project graph',
        },
      },
      500
    );
  }
});

// Semantic search across knowledge graph
knowledgeRoutes.get('/semantic-search', async (c) => {
  try {
    const query = c.req.query('q') ?? '';
    const limit = parseInt(c.req.query('limit') ?? '10');

    if (!query) {
      return c.json({ success: true, data: { papers: [], concepts: [] } });
    }

    const kg = createKnowledgeGraphService();
    const results = await kg.semanticSearch(query, limit);
    await kg.close();
    return c.json({ success: true, data: results });
  } catch (error) {
    console.error('Semantic search error:', error);
    return c.json(
      {
        success: false,
        error: {
          code: 'SEARCH_FAILED',
          message: error instanceof Error ? error.message : 'Failed to perform semantic search',
        },
      },
      500
    );
  }
});

export default knowledgeRoutes;
