import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  real,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const userRoleEnum = pgEnum('user_role', ['admin', 'researcher', 'viewer']);
export const projectStatusEnum = pgEnum('project_status', ['draft', 'active', 'completed', 'archived']);
export const simulationStatusEnum = pgEnum('simulation_status', ['pending', 'running', 'completed', 'failed']);
export const agentStatusEnum = pgEnum('agent_status', ['idle', 'working', 'error']);
export const contradictionSeverityEnum = pgEnum('contradiction_severity', ['high', 'medium', 'low']);
export const contradictionTypeEnum = pgEnum('contradiction_type', ['experimental', 'theoretical', 'methodological']);
export const contradictionStatusEnum = pgEnum('contradiction_status', ['open', 'investigating', 'resolved', 'dismissed']);
export const candidateCategoryEnum = pgEnum('candidate_category', ['entity', 'process', 'property', 'relationship']);
export const candidateStatusEnum = pgEnum('candidate_status', ['proposed', 'under_review', 'accepted', 'rejected']);
export const unknownLevelEnum = pgEnum('unknown_level', ['fundamental', 'derived', 'peripheral']);
export const unknownStatusEnum = pgEnum('unknown_status', ['open', 'investigating', 'partially_resolved', 'resolved']);
export const simulationTypeEnum = pgEnum('simulation_type', ['casimir', 'fdtd']);
export const equationDomainEnum = pgEnum('equation_domain', ['quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other']);
export const visualizationTypeEnum = pgEnum('visualization_type', ['casimir_pressure', 'fdtd_field', 'casimir_sweep', 'custom']);
export const visualizationFormatEnum = pgEnum('visualization_format', ['vtk', 'openfoam', 'csv', 'json']);
export const hypothesisStatusEnum = pgEnum('hypothesis_status', ['draft', 'proposed', 'testing', 'validated', 'refuted', 'refined', 'archived']);
export const hypothesisOriginEnum = pgEnum('hypothesis_origin', ['manual', 'ai_generated', 'paper_derived', 'experiment_derived', 'synthesis']);

// Domain system enums
export const domainIdEnum = pgEnum('domain_id', ['physics', 'biology', 'chemistry', 'materials_science', 'earth_science', 'interdisciplinary']);
export const entityCategoryEnum = pgEnum('entity_category', ['concept', 'entity', 'process', 'property', 'measurement', 'structure']);
export const semanticTypeEnum = pgEnum('semantic_type', ['causes', 'contains', 'transforms', 'measures', 'describes', 'contradicts', 'supports', 'requires', 'produces', 'inhibits', 'catalyzes', 'binds', 'interacts']);

