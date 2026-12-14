export const DEFAULT_MODEL = 'gemini-4-hydrogen';

export const ALLOWED_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Fast, balanced flagship reasoning & web search',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Frontier intelligence with rapid completion',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    description: 'Deepest reasoning for complex research & code',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Ultra-fast, cost-efficient everyday assistant',
  },
];

const ALLOWED_MODEL_IDS = new Set(ALLOWED_MODELS.map((m) => m.id));
const DEPRECATED_MODEL_PATTERN = /^gemini-(1\.5|2\.0|2\.5|4-argon)/i;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];

export function resolveModel(requestedModel, envModel = process.env.GEMINI_MODEL) {
  if (requestedModel) {
    if (ALLOWED_MODEL_IDS.has(requestedModel)) {
      return requestedModel;
    }
    return null;
  }

  const candidate = (envModel || '').trim();
  if (!candidate) {
    return DEFAULT_MODEL;
  }
  if (DEPRECATED_MODEL_PATTERN.test(candidate)) {
    console.warn(
      `Configured GEMINI_MODEL "${candidate}" is deprecated; falling back to "${DEFAULT_MODEL}".`,
    );
    return DEFAULT_MODEL;
  }
  return candidate;
}

export function getAvailableModels(envModel = process.env.GEMINI_MODEL) {
  const defaultId = resolveModel(undefined, envModel);
  if (ALLOWED_MODEL_IDS.has(defaultId)) {
    return { defaultModel: defaultId, models: ALLOWED_MODELS };
  }
  return {
    defaultModel: defaultId,
    models: [
      {
        id: defaultId,
        label: defaultId,
        description: 'Configured server model',
      },
      ...ALLOWED_MODELS,
    ],
  };
}

export function parseAllowedOrigins(rawOrigin = process.env.CLIENT_ORIGIN) {
  const raw = (rawOrigin || 'http://localhost:5173').trim();
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
