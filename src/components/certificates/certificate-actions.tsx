"use client";

import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";

import { buttonClass } from "@/components/ui/button";

export type CertificateDownload = { kind: "file"; href: string } | { kind: "print" };

export function CertificateActions({
  url,
  title,
  download,
  labels,
}: {
  url: string;
  title: string;
  download: CertificateDownload;
  labels: { share: string; copied: string; download: string };
}) {
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(labels.copied);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {download.kind === "file" ? (
        <a href={download.href} download className={buttonClass({ size: "sm" })}>
          <Download aria-hidden="true" className="size-4" />
          {labels.download}
        </a>
      ) : (
        <button
          type="button"
          onClick={() => window.print()}
          className={buttonClass({ size: "sm" })}
        >
          <Download aria-hidden="true" className="size-4" />
          {labels.download}
        </button>
      )}
      <button
        type="button"
        onClick={share}
        className={buttonClass({ variant: "outline", size: "sm" })}
      >
        <Share2 aria-hidden="true" className="size-4" />
        {labels.share}
      </button>
    </div>
  );
}
