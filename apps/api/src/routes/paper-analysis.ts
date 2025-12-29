import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema, createVectorService, cosineSimilarity } from '@oprs/database';
import { eq, desc, and, inArray, sql } from 'drizzle-orm';
import { JWT_SECRET } from '../config';

export const paperAnalysisRoutes = new Hono();
const vectorService = createVectorService();

// AI providers - supports Anthropic, Ollama, or OpenAI-compatible local LLMs
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';
const USE_LOCAL_LLM = process.env.USE_LOCAL_LLM === 'true';

// Type for Anthropic API response
interface AnthropicResponse {
  content: Array<{ text: string }>;
}

// Type for Ollama API response
interface OllamaResponse {
  message: { content: string };
}

// Unified AI call function supporting both Anthropic and Ollama
async function callAI(prompt: string, maxTokens = 1024): Promise<string | null> {
  // Try Ollama first if configured
  if (USE_LOCAL_LLM || !ANTHROPIC_API_KEY) {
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
        const data = await response.json() as OllamaResponse;
        return data.message?.content || null;
      }
    } catch (error) {
      console.warn('Ollama request failed, falling back to Anthropic:', error);
    }
  }

  // Fallback to Anthropic
  if (ANTHROPIC_API_KEY) {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (response.ok) {
        const data = await response.json() as AnthropicResponse;
        return data.content[0]?.text || null;
      }
    } catch (error) {
      console.warn('Anthropic request failed:', error);
    }
  }

  return null;
}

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

// ============================================================================
// PAPER COMPARISON
// ============================================================================

interface ComparisonResult {
  paper1: { id: string; title: string };
  paper2: { id: string; title: string };
  semanticSimilarity: number;
  sharedConcepts: string[];
  uniqueToPaper1: string[];
  uniqueToPaper2: string[];
  methodologicalDifferences: string[];
  potentialContradictions: string[];
  complementaryAspects: string[];
  aiAnalysis?: {
    summary: string;
    keyDifferences: string[];
    keySimilarities: string[];
    researchGaps: string[];
    synthesisOpportunities: string[];
  };
}

// Compare two papers
paperAnalysisRoutes.post('/compare', async (c) => {
  const body = await c.req.json();
  const { paperId1, paperId2, includeAiAnalysis = true } = body;

  if (!paperId1 || !paperId2) {
    return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Both paper IDs required' } }, 400);
  }

  try {
    // Get both papers
    const papers = await db.select().from(schema.papers)
      .where(inArray(schema.papers.id, [paperId1, paperId2]));

    if (papers.length !== 2) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'One or both papers not found' } }, 404);
    }

    const paper1 = papers.find(p => p.id === paperId1)!;
    const paper2 = papers.find(p => p.id === paperId2)!;

    // Calculate semantic similarity
    const text1 = `${paper1.title} ${paper1.abstract || ''}`;
    const text2 = `${paper2.title} ${paper2.abstract || ''}`;
    const semanticSimilarity = await vectorService.calculateTextSimilarity(text1, text2);

    // Extract concepts from both papers
    const concepts1 = extractConcepts(text1);
    const concepts2 = extractConcepts(text2);

    const sharedConcepts = concepts1.filter(c => concepts2.includes(c));
    const uniqueToPaper1 = concepts1.filter(c => !concepts2.includes(c));
    const uniqueToPaper2 = concepts2.filter(c => !concepts1.includes(c));

    // Detect potential contradictions and methodological differences
    const methodologicalDifferences = detectMethodologicalDifferences(paper1, paper2);
    const potentialContradictions = detectContradictions(paper1, paper2);
    const complementaryAspects = detectComplementaryAspects(paper1, paper2, sharedConcepts);

    const result: ComparisonResult = {
      paper1: { id: paper1.id, title: paper1.title },
      paper2: { id: paper2.id, title: paper2.title },
      semanticSimilarity,
      sharedConcepts,
      uniqueToPaper1,
      uniqueToPaper2,
      methodologicalDifferences,
      potentialContradictions,
      complementaryAspects,
    };

    // AI-powered deep analysis (works with Ollama or Anthropic)
    if (includeAiAnalysis) {
      const aiAnalysis = await performAiComparison(paper1, paper2);
      if (aiAnalysis) {
        result.aiAnalysis = aiAnalysis;
      }
    }

    // Store the comparison result
    await db.insert(schema.paperSimilarities).values({
      paperId1: paper1.id,
      paperId2: paper2.id,
      similarityScore: semanticSimilarity,
      similarityType: 'semantic',
      commonConcepts: sharedConcepts,
      differences: [...methodologicalDifferences, ...potentialContradictions],
    }).onConflictDoNothing();

    return c.json({ success: true, data: result });
  } catch (error) {
    console.error('Paper comparison error:', error);
    return c.json({ success: false, error: { code: 'COMPARISON_FAILED', message: 'Failed to compare papers' } }, 500);
  }
});

