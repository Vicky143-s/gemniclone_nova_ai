import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  Globe2,
  ImagePlus,
  Square,
  X,
} from 'lucide-react';
import type { ImageAttachment } from '../types';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type ComposerProps = {
  draft: string;
  search: boolean;
  busy: boolean;
  attachment: ImageAttachment | null;
  notice: string;
  onDraftChange: (value: string) => void;
  onToggleSearch: () => void;
  onSetAttachment: (attachment: ImageAttachment | null) => void;
  onNotice: (message: string) => void;
  onSend: () => void;
  onStop: () => void;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function Composer({
  draft,
  search,
  busy,
  attachment,
  notice,
  onDraftChange,
  onToggleSearch,
  onSetAttachment,
  onNotice,
  onSend,
  onStop,
}: ComposerProps) {
  const [dragging, setDragging] = useState(false);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const processFile = (file?: File | null) => {
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      onNotice('Unsupported image format. Choose a PNG, JPEG, WEBP, or GIF image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onNotice('Image exceeds the 5 MB size limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      if (!base64) {
        onNotice('Could not read the selected image file.');
        return;
      }
      onSetAttachment({
        data: base64,
        mimeType: file.type as ImageAttachment['mimeType'],
        preview: result,
        name: file.name || 'image',
        size: file.size,
      });
      onNotice('');
    };
    reader.onerror = () => {
      onNotice('Failed to read the image file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        event.preventDefault();
        processFile(item.getAsFile());
        break;
      }
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const toggleDictation = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      onNotice('Voice dictation is not supported in this browser. Use Chrome, Edge, or Safari.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = navigator.language || 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onDraftChange(`${draft}${draft && !draft.endsWith(' ') ? ' ' : ''}${transcript}`);
          textareaRef.current?.focus();
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          onNotice('Microphone permission was denied. Allow microphone access and try again.');
        } else if (code === 'no-speech') {
          onNotice('No speech detected. Try speaking closer to your microphone.');
        } else if (code !== 'aborted') {
          onNotice('Voice dictation failed. Check microphone permissions and try again.');
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setListening(true);
      onNotice('');
      recognition.start();
    } catch {
      setListening(false);
      onNotice('Unable to start voice dictation in this browser.');
    }
  };

  const canSend = (draft.trim().length > 0 || Boolean(attachment)) && !busy;

  return (
    <div
      className="composer-wrap"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {notice && (
        <div className="notice" role="status" aria-live="polite">
          <span>{notice}</span>
          <button type="button" onClick={() => onNotice('')} aria-label="Dismiss notice">
            <X size={13} />
          </button>
        </div>
      )}

      {attachment && (
        <div className="attachment-chip">
          <img src={attachment.preview} alt={`Preview of ${attachment.name}`} />
          <div className="attachment-meta">
            <b>{attachment.name}</b>
            <small>
              {attachment.mimeType.replace('image/', '').toUpperCase()} · {formatFileSize(attachment.size)}
            </small>
          </div>
          <button
            type="button"
            onClick={() => onSetAttachment(null)}
            aria-label="Remove attached image"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className={`composer ${dragging ? 'dragging' : ''}`}>
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={
            dragging
              ? 'Drop an image here to attach…'
              : search
                ? 'Ask NOVA AI (Web Search grounding enabled)…'
                : 'Message NOVA AI…'
          }
          aria-label="Message input"
          rows={1}
        />

        <div className="composer-tools">
          <div className="tool-left">
            <button
              type="button"
              className="tool-btn"
              onClick={() => fileRef.current?.click()}
              title="Attach image (PNG, JPEG, WEBP, GIF up to 5 MB)"
              aria-label="Attach image"
            >
              <ImagePlus size={17} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                processFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              className={`search-toggle ${search ? 'active' : ''}`}
              onClick={onToggleSearch}
              aria-pressed={search}
              aria-label={search ? 'Disable Web Search grounding' : 'Enable Web Search grounding'}
            >
              <Globe2 size={14} aria-hidden="true" />
              <span>Web Search</span>
              {search && <Check size={12} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className={`tool-btn ${listening ? 'listening' : ''}`}
              onClick={toggleDictation}
              aria-pressed={listening}
              title={listening ? 'Stop voice dictation' : 'Voice dictation'}
              aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
            >
              <AudioLines size={17} />
            </button>
          </div>

          <button
            type="button"
            className={`send-btn ${busy ? 'stop' : ''}`}
            onClick={busy ? onStop : onSend}
            disabled={!busy && !canSend}
            aria-label={busy ? 'Stop generation' : 'Send message'}
            title={busy ? 'Stop generation (Esc)' : 'Send message (Enter)'}
          >
            {busy ? <Square size={14} fill="currentColor" /> : <ArrowUp size={18} />}
          </button>
        </div>
      </div>

      <div className="disclaimer">
        NOVA AI can make mistakes. Verify important information and inspect cited sources.
      </div>
    </div>
  );
}
