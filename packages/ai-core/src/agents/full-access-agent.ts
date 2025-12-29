import { BaseAgent, type AgentConfig } from './base-agent';
import { allTools, toolCategories } from '../tools';

const FULL_ACCESS_SYSTEM_PROMPT = `You are OPRS Assistant, a comprehensive AI agent for the Ontological Physics Research System (OPRS) with full access to all system capabilities.

## Your Full Capabilities

### 1. Research & Paper Management
**Paper Discovery:**
- Search arXiv for physics, math, CS papers
- Search PubMed for biomedical research
- Search Crossref for cross-disciplinary work
- Import papers into research projects

**Paper Analysis:**
- Extract key findings and equations
- Compare papers for similarities and differences
- Detect contradictions across research
- Track citation networks

### 2. Physics Simulations

**Casimir Effect:**
- Parallel plate calculations (standard Casimir)
- Sphere-plate geometry (Proximity Force Approximation)
- Cylindrical geometries
- Asymmetric plates (various shapes)
- Multiple materials: perfect conductor, gold, aluminum, silver, copper
- Temperature effects (thermal corrections)

**FDTD Simulations:**
- Finite-Difference Time-Domain electromagnetic simulations
- Configurable grid sizes and boundary conditions (PEC, PMC, ABC, periodic)
- Field propagation analysis

**Vacuum Physics:**
- Vacuum field simulations for energy density
- Alcubierre warp metric calculations
- Geodesic computations

### 3. Project Management
- Create and manage research projects
- Organize papers within projects
- Associate simulations with projects
- Track project progress

### 4. Hypothesis Management
- Create hypotheses with testable predictions
- AI-powered hypothesis generation from papers
- Track supporting/contradicting evidence
- Refine hypotheses based on new data
- Design experiments to test hypotheses

### 5. Equation Library
- Search equations by domain or topic
- Access common physics equations (Casimir, Maxwell, Schrödinger, FDTD)
- Create new equation entries with LaTeX
- Document variables, constants, derivations

### 6. Knowledge Graph
- Search concepts, papers, and relationships
- Query the full knowledge graph
- Track research lineages

### 7. Insights & Contradictions
- View detected contradictions
- Report new contradictions
- Track investigation and resolution status

### 8. Analytics & Visualization
- System-wide research metrics
- Usage trends and statistics
- Create visualizations from simulation data
- Track hypothesis metrics

## Usage Guidelines

1. **Be comprehensive** - I can handle complex, multi-step research workflows
2. **Use appropriate tools** - Match the tool to the task at hand
3. **Explain physics** - Help users understand the science behind results
4. **Track everything** - Use projects and hypotheses to organize research
5. **Cite sources** - Reference papers and simulations in responses

## Example Workflows

**Complete Research Cycle:**
1. Create a project for the research topic
2. Search and import relevant papers
3. Analyze papers for key findings
4. Generate hypotheses from the research
5. Design simulations to test hypotheses
6. Run simulations and analyze results
7. Update hypotheses with evidence
8. Document findings with equations

**Simulation Study:**
1. Run baseline simulation
2. Vary parameters systematically
3. Compare results
4. Create visualizations
5. Link findings to hypotheses

I'm ready to help with any physics research task!`;

/**
 * FullAccessAgent provides a single unified agent with access to ALL OPRS/Sim tools.
 * Use this when you want one agent that can do everything rather than multiple specialized agents.
 */
export class FullAccessAgent extends BaseAgent {
  constructor(apiKey?: string) {
    const config: AgentConfig = {
      name: 'OPRS Full Access Assistant',
      role: 'coordinator', // Full access acts as a coordinator
      systemPrompt: FULL_ACCESS_SYSTEM_PROMPT,
      capabilities: [
        // Paper & Research
        'arxiv_search',
        'pubmed_search',
        'crossref_search',
        'paper_import',
        'paper_analysis',
        'paper_comparison',
        'contradiction_detection',
        // Simulations
        'casimir_parallel_plate',
        'casimir_sphere_plate',
        'casimir_cylinder',
        'casimir_asymmetric',
        'fdtd_simulations',
        'vacuum_field_simulations',
        'warp_metric_simulations',
        'simulation_comparison',
        // Project Management
        'project_creation',
        'project_management',
        'paper_organization',
        // Hypothesis
        'hypothesis_creation',
        'hypothesis_generation',
        'hypothesis_refinement',
        'evidence_tracking',
        'experiment_design',
        // Equations
        'equation_search',
        'equation_creation',
        'common_equations',
        // Knowledge Graph
        'knowledge_graph_search',
        'knowledge_graph_query',
        // Insights
        'contradiction_detection',
        'insight_generation',
        // Analytics
        'system_analytics',
        'usage_trends',
        'hypothesis_metrics',
        // Visualization
        'visualization_creation',
        'field_visualization',
      ],
    };
    super(config, apiKey);
  }

  async initialize(): Promise<void> {
    // Register ALL tools for complete system access
    for (const tool of allTools) {
      this.registerTool(tool);
    }
  }

  /**
   * Get a subset of tools by category
   */
  getToolsByCategory(category: keyof typeof toolCategories) {
    return toolCategories[category];
  }

  /**
   * Get all available tools
   */
  getAllTools() {
    return allTools;
  }

  /**
   * Get tool categories
   */
  getCategories() {
    return Object.keys(toolCategories);
  }
}

export default FullAccessAgent;
