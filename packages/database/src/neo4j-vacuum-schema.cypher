// Neo4j Schema for Vacuum Energy Propulsion Research
// OPRS (Ontological Physics Research System) Integration
// ============================================================

// ============================================================
// CONSTRAINTS AND INDEXES
// ============================================================

// Core entity constraints
CREATE CONSTRAINT vacuum_field_id IF NOT EXISTS FOR (v:VacuumField) REQUIRE v.id IS UNIQUE;
CREATE CONSTRAINT vacuum_state_id IF NOT EXISTS FOR (s:VacuumState) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT mass_entity_id IF NOT EXISTS FOR (m:MassEntity) REQUIRE m.id IS UNIQUE;
CREATE CONSTRAINT spacetime_metric_id IF NOT EXISTS FOR (g:SpacetimeMetric) REQUIRE g.id IS UNIQUE;
CREATE CONSTRAINT warp_config_id IF NOT EXISTS FOR (w:WarpConfiguration) REQUIRE w.id IS UNIQUE;
CREATE CONSTRAINT experiment_id IF NOT EXISTS FOR (e:Experiment) REQUIRE e.id IS UNIQUE;
CREATE CONSTRAINT simulation_id IF NOT EXISTS FOR (s:Simulation) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT result_id IF NOT EXISTS FOR (r:SimulationResult) REQUIRE r.id IS UNIQUE;

// Indexes for performance
CREATE INDEX vacuum_field_type IF NOT EXISTS FOR (v:VacuumField) ON (v.type);
CREATE INDEX experiment_type IF NOT EXISTS FOR (e:Experiment) ON (e.type);
CREATE INDEX simulation_status IF NOT EXISTS FOR (s:Simulation) ON (s.status);

// ============================================================
// CORE ONTOLOGICAL ENTITIES
// ============================================================

// VACUUM_FIELD - The fundamental substrate
CREATE (v:VacuumField {
  id: 'vacuum_substrate',
  name: 'Quantum Vacuum Substrate',
  description: 'The fundamental vacuum field - the substrate from which all phenomena emerge',
  base_energy_density: 0.0,
  fluctuation_speed: 299792458.0,
  created_at: datetime()
});

// VACUUM_STATE - Local states of the vacuum
CREATE (s:VacuumState {
  id: 'unperturbed',
  name: 'Unperturbed',
  energy_relative_to_base: 0.0,
  description: 'Ambient vacuum state - the reference point'
});

CREATE (s:VacuumState {
  id: 'suppressed',
  name: 'Suppressed (Casimir)',
  energy_relative_to_base: -1.0,
  description: 'Casimir-suppressed vacuum - energy lower than ambient',
  mechanism: 'Mode exclusion between conducting boundaries'
});

CREATE (s:VacuumState {
  id: 'enhanced',
  name: 'Enhanced (Excited)',
  energy_relative_to_base: 1.0,
  description: 'Excited vacuum state - energy higher than ambient',
  mechanism: 'Dynamic Casimir effect or energy injection'
});

// MASS_ENTITY - Emergent from vacuum deficit
CREATE (m:MassEntity {
  id: 'mass_as_deficit',
  name: 'Mass as Vacuum Deficit',
  description: 'Mass interpreted as a localized deficit in vacuum energy density',
  ontological_status: 'Theoretical framework',
  implications: ['Gravity emerges from vacuum gradients', 'Inertia is resistance to deficit reconfiguration']
});

// SPACETIME_METRIC - Geometric description
CREATE (g:SpacetimeMetric {
  id: 'minkowski',
  name: 'Minkowski Metric',
  type: 'flat',
  signature: '(-,+,+,+)',
  curvature_scalar: 0.0,
  description: 'Flat spacetime - no curvature'
});

CREATE (g:SpacetimeMetric {
  id: 'schwarzschild',
  name: 'Schwarzschild Metric',
  type: 'curved',
  signature: '(-,+,+,+)',
  description: 'Spherically symmetric curved spacetime around a mass'
});

CREATE (g:SpacetimeMetric {
  id: 'alcubierre',
  name: 'Alcubierre Warp Metric',
  type: 'warp',
  signature: '(-,+,+,+)',
  description: 'Warp bubble metric allowing effective FTL travel',
  year_proposed: 1994
});

// WARP_CONFIGURATION - Propulsion configurations
CREATE (w:WarpConfiguration {
  id: 'alcubierre_spherical',
  name: 'Alcubierre Spherical Bubble',
  geometry_type: 'spherical',
  description: 'Original Alcubierre spherical warp bubble',
  energy_requirement: 'astronomical',
  exotic_matter_required: true
});

