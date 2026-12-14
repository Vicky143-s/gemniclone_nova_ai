import { sanitizeHttpUrl } from './validation.js';

export const SYSTEM_INSTRUCTION =
  'You are NOVA AI, an accurate, thoughtful, and helpful AI search assistant. ' +
  'Answer clearly using structured Markdown and fenced code blocks with language tags when showing code. ' +
  'If you are uncertain or lack verified information, state that honestly. ' +
  'Never invent web sources, URLs, or citations. When an image is attached, reason directly from its visible content.';

export function buildInteractionSteps(messages) {
  return messages.map((message) => {
    if (message.role === 'user') {
      const content = [];
      if (message.text && message.text.trim()) {
        content.push({ type: 'text', text: message.text });
      }
      if (message.image) {
        content.push({
          type: 'image',
          data: message.image.data.replace(/\s+/g, ''),
          mime_type: message.image.mimeType,
        });
      }
      return {
        type: 'user_input',
        content,
      };
    }

    return {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: message.text && message.text.trim() ? message.text : ' ',
        },
      ],
    };
  });
}

function collectSourcesFromAnnotations(annotations, sourceMap) {
  if (!Array.isArray(annotations)) return;
  for (const annotation of annotations) {
    if (annotation?.type !== 'url_citation') continue;
    const safeUrl = sanitizeHttpUrl(annotation.url);
    if (!safeUrl || sourceMap.has(safeUrl)) continue;
    sourceMap.set(safeUrl, {
      title: (annotation.title && String(annotation.title).trim()) || new URL(safeUrl).hostname,
      url: safeUrl,
    });
  }
}

function collectQueries(rawQueries, querySet) {
  if (!Array.isArray(rawQueries)) return;
  for (const q of rawQueries) {
    if (typeof q === 'string' && q.trim()) {
      querySet.add(q.trim());
    }
  }
}

export function extractFromInteraction(interaction) {
  const sourceMap = new Map();
  const querySet = new Set();
  const textParts = [];
  let hasSearchStep = false;

  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'google_search_call') {
      hasSearchStep = true;
      collectQueries(step.arguments?.queries, querySet);
    } else if (step?.type === 'google_search_result') {
      hasSearchStep = true;
    } else if (step?.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block?.type === 'text') {
          if (typeof block.text === 'string') {
            textParts.push(block.text);
          }
          collectSourcesFromAnnotations(block.annotations, sourceMap);
        }
      }
    }
  }

  const text =
    (typeof interaction?.output_text === 'string' && interaction.output_text) ||
    textParts.join('') ||
    'I could not generate a text response. Please try again.';

  const sources = [...sourceMap.values()];
  const queries = [...querySet];

  return {
    text,
    sources,
    queries,
    searched: Boolean(hasSearchStep || sources.length > 0 || queries.length > 0),
    usage: interaction?.usage ?? null,
  };
}

export function buildCreateParams({ messages, search, model, stream = false }) {
  const params = {
    model,
    input: buildInteractionSteps(messages),
    system_instruction: SYSTEM_INSTRUCTION,
    store: false,
    ...(stream ? { stream: true } : {}),
  };

  if (search) {
    params.tools = [{ type: 'google_search' }];
  }

  return params;
}

export async function runGeminiChat({ ai, messages, search, model, signal }) {
  const params = buildCreateParams({ messages, search, model, stream: false });
  const options = {
    maxRetries: 0,
    ...(signal ? { fetchOptions: { signal } } : {}),
  };
  const interaction = await ai.interactions.create(params, options);
  const extracted = extractFromInteraction(interaction);

  return {
    ...extracted,
    searched: Boolean(search && extracted.searched),
    model,
  };
}

export async function streamGeminiChat({ ai, messages, search, model, signal, onEvent }) {
  const params = buildCreateParams({ messages, search, model, stream: true });
  const options = {
    maxRetries: 0,
    ...(signal ? { fetchOptions: { signal } } : {}),
  };
  const stream = await ai.interactions.create(params, options);

  const sourceMap = new Map();
  const querySet = new Set();
  const textParts = [];
  let hasSearchStep = false;
  let usage = null;

  onEvent({ type: 'meta', model, search });

  for await (const event of stream) {
    if (signal?.aborted) break;

    if (event.event_type === 'error') {
      const errMsg = event.error?.message || 'Gemini stream returned an error.';
      const err = new Error(errMsg);
      err.status = 502;
      throw err;
    }

    if (event.event_type === 'step.start') {
      const step = event.step;
      if (step?.type === 'google_search_call') {
        hasSearchStep = true;
        const beforeCount = querySet.size;
        collectQueries(step.arguments?.queries, querySet);
        if (querySet.size > beforeCount) {
          onEvent({ type: 'search_queries', queries: [...querySet] });
        }
      } else if (step?.type === 'google_search_result') {
        hasSearchStep = true;
      } else if (step?.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block?.type === 'text') {
            if (typeof block.text === 'string' && block.text.length > 0) {
              textParts.push(block.text);
              onEvent({ type: 'delta', text: block.text });
            }
            const beforeSources = sourceMap.size;
            collectSourcesFromAnnotations(block.annotations, sourceMap);
            if (sourceMap.size > beforeSources) {
              onEvent({ type: 'sources', sources: [...sourceMap.values()] });
            }
          }
        }
      }
    } else if (event.event_type === 'step.delta') {
      const delta = event.delta;
      if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
        textParts.push(delta.text);
        onEvent({ type: 'delta', text: delta.text });
      } else if (delta?.type === 'text_annotation_delta') {
        const beforeSources = sourceMap.size;
        collectSourcesFromAnnotations(delta.annotations, sourceMap);
        if (sourceMap.size > beforeSources) {
          onEvent({ type: 'sources', sources: [...sourceMap.values()] });
        }
      } else if (delta?.type === 'google_search_call') {
        hasSearchStep = true;
        const beforeCount = querySet.size;
        collectQueries(delta.arguments?.queries, querySet);
        if (querySet.size > beforeCount) {
          onEvent({ type: 'search_queries', queries: [...querySet] });
        }
      } else if (delta?.type === 'google_search_result') {
        hasSearchStep = true;
      }
    } else if (event.event_type === 'interaction.completed') {
      usage = event.interaction?.usage ?? null;
    }
  }

  const finalText = textParts.join('') || 'I could not generate a text response. Please try again.';
  const sources = [...sourceMap.values()];
  const queries = [...querySet];

  const payload = {
    type: 'done',
    text: finalText,
    sources,
    queries,
    searched: Boolean(search && (hasSearchStep || sources.length > 0 || queries.length > 0)),
    model,
    usage,
  };

  onEvent(payload);
  return payload;
}
