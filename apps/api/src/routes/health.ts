import { Hono } from 'hono';
import { db } from '@oprs/database';
import { sql } from 'drizzle-orm';
import { ROOTSTAR_API_URL, NEO4J_URI, QDRANT_URL } from '../config';
import { getAgentService } from '../services/agent-service';

export const healthRoutes = new Hono();

interface ServiceStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  latency_ms?: number;
  error?: string;
}

// Basic health check
healthRoutes.get('/', (c) => {
  return c.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '0.1.0',
  });
});

// Detailed readiness check
healthRoutes.get('/ready', async (c) => {
  const startTime = Date.now();
  const services: Record<string, ServiceStatus> = {};
  let overallReady = true;

  // Check PostgreSQL database
  try {
    const dbStart = Date.now();
    await db.execute(sql`SELECT 1`);
    services.database = {
      status: 'healthy',
      latency_ms: Date.now() - dbStart,
    };
  } catch (error) {
    services.database = {
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Database connection failed',
    };
    overallReady = false;
  }

  // Check rootstar-api (physics engine)
  try {
    const apiStart = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${ROOTSTAR_API_URL}/health`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      services.physics_engine = {
        status: 'healthy',
        latency_ms: Date.now() - apiStart,
      };
    } else {
      services.physics_engine = {
        status: 'degraded',
        error: `HTTP ${response.status}`,
        latency_ms: Date.now() - apiStart,
      };
    }
  } catch (error) {
    services.physics_engine = {
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Physics engine unreachable',
    };
    // Physics engine is optional for basic functionality
  }

  // Check Neo4j (knowledge graph)
  try {
    const neo4jStart = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    // Neo4j doesn't have a standard HTTP health endpoint, so we try a basic connection
    // In production, you'd use the Neo4j driver here
    const neo4jHttpPort = NEO4J_URI.replace('bolt://', 'http://').replace(':7687', ':7474');
    const response = await fetch(`${neo4jHttpPort}/`, {
      signal: controller.signal,
    }).catch(() => null);

    clearTimeout(timeout);

    if (response?.ok) {
      services.knowledge_graph = {
        status: 'healthy',
        latency_ms: Date.now() - neo4jStart,
      };
    } else {
      services.knowledge_graph = {
        status: 'degraded',
        latency_ms: Date.now() - neo4jStart,
      };
    }
  } catch (error) {
    services.knowledge_graph = {
      status: 'unhealthy',
      error: 'Neo4j connection failed',
    };
    // Knowledge graph is optional
  }

  // Check Qdrant (vector database)
  try {
    const qdrantStart = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${QDRANT_URL}/`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      services.vector_db = {
        status: 'healthy',
        latency_ms: Date.now() - qdrantStart,
      };
    } else {
      services.vector_db = {
        status: 'degraded',
        error: `HTTP ${response.status}`,
        latency_ms: Date.now() - qdrantStart,
      };
    }
  } catch (error) {
    services.vector_db = {
      status: 'unhealthy',
      error: 'Qdrant connection failed',
    };
    // Vector DB is optional
  }

  // Check agent service
  try {
    const agentService = getAgentService();
    const agents = agentService.listAgents();
    services.agents = {
      status: agents.length > 0 ? 'healthy' : 'degraded',
    };
  } catch (error) {
    services.agents = {
      status: 'unhealthy',
      error: 'Agent service initialization failed',
    };
  }

  // Calculate overall status
  const healthyCount = Object.values(services).filter((s) => s.status === 'healthy').length;
  const totalCount = Object.keys(services).length;
  const degradedCount = Object.values(services).filter((s) => s.status === 'degraded').length;

  let overallStatus: 'healthy' | 'degraded' | 'unhealthy';
  if (healthyCount === totalCount) {
    overallStatus = 'healthy';
  } else if (overallReady && degradedCount > 0) {
    overallStatus = 'degraded';
  } else if (!overallReady) {
    overallStatus = 'unhealthy';
  } else {
    overallStatus = 'degraded';
  }

  const statusCode = overallReady ? 200 : 503;

  return c.json(
    {
      ready: overallReady,
      status: overallStatus,
      timestamp: new Date().toISOString(),
      total_latency_ms: Date.now() - startTime,
      services,
    },
    statusCode
  );
});

// Liveness probe (lightweight check)
healthRoutes.get('/live', (c) => {
  return c.json({
    alive: true,
    timestamp: new Date().toISOString(),
  });
});

// Deep health check with detailed service information
healthRoutes.get('/deep', async (c) => {
  const startTime = Date.now();
  const checks: Record<string, unknown> = {};

  // Database check with version
  try {
    const dbResult = await db.execute(sql`SELECT version()`);
    const rows = dbResult as unknown as Array<{ version: string }>;
    checks.database = {
      status: 'healthy',
      version: rows[0]?.version ?? 'unknown',
    };
  } catch (error) {
    checks.database = {
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }

  // Rootstar API check with version
  try {
    const response = await fetch(`${ROOTSTAR_API_URL}/health`);
    if (response.ok) {
      const data = await response.json();
      checks.physics_engine = {
        status: 'healthy',
        data,
      };
    } else {
      checks.physics_engine = {
        status: 'degraded',
        http_status: response.status,
      };
    }
  } catch (error) {
    checks.physics_engine = {
      status: 'unreachable',
      error: error instanceof Error ? error.message : 'Connection failed',
    };
  }

  // Agent service check
  try {
    const agentService = getAgentService();
    const agents = agentService.listAgents();
    checks.agents = {
      status: 'healthy',
      count: agents.length,
      agents: agents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        status: a.status,
      })),
    };
  } catch (error) {
    checks.agents = {
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }

  return c.json({
    timestamp: new Date().toISOString(),
    total_latency_ms: Date.now() - startTime,
    checks,
  });
});

export default healthRoutes;
