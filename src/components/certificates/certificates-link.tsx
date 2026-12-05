import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { CertificateStack } from "@/components/certificates/certificate-thumb";
import { Link } from "@/i18n/navigation";

export function CertificatesLink({ href, count }: { href: string; count: number }) {
  const t = useTranslations("certificates.link");

  return (
    <Link
      href={href}
      prefetch
      className="certificates-link group flex min-h-18 items-center gap-4 border-t border-border px-5 py-4 sm:px-8"
    >
      <CertificateStack empty={count === 0} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink group-hover:underline group-hover:underline-offset-4">
          {t("title")}
        </span>
        <span className="block text-sm text-ink-muted">{t("description")}</span>
      </span>
      <span className="tabular shrink-0 text-sm font-semibold text-accent-ink">
        {t("count", { count })}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
