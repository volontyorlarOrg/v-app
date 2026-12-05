import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";

import {
  LoadErrorPanel,
  LoadErrorRows,
  loadErrorLabels,
  type LoadErrorLabels,
} from "@/components/app/load-error";
import {
  ProfileFigureNumber,
  ProfileLinkList,
  ProfileSheet,
  type ProfileFigure,
  type ProfileRow,
} from "@/components/profile/profile-sheet";
import { PublicPageLink } from "@/components/profile/public-page-link";
import { VerificationMarks } from "@/components/profile/verification-marks";
import {
  ActivitySection,
  type ProfileActivityEntry,
} from "@/components/profile/activity-section";
import { CertificatesLink } from "@/components/certificates/certificates-link";
import { Link } from "@/i18n/navigation";
import { getMe } from "@/lib/api/account.server";
import { getCertificates } from "@/lib/api/certificates.server";
import { settle, type LoadFailure, type Loaded } from "@/lib/api/load.server";
import type { History } from "@/lib/api/schemas";
import { getProfile } from "@/lib/api/profile.server";
import { getHistory, getProgress, getRecord } from "@/lib/api/record.server";
import { requireSession } from "@/lib/api/session.server";
import type { Locale } from "@/i18n/routing";
import {
  EMPTY_PROFILE,
  profileCompletion,
  type VolunteerProfile,
} from "@/lib/profile/completion";
import { initialsOf } from "@/lib/profile/initials";
import { profileLinks } from "@/lib/profile/links";
import { profileSocialLinks } from "@/lib/profile/social-links";
import {
  OPTIONAL_PROFILE_PARTS,
  hiddenProfileParts,
  withoutHiddenParts,
  type OptionalProfilePart,
} from "@/lib/profile/visibility";
import { languageDirectory } from "@/lib/profile/language-directory.server";
import {
  hasParticipation,
  isReliabilityMeaningful,
  reliabilityPercent,
  type Level,
  type VolunteerRecord,
} from "@/lib/record/levels";
import { localName } from "@/lib/profile/place";
import { navHref } from "@/lib/routing/routes";
import { publicProfileHref } from "@/lib/seo/origin";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profile">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profile" });
  return { title: t("metaTitle") };
}

export default async function ProfilePage({ params }: PageProps<"/[locale]/profile">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const [
    session,
    profile,
    me,
    volunteerRecord,
    progress,
    history,
    certificates,
    common,
  ] = await Promise.all([
    requireSession(),
    settle(() => getProfile()),
    getMe(),
    getRecord(),
    settle(() => getProgress()),
    settle(() => getHistory()),
    settle(() => getCertificates()),
    getTranslations({ locale, namespace: "common" }),
  ]);

  if (profile.status === "failed") {
    return (
      <ProfileUnavailable failure={profile.failure} labels={loadErrorLabels(common)} />
    );
  }

  const values: VolunteerProfile = profile.data ?? {
    ...EMPTY_PROFILE,
    fullName: me.displayName?.trim() || session.displayName?.trim() || "",
  };

  return (
    <Profile
      values={values}
      record={volunteerRecord}
      level={progress.status === "loaded" ? progress.data.level : null}
      handle={me.username}
      avatarUrl={me.avatarUrl}
      verification={me.verification}
      publicPage={publicPage(me.username, me.publicProfileEnabled)}
      joinedAt={me.createdAt}
      history={history}
      hidden={hiddenProfileParts(profile.data?.hiddenFields)}
      certificateCount={
        certificates.status === "loaded" ? certificates.data.total : null
      }
      errorLabels={loadErrorLabels(common)}
    />
  );
}

type PublicPage = { state: "shown"; href: string } | { state: "hidden" } | null;

function publicPage(username: string | null, enabled: boolean): PublicPage {
  const href = username ? publicProfileHref(username) : null;
  if (!href) return null;
  return enabled ? { state: "shown", href } : { state: "hidden" };
}

