/**
 * Domain Registry
 *
 * Complete definitions for Physics, Biology, and Chemistry domains
 * including ontology templates, simulation types, and visualization presets
 */

import type {
  Domain,
  DomainId,
  Subdomain,
  SubdomainId,
  OntologyTemplate,
  EntityTypeDefinition,
  RelationshipTypeDefinition,
  SimulationType,
  VisualizationPreset,
  ConceptExtractorConfig,
} from './domains';

// ============================================================================
// UNIVERSAL ENTITY TYPES (shared across all domains)
// ============================================================================

const universalEntityTypes: EntityTypeDefinition[] = [
  {
    id: 'paper',
    name: 'Research Paper',
    description: 'Published scientific paper or preprint',
    category: 'entity',
    icon: 'file-text',
    color: '#3b82f6',
    isUniversal: true,
    properties: [
      { name: 'title', type: 'string', required: true },
      { name: 'authors', type: 'array', required: true },
      { name: 'abstract', type: 'string' },
      { name: 'doi', type: 'string' },
      { name: 'arxivId', type: 'string' },
      { name: 'publishedDate', type: 'date' },
      { name: 'journal', type: 'string' },
      { name: 'citations', type: 'number' },
    ],
  },
  {
    id: 'author',
    name: 'Author',
    description: 'Researcher or author of publications',
    category: 'entity',
    icon: 'user',
    color: '#8b5cf6',
    isUniversal: true,
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'orcid', type: 'string' },
      { name: 'affiliation', type: 'string' },
      { name: 'email', type: 'string' },
    ],
  },
  {
    id: 'equation',
    name: 'Equation',
    description: 'Mathematical or scientific equation',
    category: 'concept',
    icon: 'function-square',
    color: '#f59e0b',
    isUniversal: true,
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'latex', type: 'string', required: true },
      { name: 'variables', type: 'array' },
      { name: 'constants', type: 'array' },
      { name: 'domain', type: 'string' },
    ],
  },
  {
    id: 'experiment',
    name: 'Experiment',
    description: 'Scientific experiment or study',
    category: 'process',
    icon: 'flask',
    color: '#10b981',
    isUniversal: true,
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'methodology', type: 'string' },
      { name: 'results', type: 'object' },
      { name: 'date', type: 'date' },
    ],
  },
  {
    id: 'hypothesis',
    name: 'Hypothesis',
    description: 'Scientific hypothesis or conjecture',
    category: 'concept',
    icon: 'lightbulb',
    color: '#eab308',
    isUniversal: true,
    properties: [
      { name: 'statement', type: 'string', required: true },
      { name: 'status', type: 'string' },
      { name: 'confidence', type: 'number' },
      { name: 'evidence', type: 'array' },
    ],
  },
];

const universalRelationshipTypes: RelationshipTypeDefinition[] = [
  {
    id: 'authored',
    name: 'AUTHORED',
    description: 'Author wrote a paper',
    fromEntityTypes: ['author'],
    toEntityTypes: ['paper'],
    isDirected: true,
    semanticType: 'produces',
  },
  {
    id: 'cites',
    name: 'CITES',
    description: 'Paper cites another paper',
    fromEntityTypes: ['paper'],
    toEntityTypes: ['paper'],
    isDirected: true,
    semanticType: 'supports',
  },
  {
    id: 'discusses',
    name: 'DISCUSSES',
    description: 'Paper discusses a concept',
    fromEntityTypes: ['paper'],
    toEntityTypes: ['*'],
    isDirected: true,
    semanticType: 'describes',
  },
  {
    id: 'contradicts',
    name: 'CONTRADICTS',
    description: 'Finding contradicts another finding',
    fromEntityTypes: ['paper', 'hypothesis', 'experiment'],
    toEntityTypes: ['paper', 'hypothesis', 'experiment'],
    isDirected: false,
    semanticType: 'contradicts',
  },
  {
    id: 'supports',
    name: 'SUPPORTS',
    description: 'Evidence supports a hypothesis',
    fromEntityTypes: ['paper', 'experiment'],
    toEntityTypes: ['hypothesis'],
    isDirected: true,
    semanticType: 'supports',
  },
  {
    id: 'uses_equation',
    name: 'USES_EQUATION',
    description: 'Paper or experiment uses an equation',
    fromEntityTypes: ['paper', 'experiment'],
    toEntityTypes: ['equation'],
    isDirected: true,
    semanticType: 'requires',
  },
];

// ============================================================================
// PHYSICS DOMAIN
// ============================================================================

const physicsEntityTypes: EntityTypeDefinition[] = [
  // Quantum/Vacuum Physics
  {
    id: 'vacuum_field',
    name: 'Vacuum Field',
    description: 'Quantum vacuum field configuration',
    category: 'entity',
    icon: 'waves',
    color: '#06b6d4',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'energy_density', type: 'unit_value', unit: 'J/m³' },
      { name: 'fluctuation_amplitude', type: 'number' },
    ],
  },
  {
    id: 'particle',
    name: 'Particle',
    description: 'Elementary or composite particle',
    category: 'entity',
    icon: 'atom',
    color: '#ec4899',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'mass', type: 'unit_value', unit: 'eV/c²' },
      { name: 'charge', type: 'number' },
      { name: 'spin', type: 'number' },
      { name: 'isComposite', type: 'boolean' },
    ],
  },
  {
    id: 'force_field',
    name: 'Force Field',
    description: 'Physical force field (EM, gravitational, etc.)',
    category: 'entity',
    icon: 'magnet',
    color: '#f97316',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'type', type: 'string' },
      { name: 'strength', type: 'unit_value' },
      { name: 'range', type: 'unit_value', unit: 'm' },
    ],
  },
  {
    id: 'spacetime_metric',
    name: 'Spacetime Metric',
    description: 'Spacetime geometry description',
    category: 'structure',
    icon: 'grid-3x3',
    color: '#6366f1',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'signature', type: 'string' },
      { name: 'curvature', type: 'number' },
      { name: 'isFlat', type: 'boolean' },
    ],
  },
  {
    id: 'material',
    name: 'Material',
    description: 'Physical material with properties',
    category: 'entity',
    icon: 'box',
    color: '#78716c',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'permittivity', type: 'number' },
      { name: 'permeability', type: 'number' },
      { name: 'conductivity', type: 'unit_value', unit: 'S/m' },
      { name: 'plasmaFrequency', type: 'unit_value', unit: 'Hz' },
    ],
  },
  {
    id: 'physical_constant',
    name: 'Physical Constant',
    description: 'Fundamental physical constant',
    category: 'property',
    icon: 'hash',
    color: '#a855f7',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'symbol', type: 'string', required: true },
      { name: 'value', type: 'number', required: true },
      { name: 'unit', type: 'string' },
      { name: 'uncertainty', type: 'number' },
    ],
  },
  {
    id: 'physical_phenomenon',
    name: 'Physical Phenomenon',
    description: 'Observable physical phenomenon',
    category: 'process',
    icon: 'sparkles',
    color: '#14b8a6',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'description', type: 'string' },
      { name: 'scaleDependence', type: 'string' },
    ],
  },
];

