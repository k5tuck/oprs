import neo4j, { Driver, Session, Node, Relationship, Integer } from 'neo4j-driver';

const NEO4J_URI = process.env.NEO4J_URI ?? 'bolt://localhost:7687';
const NEO4J_USER = process.env.NEO4J_USER ?? 'neo4j';
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD ?? 'oprs_password';

let driver: Driver | null = null;

export function getNeo4jDriver(): Driver {
  if (!driver) {
    driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));
  }
  return driver;
}

export function getNeo4jSession(): Session {
  return getNeo4jDriver().session();
}

export async function closeNeo4j(): Promise<void> {
  if (driver) {
    await driver.close();
    driver = null;
  }
}

// Knowledge graph types
// Node types: research entities + vacuum physics entities
export type NodeType =
  | 'concept' | 'paper' | 'author' | 'equation' | 'experiment'  // Research
  | 'vacuumfield' | 'vacuumstate' | 'massentity' | 'spacetimemetric'  // Vacuum physics
  | 'warpconfiguration' | 'physicallaw' | 'simulation' | 'simulationresult'  // Propulsion
  | 'simulationtemplate' | 'ontologicalclassification';  // Meta

export interface KnowledgeNode {
  id: string;
  label: string;
  type: NodeType;
  properties: Record<string, unknown>;
}

export interface KnowledgeEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  properties: Record<string, unknown>;
}

export interface GraphData {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

// Knowledge graph operations
export class KnowledgeGraphService {
  private session: Session;

  constructor() {
    this.session = getNeo4jSession();
  }

  async getGraph(limit: number = 100): Promise<GraphData> {
    const result = await this.session.run(
      `
      MATCH (n)
      OPTIONAL MATCH (n)-[r]-(m)
      WITH COLLECT(DISTINCT n) AS nodes, COLLECT(DISTINCT r) AS rels
      UNWIND nodes AS node
      WITH node, rels
      LIMIT $limit
      RETURN
        COLLECT(DISTINCT {
          id: elementId(node),
          label: node.label,
          type: labels(node)[0],
          properties: properties(node)
        }) AS nodes,
        [rel IN rels | {
          id: elementId(rel),
          source: elementId(startNode(rel)),
          target: elementId(endNode(rel)),
          type: type(rel),
          properties: properties(rel)
        }] AS edges
      `,
      { limit: neo4j.int(limit) }
    );

    if (result.records.length === 0) {
      return { nodes: [], edges: [] };
    }

    const record = result.records[0];
    return {
      nodes: record.get('nodes') ?? [],
      edges: record.get('edges') ?? [],
    };
  }

