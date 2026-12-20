import { NextResponse, type NextRequest } from 'next/server';
import { legacyModeRedirect } from '@/lib/routes';

/** Old deep links: /?mode=dokumen -> /teks, /?mode=teleprompter -> /teleprompter, /?mode=karaoke -> /karaoke. */
export function middleware(request: NextRequest) {
  const target = legacyModeRedirect(request.nextUrl.searchParams.get('mode'));
  if (!target) return NextResponse.next();
  // A fresh URL on purpose: the legacy query string is dropped.
  return NextResponse.redirect(new URL(target, request.url), 307);
}

export const config = { matcher: '/' };