const physicsRelationshipTypes: RelationshipTypeDefinition[] = [
  {
    id: 'mediates',
    name: 'MEDIATES',
    description: 'Particle mediates a force',
    fromEntityTypes: ['particle'],
    toEntityTypes: ['force_field'],
    isDirected: true,
    semanticType: 'causes',
  },
  {
    id: 'emerges_from',
    name: 'EMERGES_FROM',
    description: 'Phenomenon emerges from underlying physics',
    fromEntityTypes: ['physical_phenomenon'],
    toEntityTypes: ['vacuum_field', 'force_field', 'particle'],
    isDirected: true,
    semanticType: 'causes',
  },
  {
    id: 'couples_to',
    name: 'COUPLES_TO',
    description: 'Field couples to matter or other fields',
    fromEntityTypes: ['force_field', 'vacuum_field'],
    toEntityTypes: ['particle', 'material'],
    isDirected: false,
    semanticType: 'interacts',
  },
  {
    id: 'describes_geometry',
    name: 'DESCRIBES_GEOMETRY',
    description: 'Metric describes spacetime geometry',
    fromEntityTypes: ['spacetime_metric'],
    toEntityTypes: ['vacuum_field'],
    isDirected: true,
    semanticType: 'describes',
  },
  {
    id: 'governed_by',
    name: 'GOVERNED_BY',
    description: 'Phenomenon governed by equation',
    fromEntityTypes: ['physical_phenomenon'],
    toEntityTypes: ['equation'],
    isDirected: true,
    semanticType: 'requires',
  },
];

const physicsSimulationTypes: SimulationType[] = [
  {
    id: 'casimir_parallel_plate',
    name: 'Casimir Parallel Plate',
    category: 'quantum',
    domain: 'physics',
    subdomains: ['quantum_mechanics', 'electromagnetism'],
    description: 'Calculate Casimir force between parallel conducting plates',
    engine: {
      type: 'external_api',
      endpoint: '/api/v1/casimir/parallel-plate',
      supports2D: false,
      supports3D: true,
      supportsTimeSeries: false,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'gap_nm', type: 'number', label: 'Gap Distance', description: 'Distance between plates', required: true, min: 1, max: 10000, unit: 'nm', group: 'geometry' },
        { name: 'material', type: 'enum', label: 'Material', description: 'Plate material', required: true, options: [{ value: 'perfect_conductor', label: 'Perfect Conductor' }, { value: 'gold', label: 'Gold' }, { value: 'aluminum', label: 'Aluminum' }], group: 'material' },
        { name: 'temperature_k', type: 'number', label: 'Temperature', description: 'System temperature', required: false, min: 0, max: 1000, unit: 'K', default: 0, group: 'conditions' },
      ],
      presets: {
        'room_temperature': { gap_nm: 100, material: 'gold', temperature_k: 300 },
        'cryogenic': { gap_nm: 100, material: 'aluminum', temperature_k: 4 },
      },
    },
    outputSchema: {
      fields: [
        { name: 'force_per_area_pa', type: 'scalar', unit: 'Pa', description: 'Casimir pressure' },
        { name: 'energy_per_area_j_m2', type: 'scalar', unit: 'J/m²', description: 'Casimir energy density' },
      ],
      dimensions: 0,
    },
    visualizationMappings: [
      { outputField: 'force_per_area_pa', visualizationType: 'bar_chart', defaultConfig: { colorMap: 'viridis' } },
    ],
  },
  {
    id: 'fdtd_electromagnetic',
    name: 'FDTD Electromagnetic',
    category: 'electromagnetic',
    domain: 'physics',
    subdomains: ['electromagnetism', 'optics'],
    description: 'Finite-Difference Time-Domain electromagnetic simulation',
    engine: {
      type: 'external_api',
      endpoint: '/api/v1/fdtd/run',
      supports2D: true,
      supports3D: true,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'nx', type: 'number', label: 'Grid X', description: 'Grid points in X', required: true, min: 10, max: 500, group: 'grid' },
        { name: 'ny', type: 'number', label: 'Grid Y', description: 'Grid points in Y', required: true, min: 10, max: 500, group: 'grid' },
        { name: 'nz', type: 'number', label: 'Grid Z', description: 'Grid points in Z', required: false, min: 1, max: 100, default: 1, group: 'grid' },
        { name: 'dx_nm', type: 'number', label: 'Cell Size', description: 'Spatial resolution', required: true, min: 1, max: 1000, unit: 'nm', group: 'grid' },
        { name: 'steps', type: 'number', label: 'Time Steps', description: 'Number of time steps', required: true, min: 100, max: 10000, group: 'time' },
        { name: 'boundary', type: 'enum', label: 'Boundary', description: 'Boundary condition', required: false, options: [{ value: 'abc', label: 'Absorbing' }, { value: 'pec', label: 'Perfect Electric Conductor' }, { value: 'pmc', label: 'Perfect Magnetic Conductor' }, { value: 'periodic', label: 'Periodic' }], default: 'abc', group: 'conditions' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'e_field', type: 'vector', description: 'Electric field distribution' },
        { name: 'h_field', type: 'vector', description: 'Magnetic field distribution' },
        { name: 'energy_density', type: 'scalar', unit: 'J/m³', description: 'EM energy density' },
        { name: 'center_field_history', type: 'trajectory', description: 'Field evolution at center' },
      ],
      timeSeries: true,
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'e_field', visualizationType: 'vector_field_3d', defaultConfig: { colorMap: 'coolToWarm' } },
      { outputField: 'energy_density', visualizationType: 'volume_render', defaultConfig: { colorMap: 'plasma' } },
      { outputField: 'center_field_history', visualizationType: 'time_series', defaultConfig: {} },
    ],
  },
  {
    id: 'fusion_reactor',
    name: 'Fusion Reactor',
    category: 'electromagnetic',
    domain: 'physics',
    subdomains: ['plasma_physics', 'thermodynamics'],
    description: 'Fusion plasma confinement simulation',
    engine: {
      type: 'internal',
      supports2D: false,
      supports3D: true,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'reactor_type', type: 'enum', label: 'Reactor Type', required: true, options: [{ value: 'tokamak', label: 'Tokamak' }, { value: 'stellarator', label: 'Stellarator' }, { value: 'icf', label: 'ICF' }], group: 'geometry' },
        { name: 'temperature_kev', type: 'number', label: 'Temperature', min: 1, max: 100, unit: 'keV', required: true, group: 'plasma' },
        { name: 'density', type: 'number', label: 'Density', min: 0.1, max: 10, unit: '10²⁰ m⁻³', required: true, group: 'plasma' },
        { name: 'magnetic_field', type: 'number', label: 'Magnetic Field', min: 0.5, max: 20, unit: 'T', required: true, group: 'confinement' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'triple_product', type: 'scalar', description: 'Lawson triple product' },
        { name: 'q_factor', type: 'scalar', description: 'Energy gain factor' },
        { name: 'fusion_power', type: 'scalar', unit: 'MW', description: 'Fusion power output' },
        { name: 'plasma_shape', type: 'mesh', description: '3D plasma geometry' },
      ],
      timeSeries: true,
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'plasma_shape', visualizationType: 'mesh_3d', defaultConfig: { colorMap: 'inferno', opacity: 0.7 } },
    ],
  },
  {
    id: 'fluid_dynamics',
    name: 'Fluid Dynamics',
    category: 'fluid',
    domain: 'physics',
    subdomains: ['fluid_dynamics', 'thermodynamics'],
    description: 'Computational fluid dynamics simulation',
    engine: {
      type: 'container',
      containerImage: 'openfoam/openfoam',
      supports2D: true,
      supports3D: true,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'solver', type: 'enum', label: 'Solver', required: true, options: [{ value: 'simpleFoam', label: 'Steady-State' }, { value: 'pisoFoam', label: 'Transient' }, { value: 'interFoam', label: 'Multiphase' }], group: 'solver' },
        { name: 'viscosity', type: 'number', label: 'Kinematic Viscosity', unit: 'm²/s', required: true, group: 'fluid' },
        { name: 'density', type: 'number', label: 'Density', unit: 'kg/m³', required: true, group: 'fluid' },
        { name: 'inlet_velocity', type: 'number', label: 'Inlet Velocity', unit: 'm/s', required: true, group: 'boundary' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'velocity', type: 'vector', description: 'Velocity field' },
        { name: 'pressure', type: 'scalar', unit: 'Pa', description: 'Pressure field' },
        { name: 'vorticity', type: 'vector', description: 'Vorticity field' },
        { name: 'streamlines', type: 'trajectory', description: 'Flow streamlines' },
      ],
      timeSeries: true,
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'velocity', visualizationType: 'vector_field_3d', defaultConfig: {} },
      { outputField: 'pressure', visualizationType: 'contour', defaultConfig: { colorMap: 'coolToWarm' } },
      { outputField: 'streamlines', visualizationType: 'streamlines_3d', defaultConfig: {} },
    ],
  },
];

