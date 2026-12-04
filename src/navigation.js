const SUPPORTED_LANGUAGES = new Set(['es', 'en']);

export function applyPlatformSafeAreaClass(view) {
  const root = view?.document?.documentElement;
  if (!root?.classList) return false;

  const isAndroid = /android/i.test(view.navigator?.userAgent || '');
  root.classList.toggle('android-device', isAndroid);
  return isAndroid;
}

export function normalizeRoutePath(pathname) {
  if (typeof pathname !== 'string' || !pathname) return '/';

  const pathnameOnly = pathname.split(/[?#]/, 1)[0];
  const withLeadingSlash = pathnameOnly.startsWith('/') ? pathnameOnly : `/${pathnameOnly}`;
  const collapsed = withLeadingSlash.replace(/\/{2,}/g, '/');
  return collapsed.replace(/\/+$/, '') || '/';
}

export function routeForPath(pathname, routes) {
  const path = normalizeRoutePath(pathname);
  return routes.find((route) => '/' + route[0] === path) || null;
}

export function languageFromSearch(search, fallback = 'es') {
  const requested = new URLSearchParams(search || '').get('lang');
  if (SUPPORTED_LANGUAGES.has(requested)) return requested;
  return SUPPORTED_LANGUAGES.has(fallback) ? fallback : 'es';
}

export function buildRouteHref(pathname, search = '', language) {
  const params = new URLSearchParams(search || '');
  if (SUPPORTED_LANGUAGES.has(language)) params.set('lang', language);
  const query = params.toString();
  return `${normalizeRoutePath(pathname)}${query ? `?${query}` : ''}`;
}

export function buildNavigationUrl(pathname, currentHref, language) {
  const target = new URL(pathname || '/', currentHref);
  const url = new URL(currentHref);
  url.pathname = normalizeRoutePath(target.pathname);

  const params = new URLSearchParams(url.search);
  for (const [key, value] of target.searchParams) params.set(key, value);
  url.search = params.toString();
  url.hash = '';

  if (url.searchParams.has('lang') && SUPPORTED_LANGUAGES.has(language)) {
    url.searchParams.set('lang', language);
  }
  return url;
}

export function readRouteLocation(location, fallbackLanguage = 'es') {
  return {
    path: normalizeRoutePath(location?.pathname),
    language: languageFromSearch(location?.search, fallbackLanguage),
  };
}

export function pushRoute(view, pathname, language) {
  const url = buildNavigationUrl(pathname, view.location.href, language);
  view.history.pushState({}, '', url);
  resetScrollPosition(view);
  return normalizeRoutePath(url.pathname);
}

export function resetScrollPosition(view) {
  if (!view) return;

  try {
    view.scrollTo?.(0, 0);
  } catch {
    // Some DOM implementations expose scrollTo but do not implement it.
  }

  const document = view.document;
  if (document?.documentElement) document.documentElement.scrollTop = 0;
  if (document?.body) document.body.scrollTop = 0;
  if (document?.scrollingElement) document.scrollingElement.scrollTop = 0;
}

export function subscribeToPopState(view, { onPathChange, onLanguageChange, fallbackLanguage = () => 'es' }) {
  const history = view?.history;
  const previousScrollRestoration = history?.scrollRestoration;
  if (history && 'scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }

  const handlePopState = () => {
    const fallback = typeof fallbackLanguage === 'function' ? fallbackLanguage() : fallbackLanguage;
    const next = readRouteLocation(view.location, fallback);
    onPathChange(next.path);
    onLanguageChange(next.language);
    resetScrollPosition(view);
  };

  view.addEventListener('popstate', handlePopState);
  return () => {
    view.removeEventListener('popstate', handlePopState);
    if (history && 'scrollRestoration' in history) {
      history.scrollRestoration = previousScrollRestoration;
    }
  };
}
