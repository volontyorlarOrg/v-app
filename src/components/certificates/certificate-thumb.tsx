import { cn } from "@/lib/utils";

export function CertificateThumb({
  revoked = false,
  className,
}: {
  revoked?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-revoked={revoked || undefined}
      className={cn("certificate-paper certificate-thumb", className)}
    >
      <span className="certificate-thumb-frame">
        <span className="certificate-thumb-name" />
        <span className="certificate-thumb-rule" />
        <span className="certificate-thumb-line" />
        <span className="certificate-thumb-line certificate-thumb-line-short" />
      </span>
    </span>
  );
}

export function CertificateStack({ empty }: { empty: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-empty={empty || undefined}
      className="certificate-stack"
    >
      <CertificateThumb className="certificate-stack-back" />
      <CertificateThumb className="certificate-stack-front" />
    </span>
  );
}
