import { describe, expect, it } from 'vitest';
import { ConnectorRequestError, type ConnectorClient } from '../connectors.js';
import { GeminiClient } from './client.js';

describe('GeminiClient', () => {
  it('retries temporary provider errors', async () => {
    let attempts = 0;
    const connector: ConnectorClient = {
      via: 'direct',
      async json() {
        attempts += 1;
        if (attempts === 1) throw new ConnectorRequestError('gemini', 503, 'generateContent');
        return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] };
      },
      async raw() {
        throw new Error('raw is not used in this test');
      },
    };
    const client = new GeminiClient(connector, 'gemini-test');

    await expect(
      client.generateJson({
        prompt: 'test',
        responseSchema: { type: 'OBJECT' },
      }),
    ).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
  });

  it('sends text-only Gemini requests without an inline file part', async () => {
    let requestBody: unknown;
    const connector: ConnectorClient = {
      via: 'direct',
      async json(_path, init) {
        requestBody = JSON.parse(String(init?.body)) as unknown;
        return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] };
      },
      async raw() {
        throw new Error('raw is not used in this test');
      },
    };
    const client = new GeminiClient(connector, 'gemini-test');

    await client.generateJson({ prompt: 'summarise this', responseSchema: { type: 'OBJECT' } });

    expect(JSON.stringify(requestBody)).not.toContain('inlineData');
    expect(JSON.stringify(requestBody)).toContain('summarise this');
  });

  it('keeps an inline file part for receipt extraction requests', async () => {
    let requestBody: unknown;
    const connector: ConnectorClient = {
      via: 'direct',
      async json(_path, init) {
        requestBody = JSON.parse(String(init?.body)) as unknown;
        return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] };
      },
      async raw() {
        throw new Error('raw is not used in this test');
      },
    };
    const client = new GeminiClient(connector, 'gemini-test');

    await client.generateJson({
      prompt: 'read this receipt',
      file: { mimeType: 'image/jpeg', data: 'ZmFrZQ==' },
      responseSchema: { type: 'OBJECT' },
    });

    expect(JSON.stringify(requestBody)).toContain('inlineData');
    expect(JSON.stringify(requestBody)).toContain('image/jpeg');
  });

  it('retries a free-tier 403 once', async () => {
    let attempts = 0;
    const connector: ConnectorClient = {
      via: 'direct',
      async json() {
        attempts += 1;
        if (attempts === 1) throw new ConnectorRequestError('gemini', 403, 'generateContent');
        return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] };
      },
      async raw() {
        throw new Error('raw is not used in this test');
      },
    };
    const client = new GeminiClient(connector, 'gemini-test');

    await expect(
      client.generateJson({
        prompt: 'test',
        responseSchema: { type: 'OBJECT' },
      }),
    ).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
  });

  it('does not retry a 403 more than once', async () => {
    let attempts = 0;
    const connector: ConnectorClient = {
      via: 'direct',
      async json() {
        attempts += 1;
        throw new ConnectorRequestError('gemini', 403, 'generateContent');
      },
      async raw() {
        throw new Error('raw is not used in this test');
      },
    };
    const client = new GeminiClient(connector, 'gemini-test');

    await expect(
      client.generateJson({
        prompt: 'test',
        responseSchema: { type: 'OBJECT' },
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(attempts).toBe(2);
  });
});
