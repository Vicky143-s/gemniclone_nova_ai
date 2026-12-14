import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  HardDrive,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import type { AuthUser, ModelOption } from '../types';

type TopbarProps = {
  sidebarOpen: boolean;
  dark: boolean;
  models: ModelOption[];
  selectedModel: string;
  supabaseEnabled: boolean;
  user: AuthUser | null;
  chatCount: number;
  onToggleSidebar: () => void;
  onSelectModel: (modelId: string) => void;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onClearAllChats: () => void;
};

export function Topbar({
  sidebarOpen,
  dark,
  models,
  selectedModel,
  supabaseEnabled,
  user,
  chatCount,
  onToggleSidebar,
  onSelectModel,
  onToggleTheme,
  onOpenAuth,
  onSignOut,
  onClearAllChats,
}: TopbarProps) {
  const [modelOpen, setModelOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setModelOpen(false);
      }
      if (workspaceRef.current && !workspaceRef.current.contains(event.target as Node)) {
        setWorkspaceOpen(false);
        setConfirmClear(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModelOpen(false);
        setWorkspaceOpen(false);
        setConfirmClear(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const currentModel =
    models.find((m) => m.id === selectedModel) ||
    models[0] || {
      id: selectedModel || 'gemini-4-hydrogen',
      label: selectedModel || 'Gemini 4 Hydrogen',
      description: 'Default assistant model',
    };

  return (
    <header className="topbar">
      <div className="top-left">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Open sidebar'}
          aria-expanded={sidebarOpen}
        >
          <Menu size={19} />
        </button>

        <div className="mobile-brand">
          <Sparkles size={16} aria-hidden="true" />
          <span>NOVA AI</span>
        </div>

        <div className="dropdown-wrap" ref={modelMenuRef}>
          <button
            type="button"
            className="model-pill"
            onClick={() => setModelOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={modelOpen}
            aria-label={`Select Gemini model, current ${currentModel.label}`}
          >
            <span className="model-dot" aria-hidden="true" />
            <span>{currentModel.label}</span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>

          {modelOpen && (
            <div className="dropdown-menu" role="listbox" aria-label="Gemini models">
              {models.map((model) => {
                const active = model.id === currentModel.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`dropdown-item ${active ? 'active' : ''}`}
                    onClick={() => {
                      onSelectModel(model.id);
                      setModelOpen(false);
                    }}
                  >
                    <div>
                      <b>{model.label}</b>
                      <small>{model.description}</small>
                    </div>
                    {active && <Check size={14} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="top-right">
        <span className="secure-label">
          <ShieldCheck size={14} aria-hidden="true" />
          Server-proxied API
        </span>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-pressed={!dark}
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div className="dropdown-wrap" ref={workspaceRef}>
          <button
            type="button"
            className="workspace-btn"
            onClick={() => {
              setWorkspaceOpen((o) => !o);
              setConfirmClear(false);
            }}
            aria-haspopup="dialog"
            aria-expanded={workspaceOpen}
            aria-label="Workspace storage and session settings"
          >
            {user ? <Cloud size={15} /> : <HardDrive size={15} />}
          </button>

          {workspaceOpen && (
            <div className="dropdown-menu align-right workspace-popover" role="dialog" aria-label="Workspace settings">
              <div className="popover-header">
                <b>Workspace storage</b>
                <small>
                  {supabaseEnabled
                    ? user
                      ? `Synced as ${user.email}`
                      : 'Optional cloud sync available'
                    : 'Stored locally in your browser'}
                </small>
              </div>

              {supabaseEnabled && (
                <div className="popover-section">
                  {user ? (
                    <button
                      type="button"
                      className="popover-action"
                      onClick={() => {
                        onSignOut();
                        setWorkspaceOpen(false);
                      }}
                    >
                      Sign out
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="popover-action primary"
                      onClick={() => {
                        setWorkspaceOpen(false);
                        onOpenAuth();
                      }}
                    >
                      Sign in with Supabase
                    </button>
                  )}
                </div>
              )}

              <div className="popover-section">
                {!confirmClear ? (
                  <button
                    type="button"
                    className="popover-action danger"
                    disabled={chatCount === 0}
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 size={14} /> Clear local history ({chatCount})
                  </button>
                ) : (
                  <div className="confirm-row">
                    <span>Clear all chats?</span>
                    <button
                      type="button"
                      className="popover-action danger"
                      onClick={() => {
                        onClearAllChats();
                        setConfirmClear(false);
                        setWorkspaceOpen(false);
                      }}
                    >
                      Confirm
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