// Compare paper to all papers in a project
paperAnalysisRoutes.get('/compare/:paperId/to-project/:projectId', async (c) => {
  const paperId = c.req.param('paperId');
  const projectId = c.req.param('projectId');
  const limit = parseInt(c.req.query('limit') ?? '10');

  try {
    // Get the source paper
    const sourcePapers = await db.select().from(schema.papers)
      .where(eq(schema.papers.id, paperId)).limit(1);

    if (sourcePapers.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
    }

    const sourcePaper = sourcePapers[0];
    const sourceText = `${sourcePaper.title} ${sourcePaper.abstract || ''}`;

    // Get all papers in project
    const projectPapers = await db.select().from(schema.papers)
      .where(and(
        eq(schema.papers.projectId, projectId),
        sql`${schema.papers.id} != ${paperId}`
      ));

    // Calculate similarities
    const comparisons = await Promise.all(projectPapers.map(async (paper) => {
      const paperText = `${paper.title} ${paper.abstract || ''}`;
      const similarity = await vectorService.calculateTextSimilarity(sourceText, paperText);
      return {
        paper: { id: paper.id, title: paper.title },
        similarity,
      };
    }));

    // Sort by similarity
    comparisons.sort((a, b) => b.similarity - a.similarity);

    return c.json({
      success: true,
      data: {
        sourcePaper: { id: sourcePaper.id, title: sourcePaper.title },
        comparisons: comparisons.slice(0, limit),
      },
    });
  } catch (error) {
    console.error('Paper comparison to project error:', error);
    return c.json({ success: false, error: { code: 'COMPARISON_FAILED', message: 'Failed to compare papers' } }, 500);
  }
});

// ============================================================================
// PAPER CLUSTERING
// ============================================================================

interface ClusterResult {
  clusterId: number;
  papers: { id: string; title: string }[];
  topConcepts: string[];
  cohesion: number;
}

// Cluster papers in a project
paperAnalysisRoutes.post('/cluster/:projectId', async (c) => {
  const projectId = c.req.param('projectId');
  const body = await c.req.json();
  const { numClusters = 5, algorithm = 'kmeans' } = body;

  try {
    // Get all papers in project
    const papers = await db.select().from(schema.papers)
      .where(eq(schema.papers.projectId, projectId));

    if (papers.length < numClusters) {
      return c.json({
        success: false,
        error: { code: 'INSUFFICIENT_DATA', message: `Need at least ${numClusters} papers for clustering` }
      }, 400);
    }

    // Get embeddings for all papers
    const texts = papers.map(p => `${p.title} ${p.abstract || ''}`);
    const embeddings = await vectorService.embedBatch(texts);

    // Perform clustering
    let assignments: number[];

    if (algorithm === 'kmeans') {
      assignments = kMeansClustering(embeddings, numClusters);
    } else {
      // Default to hierarchical agglomerative clustering
      assignments = hierarchicalClustering(embeddings, numClusters);
    }

    // Group papers by cluster
    const clusters: Map<number, typeof papers> = new Map();
    papers.forEach((paper, i) => {
      const clusterId = assignments[i];
      if (!clusters.has(clusterId)) {
        clusters.set(clusterId, []);
      }
      clusters.get(clusterId)!.push(paper);
    });

    // Calculate cluster statistics
    const results: ClusterResult[] = [];
    for (const [clusterId, clusterPapers] of clusters) {
      // Extract top concepts for cluster
      const allText = clusterPapers.map(p => `${p.title} ${p.abstract || ''}`).join(' ');
      const concepts = extractConcepts(allText);
      const conceptCounts = new Map<string, number>();
      concepts.forEach(c => conceptCounts.set(c, (conceptCounts.get(c) || 0) + 1));
      const topConcepts = Array.from(conceptCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([c]) => c);

      // Calculate cluster cohesion (average pairwise similarity)
      const clusterEmbeddings = clusterPapers.map((_, i) => {
        const paperIdx = papers.findIndex(p => p.id === clusterPapers[i].id);
        return embeddings[paperIdx];
      });

      let cohesion = 1;
      if (clusterEmbeddings.length > 1) {
        let totalSim = 0;
        let count = 0;
        for (let i = 0; i < clusterEmbeddings.length; i++) {
          for (let j = i + 1; j < clusterEmbeddings.length; j++) {
            totalSim += cosineSimilarity(clusterEmbeddings[i], clusterEmbeddings[j]);
            count++;
          }
        }
        cohesion = count > 0 ? totalSim / count : 1;
      }

      results.push({
        clusterId,
        papers: clusterPapers.map(p => ({ id: p.id, title: p.title })),
        topConcepts,
        cohesion,
      });
    }

    // Sort by cohesion
    results.sort((a, b) => b.cohesion - a.cohesion);

    return c.json({
      success: true,
      data: {
        projectId,
        numClusters: results.length,
        algorithm,
        clusters: results,
      },
    });
  } catch (error) {
    console.error('Paper clustering error:', error);
    return c.json({ success: false, error: { code: 'CLUSTERING_FAILED', message: 'Failed to cluster papers' } }, 500);
  }
});

