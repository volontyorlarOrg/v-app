import { isCheckpointKey } from "@/lib/checkpoints/checkpoints";
import { isLevel, type Level } from "@/lib/record/levels";

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: Readonly<Record<string, unknown>> | null;
  at: string;
  unread: boolean;
};

export const MERGE_NOTIFICATION_KINDS = [
  "account.merge.requested",
  "account.merge.approved",
  "account.merge.rejected",
  "account.merge.cancelled",
  "account.merge.expired",
] as const;

export type MergeNotificationKind = (typeof MERGE_NOTIFICATION_KINDS)[number];

const MERGE_KIND_PREFIX = "account.merge";

export function isMergeNotificationKind(kind: string): boolean {
  return kind === MERGE_KIND_PREFIX || kind.startsWith(`${MERGE_KIND_PREFIX}.`);
}

export type MergeNotificationName =
  "requested" | "approved" | "rejected" | "cancelled" | "expired" | "other";

const MERGE_NOTIFICATION_NAMES: readonly MergeNotificationName[] = [
  "requested",
  "approved",
  "rejected",
  "cancelled",
  "expired",
];

const MERGE_NAME_ALIASES: Readonly<Record<string, MergeNotificationName>> = {
  completed: "approved",
};

export function mergeNotificationName(kind: string): MergeNotificationName | null {
  if (!isMergeNotificationKind(kind)) return null;

  const name = kind.slice(MERGE_KIND_PREFIX.length).replace(/^\./, "");
  return (
    MERGE_NAME_ALIASES[name] ??
    MERGE_NOTIFICATION_NAMES.find((candidate) => candidate === name) ??
    "other"
  );
}

export const ACTIVITY_NOTIFICATION_NAMES = [
  "submitted",
  "under_review",
  "accepted",
  "rejected",
  "closed",
  "attended",
  "excused",
  "cancelled",
] as const;

export type ActivityNotificationName = (typeof ACTIVITY_NOTIFICATION_NAMES)[number];

export type ActivityNotification = {
  name: ActivityNotificationName;
  applicationId: string | null;
};

const REVIEW_NAMES: readonly ActivityNotificationName[] = [
  "under_review",
  "accepted",
  "rejected",
  "closed",
];

const ATTENDANCE_NAMES: readonly ActivityNotificationName[] = [
  "attended",
  "excused",
  "cancelled",
];

function textOf(data: Notification["data"], key: string): string | null {
  const value = data?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nameIn(
  names: readonly ActivityNotificationName[],
  value: string | null,
): ActivityNotificationName | null {
  return names.find((name) => name === value) ?? null;
}

export function activityNotification(
  kind: string,
  data: Notification["data"],
): ActivityNotification | null {
  const applicationId = textOf(data, "applicationId");

  if (kind === "application.submitted") return { name: "submitted", applicationId };

  if (kind === "application.reviewed") {
    const name = nameIn(REVIEW_NAMES, textOf(data, "status"));
    return name ? { name, applicationId } : null;
  }

  if (kind === "attendance.resolved") {
    const name = nameIn(ATTENDANCE_NAMES, textOf(data, "outcome"));
    return name ? { name, applicationId: null } : null;
  }

  return null;
}

export const CHECKPOINT_READY_NOTIFICATION_KIND = "checkpoint.ready";

export type CheckpointNotification = {
  xp: number;
  rewardState: "ready" | "claimed" | "exhausted";
};

export function checkpointNotification(
  kind: string,
  data: Notification["data"],
): CheckpointNotification | null {
  if (kind !== CHECKPOINT_READY_NOTIFICATION_KIND) return null;
  const awards = Array.isArray(data?.checkpoints) ? data.checkpoints : [];
  const known = awards.some((award: unknown) => {
    const key =
      award && typeof award === "object" ? (award as { key?: unknown }).key : undefined;
    return typeof key === "string" && isCheckpointKey(key);
  });
  const xp = data?.xp;
  if (!known || typeof xp !== "number" || !Number.isFinite(xp) || xp < 0) return null;
  const rewardState = data?.rewardState;
  return {
    xp,
    rewardState:
      rewardState === "claimed" || rewardState === "exhausted" ? rewardState : "ready",
  };
}

export const LEVEL_REACHED_NOTIFICATION_KIND = "level.reached";

export type LevelNotification = {
  level: Level;
  verifiedHours: number;
};

export function levelNotification(
  kind: string,
  data: Notification["data"],
): LevelNotification | null {
  if (kind !== LEVEL_REACHED_NOTIFICATION_KIND) return null;
  const level = data?.level;
  const verifiedHours = data?.verifiedHours;
  if (
    !isLevel(level) ||
    typeof verifiedHours !== "number" ||
    !Number.isFinite(verifiedHours) ||
    verifiedHours < 0
  ) {
    return null;
  }
  return { level, verifiedHours };
}

export const PAST_EVENT_NOTIFICATION_KIND = "past_event.credited";

export type PastEventNotification = {
  event: string;
  organization: string;
  xp: number;
};

export function pastEventNotification(
  kind: string,
  data: Notification["data"],
): PastEventNotification | null {
  if (kind !== PAST_EVENT_NOTIFICATION_KIND) return null;
  const event = textOf(data, "title");
  const organization = textOf(data, "organization");
  if (!event || !organization) return null;
  const xp = data?.xpAwarded;
  return {
    event,
    organization,
    xp: typeof xp === "number" && Number.isInteger(xp) && xp > 0 ? xp : 0,
  };
}

export const CERTIFICATE_NOTIFICATION_KIND = "certificate.issued";

const CERTIFICATE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CertificateNotification = {
  certificateId: string;
  event: string;
  organization: string;
};

export function certificateNotification(
  kind: string,
  data: Notification["data"],
): CertificateNotification | null {
  if (kind !== CERTIFICATE_NOTIFICATION_KIND) return null;
  const certificateId = textOf(data, "certificateId");
  const event = textOf(data, "title");
  const organization = textOf(data, "organization");
  if (
    !certificateId ||
    !CERTIFICATE_ID.test(certificateId) ||
    !event ||
    !organization
  ) {
    return null;
  }
  return { certificateId, event, organization };
}
