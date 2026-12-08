const WHISPER_UPSTREAM = "https://whisper-ws.heyklever.app";

function originAllowed(origin) {
  if (!origin) return false;
  let host = "";
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }
  if (host === "localhost" || host === "127.0.0.1") return true;
  if (host === "heyklever.app" || host === "www.heyklever.app" || host === "heyklever.vercel.app") {
    return true;
  }
  return host.endsWith(".vercel.app") && host.includes("heyklever");
}

export default {
  async fetch(request, env) {
    const upgrade = request.headers.get("Upgrade") || "";
    if (upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    return proxyWhisper(request, env);
  },
};

async function proxyWhisper(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (!originAllowed(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }
  if (!env.WHISPERLIVE_API_KEY) {
    return new Response("Whisper auth is not configured", { status: 500 });
  }

  const incoming = new URL(request.url);
  const upstream = new URL(WHISPER_UPSTREAM);
  upstream.pathname = incoming.pathname || "/";
  upstream.search = "";
  upstream.searchParams.set("token", env.WHISPERLIVE_API_KEY);

  const headers = new Headers(request.headers);
  headers.delete("host");

  return fetch(
    new Request(upstream.toString(), {
      method: request.method,
      headers,
      body: request.body,
    })
  );
}
