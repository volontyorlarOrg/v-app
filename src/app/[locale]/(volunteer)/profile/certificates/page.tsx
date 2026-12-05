import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { LoadErrorPanel, loadErrorLabels } from "@/components/app/load-error";
import { CertificateListPage } from "@/components/certificates/certificate-pages";
import { getCertificates } from "@/lib/api/certificates.server";
import { settle } from "@/lib/api/load.server";
import { certificateHref, navHref } from "@/lib/routing/routes";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profile/certificates">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "certificates" });
  return { title: t("metaTitle") };
}

export default async function CertificatesPage({
  params,
}: PageProps<"/[locale]/profile/certificates">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const [loaded, t, common] = await Promise.all([
    settle(() => getCertificates()),
    getTranslations({ locale, namespace: "certificates" }),
    getTranslations({ locale, namespace: "common" }),
  ]);

  if (loaded.status === "failed") {
    return (
      <>
        <h1 className="sr-only">{t("title")}</h1>
        <LoadErrorPanel
          failure={loaded.failure}
          labels={loadErrorLabels(common)}
          className="mt-0"
        />
      </>
    );
  }

  const { items } = loaded.data;

  return (
    <CertificateListPage
      title={t("title")}
      description={t("description")}
      back={{ href: navHref("profile"), label: t("back") }}
      items={items}
      hrefs={Object.fromEntries(
        items.map((item) => [item.code, certificateHref(item.id)]),
      )}
      empty={t("empty")}
    />
  );
}