// ============================================================================
// SIMILARITY SEARCH
// ============================================================================

// Find similar papers to a given paper
paperAnalysisRoutes.get('/similar/:paperId', async (c) => {
  const paperId = c.req.param('paperId');
  const limit = parseInt(c.req.query('limit') ?? '10');
  const projectOnly = c.req.query('projectOnly') === 'true';

  try {
    // Get the source paper
    const sourcePapers = await db.select().from(schema.papers)
      .where(eq(schema.papers.id, paperId)).limit(1);

    if (sourcePapers.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Paper not found' } }, 404);
    }

    const sourcePaper = sourcePapers[0];

    // Search using vector similarity
    const sourceText = `${sourcePaper.title} ${sourcePaper.abstract || ''}`;
    const results = await vectorService.search(sourceText, 'papers', limit + 1);

    // Filter out the source paper and optionally filter by project
    let similarPapers = results.filter(r => {
      if (r.metadata?.paperId === paperId) return false;
      if (projectOnly && r.metadata?.projectId !== sourcePaper.projectId) return false;
      return true;
    }).slice(0, limit);

    // Get full paper details
    const paperIds = similarPapers.map(r => r.metadata?.paperId as string).filter(Boolean);
    const fullPapers = paperIds.length > 0
      ? await db.select().from(schema.papers).where(inArray(schema.papers.id, paperIds))
      : [];

    const papersMap = new Map(fullPapers.map(p => [p.id, p]));

    const enrichedResults = similarPapers.map(r => {
      const paper = papersMap.get(r.metadata?.paperId as string);
      return {
        id: r.metadata?.paperId,
        title: paper?.title || r.metadata?.title || 'Unknown',
        authors: paper?.authors || [],
        similarity: r.score,
        sharedConcepts: extractSharedConcepts(sourceText, r.content),
      };
    });

    return c.json({
      success: true,
      data: {
        sourcePaper: { id: sourcePaper.id, title: sourcePaper.title },
        similarPapers: enrichedResults,
      },
    });
  } catch (error) {
    console.error('Similar papers error:', error);
    return c.json({ success: false, error: { code: 'SEARCH_FAILED', message: 'Failed to find similar papers' } }, 500);
  }
});

// Semantic search across all papers
paperAnalysisRoutes.get('/search', async (c) => {
  const query = c.req.query('q');
  const projectId = c.req.query('projectId');
  const limit = parseInt(c.req.query('limit') ?? '20');

  if (!query) {
    return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Query required' } }, 400);
  }

  try {
    const results = await vectorService.search(query, 'papers', limit * 2);

    // Filter by project if specified
    let filteredResults = projectId
      ? results.filter(r => r.metadata?.projectId === projectId)
      : results;

    filteredResults = filteredResults.slice(0, limit);

    // Get full paper details
    const paperIds = filteredResults.map(r => r.metadata?.paperId as string).filter(Boolean);
    const fullPapers = paperIds.length > 0
      ? await db.select().from(schema.papers).where(inArray(schema.papers.id, paperIds))
      : [];

    const papersMap = new Map(fullPapers.map(p => [p.id, p]));

    const searchResults = filteredResults.map(r => {
      const paper = papersMap.get(r.metadata?.paperId as string);
      return {
        id: r.metadata?.paperId || r.id,
        title: paper?.title || r.metadata?.title || 'Unknown',
        authors: paper?.authors || [],
        abstract: paper?.abstract || '',
        source: paper?.source || r.metadata?.source,
        relevanceScore: r.score,
        matchedConcepts: extractConcepts(query).filter(c =>
          r.content.toLowerCase().includes(c.toLowerCase())
        ),
      };
    });

    return c.json({
      success: true,
      data: {
        query,
        totalResults: searchResults.length,
        papers: searchResults,
      },
    });
  } catch (error) {
    console.error('Semantic search error:', error);
    return c.json({ success: false, error: { code: 'SEARCH_FAILED', message: 'Failed to search papers' } }, 500);
  }
});

