import { NextRequest, NextResponse } from 'next/server';

function isSecureCookieRequest(req: NextRequest): boolean {
  const forwardedProto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (forwardedProto === 'https' || req.nextUrl.protocol === 'https:') {
    return true;
  }
  const host = (req.headers.get('host') || '').toLowerCase();
  const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  return process.env.NODE_ENV === 'production' && !isLocalHost;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: string; maxAge?: number };
    const token = typeof body?.token === 'string' ? body.token.trim() : '';

    if (!token || token === 'null' || token === 'undefined') {
      return NextResponse.json({ success: false, message: 'Valid token is required' }, { status: 400 });
    }

    const maxAge =
      typeof body.maxAge === 'number' && Number.isFinite(body.maxAge) && body.maxAge > 0
        ? Math.min(body.maxAge, 7 * 24 * 60 * 60)
        : 24 * 60 * 60;

    const secure = isSecureCookieRequest(req);
    const res = NextResponse.json({ success: true });
    res.cookies.set('token', token, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge,
    });
    return res;
  } catch {
    return NextResponse.json({ success: false, message: 'Failed to set session cookie' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const secure = isSecureCookieRequest(req);
  const res = NextResponse.json({ success: true });
  res.cookies.set('token', '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    expires: new Date(0),
    maxAge: 0,
  });
  return res;
}