  async getStats(): Promise<{
    total_nodes: number;
    total_edges: number;
    // Research entities
    concepts: number;
    papers: number;
    authors: number;
    equations: number;
    experiments: number;
    // Vacuum physics entities
    vacuum_fields: number;
    vacuum_states: number;
    spacetime_metrics: number;
    warp_configurations: number;
    simulations: number;
  }> {
    const result = await this.session.run(`
      MATCH (n)
      WITH COUNT(n) AS totalNodes
      MATCH ()-[r]->()
      WITH totalNodes, COUNT(r) AS totalEdges
      OPTIONAL MATCH (c:Concept) WITH totalNodes, totalEdges, COUNT(c) AS concepts
      OPTIONAL MATCH (p:Paper) WITH totalNodes, totalEdges, concepts, COUNT(p) AS papers
      OPTIONAL MATCH (a:Author) WITH totalNodes, totalEdges, concepts, papers, COUNT(a) AS authors
      OPTIONAL MATCH (e:Equation) WITH totalNodes, totalEdges, concepts, papers, authors, COUNT(e) AS equations
      OPTIONAL MATCH (ex:Experiment) WITH totalNodes, totalEdges, concepts, papers, authors, equations, COUNT(ex) AS experiments
      OPTIONAL MATCH (vf:VacuumField) WITH totalNodes, totalEdges, concepts, papers, authors, equations, experiments, COUNT(vf) AS vacuumFields
      OPTIONAL MATCH (vs:VacuumState) WITH totalNodes, totalEdges, concepts, papers, authors, equations, experiments, vacuumFields, COUNT(vs) AS vacuumStates
      OPTIONAL MATCH (sm:SpacetimeMetric) WITH totalNodes, totalEdges, concepts, papers, authors, equations, experiments, vacuumFields, vacuumStates, COUNT(sm) AS spacetimeMetrics
      OPTIONAL MATCH (wc:WarpConfiguration) WITH totalNodes, totalEdges, concepts, papers, authors, equations, experiments, vacuumFields, vacuumStates, spacetimeMetrics, COUNT(wc) AS warpConfigs
      OPTIONAL MATCH (s:Simulation)
      RETURN totalNodes, totalEdges, concepts, papers, authors, equations, experiments, vacuumFields, vacuumStates, spacetimeMetrics, warpConfigs, COUNT(s) AS simulations
    `);

    if (result.records.length === 0) {
      return {
        total_nodes: 0,
        total_edges: 0,
        concepts: 0,
        papers: 0,
        authors: 0,
        equations: 0,
        experiments: 0,
        vacuum_fields: 0,
        vacuum_states: 0,
        spacetime_metrics: 0,
        warp_configurations: 0,
        simulations: 0,
      };
    }

    const record = result.records[0];
    const toNumber = (val: Integer | number) =>
      typeof val === 'number' ? val : (val as Integer).toNumber();

    return {
      total_nodes: toNumber(record.get('totalNodes')),
      total_edges: toNumber(record.get('totalEdges')),
      concepts: toNumber(record.get('concepts')),
      papers: toNumber(record.get('papers')),
      authors: toNumber(record.get('authors')),
      equations: toNumber(record.get('equations')),
      experiments: toNumber(record.get('experiments')),
      vacuum_fields: toNumber(record.get('vacuumFields')),
      vacuum_states: toNumber(record.get('vacuumStates')),
      spacetime_metrics: toNumber(record.get('spacetimeMetrics')),
      warp_configurations: toNumber(record.get('warpConfigs')),
      simulations: toNumber(record.get('simulations')),
    };
  }

  async searchNodes(query: string): Promise<KnowledgeNode[]> {
    const result = await this.session.run(
      `
      MATCH (n)
      WHERE toLower(n.label) CONTAINS toLower($query)
         OR toLower(n.name) CONTAINS toLower($query)
         OR toLower(n.description) CONTAINS toLower($query)
      RETURN {
        id: elementId(n),
        label: COALESCE(n.label, n.name, 'Unknown'),
        type: labels(n)[0],
        properties: properties(n)
      } AS node
      LIMIT 20
      `,
      { query }
    );

    return result.records.map((r) => r.get('node'));
  }

  // Allowed node types to prevent Cypher injection
  private static readonly ALLOWED_NODE_TYPES = [
    // Research entities
    'Concept', 'Paper', 'Author', 'Equation', 'Experiment',
    // Vacuum physics entities
    'VacuumField', 'VacuumState', 'MassEntity', 'SpacetimeMetric',
    // Propulsion entities
    'WarpConfiguration', 'PhysicalLaw', 'Simulation', 'SimulationResult',
    // Meta entities
    'SimulationTemplate', 'OntologicalClassification',
  ];

  // Allowed relationship types to prevent Cypher injection
  private static readonly ALLOWED_EDGE_TYPES = [
    // Research relationships
    'AUTHORED', 'DISCUSSES', 'REFERENCES', 'CITES', 'RELATED_TO', 'DERIVED_FROM', 'CONTRADICTS',
    // Vacuum physics relationships
    'HAS_STATE', 'CORRESPONDS_TO', 'EMERGES_FROM', 'IDENTICAL_TO',
    // Propulsion relationships
    'REQUIRES', 'STUDIES', 'DESCRIBES', 'GOVERNS', 'IMPLEMENTS', 'SIMULATED_BY', 'CLASSIFIED_AS',
    // Experiment relationships
    'PRODUCED', 'VALIDATES', 'CONFIGURED_BY',
  ];

