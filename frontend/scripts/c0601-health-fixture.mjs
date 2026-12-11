import { createServer } from 'node:http';

const permitted = new Set(['success', 'empty', 'forbidden', 'missing', 'rate', 'error', 'slow', 'partial', 'created', 'accepted', 'range200', 'plain', 'untyped', 'oversized', 'chunked-oversized', 'multibyte-oversized', 'exact-limit', 'malformed', 'denied-stream', 'invalid-utf8-lead', 'invalid-utf8-overlong', 'invalid-utf8-truncated', 'invalid-utf8-surrogate', 'invalid-utf8-continuation', 'invalid-utf8-out-of-range', 'valid-utf8-split', 'valid-utf8-replacement', 'ambiguous-type', 'ambiguous-json-type', 'wrong-charset', 'valid-no-charset', 'valid-quoted-charset']);
let scenario = 'success';
let deniedStreamClosed = false;
const server = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }
  if (request.url === '/__test/health-scenario' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 2000) { response.writeHead(413); response.end(); return; }
    }
    let next;
    try { next = JSON.parse(body).scenario; } catch { next = null; }
    if (!permitted.has(next)) { response.writeHead(400); response.end(); return; }
    scenario = next;
    deniedStreamClosed = false;
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method === 'GET' && request.url === '/__test/health-stream-closed') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ closed: deniedStreamClosed }));
    return;
  }
  if (request.method !== 'GET' || request.url !== '/health') {
    response.writeHead(404); response.end(); return;
  }
  if (scenario === 'denied-stream') {
    response.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    response.flushHeaders();
    const timer = setInterval(() => response.write('x'.repeat(1024)), 20);
    response.on('close', () => { clearInterval(timer); deniedStreamClosed = true; });
    return;
  }
  // Deliberately send raw bytes; JSON.stringify would normalize these invalid sequences.
  const invalidUtf8 = {
    'invalid-utf8-lead': [0xff],
    'invalid-utf8-overlong': [0xc0, 0xaf],
    'invalid-utf8-truncated': [0xe2, 0x82],
    'invalid-utf8-surrogate': [0xed, 0xa0, 0x80],
    'invalid-utf8-continuation': [0x80],
    'invalid-utf8-out-of-range': [0xf4, 0x90, 0x80, 0x80]
  };
  if (Object.hasOwn(invalidUtf8, scenario) || scenario === 'valid-utf8-replacement' || scenario === 'valid-utf8-split') {
    const prefix = Buffer.from('{"status":"ok","extra":"');
    const suffix = Buffer.from('"}');
    if (scenario === 'valid-utf8-split') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.write(Buffer.concat([prefix, Buffer.from([0xe2])]));
      setTimeout(() => {
        if (!response.destroyed) response.end(Buffer.concat([Buffer.from([0x82, 0xac]), suffix]));
      }, 20);
      return;
    }
    const bytes = scenario === 'valid-utf8-replacement' ? [0xef, 0xbf, 0xbd] : invalidUtf8[scenario];
    const body = Buffer.concat([prefix, Buffer.from(bytes), suffix]);
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
    response.end(body);
    return;
  }
  if (['oversized', 'chunked-oversized', 'multibyte-oversized', 'exact-limit', 'malformed'].includes(scenario)) {
    const kind = scenario;
    const prefix = '{"status":"ok","extra":"';
    const suffix = '"}';
    const body = kind === 'exact-limit' ? prefix + 'x'.repeat(16 * 1024 - prefix.length - suffix.length) + suffix :
      kind === 'malformed' ? '{' :
      JSON.stringify({ status: 'ok', service: 'Solqaryn API', extra: kind === 'multibyte-oversized' ? '\u00e9'.repeat(10000) : 'x'.repeat(32768) });
    if (kind === 'chunked-oversized') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      response.write(body.slice(0, 10000));
      setTimeout(() => { if (!response.destroyed) response.end(body.slice(10000)); }, 20);
    } else {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
      response.end(body);
    }
    return;
  }
  const mediaTypes = {
    'ambiguous-type': 'application/json; charset=utf-8, text/plain',
    'ambiguous-json-type': 'application/json; charset=utf-8, application/json',
    'wrong-charset': 'application/json; charset=iso-8859-1',
    'valid-no-charset': 'application/json',
    'valid-quoted-charset': 'Application/JSON; Charset="UTF-8"'
  };
  if (Object.hasOwn(mediaTypes, scenario)) {
    response.writeHead(200, { 'Content-Type': mediaTypes[scenario] });
    response.end(JSON.stringify({ status: 'ok', service: 'Solqaryn API' }));
    return;
  }
  if (scenario === 'slow') await new Promise(resolve => setTimeout(resolve, 450));
  const status = { success: 200, empty: 204, forbidden: 403, missing: 404,
    rate: 429, error: 500, slow: 200, partial: 206, created: 201, accepted: 202,
    range200: 200, plain: 200, untyped: 200 }[scenario];
  const headers = {};
  if (scenario !== 'untyped') headers['Content-Type'] =
    scenario === 'plain' ? 'text/plain' : 'application/json; charset=utf-8';
  if (scenario === 'partial' || scenario === 'range200') headers['Content-Range'] = 'bytes 0-14/30';
  response.writeHead(status, headers);
  response.end(status === 204 ? '' : JSON.stringify(
    status >= 200 && status < 300 ? { status: 'ok', service: 'Solqaryn API' } : { message: 'fixture non-private' }
  ));
});
server.listen(5005, 'localhost', () => console.log('C0601 test-only localhost HTTP fixture on 5005'));
