import { QdrantClient } from '@qdrant/js-client-rest';

const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333';
const QDRANT_API_KEY = process.env.QDRANT_API_KEY;
const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';

// Fallback to OpenAI if Ollama is not available
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

let client: QdrantClient | null = null;

export function getQdrantClient(): QdrantClient {
  if (!client) {
    client = new QdrantClient({
      url: QDRANT_URL,
      apiKey: QDRANT_API_KEY,
    });
  }
  return client;
}

// Vector types
export interface VectorSearchResult {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  score: number;
}

export interface VectorCollection {
  name: string;
  count: number;
  dimensions: number;
}

export interface VectorIngestData {
  content: string;
  collection: string;
  metadata?: Record<string, unknown>;
}

export interface SimilarityResult {
  id1: string;
  id2: string;
  score: number;
  sharedConcepts: string[];
}

// Embedding dimensions - varies by model
// nomic-embed-text: 768
// mxbai-embed-large: 1024
// OpenAI text-embedding-3-small: 1536
let EMBEDDING_DIMENSIONS = 768; // Default for nomic-embed-text

// Track which embedding provider is being used
let embeddingProvider: 'ollama' | 'openai' | 'fallback' = 'fallback';

// Embedding cache to reduce API calls
const embeddingCache = new Map<string, { vector: number[]; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 60; // 1 hour

function getCacheKey(text: string): string {
  // Create a deterministic hash for caching
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `embed_${embeddingProvider}_${hash}_${text.length}`;
}

/**
 * Check if Ollama is available and the embedding model is ready
 */
async function checkOllamaAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) return false;

    const data = await response.json() as { models: Array<{ name: string }> };

    // Check if the embedding model is available
    const hasModel = data.models?.some(m =>
      m.name === OLLAMA_EMBED_MODEL ||
      m.name.startsWith(`${OLLAMA_EMBED_MODEL}:`)
    );

    if (!hasModel) {
      console.log(`Ollama embedding model ${OLLAMA_EMBED_MODEL} not found. Available models:`,
        data.models?.map(m => m.name).join(', '));
      console.log(`Run: ollama pull ${OLLAMA_EMBED_MODEL}`);
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Get embeddings using Ollama
 */
async function getOllamaEmbedding(text: string): Promise<number[] | null> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_EMBED_MODEL,
        input: text,
      }),
    });

    if (!response.ok) {
      console.warn('Ollama embedding error:', await response.text());
      return null;
    }

    const data = await response.json() as { embeddings: number[][] };

    if (data.embeddings && data.embeddings.length > 0) {
      const embedding = data.embeddings[0];
      // Update dimensions based on actual model output
      if (embedding.length !== EMBEDDING_DIMENSIONS) {
        console.log(`Updating embedding dimensions from ${EMBEDDING_DIMENSIONS} to ${embedding.length}`);
        EMBEDDING_DIMENSIONS = embedding.length;
      }
      return embedding;
    }

    return null;
  } catch (error) {
    console.warn('Ollama embedding request failed:', error);
    return null;
  }
}

/**
 * Get embeddings using Ollama for batch of texts
 */
