import type { Chat, Message } from '../types';

const CHATS_STORAGE_KEY = 'nova-ai-chats-v2';
const LEGACY_STORAGE_KEY = 'nova-ai-chats-v1';
const THEME_STORAGE_KEY = 'nova-ai-theme';
const MODEL_STORAGE_KEY = 'nova-ai-model';

export function makeId(): string {
  return crypto.randomUUID();
}

export function createEmptyChat(): Chat {
  const now = Date.now();
  return {
    id: makeId(),
    title: 'New conversation',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function deriveChatTitle(messages: Message[], currentTitle: string): string {
  if (currentTitle && currentTitle !== 'New conversation') {
    return currentTitle;
  }
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return 'New conversation';
  const clean = firstUser.text.trim().replace(/\s+/g, ' ');
  if (clean) {
    return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean;
  }
  if (firstUser.imageName) {
    return `Image: ${firstUser.imageName.slice(0, 36)}`;
  }
  return 'New conversation';
}

function sanitizeChatsForLocalStorage(chats: Chat[]): Chat[] {
  // Keep text, sources, queries, and small preview metadata without exceeding browser 5MB quota.
  return chats.slice(0, 60).map((chat) => ({
    ...chat,
    messages: chat.messages.map((msg) => ({
      id: msg.id,
      role: msg.role,
      text: msg.text,
      createdAt: msg.createdAt || chat.updatedAt,
      imageName: msg.imageName,
      imageMimeType: msg.imageMimeType,
      sources: msg.sources,
      queries: msg.queries,
      searched: msg.searched,
      model: msg.model,
      isError: msg.isError,
    })),
  }));
}

export function loadStoredChats(): Chat[] {
  try {
    const raw = localStorage.getItem(CHATS_STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && Array.isArray(item.messages))
      .map((item) => ({
        id: item.id,
        title: typeof item.title === 'string' && item.title.trim() ? item.title : 'New conversation',
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : item.updatedAt || Date.now(),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        messages: item.messages
          .filter((msg: unknown): msg is Message => Boolean(msg && typeof msg === 'object'))
          .map((msg: Message) => ({
            ...msg,
            id: typeof msg.id === 'string' && msg.id ? msg.id : makeId(),
            role: msg.role === 'user' ? 'user' : 'model',
            text: typeof msg.text === 'string' ? msg.text : '',
            createdAt: typeof msg.createdAt === 'number' ? msg.createdAt : Date.now(),
            sources: Array.isArray(msg.sources)
              ? msg.sources.filter(
                  (s) => s && typeof s.url === 'string' && typeof s.title === 'string',
                )
              : undefined,
            queries: Array.isArray(msg.queries)
              ? msg.queries.filter((q): q is string => typeof q === 'string')
              : undefined,
          })),
      }));
  } catch {
    return [];
  }
}

export function saveStoredChats(chats: Chat[]): void {
  const nonEmpty = chats.filter((c) => c.messages.length > 0 || c.title !== 'New conversation');
  const sanitized = sanitizeChatsForLocalStorage(nonEmpty);
  try {
    localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // If quota is tight, keep the 20 most recent chats.
    try {
      localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(sanitized.slice(0, 20)));
    } catch {
      // Ignore unrecoverable storage quota errors.
    }
  }
}

export function loadStoredTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore
  }
  return 'dark';
}

export function saveStoredTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadStoredModel(): string {
  try {
    return localStorage.getItem(MODEL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveStoredModel(modelId: string): void {
  try {
    localStorage.setItem(MODEL_STORAGE_KEY, modelId);
  } catch {
    // Ignore
  }
}

export function exportChatAsMarkdown(chat: Chat): void {
  const lines: string[] = [
    `# ${chat.title}`,
    `Exported from NOVA AI on ${new Date().toLocaleString()}`,
    '',
  ];

  for (const msg of chat.messages) {
    lines.push(`## ${msg.role === 'user' ? 'You' : 'NOVA AI'}`);
    if (msg.imageName) {
      lines.push(`_Attached image: ${msg.imageName}_`);
    }
    lines.push('');
    lines.push(msg.text || '');
    if (msg.sources && msg.sources.length > 0) {
      lines.push('');
      lines.push('**Sources:**');
      for (const src of msg.sources) {
        lines.push(`- [${src.title}](${src.url})`);
      }
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = chat.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  anchor.href = url;
  anchor.download = `${slug || 'nova-chat'}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}