// ============================================================================
// BIOLOGY DOMAIN
// ============================================================================

const biologyEntityTypes: EntityTypeDefinition[] = [
  {
    id: 'gene',
    name: 'Gene',
    description: 'Genetic sequence encoding a protein or RNA',
    category: 'entity',
    icon: 'dna',
    color: '#22c55e',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'symbol', type: 'string' },
      { name: 'chromosome', type: 'string' },
      { name: 'start', type: 'number' },
      { name: 'end', type: 'number' },
      { name: 'strand', type: 'string' },
      { name: 'ncbiId', type: 'string' },
      { name: 'ensemblId', type: 'string' },
    ],
  },
  {
    id: 'protein',
    name: 'Protein',
    description: 'Protein molecule',
    category: 'entity',
    icon: 'hexagon',
    color: '#3b82f6',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'uniprotId', type: 'string' },
      { name: 'sequence', type: 'string' },
      { name: 'length', type: 'number' },
      { name: 'mass', type: 'unit_value', unit: 'Da' },
      { name: 'pdbIds', type: 'array' },
    ],
  },
  {
    id: 'pathway',
    name: 'Biological Pathway',
    description: 'Metabolic or signaling pathway',
    category: 'process',
    icon: 'git-branch',
    color: '#f59e0b',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'keggId', type: 'string' },
      { name: 'reactomeId', type: 'string' },
      { name: 'type', type: 'string' },
    ],
  },
  {
    id: 'cell_type',
    name: 'Cell Type',
    description: 'Type of biological cell',
    category: 'entity',
    icon: 'circle',
    color: '#ec4899',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'ontologyId', type: 'string' },
      { name: 'tissue', type: 'string' },
      { name: 'organism', type: 'string' },
    ],
  },
  {
    id: 'organism',
    name: 'Organism',
    description: 'Living organism species',
    category: 'entity',
    icon: 'leaf',
    color: '#10b981',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'scientificName', type: 'string' },
      { name: 'taxonId', type: 'string' },
      { name: 'kingdom', type: 'string' },
    ],
  },
  {
    id: 'disease',
    name: 'Disease',
    description: 'Medical condition or disease',
    category: 'concept',
    icon: 'activity',
    color: '#ef4444',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'mondoId', type: 'string' },
      { name: 'omimId', type: 'string' },
      { name: 'icd10', type: 'string' },
    ],
  },
  {
    id: 'drug',
    name: 'Drug/Compound',
    description: 'Pharmaceutical drug or bioactive compound',
    category: 'entity',
    icon: 'pill',
    color: '#8b5cf6',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'drugbankId', type: 'string' },
      { name: 'chemblId', type: 'string' },
      { name: 'smiles', type: 'string' },
      { name: 'mechanism', type: 'string' },
    ],
  },
];

const biologyRelationshipTypes: RelationshipTypeDefinition[] = [
  {
    id: 'encodes',
    name: 'ENCODES',
    description: 'Gene encodes a protein',
    fromEntityTypes: ['gene'],
    toEntityTypes: ['protein'],
    isDirected: true,
    semanticType: 'produces',
  },
  {
    id: 'regulates',
    name: 'REGULATES',
    description: 'Gene/protein regulates another',
    fromEntityTypes: ['gene', 'protein'],
    toEntityTypes: ['gene', 'protein'],
    isDirected: true,
    semanticType: 'causes',
    properties: [{ name: 'effect', type: 'string', description: 'activation or inhibition' }],
  },
  {
    id: 'participates_in',
    name: 'PARTICIPATES_IN',
    description: 'Protein participates in pathway',
    fromEntityTypes: ['protein', 'gene'],
    toEntityTypes: ['pathway'],
    isDirected: true,
    semanticType: 'contains',
  },
  {
    id: 'expressed_in',
    name: 'EXPRESSED_IN',
    description: 'Gene expressed in cell type',
    fromEntityTypes: ['gene'],
    toEntityTypes: ['cell_type'],
    isDirected: true,
    semanticType: 'contains',
  },
  {
    id: 'associated_with',
    name: 'ASSOCIATED_WITH',
    description: 'Gene/protein associated with disease',
    fromEntityTypes: ['gene', 'protein'],
    toEntityTypes: ['disease'],
    isDirected: false,
    semanticType: 'causes',
  },
  {
    id: 'binds',
    name: 'BINDS',
    description: 'Protein binds to another molecule',
    fromEntityTypes: ['protein', 'drug'],
    toEntityTypes: ['protein', 'gene'],
    isDirected: false,
    semanticType: 'binds',
  },
  {
    id: 'treats',
    name: 'TREATS',
    description: 'Drug treats a disease',
    fromEntityTypes: ['drug'],
    toEntityTypes: ['disease'],
    isDirected: true,
    semanticType: 'inhibits',
  },
  {
    id: 'targets',
    name: 'TARGETS',
    description: 'Drug targets a protein',
    fromEntityTypes: ['drug'],
    toEntityTypes: ['protein'],
    isDirected: true,
    semanticType: 'binds',
  },
];

