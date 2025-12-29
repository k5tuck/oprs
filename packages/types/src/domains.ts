/**
 * OPRS Domain System
 *
 * Provides a generalized framework for multi-domain research:
 * - Physics (Casimir, fusion, fluid dynamics, quantum)
 * - Biology (DNA, proteins, physiology, ecology)
 * - Chemistry (molecular, reactions, materials)
 *
 * Each domain provides:
 * - Ontology templates (entity types, relationship types)
 * - Simulation adapters (specific computational engines)
 * - Visualization presets (1D, 2D, 3D rendering configs)
 * - Concept extractors (domain-specific NLP)
 */

// ============================================================================
// DOMAIN DEFINITIONS
// ============================================================================

export type DomainId =
  | 'physics'
  | 'biology'
  | 'chemistry'
  | 'materials_science'
  | 'earth_science'
  | 'interdisciplinary';

export type SubdomainId =
  // Physics
  | 'quantum_mechanics'
  | 'electromagnetism'
  | 'thermodynamics'
  | 'relativity'
  | 'classical_mechanics'
  | 'optics'
  | 'plasma_physics'
  | 'fluid_dynamics'
  | 'condensed_matter'
  | 'particle_physics'
  | 'astrophysics'
  // Biology
  | 'molecular_biology'
  | 'genetics'
  | 'cell_biology'
  | 'physiology'
  | 'neuroscience'
  | 'ecology'
  | 'evolutionary_biology'
  | 'bioinformatics'
  | 'structural_biology'
  | 'systems_biology'
  // Chemistry
  | 'organic_chemistry'
  | 'inorganic_chemistry'
  | 'physical_chemistry'
  | 'analytical_chemistry'
  | 'biochemistry'
  | 'computational_chemistry'
  | 'materials_chemistry'
  | 'electrochemistry'
  // Materials Science
  | 'nanomaterials'
  | 'polymers'
  | 'ceramics'
  | 'metals'
  | 'composites'
  // Earth Science
  | 'geology'
  | 'meteorology'
  | 'oceanography'
  | 'climate_science';

export interface Domain {
  id: DomainId;
  name: string;
  description: string;
  icon: string;
  color: string;
  subdomains: Subdomain[];
  ontologyTemplate: OntologyTemplate;
  simulationTypes: SimulationType[];
  visualizationPresets: VisualizationPreset[];
  conceptExtractorConfig: ConceptExtractorConfig;
}

export interface Subdomain {
  id: SubdomainId;
  name: string;
  parentDomain: DomainId;
  description: string;
  keywords: string[];
}

// ============================================================================
// ONTOLOGY TEMPLATES (Knowledge Graph Schema)
// ============================================================================

export interface OntologyTemplate {
  id: string;
  name: string;
  domain: DomainId;
  version: string;

  // Entity types for this domain
  entityTypes: EntityTypeDefinition[];

  // Relationship types between entities
  relationshipTypes: RelationshipTypeDefinition[];

  // Property schemas for entities
  propertySchemas: PropertySchema[];

  // Inference rules for deriving relationships
  inferenceRules: InferenceRule[];
}

export interface EntityTypeDefinition {
  id: string;
  name: string;
  description: string;
  category: 'concept' | 'entity' | 'process' | 'property' | 'measurement' | 'structure';
  icon: string;
  color: string;
  properties: PropertyDefinition[];
  // Universal types that apply across all domains
  isUniversal?: boolean;
}

export interface PropertyDefinition {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'date' | 'unit_value';
  unit?: string;
  required?: boolean;
  description?: string;
}

export interface RelationshipTypeDefinition {
  id: string;
  name: string;
  description: string;
  fromEntityTypes: string[];
  toEntityTypes: string[];
  properties?: PropertyDefinition[];
  isDirected: boolean;
  // Semantic meaning
  semanticType: 'causes' | 'contains' | 'transforms' | 'measures' | 'describes' | 'contradicts' | 'supports' | 'requires' | 'produces' | 'inhibits' | 'catalyzes' | 'binds' | 'interacts';
}

export interface PropertySchema {
  entityType: string;
  properties: Record<string, {
    type: string;
    validation?: string;
    units?: string[];
  }>;
}

export interface InferenceRule {
  id: string;
  name: string;
  description: string;
  // Cypher-like pattern for triggering
  pattern: string;
  // Relationship to create
  inference: string;
  confidence: number;
}

// ============================================================================
// SIMULATION SYSTEM
// ============================================================================

export type SimulationCategory =
  | 'electromagnetic'
  | 'quantum'
  | 'molecular_dynamics'
  | 'fluid'
  | 'structural'
  | 'kinetic'
  | 'monte_carlo'
  | 'agent_based'
  | 'finite_element'
  | 'spectroscopic';

export interface SimulationType {
  id: string;
  name: string;
  category: SimulationCategory;
  domain: DomainId;
  subdomains: SubdomainId[];
  description: string;

  // Engine configuration
  engine: SimulationEngine;

  // Parameter schema
  parameterSchema: SimulationParameterSchema;

  // Output schema
  outputSchema: SimulationOutputSchema;

  // Visualization mappings
  visualizationMappings: VisualizationMapping[];
}

export interface SimulationEngine {
  type: 'internal' | 'external_api' | 'container' | 'wasm';
  endpoint?: string;
  containerImage?: string;
  wasmModule?: string;
  timeout?: number;

  // Capability flags
  supports2D: boolean;
  supports3D: boolean;
  supportsTimeSeries: boolean;
  supportsParameterSweep: boolean;
}

export interface SimulationParameterSchema {
  parameters: SimulationParameter[];
  presets?: Record<string, Record<string, unknown>>;
}