// ============================================================================
// AUTOMATIC INSIGHT GENERATION
// ============================================================================

interface GeneratedInsight {
  type: 'contradiction' | 'hypothesis' | 'research_gap' | 'synthesis';
  title: string;
  description: string;
  confidence: number;
  relatedPapers: { id: string; title: string }[];
  suggestedActions: string[];
}

// Generate insights from a collection of papers
paperAnalysisRoutes.post('/generate-insights/:projectId', async (c) => {
  const projectId = c.req.param('projectId');
  const userId = await getUserId(c.req.header('Authorization'));
  const body = await c.req.json();
  const { autoSave = false, focusAreas = [] } = body;

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  // Check if any AI provider is available
  let aiAvailable = false;
  if (USE_LOCAL_LLM || !ANTHROPIC_API_KEY) {
    try {
      const ollamaCheck = await fetch(`${OLLAMA_URL}/api/tags`, { method: 'GET' });
      aiAvailable = ollamaCheck.ok;
    } catch {
      aiAvailable = false;
    }
  }
  if (!aiAvailable && !ANTHROPIC_API_KEY) {
    return c.json({
      success: false,
      error: { code: 'CONFIG_ERROR', message: 'AI analysis not configured. Either set up Ollama locally or set ANTHROPIC_API_KEY.' }
    }, 500);
  }

  try {
    // Get all papers in project
    const papers = await db.select().from(schema.papers)
      .where(eq(schema.papers.projectId, projectId));

    if (papers.length < 2) {
      return c.json({
        success: false,
        error: { code: 'INSUFFICIENT_DATA', message: 'Need at least 2 papers for insight generation' }
      }, 400);
    }

    // Generate insights using AI
    const insights = await generateInsightsFromPapers(papers, focusAreas);

    // Optionally save insights to database
    if (autoSave && insights.length > 0) {
      for (const insight of insights) {
        if (insight.type === 'contradiction') {
          await db.insert(schema.contradictions).values({
            title: insight.title,
            description: insight.description,
            severity: insight.confidence > 0.8 ? 'high' : insight.confidence > 0.5 ? 'medium' : 'low',
            type: 'theoretical',
            status: 'open',
            sources: insight.relatedPapers,
            potentialResolutions: insight.suggestedActions,
            relatedConcepts: [],
            projectId,
          });
        } else if (insight.type === 'hypothesis') {
          await db.insert(schema.ontologicalCandidates).values({
            name: insight.title,
            description: insight.description,
            category: 'process',
            status: 'proposed',
            confidence: insight.confidence,
            evidence: insight.relatedPapers,
            implications: insight.suggestedActions,
            experimentalTests: [],
            proposedBy: 'AI Analysis',
            projectId,
          });
        } else if (insight.type === 'research_gap') {
          await db.insert(schema.researchUnknowns).values({
            question: insight.title,
            context: insight.description,
            level: insight.confidence > 0.7 ? 'fundamental' : 'derived',
            status: 'open',
            relatedConcepts: insight.relatedPapers.map(p => p.title),
            potentialApproaches: insight.suggestedActions,
            projectId,
          });
        }
      }
    }

    return c.json({
      success: true,
      data: {
        projectId,
        papersAnalyzed: papers.length,
        insights,
        saved: autoSave,
      },
    });
  } catch (error) {
    console.error('Insight generation error:', error);
    return c.json({ success: false, error: { code: 'GENERATION_FAILED', message: 'Failed to generate insights' } }, 500);
  }
});