const biologySimulationTypes: SimulationType[] = [
  {
    id: 'molecular_dynamics',
    name: 'Molecular Dynamics',
    category: 'molecular_dynamics',
    domain: 'biology',
    subdomains: ['structural_biology', 'bioinformatics'],
    description: 'Simulate protein/molecule dynamics over time',
    engine: {
      type: 'container',
      containerImage: 'gromacs/gromacs',
      supports2D: false,
      supports3D: true,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'pdb_id', type: 'string', label: 'PDB ID', description: 'Protein structure ID', required: true, group: 'structure' },
        { name: 'simulation_time_ns', type: 'number', label: 'Simulation Time', unit: 'ns', min: 0.1, max: 1000, required: true, group: 'time' },
        { name: 'temperature_k', type: 'number', label: 'Temperature', unit: 'K', min: 200, max: 500, default: 300, group: 'conditions' },
        { name: 'force_field', type: 'enum', label: 'Force Field', options: [{ value: 'amber', label: 'AMBER' }, { value: 'charmm', label: 'CHARMM' }, { value: 'gromos', label: 'GROMOS' }], required: true, group: 'physics' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'trajectory', type: 'trajectory', description: 'Atomic positions over time' },
        { name: 'rmsd', type: 'scalar', description: 'Root mean square deviation' },
        { name: 'rmsf', type: 'scalar', description: 'Root mean square fluctuation' },
        { name: 'energy', type: 'scalar', unit: 'kJ/mol', description: 'System energy' },
      ],
      timeSeries: true,
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'trajectory', visualizationType: 'protein_ribbon', defaultConfig: { colorBy: 'secondary_structure' } },
      { outputField: 'rmsd', visualizationType: 'time_series', defaultConfig: {} },
    ],
  },
  {
    id: 'dna_folding',
    name: 'DNA/RNA Folding',
    category: 'structural',
    domain: 'biology',
    subdomains: ['molecular_biology', 'bioinformatics'],
    description: 'Predict nucleic acid secondary structure',
    engine: {
      type: 'external_api',
      endpoint: '/api/v1/rna/fold',
      supports2D: true,
      supports3D: true,
      supportsTimeSeries: false,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'sequence', type: 'string', label: 'Sequence', description: 'DNA/RNA sequence', required: true, group: 'input' },
        { name: 'temperature_c', type: 'number', label: 'Temperature', unit: '°C', min: 0, max: 100, default: 37, group: 'conditions' },
        { name: 'algorithm', type: 'enum', label: 'Algorithm', options: [{ value: 'mfe', label: 'Minimum Free Energy' }, { value: 'centroid', label: 'Centroid' }, { value: 'mea', label: 'Maximum Expected Accuracy' }], group: 'algorithm' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'structure', type: 'mesh', description: 'Predicted 3D structure' },
        { name: 'dot_bracket', type: 'scalar', description: 'Dot-bracket notation' },
        { name: 'free_energy', type: 'scalar', unit: 'kcal/mol', description: 'Free energy' },
        { name: 'base_pair_probabilities', type: 'matrix', description: 'Pairing probabilities' },
      ],
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'structure', visualizationType: 'dna_helix', defaultConfig: {} },
      { outputField: 'base_pair_probabilities', visualizationType: 'heatmap', defaultConfig: { colorMap: 'viridis' } },
    ],
  },
  {
    id: 'physiological_model',
    name: 'Physiological Model',
    category: 'agent_based',
    domain: 'biology',
    subdomains: ['physiology', 'systems_biology'],
    description: 'Systems biology physiological modeling',
    engine: {
      type: 'internal',
      supports2D: true,
      supports3D: true,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'model_type', type: 'enum', label: 'Model Type', options: [{ value: 'cardiac', label: 'Cardiac' }, { value: 'neural', label: 'Neural' }, { value: 'metabolic', label: 'Metabolic' }, { value: 'pharmacokinetic', label: 'Pharmacokinetic' }], required: true, group: 'model' },
        { name: 'duration_s', type: 'number', label: 'Duration', unit: 's', min: 0.1, max: 3600, required: true, group: 'time' },
        { name: 'initial_conditions', type: 'object', label: 'Initial Conditions', group: 'conditions' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'state_variables', type: 'trajectory', description: 'State over time' },
        { name: 'phase_portrait', type: 'mesh', description: 'Phase space trajectory' },
      ],
      timeSeries: true,
      dimensions: 2,
    },
    visualizationMappings: [
      { outputField: 'state_variables', visualizationType: 'time_series', defaultConfig: {} },
      { outputField: 'phase_portrait', visualizationType: 'scatter_2d', defaultConfig: {} },
    ],
  },
];

// ============================================================================
// CHEMISTRY DOMAIN
// ============================================================================

const chemistryEntityTypes: EntityTypeDefinition[] = [
  {
    id: 'molecule',
    name: 'Molecule',
    description: 'Chemical molecule or compound',
    category: 'entity',
    icon: 'atom',
    color: '#3b82f6',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'formula', type: 'string' },
      { name: 'smiles', type: 'string' },
      { name: 'inchi', type: 'string' },
      { name: 'molecularWeight', type: 'unit_value', unit: 'g/mol' },
      { name: 'pubchemId', type: 'string' },
      { name: 'chebiId', type: 'string' },
    ],
  },
  {
    id: 'reaction',
    name: 'Chemical Reaction',
    description: 'Chemical reaction or transformation',
    category: 'process',
    icon: 'arrow-right-left',
    color: '#f59e0b',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'equation', type: 'string' },
      { name: 'reactionType', type: 'string' },
      { name: 'deltaG', type: 'unit_value', unit: 'kJ/mol' },
      { name: 'deltaH', type: 'unit_value', unit: 'kJ/mol' },
      { name: 'activationEnergy', type: 'unit_value', unit: 'kJ/mol' },
    ],
  },
  {
    id: 'functional_group',
    name: 'Functional Group',
    description: 'Chemical functional group',
    category: 'structure',
    icon: 'shapes',
    color: '#10b981',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'smarts', type: 'string' },
      { name: 'properties', type: 'array' },
    ],
  },
  {
    id: 'crystal_structure',
    name: 'Crystal Structure',
    description: 'Crystalline material structure',
    category: 'structure',
    icon: 'box',
    color: '#8b5cf6',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'spaceGroup', type: 'string' },
      { name: 'latticeParameters', type: 'object' },
      { name: 'icsdId', type: 'string' },
    ],
  },
  {
    id: 'catalyst',
    name: 'Catalyst',
    description: 'Chemical catalyst',
    category: 'entity',
    icon: 'zap',
    color: '#ec4899',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'type', type: 'string' },
      { name: 'turnoverNumber', type: 'number' },
      { name: 'selectivity', type: 'number' },
    ],
  },
  {
    id: 'solvent',
    name: 'Solvent',
    description: 'Chemical solvent',
    category: 'entity',
    icon: 'droplet',
    color: '#06b6d4',
    properties: [
      { name: 'name', type: 'string', required: true },
      { name: 'dielectricConstant', type: 'number' },
      { name: 'boilingPoint', type: 'unit_value', unit: '°C' },
      { name: 'polarity', type: 'string' },
    ],
  },
];

const chemistryRelationshipTypes: RelationshipTypeDefinition[] = [
  {
    id: 'reactant_of',
    name: 'REACTANT_OF',
    description: 'Molecule is reactant in reaction',
    fromEntityTypes: ['molecule'],
    toEntityTypes: ['reaction'],
    isDirected: true,
    semanticType: 'transforms',
  },
  {
    id: 'product_of',
    name: 'PRODUCT_OF',
    description: 'Molecule is product of reaction',
    fromEntityTypes: ['molecule'],
    toEntityTypes: ['reaction'],
    isDirected: true,
    semanticType: 'produces',
  },
  {
    id: 'catalyzes',
    name: 'CATALYZES',
    description: 'Catalyst catalyzes reaction',
    fromEntityTypes: ['catalyst', 'molecule'],
    toEntityTypes: ['reaction'],
    isDirected: true,
    semanticType: 'catalyzes',
  },
  {
    id: 'contains_group',
    name: 'CONTAINS_GROUP',
    description: 'Molecule contains functional group',
    fromEntityTypes: ['molecule'],
    toEntityTypes: ['functional_group'],
    isDirected: true,
    semanticType: 'contains',
  },
  {
    id: 'forms_crystal',
    name: 'FORMS_CRYSTAL',
    description: 'Molecule forms crystal structure',
    fromEntityTypes: ['molecule'],
    toEntityTypes: ['crystal_structure'],
    isDirected: true,
    semanticType: 'produces',
  },
  {
    id: 'dissolves_in',
    name: 'DISSOLVES_IN',
    description: 'Molecule dissolves in solvent',
    fromEntityTypes: ['molecule'],
    toEntityTypes: ['solvent'],
    isDirected: true,
    semanticType: 'interacts',
  },
];

