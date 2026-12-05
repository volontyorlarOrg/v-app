import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { CertificatePage } from "@/components/certificates/certificate-pages";
import { getMemberCertificate } from "@/lib/api/certificates.server";
import { memberCertificatesHref } from "@/lib/profile/public-routing";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profiles/[username]/certificates/[code]">): Promise<Metadata> {
  const { locale, username, code } = await params;
  const [certificate, t] = await Promise.all([
    getMemberCertificate(username, code).catch(() => null),
    getTranslations({ locale, namespace: "certificates" }),
  ]);
  return {
    title: certificate
      ? t("detailTitle", { event: certificate.eventTitle })
      : t("metaTitle"),
  };
}

export default async function MemberCertificatePage({
  params,
}: PageProps<"/[locale]/profiles/[username]/certificates/[code]">) {
  const { locale, username, code } = await params;
  setRequestLocale(locale);

  const [certificate, t] = await Promise.all([
    getMemberCertificate(username, code),
    getTranslations({ locale, namespace: "certificates" }),
  ]);
  if (!certificate) notFound();

  return (
    <CertificatePage
      certificate={certificate}
      back={{
        href: memberCertificatesHref(username),
        label: t("memberTitle", { name: certificate.volunteerName }),
      }}
      download={{
        kind: "file",
        href: `/api/certificates/public/${encodeURIComponent(certificate.code)}/download`,
      }}
    />
  );
}