// Detect contradictions between papers
paperAnalysisRoutes.post('/detect-contradictions/:projectId', async (c) => {
  const projectId = c.req.param('projectId');
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  try {
    const papers = await db.select().from(schema.papers)
      .where(eq(schema.papers.projectId, projectId));

    if (papers.length < 2) {
      return c.json({ success: true, data: { contradictions: [] } });
    }

    const contradictions: {
      paper1: { id: string; title: string };
      paper2: { id: string; title: string };
      description: string;
      severity: 'high' | 'medium' | 'low';
      type: string;
    }[] = [];

    // Compare pairs of papers for contradictions
    for (let i = 0; i < papers.length; i++) {
      for (let j = i + 1; j < papers.length; j++) {
        const paper1 = papers[i];
        const paper2 = papers[j];

        // Use AI to detect contradictions if available
        if (ANTHROPIC_API_KEY) {
          const detected = await detectContradictionsAI(paper1, paper2);
          if (detected) {
            contradictions.push({
              paper1: { id: paper1.id, title: paper1.title },
              paper2: { id: paper2.id, title: paper2.title },
              ...detected,
            });
          }
        } else {
          // Fallback to heuristic detection
          const heuristicContradictions = detectContradictions(paper1, paper2);
          if (heuristicContradictions.length > 0) {
            contradictions.push({
              paper1: { id: paper1.id, title: paper1.title },
              paper2: { id: paper2.id, title: paper2.title },
              description: heuristicContradictions.join('; '),
              severity: 'medium',
              type: 'theoretical',
            });
          }
        }
      }
    }

    return c.json({
      success: true,
      data: {
        projectId,
        papersAnalyzed: papers.length,
        contradictions,
      },
    });
  } catch (error) {
    console.error('Contradiction detection error:', error);
    return c.json({ success: false, error: { code: 'DETECTION_FAILED', message: 'Failed to detect contradictions' } }, 500);
  }
});

// ============================================================================
// STORED SIMILARITIES
// ============================================================================

// Get stored similarities for a paper
paperAnalysisRoutes.get('/similarities/:paperId', async (c) => {
  const paperId = c.req.param('paperId');

  try {
    const similarities = await db.select().from(schema.paperSimilarities)
      .where(sql`${schema.paperSimilarities.paperId1} = ${paperId} OR ${schema.paperSimilarities.paperId2} = ${paperId}`)
      .orderBy(desc(schema.paperSimilarities.similarityScore))
      .limit(20);

    // Get paper details
    const relatedPaperIds = similarities.flatMap(s => [s.paperId1, s.paperId2]).filter(id => id !== paperId);
    const relatedPapers = relatedPaperIds.length > 0
      ? await db.select().from(schema.papers).where(inArray(schema.papers.id, relatedPaperIds))
      : [];

    const papersMap = new Map(relatedPapers.map(p => [p.id, p]));

    const results = similarities.map(s => {
      const otherPaperId = s.paperId1 === paperId ? s.paperId2 : s.paperId1;
      const otherPaper = papersMap.get(otherPaperId);
      return {
        paperId: otherPaperId,
        title: otherPaper?.title || 'Unknown',
        similarityScore: s.similarityScore,
        similarityType: s.similarityType,
        commonConcepts: s.commonConcepts,
        differences: s.differences,
        createdAt: s.createdAt.toISOString(),
      };
    });

    return c.json({ success: true, data: results });
  } catch (error) {
    console.error('Get similarities error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch similarities' } }, 500);
  }
});