const chemistrySimulationTypes: SimulationType[] = [
  {
    id: 'dft_calculation',
    name: 'DFT Calculation',
    category: 'quantum',
    domain: 'chemistry',
    subdomains: ['computational_chemistry', 'physical_chemistry'],
    description: 'Density Functional Theory electronic structure calculation',
    engine: {
      type: 'container',
      containerImage: 'psi4/psi4',
      supports2D: false,
      supports3D: true,
      supportsTimeSeries: false,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'molecule', type: 'string', label: 'Molecule', description: 'XYZ coordinates or SMILES', required: true, group: 'input' },
        { name: 'functional', type: 'enum', label: 'Functional', options: [{ value: 'B3LYP', label: 'B3LYP' }, { value: 'PBE', label: 'PBE' }, { value: 'M06-2X', label: 'M06-2X' }], required: true, group: 'method' },
        { name: 'basis_set', type: 'enum', label: 'Basis Set', options: [{ value: '6-31G*', label: '6-31G*' }, { value: 'cc-pVDZ', label: 'cc-pVDZ' }, { value: 'def2-TZVP', label: 'def2-TZVP' }], required: true, group: 'method' },
        { name: 'calculation_type', type: 'enum', label: 'Calculation', options: [{ value: 'energy', label: 'Single Point' }, { value: 'optimize', label: 'Geometry Optimization' }, { value: 'frequency', label: 'Frequency Analysis' }], group: 'calculation' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'total_energy', type: 'scalar', unit: 'Hartree', description: 'Total electronic energy' },
        { name: 'molecular_orbitals', type: 'mesh', description: 'Molecular orbital surfaces' },
        { name: 'electron_density', type: 'scalar', description: 'Electron density distribution' },
        { name: 'vibrational_modes', type: 'spectrum', description: 'IR/Raman spectrum' },
      ],
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'molecular_orbitals', visualizationType: 'isosurface', defaultConfig: { isovalue: 0.02 } },
      { outputField: 'electron_density', visualizationType: 'volume_render', defaultConfig: { colorMap: 'coolToWarm' } },
      { outputField: 'vibrational_modes', visualizationType: 'spectrum', defaultConfig: {} },
    ],
  },
  {
    id: 'reaction_kinetics',
    name: 'Reaction Kinetics',
    category: 'kinetic',
    domain: 'chemistry',
    subdomains: ['physical_chemistry', 'analytical_chemistry'],
    description: 'Simulate chemical reaction kinetics',
    engine: {
      type: 'internal',
      supports2D: true,
      supports3D: false,
      supportsTimeSeries: true,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'reaction_scheme', type: 'string', label: 'Reaction Scheme', description: 'Reaction equations', required: true, group: 'reaction' },
        { name: 'rate_constants', type: 'object', label: 'Rate Constants', description: 'k values for each step', required: true, group: 'kinetics' },
        { name: 'initial_concentrations', type: 'object', label: 'Initial Concentrations', unit: 'M', required: true, group: 'conditions' },
        { name: 'temperature_k', type: 'number', label: 'Temperature', unit: 'K', default: 298, group: 'conditions' },
        { name: 'duration_s', type: 'number', label: 'Duration', unit: 's', required: true, group: 'time' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'concentrations', type: 'trajectory', description: 'Concentration vs time' },
        { name: 'reaction_rate', type: 'trajectory', description: 'Rate vs time' },
        { name: 'equilibrium', type: 'scalar', description: 'Equilibrium concentrations' },
      ],
      timeSeries: true,
      dimensions: 1,
    },
    visualizationMappings: [
      { outputField: 'concentrations', visualizationType: 'time_series', defaultConfig: {} },
      { outputField: 'reaction_rate', visualizationType: 'line_chart', defaultConfig: {} },
    ],
  },
  {
    id: 'molecular_docking',
    name: 'Molecular Docking',
    category: 'structural',
    domain: 'chemistry',
    subdomains: ['computational_chemistry', 'biochemistry'],
    description: 'Predict ligand binding to protein',
    engine: {
      type: 'container',
      containerImage: 'autodock/autodock-vina',
      supports2D: false,
      supports3D: true,
      supportsTimeSeries: false,
      supportsParameterSweep: true,
    },
    parameterSchema: {
      parameters: [
        { name: 'receptor_pdb', type: 'string', label: 'Receptor PDB', description: 'Protein structure', required: true, group: 'receptor' },
        { name: 'ligand_smiles', type: 'string', label: 'Ligand SMILES', description: 'Ligand molecule', required: true, group: 'ligand' },
        { name: 'center', type: 'array', label: 'Binding Site Center', description: 'XYZ coordinates', group: 'site' },
        { name: 'box_size', type: 'array', label: 'Box Size', description: 'Search box dimensions', group: 'site' },
        { name: 'exhaustiveness', type: 'number', label: 'Exhaustiveness', min: 1, max: 32, default: 8, group: 'algorithm' },
      ],
    },
    outputSchema: {
      fields: [
        { name: 'binding_poses', type: 'mesh', description: 'Docked ligand poses' },
        { name: 'binding_affinity', type: 'scalar', unit: 'kcal/mol', description: 'Predicted binding energy' },
        { name: 'interactions', type: 'mesh', description: 'Protein-ligand interactions' },
      ],
      dimensions: 3,
    },
    visualizationMappings: [
      { outputField: 'binding_poses', visualizationType: 'molecular_structure', defaultConfig: { showSurface: true } },
      { outputField: 'interactions', visualizationType: 'force_directed_graph', defaultConfig: {} },
    ],
  },
];

// ============================================================================
// CONCEPT EXTRACTOR CONFIGS
// ============================================================================

const physicsConceptExtractor: ConceptExtractorConfig = {
  domain: 'physics',
  keywords: {
    concepts: [
      'casimir effect', 'vacuum fluctuations', 'zero-point energy', 'quantum field theory',
      'electromagnetic', 'wave function', 'schrödinger equation', 'hamiltonian',
      'lorentz force', 'maxwell equations', 'dielectric', 'permittivity', 'permeability',
      'photon', 'phonon', 'plasmon', 'polariton', 'quasiparticle',
      'spacetime', 'metric tensor', 'curvature', 'geodesic', 'schwarzschild',
      'entropy', 'thermodynamic', 'boltzmann', 'partition function',
    ],
    processes: [
      'scattering', 'absorption', 'emission', 'decay', 'tunneling',
      'fusion', 'fission', 'annihilation', 'pair production',
      'confinement', 'deconfinement', 'phase transition',
    ],
    measurements: [
      'force', 'energy', 'momentum', 'angular momentum', 'spin',
      'temperature', 'pressure', 'volume', 'density',
      'wavelength', 'frequency', 'amplitude', 'phase',
    ],
    techniques: [
      'fdtd', 'finite element', 'monte carlo', 'molecular dynamics',
      'spectroscopy', 'interferometry', 'microscopy',
    ],
    materials: [
      'conductor', 'semiconductor', 'insulator', 'superconductor',
      'metamaterial', 'photonic crystal', 'graphene', 'nanostructure',
    ],
  },
  entityPatterns: [
    { name: 'temperature', pattern: '(\\d+(?:\\.\\d+)?\\s*(?:K|°C|°F|kelvin|celsius))', entityType: 'measurement' },
    { name: 'energy', pattern: '(\\d+(?:\\.\\d+)?\\s*(?:eV|keV|MeV|GeV|J|joule))', entityType: 'measurement' },
    { name: 'length', pattern: '(\\d+(?:\\.\\d+)?\\s*(?:nm|μm|mm|cm|m|km))', entityType: 'measurement' },
  ],
  relationshipPatterns: [
    { name: 'causes', pattern: '(\\w+)\\s+(?:causes?|induces?|leads? to)\\s+(\\w+)', fromEntity: 'phenomenon', toEntity: 'phenomenon', relationshipType: 'CAUSES' },
    { name: 'governed_by', pattern: '(\\w+)\\s+(?:governed by|described by|follows?)\\s+(\\w+)', fromEntity: 'phenomenon', toEntity: 'equation', relationshipType: 'GOVERNED_BY' },
  ],
  externalOntologies: [],
};

