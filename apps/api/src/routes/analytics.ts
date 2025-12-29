import { Hono } from 'hono';
import { db, schema } from '@oprs/database';
import { sql, count, eq, gte, and, desc, between } from 'drizzle-orm';
import { getAgentService } from '../services/agent-service';

export const analyticsRoutes = new Hono();

// Get overview stats
analyticsRoutes.get('/overview', async (c) => {
  try {
    // Get counts from database
    const [queriesResult, calculationsResult, papersResult, projectsResult, conversationsResult] = await Promise.all([
      db.select({ count: count() }).from(schema.agentMessages),
      db.select({ count: count() }).from(schema.simulations),
      db.select({ count: count() }).from(schema.papers),
      db.select({ count: count() }).from(schema.projects),
      db.select({ count: count() }).from(schema.conversations),
    ]);

    const totalQueries = queriesResult[0]?.count ?? 0;
    const totalCalculations = calculationsResult[0]?.count ?? 0;
    const totalPapers = papersResult[0]?.count ?? 0;
    const totalProjects = projectsResult[0]?.count ?? 0;
    const totalConversations = conversationsResult[0]?.count ?? 0;

    // Get actual agent count from service
    let activeAgents = 0;
    try {
      const agentService = getAgentService();
      activeAgents = agentService.listAgents().length;
    } catch {
      activeAgents = 3; // Default agent count
    }

    // Calculate average response time from analytics events
    const avgTimeResult = await db
      .select({
        avgTime: sql<number>`AVG(CAST(event_data->>'response_time_ms' AS NUMERIC))`,
      })
      .from(schema.analyticsEvents)
      .where(eq(schema.analyticsEvents.eventType, 'api_response'));

    const avgResponseTime = Math.round(avgTimeResult[0]?.avgTime ?? 0);

    // Estimate storage based on record counts (rough estimation)
    const storageUsedGb = ((totalQueries * 0.5 + totalPapers * 10 + totalCalculations * 2) / 1000).toFixed(2);

    return c.json({
      success: true,
      data: {
        total_queries: totalQueries,
        total_calculations: totalCalculations,
        total_papers: totalPapers,
        total_projects: totalProjects,
        total_conversations: totalConversations,
        active_agents: activeAgents,
        storage_used_gb: parseFloat(storageUsedGb),
        avg_response_time_ms: avgResponseTime,
      },
    });
  } catch (error) {
    console.error('Analytics overview error:', error);
    return c.json({
      success: false,
      error: { code: 'ANALYTICS_ERROR', message: 'Failed to fetch analytics overview' },
    }, 500);
  }
});

