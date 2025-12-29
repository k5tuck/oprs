/**
 * Theory Formation Pipeline
 * Synthesizes research insights into formal theories with testable predictions
 */

import { db, schema, createVectorService } from '@oprs/database';
import { eq, and, desc, inArray } from 'drizzle-orm';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// Theory types
export interface TheoryComponent {
  type: 'axiom' | 'postulate' | 'derivation' | 'prediction' | 'constraint';
  statement: string;
  formalExpression?: string; // LaTeX or symbolic form
  confidence: number;
  sources: string[];
  dependencies?: string[]; // IDs of other components this depends on
}

export interface ExperimentalTest {
  id: string;
  hypothesis: string;
  methodology: string;
  expectedOutcome: string;
  requiredEquipment: string[];
  estimatedDifficulty: 'low' | 'medium' | 'high';
  relatedComponents: string[];
}

export interface FormulatedTheory {
  id: string;
  name: string;
  domain: string;
  summary: string;
  components: TheoryComponent[];
  predictions: string[];
  experimentalTests: ExperimentalTest[];
  relatedPapers: { id: string; title: string; contribution: string }[];
  contradictions: { id: string; description: string; resolution?: string }[];
  confidence: number;
  status: 'draft' | 'under_review' | 'refined' | 'validated';
  createdAt: string;
  updatedAt: string;
}

// AI call helper
async function callAI(prompt: string, maxTokens = 2048): Promise<string | null> {
  // Try Ollama first
  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        options: { num_ctx: 8192 },
      }),
    });

    if (response.ok) {
      const data = await response.json() as { message: { content: string } };
      return data.message?.content || null;
    }
  } catch (error) {
    console.warn('Ollama request failed:', error);
  }

  // Fallback to Anthropic
  if (ANTHROPIC_API_KEY) {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (response.ok) {
        const data = await response.json() as { content: Array<{ text: string }> };
        return data.content[0]?.text || null;
      }
    } catch (error) {
      console.warn('Anthropic request failed:', error);
    }
  }

  return null;
}

/**
 * Analyze papers and extract theoretical components
 */
export async function extractTheoreticalComponents(
  papers: Array<{ id: string; title: string; abstract: string }>,
  focusDomain: string
): Promise<TheoryComponent[]> {
  const paperSummaries = papers.slice(0, 10).map((p, i) =>
    `Paper ${i + 1} (ID: ${p.id}): "${p.title}"\nAbstract: ${p.abstract}`
  ).join('\n\n');

  const prompt = `Analyze these research papers in the domain of ${focusDomain} and extract theoretical components:

${paperSummaries}

Extract the following types of components:
1. **Axioms**: Fundamental assumptions that are taken as true
2. **Postulates**: Proposed principles based on observations
3. **Derivations**: Logical consequences from axioms/postulates
4. **Predictions**: Testable claims that follow from the theory
5. **Constraints**: Boundary conditions or limitations

For each component, provide:
- type: axiom/postulate/derivation/prediction/constraint
- statement: Clear statement of the component
- formalExpression: Mathematical expression if applicable (LaTeX)
- confidence: 0.0-1.0 based on evidence strength
- sources: Paper indices (1-based) that support this component

Respond with a JSON array:
[{
  "type": "axiom",
  "statement": "...",
  "formalExpression": "...",
  "confidence": 0.8,
  "sources": [1, 3]
}]

Extract 5-15 key components.`;

  const response = await callAI(prompt, 2048);
  if (!response) return [];

  try {
    const jsonMatch = response.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const components = JSON.parse(jsonMatch[0]) as Array<{
      type: string;
      statement: string;
      formalExpression?: string;
      confidence: number;
      sources: number[];
    }>;

    return components.map(c => ({
      type: c.type as TheoryComponent['type'],
      statement: c.statement,
      formalExpression: c.formalExpression,
      confidence: c.confidence,
      sources: c.sources.map(i => papers[i - 1]?.id).filter(Boolean),
    }));
  } catch (error) {
    console.error('Failed to parse theoretical components:', error);
    return [];
  }
}

