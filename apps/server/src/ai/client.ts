import {
  ConnectorRequestError,
  createConnectorClient,
  type ConnectorClient,
} from '../connectors.js';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export type GeminiInput = {
  prompt: string;
  mimeType: string;
  data: string;
  responseSchema: Record<string, unknown>;
};

export interface GeminiJsonClient {
  generateJson(input: GeminiInput): Promise<unknown>;
}

type GenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
};

export class GeminiClient implements GeminiJsonClient {
  private readonly model: string;

  constructor(
    private readonly connector: ConnectorClient = createConnectorClient('gemini'),
    model = process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
  ) {
    this.model = model;
  }

  async generateJson(input: GeminiInput): Promise<unknown> {
    const path = `/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    let response: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        response = await this.connector.json(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: input.prompt },
                  { inlineData: { mimeType: input.mimeType, data: input.data } },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: input.responseSchema,
            },
          }),
        });
        break;
      } catch (error: unknown) {
        const retryable =
          error instanceof ConnectorRequestError &&
          [429, 500, 502, 503, 504].includes(error.status);
        const retryForbiddenOnce =
          error instanceof ConnectorRequestError && error.status === 403 && attempt === 0;
        if ((!retryable && !retryForbiddenOnce) || attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }

    const parsedResponse = response as GenerateContentResponse | undefined;
    const text = parsedResponse?.candidates?.[0]?.content?.parts?.find((part) => part.text)?.text;
    if (typeof text !== 'string') throw new Error('Gemini returned no structured response.');

    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error('Gemini returned invalid JSON.');
    }
  }
}