const biologyConceptExtractor: ConceptExtractorConfig = {
  domain: 'biology',
  keywords: {
    concepts: [
      'gene', 'protein', 'enzyme', 'receptor', 'ligand', 'antibody', 'antigen',
      'dna', 'rna', 'mrna', 'transcription', 'translation', 'replication',
      'chromosome', 'genome', 'exon', 'intron', 'promoter', 'enhancer',
      'cell', 'membrane', 'cytoplasm', 'nucleus', 'mitochondria', 'ribosome',
      'pathway', 'signaling', 'metabolism', 'apoptosis', 'autophagy',
    ],
    processes: [
      'phosphorylation', 'methylation', 'acetylation', 'ubiquitination',
      'expression', 'regulation', 'activation', 'inhibition',
      'binding', 'catalysis', 'transport', 'secretion',
      'differentiation', 'proliferation', 'migration', 'adhesion',
    ],
    measurements: [
      'concentration', 'activity', 'affinity', 'specificity',
      'half-life', 'turnover', 'copy number', 'expression level',
    ],
    techniques: [
      'pcr', 'western blot', 'elisa', 'facs', 'mass spectrometry',
      'crispr', 'rnai', 'chip-seq', 'rna-seq', 'single-cell',
      'crystallography', 'cryo-em', 'nmr', 'fluorescence microscopy',
    ],
    materials: [],
    organisms: [
      'human', 'mouse', 'rat', 'zebrafish', 'drosophila', 'c. elegans',
      'yeast', 'e. coli', 'arabidopsis',
    ],
    molecules: [
      'atp', 'nad', 'nadp', 'fad', 'coa', 'camp', 'cgmp',
      'glucose', 'pyruvate', 'lactate', 'acetyl-coa',
    ],
  },
  entityPatterns: [
    { name: 'gene_symbol', pattern: '\\b([A-Z][A-Z0-9]{1,5})\\b', entityType: 'gene' },
    { name: 'uniprot', pattern: '([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2})', entityType: 'protein' },
    { name: 'concentration', pattern: '(\\d+(?:\\.\\d+)?\\s*(?:nM|μM|mM|M|ng/ml|μg/ml|mg/ml))', entityType: 'measurement' },
  ],
  relationshipPatterns: [
    { name: 'regulates', pattern: '(\\w+)\\s+(?:regulates?|activates?|inhibits?|suppresses?)\\s+(\\w+)', fromEntity: 'gene', toEntity: 'gene', relationshipType: 'REGULATES' },
    { name: 'binds', pattern: '(\\w+)\\s+(?:binds? to|interacts? with)\\s+(\\w+)', fromEntity: 'protein', toEntity: 'protein', relationshipType: 'BINDS' },
    { name: 'encodes', pattern: '(\\w+)\\s+(?:encodes?|expresses?)\\s+(\\w+)', fromEntity: 'gene', toEntity: 'protein', relationshipType: 'ENCODES' },
  ],
  externalOntologies: [
    { id: 'go', name: 'Gene Ontology', url: 'http://geneontology.org', prefix: 'GO:', mappingStrategy: 'api_lookup' },
    { id: 'uniprot', name: 'UniProt', url: 'https://www.uniprot.org', prefix: 'UniProt:', mappingStrategy: 'api_lookup' },
    { id: 'ncbi_gene', name: 'NCBI Gene', url: 'https://www.ncbi.nlm.nih.gov/gene', prefix: 'NCBI:', mappingStrategy: 'api_lookup' },
  ],
};

const chemistryConceptExtractor: ConceptExtractorConfig = {
  domain: 'chemistry',
  keywords: {
    concepts: [
      'molecule', 'atom', 'ion', 'radical', 'isomer', 'conformer',
      'bond', 'covalent', 'ionic', 'hydrogen bond', 'van der waals',
      'orbital', 'hybridization', 'resonance', 'aromaticity',
      'acid', 'base', 'ph', 'pka', 'buffer', 'titration',
      'oxidation', 'reduction', 'redox', 'electrochemistry',
      'crystal', 'lattice', 'unit cell', 'symmetry', 'polymorphism',
    ],
    processes: [
      'synthesis', 'catalysis', 'polymerization', 'crystallization',
      'distillation', 'chromatography', 'extraction', 'precipitation',
      'nucleophilic', 'electrophilic', 'substitution', 'elimination', 'addition',
    ],
    measurements: [
      'yield', 'purity', 'concentration', 'molarity', 'molality',
      'melting point', 'boiling point', 'solubility', 'vapor pressure',
      'heat capacity', 'enthalpy', 'entropy', 'gibbs energy',
    ],
    techniques: [
      'nmr', 'mass spectrometry', 'ir spectroscopy', 'uv-vis',
      'hplc', 'gc', 'tlc', 'electrophoresis',
      'x-ray diffraction', 'neutron diffraction', 'electron diffraction',
    ],
    materials: [
      'polymer', 'ceramic', 'metal', 'alloy', 'composite',
      'nanomaterial', 'quantum dot', 'fullerene', 'carbon nanotube',
    ],
  },
  entityPatterns: [
    { name: 'smiles', pattern: '([A-Za-z0-9@+\\-\\[\\]\\(\\)=#\\\\/]+)', entityType: 'molecule' },
    { name: 'molecular_formula', pattern: '([A-Z][a-z]?\\d*)+', entityType: 'molecule' },
    { name: 'cas_number', pattern: '(\\d{2,7}-\\d{2}-\\d)', entityType: 'molecule' },
    { name: 'temperature', pattern: '(\\d+(?:\\.\\d+)?\\s*(?:°C|K|°F))', entityType: 'measurement' },
  ],
  relationshipPatterns: [
    { name: 'reacts_with', pattern: '(\\w+)\\s+(?:reacts? with|combines? with)\\s+(\\w+)', fromEntity: 'molecule', toEntity: 'molecule', relationshipType: 'REACTS_WITH' },
    { name: 'catalyzed_by', pattern: '(\\w+)\\s+(?:catalyzed by|promoted by)\\s+(\\w+)', fromEntity: 'reaction', toEntity: 'catalyst', relationshipType: 'CATALYZED_BY' },
  ],
  externalOntologies: [
    { id: 'chebi', name: 'ChEBI', url: 'https://www.ebi.ac.uk/chebi', prefix: 'CHEBI:', mappingStrategy: 'api_lookup' },
    { id: 'pubchem', name: 'PubChem', url: 'https://pubchem.ncbi.nlm.nih.gov', prefix: 'CID:', mappingStrategy: 'api_lookup' },
  ],
};

// ============================================================================
// VISUALIZATION PRESETS
// ============================================================================

const physicsVisualizationPresets: VisualizationPreset[] = [
  {
    id: 'em_field_3d',
    name: 'Electromagnetic Field',
    type: 'vector_field_3d',
    domain: 'physics',
    description: '3D vector field visualization for EM fields',
    config: { colorMap: 'coolToWarm', showArrows: true, arrowScale: 1.0 },
    dataRequirements: [{ field: 'vectors', type: 'array', dimensions: [3], description: 'Vector components at each point' }],
    renderer: 'three',
  },
  {
    id: 'plasma_volume',
    name: 'Plasma Volume',
    type: 'volume_render',
    domain: 'physics',
    description: 'Volume rendering for plasma density',
    config: { colorMap: 'inferno', opacity: 0.7, lighting: true },
    dataRequirements: [{ field: 'density', type: 'matrix', dimensions: [100, 100, 100], description: '3D density field' }],
    renderer: 'vtk',
  },
  {
    id: 'casimir_pressure',
    name: 'Casimir Pressure',
    type: 'heatmap',
    domain: 'physics',
    description: '2D heatmap of Casimir pressure distribution',
    config: { colorMap: 'viridis', showColorbar: true },
    dataRequirements: [{ field: 'pressure', type: 'matrix', description: '2D pressure field' }],
    renderer: 'plotly',
  },
];