/**
 * Synthesize components into a coherent theory
 */
export async function synthesizeTheory(
  components: TheoryComponent[],
  domain: string,
  focusAreas: string[]
): Promise<Omit<FormulatedTheory, 'id' | 'createdAt' | 'updatedAt' | 'status'> | null> {
  const componentsSummary = components.map((c, i) =>
    `${i + 1}. [${c.type.toUpperCase()}] ${c.statement}${c.formalExpression ? ` (${c.formalExpression})` : ''}`
  ).join('\n');

  const prompt = `Synthesize these theoretical components into a coherent physics theory in the domain of ${domain}${focusAreas.length > 0 ? `, focusing on: ${focusAreas.join(', ')}` : ''}:

Components:
${componentsSummary}

Create a unified theory by:
1. Identifying the core axioms and their relationships
2. Deriving logical consequences and predictions
3. Proposing experimental tests
4. Identifying potential contradictions or gaps

Respond with JSON:
{
  "name": "Name of the theory",
  "summary": "2-3 paragraph summary of the theory",
  "predictions": ["Testable prediction 1", "Testable prediction 2", ...],
  "experimentalTests": [{
    "hypothesis": "What to test",
    "methodology": "How to test it",
    "expectedOutcome": "What result would confirm/refute",
    "requiredEquipment": ["equipment1", "equipment2"],
    "estimatedDifficulty": "low/medium/high"
  }],
  "contradictions": [{
    "description": "Description of the contradiction",
    "resolution": "Proposed resolution if any"
  }],
  "confidence": 0.7
}`;

  const response = await callAI(prompt, 3000);
  if (!response) return null;

  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const theory = JSON.parse(jsonMatch[0]) as {
      name: string;
      summary: string;
      predictions: string[];
      experimentalTests: Array<{
        hypothesis: string;
        methodology: string;
        expectedOutcome: string;
        requiredEquipment: string[];
        estimatedDifficulty: string;
      }>;
      contradictions: Array<{
        description: string;
        resolution?: string;
      }>;
      confidence: number;
    };

    // Get all unique source paper IDs
    const paperIds = [...new Set(components.flatMap(c => c.sources))];

    return {
      name: theory.name,
      domain,
      summary: theory.summary,
      components,
      predictions: theory.predictions,
      experimentalTests: theory.experimentalTests.map((t, i) => ({
        id: `test_${i}`,
        hypothesis: t.hypothesis,
        methodology: t.methodology,
        expectedOutcome: t.expectedOutcome,
        requiredEquipment: t.requiredEquipment,
        estimatedDifficulty: t.estimatedDifficulty as 'low' | 'medium' | 'high',
        relatedComponents: [],
      })),
      relatedPapers: paperIds.map(id => ({
        id,
        title: '',
        contribution: '',
      })),
      contradictions: theory.contradictions.map((c, i) => ({
        id: `contradiction_${i}`,
        description: c.description,
        resolution: c.resolution,
      })),
      confidence: theory.confidence,
    };
  } catch (error) {
    console.error('Failed to synthesize theory:', error);
    return null;
  }
}

/**
 * Refine a theory based on new evidence or feedback
 */
