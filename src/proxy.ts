import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/db/auth/cookies';

const PUBLIC_PATHS = new Set(['/login', '/setup', '/convite']);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/api/')) return true;
  if (pathname.startsWith('/_next/') || pathname === '/favicon.ico') return true;
  return false;
}

/**
 * Proteção de rotas Next.js 16 (Proxy):
 * Quando PostgreSQL está configurado (DATABASE_URL), redireciona acessos sem cookie
 * de sessão para /login antes de entregar páginas protegidas.
 * Em modo localStorage (sem DATABASE_URL), preserva o acesso local normalmente.
 * Obs.: validação criptográfica, expiração e RBAC ocorrem sempre nos Route Handlers.
 */
export function proxy(request: NextRequest) {
  const isDbMode = Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  if (!isDbMode) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    const target = `${pathname}${search}`;
    if (target && target !== '/') {
      loginUrl.searchParams.set('next', target);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
