import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { CertificatePage } from "@/components/certificates/certificate-pages";
import { getCertificate } from "@/lib/api/certificates.server";
import { navHref } from "@/lib/routing/routes";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profile/certificates/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const [certificate, t] = await Promise.all([
    getCertificate(id).catch(() => null),
    getTranslations({ locale, namespace: "certificates" }),
  ]);
  return {
    title: certificate
      ? t("detailTitle", { event: certificate.eventTitle })
      : t("metaTitle"),
  };
}

export default async function OwnCertificatePage({
  params,
}: PageProps<"/[locale]/profile/certificates/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const [certificate, t] = await Promise.all([
    getCertificate(id),
    getTranslations({ locale, namespace: "certificates" }),
  ]);
  if (!certificate) notFound();

  return (
    <CertificatePage
      certificate={certificate}
      back={{ href: navHref("certificates"), label: t("backToList") }}
      download={{
        kind: "file",
        href: `/api/certificates/${encodeURIComponent(certificate.id)}/download`,
      }}
    />
  );
}
