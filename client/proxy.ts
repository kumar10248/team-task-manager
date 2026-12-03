import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export default function proxy(request: NextRequest) {
  void request;
  // Post-login routing (/admin vs /dashboard) is resolved per authenticated user role on /login and /signup
  return NextResponse.next();
}

export const config = {
  matcher: ['/login', '/signup'],
};