  async addNode(
    label: string,
    type: string,
    properties: Record<string, unknown>
  ): Promise<KnowledgeNode> {
    // Sanitize and validate the node type to prevent Cypher injection
    const nodeType = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();

    if (!KnowledgeGraphService.ALLOWED_NODE_TYPES.includes(nodeType)) {
      throw new Error(`Invalid node type: ${type}. Allowed types: ${KnowledgeGraphService.ALLOWED_NODE_TYPES.join(', ')}`);
    }

    // Use APOC or conditional Cypher to safely create nodes with dynamic labels
    // Since we've validated the type, it's now safe to interpolate
    const result = await this.session.run(
      `
      CREATE (n:${nodeType} {label: $label})
      SET n += $properties
      RETURN {
        id: elementId(n),
        label: n.label,
        type: labels(n)[0],
        properties: properties(n)
      } AS node
      `,
      { label, properties }
    );

    if (result.records.length === 0) {
      throw new Error('Failed to create node');
    }

    return result.records[0].get('node');
  }

  async updateNode(
    id: string,
    properties: Record<string, unknown>
  ): Promise<KnowledgeNode> {
    const result = await this.session.run(
      `
      MATCH (n)
      WHERE elementId(n) = $id
      SET n += $properties
      RETURN {
        id: elementId(n),
        label: COALESCE(n.label, n.name),
        type: labels(n)[0],
        properties: properties(n)
      } AS node
      `,
      { id, properties }
    );

    return result.records[0].get('node');
  }

  async deleteNode(id: string): Promise<void> {
    await this.session.run(
      `
      MATCH (n)
      WHERE elementId(n) = $id
      DETACH DELETE n
      `,
      { id }
    );
  }

  async linkNodes(
    sourceId: string,
    targetId: string,
    type: string,
    properties: Record<string, unknown> = {}
  ): Promise<KnowledgeEdge> {
    // Sanitize and validate the relationship type to prevent Cypher injection
    const edgeType = type.toUpperCase().replace(/[^A-Z_]/g, '');

    if (!KnowledgeGraphService.ALLOWED_EDGE_TYPES.includes(edgeType)) {
      throw new Error(`Invalid edge type: ${type}. Allowed types: ${KnowledgeGraphService.ALLOWED_EDGE_TYPES.join(', ')}`);
    }

    const result = await this.session.run(
      `
      MATCH (source), (target)
      WHERE elementId(source) = $sourceId AND elementId(target) = $targetId
      CREATE (source)-[r:${edgeType}]->(target)
      SET r += $properties
      RETURN {
        id: elementId(r),
        source: elementId(source),
        target: elementId(target),
        type: type(r),
        properties: properties(r)
      } AS edge
      `,
      { sourceId, targetId, properties }
    );

    if (result.records.length === 0) {
      throw new Error('Failed to create edge - source or target node not found');
    }

    return result.records[0].get('edge');
  }

  async unlinkNodes(edgeId: string): Promise<void> {
    await this.session.run(
      `
      MATCH ()-[r]->()
      WHERE elementId(r) = $edgeId
      DELETE r
      `,
      { edgeId }
    );
  }

  async close(): Promise<void> {
    await this.session.close();
  }

