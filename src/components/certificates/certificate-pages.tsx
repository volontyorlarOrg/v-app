import { ArrowLeft } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import {
  CertificateActions,
  type CertificateDownload,
} from "@/components/certificates/certificate-actions";
import { CertificateDocument } from "@/components/certificates/certificate-document";
import { CertificateList } from "@/components/certificates/certificate-list";
import { CertificateVerification } from "@/components/certificates/certificate-verification";
import { Link } from "@/i18n/navigation";
import type {
  CertificateDetail,
  CertificateSummary,
  PublicCertificate,
  PublicCertificateSummary,
} from "@/lib/api/schemas";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-ink underline-offset-4 hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}

export function CertificateListPage({
  title,
  description,
  back,
  items,
  hrefs,
  empty,
}: {
  title: string;
  description: string;
  back: { href: string; label: string };
  items: readonly (CertificateSummary | PublicCertificateSummary)[];
  hrefs: Readonly<Record<string, string>>;
  empty: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-5">
      <BackLink href={back.href} label={back.label} />
      <PageHeader title={title} description={description} />
      <section className="panel-surface overflow-clip rounded-xl border border-border bg-surface">
        {items.length === 0 ? (
          <EmptyState body={empty} />
        ) : (
          <CertificateList items={items} hrefs={hrefs} />
        )}
      </section>
    </div>
  );
}

export function CertificatePage({
  certificate,
  back,
  download,
}: {
  certificate: CertificateDetail | PublicCertificate;
  back: { href: string; label: string };
  download: CertificateDownload;
}) {
  const t = useTranslations("certificates");
  const format = useFormatter();
  const revoked = certificate.status === "revoked";

  return (
    <div className="certificate-print-root mx-auto flex w-full max-w-[56rem] flex-col gap-5">
      <div className="certificate-screen-only flex flex-wrap items-center justify-between gap-3">
        <BackLink href={back.href} label={back.label} />
        {revoked ? null : (
          <CertificateActions
            url={certificate.verificationUrl}
            title={certificate.eventTitle}
            download={download}
            labels={{
              share: t("verification.share"),
              copied: t("verification.copied"),
              download: t("verification.download"),
            }}
          />
        )}
      </div>
      <h1 className="sr-only">{t("detailTitle", { event: certificate.eventTitle })}</h1>
      {revoked ? (
        <p className="certificate-screen-only rounded-lg border border-border-control bg-surface-sunk px-4 py-3 text-sm leading-relaxed text-ink">
          <span className="font-semibold">
            {certificate.revokedAt
              ? t("verification.revokedOn", {
                  date: format.dateTime(new Date(certificate.revokedAt), "dayYear"),
                })
              : t("revoked")}
          </span>
          {" · "}
          {t("verification.revokedBody")}
        </p>
      ) : null}
      <div className="certificate-print">
        <CertificateDocument certificate={certificate} />
      </div>
      <div className="certificate-screen-only">
        <CertificateVerification certificate={certificate} />
      </div>
    </div>
  );
}
