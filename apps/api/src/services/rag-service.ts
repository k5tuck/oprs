/**
 * RAG (Retrieval-Augmented Generation) Service
 * Provides document-aware AI chat using Ollama and vector search
 */

import { createVectorService, createKnowledgeGraphService, db, schema } from '@oprs/database';
import { eq } from 'drizzle-orm';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2';

// Research context types
export interface ResearchContext {
  papers: Array<{
    id: string;
    title: string;
    abstract: string;
    authors: string[];
    source?: string;
    pdfPath?: string;
  }>;
  concepts: Array<{
    name: string;
    description?: string;
    paperCount: number;
  }>;
  vectorResults: Array<{
    content: string;
    score: number;
    metadata: Record<string, unknown>;
  }>;
}

export interface RAGResponse {
  id: string;
  content: string;
  sources: Array<{
    type: 'paper' | 'concept' | 'vector';
    id?: string;
    title?: string;
    relevance?: number;
  }>;
  model: string;
  tokensUsed?: number;
}

// Check if Ollama is available
export async function checkOllamaAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Get available Ollama models
export async function getOllamaModels(): Promise<string[]> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) return [];

    const data = await response.json() as { models: Array<{ name: string }> };
    return data.models?.map(m => m.name) || [];
  } catch {
    return [];
  }
}

/**
 * Retrieve research context from vector database and knowledge graph
 */
export async function getResearchContext(
  query: string,
  projectId?: string,
  maxResults: number = 5
): Promise<ResearchContext> {
  const context: ResearchContext = {
    papers: [],
    concepts: [],
    vectorResults: [],
  };

  // Query Qdrant for semantic similarity
  try {
    const vectorService = createVectorService();
    const collection = projectId ? `project_${projectId}` : 'papers';
    const results = await vectorService.search(query, collection, maxResults);

    context.vectorResults = results.map(r => ({
      content: r.content ?? '',
      score: r.score ?? 0,
      metadata: r.metadata ?? {},
    }));

    // If we got vector results with paper IDs, fetch the full paper details
    const paperIds = results
      .map(r => r.metadata?.paperId as string)
      .filter(Boolean);

    if (paperIds.length > 0) {
      const papers = await db
        .select({
          id: schema.papers.id,
          title: schema.papers.title,
          abstract: schema.papers.abstract,
          authors: schema.papers.authors,
          source: schema.papers.source,
          pdfPath: schema.papers.pdfPath,
        })
        .from(schema.papers)
        .where(eq(schema.papers.id, paperIds[0]))
        .limit(maxResults);

      context.papers = papers.map(p => ({
        id: p.id,
        title: p.title,
        abstract: p.abstract ?? '',
        authors: (p.authors ?? []) as string[],
        source: p.source,
        pdfPath: p.pdfPath ?? undefined,
      }));
    }
  } catch (error) {
    console.warn('Vector search failed:', error);
  }

  // Query Neo4j for related concepts
  try {
    const kgService = createKnowledgeGraphService();
    const kgResults = await kgService.semanticSearch(query, maxResults);

    if (kgResults.papers.length > 0 && context.papers.length === 0) {
      context.papers = kgResults.papers;
    }
    context.concepts = kgResults.concepts;

    await kgService.close();
  } catch (error) {
    console.warn('Knowledge graph search failed:', error);
  }

  return context;
}

/**
 * Format research context as a system prompt for the LLM
 */
