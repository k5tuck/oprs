import { Hono } from 'hono';
import { z } from 'zod';
import { verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, desc, sql } from 'drizzle-orm';
import { JWT_SECRET } from '../config';
import {
  generateRAGResponse,
  streamRAGResponse,
  getRAGStatus,
  type RAGResponse,
} from '../services/rag-service';

export const conversationRoutes = new Hono();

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

// List conversations for the current user
conversationRoutes.get('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
  }

  try {
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.userId, userId))
      .orderBy(desc(schema.conversations.lastMessageAt))
      .limit(50);

    return c.json({
      success: true,
      data: conversations.map((conv) => ({
        id: conv.id,
        title: conv.title,
        lastMessageAt: conv.lastMessageAt.toISOString(),
        messageCount: conv.messageCount,
        createdAt: conv.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('List conversations error:', error);
    return c.json({ success: true, data: [] });
  }
});

// Create a new conversation
conversationRoutes.post('/', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
  }

  try {
    const body = await c.req.json();
    const title = body.title || 'New Conversation';

    const newConversation = await db
      .insert(schema.conversations)
      .values({
        userId,
        title,
      })
      .returning();

    const conv = newConversation[0];

    return c.json({
      success: true,
      data: {
        id: conv.id,
        title: conv.title,
        lastMessageAt: conv.lastMessageAt.toISOString(),
        messageCount: conv.messageCount,
        createdAt: conv.createdAt.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error('Create conversation error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to create conversation' } }, 500);
  }
});

// Get a conversation with its messages
conversationRoutes.get('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conversationId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
  }

  try {
    // Get conversation
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);

    if (conversations.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Conversation not found' } }, 404);
    }

    const conv = conversations[0];

    // Check ownership
    if (conv.userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Get messages
    const messages = await db
      .select()
      .from(schema.agentMessages)
      .where(eq(schema.agentMessages.conversationId, conversationId))
      .orderBy(schema.agentMessages.createdAt);

    return c.json({
      success: true,
      data: {
        id: conv.id,
        title: conv.title,
        lastMessageAt: conv.lastMessageAt.toISOString(),
        messageCount: conv.messageCount,
        createdAt: conv.createdAt.toISOString(),
        messages: messages.map((msg) => ({
          id: msg.id,
          role: msg.role,
          agentRole: msg.agentRole,
          content: msg.content,
          createdAt: msg.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error('Get conversation error:', error);
    return c.json({ success: false, error: { code: 'FETCH_FAILED', message: 'Failed to fetch conversation' } }, 500);
  }
});

// Add a message to a conversation
conversationRoutes.post('/:id/messages', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conversationId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
  }

  try {
    const body = await c.req.json();
    const { role, content, agentRole } = body;

    if (!role || !content) {
      return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Missing role or content' } }, 400);
    }

    // Verify conversation exists and belongs to user
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);

    if (conversations.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Conversation not found' } }, 404);
    }

    if (conversations[0].userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Add message
    const newMessage = await db
      .insert(schema.agentMessages)
      .values({
        conversationId,
        userId,
        role,
        agentRole: agentRole || 'coordinator',
        content,
      })
      .returning();

    // Update conversation
    await db
      .update(schema.conversations)
      .set({
        lastMessageAt: new Date(),
        messageCount: sql`${schema.conversations.messageCount} + 1`,
        updatedAt: new Date(),
        // Update title from first user message if it's still "New Conversation"
        ...(role === 'user' && conversations[0].title === 'New Conversation'
          ? { title: content.slice(0, 100) }
          : {}),
      })
      .where(eq(schema.conversations.id, conversationId));

    const msg = newMessage[0];

    return c.json({
      success: true,
      data: {
        id: msg.id,
        role: msg.role,
        agentRole: msg.agentRole,
        content: msg.content,
        createdAt: msg.createdAt.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error('Add message error:', error);
    return c.json({ success: false, error: { code: 'CREATE_FAILED', message: 'Failed to add message' } }, 500);
  }
});

// Delete a conversation
conversationRoutes.delete('/:id', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conversationId = c.req.param('id');

  if (!userId) {
    return c.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
  }

  try {
    // Verify ownership
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);

    if (conversations.length === 0) {
      return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Conversation not found' } }, 404);
    }

    if (conversations[0].userId !== userId) {
      return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } }, 403);
    }

    // Delete messages first
    await db
      .delete(schema.agentMessages)
      .where(eq(schema.agentMessages.conversationId, conversationId));

    // Delete conversation
    await db
      .delete(schema.conversations)
      .where(eq(schema.conversations.id, conversationId));

    return c.json({ success: true, data: null });
  } catch (error) {
    console.error('Delete conversation error:', error);
    return c.json({ success: false, error: { code: 'DELETE_FAILED', message: 'Failed to delete conversation' } }, 500);
  }
});

// Get RAG/AI service status
conversationRoutes.get('/ai/status', async (c) => {
  try {
    const status = await getRAGStatus();
    return c.json({ success: true, data: status });
  } catch (error) {
    console.error('Get AI status error:', error);
    return c.json({
      success: false,
      error: { code: 'STATUS_FAILED', message: 'Failed to get AI status' },
    }, 500);
  }
});

// Send a message and get AI response (non-streaming)
conversationRoutes.post('/:id/chat', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conversationId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const { content, projectId, model } = body;

    if (!content) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Message content is required' },
      }, 400);
    }

    // Verify conversation exists and belongs to user
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);

    if (conversations.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Conversation not found' },
      }, 404);
    }

    if (conversations[0].userId !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    // Get conversation history
    const messages = await db
      .select()
      .from(schema.agentMessages)
      .where(eq(schema.agentMessages.conversationId, conversationId))
      .orderBy(schema.agentMessages.createdAt);

    const conversationHistory = messages.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    // Save the user's message
    const userMessage = await db
      .insert(schema.agentMessages)
      .values({
        conversationId,
        userId,
        role: 'user',
        agentRole: 'user',
        content,
      })
      .returning();

    // Generate AI response using RAG
    const response = await generateRAGResponse(
      content,
      conversationHistory,
      projectId,
      model
    );

    // Save the AI response
    const aiMessage = await db
      .insert(schema.agentMessages)
      .values({
        conversationId,
        userId,
        role: 'assistant',
        agentRole: 'rag-assistant',
        content: response.content,
        metadata: {
          sources: response.sources,
          model: response.model,
          tokensUsed: response.tokensUsed,
        },
      })
      .returning();

    // Update conversation
    await db
      .update(schema.conversations)
      .set({
        lastMessageAt: new Date(),
        messageCount: sql`${schema.conversations.messageCount} + 2`,
        updatedAt: new Date(),
        ...(conversations[0].title === 'New Conversation'
          ? { title: content.slice(0, 100) }
          : {}),
      })
      .where(eq(schema.conversations.id, conversationId));

    return c.json({
      success: true,
      data: {
        userMessage: {
          id: userMessage[0].id,
          role: 'user',
          content: userMessage[0].content,
          createdAt: userMessage[0].createdAt.toISOString(),
        },
        aiResponse: {
          id: aiMessage[0].id,
          role: 'assistant',
          content: aiMessage[0].content,
          sources: response.sources,
          model: response.model,
          tokensUsed: response.tokensUsed,
          createdAt: aiMessage[0].createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Chat error:', error);
    return c.json({
      success: false,
      error: { code: 'CHAT_FAILED', message: 'Failed to process chat message' },
    }, 500);
  }
});

// Stream AI response via SSE
conversationRoutes.post('/:id/chat/stream', async (c) => {
  const userId = await getUserId(c.req.header('Authorization'));
  const conversationId = c.req.param('id');

  if (!userId) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
    }, 401);
  }

  try {
    const body = await c.req.json();
    const { content, projectId, model } = body;

    if (!content) {
      return c.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Message content is required' },
      }, 400);
    }

    // Verify conversation exists and belongs to user
    const conversations = await db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversationId))
      .limit(1);

    if (conversations.length === 0) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Conversation not found' },
      }, 404);
    }

    if (conversations[0].userId !== userId) {
      return c.json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied' },
      }, 403);
    }

    // Get conversation history
    const messages = await db
      .select()
      .from(schema.agentMessages)
      .where(eq(schema.agentMessages.conversationId, conversationId))
      .orderBy(schema.agentMessages.createdAt);

    const conversationHistory = messages.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    // Save the user's message
    await db
      .insert(schema.agentMessages)
      .values({
        conversationId,
        userId,
        role: 'user',
        agentRole: 'user',
        content,
      });

    // Create SSE stream
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        const sendEvent = (event: string, data: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        let fullContent = '';
        let finalResponse: RAGResponse | null = null;

        await streamRAGResponse(
          content,
          conversationHistory,
          {
            onToken: (token: string) => {
              sendEvent('token', { token });
              fullContent += token;
            },
            onSources: (sources) => {
              sendEvent('sources', { sources });
            },
            onComplete: async (response) => {
              finalResponse = response;

              // Save the AI response
              const aiMessage = await db
                .insert(schema.agentMessages)
                .values({
                  conversationId,
                  userId,
                  role: 'assistant',
                  agentRole: 'rag-assistant',
                  content: response.content,
                  metadata: {
                    sources: response.sources,
                    model: response.model,
                    tokensUsed: response.tokensUsed,
                  },
                })
                .returning();

              // Update conversation
              await db
                .update(schema.conversations)
                .set({
                  lastMessageAt: new Date(),
                  messageCount: sql`${schema.conversations.messageCount} + 2`,
                  updatedAt: new Date(),
                  ...(conversations[0].title === 'New Conversation'
                    ? { title: content.slice(0, 100) }
                    : {}),
                })
                .where(eq(schema.conversations.id, conversationId));

              sendEvent('complete', {
                id: aiMessage[0].id,
                content: response.content,
                sources: response.sources,
                model: response.model,
                tokensUsed: response.tokensUsed,
              });
            },
            onError: (error) => {
              sendEvent('error', { message: error.message });
            },
          },
          projectId,
          model
        );

        sendEvent('done', {});
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Stream chat error:', error);
    return c.json({
      success: false,
      error: { code: 'STREAM_FAILED', message: 'Failed to stream chat response' },
    }, 500);
  }
});

export default conversationRoutes;
