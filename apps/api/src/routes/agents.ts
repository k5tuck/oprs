import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { getAgentService } from '../services/agent-service';
import { JWT_SECRET } from '../config';

// Helper to get user ID from token
async function getUserId(authHeader: string | undefined): Promise<string | undefined> {
  if (!authHeader?.startsWith('Bearer ')) {
    return undefined;
  }
  try {
    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    return payload.sub as string;
  } catch {
    return undefined;
  }
}

export const agentRoutes = new Hono();

const MessageSchema = z.object({
  content: z.string().min(1),
  agentRole: z.enum(['researcher', 'analyst', 'coordinator']).optional(),
});

// List all available agents
agentRoutes.get('/', async (c) => {
  const agentService = getAgentService();
  const agents = agentService.listAgents();

  return c.json({
    success: true,
    data: agents,
  });
});

// Get specific agent status
agentRoutes.get('/:role', async (c) => {
  const role = c.req.param('role');
  const agentService = getAgentService();
  const agent = agentService.getAgent(role);

  if (!agent) {
    return c.json(
      {
        success: false,
        error: { code: 'NOT_FOUND', message: `Agent ${role} not found` },
      },
      404
    );
  }

  return c.json({
    success: true,
    data: {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      status: agent.status,
      capabilities: agent.capabilities,
      currentTask: agent.currentTask,
    },
  });
});

// Send message to agent
agentRoutes.post('/:role/message', async (c) => {
  const role = c.req.param('role');
  const body = await c.req.json();
  const userId = await getUserId(c.req.header('Authorization'));

  const validation = MessageSchema.safeParse(body);
  if (!validation.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: validation.error.issues,
        },
      },
      400
    );
  }

  const agentService = getAgentService();
  const response = await agentService.sendMessage(role, validation.data.content, userId);

  if (!response) {
    return c.json(
      {
        success: false,
        error: { code: 'NOT_FOUND', message: `Agent ${role} not found` },
      },
      404
    );
  }

  return c.json({
    success: true,
    data: response,
  });
});

// Orchestrate a research query through the coordinator
agentRoutes.post('/orchestrate', async (c) => {
  const body = await c.req.json();
  const { query } = body;
  const userId = await getUserId(c.req.header('Authorization'));

  if (!query || typeof query !== 'string') {
    return c.json(
      {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Query is required' },
      },
      400
    );
  }

  const agentService = getAgentService();
  const response = await agentService.orchestrateResearch(query, userId);

  return c.json({
    success: true,
    data: response,
  });
});

// Stream orchestrate response via SSE
agentRoutes.post('/orchestrate/stream', async (c) => {
  const body = await c.req.json();
  const { query } = body;
  const userId = await getUserId(c.req.header('Authorization'));

  if (!query || typeof query !== 'string') {
    return c.json(
      {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Query is required' },
      },
      400
    );
  }

  const agentService = getAgentService();

  // Create a ReadableStream for SSE
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        // Send start event
        sendEvent('start', { messageId: crypto.randomUUID() });

        // Stream the response
        await agentService.orchestrateResearchStream(query, {
          onToken: (token: string) => {
            sendEvent('token', { token });
          },
          onAgentSwitch: (agentName: string) => {
            sendEvent('agent', { name: agentName });
          },
          onComplete: (response: { id: string; content: string; agentName?: string; delegatedTo?: string }) => {
            sendEvent('complete', response);
          },
          onError: (error: Error) => {
            sendEvent('error', { message: error.message });
          },
        }, userId);

        sendEvent('done', {});
        controller.close();
      } catch (error) {
        sendEvent('error', { message: error instanceof Error ? error.message : 'Unknown error' });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
});
