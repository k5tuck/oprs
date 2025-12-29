/**
 * Ollama LLM Provider
 *
 * Supports Ollama's native API for running local LLMs.
 * Provides tool/function calling support for compatible models.
 */

import type {
  LLMProvider,
  LLMProviderConfig,
  LLMCompletionRequest,
  LLMResponse,
  LLMMessage,
  LLMToolCall,
  LLMToolDefinition,
} from './types';

export interface OllamaProviderConfig extends LLMProviderConfig {
  baseUrl?: string;
  keepAlive?: string; // e.g., "5m", "10m", "-1" for infinite
  numCtx?: number; // Context window size
  numPredict?: number; // Max tokens to predict
}

interface OllamaMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  tool_calls?: OllamaToolCall[];
}

interface OllamaToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

interface OllamaTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface OllamaChatRequest {
  model: string;
  messages: OllamaMessage[];
  stream?: boolean;
  tools?: OllamaTool[];
  options?: {
    temperature?: number;
    top_p?: number;
    num_ctx?: number;
    num_predict?: number;
    stop?: string[];
  };
  keep_alive?: string;
}

interface OllamaChatResponse {
  model: string;
  created_at: string;
  message: OllamaMessage;
  done: boolean;
  done_reason?: string;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

interface OllamaTagsResponse {
  models: Array<{
    name: string;
    model: string;
    modified_at: string;
    size: number;
    digest: string;
    details: {
      parent_model: string;
      format: string;
      family: string;
      families: string[];
      parameter_size: string;
      quantization_level: string;
    };
  }>;
}

export class OllamaProvider implements LLMProvider {
  readonly name = 'ollama';
  readonly model: string;

  private baseUrl: string;
  private maxTokens: number;
  private temperature: number;
  private topP?: number;
  private keepAlive: string;
  private numCtx: number;
  private timeout: number;

  constructor(config: OllamaProviderConfig) {
    this.model = config.model || 'llama3.2';
    this.baseUrl = config.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.maxTokens = config.maxTokens ?? 4096;
    this.temperature = config.temperature ?? 0.7;
    this.topP = config.topP;
    this.keepAlive = config.keepAlive ?? '5m';
    this.numCtx = config.numCtx ?? 4096;
    this.timeout = config.timeout ?? 120000; // 2 minute default
  }

  async complete(request: LLMCompletionRequest): Promise<LLMResponse> {
    // Build messages array
    const messages: OllamaMessage[] = [];

    // Add system prompt as first message
    if (request.systemPrompt) {
      messages.push({
        role: 'system',
        content: request.systemPrompt,
      });
    }

    // Convert LLM messages to Ollama format
    for (const msg of request.messages) {
      if (msg.role === 'system') continue; // Already handled

      if (typeof msg.content === 'string') {
        messages.push({
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
        });
      } else {
        // Handle content blocks
        let textContent = '';
        const toolCalls: OllamaToolCall[] = [];

        for (const block of msg.content) {
          if (block.type === 'text' && block.text) {
            textContent += block.text;
          } else if (block.type === 'tool_use') {
            toolCalls.push({
              function: {
                name: block.name!,
                arguments: block.input as Record<string, unknown>,
              },
            });
          } else if (block.type === 'tool_result') {
            // Tool results are sent as tool role messages
            messages.push({
              role: 'tool',
              content: block.content || '',
            });
            continue;
          }
        }

        if (textContent || toolCalls.length > 0) {
          const ollamaMsg: OllamaMessage = {
            role: msg.role as 'user' | 'assistant',
            content: textContent,
          };
          if (toolCalls.length > 0) {
            ollamaMsg.tool_calls = toolCalls;
          }
          messages.push(ollamaMsg);
        }
      }
    }

    // Convert tools to Ollama format
    const tools: OllamaTool[] | undefined = request.tools
      ? request.tools.map((tool) => ({
          type: 'function' as const,
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        }))
      : undefined;

    const ollamaRequest: OllamaChatRequest = {
      model: this.model,
      messages,
      stream: false,
      tools: tools && tools.length > 0 ? tools : undefined,
      options: {
        temperature: request.temperature ?? this.temperature,
        top_p: this.topP,
        num_ctx: this.numCtx,
        num_predict: request.maxTokens ?? this.maxTokens,
        stop: request.stopSequences,
      },
      keep_alive: this.keepAlive,
    };

    const response = await this.fetchWithTimeout(
      `${this.baseUrl}/api/chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(ollamaRequest),
      },
      this.timeout
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama API error: ${response.status} - ${errorText}`);
    }

    const result = (await response.json()) as OllamaChatResponse;

    // Extract tool calls from response
    const toolCalls: LLMToolCall[] = [];
    if (result.message.tool_calls) {
      for (const tc of result.message.tool_calls) {
        toolCalls.push({
          id: `ollama-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: tc.function.name,
          input: tc.function.arguments,
        });
      }
    }

    // Determine stop reason
    let stopReason: LLMResponse['stopReason'] = 'end_turn';
    if (toolCalls.length > 0) {
      stopReason = 'tool_use';
    } else if (result.done_reason === 'length') {
      stopReason = 'max_tokens';
    } else if (result.done_reason === 'stop') {
      stopReason = 'stop_sequence';
    }

    return {
      content: result.message.content,
      toolCalls,
      stopReason,
      usage: {
        inputTokens: result.prompt_eval_count ?? 0,
        outputTokens: result.eval_count ?? 0,
      },
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      const response = await this.fetchWithTimeout(
        `${this.baseUrl}/api/tags`,
        { method: 'GET' },
        5000
      );
      return response.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await this.fetchWithTimeout(
        `${this.baseUrl}/api/tags`,
        { method: 'GET' },
        10000
      );

      if (!response.ok) {
        return [];
      }

      const data = (await response.json()) as OllamaTagsResponse;
      return data.models.map((m) => m.name);
    } catch {
      return [];
    }
  }

  /**
   * Pull a model from the Ollama library
   */
  async pullModel(modelName: string, onProgress?: (status: string) => void): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/pull`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: modelName, stream: true }),
      });

      if (!response.ok) {
        return false;
      }

      if (!response.body) {
        return false;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const lines = decoder.decode(value, { stream: true }).split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const json = JSON.parse(line);
            if (onProgress && json.status) {
              onProgress(json.status);
            }
          } catch {
            // Ignore parse errors for partial lines
          }
        }
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Generate embeddings using Ollama
   */
  async embed(text: string | string[]): Promise<number[][]> {
    const input = Array.isArray(text) ? text : [text];

    const response = await this.fetchWithTimeout(
      `${this.baseUrl}/api/embed`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          input,
        }),
      },
      this.timeout
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama embed error: ${response.status} - ${errorText}`);
    }

    const result = (await response.json()) as { embeddings: number[][] };
    return result.embeddings;
  }

  private async fetchWithTimeout(
    url: string,
    options: RequestInit,
    timeout: number
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Recommended Ollama models for different use cases
 */
export const OllamaModelRecommendations = {
  // General purpose with good tool support
  general: ['llama3.2', 'llama3.1', 'mistral', 'mixtral'],

  // Code-focused models
  code: ['codellama', 'deepseek-coder', 'qwen2.5-coder'],

  // Lightweight models for faster inference
  lightweight: ['llama3.2:1b', 'qwen2:0.5b', 'phi3:mini'],

  // Models with good function calling support
  toolUse: ['llama3.2', 'llama3.1', 'mistral', 'qwen2.5'],

  // Science and research focused
  research: ['llama3.1:70b', 'mixtral:8x22b', 'qwen2.5:72b'],
} as const;
