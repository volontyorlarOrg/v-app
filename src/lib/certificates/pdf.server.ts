import "server-only";

import { cookies, headers } from "next/headers";

import { visitorHeaders } from "@/lib/api/visitor";
import { apiBaseUrl, proxySecret } from "@/lib/auth/config";
import { LOCALE_COOKIE_NAME } from "@/lib/preferences";

const PDF_LOCALES = ["uz", "ru", "en"] as const;

const PDF_TIMEOUT_MS = 20_000;

const PASSED_STATUSES = new Set([401, 404, 410]);

export const CERTIFICATE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CERTIFICATE_CODE = /^[0-9A-Za-z-]{16,24}$/;

export function closedResponse(status: number): Response {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function pdfLocale(): Promise<(typeof PDF_LOCALES)[number]> {
  const stored = (await cookies()).get(LOCALE_COOKIE_NAME)?.value;
  return PDF_LOCALES.find((locale) => locale === stored) ?? "uz";
}

export async function certificatePdf(
  path: string,
  accessToken: string | null,
): Promise<Response> {
  const base = apiBaseUrl();
  if (!base) return closedResponse(503);
  const url = new URL(`${base}${path}`);
  url.searchParams.set("locale", await pdfLocale());

  let source: Response;
  try {
    source = await fetch(url, {
      headers: {
        ...visitorHeaders(proxySecret(), await headers()),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(PDF_TIMEOUT_MS),
    });
  } catch {
    return closedResponse(502);
  }
  if (!source.ok) {
    return closedResponse(PASSED_STATUSES.has(source.status) ? source.status : 502);
  }
  return new Response(await source.arrayBuffer(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        source.headers.get("Content-Disposition") ??
        'attachment; filename="certificate.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
