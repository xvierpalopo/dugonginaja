export function getRuntimeOrigin(): string {
  if (
    typeof self !== 'undefined' &&
    typeof self.location !== 'undefined' &&
    self.location.origin &&
    self.location.origin !== 'null'
  ) {
    return self.location.origin;
  }
  return '';
}

export function resolveRuntimeUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin = getRuntimeOrigin();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return origin ? `${origin}${normalized}` : normalized;
}
