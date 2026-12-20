import dns from 'node:dns';
import https from 'node:https';

dns.setDefaultResultOrder('ipv4first');

const DEFAULT_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function getTextIpv4(
  url: string,
  opts?: { timeoutMs?: number; headers?: Record<string, string> }
): Promise<{ status: number; body: string }> {
  const timeoutMs = opts?.timeoutMs ?? 9000;
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          'User-Agent': DEFAULT_UA,
          Accept: '*/*',
          ...opts?.headers,
        },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          getTextIpv4(nextUrl, opts).then(resolve, reject);
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 502,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`ETIMEDOUT: GET ${url} timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
  });
}

export function postJsonIpv4(
  url: string,
  payload: unknown,
  opts?: { timeoutMs?: number; headers?: Record<string, string> }
): Promise<{ status: number; body: string }> {
  const timeoutMs = opts?.timeoutMs ?? 10000;
  return new Promise((resolve, reject) => {
    const rawBody = JSON.stringify(payload);
    const req = https.request(
      url,
      {
        method: 'POST',
        family: 4,
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(rawBody),
          'User-Agent': DEFAULT_UA,
          Accept: 'application/json',
          ...opts?.headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 502,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`ETIMEDOUT: POST ${url} timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(rawBody);
    req.end();
  });
}
