import { redirect, notFound } from "next/navigation";
import { cookies } from "next/headers";
import {
  fetchLegacyHtml,
  isNativePath,
  parseLegacyHtml,
  toPath,
  toQueryString,
  isBlockedPath,
} from "@/lib/legacy";

type RouteProps = {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RouteMirror({ params, searchParams }: RouteProps) {
  const resolvedParams = await params;
  const resolvedSearch = await searchParams;
  const pathname = toPath(resolvedParams.slug);
  const qs = toQueryString(resolvedSearch);

  // Block restricted pages
  if (isBlockedPath(pathname)) {
    notFound();
  }

  if (pathname === "/") {
    redirect(`/bridge/index.php${qs}`);
  }

  if (pathname === "/bridge") {
    redirect(`/bridge/index.php${qs}`);
  }

  if (!isNativePath(pathname)) {
    redirect(`/bridge${pathname}${qs}`);
  }

  const cookieStore = await cookies();
  const legacyHtml = await fetchLegacyHtml(pathname, resolvedSearch, cookieStore.toString());
  const transformed = parseLegacyHtml(legacyHtml);

  return (
    <main className="legacy-body" aria-label="Colourpix native migration">
      <div
        className="legacy-head-assets"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: transformed.headAssets }}
      />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: transformed.body }} />
    </main>
  );
}
