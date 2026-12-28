import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { sampleCaseDetails } from './cases/sample-case-details.js';
import { sampleCases } from './cases/sample-cases.js';

describe('server', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server = createApp().listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve()));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('lists the sample cases', async () => {
    const response = await fetch(`${baseUrl}/api/cases`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: sampleCases });
  });

  it('shows one case in full', async () => {
    const response = await fetch(`${baseUrl}/api/cases/case-1`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(sampleCaseDetails[0]);
  });

  it('answers 404 for a case that does not exist', async () => {
    const response = await fetch(`${baseUrl}/api/cases/case-999`);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('answers GET /api/health with 200', async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('answers an unknown route with 404', async () => {
    const response = await fetch(`${baseUrl}/api/nothing-here`);

    expect(response.status).toBe(404);
  });
});
