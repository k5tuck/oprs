/**
 * LLM Provider abstraction types for multi-provider support
 */

export interface LLMMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | LLMMessageContent[];
}

export interface LLMMessageContent {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: string;
}

export interface LLMToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LLMToolCall {
  id: string;
  name: string;
  input: unknown;
}

export interface LLMResponse {
  content: string;
  toolCalls: LLMToolCall[];
  stopReason: 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence';
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface LLMProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  model: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  timeout?: number;
}

export interface LLMCompletionRequest {
  messages: LLMMessage[];
  systemPrompt?: string;
  tools?: LLMToolDefinition[];
  maxTokens?: number;
  temperature?: number;
  stopSequences?: string[];
}

export interface LLMProvider {
  readonly name: string;
  readonly model: string;

  /**
   * Generate a completion from the LLM
   */
  complete(request: LLMCompletionRequest): Promise<LLMResponse>;

  /**
   * Check if the provider is available and configured
   */
  isAvailable(): Promise<boolean>;

  /**
   * Get available models from the provider
   */
  listModels?(): Promise<string[]>;
}

export type LLMProviderType = 'anthropic' | 'ollama' | 'openai';

export interface LLMProviderFactory {
  create(type: LLMProviderType, config: Partial<LLMProviderConfig>): LLMProvider;
}
