import { Hono } from 'hono';
import { createVectorService, getEmbeddingStatus } from '@oprs/database';

export const vectorRoutes = new Hono();

// Get embedding status
vectorRoutes.get('/status', async (c) => {
  try {
    const status = await getEmbeddingStatus();
    return c.json({ success: true, data: status });
  } catch (error) {
    console.error('Get embedding status error:', error);
    return c.json(
      { success: false, error: { code: 'STATUS_FAILED', message: 'Failed to get embedding status' } },
      500
    );
  }
});

// Search vectors
vectorRoutes.post('/search', async (c) => {
  try {
    const { query, collection, limit } = await c.req.json<{
      query: string;
      collection?: string;
      limit?: number;
    }>();

    if (!query) {
      return c.json(
        { success: false, error: { code: 'MISSING_QUERY', message: 'Query required' } },
        400
      );
    }

    const vectorService = createVectorService();
    const results = await vectorService.search(query, collection ?? 'papers', limit ?? 10);

    return c.json({ success: true, data: results });
  } catch (error) {
    console.error('Vector search error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Ingest vector
vectorRoutes.post('/ingest', async (c) => {
  try {
    const { content, collection, metadata } = await c.req.json<{
      content: string;
      collection: string;
      metadata?: Record<string, unknown>;
    }>();

    if (!content || !collection) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'Content and collection required' } },
        400
      );
    }

    const vectorService = createVectorService();
    const result = await vectorService.ingest({ content, collection, metadata });

    return c.json({ success: true, data: result });
  } catch (error) {
    console.error('Vector ingest error:', error);
    return c.json(
      { success: false, error: { code: 'INGEST_FAILED', message: 'Failed to ingest vector' } },
      500
    );
  }
});

// Get collections
vectorRoutes.get('/collections', async (c) => {
  try {
    const vectorService = createVectorService();
    const collections = await vectorService.getCollections();
    return c.json({ success: true, data: collections });
  } catch (error) {
    console.error('Get collections error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Get collection info
vectorRoutes.get('/collections/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const vectorService = createVectorService();
    const info = await vectorService.getCollectionInfo(name);

    if (!info) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Collection not found' } },
        404
      );
    }

    return c.json({ success: true, data: info });
  } catch (error) {
    console.error('Get collection info error:', error);
    return c.json(
      { success: false, error: { code: 'FETCH_FAILED', message: 'Failed to get collection info' } },
      500
    );
  }
});

// Delete collection
vectorRoutes.delete('/collections/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const vectorService = createVectorService();
    await vectorService.deleteCollection(name);
    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete collection error:', error);
    return c.json(
      { success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete collection' } },
      500
    );
  }
});

export default vectorRoutes;
