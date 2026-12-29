import { describe, expect, it, vi } from 'vitest';
import { createConnectorClient } from '../connectors.js';
import { type AgentMailMessage, getMessage, messageText } from './agentmail.js';

const base: AgentMailMessage = {
  inbox_id: 'lodenix-chaser@agentmail.to',
  thread_id: 't',
  message_id: '<m@bank.example>',
  timestamp: '2026-12-29T09:00:00.000Z',
  from: 'bank@bank.example',
  to: ['lodenix-chaser@agentmail.to'],
};

describe('getMessage', () => {
  it('asks for the message with both IDs encoded, and checks the answer', async () => {
    const fetchMock = vi.fn(async () => Response.json({ ...base, subject: 'Hi', labels: [] }));
    const agentmail = createConnectorClient('agentmail', {
      env: { AGENTMAIL_API_KEY: 'k' },
      fetch: fetchMock,
    });

    const message = await getMessage(agentmail, base.inbox_id, base.message_id);

    expect(message.subject).toBe('Hi');
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://api.agentmail.to/v0/inboxes/lodenix-chaser%40agentmail.to/messages/%3Cm%40bank.example%3E',
    );
  });

  it('refuses an answer without the fields we need', async () => {
    const agentmail = createConnectorClient('agentmail', {
      env: { AGENTMAIL_API_KEY: 'k' },
      fetch: async () => Response.json({ message_id: 'x' }),
    });

    await expect(getMessage(agentmail, 'i', 'x')).rejects.toThrow();
  });
});

describe('messageText', () => {
  it('prefers the new part of the email over the quoted thread', () => {
    expect(messageText({ ...base, text: 'New\n> old', extracted_text: 'New' })).toBe('New');
  });

  it('falls back to the text, then to the HTML without tags', () => {
    expect(messageText({ ...base, text: ' Plain ' })).toBe('Plain');
    expect(
      messageText({
        ...base,
        html: '<style>p{}</style><p>Ref&nbsp;123</p><p>Thanks &amp; regards</p>',
      }),
    ).toBe('Ref 123\n Thanks & regards');
  });

  it('returns an empty string for an empty email', () => {
    expect(messageText(base)).toBe('');
  });
});