function ProfileUnavailable({
  failure,
  labels,
}: {
  failure: LoadFailure;
  labels: LoadErrorLabels;
}) {
  const t = useTranslations("profile");

  return (
    <>
      <h1 className="sr-only">{t("metaTitle")}</h1>
      <LoadErrorPanel failure={failure} labels={labels} className="mt-0" />
    </>
  );
}

function Profile({
  values,
  record,
  level,
  handle,
  avatarUrl,
  verification,
  publicPage,
  joinedAt,
  history,
  hidden,
  certificateCount,
  errorLabels,
}: {
  values: VolunteerProfile;
  record: VolunteerRecord;
  level: Level | null;
  handle: string | null;
  avatarUrl?: string;
  verification?: import("@/lib/api/schemas").Me["verification"];
  publicPage: PublicPage;
  joinedAt: string;
  history: Loaded<History>;
  hidden: ReadonlySet<OptionalProfilePart>;
  certificateCount: number | null;
  errorLabels: LoadErrorLabels;
}) {
  const t = useTranslations("profile");
  const common = useTranslations("common");
  const dashboard = useTranslations("dashboard.profile");
  const opportunities = useTranslations("opportunities");
  const recordLabels = useTranslations("record");
  const format = useFormatter();
  const locale = useLocale() as Locale;

  const completion = profileCompletion(values);
  const name = values.fullName.trim() || common("volunteer");
  const joinedOn = new Date(joinedAt);
  const percent = reliabilityPercent(record.counts);
  const number = (chunks: ReactNode) => <ProfileFigureNumber chunks={chunks} />;

  const figures: ProfileFigure[] = hasParticipation(record)
    ? [
        {
          id: "events",
          content: t.rich("sheet.events", {
            count: record.counts.attended,
            value: format.number(record.counts.attended),
            n: number,
          }),
        },
        ...(record.hours === undefined
          ? []
          : [
              {
                id: "hours",
                content: t.rich("sheet.hours", {
                  count: record.hours,
                  value: format.number(record.hours),
                  n: number,
                }),
              },
            ]),
        ...(isReliabilityMeaningful(record.counts) && percent !== null
          ? [
              {
                id: "reliability",
                content: t.rich("sheet.reliability", {
                  value: format.number(percent / 100, { style: "percent" }),
                  n: number,
                }),
              },
            ]
          : []),
      ]
    : [];

  const text = (id: string, value: string): ProfileRow | null =>
    value.trim() ? { id, label: t(`sheet.rows.${id}`), value: value.trim() } : null;
  const shown = withoutHiddenParts(values, hidden);
  const languages = languageDirectory.format(shown.languages, locale);
  const links = profileLinks(shown.links);
  const socials = profileSocialLinks(shown);
  const hiddenLabels = OPTIONAL_PROFILE_PARTS.filter((part) => hidden.has(part)).map(
    (part) => t(`visibility.parts.${part}`),
  );

  const rows = [
    shown.region
      ? {
          id: "region",
          label: t("sheet.rows.region"),
          value: opportunities(`regions.${shown.region}`),
        }
      : null,
    shown.hometownRegion
      ? {
          id: "hometownRegion",
          label: t("sheet.rows.hometownRegion"),
          value: opportunities(`regions.${shown.hometownRegion}`),
        }
      : null,
    shown.district
      ? {
          id: "district",
          label: t("sheet.rows.district"),
          value: localName(shown.district.name, locale),
        }
      : text("city", shown.city),
    shown.educationType
      ? {
          id: "education",
          label: t("sheet.rows.education"),
          value:
            shown.educationType === "gap_year"
              ? t("sheet.rows.gapYear")
              : shown.institution
                ? localName(shown.institution.name, locale)
                : shown.school,
        }
      : text("school", shown.school),
    text("gradeYear", shown.gradeYear),
    text("languages", languages),
    text("phone", shown.phone),
    text("telegram", shown.telegram.trim() ? `@${shown.telegram.trim()}` : ""),
    links.length > 0
      ? {
          id: "links",
          label: t("sheet.rows.links"),
          value: <ProfileLinkList links={links} />,
        }
      : null,
    publicPage
      ? {
          id: "publicPage",
          label: t("sheet.rows.publicPage"),
          value:
            publicPage.state === "shown" ? (
              <PublicPageLink
                href={publicPage.href}
                labels={{ copy: t("sheet.copy"), copied: t("sheet.copied") }}
              />
            ) : (
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-ink-muted">{t("sheet.publicHidden")}</span>
                <Link
                  href={`${navHref("settings")}#privacy`}
                  className="font-semibold text-primary-ink underline-offset-4 hover:underline"
                >
                  {t("sheet.publicShow")}
                </Link>
              </span>
            ),
        }
      : null,
    Number.isNaN(joinedOn.getTime())
      ? null
      : {
          id: "joined",
          label: t("sheet.rows.joined"),
          value: format.dateTime(joinedOn, "monthYear"),
        },
  ].filter((row): row is ProfileRow => row !== null);

  return (
    <ProfileSheet
      name={name}
      marks={<VerificationMarks verification={verification} />}
      initials={initialsOf(name)}
      avatarUrl={avatarUrl}
      handle={handle}
      level={level ? recordLabels(`level.${level}`) : null}
      bio={shown.bio.trim()}
      socials={socials}
      figures={figures}
      rows={rows}
      activity={
        history.status === "failed" ? (
          <div className="border-t border-border px-5 py-5 sm:px-8">
            <LoadErrorRows failure={history.failure} labels={errorLabels} />
          </div>
        ) : (
          <ActivitySection
            own
            entries={activityOf(history.data)}
            rewards={history.data.rewards}
            deductions={history.data.deductions}
          />
        )
      }
      footer={
        certificateCount === null ? null : (
          <CertificatesLink href={navHref("certificates")} count={certificateCount} />
        )
      }
      note={
        hiddenLabels.length > 0
          ? t.rich("visibility.hiddenNote", {
              parts: hiddenLabels.join(", "),
              link: (chunks) => (
                <Link
                  href={`${navHref("settings")}#visibility`}
                  prefetch
                  className="font-semibold text-primary-ink underline-offset-4 hover:underline"
                >
                  {chunks}
                </Link>
              ),
            })
          : null
      }
      completion={
        completion.complete
          ? null
          : {
              percent: completion.percent,
              value: t("completion.value", { percent: completion.percent }),
              missing: t("completion.missing", {
                fields: completion.missing
                  .map((field) => t(`completionFields.${field}`))
                  .join(", "),
              }),
              label: t("completion.label"),
            }
      }
      labels={{
        action: completion.complete ? t("sheet.edit") : dashboard("cta"),
        figures: t("sheet.figures"),
        socials: t("sheet.socials"),
        socialPlatforms: {
          telegram: t("fields.telegram"),
          instagram: t("fields.instagram"),
          linkedin: t("fields.linkedin"),
        },
      }}
    />
  );
}

function activityOf(history: History): ProfileActivityEntry[] {
  return history.items
    .filter(
      (entry) =>
        entry.outcome === "attended" ||
        (entry.outcome === "no_show" && (entry.xpAwarded ?? 0) < 0),
    )
    .map((entry) => ({
      id: entry.id,
      source: entry.source,
      kind: entry.kind,
      title: entry.opportunityTitle,
      organization: entry.organization,
      eventDate: entry.eventDate,
      hours: entry.hours ?? null,
      placement: entry.placement ?? null,
      xpAwarded: entry.xpAwarded ?? 0,
      countsTowardProgress: entry.countsTowardProgress ?? true,
      missed: entry.outcome === "no_show",
    }));
}
