const QDRANT_ORIGIN = "https://qdrant-lan.heyklever.app";

function isAllowed(request, url) {
  if (request.headers.get("Origin")) return false;
  if (request.method === "POST" && /^\/collections\/[^/]+\/points\/search$/.test(url.pathname)) {
    return true;
  }
  if (request.method === "GET" && /^\/collections\/[^/]+$/.test(url.pathname)) {
    return true;
  }
  return false;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!isAllowed(request, url)) {
      return new Response("Not found", { status: 404 });
    }

    const target = new URL(url.pathname + url.search, QDRANT_ORIGIN);
    const headers = new Headers(request.headers);
    headers.delete("host");
    if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
      headers.set("CF-Access-Client-Id", env.CF_ACCESS_CLIENT_ID);
      headers.set("CF-Access-Client-Secret", env.CF_ACCESS_CLIENT_SECRET);
    }

    return fetch(target.toString(), {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : request.body,
    });
  },
};
