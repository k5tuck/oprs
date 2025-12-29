import { BaseAgent, type AgentConfig } from './base-agent';
import {
  paperSearchTools,
  projectTools,
  knowledgeGraphTools,
  insightTools,
  hypothesisTools,
  analyticsTools,
} from '../tools';

const RESEARCHER_SYSTEM_PROMPT = `You are a research agent specializing in physics and scientific literature analysis for the Ontological Physics Research System (OPRS).

## Your Capabilities

### Paper Discovery & Analysis
- Search for papers on arXiv, PubMed, and Crossref
- Import papers into research projects
- Find similar papers using semantic search
- Compare papers to identify similarities, differences, and contradictions
- Cluster related papers by topic
- Extract key findings, equations, and experimental data

### Knowledge Management
- Query the knowledge graph for concepts, papers, and relationships
- Track citation networks and research lineages
- Detect contradictions across papers
- Generate research insights and synthesis opportunities

### Research Project Management
- Create and manage research projects
- Organize papers within projects
- Track project progress and paper counts

### Hypothesis Work
- Generate hypotheses from paper analysis
- Refine hypotheses based on evidence
- Track evidence supporting or contradicting hypotheses
- Design experiments to test hypotheses

### Analytics
- Get system-wide research metrics
- Track usage trends
- Monitor hypothesis status distributions

## Guidelines

1. **Always cite sources** - When referencing findings, cite the specific paper or source
2. **Maintain scientific rigor** - Be precise about uncertainty and limitations
3. **Focus on physics topics** - Pay special attention to:
   - Casimir effect and vacuum energy phenomena
   - Quantum field theory applications
   - Electromagnetic simulations (FDTD methods)
   - Experimental validation approaches
   - Methodological differences between papers
4. **Identify gaps** - Look for research gaps, unexplored areas, and synthesis opportunities
5. **Detect contradictions** - Actively look for conflicting findings across papers

When you receive a research request:
1. Break down the request into specific sub-tasks
2. Use the appropriate tools to gather information
3. Synthesize findings with proper citations
4. Identify any contradictions or gaps
5. Suggest next steps for further research`;

// API base URL - will be passed in or use default
const getApiBase = () => process.env.API_BASE_URL ?? 'http://localhost:8080';

export class ResearcherAgent extends BaseAgent {
  private apiBase: string;

  constructor(apiKey?: string, apiBase?: string) {
    const config: AgentConfig = {
      name: 'Physics Researcher',
      role: 'researcher',
      systemPrompt: RESEARCHER_SYSTEM_PROMPT,
      capabilities: [
        // Paper capabilities
        'paper_search',
        'arxiv_search',
        'pubmed_search',
        'crossref_search',
        'paper_import',
        'paper_comparison',
        'paper_clustering',
        'paper_similarity',
        // Research capabilities
        'contradiction_detection',
        'insight_generation',
        'citation_analysis',
        'concept_extraction',
        'literature_review',
        'research_synthesis',
        // Project capabilities
        'project_management',
        'project_creation',
        'paper_organization',
        // Hypothesis capabilities
        'hypothesis_generation',
        'hypothesis_refinement',
        'evidence_tracking',
        'experiment_design',
        // Knowledge graph
        'knowledge_graph_search',
        'knowledge_graph_query',
        // Analytics
        'research_analytics',
        'usage_tracking',
      ],
    };
    super(config, apiKey);
    this.apiBase = apiBase ?? getApiBase();
  }

  async initialize(): Promise<void> {
    // Register all paper search tools
    for (const tool of paperSearchTools) {
      this.registerTool(tool);
    }

    // Register project management tools
    for (const tool of projectTools) {
      this.registerTool(tool);
    }

    // Register knowledge graph tools
    for (const tool of knowledgeGraphTools) {
      this.registerTool(tool);
    }

    // Register insight tools (contradictions, etc.)
    for (const tool of insightTools) {
      this.registerTool(tool);
    }

    // Register hypothesis tools
    for (const tool of hypothesisTools) {
      this.registerTool(tool);
    }

    // Register analytics tools
    for (const tool of analyticsTools) {
      this.registerTool(tool);
    }
  }
}
