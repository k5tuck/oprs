/**
 * Papers API Routes
 * Search external sources, fetch papers, manage PDF storage
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema, createVectorService, createKnowledgeGraphService } from '@oprs/database';
import { eq, and, ilike, sql } from 'drizzle-orm';
import { JWT_SECRET } from '../config';
import paperFetcher, {
  searchArxiv,
  searchPubmed,
  searchCrossref,
  searchAllSources,
  fetchByDoi,
  fetchByArxivId,
  saveFetchedPaper,
  type FetchedPaper,
} from '../services/paper-fetcher';
import { downloadAndStorePdf, getPdfUrl, deletePdf } from '../services/pdf-storage';

export const papersRoutes = new Hono();

// Auth helper
async function getUserId(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) return null;
  try {
    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    return payload.sub as string;
  } catch {
    return null;
  }
}

// Search schemas
const SearchSchema = z.object({
  query: z.string().min(1),
  sources: z.array(z.enum(['arxiv', 'pubmed', 'crossref'])).optional(),
  maxResults: z.number().min(1).max(100).optional(),
  sortBy: z.enum(['relevance', 'date']).optional(),
});

const ImportSchema = z.object({
  projectId: z.string().uuid(),
  papers: z.array(z.object({
    title: z.string(),
    authors: z.array(z.string()),
    abstract: z.string(),
    source: z.enum(['arxiv', 'pubmed', 'doi', 'crossref']),
    url: z.string(),
    pdfUrl: z.string().optional(),
    arxivId: z.string().optional(),
    doi: z.string().optional(),
    pubmedId: z.string().optional(),
    publishedDate: z.string().optional(),
    journal: z.string().optional(),
    categories: z.array(z.string()).optional(),
  })),
  downloadPdfs: z.boolean().optional(),
});

// Search external sources
papersRoutes.post('/search', async (c) => {
  try {
    const body = await c.req.json();
    const validation = SearchSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid search parameters', details: validation.error.issues },
      }, 400);
    }

    const { query, sources, maxResults = 20, sortBy = 'relevance' } = validation.data;
    const searchSources = sources || ['arxiv', 'pubmed', 'crossref'];

    const results: { arxiv: FetchedPaper[]; pubmed: FetchedPaper[]; crossref: FetchedPaper[] } = {
      arxiv: [],
      pubmed: [],
      crossref: [],
    };

    const perSource = Math.ceil(maxResults / searchSources.length);
    const options = { maxResults: perSource, sortBy };

    // Search requested sources in parallel
    const searches = [];
    if (searchSources.includes('arxiv')) {
      searches.push(searchArxiv(query, options).then(r => { results.arxiv = r; }));
    }
    if (searchSources.includes('pubmed')) {
      searches.push(searchPubmed(query, options).then(r => { results.pubmed = r; }));
    }
    if (searchSources.includes('crossref')) {
      searches.push(searchCrossref(query, options).then(r => { results.crossref = r; }));
    }

    await Promise.all(searches);

    // Combine and deduplicate by DOI
    const seen = new Set<string>();
    const combined: FetchedPaper[] = [];

    for (const source of ['arxiv', 'pubmed', 'crossref'] as const) {
      for (const paper of results[source]) {
        const key = paper.doi || paper.arxivId || paper.title.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(paper);
        }
      }
    }

    return c.json({
      success: true,
      data: {
        results: combined,
        counts: {
          arxiv: results.arxiv.length,
          pubmed: results.pubmed.length,
          crossref: results.crossref.length,
          total: combined.length,
        },
      },
    });
  } catch (error) {
    console.error('Search error:', error);
    return c.json({
      success: false,
      error: { code: 'SEARCH_FAILED', message: 'Failed to search papers' },
    }, 500);
  }
});

// Search arXiv specifically
papersRoutes.get('/search/arxiv', async (c) => {
  const query = c.req.query('q');
  const maxResults = parseInt(c.req.query('max') || '20');

  if (!query) {
    return c.json({ success: false, error: { code: 'MISSING_QUERY', message: 'Query required' } }, 400);
  }

  const results = await searchArxiv(query, { maxResults });
  return c.json({ success: true, data: results });
});

// Search PubMed specifically
papersRoutes.get('/search/pubmed', async (c) => {
  const query = c.req.query('q');
  const maxResults = parseInt(c.req.query('max') || '20');

  if (!query) {
    return c.json({ success: false, error: { code: 'MISSING_QUERY', message: 'Query required' } }, 400);
  }

  const results = await searchPubmed(query, { maxResults });
  return c.json({ success: true, data: results });
});

// Search CrossRef specifically
papersRoutes.get('/search/crossref', async (c) => {
  const query = c.req.query('q');
  const maxResults = parseInt(c.req.query('max') || '20');

  if (!query) {
    return c.json({ success: false, error: { code: 'MISSING_QUERY', message: 'Query required' } }, 400);
  }

  const results = await searchCrossref(query, { maxResults });
  return c.json({ success: true, data: results });
});

// Lookup by DOI
papersRoutes.get('/lookup/doi/:doi', async (c) => {
  const doi = c.req.param('doi');

  if (!doi) {
    return c.json({ success: false, error: { code: 'MISSING_DOI', message: 'DOI required' } }, 400);
  }

  const paper = await fetchByDoi(decodeURIComponent(doi));

  if (!paper) {
    return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
  }

  return c.json({ success: true, data: paper });
});

// Lookup by arXiv ID
papersRoutes.get('/lookup/arxiv/:id', async (c) => {
  const arxivId = c.req.param('id');

  if (!arxivId) {
    return c.json({ success: false, error: { code: 'MISSING_ID', message: 'arXiv ID required' } }, 400);
  }

  const paper = await fetchByArxivId(decodeURIComponent(arxivId));

  if (!paper) {
    return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
  }

  return c.json({ success: true, data: paper });
});

// Import papers to a project
papersRoutes.post('/import', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const body = await c.req.json();
    const validation = ImportSchema.safeParse(body);

    if (!validation.success) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid import data', details: validation.error.issues },
      }, 400);
    }

    const { projectId, papers, downloadPdfs = true } = validation.data;

    // Verify project exists and belongs to user
    const project = await db
      .select()
      .from(schema.projects)
      .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
      .limit(1);

    if (project.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } }, 404);
    }

    const imported: { id: string; title: string; pdfStored: boolean; alreadyExists: boolean }[] = [];
    const failed: { title: string; error: string }[] = [];

    // Process each paper
    for (const paper of papers) {
      try {
        // Save to database
        const { id, alreadyExists } = await saveFetchedPaper(paper as FetchedPaper, projectId);

        let pdfStored = false;

        // Download PDF if requested and URL available
        if (downloadPdfs && paper.pdfUrl && !alreadyExists) {
          try {
            await downloadAndStorePdf(paper.pdfUrl, id, paper.title);
            pdfStored = true;

            // Update paper record with PDF info
            await db
              .update(schema.papers)
              .set({ pdfPath: `papers/${id}.pdf` })
              .where(eq(schema.papers.id, id));
          } catch (pdfError) {
            console.warn(`Failed to download PDF for ${paper.title}:`, pdfError);
          }
        }

        // Index in vector database
        if (!alreadyExists) {
          try {
            const vectorService = createVectorService();
            await vectorService.ingest({
              content: `${paper.title}\n\n${paper.abstract}`,
              collection: 'papers',
              metadata: {
                paper_id: id,
                project_id: projectId,
                title: paper.title,
                authors: paper.authors,
                source: paper.source,
              },
            });
          } catch (vectorError) {
            console.warn(`Failed to index paper ${paper.title}:`, vectorError);
          }

          // Add to knowledge graph
          try {
            const kgService = createKnowledgeGraphService();
            await kgService.ingestPaper({
              id,
              title: paper.title,
              authors: paper.authors,
              abstract: paper.abstract,
              source: paper.source,
              url: paper.url,
              arxivId: paper.arxivId,
              doi: paper.doi,
              projectId,
            });
            await kgService.close();
          } catch (kgError) {
            console.warn(`Failed to add paper to knowledge graph:`, kgError);
          }
        }

        imported.push({ id, title: paper.title, pdfStored, alreadyExists });
      } catch (error) {
        failed.push({ title: paper.title, error: error instanceof Error ? error.message : 'Unknown error' });
      }
    }

    return c.json({
      success: true,
      data: {
        imported,
        failed,
        summary: {
          total: papers.length,
          imported: imported.length,
          alreadyExisted: imported.filter(p => p.alreadyExists).length,
          pdfsStored: imported.filter(p => p.pdfStored).length,
          failed: failed.length,
        },
      },
    });
  } catch (error) {
    console.error('Import error:', error);
    return c.json({
      success: false,
      error: { code: 'IMPORT_FAILED', message: 'Failed to import papers' },
    }, 500);
  }
});

// Get PDF URL for a paper
papersRoutes.get('/:id/pdf', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const paper = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (paper.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
    }

    const pdfPath = paper[0].pdfPath;

    if (!pdfPath) {
      // Return external URL if no local PDF
      return c.json({
        success: true,
        data: {
          type: 'external',
          url: paper[0].url,
          pdfUrl: paper[0].arxivId ? `https://arxiv.org/pdf/${paper[0].arxivId}.pdf` : null,
        },
      });
    }

    // Get presigned URL from MinIO
    const presignedUrl = await getPdfUrl(paperId);

    return c.json({
      success: true,
      data: {
        type: 'local',
        url: presignedUrl,
      },
    });
  } catch (error) {
    console.error('Get PDF error:', error);
    return c.json({
      success: false,
      error: { code: 'PDF_ERROR', message: 'Failed to get PDF' },
    }, 500);
  }
});

// Download PDF for existing paper
papersRoutes.post('/:id/download-pdf', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const paper = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (paper.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
    }

    if (paper[0].pdfPath) {
      return c.json({
        success: true,
        data: { message: 'PDF already stored', alreadyStored: true },
      });
    }

    // Determine PDF URL
    let pdfUrl: string | null = null;

    if (paper[0].arxivId) {
      pdfUrl = `https://arxiv.org/pdf/${paper[0].arxivId}.pdf`;
    } else if (paper[0].doi) {
      // Try to get PDF from Unpaywall (free legal PDFs)
      try {
        const unpaywall = await fetch(`https://api.unpaywall.org/v2/${paper[0].doi}?email=research@oprs.io`);
        if (unpaywall.ok) {
          const data = await unpaywall.json() as { best_oa_location?: { url_for_pdf?: string } };
          pdfUrl = data.best_oa_location?.url_for_pdf || null;
        }
      } catch {
        // Ignore Unpaywall errors
      }
    }

    if (!pdfUrl) {
      return c.json({
        success: false,
        error: { code: 'NO_PDF', message: 'No PDF URL available for this paper' },
      }, 404);
    }

    // Download and store
    await downloadAndStorePdf(pdfUrl, paperId, paper[0].title);

    // Update database
    await db
      .update(schema.papers)
      .set({ pdfPath: `papers/${paperId}.pdf` })
      .where(eq(schema.papers.id, paperId));

    return c.json({
      success: true,
      data: { message: 'PDF downloaded and stored', pdfPath: `papers/${paperId}.pdf` },
    });
  } catch (error) {
    console.error('Download PDF error:', error);
    return c.json({
      success: false,
      error: { code: 'DOWNLOAD_FAILED', message: 'Failed to download PDF' },
    }, 500);
  }
});

// Delete paper (including PDF)
papersRoutes.delete('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const paper = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (paper.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
    }

    // Delete PDF from MinIO if exists
    if (paper[0].pdfPath) {
      try {
        await deletePdf(paperId);
      } catch (pdfError) {
        console.warn('Failed to delete PDF:', pdfError);
      }
    }

    // Delete from database
    await db.delete(schema.papers).where(eq(schema.papers.id, paperId));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete paper error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete paper' },
    }, 500);
  }
});

export default papersRoutes;
