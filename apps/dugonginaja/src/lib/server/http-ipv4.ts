import dns from 'node:dns';
import https from 'node:https';

dns.setDefaultResultOrder('ipv4first');

const DEFAULT_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MAX_REDIRECTS = 4;
const MAX_BODY_BYTES = 6 * 1024 * 1024;

export interface HttpResult {
  status: number;
  body: string;
}

export interface HttpOptions {
  timeoutMs?: number;
  headers?: Record<string, string>;
}

/** The calls every provider needs; tests replace it with canned answers. */
export interface HttpClient {
  getText: (url: string, opts?: HttpOptions) => Promise<HttpResult>;
  postJson: (url: string, payload: unknown, opts?: HttpOptions) => Promise<HttpResult>;
  postForm: (url: string, form: Record<string, string>, opts?: HttpOptions) => Promise<HttpResult>;
}

interface RequestSpec {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string | number>;
  body?: string;
}

/**
 * One HTTPS request that always settles by `deadline`. Node's own `timeout` option only measures
 * silence on the socket, so an upstream that drips bytes, or stalls half-way through the body, could
 * keep a route waiting far past its budget.
 */
function requestOnce(
  spec: RequestSpec,
  deadline: number,
  label: string
): Promise<HttpResult & { location?: string }> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reject(new Error(`ETIMEDOUT: ${label}`));
      return;
    }

    const req = https.request(spec.url, {
      method: spec.method,
      family: 4,
      headers: spec.headers,
    });
    const timer = setTimeout(() => fail(new Error(`ETIMEDOUT: ${label}`)), remaining);
    function fail(err: Error) {
      clearTimeout(timer);
      reject(err);
      req.destroy();
    }

    req.on('error', fail);
    req.on('response', (res) => {
      const status = res.statusCode ?? 502;
      const { location } = res.headers;
      if (status >= 300 && status < 400 && location) {
        clearTimeout(timer);
        res.resume();
        resolve({ status, body: '', location });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('error', fail);
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) fail(new Error(`EMSGSIZE: ${label}`));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        clearTimeout(timer);
        resolve({ status, body: Buffer.concat(chunks).toString('utf8') });
      });
    });
    req.end(spec.body);
  });
}

export async function getTextIpv4(url: string, opts?: HttpOptions): Promise<HttpResult> {
  const timeoutMs = opts?.timeoutMs ?? 9000;
  const deadline = Date.now() + timeoutMs;
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await requestOnce(
      {
        method: 'GET',
        url: current,
        headers: { 'User-Agent': DEFAULT_UA, Accept: '*/*', ...opts?.headers },
      },
      deadline,
      `GET ${url} timed out after ${timeoutMs}ms`
    );
    if (!res.location) return { status: res.status, body: res.body };
    current = new URL(res.location, current).toString();
  }
  throw new Error(`ELOOP: GET ${url} redirected too many times`);
}

async function postIpv4(url: string, contentType: string, body: string, opts?: HttpOptions): Promise<HttpResult> {
  const timeoutMs = opts?.timeoutMs ?? 10000;
  const res = await requestOnce(
    {
      method: 'POST',
      url,
      headers: {
        'Content-Type': contentType,
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
        ...opts?.headers,
      },
      body,
    },
    Date.now() + timeoutMs,
    `POST ${url} timed out after ${timeoutMs}ms`
  );
  return { status: res.status, body: res.body };
}

export const postJsonIpv4: HttpClient['postJson'] = (url, payload, opts) =>
  postIpv4(url, 'application/json', JSON.stringify(payload), opts);

export const postFormIpv4: HttpClient['postForm'] = (url, form, opts) =>
  postIpv4(url, 'application/x-www-form-urlencoded', new URLSearchParams(form).toString(), opts);

export const ipv4Http: HttpClient = { getText: getTextIpv4, postJson: postJsonIpv4, postForm: postFormIpv4 };

/** The provider answered, but with an error; `status` tells "busy" from "not for you". */
export class HttpStatusError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** Parsed JSON of a 2xx answer. Throws on any other status, on a timeout and on malformed JSON. */
export async function readJson<T>(pending: Promise<HttpResult>): Promise<T> {
  const { status, body } = await pending;
  if (status < 200 || status >= 300) throw new HttpStatusError(status);
  return JSON.parse(body) as T;
}
