import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { BrandLockup } from "@/components/brand/logo";
import type { CertificateDetail, PublicCertificate } from "@/lib/api/schemas";

function day(value: string): Date {
  return new Date(value.length > 10 ? value : `${value}T00:00:00Z`);
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function CertificateDocument({
  certificate,
}: {
  certificate: CertificateDetail | PublicCertificate;
}) {
  const t = useTranslations("certificates.document");
  const list = useTranslations("certificates");
  const format = useFormatter();
  const revoked = certificate.status === "revoked";

  return (
    <article
      aria-label={t("title")}
      data-revoked={revoked || undefined}
      className="certificate-paper certificate-document"
    >
      <div className="certificate-frame">
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <BrandLockup name="Volontyorlar" className="[--logo:2.25rem]" />
          <p className="text-left text-xs leading-relaxed text-ink-muted @md:text-right">
            {t("number")}
            <span className="tabular block font-semibold tracking-[0.04em] whitespace-nowrap text-ink">
              {certificate.code}
            </span>
          </p>
        </header>

        <p className="certificate-kicker">{t("title")}</p>

        <p className="mt-6 text-sm text-ink-muted">{t("presentedTo")}</p>
        <p className="certificate-name">{certificate.volunteerName}</p>
        <span aria-hidden="true" className="certificate-rule" />

        <p className="certificate-statement">
          {t.rich("participation", {
            event: certificate.eventTitle,
            organization: certificate.organizationName,
            strong: (chunks: ReactNode) => (
              <strong className="font-semibold text-ink">{chunks}</strong>
            ),
          })}
        </p>

        {certificate.praise ? (
          <figure className="certificate-praise">
            <figcaption className="sr-only">{t("praiseLabel")}</figcaption>
            <blockquote>{certificate.praise}</blockquote>
            <p className="mt-2 text-sm text-ink-muted">
              {certificate.praiseBy === "administrator"
                ? t("praiseBy.administrator")
                : t("praiseBy.organization", {
                    organization: certificate.organizationName,
                  })}
            </p>
          </figure>
        ) : null}

        <dl className="certificate-facts">
          <div>
            <dt>{t("date")}</dt>
            <dd>
              <time dateTime={certificate.eventDate}>
                {format.dateTime(day(certificate.eventDate), "dayYear")}
              </time>
            </dd>
          </div>
          {certificate.hours === null ? null : (
            <div>
              <dt>{t("hours")}</dt>
              <dd className="tabular">{list("hours", { count: certificate.hours })}</dd>
            </div>
          )}
          <div>
            <dt>{t("issued")}</dt>
            <dd>
              <time dateTime={certificate.issuedAt}>
                {format.dateTime(day(certificate.issuedAt), "dayYear")}
              </time>
            </dd>
          </div>
        </dl>

        <footer className="certificate-footer">
          <span>{t("footer", { host: hostOf(certificate.verificationUrl) })}</span>
        </footer>
      </div>
    </article>
  );
}
