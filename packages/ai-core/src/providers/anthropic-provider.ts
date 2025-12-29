/**
 * Anthropic Claude LLM Provider
 */

import Anthropic from '@anthropic-ai/sdk';
import type {
  LLMProvider,
  LLMProviderConfig,
  LLMCompletionRequest,
  LLMResponse,
  LLMMessage,
  LLMToolCall,
  LLMToolDefinition,
} from './types';

export interface AnthropicProviderConfig extends LLMProviderConfig {
  apiKey?: string;
}

export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic';
  readonly model: string;

  private client: Anthropic;
  private maxTokens: number;
  private temperature: number;

  constructor(config: AnthropicProviderConfig) {
    this.model = config.model || 'claude-sonnet-4-20250514';
    this.maxTokens = config.maxTokens ?? 4096;
    this.temperature = config.temperature ?? 1.0;

    this.client = new Anthropic({
      apiKey: config.apiKey ?? process.env.ANTHROPIC_API_KEY,
    });
  }

  async complete(request: LLMCompletionRequest): Promise<LLMResponse> {
    // Convert messages to Anthropic format
    const messages = this.convertMessages(request.messages);

    // Convert tools to Anthropic format
    const tools = request.tools
      ? request.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.parameters as Anthropic.Messages.Tool['input_schema'],
        }))
      : undefined;

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? this.maxTokens,
      temperature: request.temperature ?? this.temperature,
      system: request.systemPrompt,
      messages,
      tools: tools && tools.length > 0 ? tools : undefined,
      stop_sequences: request.stopSequences,
    });

    // Extract content and tool calls
    let textContent = '';
    const toolCalls: LLMToolCall[] = [];

    for (const block of response.content) {
      if (block.type === 'text') {
        textContent += block.text;
      } else if (block.type === 'tool_use') {
        toolCalls.push({
          id: block.id,
          name: block.name,
          input: block.input,
        });
      }
    }

    return {
      content: textContent,
      toolCalls,
      stopReason: this.mapStopReason(response.stop_reason),
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      // Simple ping by attempting a minimal request
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'hi' }],
      });
      return response !== null;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    // Anthropic doesn't have a models endpoint, return known models
    return [
      'claude-opus-4-20250514',
      'claude-sonnet-4-20250514',
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-20241022',
      'claude-3-opus-20240229',
      'claude-3-sonnet-20240229',
      'claude-3-haiku-20240307',
    ];
  }

  private convertMessages(messages: LLMMessage[]): Anthropic.Messages.MessageParam[] {
    return messages
      .filter((m) => m.role !== 'system') // System handled separately
      .map((m) => {
        if (typeof m.content === 'string') {
          return {
            role: m.role as 'user' | 'assistant',
            content: m.content,
          };
        }

        // Convert content blocks - use type assertions for Anthropic SDK compatibility
        const contentBlocks = m.content.map((block) => {
          if (block.type === 'text') {
            return { type: 'text' as const, text: block.text! };
          } else if (block.type === 'tool_use') {
            return {
              type: 'tool_use' as const,
              id: block.id!,
              name: block.name!,
              input: block.input,
            };
          } else if (block.type === 'tool_result') {
            return {
              type: 'tool_result' as const,
              tool_use_id: block.tool_use_id!,
              content: block.content!,
            };
          }
          return { type: 'text' as const, text: '' };
        });

        return {
          role: m.role as 'user' | 'assistant',
          content: contentBlocks as Anthropic.Messages.MessageParam['content'],
        };
      });
  }

  private mapStopReason(
    reason: 'end_turn' | 'max_tokens' | 'stop_sequence' | 'tool_use' | null
  ): LLMResponse['stopReason'] {
    switch (reason) {
      case 'tool_use':
        return 'tool_use';
      case 'max_tokens':
        return 'max_tokens';
      case 'stop_sequence':
        return 'stop_sequence';
      default:
        return 'end_turn';
    }
  }
}