// Calculate and store all pairwise similarities for a project
paperAnalysisRoutes.post('/calculate-all-similarities/:projectId', async (c) => {
  const projectId = c.req.param('projectId');

  try {
    const papers = await db.select().from(schema.papers)
      .where(eq(schema.papers.projectId, projectId));

    if (papers.length < 2) {
      return c.json({ success: true, data: { calculated: 0 } });
    }

    // Get embeddings for all papers
    const texts = papers.map(p => `${p.title} ${p.abstract || ''}`);
    const embeddings = await vectorService.embedBatch(texts);

    let calculated = 0;

    // Calculate pairwise similarities
    for (let i = 0; i < papers.length; i++) {
      for (let j = i + 1; j < papers.length; j++) {
        const similarity = cosineSimilarity(embeddings[i], embeddings[j]);

        // Extract shared concepts
        const concepts1 = extractConcepts(texts[i]);
        const concepts2 = extractConcepts(texts[j]);
        const sharedConcepts = concepts1.filter(c => concepts2.includes(c));

        // Store similarity
        await db.insert(schema.paperSimilarities).values({
          paperId1: papers[i].id,
          paperId2: papers[j].id,
          similarityScore: similarity,
          similarityType: 'semantic',
          commonConcepts: sharedConcepts,
          differences: [],
        }).onConflictDoNothing();

        calculated++;
      }
    }

    return c.json({
      success: true,
      data: {
        projectId,
        papersProcessed: papers.length,
        similaritiesCalculated: calculated,
      },
    });
  } catch (error) {
    console.error('Calculate similarities error:', error);
    return c.json({ success: false, error: { code: 'CALCULATION_FAILED', message: 'Failed to calculate similarities' } }, 500);
  }
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Physics-specific concept extraction
function extractConcepts(text: string): string[] {
  const physicsTerms = [
    'casimir effect', 'quantum field theory', 'vacuum fluctuations', 'electromagnetic',
    'fdtd', 'finite difference time domain', 'drude model', 'lorentz', 'maxwell equations',
    'permittivity', 'permeability', 'dielectric', 'conductivity', 'plasma frequency',
    'quantum electrodynamics', 'qed', 'lifshitz theory', 'van der waals', 'retardation',
    'zero-point energy', 'photon', 'phonon', 'plasmon', 'polariton',
    'scattering', 'absorption', 'reflection', 'transmission', 'dispersion',
    'near-field', 'far-field', 'evanescent', 'propagating', 'waveguide',
    'resonance', 'eigenmode', 'boundary condition', 'pec', 'pmc',
    'metamaterial', 'photonic crystal', 'nanostructure', 'thin film',
    'temperature', 'thermal', 'finite temperature', 'matsubara',
  ];

  const lowerText = text.toLowerCase();
  return physicsTerms.filter(term => lowerText.includes(term));
}

function extractSharedConcepts(text1: string, text2: string): string[] {
  const concepts1 = extractConcepts(text1);
  const concepts2 = extractConcepts(text2);
  return concepts1.filter(c => concepts2.includes(c));
}

function detectMethodologicalDifferences(paper1: schema.Paper, paper2: schema.Paper): string[] {
  const differences: string[] = [];
  const text1 = `${paper1.title} ${paper1.abstract || ''}`.toLowerCase();
  const text2 = `${paper2.title} ${paper2.abstract || ''}`.toLowerCase();

  const methods = [
    { term: 'numerical', opposite: 'analytical' },
    { term: 'experimental', opposite: 'theoretical' },
    { term: 'finite element', opposite: 'boundary element' },
    { term: 'classical', opposite: 'quantum' },
    { term: 'static', opposite: 'dynamic' },
    { term: 'local', opposite: 'nonlocal' },
  ];

  for (const { term, opposite } of methods) {
    if ((text1.includes(term) && text2.includes(opposite)) ||
        (text1.includes(opposite) && text2.includes(term))) {
      differences.push(`${term} vs ${opposite} approach`);
    }
  }

  return differences;
}

function detectContradictions(paper1: schema.Paper, paper2: schema.Paper): string[] {
  const contradictions: string[] = [];
  const text1 = `${paper1.title} ${paper1.abstract || ''}`.toLowerCase();
  const text2 = `${paper2.title} ${paper2.abstract || ''}`.toLowerCase();

  // Check for contradictory claims
  const contradictoryPairs = [
    { claim: 'repulsive casimir', opposite: 'attractive casimir' },
    { claim: 'enhancement', opposite: 'suppression' },
    { claim: 'increases', opposite: 'decreases' },
    { claim: 'larger', opposite: 'smaller' },
    { claim: 'positive', opposite: 'negative' },
  ];

  for (const { claim, opposite } of contradictoryPairs) {
    if ((text1.includes(claim) && text2.includes(opposite)) ||
        (text1.includes(opposite) && text2.includes(claim))) {
      contradictions.push(`Contradictory findings: ${claim} vs ${opposite}`);
    }
  }

  return contradictions;
}

function detectComplementaryAspects(
  paper1: schema.Paper,
  paper2: schema.Paper,
  sharedConcepts: string[]
): string[] {
  const aspects: string[] = [];
  const text1 = `${paper1.title} ${paper1.abstract || ''}`.toLowerCase();
  const text2 = `${paper2.title} ${paper2.abstract || ''}`.toLowerCase();

  // Papers with shared concepts but different approaches are complementary
  if (sharedConcepts.length > 0) {
    const approach1 = text1.includes('experimental') ? 'experimental' :
                      text1.includes('numerical') ? 'numerical' :
                      text1.includes('analytical') ? 'analytical' : null;
    const approach2 = text2.includes('experimental') ? 'experimental' :
                      text2.includes('numerical') ? 'numerical' :
                      text2.includes('analytical') ? 'analytical' : null;

    if (approach1 && approach2 && approach1 !== approach2) {
      aspects.push(`Complementary ${approach1} and ${approach2} approaches to ${sharedConcepts[0]}`);
    }
  }

  return aspects;
}

// K-means clustering
function kMeansClustering(vectors: number[][], k: number): number[] {
  const n = vectors.length;
  if (n <= k) return vectors.map((_, i) => i);

  const dim = vectors[0].length;

  // Initialize centroids using k-means++
  const centroids: number[][] = [];
  const usedIndices = new Set<number>();

  const firstIdx = Math.floor(Math.random() * n);
  centroids.push([...vectors[firstIdx]]);
  usedIndices.add(firstIdx);

  for (let c = 1; c < k; c++) {
    const distances = vectors.map((v, i) => {
      if (usedIndices.has(i)) return 0;
      let minDist = Infinity;
      for (const centroid of centroids) {
        let dist = 0;
        for (let d = 0; d < dim; d++) {
          dist += (v[d] - centroid[d]) ** 2;
        }
        if (dist < minDist) minDist = dist;
      }
      return minDist;
    });

    const totalDist = distances.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalDist;
    let selectedIdx = 0;

    for (let i = 0; i < n; i++) {
      random -= distances[i];
      if (random <= 0) {
        selectedIdx = i;
        break;
      }
    }

    centroids.push([...vectors[selectedIdx]]);
    usedIndices.add(selectedIdx);
  }

  // Main k-means loop
  let assignments = new Array(n).fill(0);

  for (let iter = 0; iter < 100; iter++) {
    const newAssignments = vectors.map(v => {
      let minDist = Infinity;
      let minIdx = 0;
      for (let c = 0; c < k; c++) {
        let dist = 0;
        for (let d = 0; d < dim; d++) {
          dist += (v[d] - centroids[c][d]) ** 2;
        }
        if (dist < minDist) {
          minDist = dist;
          minIdx = c;
        }
      }
      return minIdx;
    });

    let changed = false;
    for (let i = 0; i < n; i++) {
      if (newAssignments[i] !== assignments[i]) {
        changed = true;
        break;
      }
    }

    assignments = newAssignments;
    if (!changed) break;

    // Update centroids
    for (let c = 0; c < k; c++) {
      const clusterVectors = vectors.filter((_, i) => assignments[i] === c);
      if (clusterVectors.length === 0) continue;

      const newCentroid = new Array(dim).fill(0);
      for (const v of clusterVectors) {
        for (let d = 0; d < dim; d++) {
          newCentroid[d] += v[d];
        }
      }
      for (let d = 0; d < dim; d++) {
        centroids[c][d] = newCentroid[d] / clusterVectors.length;
      }
    }
  }

  return assignments;
}

// Hierarchical agglomerative clustering
function hierarchicalClustering(vectors: number[][], k: number): number[] {
  const n = vectors.length;
  if (n <= k) return vectors.map((_, i) => i);

  // Calculate distance matrix
  const distances: number[][] = [];
  for (let i = 0; i < n; i++) {
    distances[i] = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        distances[i][j] = 0;
      } else {
        distances[i][j] = 1 - cosineSimilarity(vectors[i], vectors[j]);
      }
    }
  }

  // Initialize clusters
  let clusters: number[][] = vectors.map((_, i) => [i]);

  // Merge until we have k clusters
  while (clusters.length > k) {
    let minDist = Infinity;
    let minI = 0;
    let minJ = 1;

    // Find closest pair of clusters
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        // Average linkage
        let totalDist = 0;
        let count = 0;
        for (const pi of clusters[i]) {
          for (const pj of clusters[j]) {
            totalDist += distances[pi][pj];
            count++;
          }
        }
        const avgDist = totalDist / count;

        if (avgDist < minDist) {
          minDist = avgDist;
          minI = i;
          minJ = j;
        }
      }
    }

    // Merge clusters
    const merged = [...clusters[minI], ...clusters[minJ]];
    clusters = clusters.filter((_, idx) => idx !== minI && idx !== minJ);
    clusters.push(merged);
  }

  // Convert to assignments
  const assignments = new Array(n).fill(0);
  clusters.forEach((cluster, clusterId) => {
    for (const pointIdx of cluster) {
      assignments[pointIdx] = clusterId;
    }
  });

  return assignments;
}

