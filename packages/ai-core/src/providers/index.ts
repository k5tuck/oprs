/**
 * LLM Providers Module
 *
 * Provides a unified interface for different LLM backends:
 * - Anthropic Claude (default)
 * - Ollama (local models)
 * - OpenAI (future)
 */

export * from './types';
export * from './anthropic-provider';
export * from './ollama-provider';

import type { LLMProvider, LLMProviderConfig, LLMProviderType } from './types';
import { AnthropicProvider } from './anthropic-provider';
import { OllamaProvider, OllamaModelRecommendations } from './ollama-provider';

/**
 * Default models for each provider
 */
export const DefaultModels: Record<LLMProviderType, string> = {
  anthropic: 'claude-sonnet-4-20250514',
  ollama: 'llama3.2',
  openai: 'gpt-4-turbo-preview',
};

/**
 * Create an LLM provider instance
 */
export function createProvider(
  type: LLMProviderType,
  config: Partial<LLMProviderConfig> = {}
): LLMProvider {
  const model = config.model || DefaultModels[type];

  switch (type) {
    case 'anthropic':
      return new AnthropicProvider({ ...config, model });

    case 'ollama':
      return new OllamaProvider({ ...config, model });

    case 'openai':
      throw new Error('OpenAI provider not yet implemented. Use anthropic or ollama.');

    default:
      throw new Error(`Unknown provider type: ${type}`);
  }
}

/**
 * Detect available providers based on environment configuration
 */
export async function detectAvailableProviders(): Promise<LLMProviderType[]> {
  const available: LLMProviderType[] = [];

  // Check Anthropic
  if (process.env.ANTHROPIC_API_KEY) {
    available.push('anthropic');
  }

  // Check Ollama
  const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  try {
    const response = await fetch(`${ollamaUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      available.push('ollama');
    }
  } catch {
    // Ollama not available
  }

  // Check OpenAI
  if (process.env.OPENAI_API_KEY) {
    available.push('openai');
  }

  return available;
}

/**
 * Get the best available provider based on priority
 * Priority: anthropic > ollama > openai
 */
export async function getBestProvider(
  config: Partial<LLMProviderConfig> = {},
  preferLocal = false
): Promise<LLMProvider | null> {
  const available = await detectAvailableProviders();

  if (available.length === 0) {
    return null;
  }

  // If preferLocal, prioritize Ollama
  if (preferLocal && available.includes('ollama')) {
    return createProvider('ollama', config);
  }

  // Otherwise use priority order
  const priority: LLMProviderType[] = ['anthropic', 'ollama', 'openai'];
  for (const type of priority) {
    if (available.includes(type)) {
      return createProvider(type, config);
    }
  }

  return null;
}

/**
 * Provider configuration helper for common setups
 */
export const ProviderConfigs = {
  /**
   * High-quality Claude configuration for research tasks
   */
  claudeResearch: (): Partial<LLMProviderConfig> => ({
    model: 'claude-sonnet-4-20250514',
    maxTokens: 8192,
    temperature: 0.7,
  }),

  /**
   * Fast Claude configuration for quick tasks
   */
  claudeFast: (): Partial<LLMProviderConfig> => ({
    model: 'claude-3-5-haiku-20241022',
    maxTokens: 2048,
    temperature: 0.5,
  }),

  /**
   * Local Ollama configuration for privacy-focused tasks
   */
  ollamaLocal: (model = 'llama3.2'): Partial<LLMProviderConfig> => ({
    model,
    maxTokens: 4096,
    temperature: 0.7,
  }),

  /**
   * Ollama configuration for code generation
   */
  ollamaCode: (): Partial<LLMProviderConfig> => ({
    model: 'codellama',
    maxTokens: 4096,
    temperature: 0.3,
  }),

  /**
   * Lightweight Ollama for fast local inference
   */
  ollamaFast: (): Partial<LLMProviderConfig> => ({
    model: 'llama3.2:1b',
    maxTokens: 2048,
    temperature: 0.5,
  }),
} as const;

// Re-export model recommendations
export { OllamaModelRecommendations };
