import { describe, expect, it, vi } from 'vitest';
import {
  ConnectorNotConfiguredError,
  ConnectorRequestError,
  createConnectorClient,
  joinUrl,
  resolveConnector,
} from './connectors.js';

const GATEWAY = 'http://sprite.internal/v1/gateway/agentmail/conn_123';

describe('resolveConnector', () => {
  it('uses the gateway on the Sprite, with no key and no Authorization header', () => {
    const target = resolveConnector('agentmail', {
      AGENTMAIL_GATEWAY_URL: GATEWAY,
      AGENTMAIL_API_KEY: 'local-key',
    });

    expect(target).toEqual({
      provider: 'agentmail',
      via: 'gateway',
      baseUrl: GATEWAY,
      headers: {},
    });
  });

  it('uses the .env key locally', () => {
    expect(resolveConnector('agentmail', { AGENTMAIL_API_KEY: 'local-key' })).toEqual({
      provider: 'agentmail',
      via: 'direct',
      baseUrl: 'https://api.agentmail.to',
      headers: { authorization: 'Bearer local-key' },
    });
    expect(resolveConnector('gemini', { GEMINI_API_KEY: 'g-key' }).headers).toEqual({
      'x-goog-api-key': 'g-key',
    });
    expect(resolveConnector('box', { BOX_DEVELOPER_TOKEN: 'b-token' }).baseUrl).toBe(
      'https://api.box.com',
    );
  });

  it('treats blank values as missing', () => {
    expect(() =>
      resolveConnector('box', { BOX_GATEWAY_URL: ' ', BOX_DEVELOPER_TOKEN: '' }),
    ).toThrow(ConnectorNotConfiguredError);
  });

  it('says which variables to set when nothing is configured', () => {
    expect(() => resolveConnector('gemini', {})).toThrow(
      'On the Sprite, set GEMINI_GATEWAY_URL. Locally, set GEMINI_API_KEY in .env.',
    );
  });
});

describe('joinUrl', () => {
  it('puts exactly one slash between the parts', () => {
    expect(joinUrl(`${GATEWAY}/`, '/v0/inboxes')).toBe(`${GATEWAY}/v0/inboxes`);
    expect(joinUrl(GATEWAY, 'v0/inboxes')).toBe(`${GATEWAY}/v0/inboxes`);
  });
});

describe('createConnectorClient', () => {
  it('adds the key header locally and returns the JSON body', async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    const client = createConnectorClient('agentmail', {
      env: { AGENTMAIL_API_KEY: 'local-key' },
      fetch: fetchMock,
    });

    await expect(
      client.json('/v0/inboxes', { headers: { accept: 'application/json' } }),
    ).resolves.toEqual({
      ok: true,
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe('https://api.agentmail.to/v0/inboxes');
    expect(headers.get('authorization')).toBe('Bearer local-key');
    expect(headers.get('accept')).toBe('application/json');
  });

  it('sends no Authorization header through the gateway', async () => {
    const fetchMock = vi.fn(async () => Response.json({}));
    const client = createConnectorClient('agentmail', {
      env: { AGENTMAIL_GATEWAY_URL: GATEWAY },
      fetch: fetchMock,
    });

    await client.json('v0/inboxes');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(client.via).toBe('gateway');
    expect(url).toBe(`${GATEWAY}/v0/inboxes`);
    expect(new Headers(init.headers).has('authorization')).toBe(false);
  });

  it('throws an error with the status and without the key', async () => {
    const client = createConnectorClient('box', {
      env: { BOX_DEVELOPER_TOKEN: 'secret-token' },
      fetch: async () => new Response('nope', { status: 403 }),
    });

    const error = await client.json('/2.0/folders/0').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConnectorRequestError);
    expect((error as ConnectorRequestError).status).toBe(403);
    expect(String(error)).not.toContain('secret-token');
  });
});