async function getOllamaEmbeddingsBatch(texts: string[]): Promise<number[][] | null> {
  try {
    // Ollama's /api/embed supports batch input
    const response = await fetch(`${OLLAMA_URL}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_EMBED_MODEL,
        input: texts,
      }),
    });

    if (!response.ok) {
      console.warn('Ollama batch embedding error:', await response.text());
      return null;
    }

    const data = await response.json() as { embeddings: number[][] };

    if (data.embeddings && data.embeddings.length === texts.length) {
      // Update dimensions based on actual model output
      if (data.embeddings[0].length !== EMBEDDING_DIMENSIONS) {
        EMBEDDING_DIMENSIONS = data.embeddings[0].length;
      }
      return data.embeddings;
    }

    return null;
  } catch (error) {
    console.warn('Ollama batch embedding request failed:', error);
    return null;
  }
}

/**
 * Get embeddings using OpenAI (fallback)
 */
async function getOpenAIEmbedding(text: string): Promise<number[] | null> {
  if (!OPENAI_API_KEY) return null;

  try {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: text.slice(0, 8191),
        dimensions: 1536,
      }),
    });

    if (response.ok) {
      const data = await response.json() as { data: Array<{ embedding: number[] }> };
      EMBEDDING_DIMENSIONS = 1536;
      return data.data[0].embedding;
    }
  } catch (error) {
    console.warn('OpenAI embedding request failed:', error);
  }

  return null;
}

/**
 * Create a deterministic fallback embedding for testing
 */
function createFallbackEmbedding(text: string): number[] {
  const hash = Array.from(text).reduce((acc, char) => {
    return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
  }, 0);

  const vector: number[] = [];
  let seed = Math.abs(hash);
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    vector.push((seed / 0x7fffffff) * 2 - 1);
  }

  // Normalize the vector
  const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  return vector.map((v) => v / magnitude);
}

/**
 * Initialize embedding provider - tries Ollama first, then OpenAI, then fallback
 */
let providerInitialized = false;
async function initializeEmbeddingProvider(): Promise<void> {
  if (providerInitialized) return;

  // Try Ollama first (local, free)
  if (await checkOllamaAvailable()) {
    embeddingProvider = 'ollama';
    console.log(`Using Ollama embeddings with model: ${OLLAMA_EMBED_MODEL}`);
  } else if (OPENAI_API_KEY) {
    embeddingProvider = 'openai';
    EMBEDDING_DIMENSIONS = 1536;
    console.log('Ollama not available, using OpenAI embeddings');
  } else {
    embeddingProvider = 'fallback';
    console.warn('No embedding provider available, using fallback hash-based embeddings');
    console.warn('For semantic search, install Ollama and run: ollama pull nomic-embed-text');
  }

  providerInitialized = true;
}

/**
 * Get embeddings using the best available provider
 * Priority: Ollama (local) > OpenAI > Fallback
 */
async function getEmbedding(text: string): Promise<number[]> {
  await initializeEmbeddingProvider();

  // Check cache first
  const cacheKey = getCacheKey(text);
  const cached = embeddingCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.vector;
  }

  let vector: number[] | null = null;

  // Try providers in order of preference
  if (embeddingProvider === 'ollama') {
    vector = await getOllamaEmbedding(text);
    if (!vector) {
      // Fallback to OpenAI if Ollama fails
      vector = await getOpenAIEmbedding(text);
    }
  } else if (embeddingProvider === 'openai') {
    vector = await getOpenAIEmbedding(text);
  }

  // Use fallback if no provider worked
  if (!vector) {
    vector = createFallbackEmbedding(text);
  }

  embeddingCache.set(cacheKey, { vector, timestamp: Date.now() });
  return vector;
}

/**
 * Get embeddings for multiple texts in a single batch request
 */
async function getEmbeddingsBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  await initializeEmbeddingProvider();

  // Check cache for all texts
  const results: (number[] | null)[] = texts.map(text => {
    const cacheKey = getCacheKey(text);
    const cached = embeddingCache.get(cacheKey);
    return cached && Date.now() - cached.timestamp < CACHE_TTL ? cached.vector : null;
  });

  const uncachedIndices = results.map((r, i) => r === null ? i : -1).filter(i => i >= 0);

  if (uncachedIndices.length === 0) {
    return results as number[][];
  }

  const uncachedTexts = uncachedIndices.map(i => texts[i]);
  let newEmbeddings: number[][] | null = null;

  // Try batch embedding with the current provider
  if (embeddingProvider === 'ollama') {
    newEmbeddings = await getOllamaEmbeddingsBatch(uncachedTexts);
  }

  if (!newEmbeddings && OPENAI_API_KEY) {
    // Fallback to OpenAI batch
    try {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: uncachedTexts.map(t => t.slice(0, 8191)),
          dimensions: 1536,
        }),
      });

      if (response.ok) {
        const data = await response.json() as { data: Array<{ embedding: number[] }> };
        newEmbeddings = data.data.map(d => d.embedding);
        EMBEDDING_DIMENSIONS = 1536;
      }
    } catch (error) {
      console.warn('OpenAI batch embedding request failed:', error);
    }
  }

  // Fill in results
  if (newEmbeddings) {
    uncachedIndices.forEach((originalIdx, batchIdx) => {
      const vector = newEmbeddings![batchIdx];
      const cacheKey = getCacheKey(texts[originalIdx]);
      embeddingCache.set(cacheKey, { vector, timestamp: Date.now() });
      results[originalIdx] = vector;
    });
  } else {
    // Use fallback for all uncached
    uncachedIndices.forEach(i => {
      const vector = createFallbackEmbedding(texts[i]);
      const cacheKey = getCacheKey(texts[i]);
      embeddingCache.set(cacheKey, { vector, timestamp: Date.now() });
      results[i] = vector;
    });
  }

  return results as number[][];
}

/**
 * Calculate cosine similarity between two vectors
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Vectors must have same dimensions');

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Get current embedding provider status
 */
export async function getEmbeddingStatus(): Promise<{
  provider: 'ollama' | 'openai' | 'fallback';
  model: string;
  dimensions: number;
  ollamaAvailable: boolean;
}> {
  await initializeEmbeddingProvider();

  return {
    provider: embeddingProvider,
    model: embeddingProvider === 'ollama' ? OLLAMA_EMBED_MODEL :
           embeddingProvider === 'openai' ? 'text-embedding-3-small' : 'hash-fallback',
    dimensions: EMBEDDING_DIMENSIONS,
    ollamaAvailable: await checkOllamaAvailable(),
  };
}

export class VectorService {
  private client: QdrantClient;

  constructor() {
    this.client = getQdrantClient();
  }

  async ensureCollection(name: string): Promise<void> {
    await initializeEmbeddingProvider();

    try {
      const collections = await this.client.getCollections();
      const existing = collections.collections.find((c) => c.name === name);

      if (!existing) {
        await this.client.createCollection(name, {
          vectors: {
            size: EMBEDDING_DIMENSIONS,
            distance: 'Cosine',
          },
        });
        console.log(`Created collection ${name} with ${EMBEDDING_DIMENSIONS} dimensions`);
      } else {
        // Check if dimensions match
        const info = await this.client.getCollection(name);
        const existingSize = typeof info.config?.params?.vectors === 'object' &&
                           'size' in info.config.params.vectors
          ? (info.config.params.vectors as { size: number }).size
          : null;

        if (existingSize && existingSize !== EMBEDDING_DIMENSIONS) {
          console.warn(`Collection ${name} has ${existingSize} dimensions, but embedding model uses ${EMBEDDING_DIMENSIONS}`);
          console.warn('Consider recreating the collection or using a different embedding model');
        }
      }
    } catch (error) {
      console.error('Failed to ensure collection:', error);
    }
  }

  async search(
    query: string,
    collection: string = 'papers',
    limit: number = 10
  ): Promise<VectorSearchResult[]> {
    await this.ensureCollection(collection);

    const queryVector = await getEmbedding(query);
    const results = await this.client.search(collection, {
      vector: queryVector,
      limit,
      with_payload: true,
    });

    return results.map((result) => ({
      id: String(result.id),
      content: (result.payload?.content as string) ?? '',
      metadata: (result.payload ?? {}) as Record<string, unknown>,
      score: result.score,
    }));
  }

  /**
   * Search with a pre-computed vector (useful for finding similar papers)
   */
  async searchByVector(
    vector: number[],
    collection: string = 'papers',
    limit: number = 10,
    excludeIds: string[] = []
  ): Promise<VectorSearchResult[]> {
    await this.ensureCollection(collection);

    const results = await this.client.search(collection, {
      vector,
      limit: limit + excludeIds.length,
      with_payload: true,
    });

    return results
      .filter(r => !excludeIds.includes(String(r.id)))
      .slice(0, limit)
      .map((result) => ({
        id: String(result.id),
        content: (result.payload?.content as string) ?? '',
        metadata: (result.payload ?? {}) as Record<string, unknown>,
        score: result.score,
      }));
  }

  /**
   * Get the embedding vector for a specific document
   */
  async getVector(id: string, collection: string = 'papers'): Promise<number[] | null> {
    try {
      const points = await this.client.retrieve(collection, {
        ids: [id],
        with_vector: true,
      });

      if (points.length > 0 && points[0].vector) {
        return points[0].vector as number[];
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Get embedding for raw text
   */
  async embed(text: string): Promise<number[]> {
    return getEmbedding(text);
  }

  /**
   * Get embeddings for multiple texts
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    return getEmbeddingsBatch(texts);
  }

  /**
   * Calculate similarity between two pieces of text
   */
  async calculateTextSimilarity(text1: string, text2: string): Promise<number> {
    const [vec1, vec2] = await getEmbeddingsBatch([text1, text2]);
    return cosineSimilarity(vec1, vec2);
  }

  /**
   * Find similar documents to a given document ID
   */
  async findSimilar(
    id: string,
    collection: string = 'papers',
    limit: number = 10
  ): Promise<VectorSearchResult[]> {
    const vector = await this.getVector(id, collection);
    if (!vector) return [];

    return this.searchByVector(vector, collection, limit, [id]);
  }

  /**
   * Calculate pairwise similarities for a set of document IDs
   */
  async calculatePairwiseSimilarities(
    ids: string[],
    collection: string = 'papers'
  ): Promise<Map<string, number>> {
    const similarities = new Map<string, number>();

    // Get all vectors
    const vectors: Map<string, number[]> = new Map();
    for (const id of ids) {
      const vec = await this.getVector(id, collection);
      if (vec) vectors.set(id, vec);
    }

    // Calculate pairwise similarities
    const idList = Array.from(vectors.keys());
    for (let i = 0; i < idList.length; i++) {
      for (let j = i + 1; j < idList.length; j++) {
        const id1 = idList[i];
        const id2 = idList[j];
        const vec1 = vectors.get(id1)!;
        const vec2 = vectors.get(id2)!;
        const similarity = cosineSimilarity(vec1, vec2);
        similarities.set(`${id1}:${id2}`, similarity);
      }
    }

    return similarities;
  }

  /**
   * Cluster documents using K-means
   */
  async clusterDocuments(
    collection: string = 'papers',
    k: number = 5,
    maxIterations: number = 100
  ): Promise<Map<string, number>> {
    // Get all points from collection
    const info = await this.client.getCollection(collection);
    const pointCount = info.points_count ?? 0;

    if (pointCount === 0) return new Map();

    // Scroll through all points
    const allPoints: { id: string; vector: number[] }[] = [];
    let offset: string | number | undefined = undefined;

    while (true) {
      const batch = await this.client.scroll(collection, {
        limit: 100,
        offset,
        with_vector: true,
      });

      for (const point of batch.points) {
        if (point.vector && Array.isArray(point.vector)) {
          allPoints.push({
            id: String(point.id),
            vector: point.vector as number[],
          });
        }
      }

      if (!batch.next_page_offset) break;
      offset = typeof batch.next_page_offset === 'number' ? batch.next_page_offset : 0;
    }

    if (allPoints.length < k) {
      // Not enough points for k clusters
      const clusters = new Map<string, number>();
      allPoints.forEach((p, i) => clusters.set(p.id, i % k));
      return clusters;
    }

    // K-means clustering
    const assignments = kMeans(
      allPoints.map(p => p.vector),
      k,
      maxIterations
    );

    const clusters = new Map<string, number>();
    allPoints.forEach((point, i) => {
      clusters.set(point.id, assignments[i]);
    });

    return clusters;
  }

  async ingest(data: VectorIngestData): Promise<{ id: string; collection: string }> {
    await this.ensureCollection(data.collection);

    const id = crypto.randomUUID();
    const vector = await getEmbedding(data.content);

    await this.client.upsert(data.collection, {
      points: [
        {
          id,
          vector,
          payload: {
            content: data.content,
            ...data.metadata,
          },
        },
      ],
    });

    return { id, collection: data.collection };
  }

  async ingestWithId(
    id: string,
    data: VectorIngestData
  ): Promise<{ id: string; collection: string }> {
    await this.ensureCollection(data.collection);

    const vector = await getEmbedding(data.content);

    await this.client.upsert(data.collection, {
      points: [
        {
          id,
          vector,
          payload: {
            content: data.content,
            ...data.metadata,
          },
        },
      ],
    });

    return { id, collection: data.collection };
  }

  async ingestBatch(
    items: VectorIngestData[]
  ): Promise<{ ids: string[]; collection: string }[]> {
    const results: { ids: string[]; collection: string }[] = [];

    // Group by collection
    const byCollection = items.reduce(
      (acc, item) => {
        if (!acc[item.collection]) {
          acc[item.collection] = [];
        }
        acc[item.collection].push(item);
        return acc;
      },
      {} as Record<string, VectorIngestData[]>
    );

    for (const [collection, collectionItems] of Object.entries(byCollection)) {
      await this.ensureCollection(collection);

      // Get embeddings in batch
      const texts = collectionItems.map(item => item.content);
      const embeddings = await getEmbeddingsBatch(texts);

      const points = collectionItems.map((item, i) => ({
        id: crypto.randomUUID(),
        vector: embeddings[i],
        payload: {
          content: item.content,
          ...item.metadata,
        },
      }));

      await this.client.upsert(collection, { points });

      results.push({
        ids: points.map((p) => p.id),
        collection,
      });
    }

    return results;
  }

  async delete(id: string, collection: string): Promise<void> {
    await this.client.delete(collection, {
      points: [id],
    });
  }

  async getCollections(): Promise<VectorCollection[]> {
    const response = await this.client.getCollections();

    const collections: VectorCollection[] = [];
    for (const col of response.collections) {
      const info = await this.client.getCollection(col.name);
      collections.push({
        name: col.name,
        count: info.points_count ?? 0,
        dimensions: typeof info.config?.params?.vectors === 'object' &&
                    'size' in info.config.params.vectors
          ? (info.config.params.vectors as { size: number }).size
          : EMBEDDING_DIMENSIONS,
      });
    }

    return collections;
  }

  async getCollectionInfo(name: string): Promise<VectorCollection | null> {
    try {
      const info = await this.client.getCollection(name);
      return {
        name,
        count: info.points_count ?? 0,
        dimensions: typeof info.config?.params?.vectors === 'object' &&
                    'size' in info.config.params.vectors
          ? (info.config.params.vectors as { size: number }).size
          : EMBEDDING_DIMENSIONS,
      };
    } catch {
      return null;
    }
  }

  async deleteCollection(name: string): Promise<void> {
    await this.client.deleteCollection(name);
  }

  /**
   * Get embedding status information
   */
  async getStatus(): Promise<{
    provider: 'ollama' | 'openai' | 'fallback';
    model: string;
    dimensions: number;
  }> {
    return getEmbeddingStatus();
  }
}

/**
 * K-means clustering implementation
 */
function kMeans(vectors: number[][], k: number, maxIterations: number): number[] {
  const n = vectors.length;
  const dim = vectors[0].length;

  // Initialize centroids using k-means++
  const centroids: number[][] = [];
  const usedIndices = new Set<number>();

  // First centroid: random
  const firstIdx = Math.floor(Math.random() * n);
  centroids.push([...vectors[firstIdx]]);
  usedIndices.add(firstIdx);

  // Remaining centroids: weighted by distance
  for (let c = 1; c < k; c++) {
    const distances = vectors.map((v, i) => {
      if (usedIndices.has(i)) return 0;
      let minDist = Infinity;
      for (const centroid of centroids) {
        const dist = euclideanDistance(v, centroid);
        if (dist < minDist) minDist = dist;
      }
      return minDist * minDist;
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

  for (let iter = 0; iter < maxIterations; iter++) {
    // Assign points to nearest centroid
    const newAssignments = vectors.map(v => {
      let minDist = Infinity;
      let minIdx = 0;
      for (let c = 0; c < k; c++) {
        const dist = euclideanDistance(v, centroids[c]);
        if (dist < minDist) {
          minDist = dist;
          minIdx = c;
        }
      }
      return minIdx;
    });

    // Check for convergence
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
      const clusterPoints = vectors.filter((_, i) => assignments[i] === c);
      if (clusterPoints.length === 0) continue;

      const newCentroid = new Array(dim).fill(0);
      for (const point of clusterPoints) {
        for (let d = 0; d < dim; d++) {
          newCentroid[d] += point[d];
        }
      }
      for (let d = 0; d < dim; d++) {
        centroids[c][d] = newCentroid[d] / clusterPoints.length;
      }
    }
  }

  return assignments;
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function createVectorService(): VectorService {
  return new VectorService();
}