// Get usage over time
analyticsRoutes.get('/usage', async (c) => {
  try {
    const days = Math.min(parseInt(c.req.query('days') ?? '30'), 365);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    // Get daily message counts
    const messagesByDay = await db
      .select({
        date: sql<string>`DATE(created_at)`,
        count: count(),
      })
      .from(schema.agentMessages)
      .where(gte(schema.agentMessages.createdAt, startDate))
      .groupBy(sql`DATE(created_at)`)
      .orderBy(sql`DATE(created_at)`);

    // Get daily simulation counts
    const simsByDay = await db
      .select({
        date: sql<string>`DATE(created_at)`,
        count: count(),
      })
      .from(schema.simulations)
      .where(gte(schema.simulations.createdAt, startDate))
      .groupBy(sql`DATE(created_at)`)
      .orderBy(sql`DATE(created_at)`);

    // Convert to maps for easier lookup
    const messagesMap = new Map(messagesByDay.map((m) => [m.date, m.count]));
    const simsMap = new Map(simsByDay.map((s) => [s.date, s.count]));

    // Generate complete date range with actual values (0 if no data)
    const usageData: { date: string; queries: number; calculations: number }[] = [];
    const currentDate = new Date(startDate);
    const endDate = new Date();

    while (currentDate <= endDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      usageData.push({
        date: dateStr,
        queries: messagesMap.get(dateStr) ?? 0,
        calculations: simsMap.get(dateStr) ?? 0,
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return c.json({ success: true, data: usageData });
  } catch (error) {
    console.error('Usage analytics error:', error);
    return c.json({
      success: false,
      error: { code: 'ANALYTICS_ERROR', message: 'Failed to fetch usage analytics' },
    }, 500);
  }
});

// Get agent usage stats
analyticsRoutes.get('/agents', async (c) => {
  try {
    // Get message counts per agent role
    const agentStats = await db
      .select({
        agent: schema.agentMessages.agentRole,
        messages: count(),
      })
      .from(schema.agentMessages)
      .groupBy(schema.agentMessages.agentRole);

    // Get average response times per agent from analytics events
    const responseTimes = await db
      .select({
        agent: sql<string>`event_data->>'agent_role'`,
        avgTime: sql<number>`AVG(CAST(event_data->>'response_time_ms' AS NUMERIC))`,
      })
      .from(schema.analyticsEvents)
      .where(eq(schema.analyticsEvents.eventType, 'agent_response'))
      .groupBy(sql`event_data->>'agent_role'`);

    const responseTimeMap = new Map(responseTimes.map((r) => [r.agent, Math.round(r.avgTime ?? 0)]));

    // Combine stats
    const combinedStats = agentStats.map((stat) => ({
      agent: stat.agent || 'unknown',
      messages: stat.messages,
      avg_response_time_ms: responseTimeMap.get(stat.agent ?? '') ?? 0,
    }));

    // If no stats, return defaults for known agents
    if (combinedStats.length === 0) {
      let agents: { id: string; name: string; role: string }[] = [];
      try {
        const agentService = getAgentService();
        agents = agentService.listAgents();
      } catch {
        agents = [
          { id: '1', name: 'Coordinator', role: 'coordinator' },
          { id: '2', name: 'Researcher', role: 'researcher' },
          { id: '3', name: 'Analyst', role: 'analyst' },
        ];
      }

      return c.json({
        success: true,
        data: agents.map((a) => ({
          agent: a.role,
          messages: 0,
          avg_response_time_ms: 0,
        })),
      });
    }

    return c.json({ success: true, data: combinedStats });
  } catch (error) {
    console.error('Agent analytics error:', error);
    return c.json({
      success: false,
      error: { code: 'ANALYTICS_ERROR', message: 'Failed to fetch agent analytics' },
    }, 500);
  }
});

// Get calculation stats
analyticsRoutes.get('/calculations', async (c) => {
  try {
    const calcStats = await db
      .select({
        type: schema.simulations.type,
        count: count(),
        status: schema.simulations.status,
      })
      .from(schema.simulations)
      .groupBy(schema.simulations.type, schema.simulations.status);

    // Aggregate by type
    const typeMap = new Map<string, { total: number; completed: number; failed: number; pending: number }>();

    for (const stat of calcStats) {
      const existing = typeMap.get(stat.type) ?? { total: 0, completed: 0, failed: 0, pending: 0 };
      existing.total += stat.count;
      if (stat.status === 'completed') existing.completed += stat.count;
      else if (stat.status === 'failed') existing.failed += stat.count;
      else existing.pending += stat.count;
      typeMap.set(stat.type, existing);
    }

    const total = Array.from(typeMap.values()).reduce((sum, stat) => sum + stat.total, 0);

    const data = Array.from(typeMap.entries()).map(([type, stats]) => ({
      type,
      count: stats.total,
      completed: stats.completed,
      failed: stats.failed,
      pending: stats.pending,
      percentage: total > 0 ? Math.round((stats.total / total) * 100 * 10) / 10 : 0,
    }));

    return c.json({ success: true, data });
  } catch (error) {
    console.error('Calculation analytics error:', error);
    return c.json({
      success: false,
      error: { code: 'ANALYTICS_ERROR', message: 'Failed to fetch calculation analytics' },
    }, 500);
  }
});

// Get recent activity
analyticsRoutes.get('/activity', async (c) => {
  const limit = Math.min(parseInt(c.req.query('limit') ?? '20'), 100);

  try {
    const recentEvents = await db
      .select()
      .from(schema.analyticsEvents)
      .orderBy(desc(schema.analyticsEvents.timestamp))
      .limit(limit);

    return c.json({
      success: true,
      data: recentEvents.map((event) => ({
        id: event.id,
        type: event.eventType,
        data: event.eventData,
        timestamp: event.timestamp.toISOString(),
        userId: event.userId,
      })),
    });
  } catch (error) {
    console.error('Activity analytics error:', error);
    return c.json({
      success: false,
      error: { code: 'ANALYTICS_ERROR', message: 'Failed to fetch activity' },
    }, 500);
  }
});

// Track analytics event (for internal use)
analyticsRoutes.post('/track', async (c) => {
  try {
    const body = await c.req.json();
    const { eventType, eventData, userId } = body;

    if (!eventType) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'eventType is required' },
      }, 400);
    }

    const newEvent = await db
      .insert(schema.analyticsEvents)
      .values({
        eventType,
        eventData: eventData ?? {},
        userId: userId ?? null,
      })
      .returning();

    return c.json({ success: true, data: newEvent[0] }, 201);
  } catch (error) {
    console.error('Track event error:', error);
    return c.json({
      success: false,
      error: { code: 'TRACK_FAILED', message: 'Failed to track event' },
    }, 500);
  }
});

export default analyticsRoutes;
