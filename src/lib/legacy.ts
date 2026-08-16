const LEGACY_ORIGIN = process.env.LEGACY_ORIGIN || "https://www.colourpix.co.za";

const NATIVE_PATHS = new Set<string>([]);

// Pages that are blocked (no account, cart, checkout, payments, ticketing)
const BLOCKED_PATHS = new Set<string>([
  "/register.php",
  "/login.php",
  "/account.php",
  "/cart.php",
  "/checkout.php",
  "/payment",
  "/orders",
  "/order_status.php",
  "/profile.php",
  "/my_account.php",
  "/tickets.php",
  "/ticket",
  "/support_ticket",
  "/wishlist.php",
  "/saved_items.php",
  "/invoice",
  "/receipt",
  "/refund",
  "/billing",
  "/shipping",
  "/forgot_password.php",
  "/reset_password",
  "/change_password.php",
  "/my_orders.php",
  "/order_history.php",
]);

export function isBlockedPath(pathname: string) {
  const normalizedPath = pathname.toLowerCase();
  for (const blocked of BLOCKED_PATHS) {
    if (normalizedPath === blocked || normalizedPath.startsWith(blocked.replace(".php", ""))) {
      return true;
    }
  }
  return false;
}

export function toPath(slug?: string[]) {
  if (!slug || slug.length === 0) {
    return "/";
  }
  return `/${slug.join("/")}`;
}

export function isNativePath(pathname: string) {
  return NATIVE_PATHS.has(pathname);
}

export function toQueryString(search: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (Array.isArray(value)) {
      for (const v of value) {
        params.append(key, v);
      }
      continue;
    }
    if (typeof value === "string") {
      params.set(key, value);
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function asLegacyUrl(pathname: string, search: Record<string, string | string[] | undefined>) {
  return `${LEGACY_ORIGIN}${pathname}${toQueryString(search)}`;
}

export async function fetchLegacyHtml(
  pathname: string,
  search: Record<string, string | string[] | undefined>,
  cookieHeader?: string,
) {
  const response = await fetch(asLegacyUrl(pathname, search), {
    cache: "no-store",
    headers: {
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      "user-agent": "Colourpix-Next-Migration/1.0",
    },
  });

  return response.text();
}

export function extractLegacyHeadAssets(html: string) {
  const match = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  if (!match) {
    return "";
  }

  const head = match[1];
  const assets = [
    ...head.matchAll(/<link[^>]+>/gi),
    ...head.matchAll(/<style[^>]*>[\s\S]*?<\/style>/gi),
  ].map((m) => m[0]);

  return assets.join("\n");
}

export function extractLegacyBody(html: string) {
  const match = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return match ? match[1] : html;
}

function rewriteHref(value: string) {
  if (value.startsWith("mailto:") || value.startsWith("tel:") || value.startsWith("#")) {
    return value;
  }

  try {
    const abs = new URL(value, LEGACY_ORIGIN);
    if (abs.origin !== LEGACY_ORIGIN) {
      return value;
    }

    return `${abs.pathname}${abs.search}${abs.hash}`;
  } catch {
    return value;
  }
}

function rewriteAction(value: string) {
  const href = rewriteHref(value);
  if (href.startsWith("http://") || href.startsWith("https://")) {
    return href;
  }
  return `/bridge${href.startsWith("/") ? "" : "/"}${href}`;
}

export function rewriteLegacyHtml(html: string) {
  let out = html;

  // Remove the Account, Support, Cart and search widgets while keeping the rest of the original header intact.
  out = out.replace(/\s*<!--\s*Shopping Cart\s*-->\s*<li\b[^>]*class="dropdown"[^>]*>[\s\S]*?<\/li>\s*/gi, "");
  out = out.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Support(?:"|')[^>]*>[\s\S]*?<\/ul>\s*<\/li>/gi, "");
  out = out.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Account(?:"|')[^>]*>[\s\S]*?<\/ul>\s*<\/li>/gi, "");
  out = out.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Cart(?:"|')[^>]*>[\s\S]*?<\/li>/gi, "");
  out = out.replace(/<li\b[^>]*menuItemName\s*=\s*(?:"|')Checkout(?:"|')[^>]*>[\s\S]*?<\/li>/gi, "");
  out = out.replace(/\s*<!--Search Box-->\s*<li>\s*<div\s+class=["']nav-search["'][\s\S]*?<\/div>\s*<\/li>\s*<!--Search Box-->\s*/gi, "");
  out = out.replace(/<a\b[^>]*href\s*=\s*(?:"|')(?:\/?(?:cart|checkout|account|login|register|wishlist|saved_items|orders|profile|my_account)(?:\.php)?(?:[?#][^"']*)?)(?:"|')[^>]*>\s*.*?<\/a>/gi, "");

  // Prevent pre-hydration DOM mutation from legacy scripts.
  out = out.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  out = out.replace(/<script[^>]*\/>/gi, "");

  out = out.replace(/\s(on[a-z]+)=\"[^\"]*\"/gi, "");

  out = out.replace(/href=\"([^\"]+)\"/gi, (_whole, href) => {
    return `href=\"${rewriteHref(href)}\"`;
  });

  out = out.replace(/action=\"([^\"]+)\"/gi, (_whole, action) => {
    return `action=\"${rewriteAction(action)}\"`;
  });

  out = out.replace(/src=\"\/(?!\/)([^\"]+)\"/gi, 'src=\"https://www.colourpix.co.za/$1\"');
  out = out.replace(/href=\"\/(?!\/)([^\"]+)\"/gi, 'href=\"/$1\"');

  return out;
}

export function parseLegacyHtml(html: string) {
  return {
    headAssets: rewriteLegacyHtml(extractLegacyHeadAssets(html)),
    body: rewriteLegacyHtml(extractLegacyBody(html)),
  };
}

export { LEGACY_ORIGIN };