  /**
   * Ingest a research paper into the knowledge graph.
   * Creates Paper node, Author nodes, and relationships between them.
   */
  async ingestPaper(paper: {
    id: string;
    title: string;
    authors: string[];
    abstract: string;
    source: string;
    url?: string;
    arxivId?: string;
    doi?: string;
    projectId: string;
  }): Promise<{ paperId: string; authorIds: string[] }> {
    // Create Paper node
    const paperResult = await this.session.run(
      `
      MERGE (p:Paper {externalId: $externalId})
      ON CREATE SET
        p.label = $title,
        p.title = $title,
        p.abstract = $abstract,
        p.source = $source,
        p.url = $url,
        p.arxivId = $arxivId,
        p.doi = $doi,
        p.projectId = $projectId,
        p.createdAt = datetime()
      ON MATCH SET
        p.title = $title,
        p.abstract = $abstract,
        p.updatedAt = datetime()
      RETURN elementId(p) AS paperId
      `,
      {
        externalId: paper.id,
        title: paper.title,
        abstract: paper.abstract,
        source: paper.source,
        url: paper.url ?? null,
        arxivId: paper.arxivId ?? null,
        doi: paper.doi ?? null,
        projectId: paper.projectId,
      }
    );

    const paperId = paperResult.records[0].get('paperId') as string;
    const authorIds: string[] = [];

    // Create Author nodes and relationships
    for (const authorName of paper.authors) {
      const authorResult = await this.session.run(
        `
        MERGE (a:Author {name: $name})
        ON CREATE SET a.label = $name, a.createdAt = datetime()
        WITH a
        MATCH (p:Paper {externalId: $paperId})
        MERGE (a)-[r:AUTHORED]->(p)
        ON CREATE SET r.createdAt = datetime()
        RETURN elementId(a) AS authorId
        `,
        { name: authorName, paperId: paper.id }
      );
      authorIds.push(authorResult.records[0].get('authorId') as string);
    }

    // Extract key concepts from title and abstract for knowledge graph
    const concepts = this.extractConcepts(paper.title, paper.abstract);
    for (const concept of concepts) {
      await this.session.run(
        `
        MERGE (c:Concept {name: $name})
        ON CREATE SET c.label = $name, c.createdAt = datetime()
        WITH c
        MATCH (p:Paper {externalId: $paperId})
        MERGE (p)-[r:DISCUSSES]->(c)
        ON CREATE SET r.createdAt = datetime()
        `,
        { name: concept, paperId: paper.id }
      );
    }

    return { paperId, authorIds };
  }

