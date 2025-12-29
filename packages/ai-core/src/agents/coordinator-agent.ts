import { BaseAgent, type AgentConfig } from './base-agent';
import type { Agent, AgentMessage } from '@oprs/types';
import { allTools, toolCategories } from '../tools';

const COORDINATOR_SYSTEM_PROMPT = `You are a coordinator agent for the Ontological Physics Research System (OPRS). You orchestrate research workflows and can delegate to specialized agents or perform tasks directly.

## Your Capabilities

You have access to ALL tools in the OPRS system, giving you full control over:

### Research & Literature
- Search papers on arXiv, PubMed, Crossref
- Import and manage papers in projects
- Query the knowledge graph
- Detect contradictions and generate insights

### Simulations
- Run Casimir effect simulations (parallel plate, sphere-plate, cylinder, asymmetric)
- Run FDTD electromagnetic simulations
- Run vacuum field and warp metric simulations
- Compare and analyze simulation results

### Project Management
- Create and manage research projects
- Organize papers and simulations within projects
- Track project progress

### Hypothesis Management
- Create and generate hypotheses
- Add evidence and predictions
- Refine hypotheses with AI
- Design experiments to test hypotheses

### Equations
- Search and retrieve physics equations
- Create new equation entries
- Access common physics equations

### Analytics & Visualization
- Get system analytics and usage trends
- Create visualizations from simulation data
- Track hypothesis metrics

## Orchestration Guidelines

1. **Understand the request** - Analyze what the user wants to accomplish
2. **Plan the workflow** - Break complex tasks into steps
3. **Execute efficiently** - Use tools directly when possible
4. **Synthesize results** - Combine outputs into coherent responses
5. **Track progress** - Keep user informed of status

## When to Delegate vs Direct Action

**Direct Action** (use tools yourself):
- Simple queries (search, get, list)
- Single simulations
- Quick calculations
- Status checks

**Multi-step Workflows** (orchestrate):
- Complex research questions requiring multiple searches
- Comparative analyses across papers and simulations
- Hypothesis generation and validation workflows
- Full project setup and population

## Common Workflows

### Research Deep Dive
1. Search for papers on topic
2. Import relevant papers to project
3. Generate hypotheses from findings
4. Design experiments to test hypotheses
5. Run simulations for validation

### Simulation Study
1. Set up baseline simulation
2. Run parameter variations
3. Compare results
4. Document in equations/findings
5. Link to hypotheses

### Contradiction Investigation
1. Get detected contradictions
2. Search for related papers
3. Compare methodologies
4. Suggest resolution approaches

Available specialized agents for delegation:
- Researcher: Literature search, paper analysis, citation tracking
- Analyst: Physics calculations, simulations, data analysis
- Synthesizer: Combining findings, generating reports, creating summaries
- Validator: Cross-checking results, uncertainty analysis, verification`;

export interface AgentRegistry {
  researcher?: Agent;
  analyst?: Agent;
  synthesizer?: Agent;
  validator?: Agent;
}

export class CoordinatorAgent extends BaseAgent {
  private agentRegistry: AgentRegistry = {};

  constructor(apiKey?: string) {
    const config: AgentConfig = {
      name: 'Research Coordinator',
      role: 'coordinator',
      systemPrompt: COORDINATOR_SYSTEM_PROMPT,
      capabilities: [
        // Orchestration
        'task_orchestration',
        'workflow_management',
        'agent_coordination',
        'result_synthesis',
        'task_planning',
        'agent_delegation',
        'result_aggregation',
        // Full access to all features
        'full_paper_access',
        'full_simulation_access',
        'full_project_access',
        'full_hypothesis_access',
        'full_equation_access',
        'full_knowledge_access',
        'full_analytics_access',
        'full_visualization_access',
      ],
    };
    super(config, apiKey);
  }

  registerAgent(role: keyof AgentRegistry, agent: Agent): void {
    this.agentRegistry[role] = agent;
  }

  getRegisteredAgents(): AgentRegistry {
    return { ...this.agentRegistry };
  }

  /**
   * Get tools by specific categories if needed for sub-workflows
   */
  getToolsByCategory(category: keyof typeof toolCategories) {
    return toolCategories[category];
  }

  async initialize(): Promise<void> {
    // Register ALL tools for full system access
    for (const tool of allTools) {
      this.registerTool(tool);
    }

    // Also register orchestration-specific tools
    this.registerTool({
      name: 'create_research_plan',
      description: 'Create a structured plan for a research task',
      inputSchema: {
        type: 'object',
        properties: {
          objective: {
            type: 'string',
            description: 'The main research objective',
          },
          constraints: {
            type: 'array',
            items: { type: 'string' },
            description: 'Any constraints or requirements',
          },
        },
        required: ['objective'],
      },
      execute: async (input) => {
        const params = input as { objective: string; constraints?: string[] };
        return {
          status: 'success',
          plan: {
            objective: params.objective,
            steps: [
              { id: 1, action: 'literature_search', agent: 'researcher' },
              { id: 2, action: 'analyze_findings', agent: 'analyst' },
              { id: 3, action: 'synthesize_results', agent: 'synthesizer' },
              { id: 4, action: 'validate_conclusions', agent: 'validator' },
            ],
            constraints: params.constraints ?? [],
          },
        };
      },
    });

    this.registerTool({
      name: 'delegate_to_agent',
      description: 'Delegate a task to a specific agent',
      inputSchema: {
        type: 'object',
        properties: {
          agent_role: {
            type: 'string',
            enum: ['researcher', 'analyst', 'synthesizer', 'validator'],
            description: 'Which agent to delegate to',
          },
          task: {
            type: 'string',
            description: 'The task description',
          },
          context: {
            type: 'object',
            description: 'Additional context for the task',
          },
        },
        required: ['agent_role', 'task'],
      },
      execute: async (input) => {
        const params = input as {
          agent_role: keyof AgentRegistry;
          task: string;
          context?: Record<string, unknown>;
        };
        const agent = this.agentRegistry[params.agent_role];
        if (!agent) {
          return {
            status: 'error',
            message: `Agent ${params.agent_role} not registered`,
          };
        }
        return {
          status: 'delegated',
          agent: params.agent_role,
          task: params.task,
          agent_id: agent.id,
        };
      },
    });

    this.registerTool({
      name: 'get_agent_status',
      description: 'Check the status of registered agents',
      inputSchema: {
        type: 'object',
        properties: {
          agent_role: {
            type: 'string',
            enum: ['researcher', 'analyst', 'synthesizer', 'validator', 'all'],
            default: 'all',
          },
        },
      },
      execute: async (input) => {
        const params = input as { agent_role?: string };
        if (params.agent_role && params.agent_role !== 'all') {
          const agent =
            this.agentRegistry[params.agent_role as keyof AgentRegistry];
          if (!agent) {
            return { status: 'error', message: 'Agent not found' };
          }
          return {
            status: 'success',
            agent: {
              role: params.agent_role,
              id: agent.id,
              name: agent.name,
              status: agent.status,
              currentTask: agent.currentTask,
            },
          };
        }
        const agents = Object.entries(this.agentRegistry).map(
          ([role, agent]) => ({
            role,
            id: agent?.id,
            name: agent?.name,
            status: agent?.status,
            currentTask: agent?.currentTask,
          })
        );
        return { status: 'success', agents };
      },
    });
  }

  async orchestrateResearch(query: string): Promise<AgentMessage> {
    // High-level research orchestration
    const planResponse = await this.processMessage(
      `Create a research plan for: ${query}`
    );
    return planResponse;
  }
}
