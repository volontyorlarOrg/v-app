import { qrMatrix } from "@/lib/certificates/qr";
import { cn } from "@/lib/utils";

const QUIET_ZONE = 3;

export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { size, path } = qrMatrix(value);
  const span = size + QUIET_ZONE * 2;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${span} ${span}`}
      shapeRendering="crispEdges"
      className={cn("certificate-qr text-ink", className)}
    >
      <rect
        x={-QUIET_ZONE}
        y={-QUIET_ZONE}
        width={span}
        height={span}
        className="fill-knockout"
      />
      <path d={path} fill="currentColor" />
    </svg>
  );
}