export async function refineTheory(
  theory: FormulatedTheory,
  newEvidence: string[],
  feedback: string
): Promise<FormulatedTheory | null> {
  const theoryDescription = `
Theory: ${theory.name}
Domain: ${theory.domain}
Summary: ${theory.summary}

Components (${theory.components.length}):
${theory.components.map(c => `- [${c.type}] ${c.statement}`).join('\n')}

Predictions:
${theory.predictions.map(p => `- ${p}`).join('\n')}

Current contradictions:
${theory.contradictions.map(c => `- ${c.description}`).join('\n')}
`;

  const prompt = `Refine this physics theory based on new evidence and feedback:

${theoryDescription}

New Evidence:
${newEvidence.map(e => `- ${e}`).join('\n')}

Feedback:
${feedback}

Analyze how the new evidence affects the theory and suggest refinements:

1. Which components should be modified, added, or removed?
2. Do any predictions need to be updated?
3. Are any contradictions resolved or new ones introduced?
4. How does the overall confidence change?

Respond with JSON containing the refined theory:
{
  "name": "Refined theory name (can stay same)",
  "summary": "Updated summary",
  "componentChanges": [
    {"action": "modify/add/remove", "componentIndex": 0, "newStatement": "..."}
  ],
  "updatedPredictions": ["prediction1", "prediction2"],
  "newContradictions": [{"description": "...", "resolution": "..."}],
  "resolvedContradictionIndices": [0],
  "confidence": 0.75
}`;

  const response = await callAI(prompt, 2048);
  if (!response) return null;

  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const refinements = JSON.parse(jsonMatch[0]) as {
      name: string;
      summary: string;
      componentChanges: Array<{
        action: 'modify' | 'add' | 'remove';
        componentIndex?: number;
        newStatement?: string;
        newType?: string;
        newFormalExpression?: string;
      }>;
      updatedPredictions: string[];
      newContradictions: Array<{ description: string; resolution?: string }>;
      resolvedContradictionIndices: number[];
      confidence: number;
    };

    // Apply refinements
    const refinedTheory: FormulatedTheory = {
      ...theory,
      name: refinements.name,
      summary: refinements.summary,
      predictions: refinements.updatedPredictions || theory.predictions,
      confidence: refinements.confidence,
      status: 'refined',
      updatedAt: new Date().toISOString(),
    };

    // Apply component changes
    const components = [...theory.components];
    for (const change of refinements.componentChanges || []) {
      if (change.action === 'modify' && change.componentIndex !== undefined) {
        if (components[change.componentIndex]) {
          components[change.componentIndex] = {
            ...components[change.componentIndex],
            statement: change.newStatement || components[change.componentIndex].statement,
            formalExpression: change.newFormalExpression,
            type: (change.newType as TheoryComponent['type']) || components[change.componentIndex].type,
          };
        }
      } else if (change.action === 'add' && change.newStatement) {
        components.push({
          type: (change.newType as TheoryComponent['type']) || 'postulate',
          statement: change.newStatement,
          formalExpression: change.newFormalExpression,
          confidence: 0.5,
          sources: [],
        });
      } else if (change.action === 'remove' && change.componentIndex !== undefined) {
        components.splice(change.componentIndex, 1);
      }
    }
    refinedTheory.components = components;

    // Handle contradictions
    const contradictions = theory.contradictions.filter(
      (_, i) => !(refinements.resolvedContradictionIndices || []).includes(i)
    );
    for (const newC of refinements.newContradictions || []) {
      contradictions.push({
        id: `contradiction_${contradictions.length}`,
        description: newC.description,
        resolution: newC.resolution,
      });
    }
    refinedTheory.contradictions = contradictions;

    return refinedTheory;
  } catch (error) {
    console.error('Failed to refine theory:', error);
    return null;
  }
}

/**
 * Generate experimental protocols for testing theory predictions
 */
