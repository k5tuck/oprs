'use client';

import { useState, useRef, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { agents } from '@/lib/api';
import { AgentStatus } from './AgentStatus';
import { MessageBubble, type Message } from './MessageBubble';
import {
  Send,
  Loader2,
  Sparkles,
  Paperclip,
  Mic,
  StopCircle,
} from 'lucide-react';

interface ChatInterfaceProps {
  agentRole?: string;
  agentName?: string;
  onMessageSent?: (message: Message) => void;
  initialMessages?: Message[];
  showAgentStatus?: boolean;
  placeholder?: string;
}

export function ChatInterface({
  agentRole = 'coordinator',
  agentName = 'Research Coordinator',
  onMessageSent,
  initialMessages = [],
  showAgentStatus = true,
  placeholder = 'Ask about physics, calculations, or research...',
}: ChatInterfaceProps) {
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: ({ role, content }: { role: string; content: string }) =>
      agentRole === 'coordinator'
        ? agents.orchestrate(content)
        : agents.sendMessage(role, content),
    onSuccess: (response) => {
      if (response.data) {
        const assistantMessage: Message = {
          id: response.data.id,
          role: 'assistant',
          content: response.data.content,
          agentName: agentRole,
          timestamp: new Date(response.data.timestamp),
          status: 'delivered',
        };
        setMessages((prev) => [...prev, assistantMessage]);
        onMessageSent?.(assistantMessage);
      }
    },
    onError: (error) => {
      // Update last message with error status
      setMessages((prev) => {
        const updated = [...prev];
        if (updated.length > 0) {
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            status: 'error',
          };
        }
        return updated;
      });
    },
  });

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || sendMessageMutation.isPending) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
      status: 'sending',
    };

    setMessages((prev) => [...prev, userMessage]);
    onMessageSent?.(userMessage);
    setInput('');

    sendMessageMutation.mutate({ role: agentRole, content: userMessage.content });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickAction = (action: string) => {
    setInput(action);
    inputRef.current?.focus();
  };

  const quickActions = [
    'Explain Casimir force',
    'Calculate vacuum energy',
    'Find papers on metamaterials',
    'Analyze contradictions',
  ];

  return (
    <Card className="flex flex-col h-full">
      {showAgentStatus && (
        <CardHeader className="border-b py-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">{agentName}</CardTitle>
            <AgentStatus
              role={agentRole}
              isActive={sendMessageMutation.isPending}
            />
          </div>
        </CardHeader>
      )}

      <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <Sparkles className="h-12 w-12 text-primary/50 mb-4" />
              <h3 className="font-medium text-lg">Start a conversation</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Ask questions about physics research, request calculations, or
                explore the knowledge graph.
              </p>
              <div className="flex flex-wrap gap-2 mt-4 justify-center">
                {quickActions.map((action) => (
                  <Button
                    key={action}
                    variant="outline"
                    size="sm"
                    onClick={() => handleQuickAction(action)}
                  >
                    {action}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  agentName={agentName}
                />
              ))}
              {sendMessageMutation.isPending && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{agentName} is thinking...</span>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="border-t p-4 bg-background/95 backdrop-blur">
          <div className="flex items-end gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0"
              title="Attach file"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <div className="flex-1 relative">
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                disabled={sendMessageMutation.isPending}
                className="pr-10"
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0"
              onClick={() => setIsRecording(!isRecording)}
              title={isRecording ? 'Stop recording' : 'Voice input'}
            >
              {isRecording ? (
                <StopCircle className="h-4 w-4 text-red-500" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
            <Button
              onClick={handleSend}
              disabled={!input.trim() || sendMessageMutation.isPending}
              className="shrink-0"
            >
              {sendMessageMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default ChatInterface;
