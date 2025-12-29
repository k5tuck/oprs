import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import bcrypt from 'bcryptjs';
import * as schema from './schema';

// Support both DATABASE_URL directly or construct from individual vars (for AWS ECS)
function getDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const host = process.env.DATABASE_HOST?.replace(/:5432$/, '') ?? 'localhost';
  const port = process.env.DATABASE_PORT ?? '5432';
  const name = process.env.DATABASE_NAME ?? 'oprs';
  const user = process.env.DATABASE_USER ?? 'oprs';
  const password = process.env.DATABASE_PASSWORD ?? 'oprs';

  // AWS RDS requires SSL connections
  return `postgresql://${user}:${encodeURIComponent(password)}@${host}:${port}/${name}?sslmode=require`;
}

const connectionString = getDatabaseUrl();

// For query purposes
const queryClient = postgres(connectionString);
export const db = drizzle(queryClient, { schema });

// Database client singleton
let dbInstance: typeof db | null = null;

export function getDatabase() {
  if (!dbInstance) {
    const client = postgres(connectionString);
    dbInstance = drizzle(client, { schema });
  }
  return dbInstance;
}

// Initialize database - create tables if they don't exist
export async function initializeDatabase(): Promise<void> {
  const sql = postgres(connectionString);

  try {
    console.log('Checking database tables...');

    // Create enums if they don't exist
    await sql`
      DO $$ BEGIN
        CREATE TYPE user_role AS ENUM ('admin', 'researcher', 'viewer');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE project_status AS ENUM ('draft', 'active', 'completed', 'archived');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE simulation_status AS ENUM ('pending', 'running', 'completed', 'failed');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE agent_status AS ENUM ('idle', 'working', 'error');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE contradiction_severity AS ENUM ('high', 'medium', 'low');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE contradiction_type AS ENUM ('experimental', 'theoretical', 'methodological');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE contradiction_status AS ENUM ('open', 'investigating', 'resolved', 'dismissed');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE candidate_category AS ENUM ('entity', 'process', 'property', 'relationship');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE candidate_status AS ENUM ('proposed', 'under_review', 'accepted', 'rejected');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE unknown_level AS ENUM ('fundamental', 'derived', 'peripheral');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE unknown_status AS ENUM ('open', 'investigating', 'partially_resolved', 'resolved');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE equation_domain AS ENUM ('quantum_mechanics', 'electromagnetism', 'thermodynamics', 'relativity', 'classical_mechanics', 'optics', 'mathematics', 'other');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE visualization_type AS ENUM ('casimir_pressure', 'fdtd_field', 'casimir_sweep', 'custom');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE visualization_format AS ENUM ('vtk', 'openfoam', 'csv', 'json');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;

    // Create users table
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role user_role NOT NULL DEFAULT 'researcher',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create user_settings table
    await sql`
      CREATE TABLE IF NOT EXISTS user_settings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL UNIQUE REFERENCES users(id),
        theme VARCHAR(20) NOT NULL DEFAULT 'system',
        notifications JSONB NOT NULL DEFAULT '{"email": true, "push": true, "research_updates": true, "system_alerts": true}',
        api_keys JSONB NOT NULL DEFAULT '{}',
        database_config JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create projects table
    await sql`
      CREATE TABLE IF NOT EXISTS projects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        status project_status NOT NULL DEFAULT 'active',
        tags JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create papers table
    await sql`
      CREATE TABLE IF NOT EXISTS papers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID NOT NULL REFERENCES projects(id),
        title VARCHAR(500) NOT NULL,
        authors JSONB NOT NULL DEFAULT '[]',
        abstract TEXT,
        source VARCHAR(50) NOT NULL,
        url VARCHAR(500),
        pdf_url VARCHAR(500),
        pdf_path VARCHAR(255),
        arxiv_id VARCHAR(50),
        doi VARCHAR(100),
        pubmed_id VARCHAR(50),
        journal VARCHAR(300),
        published_date VARCHAR(50),
        citations INTEGER,
        tags JSONB NOT NULL DEFAULT '[]',
        metadata JSONB NOT NULL DEFAULT '{}',
        vector_id VARCHAR(100),
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create simulations table
    await sql`
      CREATE TABLE IF NOT EXISTS simulations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        project_id UUID REFERENCES projects(id),
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        parameters JSONB NOT NULL DEFAULT '{}',
        results JSONB,
        status simulation_status NOT NULL DEFAULT 'pending',
        progress INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMP
      )
    `;

    // Create conversations table
    await sql`
      CREATE TABLE IF NOT EXISTS conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        title VARCHAR(255) NOT NULL,
        last_message_at TIMESTAMP NOT NULL DEFAULT NOW(),
        message_count INTEGER NOT NULL DEFAULT 0,
        metadata JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create agent_messages table (updated with conversation_id)
    await sql`
      CREATE TABLE IF NOT EXISTS agent_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES conversations(id),
        user_id UUID NOT NULL REFERENCES users(id),
        role VARCHAR(20) NOT NULL,
        agent_role VARCHAR(50),
        content TEXT NOT NULL,
        metadata JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Add conversation_id column if it doesn't exist (migration for existing tables)
    await sql`
      DO $$ BEGIN
        ALTER TABLE agent_messages ADD COLUMN IF NOT EXISTS conversation_id UUID REFERENCES conversations(id);
        ALTER TABLE agent_messages ADD COLUMN IF NOT EXISTS role VARCHAR(20);
      EXCEPTION
        WHEN duplicate_column THEN null;
      END $$;
    `;

    // Create analytics_events table
    await sql`
      CREATE TABLE IF NOT EXISTS analytics_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id),
        event_type VARCHAR(50) NOT NULL,
        event_data JSONB NOT NULL DEFAULT '{}',
        timestamp TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create visualizations table
    await sql`
      CREATE TABLE IF NOT EXISTS visualizations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        simulation_id UUID REFERENCES simulations(id),
        project_id UUID REFERENCES projects(id),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type visualization_type NOT NULL,
        format visualization_format NOT NULL DEFAULT 'json',
        mesh_data JSONB NOT NULL,
        color_map VARCHAR(50) DEFAULT 'coolToWarm',
        scalar_range JSONB,
        camera_position JSONB,
        metadata JSONB NOT NULL DEFAULT '{}',
        thumbnail TEXT,
        tags JSONB NOT NULL DEFAULT '[]',
        is_public BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create contradictions table
    await sql`
      CREATE TABLE IF NOT EXISTS contradictions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(500) NOT NULL,
        description TEXT NOT NULL,
        severity contradiction_severity NOT NULL,
        type contradiction_type NOT NULL,
        status contradiction_status NOT NULL DEFAULT 'open',
        sources JSONB NOT NULL DEFAULT '[]',
        potential_resolutions JSONB NOT NULL DEFAULT '[]',
        related_concepts JSONB NOT NULL DEFAULT '[]',
        project_id UUID REFERENCES projects(id),
        discovered_at TIMESTAMP NOT NULL DEFAULT NOW(),
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create ontological_candidates table
    await sql`
      CREATE TABLE IF NOT EXISTS ontological_candidates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category candidate_category NOT NULL,
        status candidate_status NOT NULL DEFAULT 'proposed',
        confidence REAL NOT NULL,
        evidence JSONB NOT NULL DEFAULT '[]',
        implications JSONB NOT NULL DEFAULT '[]',
        experimental_tests JSONB NOT NULL DEFAULT '[]',
        proposed_by VARCHAR(100),
        project_id UUID REFERENCES projects(id),
        proposed_at TIMESTAMP NOT NULL DEFAULT NOW(),
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create research_unknowns table
    await sql`
      CREATE TABLE IF NOT EXISTS research_unknowns (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        question TEXT NOT NULL,
        context TEXT NOT NULL,
        level unknown_level NOT NULL,
        status unknown_status NOT NULL DEFAULT 'open',
        related_concepts JSONB NOT NULL DEFAULT '[]',
        potential_approaches JSONB NOT NULL DEFAULT '[]',
        parent_id UUID,
        project_id UUID REFERENCES projects(id),
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create equations table
    await sql`
      CREATE TABLE IF NOT EXISTS equations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        latex TEXT NOT NULL,
        description TEXT NOT NULL,
        domain equation_domain NOT NULL,
        variables JSONB NOT NULL DEFAULT '[]',
        constants JSONB NOT NULL DEFAULT '[]',
        derivation TEXT,
        assumptions JSONB NOT NULL DEFAULT '[]',
        applications JSONB NOT NULL DEFAULT '[]',
        related_equation_ids JSONB NOT NULL DEFAULT '[]',
        tags JSONB NOT NULL DEFAULT '[]',
        source VARCHAR(500),
        source_url VARCHAR(500),
        project_id UUID REFERENCES projects(id),
        created_by UUID REFERENCES users(id),
        is_verified BOOLEAN NOT NULL DEFAULT false,
        usage_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create paper_similarities table
    await sql`
      CREATE TABLE IF NOT EXISTS paper_similarities (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        paper_id_1 UUID NOT NULL REFERENCES papers(id),
        paper_id_2 UUID NOT NULL REFERENCES papers(id),
        similarity_score REAL NOT NULL,
        similarity_type VARCHAR(50) NOT NULL,
        common_concepts JSONB NOT NULL DEFAULT '[]',
        differences JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    // Create password_reset_tokens table
    await sql`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        token VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        used_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `;

    console.log('Database tables initialized successfully');

    // Seed default admin user
    await seedDefaultUser(sql);
  } catch (error) {
    console.error('Failed to initialize database:', error);
    throw error;
  } finally {
    await sql.end();
  }
}

/**
 * Seed default admin user configuration from environment variables:
 * - SEED_USER_EMAIL: Admin email (default: admin@oprs.local)
 * - SEED_USER_NAME: Admin display name (default: Admin)
 * - SEED_USER_PASSWORD: Admin password (default: ChangeMe@123!)
 *
 * The seed user is created with 'admin' role and will always exist
 * after database initialization, even if the database is wiped.
 */
async function seedDefaultUser(sql: ReturnType<typeof postgres>): Promise<void> {
  const seedEmail = process.env.SEED_USER_EMAIL ?? 'admin@oprs.local';
  const seedName = process.env.SEED_USER_NAME ?? 'Admin';
  const seedPassword = process.env.SEED_USER_PASSWORD ?? 'ChangeMe@123!';

  try {
    // Check if seed user already exists
    const existing = await sql`
      SELECT id FROM users WHERE email = ${seedEmail}
    `;

    if (existing.length === 0) {
      // Hash the password
      const passwordHash = await bcrypt.hash(seedPassword, 10);

      // Create the seed admin user
      const newUser = await sql`
        INSERT INTO users (email, name, password_hash, role, created_at, updated_at)
        VALUES (${seedEmail}, ${seedName}, ${passwordHash}, 'admin', NOW(), NOW())
        RETURNING id
      `;

      const userId = newUser[0].id;

      // Create default user settings
      await sql`
        INSERT INTO user_settings (user_id, theme, notifications, api_keys, database_config, created_at, updated_at)
        VALUES (
          ${userId},
          'system',
          '{"email": true, "push": true, "research_updates": true, "system_alerts": true}'::jsonb,
          '{}'::jsonb,
          '{}'::jsonb,
          NOW(),
          NOW()
        )
      `;

      console.log(`✓ Seed admin user created: ${seedEmail}`);
    } else {
      console.log(`✓ Seed admin user already exists: ${seedEmail}`);
    }
  } catch (error) {
    console.error('Failed to seed default user:', error);
    // Don't throw - seeding failure shouldn't prevent app startup
  }
}

/**
 * Export seed function for manual invocation if needed
 */
export async function runSeedUser(): Promise<void> {
  const sql = postgres(connectionString);
  try {
    await seedDefaultUser(sql);
  } finally {
    await sql.end();
  }
}

// Re-export schema
export { schema };