export async function generateExperimentalProtocols(
  theory: FormulatedTheory
): Promise<ExperimentalTest[]> {
  const prompt = `Generate detailed experimental protocols to test this physics theory:

Theory: ${theory.name}
Domain: ${theory.domain}

Predictions to test:
${theory.predictions.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Key theoretical components:
${theory.components.filter(c => c.type === 'prediction' || c.type === 'postulate').map(c => `- ${c.statement}`).join('\n')}

For each prediction, design an experiment that:
1. Can definitively confirm or refute the prediction
2. Uses realistic equipment and methodology
3. Accounts for potential confounding factors
4. Specifies expected quantitative outcomes

Respond with a JSON array:
[{
  "hypothesis": "Specific hypothesis to test",
  "methodology": "Detailed step-by-step methodology",
  "expectedOutcome": "Quantitative expected result if hypothesis is true",
  "requiredEquipment": ["list", "of", "equipment"],
  "estimatedDifficulty": "low/medium/high",
  "controlExperiments": ["control 1", "control 2"],
  "successCriteria": "How to determine if the experiment succeeds"
}]`;

  const response = await callAI(prompt, 3000);
  if (!response) return [];

  try {
    const jsonMatch = response.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const protocols = JSON.parse(jsonMatch[0]) as Array<{
      hypothesis: string;
      methodology: string;
      expectedOutcome: string;
      requiredEquipment: string[];
      estimatedDifficulty: string;
      controlExperiments?: string[];
      successCriteria?: string;
    }>;

    return protocols.map((p, i) => ({
      id: `exp_${i}`,
      hypothesis: p.hypothesis,
      methodology: p.methodology + (p.controlExperiments ? `\n\nControl Experiments:\n${p.controlExperiments.join('\n')}` : ''),
      expectedOutcome: p.expectedOutcome + (p.successCriteria ? `\n\nSuccess Criteria: ${p.successCriteria}` : ''),
      requiredEquipment: p.requiredEquipment,
      estimatedDifficulty: p.estimatedDifficulty as 'low' | 'medium' | 'high',
      relatedComponents: [],
    }));
  } catch (error) {
    console.error('Failed to generate experimental protocols:', error);
    return [];
  }
}

/**
 * Validate theory consistency and identify logical gaps
 */
export async function validateTheoryConsistency(
  theory: FormulatedTheory
): Promise<{
  isConsistent: boolean;
  logicalGaps: string[];
  circularDependencies: string[];
  unsupportedClaims: string[];
  suggestions: string[];
}> {
  const prompt = `Analyze this physics theory for logical consistency and identify gaps:

Theory: ${theory.name}
Domain: ${theory.domain}

Axioms and Postulates:
${theory.components.filter(c => c.type === 'axiom' || c.type === 'postulate').map(c => `- ${c.statement}${c.formalExpression ? ` [${c.formalExpression}]` : ''}`).join('\n')}

Derivations:
${theory.components.filter(c => c.type === 'derivation').map(c => `- ${c.statement}`).join('\n')}

Predictions:
${theory.predictions.join('\n- ')}

Constraints:
${theory.components.filter(c => c.type === 'constraint').map(c => `- ${c.statement}`).join('\n')}

Analyze for:
1. Logical gaps: Missing steps in derivations
2. Circular dependencies: Components that depend on each other
3. Unsupported claims: Predictions not following from axioms
4. Internal contradictions

Respond with JSON:
{
  "isConsistent": true/false,
  "logicalGaps": ["gap 1", "gap 2"],
  "circularDependencies": ["description of circular dependency"],
  "unsupportedClaims": ["claim that lacks support"],
  "suggestions": ["suggestion for improvement"]
}`;

  const response = await callAI(prompt, 1500);

  const defaultResult = {
    isConsistent: true,
    logicalGaps: [],
    circularDependencies: [],
    unsupportedClaims: [],
    suggestions: [],
  };

  if (!response) return defaultResult;

  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return defaultResult;

    return JSON.parse(jsonMatch[0]);
  } catch {
    return defaultResult;
  }
}

/**
 * Find connections between this theory and other theories/research
 */