// AI-powered comparison using Ollama or Claude
async function performAiComparison(paper1: schema.Paper, paper2: schema.Paper): Promise<ComparisonResult['aiAnalysis'] | null> {
  try {
    const prompt = `Compare these two research papers and provide analysis:

Paper 1: "${paper1.title}"
Abstract: ${paper1.abstract || 'Not available'}

Paper 2: "${paper2.title}"
Abstract: ${paper2.abstract || 'Not available'}

Provide your analysis in JSON format with these fields:
- summary: A 2-3 sentence summary of how these papers relate
- keyDifferences: Array of 3-5 key differences
- keySimilarities: Array of 3-5 key similarities
- researchGaps: Array of research gaps that could be addressed by combining insights
- synthesisOpportunities: Array of potential new research directions

Respond only with valid JSON.`;

    const content = await callAI(prompt, 1024);
    if (!content) return null;

    // Parse JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    return JSON.parse(jsonMatch[0]);
  } catch (error) {
    console.error('AI comparison failed:', error);
    return null;
  }
}

// AI-powered contradiction detection
async function detectContradictionsAI(
  paper1: schema.Paper,
  paper2: schema.Paper
): Promise<{ description: string; severity: 'high' | 'medium' | 'low'; type: string } | null> {
  try {
    const prompt = `Analyze these two physics papers for potential contradictions:

Paper 1: "${paper1.title}"
Abstract: ${paper1.abstract || 'Not available'}

Paper 2: "${paper2.title}"
Abstract: ${paper2.abstract || 'Not available'}

Do these papers contain contradictory claims or findings? If yes, respond with JSON:
{
  "hasContradiction": true,
  "description": "Description of the contradiction",
  "severity": "high" | "medium" | "low",
  "type": "experimental" | "theoretical" | "methodological"
}

If no contradiction, respond: {"hasContradiction": false}`;

    const content = await callAI(prompt, 512);
    if (!content) return null;

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const result = JSON.parse(jsonMatch[0]);
    if (!result.hasContradiction) return null;

    return {
      description: result.description,
      severity: result.severity,
      type: result.type,
    };
  } catch (error) {
    console.error('AI contradiction detection failed:', error);
    return null;
  }
}