export function formatContextForPrompt(context: ResearchContext): string {
  const parts: string[] = [];

  if (context.papers.length > 0) {
    parts.push('## Relevant Research Papers:\n');
    for (const paper of context.papers) {
      parts.push(`### ${paper.title}`);
      parts.push(`Authors: ${paper.authors.join(', ')}`);
      parts.push(`Source: ${paper.source || 'Unknown'}`);
      const abstractPreview = paper.abstract.slice(0, 800);
      parts.push(`Abstract: ${abstractPreview}${paper.abstract.length > 800 ? '...' : ''}`);
      parts.push('');
    }
  }

  if (context.concepts.length > 0) {
    parts.push('## Related Concepts:\n');
    for (const concept of context.concepts) {
      parts.push(`- **${concept.name}**: ${concept.description || `Appears in ${concept.paperCount} paper(s)`}`);
    }
    parts.push('');
  }

  if (context.vectorResults.length > 0 && context.papers.length === 0) {
    parts.push('## Relevant Content:\n');
    for (const result of context.vectorResults) {
      const title = (result.metadata?.title as string) ?? 'Document';
      parts.push(`### ${title} (relevance: ${(result.score * 100).toFixed(1)}%)`);
      if (result.content) {
        parts.push(result.content.slice(0, 500));
      }
      parts.push('');
    }
  }

  if (parts.length === 0) {
    return '';
  }

  return parts.join('\n');
}

/**
 * Build the system prompt for research assistant
 */
function buildSystemPrompt(context: ResearchContext): string {
  const contextText = formatContextForPrompt(context);

  const basePrompt = `You are OPRS (Ontological Physics Research System), an AI research assistant specialized in physics, particularly quantum mechanics, the Casimir effect, and vacuum fluctuations.

Your capabilities:
- Analyze research papers and identify key concepts
- Find connections between different research areas
- Suggest new research directions based on existing literature
- Explain complex physics concepts clearly
- Help formulate hypotheses and experimental approaches

Guidelines:
- Always cite specific papers when referring to research findings
- Distinguish between established science and speculative ideas
- Be precise about physical quantities and their units
- Acknowledge uncertainty when appropriate
- Consider both theoretical and experimental perspectives`;

  if (contextText) {
    return `${basePrompt}

You have access to the following research materials from the OPRS knowledge base:

${contextText}

When answering questions, prioritize information from these research materials. If the user's question relates to content in these materials, cite them specifically.`;
  }

  return basePrompt;
}

/**
 * Generate a chat response using Ollama with RAG context
 */
export async function generateRAGResponse(
  query: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  projectId?: string,
  model?: string
): Promise<RAGResponse> {
  // Get research context
  const context = await getResearchContext(query, projectId);

  // Build the message history with system prompt
  const systemPrompt = buildSystemPrompt(context);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory.map(m => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user', content: query },
  ];

  // Call Ollama
  const selectedModel = model ?? OLLAMA_MODEL;
  const ollamaAvailable = await checkOllamaAvailable();

  if (!ollamaAvailable) {
    return {
      id: crypto.randomUUID(),
      content: 'I apologize, but the AI service (Ollama) is currently unavailable. Please ensure Ollama is running locally with a compatible model installed.\n\nTo install Ollama:\n1. Visit https://ollama.ai\n2. Download and install Ollama\n3. Run: `ollama pull llama3.2`\n4. Start Ollama\n\nOnce running, I\'ll be able to assist you with your research questions.',
      sources: [],
      model: 'unavailable',
    };
  }

  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        messages,
        stream: false,
        options: {
          temperature: 0.7,
          top_p: 0.9,
          num_ctx: 8192, // Context window size
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Ollama chat error:', errorText);

      // Check if model needs to be pulled
      if (errorText.includes('not found') || errorText.includes('pull')) {
        return {
          id: crypto.randomUUID(),
          content: `The model "${selectedModel}" is not available. Please pull it first by running:\n\n\`\`\`\nollama pull ${selectedModel}\n\`\`\`\n\nAlternatively, you can use a different model that's already installed.`,
          sources: [],
          model: selectedModel,
        };
      }

      throw new Error(`Ollama error: ${errorText}`);
    }

    const data = await response.json() as {
      message: { content: string };
      eval_count?: number;
      prompt_eval_count?: number;
    };

    // Build sources list from context
    const sources: RAGResponse['sources'] = [];

    for (const paper of context.papers) {
      sources.push({
        type: 'paper',
        id: paper.id,
        title: paper.title,
      });
    }

    for (const concept of context.concepts) {
      sources.push({
        type: 'concept',
        title: concept.name,
      });
    }

    return {
      id: crypto.randomUUID(),
      content: data.message.content,
      sources,
      model: selectedModel,
      tokensUsed: (data.eval_count ?? 0) + (data.prompt_eval_count ?? 0),
    };
  } catch (error) {
    console.error('RAG generation error:', error);
    throw error;
  }
}

