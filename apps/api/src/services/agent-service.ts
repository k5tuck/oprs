import {
  ResearcherAgent,
  AnalystAgent,
  CoordinatorAgent,
  type BaseAgent,
} from '@oprs/ai-core';
import type { Agent, AgentMessage } from '@oprs/types';
import { db, schema, createVectorService, createKnowledgeGraphService } from '@oprs/database';
import { eq } from 'drizzle-orm';

// Cache for user-specific agent instances
const userAgentCache: Map<string, { agents: Map<string, BaseAgent>; coordinator: CoordinatorAgent; timestamp: number }> = new Map();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

class AgentService {
  private agents: Map<string, BaseAgent> = new Map();
  private coordinator: CoordinatorAgent | null = null;
  private initialized = false;
  private defaultApiKey: string | undefined;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.defaultApiKey = process.env.ANTHROPIC_API_KEY;

    // Create default agents with env API key
    const researcher = new ResearcherAgent(this.defaultApiKey);
    const analyst = new AnalystAgent(this.defaultApiKey);
    const coordinator = new CoordinatorAgent(this.defaultApiKey);

    // Initialize each agent
    await researcher.initialize();
    await analyst.initialize();
    await coordinator.initialize();

    // Register agents with coordinator
    coordinator.registerAgent('researcher', researcher);
    coordinator.registerAgent('analyst', analyst);

    // Store agents
    this.agents.set('researcher', researcher);
    this.agents.set('analyst', analyst);
    this.agents.set('coordinator', coordinator);
    this.coordinator = coordinator;

