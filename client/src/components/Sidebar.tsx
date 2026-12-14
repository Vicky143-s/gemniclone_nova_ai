import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { AuthUser, Chat } from '../types';

type SidebarProps = {
  chats: Chat[];
  activeId: string;
  health: 'checking' | 'ready' | 'missing' | 'unreachable';
  dark: boolean;
  canExport: boolean;
  supabaseEnabled: boolean;
  user: AuthUser | null;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleTheme: () => void;
  onExportChat: () => void;
  onCloseMobile: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
};

export function Sidebar({
  chats,
  activeId,
  health,
  dark,
  canExport,
  supabaseEnabled,
  user,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDeleteChat,
  onToggleTheme,
  onExportChat,
  onCloseMobile,
  onOpenAuth,
  onSignOut,
}: SidebarProps) {
  const [filter, setFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingId]);

  const sorted = chats
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((chat) =>
      filter.trim()
        ? chat.title.toLowerCase().includes(filter.trim().toLowerCase())
        : true,
    );

  const startEditing = (chat: Chat) => {
    setEditingId(chat.id);
    setEditDraft(chat.title);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editDraft.trim();
    if (trimmed) {
      onRenameChat(editingId, trimmed);
    }
    setEditingId(null);
  };

  const healthLabel =
    health === 'ready'
      ? 'AI connected'
      : health === 'missing'
        ? 'API key required'
        : health === 'unreachable'
          ? 'Server offline'
          : 'Checking server';

  const healthSub =
    health === 'ready'
      ? 'Gemini Interactions API'
      : health === 'missing'
        ? 'Set GEMINI_API_KEY in server/.env'
        : health === 'unreachable'
          ? 'Start Express backend'
          : 'Connecting to backend…';

  return (
    <aside className="sidebar" aria-label="Conversation history">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={18} />
        </div>
        <span>
          NOVA <b>AI</b>
        </span>
        <button
          type="button"
          className="icon-btn close-side"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
        >
          <X size={17} />
        </button>
      </div>

      <button type="button" className="new-chat" onClick={onNewChat}>
        <Plus size={17} /> New chat <span aria-hidden="true">⌘ K</span>
      </button>

      {chats.length >= 4 && (
        <div className="side-search">
          <Search size={13} aria-hidden="true" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter conversations..."
            aria-label="Filter conversations"
          />
        </div>
      )}

      <div className="side-label">RECENTS</div>
      <nav className="history" aria-label="Recent conversations">
        {sorted.length === 0 ? (
          <div className="history-empty">
            {filter.trim()
              ? 'No matching conversations.'
              : 'Your conversations will appear here.'}
          </div>
        ) : (
          sorted.map((chat) => {
            const isEditing = editingId === chat.id;
            const isSelected = chat.id === activeId;
            return (
              <div
                className={`history-item ${isSelected ? 'selected' : ''}`}
                key={chat.id}
              >
                {isEditing ? (
                  <div className="history-edit">
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editDraft}
                      maxLength={80}
                      aria-label="Rename conversation"
                      onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit();
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="item-action"
                      onClick={commitEdit}
                      aria-label="Save title"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      className="item-action"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="history-select"
                      onClick={() => onSelectChat(chat.id)}
                      onDoubleClick={() => startEditing(chat)}
                      aria-current={isSelected ? 'page' : undefined}
                      title={chat.title}
                    >
                      <MessageSquare size={14} aria-hidden="true" />
                      <span>{chat.title}</span>
                    </button>
                    <div className="history-actions">
                      <button
                        type="button"
                        className="item-action"
                        onClick={() => startEditing(chat)}
                        aria-label={`Rename ${chat.title}`}
                        title="Rename conversation"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="item-action danger"
                        onClick={() => onDeleteChat(chat.id)}
                        aria-label={`Delete ${chat.title}`}
                        title="Delete conversation"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className="side-bottom">
        <div className="status" role="status" aria-live="polite">
          <span
            className={`status-dot ${health === 'ready' ? 'online' : health === 'unreachable' ? 'error' : ''}`}
            aria-hidden="true"
          />
          <div>
            <b>{healthLabel}</b>
            <small>{healthSub}</small>
          </div>
        </div>

        <div className="storage-row">
          {supabaseEnabled ? (
            user ? (
              <div className="sync-status">
                <Cloud size={14} aria-hidden="true" />
                <span title={user.email}>{user.email}</span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="sync-btn"
                  aria-label="Sign out"
                >
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button type="button" className="auth-trigger" onClick={onOpenAuth}>
                <LogIn size={14} /> Sign in for cloud sync
              </button>
            )
          ) : (
            <div className="sync-status local">
              <HardDrive size={13} aria-hidden="true" />
              <span>Local browser history</span>
            </div>
          )}
        </div>

        <div className="side-actions">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={!dark}
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
          <button
            type="button"
            onClick={onExportChat}
            disabled={!canExport}
            title={canExport ? 'Export current conversation as Markdown' : 'Send a message first to export'}
          >
            <ArrowDown size={15} /> Export
          </button>
        </div>
      </div>
    </aside>
  );
}