/**
 * Stream a chat response using Ollama with RAG context
 */
export async function streamRAGResponse(
  query: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  callbacks: {
    onToken: (token: string) => void;
    onSources: (sources: RAGResponse['sources']) => void;
    onComplete: (response: RAGResponse) => void;
    onError: (error: Error) => void;
  },
  projectId?: string,
  model?: string
): Promise<void> {
  // Get research context
  const context = await getResearchContext(query, projectId);

  // Send sources first
  const sources: RAGResponse['sources'] = [];
  for (const paper of context.papers) {
    sources.push({ type: 'paper', id: paper.id, title: paper.title });
  }
  for (const concept of context.concepts) {
    sources.push({ type: 'concept', title: concept.name });
  }
  callbacks.onSources(sources);

  // Build the message history with system prompt
  const systemPrompt = buildSystemPrompt(context);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory.map(m => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user', content: query },
  ];

  const selectedModel = model ?? OLLAMA_MODEL;
  const ollamaAvailable = await checkOllamaAvailable();

  if (!ollamaAvailable) {
    const errorMsg = 'Ollama is not available. Please ensure Ollama is running.';
    callbacks.onToken(errorMsg);
    callbacks.onComplete({
      id: crypto.randomUUID(),
      content: errorMsg,
      sources: [],
      model: 'unavailable',
    });
    return;
  }

  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        messages,
        stream: true,
        options: {
          temperature: 0.7,
          top_p: 0.9,
          num_ctx: 8192,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const decoder = new TextDecoder();
    let fullContent = '';
    let tokensUsed = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(Boolean);

      for (const line of lines) {
        try {
          const data = JSON.parse(line) as {
            message?: { content: string };
            done: boolean;
            eval_count?: number;
            prompt_eval_count?: number;
          };

          if (data.message?.content) {
            callbacks.onToken(data.message.content);
            fullContent += data.message.content;
          }

          if (data.done) {
            tokensUsed = (data.eval_count ?? 0) + (data.prompt_eval_count ?? 0);
          }
        } catch {
          // Skip invalid JSON lines
        }
      }
    }

    callbacks.onComplete({
      id: crypto.randomUUID(),
      content: fullContent,
      sources,
      model: selectedModel,
      tokensUsed,
    });
  } catch (error) {
    callbacks.onError(error instanceof Error ? error : new Error('Unknown error'));
  }
}

/**
 * Get RAG service status
 */
export async function getRAGStatus(): Promise<{
  ollamaAvailable: boolean;
  defaultModel: string;
  availableModels: string[];
  vectorServiceReady: boolean;
}> {
  const ollamaAvailable = await checkOllamaAvailable();
  const models = ollamaAvailable ? await getOllamaModels() : [];

  let vectorServiceReady = false;
  try {
    const vectorService = createVectorService();
    const status = await vectorService.getStatus();
    vectorServiceReady = status.provider !== 'fallback';
  } catch {
    vectorServiceReady = false;
  }

  return {
    ollamaAvailable,
    defaultModel: OLLAMA_MODEL,
    availableModels: models,
    vectorServiceReady,
  };
}

export default {
  getResearchContext,
  formatContextForPrompt,
  generateRAGResponse,
  streamRAGResponse,
  getRAGStatus,
  checkOllamaAvailable,
  getOllamaModels,
};
