import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { GoogleGenAI } from '@google/genai';
import {
  getAvailableModels,
  parseAllowedOrigins,
  resolveModel,
} from './config.js';
import { chatRequestSchema } from './validation.js';
import { runGeminiChat, streamGeminiChat } from './gemini.js';

function isAbortError(error) {
  return (
    error?.name === 'AbortError' ||
    error?.name === 'APIUserAbortError' ||
    /aborted/i.test(String(error?.message || ''))
  );
}

function getSafeErrorMessage(error, searchEnabled = false) {
  const status = Number(error?.status ?? error?.statusCode) || 502;
  const raw = String(error?.message || 'Gemini request failed. Please try again.');
  const safeStatus = status >= 400 && status < 600 ? status : 502;

  if (safeStatus === 401 || safeStatus === 403) {
    return {
      status: safeStatus,
      message: 'Gemini API authentication failed. Verify GEMINI_API_KEY and project permissions on the server.',
    };
  }
  if (safeStatus === 429) {
    return {
      status: 429,
      message: searchEnabled
        ? 'Gemini API quota or rate limit exceeded (429). Google Search grounding may require an enabled billing tier or higher quota in Google AI Studio — try turning Web Search off or checking your AI Studio quota.'
        : 'Gemini API rate limit or quota exceeded (429). Wait a moment or check your Google AI Studio quota.',
    };
  }
  return {
    status: safeStatus,
    message: raw.slice(0, 400),
  };
}

export function createApp({
  apiKey = process.env.GEMINI_API_KEY,
  envModel = process.env.GEMINI_MODEL,
  clientOrigin = process.env.CLIENT_ORIGIN,
  aiFactory = (key) => new GoogleGenAI({ apiKey: key }),
  rateLimitMax = 40,
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  const allowedOrigins = parseAllowedOrigins(clientOrigin);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    }),
  );

  app.use(express.json({ limit: '10mb' }));

  app.use(
    '/api/',
    rateLimit({
      windowMs: 60_000,
      limit: rateLimitMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down and try again shortly.' },
    }),
  );

  const getActiveKey = () => (typeof apiKey === 'function' ? apiKey() : apiKey);

  app.get('/api/health', (_req, res) => {
    const { defaultModel, models } = getAvailableModels(envModel);
    res.json({
      ok: true,
      configured: Boolean(getActiveKey()?.trim()),
      defaultModel,
      models,
      features: {
        streaming: true,
        searchGrounding: true,
        imageUpload: true,
      },
    });
  });

  app.get('/api/models', (_req, res) => {
    res.json(getAvailableModels(envModel));
  });

  function validateChatRequest(req, res) {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid request payload.';
      res.status(400).json({ error: firstIssue });
      return null;
    }

    const activeKey = getActiveKey()?.trim();
    if (!activeKey) {
      res.status(503).json({
        error: 'Gemini API key is missing. Add GEMINI_API_KEY to server/.env and restart the server.',
      });
      return null;
    }

    const model = resolveModel(parsed.data.model, envModel);
    if (!model) {
      res.status(400).json({
        error: `Unsupported model "${parsed.data.model}". Call GET /api/models for supported models.`,
      });
      return null;
    }

    return {
      ai: aiFactory(activeKey),
      messages: parsed.data.messages,
      search: parsed.data.search,
      model,
    };
  }

  app.post('/api/chat', async (req, res) => {
    const ctx = validateChatRequest(req, res);
    if (!ctx) return;

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);

    try {
      const result = await runGeminiChat({
        ...ctx,
        signal: controller.signal,
      });
      if (!res.writableEnded) {
        res.json(result);
      }
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        if (!res.writableEnded) res.status(499).json({ error: 'Request cancelled.' });
        return;
      }
      const { status, message } = getSafeErrorMessage(error, ctx.search);
      console.error(`Gemini chat error (${status}):`, message);
      if (!res.writableEnded) {
        res.status(status).json({ error: message });
      }
    } finally {
      res.off('close', onClose);
    }
  });

  app.post('/api/chat/stream', async (req, res) => {
    const ctx = validateChatRequest(req, res);
    if (!ctx) return;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);

    const writeEvent = (payload) => {
      if (res.writableEnded || controller.signal.aborted) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      await streamGeminiChat({
        ...ctx,
        signal: controller.signal,
        onEvent: writeEvent,
      });
    } catch (error) {
      if (!isAbortError(error) && !controller.signal.aborted) {
        const { status, message } = getSafeErrorMessage(error, ctx.search);
        console.error(`Gemini stream error (${status}):`, message);
        writeEvent({ type: 'error', status, error: message });
      }
    } finally {
      res.off('close', onClose);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Return JSON errors for malformed JSON, oversized payloads, or CORS denials.
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds the 10 MB server limit.' });
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON in request body.' });
    }
    if (err?.message === 'CORS origin not allowed') {
      return res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
    }
    console.error('Unhandled server error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
