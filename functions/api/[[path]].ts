const UPSTREAM_ORIGIN = 'https://raseedi-app-steel.vercel.app';

export async function onRequest(context: { request: Request }): Promise<Response> {
  const { request } = context;
  const incomingUrl = new URL(request.url);
  const upstreamUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, UPSTREAM_ORIGIN);

  if (upstreamUrl.origin !== UPSTREAM_ORIGIN) {
    return new Response('Invalid upstream target', { status: 400 });
  }

  const headers = new Headers(request.headers);
  headers.delete('host');

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  return fetch(upstreamUrl.toString(), {
    method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });
}