CREATE (w:WarpConfiguration {
  id: 'white_toroidal',
  name: 'White Toroidal Optimization',
  geometry_type: 'toroidal',
  description: 'Harold White optimization using toroidal geometry',
  energy_reduction_factor: 'orders of magnitude',
  year_proposed: 2011
});

// ============================================================
// EXPERIMENT DEFINITIONS
// ============================================================

CREATE (e:Experiment {
  id: 'static_casimir_mapping',
  name: 'Static Casimir Cavity Mapping',
  type: 'static_casimir',
  objective: 'Map vacuum energy density distribution for various cavity geometries',
  variables: ['plate_separation', 'geometry_type', 'material_properties'],
  outputs: ['energy_density_field', 'curvature_tensor', 'force_predictions'],
  validation_method: 'Compare against measured Casimir forces from literature',
  status: 'defined'
});

CREATE (e:Experiment {
  id: 'dynamic_casimir_photons',
  name: 'Dynamic Casimir Photon Production',
  type: 'dynamic_casimir',
  objective: 'Simulate photon production rates for oscillating boundaries',
  variables: ['oscillation_frequency', 'amplitude', 'cavity_q_factor'],
  outputs: ['photon_spectrum', 'production_rate', 'energy_extraction_estimate'],
  validation_method: 'Compare against Chalmers 2011 experimental results',
  reference: 'Wilson et al., Nature 2011',
  status: 'defined'
});

CREATE (e:Experiment {
  id: 'asymmetric_gradient',
  name: 'Asymmetric Vacuum Gradient Generation',
  type: 'asymmetric_gradient',
  objective: 'Explore configurations producing net directional vacuum gradients',
  variables: ['cavity_asymmetry', 'material_properties', 'phase_differences'],
  outputs: ['momentum_flux_prediction', 'power_input', 'efficiency'],
  validation_method: 'Theoretical consistency checks, energy-momentum conservation',
  status: 'defined'
});

CREATE (e:Experiment {
  id: 'warp_energy_requirements',
  name: 'Warp Bubble Energy Requirements',
  type: 'warp_energy',
  objective: 'Calculate energy requirements for various warp bubble configurations',
  variables: ['bubble_radius', 'wall_thickness', 'velocity', 'geometry'],
  outputs: ['total_energy', 'energy_distribution', 'horizon_analysis'],
  validation_method: 'Reproduce Alcubierre and White published results',
  status: 'defined'
});

CREATE (e:Experiment {
  id: 'gravity_vacuum_correlation',
  name: 'Gravity-Vacuum Correlation Search',
  type: 'gravity_correlation',
  objective: 'Predict measurable gravitational anomalies near Casimir cavities',
  variables: ['cavity_scale', 'array_configuration', 'measurement_precision'],
  outputs: ['signal_strength_prediction', 'detector_sensitivity_required'],
  validation_method: 'Feasibility analysis against current gravimeter capabilities',
  status: 'defined'
});

// ============================================================
// PHYSICAL LAWS AND EQUATIONS
// ============================================================

CREATE (l:PhysicalLaw {
  id: 'casimir_formula',
  name: 'Casimir Energy Density',
  equation: 'ρ = -(π²ℏc)/(720a⁴)',
  description: 'Vacuum energy density between parallel conducting plates',
  type: 'behavioral_law',
  domain: 'quantum_electrodynamics'
});

CREATE (l:PhysicalLaw {
  id: 'einstein_field_equations',
  name: 'Einstein Field Equations',
  equation: 'G_μν = (8πG/c⁴) T_μν',
  description: 'Fundamental equation relating spacetime geometry to energy-momentum',
  type: 'behavioral_law',
  domain: 'general_relativity'
});

CREATE (l:PhysicalLaw {
  id: 'alcubierre_metric',
  name: 'Alcubierre Metric',
  equation: 'ds² = -dt² + (dx - v_s f(r_s) dt)² + dy² + dz²',
  description: 'Warp bubble line element',
  type: 'solution',
  domain: 'general_relativity'
});

// ============================================================
// RELATIONSHIPS
// ============================================================

// Vacuum field has states
MATCH (v:VacuumField {id: 'vacuum_substrate'})
MATCH (s:VacuumState)
CREATE (v)-[:HAS_STATE]->(s);