export interface SimulationParameter {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'enum' | 'array' | 'object' | 'file';
  label: string;
  description?: string;
  required?: boolean;
  default?: unknown;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: Array<{ value: string; label: string }>;
  group?: string;
}

export interface SimulationOutputSchema {
  fields: SimulationOutputField[];
  timeSeries?: boolean;
  dimensions: 0 | 1 | 2 | 3;
}

export interface SimulationOutputField {
  name: string;
  type: 'scalar' | 'vector' | 'tensor' | 'mesh' | 'trajectory' | 'spectrum' | 'image' | 'matrix';
  unit?: string;
  description?: string;
}

export interface VisualizationMapping {
  outputField: string;
  visualizationType: VisualizationType;
  defaultConfig: Record<string, unknown>;
}

// ============================================================================
// VISUALIZATION SYSTEM
// ============================================================================

export type VisualizationType =
  // 1D Visualizations
  | 'line_chart'
  | 'bar_chart'
  | 'histogram'
  | 'spectrum'
  | 'time_series'
  // 2D Visualizations
  | 'heatmap'
  | 'contour'
  | 'vector_field_2d'
  | 'scatter_2d'
  | 'density_2d'
  | 'streamlines_2d'
  | 'phase_diagram'
  // 3D Visualizations
  | 'surface_3d'
  | 'volume_render'
  | 'isosurface'
  | 'vector_field_3d'
  | 'point_cloud'
  | 'mesh_3d'
  | 'streamlines_3d'
  // Specialized
  | 'molecular_structure'
  | 'protein_ribbon'
  | 'dna_helix'
  | 'reaction_network'
  | 'phylogenetic_tree'
  | 'neural_network'
  | 'circuit_diagram'
  | 'crystal_structure'
  // Graph/Network
  | 'force_directed_graph'
  | 'hierarchical_graph'
  | 'sankey'
  | 'chord_diagram';

export interface VisualizationPreset {
  id: string;
  name: string;
  type: VisualizationType;
  domain: DomainId;
  description: string;

  // Default configuration
  config: VisualizationConfig;

  // Data requirements
  dataRequirements: DataRequirement[];

  // Rendering engine
  renderer: 'vtk' | 'three' | 'd3' | 'plotly' | 'ngl' | 'molstar' | 'custom';
}

export interface VisualizationConfig {
  // Color schemes
  colorMap?: string;
  colorRange?: [number, number];
  backgroundColor?: string;

  // Camera/View
  cameraPosition?: [number, number, number];
  cameraTarget?: [number, number, number];
  projection?: 'perspective' | 'orthographic';

  // Rendering options
  opacity?: number;
  wireframe?: boolean;
  lighting?: boolean;
  shadows?: boolean;

  // Axes/Labels
  showAxes?: boolean;
  axisLabels?: { x?: string; y?: string; z?: string };
  showLegend?: boolean;

  // Animation
  animate?: boolean;
  animationSpeed?: number;

  // Domain-specific
  [key: string]: unknown;
}

export interface DataRequirement {
  field: string;
  type: 'array' | 'matrix' | 'points' | 'mesh' | 'graph';
  dimensions?: number[];
  description: string;
}

// ============================================================================
// CONCEPT EXTRACTION
// ============================================================================

export interface ConceptExtractorConfig {
  domain: DomainId;

  // Keyword lists for this domain
  keywords: DomainKeywords;

  // Named entity patterns
  entityPatterns: EntityPattern[];

  // Relationship patterns
  relationshipPatterns: RelationshipPattern[];

  // External ontology mappings (e.g., Gene Ontology, ChEBI)
  externalOntologies: ExternalOntologyMapping[];
}

export interface DomainKeywords {
  concepts: string[];
  processes: string[];
  measurements: string[];
  techniques: string[];
  materials: string[];
  organisms?: string[];
  molecules?: string[];
}

export interface EntityPattern {
  name: string;
  pattern: string; // Regex pattern
  entityType: string;
  extractGroups?: Record<string, string>;
}

export interface RelationshipPattern {
  name: string;
  pattern: string;
  fromEntity: string;
  toEntity: string;
  relationshipType: string;
}

export interface ExternalOntologyMapping {
  id: string;
  name: string;
  url: string;
  prefix: string;
  // How to map extracted concepts to external IDs
  mappingStrategy: 'exact' | 'fuzzy' | 'api_lookup';
}

// ============================================================================
// PROJECT DOMAIN CONFIGURATION
// ============================================================================

export interface ProjectDomainConfig {
  projectId: string;
  primaryDomain: DomainId;
  subdomains: SubdomainId[];

  // Customizations to the base ontology
  customEntityTypes: EntityTypeDefinition[];
  customRelationshipTypes: RelationshipTypeDefinition[];

  // Which simulation types are enabled
  enabledSimulations: string[];

  // Visualization preferences
  visualizationPreferences: Record<string, VisualizationConfig>;

  // Additional keywords for concept extraction
  additionalKeywords: DomainKeywords;

  // External data sources
  externalSources: ExternalDataSource[];
}

export interface ExternalDataSource {
  id: string;
  name: string;
  type: 'api' | 'database' | 'file';
  url?: string;
  credentials?: string; // Reference to secrets
  syncEnabled: boolean;
  syncInterval?: number;
}

// ============================================================================
// UNIT SYSTEM
// ============================================================================

export interface UnitSystem {
  domain: DomainId;
  baseUnits: Record<string, string>;
  derivedUnits: DerivedUnit[];
  conversions: UnitConversion[];
  displayPreferences: Record<string, string>;
}

export interface DerivedUnit {
  name: string;
  symbol: string;
  expression: string; // e.g., "m/s^2"
  siEquivalent?: string;
}

export interface UnitConversion {
  from: string;
  to: string;
  factor: number;
  offset?: number;
}
