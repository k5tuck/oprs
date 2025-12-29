import { Hono } from 'hono';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq } from 'drizzle-orm';
import { JWT_SECRET } from '../config';

export const settingsRoutes = new Hono();

// Helper to get user ID from token
async function getUserId(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  try {
    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    return payload.sub as string;
  } catch {
    return null;
  }
}

// Get settings
settingsRoutes.get('/', async (c) => {
  try {
    const userId = await getUserId(c.req.header('Authorization'));

    if (!userId) {
      // Return default settings for unauthenticated users
      return c.json({
        success: true,
        data: {
          theme: 'system',
          notifications: {
            email: true,
            push: true,
            research_updates: true,
            system_alerts: true,
          },
          api_keys: {
            anthropic: '',
            openai: '',
          },
          database: {
            postgres_url: '',
            neo4j_url: '',
            qdrant_url: '',
          },
        },
      });
    }

    const settings = await db
      .select()
      .from(schema.userSettings)
      .where(eq(schema.userSettings.userId, userId))
      .limit(1);

    if (settings.length === 0) {
      // Create default settings
      const newSettings = await db
        .insert(schema.userSettings)
        .values({ userId })
        .returning();

      return c.json({
        success: true,
        data: formatSettings(newSettings[0]),
      });
    }

    return c.json({
      success: true,
      data: formatSettings(settings[0]),
    });
  } catch (error) {
    console.error('Get settings error:', error);
    return c.json({
      success: true,
      data: {
        theme: 'system',
        notifications: {
          email: true,
          push: true,
          research_updates: true,
          system_alerts: true,
        },
        api_keys: {
          anthropic: '',
          openai: '',
        },
        database: {
          postgres_url: '',
          neo4j_url: '',
          qdrant_url: '',
        },
      },
    });
  }
});

// Update settings
settingsRoutes.put('/', async (c) => {
  try {
    const userId = await getUserId(c.req.header('Authorization'));

    if (!userId) {
      return c.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } },
        401
      );
    }

    const updates = await c.req.json<{
      theme?: string;
      notifications?: Record<string, boolean>;
      api_keys?: Record<string, string>;
      database?: Record<string, string>;
    }>();

    // Get existing settings
    const existing = await db
      .select()
      .from(schema.userSettings)
      .where(eq(schema.userSettings.userId, userId))
      .limit(1);

    if (existing.length === 0) {
      // Create new settings
      const newSettings = await db
        .insert(schema.userSettings)
        .values({
          userId,
          theme: updates.theme ?? 'system',
          notifications: updates.notifications ?? {},
          apiKeys: updates.api_keys ?? {},
          databaseConfig: updates.database ?? {},
        })
        .returning();

      return c.json({
        success: true,
        data: formatSettings(newSettings[0]),
      });
    }

    // Update existing settings
    const current = existing[0];
    const updated = await db
      .update(schema.userSettings)
      .set({
        theme: updates.theme ?? current.theme,
        notifications: updates.notifications
          ? { ...(current.notifications as object), ...updates.notifications }
          : current.notifications,
        apiKeys: updates.api_keys
          ? { ...(current.apiKeys as object), ...updates.api_keys }
          : current.apiKeys,
        databaseConfig: updates.database
          ? { ...(current.databaseConfig as object), ...updates.database }
          : current.databaseConfig,
        updatedAt: new Date(),
      })
      .where(eq(schema.userSettings.userId, userId))
      .returning();

    return c.json({
      success: true,
      data: formatSettings(updated[0]),
    });
  } catch (error) {
    console.error('Update settings error:', error);
    return c.json(
      { success: false, error: { code: 'UPDATE_FAILED', message: 'Failed to update settings' } },
      500
    );
  }
});

function formatSettings(settings: typeof schema.userSettings.$inferSelect) {
  const notifications = settings.notifications as Record<string, boolean> | null;
  const apiKeys = settings.apiKeys as Record<string, string> | null;
  const dbConfig = settings.databaseConfig as Record<string, string> | null;

  return {
    theme: settings.theme,
    notifications: {
      email: notifications?.email ?? true,
      push: notifications?.push ?? true,
      research_updates: notifications?.research_updates ?? true,
      system_alerts: notifications?.system_alerts ?? true,
    },
    api_keys: {
      anthropic: apiKeys?.anthropic ? '***' : '',
      openai: apiKeys?.openai ? '***' : '',
    },
    database: {
      postgres_url: dbConfig?.postgres_url ? '***' : '',
      neo4j_url: dbConfig?.neo4j_url ? '***' : '',
      qdrant_url: dbConfig?.qdrant_url ? '***' : '',
    },
  };
}

export default settingsRoutes;