const biologyVisualizationPresets: VisualizationPreset[] = [
  {
    id: 'protein_structure',
    name: 'Protein Structure',
    type: 'protein_ribbon',
    domain: 'biology',
    description: 'Protein ribbon diagram with secondary structure',
    config: { colorBy: 'secondary_structure', showSurface: false, showSidechains: false },
    dataRequirements: [{ field: 'coordinates', type: 'array', description: 'Atomic coordinates' }],
    renderer: 'ngl',
  },
  {
    id: 'dna_structure',
    name: 'DNA Helix',
    type: 'dna_helix',
    domain: 'biology',
    description: 'DNA double helix visualization',
    config: { colorBy: 'base', showBackbone: true },
    dataRequirements: [{ field: 'sequence', type: 'array', description: 'Nucleotide sequence' }],
    renderer: 'ngl',
  },
  {
    id: 'pathway_network',
    name: 'Pathway Network',
    type: 'force_directed_graph',
    domain: 'biology',
    description: 'Biological pathway as network graph',
    config: { nodeSize: 'degree', edgeWidth: 'weight', layout: 'force' },
    dataRequirements: [{ field: 'nodes', type: 'array', description: 'Network nodes' }, { field: 'edges', type: 'array', description: 'Network edges' }],
    renderer: 'd3',
  },
];

const chemistryVisualizationPresets: VisualizationPreset[] = [
  {
    id: 'molecular_orbital',
    name: 'Molecular Orbital',
    type: 'isosurface',
    domain: 'chemistry',
    description: 'Isosurface of molecular orbital',
    config: { isovalue: 0.02, colorMap: 'RdBu', showMolecule: true },
    dataRequirements: [{ field: 'orbital_data', type: 'matrix', dimensions: [50, 50, 50], description: '3D orbital density' }],
    renderer: 'vtk',
  },
  {
    id: 'reaction_energy',
    name: 'Reaction Energy Diagram',
    type: 'line_chart',
    domain: 'chemistry',
    description: 'Reaction coordinate vs energy',
    config: { showMarkers: true, annotations: ['TS', 'reactant', 'product'] },
    dataRequirements: [{ field: 'coordinates', type: 'array', description: 'Reaction coordinate' }, { field: 'energies', type: 'array', description: 'Energy values' }],
    renderer: 'plotly',
  },
  {
    id: 'crystal_unit_cell',
    name: 'Crystal Unit Cell',
    type: 'crystal_structure',
    domain: 'chemistry',
    description: '3D crystal unit cell visualization',
    config: { showBonds: true, showUnitCell: true, repeatUnits: [1, 1, 1] },
    dataRequirements: [{ field: 'atoms', type: 'array', description: 'Atom positions and types' }],
    renderer: 'three',
  },
];

// ============================================================================
// DOMAIN DEFINITIONS
// ============================================================================

export const PHYSICS_DOMAIN: Domain = {
  id: 'physics',
  name: 'Physics',
  description: 'Physical sciences including quantum mechanics, electromagnetism, thermodynamics, and more',
  icon: 'atom',
  color: '#6366f1',
  subdomains: [
    { id: 'quantum_mechanics', name: 'Quantum Mechanics', parentDomain: 'physics', description: 'Quantum theory and phenomena', keywords: ['wave function', 'superposition', 'entanglement', 'uncertainty'] },
    { id: 'electromagnetism', name: 'Electromagnetism', parentDomain: 'physics', description: 'Electric and magnetic phenomena', keywords: ['maxwell', 'field', 'wave', 'radiation'] },
    { id: 'thermodynamics', name: 'Thermodynamics', parentDomain: 'physics', description: 'Heat, energy, and entropy', keywords: ['entropy', 'temperature', 'heat', 'work'] },
    { id: 'relativity', name: 'Relativity', parentDomain: 'physics', description: 'Special and general relativity', keywords: ['spacetime', 'gravity', 'curvature', 'lorentz'] },
    { id: 'classical_mechanics', name: 'Classical Mechanics', parentDomain: 'physics', description: 'Newtonian mechanics', keywords: ['force', 'motion', 'momentum', 'energy'] },
    { id: 'optics', name: 'Optics', parentDomain: 'physics', description: 'Light and optical phenomena', keywords: ['light', 'lens', 'refraction', 'diffraction'] },
    { id: 'plasma_physics', name: 'Plasma Physics', parentDomain: 'physics', description: 'Ionized gas physics', keywords: ['plasma', 'fusion', 'confinement', 'tokamak'] },
    { id: 'fluid_dynamics', name: 'Fluid Dynamics', parentDomain: 'physics', description: 'Fluid flow and behavior', keywords: ['flow', 'turbulence', 'viscosity', 'navier-stokes'] },
    { id: 'condensed_matter', name: 'Condensed Matter', parentDomain: 'physics', description: 'Solid state and materials', keywords: ['crystal', 'phonon', 'band structure', 'superconductor'] },
    { id: 'particle_physics', name: 'Particle Physics', parentDomain: 'physics', description: 'Fundamental particles and forces', keywords: ['quark', 'lepton', 'boson', 'standard model'] },
    { id: 'astrophysics', name: 'Astrophysics', parentDomain: 'physics', description: 'Astronomy and cosmology', keywords: ['star', 'galaxy', 'black hole', 'cosmology'] },
  ],
  ontologyTemplate: {
    id: 'physics_ontology_v1',
    name: 'Physics Ontology',
    domain: 'physics',
    version: '1.0.0',
    entityTypes: [...universalEntityTypes, ...physicsEntityTypes],
    relationshipTypes: [...universalRelationshipTypes, ...physicsRelationshipTypes],
    propertySchemas: [],
    inferenceRules: [],
  },
  simulationTypes: physicsSimulationTypes,
  visualizationPresets: physicsVisualizationPresets,
  conceptExtractorConfig: physicsConceptExtractor,
};

export const BIOLOGY_DOMAIN: Domain = {
  id: 'biology',
  name: 'Biology',
  description: 'Life sciences including molecular biology, genetics, physiology, and more',
  icon: 'dna',
  color: '#22c55e',
  subdomains: [
    { id: 'molecular_biology', name: 'Molecular Biology', parentDomain: 'biology', description: 'Molecular mechanisms of life', keywords: ['dna', 'rna', 'protein', 'transcription'] },
    { id: 'genetics', name: 'Genetics', parentDomain: 'biology', description: 'Heredity and gene function', keywords: ['gene', 'mutation', 'inheritance', 'genome'] },
    { id: 'cell_biology', name: 'Cell Biology', parentDomain: 'biology', description: 'Cell structure and function', keywords: ['cell', 'organelle', 'membrane', 'cytoskeleton'] },
    { id: 'physiology', name: 'Physiology', parentDomain: 'biology', description: 'Organism function', keywords: ['organ', 'system', 'homeostasis', 'metabolism'] },
    { id: 'neuroscience', name: 'Neuroscience', parentDomain: 'biology', description: 'Nervous system and brain', keywords: ['neuron', 'synapse', 'brain', 'cognition'] },
    { id: 'ecology', name: 'Ecology', parentDomain: 'biology', description: 'Ecosystems and environments', keywords: ['ecosystem', 'population', 'community', 'biodiversity'] },
    { id: 'evolutionary_biology', name: 'Evolutionary Biology', parentDomain: 'biology', description: 'Evolution and phylogeny', keywords: ['evolution', 'selection', 'adaptation', 'speciation'] },
    { id: 'bioinformatics', name: 'Bioinformatics', parentDomain: 'biology', description: 'Computational biology', keywords: ['sequence', 'alignment', 'database', 'algorithm'] },
    { id: 'structural_biology', name: 'Structural Biology', parentDomain: 'biology', description: 'Biomolecular structures', keywords: ['structure', 'fold', 'crystallography', 'cryo-em'] },
    { id: 'systems_biology', name: 'Systems Biology', parentDomain: 'biology', description: 'Biological systems modeling', keywords: ['network', 'pathway', 'model', 'dynamics'] },
  ],
  ontologyTemplate: {
    id: 'biology_ontology_v1',
    name: 'Biology Ontology',
    domain: 'biology',
    version: '1.0.0',
    entityTypes: [...universalEntityTypes, ...biologyEntityTypes],
    relationshipTypes: [...universalRelationshipTypes, ...biologyRelationshipTypes],
    propertySchemas: [],
    inferenceRules: [],
  },
  simulationTypes: biologySimulationTypes,
  visualizationPresets: biologyVisualizationPresets,
  conceptExtractorConfig: biologyConceptExtractor,
};

