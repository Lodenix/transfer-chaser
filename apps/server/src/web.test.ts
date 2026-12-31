import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { openDatabase } from './db/database.js';

describe('the built web app', () => {
  let server: Server;
  let baseUrl: string;
  let webDir: string;

  beforeAll(async () => {
    webDir = mkdtempSync(join(tmpdir(), 'chaser-web-'));
    mkdirSync(join(webDir, 'assets'));
    writeFileSync(join(webDir, 'index.html'), '<div id="root"></div>');
    writeFileSync(join(webDir, 'assets', 'index-abc123.js'), 'console.log(1)');

    const db = openDatabase(':memory:');
    await new Promise<void>((resolve, reject) => {
      server = createApp(db, () => new Date(), { webDir }).listen(0, '127.0.0.1', (error) =>
        error ? reject(error) : resolve(),
      );
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(webDir, { recursive: true, force: true });
  });

  it('sends the page at / and tells the browser to check it again', async () => {
    const response = await fetch(`${baseUrl}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toContain('id="root"');
  });

  it('sends the page for other paths too, so a reload works', async () => {
    const response = await fetch(`${baseUrl}/cases/case-1`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('id="root"');
  });

  it('caches the hashed files for good', async () => {
    const response = await fetch(`${baseUrl}/assets/index-abc123.js`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('immutable');
  });

  it('answers 404 for a missing asset, not the page', async () => {
    const response = await fetch(`${baseUrl}/assets/gone.js`);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('id="root"');
  });

  it('keeps unknown API paths as 404', async () => {
    const response = await fetch(`${baseUrl}/api/nothing-here`);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('id="root"');
  });

  it('still answers the API', async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    expect(await response.json()).toEqual({ status: 'ok' });
  });
});