export async function findTheoryConnections(
  theory: FormulatedTheory,
  projectId: string
): Promise<{
  relatedTheories: string[];
  bridgeConcepts: string[];
  potentialUnifications: string[];
}> {
  const vectorService = createVectorService();

  // Search for related content using the theory summary
  const searchResults = await vectorService.search(
    theory.summary,
    `project_${projectId}`,
    10
  );

  // Get related papers from database
  const paperIds = searchResults
    .map(r => r.metadata?.paperId as string)
    .filter(Boolean);

  const relatedPapers = paperIds.length > 0
    ? await db.select().from(schema.papers).where(inArray(schema.papers.id, paperIds))
    : [];

  // Use AI to identify connections
  const paperTitles = relatedPapers.map(p => p.title).join(', ');

  const prompt = `Identify connections between this theory and related research:

Theory: ${theory.name}
Summary: ${theory.summary}

Key predictions:
${theory.predictions.join('\n- ')}

Related papers found: ${paperTitles}

Identify:
1. Related theoretical frameworks
2. Bridge concepts that connect different theories
3. Potential unification opportunities

Respond with JSON:
{
  "relatedTheories": ["theory 1", "theory 2"],
  "bridgeConcepts": ["concept that bridges theories"],
  "potentialUnifications": ["how theories could be unified"]
}`;

  const response = await callAI(prompt, 1000);

  const defaultResult = {
    relatedTheories: [],
    bridgeConcepts: [],
    potentialUnifications: [],
  };

  if (!response) return defaultResult;

  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return defaultResult;

    return JSON.parse(jsonMatch[0]);
  } catch {
    return defaultResult;
  }
}

/**
 * Full theory formation pipeline
 */
export async function runTheoryFormationPipeline(
  projectId: string,
  domain: string,
  focusAreas: string[] = []
): Promise<FormulatedTheory | null> {
  // Step 1: Get papers from the project
  const papers = await db.select({
    id: schema.papers.id,
    title: schema.papers.title,
    abstract: schema.papers.abstract,
  }).from(schema.papers)
    .where(eq(schema.papers.projectId, projectId))
    .limit(20);

  if (papers.length < 2) {
    console.warn('Not enough papers for theory formation');
    return null;
  }

  // Step 2: Extract theoretical components
  const components = await extractTheoreticalComponents(
    papers.map(p => ({
      id: p.id,
      title: p.title,
      abstract: p.abstract || '',
    })),
    domain
  );

  if (components.length < 3) {
    console.warn('Not enough components extracted');
    return null;
  }

  // Step 3: Synthesize into a theory
  const theory = await synthesizeTheory(components, domain, focusAreas);
  if (!theory) return null;

  // Step 4: Enrich with paper details
  const paperDetails = await db.select({
    id: schema.papers.id,
    title: schema.papers.title,
  }).from(schema.papers)
    .where(inArray(schema.papers.id, theory.relatedPapers.map(p => p.id)));

  const paperMap = new Map(paperDetails.map(p => [p.id, p.title]));
  theory.relatedPapers = theory.relatedPapers.map(p => ({
    ...p,
    title: paperMap.get(p.id) || 'Unknown',
  }));

  // Step 5: Generate experimental tests
  const fullTheory: FormulatedTheory = {
    ...theory,
    id: crypto.randomUUID(),
    status: 'draft',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const experiments = await generateExperimentalProtocols(fullTheory);
  fullTheory.experimentalTests = experiments;

  // Step 6: Validate consistency
  const validation = await validateTheoryConsistency(fullTheory);
  if (!validation.isConsistent) {
    fullTheory.contradictions = [
      ...fullTheory.contradictions,
      ...validation.logicalGaps.map(g => ({ id: crypto.randomUUID(), description: `Logical gap: ${g}` })),
      ...validation.unsupportedClaims.map(c => ({ id: crypto.randomUUID(), description: `Unsupported: ${c}` })),
    ];
    fullTheory.confidence *= 0.8; // Reduce confidence for inconsistent theories
  }

  return fullTheory;
}

export default {
  extractTheoreticalComponents,
  synthesizeTheory,
  refineTheory,
  generateExperimentalProtocols,
  validateTheoryConsistency,
  findTheoryConnections,
  runTheoryFormationPipeline,
};
