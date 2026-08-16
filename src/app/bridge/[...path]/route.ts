import { NextRequest, NextResponse } from "next/server";
import { LEGACY_ORIGIN, isBlockedPath } from "@/lib/legacy";

export const dynamic = "force-dynamic";

const STATIC_PREFIXES = [
  "assets/",
  "templates/",
  "error_docs/",
  "img/",
  "css/",
  "js/",
  "includes/",
  "modules/",
  "resources/",
  "downloads/",
  "attachments/",
  "blog_img/",
  "vendor/",
  "lang/",
  "oauth/",
  "status/",
];

const STATIC_EXTENSIONS = [
  ".css",
  ".js",
  ".map",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".pdf",
  ".zip",
  ".txt",
  ".xml",
  ".json",
];

function shouldBridgeAsset(path: string) {
  const clean = path.toLowerCase();
  if (STATIC_PREFIXES.some((prefix) => clean.startsWith(prefix))) {
    return true;
  }
  return STATIC_EXTENSIONS.some((ext) => clean.endsWith(ext));
}

function normalizeBridgePath(path: string) {
  return path.replace(/^\/+/, "").replace(/^bridge\//i, "");
}

type BridgeMode = "conservative" | "aggressive";

function getBridgeMode(pathSegments: string[]) {
  const path = `/${normalizeBridgePath(pathSegments.join("/"))}`.toLowerCase();
  const conservativePrefixes = [
    "/clientarea",
    "/cart",
    "/dologin",
    "/login",
    "/logout",
    "/register",
    "/submitticket",
    "/supporttickets",
    "/viewinvoice",
    "/viewticket",
    "/creditcard",
    "/upgrade",
  ];

  if (conservativePrefixes.some((prefix) => path.startsWith(prefix))) {
    return "conservative";
  }

  return "aggressive";
}

function rewriteHtmlUrls(html: string) {
  return html.replace(/(src|href|action)=\"([^\"]+)\"/gi, (_whole, attr, rawUrl: string) => {
    if (
      rawUrl.startsWith("mailto:") ||
      rawUrl.startsWith("tel:") ||
      rawUrl.startsWith("javascript:") ||
      rawUrl.startsWith("//") ||
      rawUrl.startsWith("#")
    ) {
      return `${attr}=\"${rawUrl}\"`;
    }

    if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
      try {
        const abs = new URL(rawUrl);
        if (abs.origin === LEGACY_ORIGIN) {
          const local = `${abs.pathname}${abs.search}${abs.hash}`;
          return `${attr}=\"${local}\"`;
        }
      } catch {
        return `${attr}=\"${rawUrl}\"`;
      }
      return `${attr}=\"${rawUrl}\"`;
    }

    if (rawUrl.startsWith("/bridge/bridge")) {
      return `${attr}=\"${rawUrl.replace("/bridge/bridge", "/bridge")}\"`;
    }

    if (!rawUrl.startsWith("/")) {
      return `${attr}=\"${rawUrl}\"`;
    }

    const clean = rawUrl.slice(1);
    if (shouldBridgeAsset(clean)) {
      return `${attr}=\"/bridge/${clean}\"`;
    }

    return `${attr}=\"${rawUrl}\"`;
  });
}