export const CHEMISTRY_DOMAIN: Domain = {
  id: 'chemistry',
  name: 'Chemistry',
  description: 'Chemical sciences including organic, inorganic, physical, and computational chemistry',
  icon: 'flask',
  color: '#f59e0b',
  subdomains: [
    { id: 'organic_chemistry', name: 'Organic Chemistry', parentDomain: 'chemistry', description: 'Carbon-based compounds', keywords: ['organic', 'synthesis', 'reaction', 'mechanism'] },
    { id: 'inorganic_chemistry', name: 'Inorganic Chemistry', parentDomain: 'chemistry', description: 'Non-carbon compounds', keywords: ['metal', 'coordination', 'catalyst', 'crystal'] },
    { id: 'physical_chemistry', name: 'Physical Chemistry', parentDomain: 'chemistry', description: 'Chemical physics', keywords: ['thermodynamics', 'kinetics', 'spectroscopy', 'quantum'] },
    { id: 'analytical_chemistry', name: 'Analytical Chemistry', parentDomain: 'chemistry', description: 'Chemical analysis', keywords: ['analysis', 'chromatography', 'spectroscopy', 'detection'] },
    { id: 'biochemistry', name: 'Biochemistry', parentDomain: 'chemistry', description: 'Chemistry of life', keywords: ['enzyme', 'metabolism', 'protein', 'nucleic acid'] },
    { id: 'computational_chemistry', name: 'Computational Chemistry', parentDomain: 'chemistry', description: 'Molecular modeling', keywords: ['dft', 'molecular dynamics', 'simulation', 'optimization'] },
    { id: 'materials_chemistry', name: 'Materials Chemistry', parentDomain: 'chemistry', description: 'Material synthesis and properties', keywords: ['polymer', 'nanomaterial', 'crystal', 'composite'] },
    { id: 'electrochemistry', name: 'Electrochemistry', parentDomain: 'chemistry', description: 'Electron transfer reactions', keywords: ['redox', 'electrode', 'battery', 'electrolysis'] },
  ],
  ontologyTemplate: {
    id: 'chemistry_ontology_v1',
    name: 'Chemistry Ontology',
    domain: 'chemistry',
    version: '1.0.0',
    entityTypes: [...universalEntityTypes, ...chemistryEntityTypes],
    relationshipTypes: [...universalRelationshipTypes, ...chemistryRelationshipTypes],
    propertySchemas: [],
    inferenceRules: [],
  },
  simulationTypes: chemistrySimulationTypes,
  visualizationPresets: chemistryVisualizationPresets,
  conceptExtractorConfig: chemistryConceptExtractor,
};

// ============================================================================
// DOMAIN REGISTRY
// ============================================================================

export const DOMAIN_REGISTRY: Record<DomainId, Domain> = {
  physics: PHYSICS_DOMAIN,
  biology: BIOLOGY_DOMAIN,
  chemistry: CHEMISTRY_DOMAIN,
  materials_science: { ...PHYSICS_DOMAIN, id: 'materials_science', name: 'Materials Science', description: 'Materials science and engineering' }, // Extend physics
  earth_science: { ...PHYSICS_DOMAIN, id: 'earth_science', name: 'Earth Science', description: 'Geology, meteorology, oceanography' }, // Placeholder
  interdisciplinary: {
    id: 'interdisciplinary',
    name: 'Interdisciplinary',
    description: 'Cross-domain research combining multiple fields',
    icon: 'layers',
    color: '#64748b',
    subdomains: [],
    ontologyTemplate: {
      id: 'interdisciplinary_ontology_v1',
      name: 'Interdisciplinary Ontology',
      domain: 'interdisciplinary',
      version: '1.0.0',
      entityTypes: universalEntityTypes,
      relationshipTypes: universalRelationshipTypes,
      propertySchemas: [],
      inferenceRules: [],
    },
    simulationTypes: [],
    visualizationPresets: [],
    conceptExtractorConfig: {
      domain: 'interdisciplinary',
      keywords: { concepts: [], processes: [], measurements: [], techniques: [], materials: [] },
      entityPatterns: [],
      relationshipPatterns: [],
      externalOntologies: [],
    },
  },
};

/**
 * Get a domain by ID
 */
export function getDomain(id: DomainId): Domain | undefined {
  return DOMAIN_REGISTRY[id];
}

/**
 * Get all available domains
 */
export function getAllDomains(): Domain[] {
  return Object.values(DOMAIN_REGISTRY);
}

/**
 * Get simulation types for a domain
 */
export function getSimulationTypesForDomain(domainId: DomainId): SimulationType[] {
  return DOMAIN_REGISTRY[domainId]?.simulationTypes ?? [];
}

/**
 * Get visualization presets for a domain
 */
export function getVisualizationPresetsForDomain(domainId: DomainId): VisualizationPreset[] {
  return DOMAIN_REGISTRY[domainId]?.visualizationPresets ?? [];
}

/**
 * Get all subdomains across all domains
 */
export function getAllSubdomains(): Subdomain[] {
  return Object.values(DOMAIN_REGISTRY).flatMap(d => d.subdomains);
}

/**
 * Find subdomain by ID
 */
export function getSubdomain(id: SubdomainId): Subdomain | undefined {
  for (const domain of Object.values(DOMAIN_REGISTRY)) {
    const subdomain = domain.subdomains.find(s => s.id === id);
    if (subdomain) return subdomain;
  }
  return undefined;
}

/**
 * Create a merged ontology for multiple domains (for interdisciplinary projects)
 */
export function createMergedOntology(domainIds: DomainId[]): OntologyTemplate {
  const entityTypes: EntityTypeDefinition[] = [...universalEntityTypes];
  const relationshipTypes: RelationshipTypeDefinition[] = [...universalRelationshipTypes];
  const seenEntityIds = new Set(universalEntityTypes.map(e => e.id));
  const seenRelIds = new Set(universalRelationshipTypes.map(r => r.id));

  for (const domainId of domainIds) {
    const domain = DOMAIN_REGISTRY[domainId];
    if (!domain) continue;

    for (const entity of domain.ontologyTemplate.entityTypes) {
      if (!entity.isUniversal && !seenEntityIds.has(entity.id)) {
        entityTypes.push(entity);
        seenEntityIds.add(entity.id);
      }
    }

    for (const rel of domain.ontologyTemplate.relationshipTypes) {
      if (!seenRelIds.has(rel.id)) {
        relationshipTypes.push(rel);
        seenRelIds.add(rel.id);
      }
    }
  }

  return {
    id: `merged_${domainIds.join('_')}_v1`,
    name: `Merged Ontology (${domainIds.join(', ')})`,
    domain: 'interdisciplinary',
    version: '1.0.0',
    entityTypes,
    relationshipTypes,
    propertySchemas: [],
    inferenceRules: [],
  };
}
