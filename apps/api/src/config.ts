/**
 * Application configuration loaded from environment variables.
 * All secrets must be provided via environment variables in production.
 */

// JWT Secret - REQUIRED in production
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET environment variable is required in production');
}
export const JWT_SECRET = jwtSecret ?? 'dev-secret-key-not-for-production';

// Rootstar API URL for physics simulations
// Note: In Docker, use 'http://rootstar-api:8080', locally use 'http://localhost:8081'
export const ROOTSTAR_API_URL = process.env.ROOTSTAR_API_URL ?? 'http://localhost:8081';

// Simulation API URL for vacuum propulsion simulations
// Note: In Docker, use 'http://simulation-api:8082', locally use 'http://localhost:8082'
export const SIMULATION_API_URL = process.env.SIMULATION_API_URL ?? 'http://localhost:8082';

// Database URLs
// Support both DATABASE_URL directly or construct from individual vars
function getDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  // Construct from individual environment variables (for AWS ECS)
  const host = process.env.DATABASE_HOST?.replace(/:5432$/, '') ?? 'localhost';
  const port = process.env.DATABASE_PORT ?? '5432';
  const name = process.env.DATABASE_NAME ?? 'oprs';
  const user = process.env.DATABASE_USER ?? 'oprs';
  const password = process.env.DATABASE_PASSWORD ?? 'oprs';

  // AWS RDS requires SSL connections
  return `postgresql://${user}:${encodeURIComponent(password)}@${host}:${port}/${name}?sslmode=require`;
}

export const DATABASE_URL = getDatabaseUrl();
export const NEO4J_URI = process.env.NEO4J_URI ?? 'bolt://localhost:7687';
export const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333';

// API Configuration
export const PORT = parseInt(process.env.PORT ?? '8080', 10);
export const NODE_ENV = process.env.NODE_ENV ?? 'development';

// Anthropic API Key (for AI agents)
export const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? '';

// Ollama Configuration (for local LLM)
export const USE_LOCAL_LLM = process.env.USE_LOCAL_LLM === 'true';
export const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2';

// CORS Origins
export const CORS_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3000', 'http://localhost:5173'];

// Email Configuration (Resend)
export const RESEND_API_KEY = process.env.RESEND_API_KEY ?? '';
export const EMAIL_FROM = process.env.EMAIL_FROM ?? 'OPRS <noreply@oprs.local>';
export const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';
