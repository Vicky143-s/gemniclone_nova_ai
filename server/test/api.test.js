import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { DEFAULT_MODEL, resolveModel } from '../src/config.js';
import { buildCreateParams, extractFromInteraction } from '../src/gemini.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

test('resolveModel falls back from deprecated models to gemini-4-hydrogen', () => {
  assert.equal(resolveModel(undefined, 'gemini-2.5-flash'), DEFAULT_MODEL);
  assert.equal(resolveModel(undefined, 'gemini-2.0-flash'), DEFAULT_MODEL);
  assert.equal(resolveModel(undefined, 'gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(resolveModel('gemini-4-neon', 'gemini-3.5-flash-lite'), 'gemini-4-neon');
  assert.equal(resolveModel('not-a-real-model', 'gemini-4-hydrogen'), null);
});

test('buildCreateParams omits search tool when disabled and includes google_search when enabled', () => {
  const withoutSearch = buildCreateParams({
    messages: [{ role: 'user', text: 'Hello' }],
    search: false,
    model: 'gemini-4-hydrogen',
  });
  assert.equal(withoutSearch.tools, undefined);
  assert.equal(withoutSearch.store, false);
  assert.equal(withoutSearch.input[0].type, 'user_input');

  const withSearch = buildCreateParams({
    messages: [{ role: 'user', text: 'Latest news?' }],
    search: true,
    model: 'gemini-4-hydrogen',
  });
  assert.deepEqual(withSearch.tools, [{ type: 'google_search' }]);
});

test('extractFromInteraction extracts text, deduplicated valid citations, and search queries', () => {
  const extracted = extractFromInteraction({
    steps: [
      {
        type: 'google_search_call',
        arguments: { queries: ['euro 2024 winner', 'euro 2024 winner'] },
      },
      {
        type: 'google_search_result',
        result: [{ search_suggestions: '<div>test</div>' }],
      },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: 'Spain won Euro 2024.',
            annotations: [
              {
                type: 'url_citation',
                title: 'UEFA',
                url: 'https://www.uefa.com/euro2024/',
                start_index: 0,
                end_index: 20,
              },
              {
                type: 'url_citation',
                title: 'UEFA Duplicate',
                url: 'https://www.uefa.com/euro2024/',
                start_index: 0,
                end_index: 20,
              },
              {
                type: 'url_citation',
                title: 'Unsafe',
                url: 'javascript:alert(1)',
                start_index: 0,
                end_index: 5,
              },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(extracted.text, 'Spain won Euro 2024.');
  assert.deepEqual(extracted.queries, ['euro 2024 winner']);
  assert.deepEqual(extracted.sources, [
    { title: 'UEFA', url: 'https://www.uefa.com/euro2024/' },
  ]);
  assert.equal(extracted.searched, true);
});

test('GET /api/health reports configured status and models', async () => {
  const unconfigured = createApp({ apiKey: '' });
  const srv1 = await startTestServer(unconfigured);
  try {
    const res = await fetch(`${srv1.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.configured, false);
    assert.ok(Array.isArray(data.models) && data.models.length >= 4);
  } finally {
    await srv1.close();
  }
});

test('POST /api/chat returns 503 when GEMINI_API_KEY is missing', async () => {
  const app = createApp({ apiKey: '' });
  const srv = await startTestServer(app);
  try {
    const res = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', text: 'Hi' }], search: false }),
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.match(body.error, /GEMINI_API_KEY/);
  } finally {
    await srv.close();
  }
});

test('POST /api/chat rejects invalid input, invalid MIME, and oversized images', async () => {
  const app = createApp({ apiKey: 'test-key' });
  const srv = await startTestServer(app);
  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    });
    assert.equal(emptyRes.status, 400);

    const badMimeRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            text: 'Check this',
            image: { mimeType: 'image/svg+xml', data: 'PHN2Zz4=' },
          },
        ],
      }),
    });
    assert.equal(badMimeRes.status, 400);

    // > 5MB decoded (~7.1M base64 characters)
    const oversizedBase64 = 'A'.repeat(7_200_000);
    const oversizedRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            text: 'Too big',
            image: { mimeType: 'image/png', data: oversizedBase64 },
          },
        ],
      }),
    });
    assert.equal(oversizedRes.status, 400);

    const badModelRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', text: 'Hello' }],
        model: 'gemini-2.5-flash',
      }),
    });
    assert.equal(badModelRes.status, 400);
  } finally {
    await srv.close();
  }
});

test('POST /api/chat and /api/chat/stream forward Interactions params and stream SSE events', async () => {
  const recordedCalls = [];
  const fakeAi = {
    interactions: {
      async create(params) {
        recordedCalls.push(params);
        if (params.stream) {
          async function* mockStream() {
            yield { event_type: 'interaction.created', interaction: { id: 'int_1' } };
            yield {
              event_type: 'step.start',
              index: 0,
              step: {
                type: 'google_search_call',
                id: 'sc_1',
                arguments: { queries: ['nova ai test query'] },
              },
            };
            yield {
              event_type: 'step.start',
              index: 1,
              step: { type: 'model_output' },
            };
            yield {
              event_type: 'step.delta',
              index: 1,
              delta: { type: 'text', text: 'Hello ' },
            };
            yield {
              event_type: 'step.delta',
              index: 1,
              delta: { type: 'text', text: 'world!' },
            };
            yield {
              event_type: 'step.delta',
              index: 1,
              delta: {
                type: 'text_annotation_delta',
                annotations: [
                  {
                    type: 'url_citation',
                    title: 'Example Docs',
                    url: 'https://example.com/docs',
                    start_index: 0,
                    end_index: 12,
                  },
                ],
              },
            };
            yield {
              event_type: 'interaction.completed',
              interaction: { id: 'int_1', status: 'completed', usage: { total_tokens: 42 } },
            };
          }
          return mockStream();
        }
        return {
          output_text: 'Mock non-stream reply',
          steps: [
            {
              type: 'model_output',
              content: [{ type: 'text', text: 'Mock non-stream reply' }],
            },
          ],
        };
      },
    },
  };

  const app = createApp({
    apiKey: 'fake-key',
    aiFactory: () => fakeAi,
  });
  const srv = await startTestServer(app);
  try {
    // 1. Unary chat with image and search disabled
    const unaryRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            text: 'Describe image',
            image: { mimeType: 'image/png', data: 'iVBORw0KGgo=' },
          },
        ],
        search: false,
      }),
    });
    assert.equal(unaryRes.status, 200);
    const unaryJson = await unaryRes.json();
    assert.equal(unaryJson.text, 'Mock non-stream reply');
    assert.equal(unaryJson.searched, false);
    assert.equal(recordedCalls[0].tools, undefined);
    assert.equal(recordedCalls[0].input[0].content[1].type, 'image');
    assert.equal(recordedCalls[0].input[0].content[1].mime_type, 'image/png');

    // 2. Streaming chat with search enabled
    const streamRes = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', text: 'Search something' }],
        search: true,
        model: 'gemini-4-hydrogen',
      }),
    });
    assert.equal(streamRes.status, 200);
    const rawSse = await streamRes.text();
    const events = rawSse
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)));

    const doneEvent = events.find((e) => e.type === 'done');
    assert.ok(doneEvent);
    assert.equal(doneEvent.text, 'Hello world!');
    assert.equal(doneEvent.searched, true);
    assert.deepEqual(doneEvent.queries, ['nova ai test query']);
    assert.deepEqual(doneEvent.sources, [
      { title: 'Example Docs', url: 'https://example.com/docs' },
    ]);
    assert.deepEqual(recordedCalls[1].tools, [{ type: 'google_search' }]);
  } finally {
    await srv.close();
  }
});
