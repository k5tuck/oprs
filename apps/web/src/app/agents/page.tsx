'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { agents, conversations as conversationsApi, Conversation, ConversationMessage } from '@/lib/api';
import {
  Bot,
  Send,
  Loader2,
  User,
  Sparkles,
  Brain,
  FlaskConical,
  Network,
  MessageSquare,
  Plus,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/components/providers';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentName?: string;
  delegatedTo?: string;
  timestamp: Date;
  isStreaming?: boolean;
}

// Suggested prompts for users
const suggestedPrompts = [
  {
    icon: FlaskConical,
    title: 'Casimir Calculation',
    prompt: 'Calculate the Casimir force between two gold plates separated by 100nm',
  },
  {
    icon: Brain,
    title: 'Research Question',
    prompt: 'What are the latest developments in quantum vacuum energy extraction?',
  },
  {
    icon: Network,
    title: 'Explore Connections',
    prompt: 'How does the Casimir effect relate to zero-point energy and van der Waals forces?',
  },
];

export default function AgentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [currentAgent, setCurrentAgent] = useState<string>('Research Coordinator');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auth error state
  const [authError, setAuthError] = useState(false);

  // Fetch conversations list
  const { data: conversationsData, refetch: refetchConversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const result = await conversationsApi.list();
      if (!result.success && (result.error?.code === 'UNAUTHORIZED' || result.error?.code === 'HTTP_401')) {
        setAuthError(true);
      }
      return result;
    },
  });

  // Fetch active conversation messages
  const { data: activeConversation, refetch: refetchActiveConversation } = useQuery({
    queryKey: ['conversation', activeConversationId],
    queryFn: async () => {
      if (!activeConversationId) return null;
      const result = await conversationsApi.get(activeConversationId);
      if (!result.success && (result.error?.code === 'UNAUTHORIZED' || result.error?.code === 'HTTP_401')) {
        setAuthError(true);
      }
      return result;
    },
    enabled: !!activeConversationId,
  });

  // Create conversation mutation
  const createConversation = useMutation({
    mutationFn: (title?: string) => conversationsApi.create(title),
    onSuccess: (response) => {
      if (response.data) {
        setActiveConversationId(response.data.id);
        refetchConversations();
      }
    },
  });

  // Add message mutation
  const addMessage = useMutation({
    mutationFn: ({ conversationId, data }: { conversationId: string; data: { role: 'user' | 'assistant'; content: string; agentRole?: string } }) =>
      conversationsApi.addMessage(conversationId, data),
    onSuccess: () => {
      refetchConversations();
    },
  });

  // Delete conversation mutation
  const deleteConversation = useMutation({
    mutationFn: (id: string) => conversationsApi.delete(id),
    onSuccess: () => {
      refetchConversations();
      if (activeConversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    },
  });

  const conversationsList = conversationsData?.data ?? [];

  // Load messages when active conversation changes
  useEffect(() => {
    if (activeConversation?.data?.messages) {
      setMessages(
        activeConversation.data.messages.map((msg: ConversationMessage) => ({
          id: msg.id,
          role: msg.role,
          content: msg.content,
          agentName: msg.agentRole || 'Research Coordinator',
          timestamp: new Date(msg.createdAt),
        }))
      );
    } else if (!activeConversationId) {
      setMessages([]);
    }
  }, [activeConversation, activeConversationId]);

  const handleSend = useCallback(
    async (promptText?: string) => {
      const messageContent = promptText || input;
      if (!messageContent.trim() || isStreaming) return;

      let conversationId = activeConversationId;

      // Create a new conversation if needed
      if (!conversationId) {
        const response = await conversationsApi.create(messageContent.slice(0, 100));
        if (response.data) {
          conversationId = response.data.id;
          setActiveConversationId(conversationId);
          refetchConversations();
        } else {
          console.error('Failed to create conversation');
          return;
        }
      }

      const userMessage: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content: messageContent,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMessage]);
      setInput('');

      // Save user message to conversation
      const saveResult = await conversationsApi.addMessage(conversationId, {
        role: 'user',
        content: messageContent,
        agentRole: 'coordinator',
      });

      if (!saveResult.success && saveResult.error?.code === 'UNAUTHORIZED') {
        alert('Session expired. Please log out and log back in.');
        setMessages((prev) => prev.slice(0, -1)); // Remove the user message we just added
        return;
      }

      // Start streaming
      setIsStreaming(true);
      setStreamingContent('');
      setCurrentAgent('Research Coordinator');

      const assistantMessageId = crypto.randomUUID();

      // Add placeholder for streaming message
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMessageId,
          role: 'assistant',
          content: '',
          agentName: 'Research Coordinator',
          timestamp: new Date(),
          isStreaming: true,
        },
      ]);

      try {
        await agents.orchestrateStream(messageContent, {
          onToken: (token) => {
            setStreamingContent((prev) => {
              const newContent = prev + token;
              setMessages((msgs) =>
                msgs.map((m) =>
                  m.id === assistantMessageId ? { ...m, content: newContent } : m
                )
              );
              return newContent;
            });
          },
          onAgent: (agentName) => {
            setCurrentAgent(agentName);
            setMessages((msgs) =>
              msgs.map((m) =>
                m.id === assistantMessageId ? { ...m, agentName } : m
              )
            );
          },
          onComplete: async (response) => {
            setMessages((msgs) =>
              msgs.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      content: response.content,
                      agentName: response.agentName || 'Research Coordinator',
                      delegatedTo: response.delegatedTo,
                      isStreaming: false,
                    }
                  : m
              )
            );

            // Save assistant message to conversation
            await conversationsApi.addMessage(conversationId!, {
              role: 'assistant',
              content: response.content,
              agentRole: 'coordinator',
            });

            setIsStreaming(false);
            setStreamingContent('');
            refetchConversations();
            refetchActiveConversation();
          },
          onError: (error) => {
            setMessages((msgs) =>
              msgs.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      content: `Error: ${error}`,
                      isStreaming: false,
                    }
                  : m
              )
            );
            setIsStreaming(false);
          },
        });
      } catch {
        // Fallback to non-streaming
        const response = await agents.orchestrate(messageContent);
        if (response.data) {
          setMessages((msgs) =>
            msgs.map((m) =>
              m.id === assistantMessageId
                ? {
                    ...m,
                    content: response.data!.content,
                    agentName: response.data!.agentName || 'Research Coordinator',
                    delegatedTo: response.data!.delegatedTo,
                    isStreaming: false,
                  }
                : m
            )
          );

          await conversationsApi.addMessage(conversationId!, {
            role: 'assistant',
            content: response.data.content,
            agentRole: 'coordinator',
          });
        }
        setIsStreaming(false);
        refetchConversations();
        refetchActiveConversation();
      }
    },
    [input, isStreaming, activeConversationId, refetchConversations, refetchActiveConversation]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Delete this conversation?')) {
      await deleteConversation.mutateAsync(id);
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  // Format date for grouping
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div className="h-[calc(100vh-6rem)] flex flex-col lg:flex-row gap-4">
      {/* Conversation History Sidebar */}
      <div className="w-full lg:w-64 flex-shrink-0 flex flex-col max-h-48 lg:max-h-full">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold text-sm text-muted-foreground">History</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleNewConversation}
            className="h-7 w-7 p-0"
            title="New conversation"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <Card className="flex-1 overflow-hidden">
          <div className="h-full overflow-y-auto p-2 space-y-1">
            {conversationsList.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No conversations yet</p>
              </div>
            ) : (
              conversationsList.map((convo: Conversation) => (
                <div
                  key={convo.id}
                  className={`group relative w-full text-left p-2 rounded-lg transition-colors cursor-pointer ${
                    activeConversationId === convo.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-secondary'
                  }`}
                  onClick={() => setActiveConversationId(convo.id)}
                >
                  <div className="flex items-start gap-2">
                    <MessageSquare className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{convo.title}</p>
                      <p
                        className={`text-xs truncate ${
                          activeConversationId === convo.id
                            ? 'text-primary-foreground/70'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {formatDate(convo.lastMessageAt)} - {convo.messageCount} msgs
                      </p>
                    </div>
                    <button
                      onClick={(e) => handleDeleteConversation(convo.id, e)}
                      className={`opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/20 ${
                        activeConversationId === convo.id
                          ? 'text-primary-foreground'
                          : 'text-destructive'
                      }`}
                      title="Delete conversation"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Auth Error Banner */}
        {authError && (
          <div className="mb-4 p-4 bg-destructive/10 border border-destructive/30 rounded-lg flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-destructive">Session Expired</p>
              <p className="text-xs text-muted-foreground">
                Your authentication token has expired. Please log out and log back in to continue using chat.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                localStorage.removeItem('auth_token');
                window.location.href = '/login';
              }}
            >
              Log Out
            </Button>
          </div>
        )}

        {/* Header */}
        <div className="mb-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="h-6 w-6 sm:h-8 sm:w-8 text-primary" />
            Research Assistant
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Chat with your AI research coordinator. It will automatically delegate to specialized
            agents as needed.
          </p>
        </div>

        <Card className="flex-1 flex flex-col overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center">
                <div className="text-center max-w-lg">
                  <Bot className="h-16 w-16 mx-auto mb-4 text-primary opacity-80" />
                  <h2 className="text-xl font-semibold mb-2">
                    Welcome{user?.name ? `, ${user.name}` : ''}!
                  </h2>
                  <p className="text-muted-foreground mb-6">
                    I'm your Research Coordinator. Ask me about physics calculations, research
                    topics, or simulations. I'll coordinate with specialized agents to help you.
                  </p>

                  {/* Suggested Prompts */}
                  <div className="grid gap-3">
                    {suggestedPrompts.map((prompt) => (
                      <button
                        key={prompt.title}
                        onClick={() => handleSend(prompt.prompt)}
                        className="flex items-center gap-3 p-4 rounded-lg border bg-card hover:bg-secondary transition-colors text-left"
                        disabled={isStreaming}
                      >
                        <prompt.icon className="h-5 w-5 text-primary flex-shrink-0" />
                        <div>
                          <p className="font-medium">{prompt.title}</p>
                          <p className="text-sm text-muted-foreground">{prompt.prompt}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {message.role === 'assistant' && (
                    <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground flex-shrink-0">
                      <Bot className="h-5 w-5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[75%] rounded-lg p-4 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary'
                    }`}
                  >
                    {message.role === 'assistant' && (
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-medium text-primary">
                          {message.agentName || 'Research Coordinator'}
                        </span>
                        {message.delegatedTo && (
                          <span className="text-xs text-muted-foreground">
                            (via {message.delegatedTo})
                          </span>
                        )}
                        {message.isStreaming && (
                          <span className="text-xs text-muted-foreground animate-pulse">
                            typing...
                          </span>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">
                      {message.content}
                      {message.isStreaming && (
                        <span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
                      )}
                    </p>
                    {!message.isStreaming && (
                      <p
                        className={`text-xs mt-2 ${
                          message.role === 'user'
                            ? 'text-primary-foreground/70'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {message.timestamp.toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                  {message.role === 'user' && (
                    <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
                      <User className="h-5 w-5" />
                    </div>
                  )}
                </div>
              ))
            )}
            {isStreaming && messages.length > 0 && !messages[messages.length - 1]?.isStreaming && (
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground flex-shrink-0">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="bg-secondary rounded-lg p-4">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">
                      {currentAgent} is thinking...
                    </span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t p-4 bg-background">
            <div className="flex gap-3 max-w-4xl mx-auto">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about physics, calculations, research topics..."
                disabled={isStreaming}
                className="flex-1"
              />
              <Button onClick={() => handleSend()} disabled={isStreaming || !input.trim()} size="lg">
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Send
                  </>
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground text-center mt-2">
              The coordinator will automatically route your request to the appropriate specialist
              agent
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
