/**
 * Paper Extraction API Routes
 * Extract concepts, equations, and structured data from research papers
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, and } from 'drizzle-orm';
import { JWT_SECRET, ANTHROPIC_API_KEY, USE_LOCAL_LLM, OLLAMA_URL, OLLAMA_MODEL } from '../config';

export const paperExtractionRoutes = new Hono();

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

// Helper to call AI for extraction
async function callAI(prompt: string): Promise<string | null> {
  try {
    if (USE_LOCAL_LLM) {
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

// Physics-specific concept patterns for rule-based extraction
const PHYSICS_PATTERNS = {
  entities: [
    /\b(photon|electron|proton|neutron|quark|lepton|boson|fermion|hadron)\b/gi,
    /\b(wave|particle|field|force|energy|momentum|mass|charge)\b/gi,
    /\b(vacuum|spacetime|manifold|metric|tensor|spinor)\b/gi,
    /\b(Casimir|Dirac|Maxwell|Einstein|Schrödinger|Heisenberg)\s+(effect|equation|field|force)\b/gi,
  ],
  properties: [
    /\b(wavelength|frequency|amplitude|phase|polarization)\b/gi,
    /\b(temperature|pressure|volume|entropy|enthalpy)\b/gi,
    /\b(velocity|acceleration|position|displacement)\b/gi,
    /\b(electric|magnetic|gravitational|electromagnetic)\s+(field|potential|force)\b/gi,
  ],
  processes: [
    /\b(absorption|emission|scattering|diffraction|interference|refraction)\b/gi,
    /\b(decay|annihilation|creation|tunneling|oscillation)\b/gi,
    /\b(propagation|transmission|reflection|coupling)\b/gi,
  ],
  relationships: [
    /\b(proportional|inverse|linear|quadratic|exponential)\s+(to|relationship|dependence)\b/gi,
    /\b(coupled|correlated|entangled|interacting)\b/gi,
  ],
};

// Extract concepts from text using patterns
function extractConceptsFromText(text: string): Array<{
  name: string;
  type: 'entity' | 'property' | 'process' | 'relationship';
  mentions: number;
}> {
  const conceptMap = new Map<string, { type: 'entity' | 'property' | 'process' | 'relationship'; count: number }>();

  // Extract using patterns
  for (const [type, patterns] of Object.entries(PHYSICS_PATTERNS) as Array<['entity' | 'property' | 'process' | 'relationship', RegExp[]]>) {
    for (const pattern of patterns) {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        const term = match[0].toLowerCase().trim();
        if (term.length > 2) {
          const existing = conceptMap.get(term);
          if (existing) {
            existing.count++;
          } else {
            const singularType = type.replace(/s$/, '') as 'entity' | 'property' | 'process' | 'relationship';
            conceptMap.set(term, { type: singularType, count: 1 });
          }
        }
      }
    }
  }

  return Array.from(conceptMap.entries())
    .map(([name, data]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      type: data.type,
      mentions: data.count,
    }))
    .sort((a, b) => b.mentions - a.mentions);
}

// LaTeX equation patterns
const EQUATION_PATTERNS = [
  /\$\$([^$]+)\$\$/g,  // Display math
  /\$([^$]+)\$/g,      // Inline math
  /\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g,
  /\\begin\{align\}([\s\S]*?)\\end\{align\}/g,
  /\\\[([\s\S]*?)\\\]/g,  // Display math with brackets
];

// Extract equations from text
function extractEquationsFromText(text: string): Array<{
  latex: string;
  context: string;
}> {
  const equations: Array<{ latex: string; context: string }> = [];

  for (const pattern of EQUATION_PATTERNS) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      const latex = match[1]?.trim();
      if (latex && latex.length > 3) {
        // Get surrounding context (100 chars before and after)
        const startIndex = Math.max(0, match.index! - 100);
        const endIndex = Math.min(text.length, match.index! + match[0].length + 100);
        const context = text.substring(startIndex, endIndex).replace(/\s+/g, ' ').trim();

        equations.push({ latex, context });
      }
    }
  }

  return equations;
}

// Get extracted concepts for a paper
paperExtractionRoutes.get('/:paperId/concepts', async (c) => {
  const paperId = c.req.param('paperId');

  try {
    // Check if we have cached extractions
    const cachedConcepts = await db.select()
      .from(schema.paperConcepts)
      .where(eq(schema.paperConcepts.paperId, paperId))
      .orderBy(desc(schema.paperConcepts.confidence));

    if (cachedConcepts.length > 0) {
      return c.json({ success: true, data: cachedConcepts });
    }

    // If no cached data, return empty array (extraction happens via POST)
    return c.json({ success: true, data: [] });
  } catch (error) {
    console.error('Get concepts error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch concepts' },
    }, 500);
  }
});

// Get extracted equations for a paper
paperExtractionRoutes.get('/:paperId/equations', async (c) => {
  const paperId = c.req.param('paperId');

  try {
    // Check if we have cached extractions
    const cachedEquations = await db.select()
      .from(schema.paperEquations)
      .where(eq(schema.paperEquations.paperId, paperId))
      .orderBy(desc(schema.paperEquations.confidence));

    if (cachedEquations.length > 0) {
      return c.json({ success: true, data: cachedEquations });
    }

    return c.json({ success: true, data: [] });
  } catch (error) {
    console.error('Get equations error:', error);
    return c.json({
      success: false,
      error: { code: 'FETCH_FAILED', message: 'Failed to fetch equations' },
    }, 500);
  }
});

// Extract concepts from a paper (with AI enhancement)
paperExtractionRoutes.post('/:paperId/extract-concepts', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('paperId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    // Get the paper
    const papers = await db.select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (papers.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Paper not found' },
      }, 404);
    }

    const paper = papers[0];
    const text = `${paper.title}\n\n${paper.abstract || ''}`;

    // Rule-based extraction first
    const ruleBasedConcepts = extractConceptsFromText(text);

    // Enhance with AI if available
    const aiPrompt = `You are a scientific concept extractor. Analyze this physics paper and extract key concepts.

Title: ${paper.title}

Abstract: ${paper.abstract || 'No abstract available'}

Extract the following for each concept:
1. name: The concept name
2. type: One of 'entity', 'property', 'process', or 'relationship'
3. description: A brief description of the concept in context of this paper
4. confidence: A number between 0 and 1
5. relatedConcepts: Array of related concept names

Respond with a JSON array of concepts. Focus on physics-specific terminology.`;

    let aiConcepts: Array<{
      name: string;
      type: string;
      description?: string;
      confidence?: number;
      relatedConcepts?: string[];
    }> = [];

    const aiResponse = await callAI(aiPrompt);
    if (aiResponse) {
      try {
        const jsonMatch = aiResponse.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          aiConcepts = JSON.parse(jsonMatch[0]);
        }
      } catch (parseError) {
        console.error('Failed to parse AI concepts:', parseError);
      }
    }

    // Merge rule-based and AI concepts
    const conceptMap = new Map<string, {
      name: string;
      type: 'entity' | 'property' | 'process' | 'relationship';
      description: string;
      confidence: number;
      mentions: number;
      relatedConcepts: string[];
    }>();

    // Add rule-based concepts
    for (const concept of ruleBasedConcepts) {
      conceptMap.set(concept.name.toLowerCase(), {
        name: concept.name,
        type: concept.type,
        description: '',
        confidence: Math.min(0.5 + concept.mentions * 0.1, 0.9),
        mentions: concept.mentions,
        relatedConcepts: [],
      });
    }

    // Merge AI concepts (higher confidence, better descriptions)
    for (const concept of aiConcepts) {
      const key = concept.name.toLowerCase();
      const existing = conceptMap.get(key);
      const validType = ['entity', 'property', 'process', 'relationship'].includes(concept.type)
        ? concept.type as 'entity' | 'property' | 'process' | 'relationship'
        : 'entity';

      if (existing) {
        existing.description = concept.description || existing.description;
        existing.confidence = Math.max(existing.confidence, concept.confidence || 0.7);
        existing.relatedConcepts = concept.relatedConcepts || existing.relatedConcepts;
      } else {
        conceptMap.set(key, {
          name: concept.name,
          type: validType,
          description: concept.description || '',
          confidence: concept.confidence || 0.7,
          mentions: 1,
          relatedConcepts: concept.relatedConcepts || [],
        });
      }
    }

    // Delete existing concepts for this paper
    await db.delete(schema.paperConcepts)
      .where(eq(schema.paperConcepts.paperId, paperId));

    // Insert new concepts
    const conceptsToInsert = Array.from(conceptMap.values()).slice(0, 50); // Limit to 50 concepts

    if (conceptsToInsert.length > 0) {
      await db.insert(schema.paperConcepts)
        .values(conceptsToInsert.map(concept => ({
          paperId,
          name: concept.name,
          type: concept.type,
          description: concept.description,
          confidence: concept.confidence,
          mentions: concept.mentions,
          relatedConcepts: concept.relatedConcepts,
          pageNumbers: [],
        })));
    }

    // Return the extracted concepts
    const savedConcepts = await db.select()
      .from(schema.paperConcepts)
      .where(eq(schema.paperConcepts.paperId, paperId))
      .orderBy(desc(schema.paperConcepts.confidence));

    return c.json({
      success: true,
      data: {
        concepts: savedConcepts,
        metadata: {
          paperId,
          totalExtracted: savedConcepts.length,
          extractedAt: new Date().toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Extract concepts error:', error);
    return c.json({
      success: false,
      error: { code: 'EXTRACTION_FAILED', message: 'Failed to extract concepts' },
    }, 500);
  }
});

// Extract equations from a paper
paperExtractionRoutes.post('/:paperId/extract-equations', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('paperId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    // Get the paper
    const papers = await db.select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (papers.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Paper not found' },
      }, 404);
    }

    const paper = papers[0];
    const text = `${paper.title}\n\n${paper.abstract || ''}`;

    // Rule-based extraction
    const ruleBasedEquations = extractEquationsFromText(text);

    // Use AI for better equation analysis
    const aiPrompt = `You are a physics equation extractor. Analyze this paper and identify key equations.

Title: ${paper.title}

Abstract: ${paper.abstract || 'No abstract available'}

For each equation found or implied in the abstract, provide:
1. name: A descriptive name for the equation
2. latex: The equation in LaTeX format
3. context: Where/how this equation is used
4. variables: Array of { symbol, meaning } for each variable

Focus on fundamental physics equations mentioned or implied. Respond with a JSON array.`;

    let aiEquations: Array<{
      name?: string;
      latex: string;
      context?: string;
      variables?: Array<{ symbol: string; meaning: string }>;
    }> = [];

    const aiResponse = await callAI(aiPrompt);
    if (aiResponse) {
      try {
        const jsonMatch = aiResponse.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          aiEquations = JSON.parse(jsonMatch[0]);
        }
      } catch (parseError) {
        console.error('Failed to parse AI equations:', parseError);
      }
    }

    // Merge rule-based and AI equations
    const allEquations = [
      ...ruleBasedEquations.map(eq => ({
        name: null,
        latex: eq.latex,
        context: eq.context,
        variables: [] as Array<{ symbol: string; meaning: string }>,
        confidence: 0.6,
      })),
      ...aiEquations.map(eq => ({
        name: eq.name || null,
        latex: eq.latex,
        context: eq.context || '',
        variables: eq.variables || [],
        confidence: 0.8,
      })),
    ];

    // Deduplicate by latex
    const uniqueEquations = Array.from(
      new Map(allEquations.map(eq => [eq.latex.replace(/\s+/g, ''), eq])).values()
    );

    // Delete existing equations for this paper
    await db.delete(schema.paperEquations)
      .where(eq(schema.paperEquations.paperId, paperId));

    // Insert new equations
    if (uniqueEquations.length > 0) {
      await db.insert(schema.paperEquations)
        .values(uniqueEquations.slice(0, 30).map(equation => ({
          paperId,
          name: equation.name,
          latex: equation.latex,
          context: equation.context,
          pageNumber: null,
          variables: equation.variables,
          linkedEquationId: null,
          confidence: equation.confidence,
        })));
    }

    // Return the extracted equations
    const savedEquations = await db.select()
      .from(schema.paperEquations)
      .where(eq(schema.paperEquations.paperId, paperId))
      .orderBy(desc(schema.paperEquations.confidence));

    return c.json({
      success: true,
      data: {
        equations: savedEquations,
        metadata: {
          paperId,
          totalExtracted: savedEquations.length,
          extractedAt: new Date().toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Extract equations error:', error);
    return c.json({
      success: false,
      error: { code: 'EXTRACTION_FAILED', message: 'Failed to extract equations' },
    }, 500);
  }
});

// Full extraction (concepts + equations + summary)
paperExtractionRoutes.post('/:paperId/extract-all', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('paperId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    // Get the paper
    const papers = await db.select()
      .from(schema.papers)
      .where(eq(schema.papers.id, paperId))
      .limit(1);

    if (papers.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Paper not found' },
      }, 404);
    }

    const paper = papers[0];

    // Comprehensive AI extraction
    const aiPrompt = `You are a scientific paper analyzer. Perform a comprehensive analysis of this physics paper.

Title: ${paper.title}

Abstract: ${paper.abstract || 'No abstract available'}

Provide a JSON response with:

1. concepts: Array of key concepts, each with:
   - name: Concept name
   - type: 'entity', 'property', 'process', or 'relationship'
   - description: Brief description
   - confidence: 0-1
   - relatedConcepts: Array of related concept names

2. equations: Array of equations, each with:
   - name: Equation name
   - latex: LaTeX representation
   - context: Where/how it's used
   - variables: Array of { symbol, meaning }

3. summary: Object with:
   - mainFindings: Array of key findings
   - methodology: Brief methodology description
   - implications: Array of research implications
   - limitations: Array of limitations
   - futureWork: Array of future research directions

4. keywords: Array of relevant keywords

Respond in valid JSON format.`;

    const aiResponse = await callAI(aiPrompt);

    let extraction = {
      concepts: [] as Array<Record<string, unknown>>,
      equations: [] as Array<Record<string, unknown>>,
      summary: {
        mainFindings: [] as string[],
        methodology: '',
        implications: [] as string[],
        limitations: [] as string[],
        futureWork: [] as string[],
      },
      keywords: [] as string[],
    };

    if (aiResponse) {
      try {
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          extraction = JSON.parse(jsonMatch[0]);
        }
      } catch (parseError) {
        console.error('Failed to parse AI extraction:', parseError);
      }
    }

    // Save concepts
    if (extraction.concepts.length > 0) {
      await db.delete(schema.paperConcepts)
        .where(eq(schema.paperConcepts.paperId, paperId));

      await db.insert(schema.paperConcepts)
        .values(extraction.concepts.slice(0, 50).map(concept => ({
          paperId,
          name: String(concept.name || 'Unknown'),
          type: (['entity', 'property', 'process', 'relationship'].includes(String(concept.type))
            ? String(concept.type)
            : 'entity') as 'entity' | 'property' | 'process' | 'relationship',
          description: String(concept.description || ''),
          confidence: typeof concept.confidence === 'number' ? concept.confidence : 0.7,
          mentions: 1,
          relatedConcepts: Array.isArray(concept.relatedConcepts) ? concept.relatedConcepts : [],
          pageNumbers: [],
        })));
    }

    // Save equations
    if (extraction.equations.length > 0) {
      await db.delete(schema.paperEquations)
        .where(eq(schema.paperEquations.paperId, paperId));

      await db.insert(schema.paperEquations)
        .values(extraction.equations.slice(0, 30).map(equation => ({
          paperId,
          name: equation.name ? String(equation.name) : null,
          latex: String(equation.latex || ''),
          context: String(equation.context || ''),
          pageNumber: null,
          variables: Array.isArray(equation.variables) ? equation.variables : [],
          linkedEquationId: null,
          confidence: 0.8,
        })));
    }

    // Get saved data
    const savedConcepts = await db.select()
      .from(schema.paperConcepts)
      .where(eq(schema.paperConcepts.paperId, paperId));

    const savedEquations = await db.select()
      .from(schema.paperEquations)
      .where(eq(schema.paperEquations.paperId, paperId));

    return c.json({
      success: true,
      data: {
        concepts: savedConcepts,
        equations: savedEquations,
        summary: extraction.summary,
        keywords: extraction.keywords,
        metadata: {
          paperId,
          paperTitle: paper.title,
          extractedAt: new Date().toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Full extraction error:', error);
    return c.json({
      success: false,
      error: { code: 'EXTRACTION_FAILED', message: 'Failed to perform full extraction' },
    }, 500);
  }
});

// Link extracted equation to equations database
paperExtractionRoutes.post('/:paperId/equations/:equationId/link', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const paperId = c.req.param('paperId');
  const equationId = c.req.param('equationId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const { linkedEquationId } = body as { linkedEquationId: string };

    if (!linkedEquationId) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'linkedEquationId is required' },
      }, 400);
    }

    // Verify the target equation exists
    const targetEquation = await db.select()
      .from(schema.equations)
      .where(eq(schema.equations.id, linkedEquationId))
      .limit(1);

    if (targetEquation.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Target equation not found' },
      }, 404);
    }

    // Update the paper equation with the link
    const result = await db.update(schema.paperEquations)
      .set({ linkedEquationId })
      .where(and(
        eq(schema.paperEquations.id, equationId),
        eq(schema.paperEquations.paperId, paperId)
      ))
      .returning();

    if (result.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Paper equation not found' },
      }, 404);
    }

    return c.json({ success: true, data: result[0] });
  } catch (error) {
    console.error('Link equation error:', error);
    return c.json({
      success: false,
      error: { code: 'LINK_FAILED', message: 'Failed to link equation' },
    }, 500);
  }
});

// Delete extracted concept
paperExtractionRoutes.delete('/:paperId/concepts/:conceptId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conceptId = c.req.param('conceptId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    await db.delete(schema.paperConcepts)
      .where(eq(schema.paperConcepts.id, conceptId));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete concept error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete concept' },
    }, 500);
  }
});

// Delete extracted equation
paperExtractionRoutes.delete('/:paperId/equations/:equationId', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const equationId = c.req.param('equationId');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  try {
    await db.delete(schema.paperEquations)
      .where(eq(schema.paperEquations.id, equationId));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete equation error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_FAILED', message: 'Failed to delete equation' },
    }, 500);
  }
});

export default paperExtractionRoutes;
