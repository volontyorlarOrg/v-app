import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app/app-shell";
import { LoadErrorPanel, loadErrorLabels } from "@/components/app/load-error";
import type { NotificationItem } from "@/components/app/notifications-menu";
import { PanelErrorBoundary } from "@/components/app/panel-error-boundary";
import {
  CheckpointToasts,
  type CheckpointToast,
} from "@/components/checkpoints/checkpoint-toasts";
import { getMe } from "@/lib/api/account.server";
import { isApiError } from "@/lib/api/errors";
import { dataOf, failureOf, settle, type LoadFailure } from "@/lib/api/load.server";
import { listNotifications } from "@/lib/api/notifications.server";
import { getProgress } from "@/lib/api/record.server";
import { requireSession } from "@/lib/api/session.server";
import {
  activityNotification,
  checkpointNotification,
  levelNotification,
  mergeNotificationName,
  certificateNotification,
  pastEventNotification,
} from "@/lib/notifications/types";
import { initialsOf } from "@/lib/profile/initials";
import { PROFILE_TASK_ANCHOR } from "@/lib/checkpoints/checkpoints";
import {
  applicationHref,
  ONBOARDING_ROUTE,
  certificateHref,
  historyHref,
  navHref,
} from "@/lib/routing/routes";
import { ensureLegalConsent } from "@/lib/legal/state.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CHECKPOINT_TOAST_WINDOW_MS = 5 * 60_000;

export default async function VolunteerLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const [session] = await Promise.all([requireSession(), ensureLegalConsent()]);
  const [record, common, settings, nav, format, checkpointsT] = await Promise.all([
    getTranslations({ locale, namespace: "record" }),
    getTranslations({ locale, namespace: "common" }),
    getTranslations({ locale, namespace: "settings" }),
    getTranslations({ locale, namespace: "nav" }),
    getFormatter({ locale }),
    getTranslations({ locale, namespace: "checkpoints" }),
  ]);
  const errorLabels = loadErrorLabels(common);

  let shell: Awaited<ReturnType<typeof loadShell>>;
  try {
    shell = await loadShell();
  } catch (error) {
    if (!isApiError(error)) throw error;
    console.error("[panel] the shell could not load", error);
    return <ShellError failure={failureOf(error)} labels={errorLabels} />;
  }

  const [me, loadedProgress, loadedNotifications] = shell;
  const progress = dataOf(loadedProgress);
  const notificationItems = dataOf(loadedNotifications)?.items ?? [];
  if (me.usernameSource === "generated") {
    redirect(navHref(ONBOARDING_ROUTE));
  }
  const name =
    me.displayName?.trim() || session.displayName?.trim() || common("volunteer");
  const now = new Date();
  const checkpointToasts: CheckpointToast[] = [];
  const notifications: NotificationItem[] = notificationItems.map((item) => {
    const time = format.relativeTime(new Date(item.at), now);
    const checkpoint = checkpointNotification(item.kind, item.data);
    if (checkpoint) {
      const xp = format.number(checkpoint.xp);
      const title = nav(`notifications.checkpoint.${checkpoint.rewardState}Title`);
      const body =
        checkpoint.rewardState === "ready"
          ? nav("notifications.checkpoint.readyBody", {
              name: checkpointsT("profile.title"),
              xp,
            })
          : checkpoint.rewardState === "claimed"
            ? nav("notifications.checkpoint.claimedBody", { xp })
            : nav("notifications.checkpoint.exhaustedBody");
      if (
        item.unread &&
        checkpoint.rewardState === "ready" &&
        now.getTime() - new Date(item.at).getTime() < CHECKPOINT_TOAST_WINDOW_MS
      ) {
        checkpointToasts.push({ id: item.id, title, body });
      }
      return {
        id: item.id,
        title,
        body,
        time,
        unread: item.unread,
        href: `${navHref("checkpoints")}#${PROFILE_TASK_ANCHOR}`,
        category: "reward",
        action: nav(
          checkpoint.rewardState === "ready"
            ? "notifications.viewReward"
            : "notifications.viewTasks",
        ),
        rewardState: checkpoint.rewardState,
      };
    }
    const level = levelNotification(item.kind, item.data);
    if (level) {
      return {
        id: item.id,
        title: nav("notifications.level.title", {
          level: record(`level.${level.level}`),
        }),
        body: nav("notifications.level.body", {
          hours: format.number(level.verifiedHours, { maximumFractionDigits: 2 }),
        }),
        time,
        unread: item.unread,
        href: navHref("dashboard"),
        category: "level",
        action: nav("notifications.viewLevel"),
      };
    }
    const merge = mergeNotificationName(item.kind);
    if (merge) {
      return {
        id: item.id,
        title: settings(`mergeNotifications.${merge}`),
        body: settings("mergeNotifications.body"),
        time,
        unread: item.unread,
        href: navHref("settings"),
        category: "account",
        action: nav("notifications.viewAccount"),
      };
    }

    const certificate = certificateNotification(item.kind, item.data);
    if (certificate) {
      return {
        id: item.id,
        title: nav("notifications.certificate.title"),
        body: nav("notifications.certificate.body", {
          event: certificate.event,
          organization: certificate.organization,
        }),
        time,
        unread: item.unread,
        href: certificateHref(certificate.certificateId),
        category: "activity",
        action: nav("notifications.viewDetails"),
      };
    }

    const pastEvent = pastEventNotification(item.kind, item.data);
    if (pastEvent) {
      return {
        id: item.id,
        title: nav("notifications.pastEvent.title"),
        body: nav("notifications.pastEvent.body", {
          event: pastEvent.event,
          organization: pastEvent.organization,
          xp: pastEvent.xp,
        }),
        time,
        unread: item.unread,
        href: historyHref(),
        category: "activity",
        action: nav("notifications.viewDetails"),
      };
    }

    const activity = activityNotification(item.kind, item.data);
    if (activity) {
      const href = activity.applicationId
        ? applicationHref(activity.applicationId)
        : item.kind === "attendance.resolved"
          ? historyHref()
          : undefined;
      return {
        id: item.id,
        title: nav(`notifications.activity.${activity.name}.title`),
        body: nav(`notifications.activity.${activity.name}.body`),
        time,
        unread: item.unread,
        ...(href ? { href } : {}),
        category: "activity",
        ...(href ? { action: nav("notifications.viewDetails") } : {}),
      };
    }

    return {
      id: item.id,
      title: item.title,
      body: item.body,
      time,
      unread: item.unread,
    };
  });

  return (
    <AppShell
      user={{
        name,
        initials: initialsOf(name),
        avatarUrl: me.avatarUrl,
        level: progress ? record(`level.${progress.level}`) : null,
        handle: me.username,
      }}
      notifications={notifications}
    >
      <CheckpointToasts items={checkpointToasts} />
      <PanelErrorBoundary labels={errorLabels}>{children}</PanelErrorBoundary>
    </AppShell>
  );
}

function ShellError({
  failure,
  labels,
}: {
  failure: LoadFailure;
  labels: ReturnType<typeof loadErrorLabels>;
}) {
  return (
    <main id="main" className="container-page flex flex-1 flex-col py-8">
      <LoadErrorPanel failure={failure} labels={labels} />
    </main>
  );
}

function loadShell() {
  return Promise.all([
    getMe(),
    settle(() => getProgress()),
    settle(() => listNotifications()),
  ]);
}