// Users table
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: userRoleEnum('role').default('researcher').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// User settings table
export const userSettings = pgTable('user_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull().unique(),
  theme: varchar('theme', { length: 20 }).default('system').notNull(),
  notifications: jsonb('notifications').default({
    email: true,
    push: true,
    research_updates: true,
    system_alerts: true,
  }).notNull(),
  apiKeys: jsonb('api_keys').default({}).notNull(),
  databaseConfig: jsonb('database_config').default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Research projects table
export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  status: projectStatusEnum('status').default('active').notNull(),
  tags: jsonb('tags').default([]).notNull(),
  // Domain configuration
  domainId: domainIdEnum('domain_id').default('physics').notNull(),
  subdomains: jsonb('subdomains').default([]).notNull(), // Array of subdomain IDs
  domainConfig: jsonb('domain_config').default({}).notNull(), // ProjectDomainConfig
  enabledSimulations: jsonb('enabled_simulations').default([]).notNull(), // Array of simulation type IDs
  visualizationPreferences: jsonb('visualization_preferences').default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Papers table
export const papers = pgTable('papers', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  authors: jsonb('authors').default([]).notNull(),
  abstract: text('abstract'),
  source: varchar('source', { length: 50 }).notNull(),
  url: varchar('url', { length: 500 }),
  pdfUrl: varchar('pdf_url', { length: 500 }),
  pdfPath: varchar('pdf_path', { length: 255 }),
  arxivId: varchar('arxiv_id', { length: 50 }),
  doi: varchar('doi', { length: 100 }),
  pubmedId: varchar('pubmed_id', { length: 50 }),
  journal: varchar('journal', { length: 300 }),
  publishedDate: varchar('published_date', { length: 50 }),
  citations: integer('citations'),
  tags: jsonb('tags').default([]).notNull(),
  metadata: jsonb('metadata').default({}).notNull(),
  vectorId: varchar('vector_id', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Simulations table
export const simulations = pgTable('simulations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // Legacy field, kept for backward compatibility
  // Domain-aware simulation fields
  domainId: domainIdEnum('domain_id').default('physics').notNull(),
  simulationTypeId: varchar('simulation_type_id', { length: 100 }), // References SimulationType.id
  engineId: varchar('engine_id', { length: 100 }), // References which engine ran it
  parameters: jsonb('parameters').default({}).notNull(),
  results: jsonb('results'), // SimulationOutputData
  visualizationHints: jsonb('visualization_hints').default([]).notNull(), // Array of VisualizationHint
  status: simulationStatusEnum('status').default('pending').notNull(),
  progress: integer('progress').default(0).notNull(),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

// Visualizations table (stores VTK/OpenFOAM visualization data)
export const visualizations = pgTable('visualizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  simulationId: uuid('simulation_id').references(() => simulations.id),
  projectId: uuid('project_id').references(() => projects.id),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  type: visualizationTypeEnum('type').notNull(),
  format: visualizationFormatEnum('format').default('json').notNull(),
  // VTK-compatible mesh data
  meshData: jsonb('mesh_data').notNull(), // { points, cells, scalars, vectors }
  // Visualization settings
  colorMap: varchar('color_map', { length: 50 }).default('coolToWarm'),
  scalarRange: jsonb('scalar_range'), // [min, max]
  cameraPosition: jsonb('camera_position'), // [x, y, z]
  // Metadata
  metadata: jsonb('metadata').default({}).notNull(),
  // Thumbnail for quick preview (base64 encoded small image)
  thumbnail: text('thumbnail'),
  // Tags for organization
  tags: jsonb('tags').default([]).notNull(),
  isPublic: boolean('is_public').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Conversations table
export const conversations = pgTable('conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  messageCount: integer('message_count').default(0).notNull(),
  metadata: jsonb('metadata').default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Agent messages table
export const agentMessages = pgTable('agent_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  conversationId: uuid('conversation_id').references(() => conversations.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  role: varchar('role', { length: 20 }).notNull(), // 'user' or 'assistant'
  agentRole: varchar('agent_role', { length: 50 }),
  content: text('content').notNull(),
  metadata: jsonb('metadata').default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Analytics events table
export const analyticsEvents = pgTable('analytics_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id),
  eventType: varchar('event_type', { length: 50 }).notNull(),
  eventData: jsonb('event_data').default({}).notNull(),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

// Contradictions table (research conflicts)
export const contradictions = pgTable('contradictions', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description').notNull(),
  severity: contradictionSeverityEnum('severity').notNull(),
  type: contradictionTypeEnum('type').notNull(),
  status: contradictionStatusEnum('status').default('open').notNull(),
  sources: jsonb('sources').default([]).notNull(),
  potentialResolutions: jsonb('potential_resolutions').default([]).notNull(),
  relatedConcepts: jsonb('related_concepts').default([]).notNull(),
  projectId: uuid('project_id').references(() => projects.id),
  discoveredAt: timestamp('discovered_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Ontological candidates table (new concepts/entities)
export const ontologicalCandidates = pgTable('ontological_candidates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull(),
  category: candidateCategoryEnum('category').notNull(),
  status: candidateStatusEnum('status').default('proposed').notNull(),
  confidence: real('confidence').notNull(),
  evidence: jsonb('evidence').default([]).notNull(),
  implications: jsonb('implications').default([]).notNull(),
  experimentalTests: jsonb('experimental_tests').default([]).notNull(),
  proposedBy: varchar('proposed_by', { length: 100 }),
  projectId: uuid('project_id').references(() => projects.id),
  proposedAt: timestamp('proposed_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Research unknowns table (research questions)
export const researchUnknowns = pgTable('research_unknowns', {
  id: uuid('id').defaultRandom().primaryKey(),
  question: text('question').notNull(),
  context: text('context').notNull(),
  level: unknownLevelEnum('level').notNull(),
  status: unknownStatusEnum('status').default('open').notNull(),
  relatedConcepts: jsonb('related_concepts').default([]).notNull(),
  potentialApproaches: jsonb('potential_approaches').default([]).notNull(),
  parentId: uuid('parent_id'),
  projectId: uuid('project_id').references(() => projects.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Equations table (mathematical/physics equations)
export const equations = pgTable('equations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  latex: text('latex').notNull(),
  description: text('description').notNull(),
  domain: equationDomainEnum('domain').notNull(),
  variables: jsonb('variables').default([]).notNull(), // Array of { symbol, name, unit, description }
  constants: jsonb('constants').default([]).notNull(), // Array of { symbol, name, value, unit }
  derivation: text('derivation'),
  assumptions: jsonb('assumptions').default([]).notNull(), // Array of assumption strings
  applications: jsonb('applications').default([]).notNull(), // Array of application strings
  relatedEquationIds: jsonb('related_equation_ids').default([]).notNull(), // Array of equation UUIDs
  tags: jsonb('tags').default([]).notNull(),
  source: varchar('source', { length: 500 }), // Reference (paper, textbook, etc.)
  sourceUrl: varchar('source_url', { length: 500 }),
  projectId: uuid('project_id').references(() => projects.id),
  createdBy: uuid('created_by').references(() => users.id),
  isVerified: boolean('is_verified').default(false).notNull(),
  usageCount: integer('usage_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Paper similarities table
export const paperSimilarities = pgTable('paper_similarities', {
  id: uuid('id').defaultRandom().primaryKey(),
  paperId1: uuid('paper_id_1').references(() => papers.id).notNull(),
  paperId2: uuid('paper_id_2').references(() => papers.id).notNull(),
  similarityScore: real('similarity_score').notNull(),
  similarityType: varchar('similarity_type', { length: 50 }).notNull(),
  commonConcepts: jsonb('common_concepts').default([]).notNull(),
  differences: jsonb('differences').default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Hypotheses table
export const hypotheses = pgTable('hypotheses', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: varchar('title', { length: 500 }).notNull(),
  statement: text('statement').notNull(),
  description: text('description'),
  domain: equationDomainEnum('domain').notNull(),
  status: hypothesisStatusEnum('status').default('draft').notNull(),
  origin: hypothesisOriginEnum('origin').default('manual').notNull(),
  confidence: real('confidence').default(0.5).notNull(),
  // Predictions that can be tested experimentally
  predictions: jsonb('predictions').default([]).notNull(), // Array of { id, description, testable, expectedOutcome, status }
  // Evidence supporting or refuting the hypothesis
  evidence: jsonb('evidence').default([]).notNull(), // Array of { id, type, description, sourceType, sourceId, impact, addedAt }
  // Related hypotheses (derived from, supports, contradicts)
  relations: jsonb('relations').default([]).notNull(), // Array of { id, targetId, relationType, description }
  // Source tracking
  sourcePaperId: uuid('source_paper_id').references(() => papers.id),
  sourceExperimentId: uuid('source_experiment_id').references(() => simulations.id),
  // Mathematical formulation
  mathematicalFormulation: text('mathematical_formulation'),
  // Research implications
  implications: jsonb('implications').default([]).notNull(), // Array of strings
  // Suggested experiments
  suggestedExperiments: jsonb('suggested_experiments').default([]).notNull(), // Array of { id, title, description, parameters, expectedResults }
  // Tags for organization
  tags: jsonb('tags').default([]).notNull(),
  // User and project ownership
  projectId: uuid('project_id').references(() => projects.id),
  createdBy: uuid('created_by').references(() => users.id),
  // AI generation metadata
  generationPrompt: text('generation_prompt'),
  generationStyle: varchar('generation_style', { length: 50 }),
  // Refinement history
  refinementHistory: jsonb('refinement_history').default([]).notNull(), // Array of { version, statement, refinedAt, refinementNotes }
  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Paper extracted concepts table
export const paperConcepts = pgTable('paper_concepts', {
  id: uuid('id').defaultRandom().primaryKey(),
  paperId: uuid('paper_id').references(() => papers.id).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // 'entity', 'property', 'process', 'relationship'
  description: text('description'),
  confidence: real('confidence').default(0.5).notNull(),
  mentions: integer('mentions').default(1).notNull(),
  relatedConcepts: jsonb('related_concepts').default([]).notNull(), // Array of concept names
  pageNumbers: jsonb('page_numbers').default([]).notNull(), // Array of page numbers where mentioned
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Paper extracted equations table
export const paperEquations = pgTable('paper_equations', {
  id: uuid('id').defaultRandom().primaryKey(),
  paperId: uuid('paper_id').references(() => papers.id).notNull(),
  name: varchar('name', { length: 255 }),
  latex: text('latex').notNull(),
  context: text('context'),
  pageNumber: integer('page_number'),
  variables: jsonb('variables').default([]).notNull(), // Array of { symbol, meaning }
  linkedEquationId: uuid('linked_equation_id').references(() => equations.id), // Link to equations database
  confidence: real('confidence').default(0.5).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Knowledge Graph Entities table (domain-aware)
export const kgEntities = pgTable('kg_entities', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  // Domain-aware entity type
  domainId: domainIdEnum('domain_id').notNull(),
  entityType: varchar('entity_type', { length: 100 }).notNull(), // e.g., 'gene', 'molecule', 'vacuum_field'
  category: entityCategoryEnum('category').notNull(),
  // Core properties
  label: varchar('label', { length: 500 }).notNull(),
  description: text('description'),
  properties: jsonb('properties').default({}).notNull(), // Domain-specific properties
  // Vector embedding for similarity search
  vectorId: varchar('vector_id', { length: 100 }), // Reference to Qdrant vector
  embedding: jsonb('embedding'), // Optionally store embedding directly
  // Neo4j sync tracking
  neo4jId: varchar('neo4j_id', { length: 100 }), // ID in Neo4j graph
  syncedAt: timestamp('synced_at'),
  // Source tracking
  sourcePaperId: uuid('source_paper_id').references(() => papers.id),
  sourceSimulationId: uuid('source_simulation_id').references(() => simulations.id),
  confidence: real('confidence').default(1.0).notNull(),
  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Knowledge Graph Relationships table (domain-aware)
export const kgRelationships = pgTable('kg_relationships', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  // Source and target entities
  sourceEntityId: uuid('source_entity_id').references(() => kgEntities.id).notNull(),
  targetEntityId: uuid('target_entity_id').references(() => kgEntities.id).notNull(),
  // Domain-aware relationship type
  domainId: domainIdEnum('domain_id').notNull(),
  relationshipType: varchar('relationship_type', { length: 100 }).notNull(), // e.g., 'regulates', 'catalyzes'
  semanticType: semanticTypeEnum('semantic_type').notNull(),
  // Properties
  properties: jsonb('properties').default({}).notNull(),
  confidence: real('confidence').default(1.0).notNull(),
  // Neo4j sync
  neo4jId: varchar('neo4j_id', { length: 100 }),
  syncedAt: timestamp('synced_at'),
  // Source tracking
  sourcePaperId: uuid('source_paper_id').references(() => papers.id),
  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  settings: one(userSettings),
  projects: many(projects),
  simulations: many(simulations),
  visualizations: many(visualizations),
  conversations: many(conversations),
  messages: many(agentMessages),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  user: one(users, {
    fields: [conversations.userId],
    references: [users.id],
  }),
  messages: many(agentMessages),
}));

export const agentMessagesRelations = relations(agentMessages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [agentMessages.conversationId],
    references: [conversations.id],
  }),
  user: one(users, {
    fields: [agentMessages.userId],
    references: [users.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  papers: many(papers),
  simulations: many(simulations),
}));

export const papersRelations = relations(papers, ({ one }) => ({
  project: one(projects, {
    fields: [papers.projectId],
    references: [projects.id],
  }),
}));

export const simulationsRelations = relations(simulations, ({ one, many }) => ({
  user: one(users, {
    fields: [simulations.userId],
    references: [users.id],
  }),
  project: one(projects, {
    fields: [simulations.projectId],
    references: [projects.id],
  }),
  visualizations: many(visualizations),
}));

export const visualizationsRelations = relations(visualizations, ({ one }) => ({
  user: one(users, {
    fields: [visualizations.userId],
    references: [users.id],
  }),
  simulation: one(simulations, {
    fields: [visualizations.simulationId],
    references: [simulations.id],
  }),
  project: one(projects, {
    fields: [visualizations.projectId],
    references: [projects.id],
  }),
}));

export const equationsRelations = relations(equations, ({ one }) => ({
  project: one(projects, {
    fields: [equations.projectId],
    references: [projects.id],
  }),
  creator: one(users, {
    fields: [equations.createdBy],
    references: [users.id],
  }),
}));

export const hypothesesRelations = relations(hypotheses, ({ one }) => ({
  project: one(projects, {
    fields: [hypotheses.projectId],
    references: [projects.id],
  }),
  creator: one(users, {
    fields: [hypotheses.createdBy],
    references: [users.id],
  }),
  sourcePaper: one(papers, {
    fields: [hypotheses.sourcePaperId],
    references: [papers.id],
  }),
  sourceExperiment: one(simulations, {
    fields: [hypotheses.sourceExperimentId],
    references: [simulations.id],
  }),
}));

export const paperConceptsRelations = relations(paperConcepts, ({ one }) => ({
  paper: one(papers, {
    fields: [paperConcepts.paperId],
    references: [papers.id],
  }),
}));

export const paperEquationsRelations = relations(paperEquations, ({ one }) => ({
  paper: one(papers, {
    fields: [paperEquations.paperId],
    references: [papers.id],
  }),
  linkedEquation: one(equations, {
    fields: [paperEquations.linkedEquationId],
    references: [equations.id],
  }),
}));

export const kgEntitiesRelations = relations(kgEntities, ({ one, many }) => ({
  project: one(projects, {
    fields: [kgEntities.projectId],
    references: [projects.id],
  }),
  sourcePaper: one(papers, {
    fields: [kgEntities.sourcePaperId],
    references: [papers.id],
  }),
  sourceSimulation: one(simulations, {
    fields: [kgEntities.sourceSimulationId],
    references: [simulations.id],
  }),
  outgoingRelationships: many(kgRelationships),
}));

export const kgRelationshipsRelations = relations(kgRelationships, ({ one }) => ({
  project: one(projects, {
    fields: [kgRelationships.projectId],
    references: [projects.id],
  }),
  sourceEntity: one(kgEntities, {
    fields: [kgRelationships.sourceEntityId],
    references: [kgEntities.id],
  }),
  targetEntity: one(kgEntities, {
    fields: [kgRelationships.targetEntityId],
    references: [kgEntities.id],
  }),
  sourcePaper: one(papers, {
    fields: [kgRelationships.sourcePaperId],
    references: [papers.id],
  }),
}));

// Password reset tokens table
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Types
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Paper = typeof papers.$inferSelect;
export type NewPaper = typeof papers.$inferInsert;
export type Simulation = typeof simulations.$inferSelect;
export type NewSimulation = typeof simulations.$inferInsert;
export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
export type AgentMessage = typeof agentMessages.$inferSelect;
export type NewAgentMessage = typeof agentMessages.$inferInsert;
export type Contradiction = typeof contradictions.$inferSelect;
export type NewContradiction = typeof contradictions.$inferInsert;
export type OntologicalCandidate = typeof ontologicalCandidates.$inferSelect;
export type NewOntologicalCandidate = typeof ontologicalCandidates.$inferInsert;
export type ResearchUnknown = typeof researchUnknowns.$inferSelect;
export type NewResearchUnknown = typeof researchUnknowns.$inferInsert;
export type PaperSimilarity = typeof paperSimilarities.$inferSelect;
export type NewPaperSimilarity = typeof paperSimilarities.$inferInsert;
export type Equation = typeof equations.$inferSelect;
export type NewEquation = typeof equations.$inferInsert;
export type Visualization = typeof visualizations.$inferSelect;
export type NewVisualization = typeof visualizations.$inferInsert;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type NewPasswordResetToken = typeof passwordResetTokens.$inferInsert;
export type Hypothesis = typeof hypotheses.$inferSelect;
export type NewHypothesis = typeof hypotheses.$inferInsert;
export type PaperConcept = typeof paperConcepts.$inferSelect;
export type NewPaperConcept = typeof paperConcepts.$inferInsert;
export type PaperEquation = typeof paperEquations.$inferSelect;
export type NewPaperEquation = typeof paperEquations.$inferInsert;
export type KgEntity = typeof kgEntities.$inferSelect;
export type NewKgEntity = typeof kgEntities.$inferInsert;
export type KgRelationship = typeof kgRelationships.$inferSelect;
export type NewKgRelationship = typeof kgRelationships.$inferInsert;