  /**
   * Extract physics concepts from text for knowledge graph.
   * This is a simple keyword-based extraction - could be enhanced with NLP.
   */
  private extractConcepts(title: string, abstract: string): string[] {
    const text = `${title} ${abstract}`.toLowerCase();
    const concepts: Set<string> = new Set();

    // Physics concepts to look for
    const physicsTerms = [
      'casimir effect', 'casimir force', 'casimir energy',
      'quantum field theory', 'quantum electrodynamics', 'qed',
      'vacuum fluctuations', 'zero-point energy', 'vacuum energy',
      'electromagnetic field', 'photon', 'virtual particles',
      'dielectric', 'metamaterial', 'nanostructure',
      'fdtd', 'finite-difference time-domain',
      'lifshitz theory', 'lifshitz formula',
      'van der waals', 'dispersion forces',
      'proximity force approximation', 'pfa',
      'retardation', 'non-retarded limit',
      'thermal corrections', 'finite temperature',
      'drude model', 'plasma model',
      'perfect conductor', 'ideal metal',
      'parallel plates', 'sphere-plate', 'cylinder',
      'boundary conditions', 'green function',
      'scattering theory', 'worldline numerics',
    ];

    for (const term of physicsTerms) {
      if (text.includes(term)) {
        // Capitalize properly for display
        concepts.add(term.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
      }
    }

    return Array.from(concepts).slice(0, 10); // Limit to 10 concepts per paper
  }

  /**
   * Get papers and their relationships for a specific project
   */
  async getProjectGraph(projectId: string): Promise<GraphData> {
    const result = await this.session.run(
      `
      MATCH (p:Paper {projectId: $projectId})
      OPTIONAL MATCH (p)-[r]-(n)
      WITH COLLECT(DISTINCT p) + COLLECT(DISTINCT n) AS allNodes, COLLECT(DISTINCT r) AS rels
      UNWIND allNodes AS node
      WITH COLLECT(DISTINCT {
        id: elementId(node),
        label: COALESCE(node.label, node.name, node.title, 'Unknown'),
        type: labels(node)[0],
        properties: properties(node)
      }) AS nodes, rels
      RETURN nodes,
        [rel IN rels WHERE rel IS NOT NULL | {
          id: elementId(rel),
          source: elementId(startNode(rel)),
          target: elementId(endNode(rel)),
          type: type(rel),
          properties: properties(rel)
        }] AS edges
      `,
      { projectId }
    );

    if (result.records.length === 0) {
      return { nodes: [], edges: [] };
    }

    const record = result.records[0];
    return {
      nodes: record.get('nodes') ?? [],
      edges: record.get('edges') ?? [],
    };
  }

  /**
   * Search the knowledge graph for papers and related entities
   */
  async semanticSearch(query: string, limit: number = 10): Promise<{
    papers: Array<{ id: string; title: string; abstract: string; authors: string[] }>;
    concepts: Array<{ name: string; paperCount: number }>;
  }> {
    // Search for papers matching the query
    const paperResult = await this.session.run(
      `
      MATCH (p:Paper)
      WHERE toLower(p.title) CONTAINS toLower($query)
         OR toLower(p.abstract) CONTAINS toLower($query)
      OPTIONAL MATCH (a:Author)-[:AUTHORED]->(p)
      WITH p, COLLECT(a.name) AS authors
      RETURN {
        id: p.externalId,
        title: p.title,
        abstract: p.abstract,
        authors: authors
      } AS paper
      LIMIT $limit
      `,
      { query, limit: neo4j.int(limit) }
    );

    // Search for related concepts
    const conceptResult = await this.session.run(
      `
      MATCH (c:Concept)
      WHERE toLower(c.name) CONTAINS toLower($query)
      OPTIONAL MATCH (p:Paper)-[:DISCUSSES]->(c)
      WITH c, COUNT(p) AS paperCount
      RETURN {
        name: c.name,
        paperCount: paperCount
      } AS concept
      ORDER BY paperCount DESC
      LIMIT $limit
      `,
      { query, limit: neo4j.int(limit) }
    );

    return {
      papers: paperResult.records.map(r => r.get('paper')),
      concepts: conceptResult.records.map(r => r.get('concept')),
    };
  }
}

export function createKnowledgeGraphService(): KnowledgeGraphService {
  return new KnowledgeGraphService();
}

/**
 * Initialize Neo4j with vacuum energy schema.
 * This should be called once on application startup.
 * Idempotent - safe to run multiple times.
 */
export async function initializeNeo4jSchema(): Promise<void> {
  const session = getNeo4jSession();

  try {
    console.log('Initializing Neo4j schema...');

    // Create constraints (idempotent with IF NOT EXISTS)
    const constraints = [
      'CREATE CONSTRAINT vacuum_field_id IF NOT EXISTS FOR (v:VacuumField) REQUIRE v.id IS UNIQUE',
      'CREATE CONSTRAINT vacuum_state_id IF NOT EXISTS FOR (s:VacuumState) REQUIRE s.id IS UNIQUE',
      'CREATE CONSTRAINT mass_entity_id IF NOT EXISTS FOR (m:MassEntity) REQUIRE m.id IS UNIQUE',
      'CREATE CONSTRAINT spacetime_metric_id IF NOT EXISTS FOR (g:SpacetimeMetric) REQUIRE g.id IS UNIQUE',
      'CREATE CONSTRAINT warp_config_id IF NOT EXISTS FOR (w:WarpConfiguration) REQUIRE w.id IS UNIQUE',
      'CREATE CONSTRAINT experiment_id IF NOT EXISTS FOR (e:Experiment) REQUIRE e.id IS UNIQUE',
      'CREATE CONSTRAINT simulation_id IF NOT EXISTS FOR (s:Simulation) REQUIRE s.id IS UNIQUE',
      'CREATE CONSTRAINT result_id IF NOT EXISTS FOR (r:SimulationResult) REQUIRE r.id IS UNIQUE',
    ];

    for (const constraint of constraints) {
      try {
        await session.run(constraint);
      } catch (err) {
        // Ignore if constraint already exists
      }
    }

    // Create indexes (idempotent with IF NOT EXISTS)
    const indexes = [
      'CREATE INDEX vacuum_field_type IF NOT EXISTS FOR (v:VacuumField) ON (v.type)',
      'CREATE INDEX experiment_type IF NOT EXISTS FOR (e:Experiment) ON (e.type)',
      'CREATE INDEX simulation_status IF NOT EXISTS FOR (s:Simulation) ON (s.status)',
    ];

    for (const index of indexes) {
      try {
        await session.run(index);
      } catch (err) {
        // Ignore if index already exists
      }
    }

    // Create core vacuum entities (MERGE to be idempotent)
    await session.run(`
      MERGE (v:VacuumField {id: 'vacuum_substrate'})
      ON CREATE SET
        v.name = 'Quantum Vacuum Substrate',
        v.description = 'The fundamental vacuum field - the substrate from which all phenomena emerge',
        v.base_energy_density = 0.0,
        v.fluctuation_speed = 299792458.0,
        v.created_at = datetime()
    `);

    // Vacuum states
    await session.run(`
      MERGE (s:VacuumState {id: 'unperturbed'})
      ON CREATE SET
        s.name = 'Unperturbed',
        s.energy_relative_to_base = 0.0,
        s.description = 'Ambient vacuum state - the reference point'
    `);

    await session.run(`
      MERGE (s:VacuumState {id: 'suppressed'})
      ON CREATE SET
        s.name = 'Suppressed (Casimir)',
        s.energy_relative_to_base = -1.0,
        s.description = 'Casimir-suppressed vacuum - energy lower than ambient',
        s.mechanism = 'Mode exclusion between conducting boundaries'
    `);

    await session.run(`
      MERGE (s:VacuumState {id: 'enhanced'})
      ON CREATE SET
        s.name = 'Enhanced (Excited)',
        s.energy_relative_to_base = 1.0,
        s.description = 'Excited vacuum state - energy higher than ambient',
        s.mechanism = 'Dynamic Casimir effect or energy injection'
    `);

    // Spacetime metrics
    await session.run(`
      MERGE (g:SpacetimeMetric {id: 'minkowski'})
      ON CREATE SET
        g.name = 'Minkowski Metric',
        g.type = 'flat',
        g.signature = '(-,+,+,+)',
        g.curvature_scalar = 0.0,
        g.description = 'Flat spacetime - no curvature'
    `);

    await session.run(`
      MERGE (g:SpacetimeMetric {id: 'schwarzschild'})
      ON CREATE SET
        g.name = 'Schwarzschild Metric',
        g.type = 'curved',
        g.signature = '(-,+,+,+)',
        g.description = 'Spherically symmetric curved spacetime around a mass'
    `);

    await session.run(`
      MERGE (g:SpacetimeMetric {id: 'alcubierre'})
      ON CREATE SET
        g.name = 'Alcubierre Warp Metric',
        g.type = 'warp',
        g.signature = '(-,+,+,+)',
        g.description = 'Warp bubble metric allowing effective FTL travel',
        g.year_proposed = 1994
    `);

    // Warp configurations
    await session.run(`
      MERGE (w:WarpConfiguration {id: 'alcubierre_spherical'})
      ON CREATE SET
        w.name = 'Alcubierre Spherical Bubble',
        w.geometry_type = 'spherical',
        w.description = 'Original Alcubierre spherical warp bubble',
        w.energy_requirement = 'astronomical',
        w.exotic_matter_required = true
    `);

    await session.run(`
      MERGE (w:WarpConfiguration {id: 'white_toroidal'})
      ON CREATE SET
        w.name = 'White Toroidal Optimization',
        w.geometry_type = 'toroidal',
        w.description = 'Harold White optimization using toroidal geometry',
        w.energy_reduction_factor = 'orders of magnitude',
        w.year_proposed = 2011
    `);

    // Create relationships (MERGE to be idempotent)
    await session.run(`
      MATCH (v:VacuumField {id: 'vacuum_substrate'})
      MATCH (s:VacuumState)
      MERGE (v)-[:HAS_STATE]->(s)
    `);

    await session.run(`
      MATCH (s:VacuumState {id: 'unperturbed'})
      MATCH (g:SpacetimeMetric {id: 'minkowski'})
      MERGE (s)-[:CORRESPONDS_TO {description: 'Flat vacuum = flat spacetime'}]->(g)
    `);

    await session.run(`
      MATCH (g:SpacetimeMetric {id: 'alcubierre'})
      MATCH (w:WarpConfiguration)
      WHERE w.geometry_type IN ['spherical', 'toroidal']
      MERGE (w)-[:IMPLEMENTS]->(g)
    `);

    console.log('Neo4j schema initialized successfully');
  } finally {
    await session.close();
  }
}
