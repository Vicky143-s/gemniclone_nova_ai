import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { AuthModal } from './components/AuthModal';
import { Composer } from './components/Composer';
import { MessageList } from './components/MessageList';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { fetchHealth, streamChatRequest, toPayloadMessages } from './lib/api';
import {
  createEmptyChat,
  deriveChatTitle,
  exportChatAsMarkdown,
  loadStoredChats,
  loadStoredModel,
  loadStoredTheme,
  makeId,
  saveStoredChats,
  saveStoredModel,
  saveStoredTheme,
} from './lib/storage';
import {
  deleteRemoteChat,
  fetchRemoteChats,
  getCurrentSupabaseUser,
  getSupabaseClient,
  isSupabaseConfigured,
  upsertRemoteChat,
} from './lib/supabase';
import type { AuthUser, Chat, ImageAttachment, Message, ModelOption } from './types';

const FALLBACK_MODELS: ModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Fast, balanced flagship reasoning & web search',
  },
];

function App() {
  const [chats, setChats] = useState<Chat[]>(() => loadStoredChats());
  const [activeId, setActiveId] = useState<string>(() => {
    const existing = loadStoredChats();
    return existing[0]?.id || makeId();
  });
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(() => loadStoredTheme() === 'dark');
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  );
  const [attachment, setAttachment] = useState<ImageAttachment | null>(null);
  const [notice, setNotice] = useState('');
  const [health, setHealth] = useState<'checking' | 'ready' | 'missing' | 'unreachable'>('checking');
  const [models, setModels] = useState<ModelOption[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>(() => loadStoredModel());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const activeChat =
    chats.find((chat) => chat.id === activeId) || {
      id: activeId,
      title: 'New conversation',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
  const messages = activeChat.messages;

  // Persist local chats & theme
  useEffect(() => {
    saveStoredChats(chats);
  }, [chats]);

  useEffect(() => {
    const theme = dark ? 'dark' : 'light';
    saveStoredTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', dark ? '#0b0d14' : '#f7f8fc');
    }
  }, [dark]);

  useEffect(() => {
    if (selectedModel) saveStoredModel(selectedModel);
  }, [selectedModel]);

  // Check backend health & available models
  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((data) => {
        setHealth(data.configured ? 'ready' : 'missing');
        if (Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
          setSelectedModel((prev) =>
            data.models.some((m) => m.id === prev) ? prev : data.defaultModel,
          );
        }
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setHealth('unreachable');
        }
      });
    return () => controller.abort();
  }, []);

  // Optional Supabase auth + remote conversation sync
  const loadRemoteForUser = useCallback(async (authUser: AuthUser | null) => {
    setUser(authUser);
    if (!authUser) return;
    try {
      const remote = await fetchRemoteChats(authUser.id);
      if (remote.length > 0) {
        setChats(remote);
        setActiveId(remote[0].id);
      }
    } catch {
      setNotice('Signed in, but could not sync remote history. Using local storage.');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const sb = getSupabaseClient();
    if (!sb) return;

    getCurrentSupabaseUser().then(loadRemoteForUser).catch(() => {});

    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadRemoteForUser({
          id: session.user.id,
          email: session.user.email || 'Signed-in user',
        });
      } else {
        setUser(null);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [loadRemoteForUser]);

  // Smooth scroll on new messages
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, messages[messages.length - 1]?.text, busy]);

  const startNewChat = useCallback(() => {
    if (busy) abortRef.current?.abort();
    const empty = createEmptyChat();
    setActiveId(empty.id);
    setDraft('');
    setAttachment(null);
    setNotice('');
    if (window.innerWidth < 900) setSidebarOpen(false);
  }, [busy]);

  // Global keyboard shortcuts: Cmd/Ctrl+K for new chat, Esc to stop generation or close mobile sidebar
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        startNewChat();
      } else if (event.key === 'Escape') {
        if (busy) {
          abortRef.current?.abort();
        } else if (window.innerWidth < 900 && sidebarOpen) {
          setSidebarOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, sidebarOpen, startNewChat]);

  const commitChatUpdate = useCallback(
    (chatId: string, nextMessages: Message[], customTitle?: string) => {
      let updatedSnapshot: Chat | null = null;
      setChats((prev) => {
        const existing = prev.find((c) => c.id === chatId);
        const now = Date.now();
        const nextTitle = customTitle ?? deriveChatTitle(nextMessages, existing?.title || 'New conversation');
        const nextChat: Chat = existing
          ? { ...existing, title: nextTitle, updatedAt: now, messages: nextMessages }
          : { id: chatId, title: nextTitle, createdAt: now, updatedAt: now, messages: nextMessages };
        updatedSnapshot = nextChat;
        return existing
          ? prev.map((c) => (c.id === chatId ? nextChat : c))
          : [nextChat, ...prev];
      });

      if (user && updatedSnapshot) {
        upsertRemoteChat(user.id, updatedSnapshot).catch(() => {});
      }
    },
    [user],
  );

  const handleRenameChat = (id: string, title: string) => {
    let renamed: Chat | null = null;
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        renamed = { ...c, title, updatedAt: Date.now() };
        return renamed;
      }),
    );
    if (user && renamed) {
      upsertRemoteChat(user.id, renamed).catch(() => {});
    }
  };

  const handleDeleteChat = (id: string) => {
    const remaining = chats.filter((c) => c.id !== id);
    setChats(remaining);
    if (activeId === id) {
      setActiveId(remaining[0]?.id || makeId());
    }
    if (user) {
      deleteRemoteChat(user.id, id).catch(() => {});
    }
  };

  const handleClearAllChats = () => {
    if (busy) abortRef.current?.abort();
    setChats([]);
    setActiveId(makeId());
    setDraft('');
    setAttachment(null);
    setNotice('Cleared local conversation history.');
  };

  const sendMessage = async (opts?: {
    promptOverride?: string;
    searchOverride?: boolean;
    mode?: 'normal' | 'regenerate' | 'retry';
  }) => {
    if (busy) return;

    const mode = opts?.mode ?? 'normal';
    const useSearch = opts?.searchOverride ?? search;
    const targetChatId = activeChat.id;

    let baseHistory = messages;
    let userMessage: Message | null = null;

    if (mode === 'regenerate' || mode === 'retry') {
      const lastMsg = messages[messages.length - 1];
      if (!lastMsg || lastMsg.role !== 'model') return;
      baseHistory = messages.slice(0, -1);
    } else {
      const text = (opts?.promptOverride ?? draft).trim();
      const image = attachment;
      if (!text && !image) return;
      userMessage = {
        id: makeId(),
        role: 'user',
        text,
        createdAt: Date.now(),
        ...(image
          ? {
              imageUrl: image.preview,
              imageName: image.name,
              imageMimeType: image.mimeType,
              imageData: image.data,
            }
          : {}),
      };
      setDraft('');
      setAttachment(null);
    }

    const conversationBeforeModel = userMessage
      ? [...baseHistory, userMessage]
      : baseHistory;

    const modelPlaceholder: Message = {
      id: makeId(),
      role: 'model',
      text: '',
      createdAt: Date.now(),
      model: selectedModel || undefined,
    };

    let workingMessages: Message[] = [...conversationBeforeModel, modelPlaceholder];
    commitChatUpdate(targetChatId, workingMessages);
    setBusy(true);
    setNotice('');

    const controller = new AbortController();
    abortRef.current = controller;

    let streamedText = '';
    let streamedSources = modelPlaceholder.sources || [];
    let streamedQueries = modelPlaceholder.queries || [];
    let streamedModel = selectedModel;

    const patchModelMessage = (patch: Partial<Message>) => {
      workingMessages = [
        ...conversationBeforeModel,
        {
          ...modelPlaceholder,
          text: streamedText,
          sources: streamedSources,
          queries: streamedQueries,
          model: streamedModel,
          ...patch,
        },
      ];
      commitChatUpdate(targetChatId, workingMessages);
    };

    try {
      await streamChatRequest(
        {
          messages: toPayloadMessages(conversationBeforeModel),
          search: useSearch,
          model: selectedModel || undefined,
          signal: controller.signal,
        },
        (event) => {
          if (event.type === 'meta') {
            streamedModel = event.model;
            patchModelMessage({ model: event.model });
          } else if (event.type === 'search_queries') {
            streamedQueries = event.queries;
            patchModelMessage({ queries: event.queries });
          } else if (event.type === 'delta') {
            streamedText += event.text;
            patchModelMessage({ text: streamedText });
          } else if (event.type === 'sources') {
            streamedSources = event.sources;
            patchModelMessage({ sources: event.sources });
          } else if (event.type === 'done') {
            streamedText = event.text;
            streamedSources = event.sources;
            streamedQueries = event.queries;
            streamedModel = event.model;
            patchModelMessage({
              text: event.text,
              sources: event.sources,
              queries: event.queries,
              searched: event.searched,
              model: event.model,
            });
          }
        },
      );
    } catch (error) {
      const err = error as Error;
      if (err.name === 'AbortError') {
        if (streamedText.trim()) {
          patchModelMessage({ text: `${streamedText}\n\n_(Generation stopped)_` });
        } else {
          commitChatUpdate(targetChatId, conversationBeforeModel);
        }
      } else {
        patchModelMessage({
          text: err.message || 'Could not complete the request. Check your server and API key.',
          isError: true,
        });
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Response copied to clipboard.');
      setTimeout(() => {
        setNotice((current) =>
          current === 'Response copied to clipboard.' ? '' : current,
        );
      }, 1800);
    } catch {
      setNotice('Clipboard write failed. Copy manually from the message.');
    }
  };

  const handleSignOut = async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.auth.signOut();
    setUser(null);
    setNotice('Signed out. Local browser history remains active.');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={dark ? 'app dark' : 'app light'}>
        {sidebarOpen && (
          <div
            className="sidebar-backdrop"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        {sidebarOpen && (
          <Sidebar
            chats={chats}
            activeId={activeChat.id}
            health={health}
            dark={dark}
            canExport={messages.length > 0}
            supabaseEnabled={isSupabaseConfigured}
            user={user}
            onSelectChat={(id) => {
              if (busy) abortRef.current?.abort();
              setActiveId(id);
              if (window.innerWidth < 900) setSidebarOpen(false);
            }}
            onNewChat={startNewChat}
            onRenameChat={handleRenameChat}
            onDeleteChat={handleDeleteChat}
            onToggleTheme={() => setDark((d) => !d)}
            onExportChat={() => exportChatAsMarkdown(activeChat)}
            onCloseMobile={() => setSidebarOpen(false)}
            onOpenAuth={() => setAuthOpen(true)}
            onSignOut={handleSignOut}
          />
        )}

        <main className="main">
          <Topbar
            sidebarOpen={sidebarOpen}
            dark={dark}
            models={models}
            selectedModel={selectedModel}
            supabaseEnabled={isSupabaseConfigured}
            user={user}
            chatCount={chats.length}
            onToggleSidebar={() => setSidebarOpen((o) => !o)}
            onSelectModel={setSelectedModel}
            onToggleTheme={() => setDark((d) => !d)}
            onOpenAuth={() => setAuthOpen(true)}
            onSignOut={handleSignOut}
            onClearAllChats={handleClearAllChats}
          />

          <div className="conversation">
            {messages.length === 0 ? (
              <WelcomeScreen
                onPickPrompt={(prompt, enableSearch) => {
                  setSearch(enableSearch);
                  sendMessage({
                    promptOverride: prompt,
                    searchOverride: enableSearch,
                    mode: 'normal',
                  });
                }}
              />
            ) : (
              <MessageList
                messages={messages}
                busy={busy}
                onCopyText={handleCopyText}
                onRegenerate={() => sendMessage({ mode: 'regenerate' })}
                onRetry={() => sendMessage({ mode: 'retry' })}
              />
            )}
            <div ref={endRef} />
          </div>

          <Composer
            draft={draft}
            search={search}
            busy={busy}
            attachment={attachment}
            notice={notice}
            onDraftChange={setDraft}
            onToggleSearch={() => setSearch((s) => !s)}
            onSetAttachment={setAttachment}
            onNotice={setNotice}
            onSend={() => sendMessage({ mode: 'normal' })}
            onStop={() => abortRef.current?.abort()}
          />
        </main>

        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            getCurrentSupabaseUser().then(loadRemoteForUser).catch(() => {});
          }}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
