import { createHash } from 'node:crypto';
import { ApiProblem } from './errors';

// Supabase Storage through its REST API, with the service-role key (server only; browsers never hold it). One client
// per bucket: covers (public) and receipts (private, shown to staff through short-lived signed links).

/** Content-named paths: a new file gets a new address, so no cache shows an old one. */
export const contentHash = (file: Buffer) => createHash('sha256').update(file).digest('hex').slice(0, 16);

export interface Bucket {
  put(path: string, body: Buffer, contentType: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** A link that opens the file for `seconds`, for a private bucket. */
  signedUrl(path: string, seconds: number): Promise<string>;
}

export function supabaseBucket({
  url,
  serviceKey,
  bucket,
  cacheControl,
  fetchImpl = fetch,
}: {
  url: string;
  serviceKey: string;
  bucket: string;
  /** How long browsers and caches may keep a stored file. */
  cacheControl?: string;
  fetchImpl?: typeof fetch;
}): Bucket {
  const base = url.replace(/\/+$/, '');
  const auth = { authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  // Storage's answer can quote the request; only the status goes in the error (and the log).
  const check = (res: Response, what: string) => {
    if (!res.ok) throw new Error(`${what} failed: Storage answered ${res.status}`);
  };
  return {
    async put(path, body, contentType) {
      const res = await fetchImpl(`${base}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST',
        headers: {
          ...auth,
          'content-type': contentType,
          'x-upsert': 'true',
          ...(cacheControl ? { 'cache-control': cacheControl } : {}),
        },
        // A view of the same bytes (fetch's types don't take a Buffer), not a copy.
        body: new Uint8Array(body.buffer, body.byteOffset, body.byteLength),
        signal: AbortSignal.timeout(30_000),
      });
      check(res, `Upload to ${bucket}`);
    },
    async remove(path) {
      const res = await fetchImpl(`${base}/storage/v1/object/${bucket}/${path}`, {
        method: 'DELETE',
        headers: auth,
        signal: AbortSignal.timeout(30_000),
      });
      check(res, `Removal from ${bucket}`);
    },
    async signedUrl(path, seconds) {
      const res = await fetchImpl(`${base}/storage/v1/object/sign/${bucket}/${path}`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: seconds }),
        signal: AbortSignal.timeout(10_000),
      });
      check(res, `Signing a link in ${bucket}`);
      const { signedURL } = (await res.json()) as { signedURL: string };
      return `${base}/storage/v1${signedURL}`;
    },
  };
}

/** Customers' bank-transfer receipts, in the private `receipts` bucket. */
export type ReceiptStore = Pick<Bucket, 'put' | 'signedUrl'>;

export const supabaseReceiptStore = (opts: { url: string; serviceKey: string; fetchImpl?: typeof fetch }) =>
  supabaseBucket({ ...opts, bucket: 'receipts' });

/** Where storage isn't configured: receipts can't be taken or shown, and say so. */
export const unavailableReceiptStore: ReceiptStore = {
  async put() {
    throw new ApiProblem(503, 'RECEIPTS_UNAVAILABLE', 'Receipt upload isn’t set up on this server.');
  },
  async signedUrl() {
    throw new ApiProblem(503, 'RECEIPTS_UNAVAILABLE', 'Receipts can’t be shown: storage isn’t set up on this server.');
  },
};

/** A stored file's extension for its kind (read from its bytes): `jpg` for JPEG, else the kind itself. */
export const fileExtension = (kind: string) => (kind === 'jpeg' ? 'jpg' : kind);

/** Customers' print files (interior PDF and cover), in the private `print-files` bucket. */
export type PrintFileStore = Pick<Bucket, 'put' | 'signedUrl'>;

export const supabasePrintFileStore = (opts: { url: string; serviceKey: string; fetchImpl?: typeof fetch }) =>
  supabaseBucket({ ...opts, bucket: 'print-files' });

/** Where storage isn't configured: print files can't be taken or shown, and say so. */
export const unavailablePrintFileStore: PrintFileStore = {
  async put() {
    throw new ApiProblem(
      503,
      'PRINT_FILES_UNAVAILABLE',
      'File upload isn’t set up on this server. Send your files on WhatsApp.',
    );
  },
  async signedUrl() {
    throw new ApiProblem(503, 'PRINT_FILES_UNAVAILABLE', 'Files can’t be shown: storage isn’t set up on this server.');
  },
};
