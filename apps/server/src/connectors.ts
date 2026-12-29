// The only place that knows where outside services live and how to reach them.
//
// On the Sprite, each provider is reached through the Sprites connector gateway, which adds the key
// itself, so no key ever lives on the Sprite. Locally there is no gateway, so the key comes from .env.
// Nothing else in the code builds a provider URL: it asks this file for a client.

export type Provider = 'gemini' | 'agentmail' | 'box';

type ProviderSettings = {
  /** The provider's own API address, used locally. */
  directBaseUrl: string;
  /** The .env variable that holds the key locally. */
  keyVariable: string;
  /** How the key is sent when calling the provider directly. */
  keyHeader: (key: string) => Record<string, string>;
};

const PROVIDERS: Record<Provider, ProviderSettings> = {
  gemini: {
    directBaseUrl: 'https://generativelanguage.googleapis.com',
    keyVariable: 'GEMINI_API_KEY',
    keyHeader: (key) => ({ 'x-goog-api-key': key }),
  },
  agentmail: {
    directBaseUrl: 'https://api.agentmail.to',
    keyVariable: 'AGENTMAIL_API_KEY',
    keyHeader: (key) => ({ authorization: `Bearer ${key}` }),
  },
  box: {
    directBaseUrl: 'https://api.box.com',
    keyVariable: 'BOX_DEVELOPER_TOKEN',
    keyHeader: (key) => ({ authorization: `Bearer ${key}` }),
  },
};

/**
 * The .env variable that holds a provider's gateway address on the Sprite, for example
 * AGENTMAIL_GATEWAY_URL. Its value is the `gateway_base_url` that
 * `sprite-env connectors find agentmail` prints (see infra/sprite/README.md).
 */
export function gatewayVariable(provider: Provider): string {
  return `${provider.toUpperCase()}_GATEWAY_URL`;
}

export type ConnectorTarget = {
  provider: Provider;
  via: 'gateway' | 'direct';
  baseUrl: string;
  headers: Record<string, string>;
};

/** Thrown when neither a gateway address nor a local key is set. Never contains a key. */
export class ConnectorNotConfiguredError extends Error {
  constructor(provider: Provider) {
    super(
      `${provider} is not set up. On the Sprite, set ${gatewayVariable(provider)}. ` +
        `Locally, set ${PROVIDERS[provider].keyVariable} in .env.`,
    );
    this.name = 'ConnectorNotConfiguredError';
  }
}

/** Where to send a provider's requests. The gateway wins when both are set. */
export function resolveConnector(
  provider: Provider,
  env: Record<string, string | undefined> = process.env,
): ConnectorTarget {
  const settings = PROVIDERS[provider];

  const gateway = env[gatewayVariable(provider)]?.trim();
  if (gateway) {
    // The gateway knows which Sprite is calling, so no key and no Authorization header.
    return { provider, via: 'gateway', baseUrl: gateway, headers: {} };
  }

  const key = env[settings.keyVariable]?.trim();
  if (key) {
    return {
      provider,
      via: 'direct',
      baseUrl: settings.directBaseUrl,
      headers: settings.keyHeader(key),
    };
  }

  throw new ConnectorNotConfiguredError(provider);
}

/** Joins a base address and a path with exactly one slash between them. */
export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

/** A provider answered with an error. Holds the status, never the key or the request headers. */
export class ConnectorRequestError extends Error {
  constructor(
    readonly provider: Provider,
    readonly status: number,
    readonly path: string,
  ) {
    super(`${provider} answered ${status} for ${path}`);
    this.name = 'ConnectorRequestError';
  }
}

export type ConnectorClient = {
  readonly via: 'gateway' | 'direct';
  /** Sends a request and returns the parsed JSON body. Throws ConnectorRequestError on a non-2xx. */
  json(path: string, init?: RequestInit): Promise<unknown>;
  /** Sends a request and returns the raw response, for file downloads and uploads. */
  raw(path: string, init?: RequestInit): Promise<Response>;
};

export function createConnectorClient(
  provider: Provider,
  options: { env?: Record<string, string | undefined>; fetch?: typeof fetch } = {},
): ConnectorClient {
  const target = resolveConnector(provider, options.env);
  const send = options.fetch ?? fetch;

  async function raw(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    for (const [name, value] of Object.entries(target.headers)) headers.set(name, value);
    return send(joinUrl(target.baseUrl, path), { ...init, headers });
  }

  return {
    via: target.via,
    raw,
    async json(path, init) {
      const response = await raw(path, init);
      if (!response.ok) throw new ConnectorRequestError(provider, response.status, path);
      return response.json();
    },
  };
}
