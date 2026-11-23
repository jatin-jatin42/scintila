import { NextRequest, NextResponse } from "next/server";

// Dynamic route handler that proxies all /api/v1/* requests to the FastAPI backend at runtime
export const dynamic = "force-dynamic";

const BACKEND_CANDIDATES = [
  process.env.INTERNAL_API_URL,
  process.env.BACKEND_URL,
  process.env.NEXT_PUBLIC_API_URL,
  "http://backend:8000",
  "http://127.0.0.1:8000",
].filter(Boolean) as string[];

async function handleProxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> | { path: string[] } }) {
  const resolvedParams = await Promise.resolve(params);
  const pathParts = resolvedParams?.path || [];
  const subPath = pathParts.join("/");
  const search = req.nextUrl.search || "";
  const endpoint = `/api/v1/${subPath}${search}`;

  const method = req.method;
  const isBodyAllowed = !["GET", "HEAD"].includes(method);

  let bodyBuffer: ArrayBuffer | undefined = undefined;
  if (isBodyAllowed) {
    try {
      bodyBuffer = await req.arrayBuffer();
    } catch (_) {
      // Body may be empty or already consumed
    }
  }

  // Filter and sanitize request headers
  const forwardedHeaders = new Headers();
  req.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (!["host", "connection", "content-length"].includes(lowerKey)) {
      forwardedHeaders.set(key, value);
    }
  });

  let lastError: Error | null = null;

  for (const base of BACKEND_CANDIDATES) {
    const targetUrl = `${base.replace(/\/+$/, "")}${endpoint}`;
    try {
      const response = await fetch(targetUrl, {
        method,
        headers: forwardedHeaders,
        body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
        // @ts-ignore
        duplex: "half",
        cache: "no-store",
      });

      // Stream response back to client (preserving multiple Set-Cookie headers)
      const responseHeaders = new Headers();
      response.headers.forEach((val, k) => {
        if (k.toLowerCase() !== "set-cookie") {
          responseHeaders.set(k, val);
        }
      });
      const setCookies = response.headers.getSetCookie?.() || [];
      for (const c of setCookies) {
        responseHeaders.append("Set-Cookie", c);
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (err: any) {
      lastError = err;
      // Try next candidate URL
    }
  }

  return NextResponse.json(
    {
      detail: `Failed to proxy request to backend: ${lastError?.message || "All candidates unreachable"}`,
      candidates: BACKEND_CANDIDATES,
      endpoint,
    },
    { status: 502 }
  );
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function PUT(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function OPTIONS(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}

export async function HEAD(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, context);
}