    this.initialized = true;
  }

  // Get user's API key from their settings
  async getUserApiKey(userId: string): Promise<string | undefined> {
    try {
      const settings = await db
        .select()
        .from(schema.userSettings)
        .where(eq(schema.userSettings.userId, userId))
        .limit(1);

      if (settings.length > 0) {
        const apiKeys = settings[0].apiKeys as Record<string, string> | null;
        if (apiKeys?.anthropic && apiKeys.anthropic !== '***') {
          return apiKeys.anthropic;
        }
      }
    } catch (error) {
      console.error('Error getting user API key:', error);
    }
    return undefined;
  }

  // Get or create agents for a specific user with their API key
  async getAgentsForUser(userId?: string): Promise<{ agents: Map<string, BaseAgent>; coordinator: CoordinatorAgent }> {
    // If no userId or no custom key, use default agents
    if (!userId) {
      return { agents: this.agents, coordinator: this.coordinator! };
    }

    const userApiKey = await this.getUserApiKey(userId);

    // If user has no custom API key, use default agents
    if (!userApiKey) {
      return { agents: this.agents, coordinator: this.coordinator! };
    }

    // Check cache for user-specific agents
    const cached = userAgentCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return { agents: cached.agents, coordinator: cached.coordinator };
    }

    // Create new agents with user's API key
    console.log(`Creating agents for user ${userId} with custom API key`);
    const researcher = new ResearcherAgent(userApiKey);
    const analyst = new AnalystAgent(userApiKey);
    const coordinator = new CoordinatorAgent(userApiKey);

    await researcher.initialize();
    await analyst.initialize();
    await coordinator.initialize();

    coordinator.registerAgent('researcher', researcher);
    coordinator.registerAgent('analyst', analyst);

    const agents = new Map<string, BaseAgent>();
    agents.set('researcher', researcher);
    agents.set('analyst', analyst);
    agents.set('coordinator', coordinator);

    // Cache the user's agents
    userAgentCache.set(userId, { agents, coordinator, timestamp: Date.now() });

    return { agents, coordinator };
  }

  listAgents(): Array<{
    id: string;
    name: string;
    role: string;
    status: string;
    capabilities: string[];
  }> {
    return Array.from(this.agents.entries()).map(([role, agent]) => ({
      id: agent.id,
      name: agent.name,
      role,
      status: agent.status,
      capabilities: agent.capabilities,
    }));
  }

  getAgent(role: string): Agent | undefined {
    return this.agents.get(role);
  }

  async sendMessage(role: string, content: string, userId?: string): Promise<AgentMessage | null> {
    const { agents } = await this.getAgentsForUser(userId);
    const agent = agents.get(role);
    if (!agent) return null;

    return await agent.processMessage(content);
  }

  /**
   * Retrieve relevant research context from vector database and knowledge graph
   */
  async getResearchContext(query: string): Promise<{
    papers: Array<{ id: string; title: string; abstract: string; authors: string[] }>;
    concepts: Array<{ name: string; paperCount: number }>;
    vectorResults: Array<{ content: string; score: number; metadata: Record<string, unknown> }>;
  }> {
    const context = {
      papers: [] as Array<{ id: string; title: string; abstract: string; authors: string[] }>,
      concepts: [] as Array<{ name: string; paperCount: number }>,
      vectorResults: [] as Array<{ content: string; score: number; metadata: Record<string, unknown> }>,
    };

    // Query Qdrant for semantic similarity
    try {
      const vectorService = createVectorService();
      const results = await vectorService.search(query, 'papers', 5);
      context.vectorResults = results.map(r => ({
        content: r.content ?? '',
        score: r.score ?? 0,
        metadata: r.metadata ?? {},
      }));
    } catch (error) {
      console.warn('Vector search failed:', error);
    }

    // Query Neo4j for related papers and concepts
    try {
      const kgService = createKnowledgeGraphService();
      const kgResults = await kgService.semanticSearch(query, 5);
      context.papers = kgResults.papers;
      context.concepts = kgResults.concepts;
      await kgService.close();
    } catch (error) {
      console.warn('Knowledge graph search failed:', error);
    }

    return context;
  }

  /**
   * Format research context as a prompt prefix for the agent
   */
  formatContextForPrompt(context: Awaited<ReturnType<typeof this.getResearchContext>>): string {
    const parts: string[] = [];

    if (context.papers.length > 0) {
      parts.push('## Relevant Research Papers from Knowledge Base:\n');
      for (const paper of context.papers) {
        parts.push(`### ${paper.title}`);
        parts.push(`Authors: ${paper.authors.join(', ')}`);
        parts.push(`Abstract: ${paper.abstract.slice(0, 500)}${paper.abstract.length > 500 ? '...' : ''}`);
        parts.push('');
      }
    }

    if (context.concepts.length > 0) {
      parts.push('## Related Physics Concepts:\n');
      for (const concept of context.concepts) {
        parts.push(`- ${concept.name} (appears in ${concept.paperCount} paper${concept.paperCount !== 1 ? 's' : ''})`);
      }
      parts.push('');
    }

    if (context.vectorResults.length > 0 && parts.length === 0) {
      // Only use vector results if no Neo4j results
      parts.push('## Semantically Related Content:\n');
      for (const result of context.vectorResults) {
        const title = result.metadata?.title ?? 'Unknown';
        parts.push(`- ${title} (relevance: ${(result.score * 100).toFixed(1)}%)`);
        if (result.content) {
          parts.push(`  ${result.content.slice(0, 300)}...`);
        }
      }
      parts.push('');
    }

    if (parts.length === 0) {
      return '';
    }

    return `Based on the following research materials from the OPRS knowledge base:\n\n${parts.join('\n')}\n\n---\n\n`;
  }

  async orchestrateResearch(query: string, userId?: string): Promise<AgentMessage | null> {
    const { coordinator } = await this.getAgentsForUser(userId);
    if (!coordinator) return null;

    // Get research context from knowledge bases
    const context = await this.getResearchContext(query);
    const contextPrefix = this.formatContextForPrompt(context);

    // Include context in the query
    const enrichedQuery = contextPrefix
      ? `${contextPrefix}User Query: ${query}`
      : query;

    return await coordinator.orchestrateResearch(enrichedQuery);
  }

  async orchestrateResearchStream(
    query: string,
    callbacks: {
      onToken: (token: string) => void;
      onAgentSwitch: (agentName: string) => void;
      onComplete: (response: { id: string; content: string; agentName?: string; delegatedTo?: string }) => void;
      onError: (error: Error) => void;
    },
    userId?: string
  ): Promise<void> {
    const { coordinator } = await this.getAgentsForUser(userId);

    if (!coordinator) {
      callbacks.onError(new Error('Coordinator not initialized'));
      return;
    }

    try {
      // Start with coordinator
      callbacks.onAgentSwitch('Research Coordinator');

      // Get research context from knowledge bases
      const context = await this.getResearchContext(query);
      const contextPrefix = this.formatContextForPrompt(context);

      // Include context in the query
      const enrichedQuery = contextPrefix
        ? `${contextPrefix}User Query: ${query}`
        : query;

      // For now, simulate streaming by chunking the response
      // In production, this would use actual LLM streaming
      const response = await coordinator.orchestrateResearch(enrichedQuery);

      if (response) {
        // Simulate token streaming
        const content = response.content;
        const words = content.split(' ');

        for (const word of words) {
          callbacks.onToken(word + ' ');
          // Small delay to simulate streaming
          await new Promise((resolve) => setTimeout(resolve, 30));
        }

        callbacks.onComplete({
          id: response.id,
          content: response.content,
          agentName: response.agentName || 'Research Coordinator',
          delegatedTo: response.delegatedTo,
        });
      }
    } catch (error) {
      callbacks.onError(error instanceof Error ? error : new Error('Unknown error'));
    }
  }
}

let agentService: AgentService | null = null;

export function getAgentService(): AgentService {
  if (!agentService) {
    agentService = new AgentService();
  }
  return agentService;
}

export async function initializeAgents(): Promise<void> {
  const service = getAgentService();
  await service.initialize();
}