function stripNoisyThirdPartyScripts(html: string, mode: BridgeMode) {
  if (mode === "conservative") {
    return html;
  }

  // Remove only tracker/chat script blocks; never rewrite script contents in-place.
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (scriptTag) => {
    const srcMatch = scriptTag.match(/\bsrc\s*=\s*(["'])(.*?)\1/i);
    const rawSrc = (srcMatch?.[2] || "").toLowerCase();
    const inlineContent = (scriptTag.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)?.[1] || "").toLowerCase();

    const isTrackerSrc =
      rawSrc.includes("embed.tawk.to") ||
      rawSrc.includes("google-analytics.com/ga.js") ||
      rawSrc.includes("//www.google-analytics.com/ga.js");

    const isTrackerInline =
      (inlineContent.includes("tawk_api") && inlineContent.includes("embed.tawk.to")) ||
      (inlineContent.includes("_gaq") && inlineContent.includes("google-analytics.com/ga.js"));

    return isTrackerSrc || isTrackerInline ? "" : scriptTag;
  });
}

function injectCompatibilityScripts(html: string, mode: BridgeMode) {
  const hasJQuery = /jquery(?:\.min)?\.js/i.test(html);
  const hasBootstrap = /bootstrap(?:\.min)?\.js/i.test(html);
  const hasCompat = /\/compat\/legacy-compat\.js/i.test(html);
  const hasCompatUi = /\/compat\/legacy-ui\.js/i.test(html);

  const bootstrapScript =
    '<script src="https://cdn.jsdelivr.net/npm/bootstrap@3.4.1/dist/js/bootstrap.min.js"></script>';
  const compatScript = '<script src="/compat/legacy-compat.js"></script>';
  const compatUiScript = '<script src="/compat/legacy-ui.js"></script>';
  const insert = `${!hasBootstrap && hasJQuery ? bootstrapScript : ""}${!hasCompat ? compatScript : ""}${mode === "aggressive" && !hasCompatUi ? compatUiScript : ""}`;
  if (!insert) {
    return html;
  }

  const beforeMain = /(<script[^>]+templates\/webhoster2\/assets\/js\/main\.js[^>]*><\/script>)/i;
  if (beforeMain.test(html)) {
    return html.replace(beforeMain, `${insert}$1`);
  }

  return html.replace(/<\/body>/i, `${insert}</body>`);
}

function getTargetUrl(req: NextRequest, path: string[]) {
  const normalizedPath = normalizeBridgePath(path.join("/"));
  const suffix = normalizedPath ? `/${normalizedPath}` : "/";
  const url = new URL(`${LEGACY_ORIGIN}${suffix}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.append(key, value);
  });
  return url;
}

async function proxy(req: NextRequest, path: string[]) {
  const normalizedPath = normalizeBridgePath(path.join("/"));
  const fullPath = normalizedPath ? `/${normalizedPath}` : "/";
  
  // Block restricted pages
  if (isBlockedPath(fullPath)) {
    return new NextResponse("Not Found", { status: 404 });
  }
  
  const mode = getBridgeMode(path);
  const target = getTargetUrl(req, path);

  const requestHeaders = new Headers();
  req.headers.forEach((value, key) => {
    const lowered = key.toLowerCase();
    if (
      lowered === "host" ||
      lowered === "content-length" ||
      lowered === "accept-encoding" ||
      lowered === "connection"
    ) {
      return;
    }
    requestHeaders.set(key, value);
  });

  const init: RequestInit = {
    method: req.method,
    headers: requestHeaders,
    redirect: "manual",
    body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
  };

  const upstream = await fetch(target, init);
  const responseHeaders = new Headers();

  upstream.headers.forEach((value, key) => {
    const lowered = key.toLowerCase();
    if (
      lowered === "content-encoding" ||
      lowered === "content-length" ||
      lowered === "transfer-encoding" ||
      lowered === "connection"
    ) {
      return;
    }

    if (key.toLowerCase() === "location") {
      try {
        const abs = new URL(value, LEGACY_ORIGIN);
        if (abs.origin === LEGACY_ORIGIN) {
          responseHeaders.set("location", `${abs.pathname}${abs.search}${abs.hash}`);
          return;
        }
      } catch {
        // Keep original value if parsing fails.
      }
    }
    responseHeaders.append(key, value);
  });

  const contentType = upstream.headers.get("content-type") || "";
  let body: BodyInit;

  if (contentType.toLowerCase().includes("text/html")) {
    let html = await upstream.text();

    // Remove the Account, Support, Cart and Search Box UI from the legacy header while leaving the original nav intact.
    html = html.replace(/\s*<!--\s*Shopping Cart\s*-->\s*<li\b[^>]*class="dropdown"[^>]*>[\s\S]*?<\/li>\s*/gi, "");
    html = html.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Support(?:"|')[^>]*>[\s\S]*?<\/ul>\s*<\/li>/gi, "");
    html = html.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Account(?:"|')[^>]*>[\s\S]*?<\/ul>\s*<\/li>/gi, "");
    html = html.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Cart(?:"|')[^>]*>[\s\S]*?<\/li>/gi, "");
    html = html.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Checkout(?:"|')[^>]*>[\s\S]*?<\/li>/gi, "");
    html = html.replace(/\s*<!--Search Box-->\s*<li>\s*<div\s+class=["']nav-search["'][\s\S]*?<\/div>\s*<\/li>\s*<!--Search Box-->\s*/gi, "");
    html = html.replace(/<a\b[^>]*href\s*=\s*(?:"|')(?:\/?(?:cart|checkout|account|login|register|wishlist|saved_items|orders|profile|my_account)(?:\.php)?(?:[?#][^"']*)?)(?:"|')[^>]*>\s*.*?<\/a>/gi, "");

    body = injectCompatibilityScripts(stripNoisyThirdPartyScripts(rewriteHtmlUrls(html), mode), mode);
    
    // Replace the header logo after all URL rewrites so it stays at /Logo%20simple.png
    body = body.replace(/src=(?:"|')(?:\/bridge\/)?(?:templates\/webhoster2\/assets\/images\/colourpix-logo\.png|\/templates\/webhoster2\/assets\/images\/colourpix-logo\.png)(?:"|')/gi, 'src="/Logo%20simple.png"');
    // Replace the carousel/slider logo with Logo main.png
    body = body.replace(/src=(?:"|')(?:\/bridge\/)?templates\/webhoster2\/assets\/images\/slider\/colourpix-slider-logo\.png(?:"|')/gi, 'src="/Logo%20main.png"');
    // Inject CSS to size and align logos
    body = body.replace(/<\/head>/i, `<style>
      .navbar-brand img[src*="Logo%20simple.png"] { transform: scale(0.56) !important; display: inline-block !important; vertical-align: middle !important; position: relative !important; top: -49px !important; }
      img[src*="Logo%20main.png"] { transform: scale(0.328) translateY(-120%) !important; }
    </style></head>`);
  } else {
    body = await upstream.arrayBuffer();
  }

  return new NextResponse(body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const params = await context.params;
  return proxy(req, params.path ?? []);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const params = await context.params;
  return proxy(req, params.path ?? []);
}

export async function PUT(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const params = await context.params;
  return proxy(req, params.path ?? []);
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const params = await context.params;
  return proxy(req, params.path ?? []);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const params = await context.params;
  return proxy(req, params.path ?? []);
}
