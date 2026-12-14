import type { HealthResponse, Message, StreamEvent } from '../types';

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return RAW_BASE ? `${RAW_BASE}${normalizedPath}` : normalizedPath;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(apiUrl('/api/health'), { signal });
  if (!response.ok) {
    throw new Error('Unable to reach NOVA AI server.');
  }
  return response.json();
}

export type ChatPayloadMessage = {
  role: 'user' | 'model';
  text: string;
  image?: {
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
    data: string;
  };
};

export function toPayloadMessages(messages: Message[]): ChatPayloadMessage[] {
  return messages.map((msg) => ({
    role: msg.role,
    text: msg.text,
    ...(msg.imageData && msg.imageMimeType
      ? { image: { mimeType: msg.imageMimeType, data: msg.imageData } }
      : {}),
  }));
}

export async function streamChatRequest(
  params: {
    messages: ChatPayloadMessage[];
    search: boolean;
    model?: string;
    signal?: AbortSignal;
  },
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  const response = await fetch(apiUrl('/api/chat/stream'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: params.messages,
      search: params.search,
      ...(params.model ? { model: params.model } : {}),
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) errorMessage = data.error;
    } catch {
      // Ignore parse error if body isn't JSON
    }
    throw new Error(errorMessage);
  }

  if (!response.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';

    for (const chunk of chunks) {
      const lines = chunk.split(/\r?\n/);
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const rawJson = line.slice(6).trim();
        if (!rawJson) continue;
        let parsed: StreamEvent;
        try {
          parsed = JSON.parse(rawJson) as StreamEvent;
        } catch {
          continue;
        }
        onEvent(parsed);
        if (parsed.type === 'error') {
          throw new Error(parsed.error || 'Streaming failed.');
        }
      }
    }
  }
}