// Vacuum states relate to metrics
MATCH (s:VacuumState {id: 'unperturbed'})
MATCH (g:SpacetimeMetric {id: 'minkowski'})
CREATE (s)-[:CORRESPONDS_TO {description: 'Flat vacuum = flat spacetime'}]->(g);

// Mass emerges from vacuum
MATCH (v:VacuumField {id: 'vacuum_substrate'})
MATCH (m:MassEntity {id: 'mass_as_deficit'})
CREATE (m)-[:EMERGES_FROM {mechanism: 'localized_deficit'}]->(v);

// Vacuum-metric identity (key ontological claim)
MATCH (v:VacuumField {id: 'vacuum_substrate'})
MATCH (g:SpacetimeMetric {id: 'minkowski'})
CREATE (v)-[:IDENTICAL_TO {
  description: 'Not causally related but two descriptions of same phenomenon',
  ontological_status: 'hypothesis'
}]->(g);

// Warp configurations require vacuum states
MATCH (w:WarpConfiguration {id: 'alcubierre_spherical'})
MATCH (s_sup:VacuumState {id: 'suppressed'})
MATCH (s_enh:VacuumState {id: 'enhanced'})
CREATE (w)-[:REQUIRES {component: 'front_suppressor', mechanism: 'Casimir geometry'}]->(s_sup)
CREATE (w)-[:REQUIRES {component: 'rear_enhancer', mechanism: 'energy injection'}]->(s_enh);

// Experiments study entities
MATCH (e:Experiment {id: 'static_casimir_mapping'})
MATCH (v:VacuumField {id: 'vacuum_substrate'})
CREATE (e)-[:STUDIES]->(v);

MATCH (e:Experiment {id: 'warp_energy_requirements'})
MATCH (w:WarpConfiguration)
CREATE (e)-[:STUDIES]->(w);

// Laws govern phenomena
MATCH (l:PhysicalLaw {id: 'casimir_formula'})
MATCH (s:VacuumState {id: 'suppressed'})
CREATE (l)-[:DESCRIBES]->(s);

MATCH (l:PhysicalLaw {id: 'einstein_field_equations'})
MATCH (g:SpacetimeMetric)
CREATE (l)-[:GOVERNS]->(g);

// Metrics relate to warp configurations
MATCH (g:SpacetimeMetric {id: 'alcubierre'})
MATCH (w:WarpConfiguration)
WHERE w.geometry_type IN ['spherical', 'toroidal']
CREATE (w)-[:IMPLEMENTS]->(g);

// ============================================================
// SIMULATION TRACKING
// ============================================================

// Create simulation template
CREATE (st:SimulationTemplate {
  id: 'vacuum_propulsion_sim',
  name: 'Vacuum Propulsion Simulation',
  engine: 'ROOTSTAR-API',
  language: 'Rust',
  modules: ['vacuum_field', 'spacetime', 'propulsion', 'experiments'],
  output_formats: ['VTK', 'OpenFOAM', 'VTK.js JSON']
});

// Link experiments to simulation template
MATCH (e:Experiment)
MATCH (st:SimulationTemplate {id: 'vacuum_propulsion_sim'})
CREATE (e)-[:SIMULATED_BY]->(st);

// ============================================================
// ONTOLOGICAL CLASSIFICATION
// ============================================================

CREATE (oc:OntologicalClassification {
  id: 'vacuum_ontology',
  name: 'Vacuum Energy Ontology',
  layers: ['Observations', 'Behavioral Laws', 'Theoretical Entities', 'Ontological Candidates'],
  description: 'OPRS classification framework for vacuum energy research'
});

// Classify entities
MATCH (oc:OntologicalClassification {id: 'vacuum_ontology'})
MATCH (l:PhysicalLaw)
CREATE (l)-[:CLASSIFIED_AS {layer: 'Behavioral Laws'}]->(oc);

MATCH (oc:OntologicalClassification {id: 'vacuum_ontology'})
MATCH (v:VacuumField)
CREATE (v)-[:CLASSIFIED_AS {layer: 'Ontological Candidates', status: 'debated'}]->(oc);

MATCH (oc:OntologicalClassification {id: 'vacuum_ontology'})
MATCH (m:MassEntity)
CREATE (m)-[:CLASSIFIED_AS {layer: 'Ontological Candidates', status: 'hypothesis'}]->(oc);

// ============================================================
// RETURN SUMMARY
// ============================================================

RETURN 'Vacuum Energy Propulsion Schema Initialized' AS status;
