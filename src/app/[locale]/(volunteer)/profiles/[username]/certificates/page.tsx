import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { LoadErrorPanel, loadErrorLabels } from "@/components/app/load-error";
import { CertificateListPage } from "@/components/certificates/certificate-pages";
import { getMemberCertificates } from "@/lib/api/certificates.server";
import { settle } from "@/lib/api/load.server";
import { getPublicProfile } from "@/lib/api/public-profile.server";
import { memberCertificateHref, memberProfileHref } from "@/lib/profile/public-routing";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profiles/[username]/certificates">): Promise<Metadata> {
  const { locale, username } = await params;
  const t = await getTranslations({ locale, namespace: "certificates" });
  return { title: t("memberTitle", { name: username }) };
}

export default async function MemberCertificatesPage({
  params,
}: PageProps<"/[locale]/profiles/[username]/certificates">) {
  const { locale, username } = await params;
  setRequestLocale(locale);

  const [profile, loaded, t, common] = await Promise.all([
    settle(() => getPublicProfile(username)),
    settle(() => getMemberCertificates(username)),
    getTranslations({ locale, namespace: "certificates" }),
    getTranslations({ locale, namespace: "common" }),
  ]);

  const failure =
    profile.status === "failed"
      ? profile.failure
      : loaded.status === "failed"
        ? loaded.failure
        : null;
  if (failure) {
    return (
      <>
        <h1 className="sr-only">{t("metaTitle")}</h1>
        <LoadErrorPanel
          failure={failure}
          labels={loadErrorLabels(common)}
          className="mt-0"
        />
      </>
    );
  }
  if (profile.status !== "loaded" || loaded.status !== "loaded") notFound();
  if (!profile.data || !loaded.data) notFound();

  const name = profile.data.displayName;
  const { items } = loaded.data;

  return (
    <CertificateListPage
      title={t("memberTitle", { name })}
      description={t("memberDescription", { name })}
      back={{ href: memberProfileHref(profile.data.username), label: name }}
      items={items}
      hrefs={Object.fromEntries(
        items.map((item) => [item.code, memberCertificateHref(username, item.code)]),
      )}
      empty={t("memberEmpty")}
    />
  );
}
