'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Bot,
  User,
  Copy,
  Check,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  MoreHorizontal,
  ExternalLink,
} from 'lucide-react';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentName?: string;
  timestamp: Date;
  status?: 'sending' | 'delivered' | 'error';
  citations?: {
    title: string;
    url?: string;
    source: string;
  }[];
  toolCalls?: {
    name: string;
    result: string;
  }[];
}

interface MessageBubbleProps {
  message: Message;
  agentName?: string;
  onRetry?: () => void;
  onFeedback?: (positive: boolean) => void;
}

export function MessageBubble({
  message,
  agentName,
  onRetry,
  onFeedback,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const isUser = message.role === 'user';
  const isError = message.status === 'error';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Parse markdown-style formatting for display
  const formatContent = (content: string) => {
    // Simple markdown-like formatting
    const lines = content.split('\n');
    return lines.map((line, i) => {
      // Code blocks
      if (line.startsWith('```')) {
        return null; // Handle code blocks specially if needed
      }
      // Headers
      if (line.startsWith('### ')) {
        return (
          <h3 key={i} className="font-semibold mt-2 mb-1">
            {line.slice(4)}
          </h3>
        );
      }
      if (line.startsWith('## ')) {
        return (
          <h2 key={i} className="font-semibold text-lg mt-2 mb-1">
            {line.slice(3)}
          </h2>
        );
      }
      // Bold
      const boldFormatted = line.replace(
        /\*\*(.*?)\*\*/g,
        '<strong>$1</strong>'
      );
      // Inline code
      const codeFormatted = boldFormatted.replace(
        /`([^`]+)`/g,
        '<code class="bg-secondary px-1 rounded">$1</code>'
      );

      return (
        <p
          key={i}
          className={line.trim() === '' ? 'h-2' : ''}
          dangerouslySetInnerHTML={{ __html: codeFormatted }}
        />
      );
    });
  };

  return (
    <div
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
          isUser
            ? 'bg-secondary'
            : isError
            ? 'bg-destructive'
            : 'bg-primary text-primary-foreground'
        }`}
      >
        {isUser ? (
          <User className="h-4 w-4" />
        ) : (
          <Bot className="h-4 w-4" />
        )}
      </div>

      {/* Message Content */}
      <div className={`flex-1 max-w-[80%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        {/* Agent name for assistant messages */}
        {!isUser && (message.agentName || agentName) && (
          <span className="text-xs text-muted-foreground mb-1 capitalize">
            {message.agentName ?? agentName}
          </span>
        )}

        {/* Message bubble */}
        <div
          className={`rounded-lg p-3 ${
            isUser
              ? 'bg-primary text-primary-foreground'
              : isError
              ? 'bg-destructive/10 border border-destructive/30'
              : 'bg-secondary'
          }`}
        >
          <div className="text-sm whitespace-pre-wrap break-words">
            {formatContent(message.content)}
          </div>

          {/* Tool calls */}
          {message.toolCalls && message.toolCalls.length > 0 && (
            <div className="mt-3 pt-3 border-t border-border/50 space-y-2">
              {message.toolCalls.map((tool, i) => (
                <div
                  key={i}
                  className="text-xs bg-background/50 rounded p-2"
                >
                  <span className="text-muted-foreground">Called:</span>{' '}
                  <span className="font-mono">{tool.name}</span>
                  {tool.result && (
                    <pre className="mt-1 text-xs overflow-x-auto">
                      {tool.result}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Citations */}
          {message.citations && message.citations.length > 0 && (
            <div className="mt-3 pt-3 border-t border-border/50">
              <p className="text-xs text-muted-foreground mb-2">Sources:</p>
              <div className="space-y-1">
                {message.citations.map((citation, i) => (
                  <a
                    key={i}
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {citation.title}
                    <span className="text-muted-foreground">
                      ({citation.source})
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Timestamp and status */}
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-muted-foreground">
            {message.timestamp.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {message.status === 'sending' && (
            <span className="text-xs text-muted-foreground">Sending...</span>
          )}
          {isError && (
            <span className="text-xs text-destructive">Failed to send</span>
          )}
        </div>

        {/* Actions */}
        {!isUser && showActions && (
          <div className="flex items-center gap-1 mt-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </Button>
            {onFeedback && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onFeedback(true)}
                >
                  <ThumbsUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onFeedback(false)}
                >
                  <ThumbsDown className="h-3 w-3" />
                </Button>
              </>
            )}
            {onRetry && isError && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={onRetry}
              >
                <RefreshCw className="h-3 w-3" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MessageBubble;
