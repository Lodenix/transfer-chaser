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
        mimeType: 'image/jpeg',
        data: 'ZmFrZQ==',
        responseSchema: { type: 'OBJECT' },
      }),
    ).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
  });
});
