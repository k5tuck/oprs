import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { initializeDatabase } from '@oprs/database';

import { agentRoutes } from './routes/agents';
import { researchRoutes } from './routes/research';
import { simulationRoutes } from './routes/simulations';
import { healthRoutes } from './routes/health';
import { authRoutes } from './routes/auth';
import { knowledgeRoutes } from './routes/knowledge';
import { analyticsRoutes } from './routes/analytics';
import { settingsRoutes } from './routes/settings';
import { vectorRoutes } from './routes/vectors';
import { insightsRoutes } from './routes/insights';
import { conversationRoutes } from './routes/conversations';
import { equationRoutes } from './routes/equations';
import { visualizationRoutes } from './routes/visualizations';
import { paperAnalysisRoutes } from './routes/paper-analysis';
import { papersRoutes } from './routes/papers';
import { theoryRoutes } from './routes/theories';
import { vacuumSimulationRoutes } from './routes/vacuum-simulations';
import { hypothesesRoutes } from './routes/hypotheses';
import { paperExtractionRoutes } from './routes/paper-extraction';
import { initializeAgents } from './services/agent-service';

const app = new Hono();

// Middleware
app.use('*', logger());

// Environment-aware CORS configuration
const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3000', 'http://localhost:5173'];

app.use(
  '*',
  cors({
    origin: corsOrigins,
    credentials: true,
  })
);

// Routes
app.route('/health', healthRoutes);
app.route('/api/auth', authRoutes);
app.route('/api/agents', agentRoutes);
app.route('/api/research', researchRoutes);
app.route('/api/simulations', simulationRoutes);
app.route('/api/knowledge', knowledgeRoutes);
app.route('/api/analytics', analyticsRoutes);
app.route('/api/settings', settingsRoutes);
app.route('/api/vectors', vectorRoutes);
app.route('/api/insights', insightsRoutes);
app.route('/api/conversations', conversationRoutes);
app.route('/api/equations', equationRoutes);
app.route('/api/visualizations', visualizationRoutes);
app.route('/api/papers', paperAnalysisRoutes);
app.route('/api/external-papers', papersRoutes);
app.route('/api/theories', theoryRoutes);
app.route('/api/vacuum-simulations', vacuumSimulationRoutes);
app.route('/api/hypotheses', hypothesesRoutes);
app.route('/api/paper-extraction', paperExtractionRoutes);

// Root
app.get('/', (c) => {
  return c.json({
    name: 'OPRS API',
    version: '0.1.0',
    description: 'Ontological Physics Research System Backend',
    endpoints: {
      health: '/health',
      auth: '/api/auth',
      agents: '/api/agents',
      research: '/api/research',
      papers: '/api/papers',
      externalPapers: '/api/external-papers',
      simulations: '/api/simulations',
      visualizations: '/api/visualizations',
      knowledge: '/api/knowledge',
      analytics: '/api/analytics',
      settings: '/api/settings',
      vectors: '/api/vectors',
      insights: '/api/insights',
      conversations: '/api/conversations',
      equations: '/api/equations',
      theories: '/api/theories',
      vacuumSimulations: '/api/vacuum-simulations',
      hypotheses: '/api/hypotheses',
      paperExtraction: '/api/paper-extraction',
    },
  });
});

// Error handling
app.onError((err, c) => {
  console.error('Error:', err);
  return c.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: err.message,
      },
    },
    500
  );
});

// Start server
const port = parseInt(process.env.PORT ?? '8080', 10);

async function start() {
  try {
    // Initialize database tables
    console.log('Initializing database...');
    await initializeDatabase();
    console.log('Database initialized');

    // Initialize AI agents
    console.log('Initializing agents...');
    await initializeAgents();
    console.log('Agents initialized');

    serve({
      fetch: app.fetch,
      port,
    });

    console.log(`OPRS API running on http://localhost:${port}`);
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