// Generate insights from papers using AI
async function generateInsightsFromPapers(
  papers: schema.Paper[],
  focusAreas: string[]
): Promise<GeneratedInsight[]> {

  try {
    const paperSummaries = papers.slice(0, 10).map((p, i) =>
      `Paper ${i + 1}: "${p.title}"\nAbstract: ${p.abstract || 'Not available'}`
    ).join('\n\n');

    const focusPrompt = focusAreas.length > 0
      ? `Focus particularly on: ${focusAreas.join(', ')}`
      : '';

    const prompt = `Analyze these research papers and generate insights:

${paperSummaries}

${focusPrompt}

Generate insights in these categories:
1. Contradictions between papers
2. Novel hypotheses that emerge from combining findings
3. Research gaps that need investigation
4. Synthesis opportunities for new research

Respond with a JSON array of insights:
[{
  "type": "contradiction" | "hypothesis" | "research_gap" | "synthesis",
  "title": "Brief title",
  "description": "Detailed description",
  "confidence": 0.0-1.0,
  "relatedPaperIndices": [1, 2],
  "suggestedActions": ["action1", "action2"]
}]

Provide 3-8 high-quality insights.`;

    const content = await callAI(prompt, 2048);
    if (!content) return [];

    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const rawInsights = JSON.parse(jsonMatch[0]);

    return rawInsights.map((insight: {
      type: string;
      title: string;
      description: string;
      confidence: number;
      relatedPaperIndices: number[];
      suggestedActions: string[];
    }) => ({
      type: insight.type,
      title: insight.title,
      description: insight.description,
      confidence: insight.confidence,
      relatedPapers: (insight.relatedPaperIndices || [])
        .filter((i: number) => i >= 1 && i <= papers.length)
        .map((i: number) => ({ id: papers[i - 1].id, title: papers[i - 1].title })),
      suggestedActions: insight.suggestedActions || [],
    }));
  } catch (error) {
    console.error('AI insight generation failed:', error);
    return [];
  }
}

export default paperAnalysisRoutes;
