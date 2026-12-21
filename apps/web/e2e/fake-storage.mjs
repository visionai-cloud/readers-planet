// A stand-in for Supabase Storage and for Resend in end-to-end runs: takes uploads the way Storage's REST API does (the
// server key as a bearer token), signs links to private files, serves a signed file, and accepts email the way Resend's
// API does (GET /emails lists what was sent). Keeps everything in memory. Never used outside tests.
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import process from 'node:process';

const KEY = process.env.SERVICE_KEY;
const PORT = Number(process.env.PORT ?? 54_999);
const stored = new Map();
const emails = [];

createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const url = req.url ?? '';
  if (req.method === 'GET' && url === '/health') return send(200, { ok: true });
  if (req.method === 'GET' && url === '/stored') return send(200, [...stored.keys()]);
  if (req.method === 'GET' && url === '/emails') return send(200, emails);
  // A signed link (no key: the link itself is the permission).
  const signedFile = /^\/storage\/v1\/object\/sign\/([\w-]+)\/([^?]+)\?token=fake$/.exec(url);
  if (req.method === 'GET' && signedFile) {
    const file = stored.get(`${signedFile[1]}/${signedFile[2]}`);
    if (!file) return send(404, { message: 'not found' });
    res.writeHead(200, { 'content-type': file.type });
    return res.end(file.body);
  }
  if (req.headers.authorization !== `Bearer ${KEY}`) return send(403, { message: 'invalid key' });
  if (req.method === 'POST' && url === '/emails') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      emails.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      send(200, { id: String(emails.length) });
    });
    return;
  }
  const sign = /^\/storage\/v1\/object\/sign\/([\w-]+)\/(.+)$/.exec(url);
  if (req.method === 'POST' && sign) {
    return send(200, { signedURL: `/object/sign/${sign[1]}/${sign[2]}?token=fake` });
  }
  const object = /^\/storage\/v1\/object\/([\w-]+)\/(.+)$/.exec(url);
  if (!object) return send(404, { message: 'not found' });
  const [, bucket, path] = object;
  if (req.method === 'DELETE') {
    stored.delete(`${bucket}/${path}`);
    return send(200, {});
  }
  if (req.method !== 'POST') return send(404, { message: 'not found' });
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    stored.set(`${bucket}/${path}`, { type: req.headers['content-type'], body: Buffer.concat(chunks) });
    send(200, { Key: `${bucket}/${path}` });
  });
}).listen(PORT);
