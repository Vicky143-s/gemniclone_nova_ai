import { useState, type MouseEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { renderMarkdownHtml, sanitizeDisplayUrl } from '../lib/markdown';
import type { Message } from '../types';

type MessageListProps = {
  messages: Message[];
  busy: boolean;
  onCopyText: (text: string) => Promise<void>;
  onRegenerate: () => void;
  onRetry: () => void;
};

function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function MessageList({
  messages,
  busy,
  onCopyText,
  onRegenerate,
  onRetry,
}: MessageListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyMessage = async (msg: Message) => {
    await onCopyText(msg.text);
    setCopiedId(msg.id);
    setTimeout(() => {
      setCopiedId((current) => (current === msg.id ? null : current));
    }, 1800);
  };

  const handleMarkdownClick = async (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const copyBtn = target?.closest('.copy-code-btn') as HTMLButtonElement | null;
    if (!copyBtn) return;

    const codeBlock = copyBtn.closest('.code-block');
    const codeText = codeBlock?.querySelector('pre code')?.textContent ?? '';
    if (!codeText) return;

    try {
      await navigator.clipboard.writeText(codeText);
      copyBtn.textContent = 'Copied';
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
        copyBtn.classList.remove('copied');
      }, 1600);
    } catch {
      copyBtn.textContent = 'Failed';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1600);
    }
  };

  return (
    <section className="messages" aria-label="Chat messages" aria-live="polite">
      {messages.map((message, index) => {
        const isLast = index === messages.length - 1;
        const isStreamingTurn = busy && isLast && message.role === 'model';
        const validSources = (message.sources || []).filter((s) =>
          Boolean(sanitizeDisplayUrl(s.url)),
        );

        return (
          <motion.article
            key={message.id}
            className={`message ${message.role} ${message.isError ? 'has-error' : ''}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="avatar" aria-hidden="true">
              {message.role === 'user' ? 'Y' : <Sparkles size={16} />}
            </div>

            <div className="message-content">
              <div className="message-name">
                <span>{message.role === 'user' ? 'You' : 'NOVA AI'}</span>
                {message.role === 'model' && (
                  <small>· {message.model || 'Gemini'}</small>
                )}
              </div>

              {message.imageUrl ? (
                <img
                  className="attached-image"
                  src={message.imageUrl}
                  alt={message.imageName || 'Uploaded image attachment'}
                />
              ) : (
                message.imageName && (
                  <div className="restored-image-badge">
                    <ImageIcon size={13} aria-hidden="true" />
                    <span>Attached image: {message.imageName}</span>
                  </div>
                )
              )}

              {message.queries && message.queries.length > 0 && (
                <div className="search-queries">
                  <Search size={12} aria-hidden="true" />
                  <span>Searched:</span>
                  <div className="query-chips">
                    {message.queries.map((q) => (
                      <span key={q} className="query-chip">
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {message.isError ? (
                <div className="error-card" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <div>
                    <strong>Request failed</strong>
                    <p>{message.text}</p>
                    {isLast && !busy && (
                      <button type="button" className="retry-btn" onClick={onRetry}>
                        <RefreshCw size={13} /> Try again
                      </button>
                    )}
                  </div>
                </div>
              ) : message.text ? (
                <div
                  className={`markdown ${isStreamingTurn ? 'streaming' : ''}`}
                  onClick={handleMarkdownClick}
                  dangerouslySetInnerHTML={{
                    __html: renderMarkdownHtml(message.text),
                  }}
                />
              ) : isStreamingTurn ? (
                <div className="typing-inline">
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <small>NOVA AI is thinking…</small>
                </div>
              ) : null}

              {validSources.length > 0 && (
                <div className="sources" aria-label="Grounded sources">
                  <div className="sources-title">
                    <Globe2 size={14} aria-hidden="true" />
                    <span>Sources ({validSources.length})</span>
                  </div>
                  <div className="source-list">
                    {validSources.map((source) => (
                      <a
                        key={source.url}
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span className="source-host">
                          {formatHostname(source.url)}
                          <ExternalLink size={10} aria-hidden="true" />
                        </span>
                        <b>{source.title}</b>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {message.role === 'model' && !message.isError && message.text && !isStreamingTurn && (
                <div className="message-tools">
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(message)}
                    aria-label="Copy response"
                  >
                    {copiedId === message.id ? (
                      <>
                        <Check size={13} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Copy
                      </>
                    )}
                  </button>

                  {isLast && !busy && (
                    <button
                      type="button"
                      onClick={onRegenerate}
                      aria-label="Regenerate last answer"
                    >
                      <RefreshCw size={13} /> Regenerate
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.article>
        );
      })}
    </section>
  );
}
