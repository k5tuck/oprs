import Anthropic from '@anthropic-ai/sdk';
import type { Agent, AgentMessage, AgentRole } from '@oprs/types';
import type {
  LLMProvider,
  LLMProviderType,
  LLMProviderConfig,
  LLMMessage,
  LLMMessageContent,
  LLMToolDefinition,
} from '../providers/types';
import { createProvider } from '../providers';

export interface AgentConfig {
  name: string;
  role: AgentRole;
  systemPrompt: string;
  capabilities: string[];
  model?: string;
  maxTokens?: number;
  /**
   * LLM provider to use. Defaults to 'anthropic'.
   * Set to 'ollama' for local model support.
   */
  provider?: LLMProviderType;
  /**
   * Additional provider configuration
   */
  providerConfig?: Partial<LLMProviderConfig>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: unknown) => Promise<unknown>;
}

export abstract class BaseAgent implements Agent {
  id: string;
  name: string;
  role: AgentRole;
  capabilities: string[];
  status: 'idle' | 'working' | 'error' = 'idle';
  currentTask?: string;

  protected provider: LLMProvider;
  protected systemPrompt: string;
  protected model: string;
  protected maxTokens: number;
  protected tools: Map<string, ToolDefinition> = new Map();
  protected messageHistory: LLMMessage[] = [];

  // Legacy Anthropic client for backward compatibility
  protected client: Anthropic;

  constructor(config: AgentConfig, apiKey?: string) {
    this.id = crypto.randomUUID();
    this.name = config.name;
    this.role = config.role;
    this.capabilities = config.capabilities;
    this.systemPrompt = config.systemPrompt;
    this.model = config.model ?? 'claude-sonnet-4-20250514';
    this.maxTokens = config.maxTokens ?? 4096;

    // Determine provider type
    const providerType = config.provider ?? 'anthropic';

    // Create the provider
    this.provider = createProvider(providerType, {
      model: this.model,
      maxTokens: this.maxTokens,
      apiKey: apiKey ?? process.env.ANTHROPIC_API_KEY,
      ...config.providerConfig,
    });

    // Keep legacy client for backward compatibility with subclasses
    this.client = new Anthropic({
      apiKey: apiKey ?? process.env.ANTHROPIC_API_KEY,
    });
  }

  /**
   * Get the current LLM provider
   */
  getProvider(): LLMProvider {
    return this.provider;
  }

  /**
   * Switch to a different LLM provider
   */
  setProvider(type: LLMProviderType, config?: Partial<LLMProviderConfig>): void {
    this.provider = createProvider(type, {
      model: config?.model ?? this.model,
      maxTokens: config?.maxTokens ?? this.maxTokens,
      ...config,
    });
  }

  registerTool(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  async processMessage(message: string): Promise<AgentMessage> {
    this.status = 'working';
    this.currentTask = message;

    try {
      // Add user message to history
      this.messageHistory.push({
        role: 'user',
        content: message,
      });

      // Convert tools to provider format
      const tools: LLMToolDefinition[] = Array.from(this.tools.values()).map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      }));

      // Make the completion request
      const response = await this.provider.complete({
        messages: this.messageHistory,
        systemPrompt: this.systemPrompt,
        tools: tools.length > 0 ? tools : undefined,
        maxTokens: this.maxTokens,
      });

      let finalContent = response.content;

      // Handle tool calls if present
      if (response.toolCalls.length > 0) {
        for (const toolCall of response.toolCalls) {
          const tool = this.tools.get(toolCall.name);
          if (tool) {
            const result = await tool.execute(toolCall.input);

            // Add assistant message with tool use
            this.messageHistory.push({
              role: 'assistant',
              content: [
                { type: 'text', text: response.content },
                {
                  type: 'tool_use',
                  id: toolCall.id,
                  name: toolCall.name,
                  input: toolCall.input,
                },
              ],
            });

            // Add tool result
            this.messageHistory.push({
              role: 'user',
              content: [
                {
                  type: 'tool_result',
                  tool_use_id: toolCall.id,
                  content: JSON.stringify(result),
                },
              ],
            });

            // Get follow-up response
            const followUp = await this.provider.complete({
              messages: this.messageHistory,
              systemPrompt: this.systemPrompt,
              maxTokens: this.maxTokens,
            });

            finalContent = followUp.content;
          }
        }
      }

      // Add final assistant response to history
      this.messageHistory.push({
        role: 'assistant',
        content: finalContent,
      });

      this.status = 'idle';
      this.currentTask = undefined;

      return {
        id: crypto.randomUUID(),
        agentId: this.id,
        type: 'response',
        content: finalContent,
        timestamp: new Date(),
      };
    } catch (error) {
      this.status = 'error';
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return {
        id: crypto.randomUUID(),
        agentId: this.id,
        type: 'error',
        content: errorMessage,
        timestamp: new Date(),
      };
    }
  }

  clearHistory(): void {
    this.messageHistory = [];
  }

  /**
   * Get the message history
   */
  getHistory(): LLMMessage[] {
    return [...this.messageHistory];
  }

  /**
   * Check if the provider is available
   */
  async isProviderAvailable(): Promise<boolean> {
    return this.provider.isAvailable();
  }

  abstract initialize(): Promise<void>;
}
