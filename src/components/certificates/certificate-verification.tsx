import { useTranslations } from "next-intl";

import { QrCode } from "@/components/certificates/qr-code";
import type { CertificateDetail, PublicCertificate } from "@/lib/api/schemas";

export function CertificateVerification({
  certificate,
}: {
  certificate: CertificateDetail | PublicCertificate;
}) {
  const t = useTranslations("certificates.verification");
  const revoked = certificate.status === "revoked";

  return (
    <section
      aria-labelledby="certificate-verification"
      className="certificate-verification panel-surface rounded-xl border border-border bg-surface"
    >
      <div className="certificate-paper shrink-0 self-start rounded-lg border border-border p-2">
        <QrCode
          value={certificate.verificationUrl}
          label={t("qrLabel", { code: certificate.code })}
          className="size-36 sm:size-40"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h2 id="certificate-verification" className="text-title text-ink">
          {t("title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {revoked ? t("revokedPanelBody") : t("body")}
        </p>
        <dl className="mt-4 grid gap-1 text-sm">
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-ink-muted">{t("code")}</dt>
            <dd className="tabular font-semibold tracking-[0.04em] text-ink">
              {certificate.code}
            </dd>
          </div>
          <div className="flex min-w-0 flex-wrap gap-x-2">
            <dt className="text-ink-muted">{t("link")}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">
              <a
                href={certificate.verificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary-ink underline-offset-4 hover:underline"
              >
                {certificate.verificationUrl.replace(/^https?:\/\//, "")}
              </a>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
