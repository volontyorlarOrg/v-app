import { ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { CertificateThumb } from "@/components/certificates/certificate-thumb";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { CertificateSummary, PublicCertificateSummary } from "@/lib/api/schemas";

function day(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

export function CertificateList({
  items,
  hrefs,
}: {
  items: readonly (CertificateSummary | PublicCertificateSummary)[];
  hrefs: Readonly<Record<string, string>>;
}) {
  const t = useTranslations("certificates");
  const format = useFormatter();

  return (
    <ul aria-label={t("listLabel")} className="divide-y divide-border">
      {items.map((certificate) => (
        <li key={certificate.code}>
          <Link
            href={hrefs[certificate.code] ?? "#"}
            className="certificate-row group flex items-center gap-4 px-5 py-4 sm:px-6"
          >
            <CertificateThumb revoked={certificate.status === "revoked"} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold [overflow-wrap:anywhere] text-ink group-hover:underline group-hover:underline-offset-4">
                {certificate.eventTitle}
              </span>
              <span className="mt-0.5 block text-sm text-ink-muted">
                {certificate.organizationName}&nbsp;·{" "}
                <span className="whitespace-nowrap">
                  <time dateTime={certificate.eventDate}>
                    {format.dateTime(day(certificate.eventDate), "dayYear")}
                  </time>
                  {certificate.hours === null ? null : <>&nbsp;·</>}
                </span>
                {certificate.hours === null ? null : (
                  <>
                    {" "}
                    <span className="whitespace-nowrap">
                      {t("hours", { count: certificate.hours })}
                    </span>
                  </>
                )}
              </span>
              {certificate.hasPraise || certificate.status === "revoked" ? (
                <span className="mt-2 flex flex-wrap gap-2">
                  {certificate.status === "revoked" ? (
                    <Badge variant="neutral">{t("revoked")}</Badge>
                  ) : null}
                  {certificate.hasPraise ? (
                    <Badge variant="achievement">{t("praised")}</Badge>
                  ) : null}
                </span>
              ) : null}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
