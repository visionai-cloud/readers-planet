// A stand-in for Supabase Storage in end-to-end runs: takes cover uploads the way Storage's REST API does (the server
// key as a bearer token) and keeps them in memory. Never used outside tests.
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import process from 'node:process';

const KEY = process.env.SERVICE_KEY;
const PORT = Number(process.env.PORT ?? 54_999);
const stored = new Map();

createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
  if (req.method === 'GET' && req.url === '/stored') return send(200, [...stored.keys()]);
  const match = /^\/storage\/v1\/object\/covers\/(.+)$/.exec(req.url ?? '');
  if (req.method !== 'POST' || !match) return send(404, { message: 'not found' });
  if (req.headers.authorization !== `Bearer ${KEY}`) return send(403, { message: 'invalid key' });
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    stored.set(match[1], { type: req.headers['content-type'], bytes: Buffer.concat(chunks).length });
    send(200, { Key: `covers/${match[1]}` });
  });
}).listen(PORT);
