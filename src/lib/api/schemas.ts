import { z } from "zod";

import {
  CONNECTION_PROVIDERS,
  MERGE_REQUEST_DIRECTIONS,
  MERGE_REQUEST_STATUSES,
} from "@/lib/account/types";
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  USERNAME_SOURCES,
} from "@/lib/account/username";
import { APPLICATION_STATUSES } from "@/lib/applications/status";
import { EDUCATION_TYPES, INSTITUTION_TYPES } from "@/lib/profile/place";
import { issuedSessionSchema } from "@/lib/auth/session";
import {
  ACCEPTANCE_MODES,
  OPPORTUNITY_FORMATS,
  OPPORTUNITY_KINDS,
  OPPORTUNITY_STATUSES,
  QUESTION_TYPES,
  REGIONS,
} from "@/lib/opportunities/types";
import {
  ATTENDANCE_OUTCOMES,
  LEVELS,
  PLACEMENTS,
  ladderProblem,
} from "@/lib/record/levels";

function optional<T extends z.ZodTypeAny>(schema: T) {
  return schema.nullish().transform((value) => value ?? undefined);
}

const isoDate = z.string().min(1);

const usernameField = z
  .string()
  .min(USERNAME_MIN_LENGTH)
  .max(USERNAME_MAX_LENGTH)
  .regex(USERNAME_PATTERN);

export const organizationSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  slug: z.string().default(""),
  logoUrl: optional(z.string()),
  verified: z.boolean().default(false),
});

export const opportunitySummarySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string(),
  kind: z.enum(OPPORTUNITY_KINDS),
  organization: organizationSchema,
  region: z.enum(REGIONS),
  city: optional(z.string()),
  locationName: optional(z.string()),
  format: z.enum(OPPORTUNITY_FORMATS),
  status: z.enum(OPPORTUNITY_STATUSES),
  startsAt: isoDate,
  publishedAt: optional(isoDate),
  endsAt: optional(isoDate),
  applicationDeadline: isoDate,
  imageUrl: optional(z.string()),
  capacity: optional(z.number().int()),
  estimatedTotalHours: optional(z.number()),
  spotsRemaining: optional(z.number().int()),
  acceptanceMode: z.enum(ACCEPTANCE_MODES).default("manual"),
  essayRequired: z.boolean().default(false),
});

export const applicationAttendanceSchema = z.object({
  id: z.string().min(1),
  outcome: z.enum(ATTENDANCE_OUTCOMES),
  scheduledHours: optional(z.number()),
  confirmedHours: optional(z.number()),
  placement: optional(z.enum(PLACEMENTS)),
  xpAwarded: optional(z.number().int()),
  resolvedAt: optional(isoDate),
});

const questionOptionSchema = z
  .object({ value: z.string(), label: z.string().optional() })
  .transform((option) => ({
    value: option.value,
    label: option.label ?? option.value,
  }));

export const applicationQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string(),
  helpText: optional(z.string()),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean().default(false),
  maxLength: optional(z.number().int()),
  options: optional(z.array(questionOptionSchema)),
});

const scheduleDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});

export const opportunityDetailSchema = opportunitySummarySchema
  .extend({
    description: z.string().default(""),
    requirements: z.array(z.string()).default([]),
    essayPrompt: optional(z.string()),
    schedule: optional(z.array(scheduleDaySchema)),
    allDaysRequired: z.boolean().default(true),
    questions: z.array(applicationQuestionSchema).default([]),
    sourcedByYvc: z.boolean().default(false),
  })
  .transform(({ sourcedByYvc, ...opportunity }) => ({
    ...opportunity,
    sourcedByTeam: sourcedByYvc,
  }));

export const opportunityListSchema = z.object({
  items: z.array(opportunitySummarySchema),
  page: z.number().int().default(1),
  pageSize: z.number().int().default(0),
  total: z.number().int(),
});

export const pastEventSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  eventDate: z.string().min(1),
  organization: organizationSchema,
  volunteers: z.number().int().min(0),
  hours: z.number().min(0),
});

export const pastEventListSchema = z.object({
  items: z.array(pastEventSchema),
  page: z.number().int().default(1),
  pageSize: z.number().int().default(0),
  total: z.number().int(),
});

export const applicationSummarySchema = z.object({
  id: z.string().min(1),
  status: z.enum(APPLICATION_STATUSES),
  opportunity: opportunitySummarySchema,
  createdAt: isoDate,
  updatedAt: isoDate,
  submittedAt: optional(isoDate),
  reviewedAt: optional(isoDate),
  withdrawnAt: optional(isoDate),
  attendance: optional(applicationAttendanceSchema),
});

const answerValueSchema = z.unknown().transform((value): string | string[] => {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value as string[];
  }
  return "";
});

export const applicationAnswerSchema = z.object({
  questionId: optional(z.string()),
  prompt: optional(z.string()),
  type: optional(z.enum(QUESTION_TYPES)),
  value: answerValueSchema,
});

export const profileSnapshotSchema = z.object({
  username: optional(z.string()),
  fullName: optional(z.string()),
  bio: optional(z.string()),
  region: optional(z.string()),
  hometownRegion: optional(z.string()),
  city: optional(z.string()),
  districtId: optional(z.string().nullable()),
  school: optional(z.string()),
  educationType: optional(z.enum(EDUCATION_TYPES).nullable()),
  institutionId: optional(z.string().nullable()),
  gradeYear: optional(z.string()),
  languages: optional(z.array(z.string())),
  phone: optional(z.string()),
  telegram: optional(z.string()),
  instagram: optional(z.string()),
  linkedin: optional(z.string()),
  links: optional(z.array(z.string())),
});

export const applicationDetailSchema = applicationSummarySchema.extend({
  essay: optional(z.string()),
  answers: z.array(applicationAnswerSchema).default([]),
  profileSnapshot: optional(profileSnapshotSchema),
  reviewerNote: optional(z.string()),
  instructions: optional(
    z.object({
      message: z.string(),
      groupLink: optional(z.string()),
      sentAt: isoDate,
    }),
  ),
});

export const applicationListSchema = z.object({
  items: z.array(applicationSummarySchema),
  total: z.number().int(),
});

export const savedListSchema = z.object({
  items: z.array(opportunitySummarySchema),
  total: z.number().int(),
});

export const savedItemSchema = z.object({
  opportunityId: z.string().min(1),
  saved: z.boolean().optional(),
  savedAt: z.string().optional(),
});

export const localizedNameSchema = z.object({
  uz: z.string(),
  ru: z.string(),
  en: z.string(),
});

export const directoryEntrySchema = z.object({
  id: z.string().min(1),
  name: localizedNameSchema,
});

export const districtSchema = directoryEntrySchema.extend({
  region: z.enum(REGIONS),
  kind: z.enum(["district", "city"]),
});

export const districtListSchema = z.object({ items: z.array(districtSchema) });

export const institutionSchema = directoryEntrySchema.extend({
  type: z.enum(INSTITUTION_TYPES),
  region: z.enum(REGIONS),
  districtId: z.string().nullable().default(null),
});

export const institutionListSchema = z.object({
  items: z.array(institutionSchema),
});

export const mahallaSchema = directoryEntrySchema.extend({
  districtId: z.string(),
});

export const mahallaListSchema = z.object({ items: z.array(mahallaSchema) });

export type LocalizedName = z.infer<typeof localizedNameSchema>;
export type DirectoryEntry = z.infer<typeof directoryEntrySchema>;
export type District = z.infer<typeof districtSchema>;
export type Institution = z.infer<typeof institutionSchema>;
export type Mahalla = z.infer<typeof mahallaSchema>;

export const profileSchema = z.object({
  fullName: z.string().default(""),
  bio: z.string().default(""),
  school: z.string().default(""),
  gradeYear: z.string().default(""),
  region: z.enum(REGIONS).nullable().default(null),
  hometownRegion: z.enum(REGIONS).nullable().default(null),
  city: z.string().default(""),
  districtId: z.string().nullable().default(null),
  mahallaId: z.string().nullable().default(null),
  educationType: z.enum(EDUCATION_TYPES).nullable().default(null),
  institutionId: z.string().nullable().default(null),
  district: directoryEntrySchema.nullable().default(null),
  mahalla: directoryEntrySchema.nullable().default(null),
  institution: directoryEntrySchema.nullable().default(null),
  languages: z.array(z.string()).default([]),
  phone: z.string().default(""),
  phoneVerified: z.boolean().default(false),
  telegram: z.string().default(""),
  instagram: z.string().default(""),
  linkedin: z.string().default(""),
  links: z.array(z.string()).default([]),
  hiddenFields: z.array(z.string()).default([]),
  updatedAt: optional(z.string()),
});

export const publicActivitySchema = z.object({
  id: z.string().min(1),
  source: z.enum(["attendance", "manual"]).default("manual"),
  kind: z.enum(OPPORTUNITY_KINDS).default("volunteering"),
  title: z.string(),
  organization: z.string(),
  eventDate: z.iso.date(),
  hours: z.number().nonnegative().nullable().default(null),
  placement: z.enum(PLACEMENTS).nullable().default(null),
  xpAwarded: z.number().int().default(0),
  countsTowardProgress: z.boolean().default(true),
});

export const rewardHistoryEntrySchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  xpAwarded: z.number().int().positive(),
  claimedAt: isoDate,
});

export type RewardHistoryEntry = z.infer<typeof rewardHistoryEntrySchema>;

const publicDeductionBase = {
  id: z.string().min(1),
  xp: z.number().int().negative(),
  date: isoDate,
};

export const publicDeductionSchema = z.discriminatedUnion("kind", [
  z.object({
    ...publicDeductionBase,
    kind: z.literal("no_show"),
    opportunityTitle: z.string().min(1),
    organization: z.string().nullable().default(null),
  }),
  z.object({
    ...publicDeductionBase,
    kind: z.literal("adjustment"),
    reason: z.string().nullable().default(null),
  }),
  z.object({ ...publicDeductionBase, kind: z.literal("reset") }),
]);

export type PublicDeduction = z.infer<typeof publicDeductionSchema>;

export const verificationSchema = z.object({
  verified: z.boolean(),
  badgeUrl: z.string().nullable().default(null),
});

export const publicProfileSchema = z.object({
  verification: verificationSchema.optional(),
  displayName: z.string().min(1),
  username: usernameField,
  avatarUrl: optional(z.url()),
  bio: z.string().default(""),
  region: z.enum(REGIONS).nullable().default(null),
  hometownRegion: z.enum(REGIONS).nullable().default(null),
  city: z.string().default(""),
  district: directoryEntrySchema.nullable().default(null),
  school: z.string().default(""),
  educationType: z.enum(EDUCATION_TYPES).nullable().default(null),
  institution: directoryEntrySchema.nullable().default(null),
  gradeYear: z.string().default(""),
  languages: z.array(z.string()).default([]),
  phone: z.string().default(""),
  telegram: z.string().default(""),
  instagram: z.string().default(""),
  linkedin: z.string().default(""),
  links: z.array(z.url()).default([]),
  joinedAt: isoDate.nullable().default(null),
  level: z.enum(LEVELS),
  xp: z.number().int(),
  stats: z.object({
    attendedEvents: z.number().int().nonnegative(),
    confirmedHours: z.number().nonnegative(),
  }),
  pastEvents: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string(),
        organization: z.string(),
        eventDate: z.iso.date(),
        hours: z.number().nonnegative(),
        xpAwarded: z.number().int().nonnegative(),
        countsTowardProgress: z.boolean(),
      }),
    )
    .default([]),
  activity: z.array(publicActivitySchema).optional(),
  rewards: z.array(rewardHistoryEntrySchema).default([]),
  deductions: z.array(publicDeductionSchema).default([]),
});

export const recordSchema = z.object({
  counts: z.object({
    attended: z.number().int().nonnegative(),
    acceptedResolved: z.number().int().nonnegative(),
    acceptedUnconfirmed: z.number().int().nonnegative(),
  }),
  hours: optional(z.number()),
  hoursVerified: z.boolean().default(true),
});

const levelStepSchema = z.object({
  key: z.enum(LEVELS),
  minHours: z.number().nonnegative(),
});

export const progressSchema = z
  .object({
    verifiedHours: z.number().nonnegative(),
    xp: z.number().int().nonnegative(),
    rank: z.number().int().positive().nullable(),
    level: z.enum(LEVELS),
    nextLevel: levelStepSchema.extend({ hoursToGo: z.number().positive() }).nullable(),
    levels: z.array(levelStepSchema).min(1),
  })
  .superRefine((progress, context) => {
    const problem = ladderProblem(progress);
    if (problem)
      context.addIssue({ code: "custom", message: problem, path: ["levels"] });
  });

export const participationEntrySchema = z.object({
  id: z.string().min(1),
  source: z.enum(["attendance", "manual"]).default("attendance"),
  opportunityTitle: z.string(),
  kind: z.enum(OPPORTUNITY_KINDS),
  organization: z.string(),
  eventDate: isoDate,
  eventEndsAt: optional(isoDate),
  outcome: z.enum(ATTENDANCE_OUTCOMES),
  hours: optional(z.number()),
  placement: optional(z.enum(PLACEMENTS)),
  xpAwarded: optional(z.number().int()),
  countsTowardProgress: z.boolean().optional(),
  applicationId: optional(z.string().min(1)),
  imageUrl: optional(z.string()),
});

export const xpDeductionSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  xp: z.number().int().negative(),
  reason: z.string().nullable().default(null),
  createdAt: isoDate,
});

export type XpDeduction = z.infer<typeof xpDeductionSchema>;

export const historySchema = z.object({
  items: z.array(participationEntrySchema),
  total: z.number().int(),
  rewards: z.array(rewardHistoryEntrySchema).default([]),
  deductions: z.array(xpDeductionSchema).default([]),
});

export const notificationSchema = z
  .object({
    id: z.string().min(1),
    kind: z.string().default(""),
    title: z.string(),
    body: z.string().default(""),
    data: z.record(z.string(), z.unknown()).nullish(),
    readAt: optional(isoDate),
    createdAt: isoDate,
  })
  .transform((notification) => ({
    id: notification.id,
    kind: notification.kind,
    title: notification.title,
    body: notification.body,
    data: notification.data ?? null,
    at: notification.createdAt,
    unread: notification.readAt === undefined,
  }));

export const notificationListSchema = z.object({
  items: z.array(notificationSchema),
  unread: z.number().int().default(0),
});

export const checkpointSchema = z.object({
  key: z.string().min(1),
  group: z.string().min(1),
  target: z.number().positive(),
  progress: z.number().nonnegative(),
  xp: z.number().int().nonnegative(),
  completedAt: isoDate.nullable(),
  claimedAt: isoDate.nullable(),
  rewardState: z.enum(["locked", "ready", "claimed", "exhausted"]),
  rewardLimit: z.number().int().positive().nullable(),
  rewardsRemaining: z.number().int().nonnegative().nullable(),
  rewardReserved: z.boolean(),
});

export const checkpointClaimSchema = z.object({
  key: z.string().min(1),
  xp: z.number().int().nonnegative(),
  claimedAt: isoDate,
});

export const checkpointListSchema = z.object({
  claimingEnabled: z.boolean(),
  items: z.array(checkpointSchema),
  completed: z.number().int().nonnegative(),
  claimed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  xpEarned: z.number().int().nonnegative(),
  xpAvailable: z.number().int().nonnegative(),
  xpClaimable: z.number().int().nonnegative(),
});

export const leaderboardEntrySchema = z
  .object({
    rank: z.number().int().positive(),
    displayName: z.string().min(1),
    username: usernameField,
    avatarUrl: optional(z.url()),
    profileVisible: z.boolean(),
    verification: verificationSchema.optional(),
    xp: z.number().int().nonnegative(),
    isCurrentUser: z.boolean(),
  })
  .strict();

const leaderboardViewerSchema = z
  .object({
    rank: z.number().int().positive().nullable(),
    displayName: z.string().min(1),
    username: usernameField,
    avatarUrl: optional(z.url()),
    profileVisible: z.boolean(),
    verification: verificationSchema.optional(),
    xp: z.number().int().nonnegative(),
  })
  .strict();

const leaderboardScoringSchema = z
  .object({
    attendedEventXp: z.number().int().nonnegative(),
    confirmedHourXp: z.number().int().nonnegative(),
    rounding: z.literal("nearest-total"),
    defaults: optional(
      z
        .object({
          xpPerHour: z.number().int().nonnegative(),
          xpWinner: z.number().int().nonnegative(),
          xpContributor: z.number().int().nonnegative(),
          xpAttendee: z.number().int().nonnegative(),
          xpNoShowPenalty: z.number().int().nonnegative(),
        })
        .strict(),
    ),
  })
  .strict();

export const leaderboardSchema = z
  .object({
    items: z.array(leaderboardEntrySchema),
    viewer: leaderboardViewerSchema,
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    volunteerTotal: z.number().int().nonnegative().optional(),
    scoring: leaderboardScoringSchema,
  })
  .strict()
  .transform(({ volunteerTotal, ...board }) => ({
    ...board,
    volunteerTotal: volunteerTotal ?? board.total,
  }));

export const usernameSummarySchema = z
  .object({
    username: usernameField,
    usernameSource: z.enum(USERNAME_SOURCES),
    usernameEditable: z.boolean(),
  })
  .strict();

export const authMethodsSchema = z.object({
  telegram: z.boolean(),
  google: z.boolean(),
  password: z.boolean(),
});

export type AuthMethods = z.infer<typeof authMethodsSchema>;

const telegramIdentitySchema = z.object({
  username: optional(z.string()),
  linkedAt: optional(z.string()),
});

export const meSchema = z
  .object({
    id: z.string().min(1),
    displayName: optional(z.string()),
    username: usernameField,
    usernameSource: z.enum(USERNAME_SOURCES),
    usernameEditable: z.boolean(),
    avatarUrl: optional(z.url()),
    publicProfileEnabled: z.boolean().default(false),
    verification: verificationSchema.optional(),
    roles: z.array(z.string()).default([]),
    createdAt: isoDate,
    email: optional(z.string()),
    emailVerified: z.boolean().default(false),
    telegramIdentity: optional(telegramIdentitySchema),
    authMethods: optional(authMethodsSchema),
  })
  .transform((me) => ({
    ...me,
    authMethods: me.authMethods ?? {
      telegram: me.telegramIdentity !== undefined,
      google: false,
      password: false,
    },
  }));

export const connectedAccountSchema = z.object({
  id: z.string().min(1),
  authMethods: authMethodsSchema,
});

export const mergeCounterpartySchema = z.object({
  displayName: optional(z.string()),
  authMethods: authMethodsSchema,
});

export const mergeRequestSchema = z.object({
  id: z.string().min(1),
  status: z.enum(MERGE_REQUEST_STATUSES),
  direction: z.enum(MERGE_REQUEST_DIRECTIONS),
  requestedVia: z.enum(CONNECTION_PROVIDERS),
  createdAt: isoDate,
  expiresAt: isoDate,
  decidedAt: optional(isoDate),
  completedAt: optional(isoDate),
  counterparty: mergeCounterpartySchema,
});

export const connectionOutcomeSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("linked"), account: connectedAccountSchema }),
  z.object({ outcome: z.literal("alreadyLinked"), account: connectedAccountSchema }),
  z.object({
    outcome: z.literal("approvalRequired"),
    mergeRequest: mergeRequestSchema,
  }),
]);

export const mergeRequestListSchema = z.object({
  incoming: z.array(mergeRequestSchema),
  outgoing: z.array(mergeRequestSchema),
});

export const mergeApprovalSchema = z.object({
  outcome: z.literal("merged"),
  request: mergeRequestSchema,
  session: issuedSessionSchema,
});

export const mergeResolutionSchema = z.object({ request: mergeRequestSchema });

export const avatarResultSchema = z.object({ avatarUrl: optional(z.url()) });

export const acknowledgementSchema = z.looseObject({});

export type Me = z.infer<typeof meSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type Leaderboard = z.infer<typeof leaderboardSchema>;
export type ConnectedAccount = z.infer<typeof connectedAccountSchema>;
export type MergeRequest = z.infer<typeof mergeRequestSchema>;
export type MergeRequestList = z.infer<typeof mergeRequestListSchema>;
export type ConnectionOutcome = z.infer<typeof connectionOutcomeSchema>;
export type MergeApproval = z.infer<typeof mergeApprovalSchema>;
export type MergeCounterparty = z.infer<typeof mergeCounterpartySchema>;
export type Profile = z.infer<typeof profileSchema>;
export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type OpportunityList = z.infer<typeof opportunityListSchema>;
export type PastEvent = z.infer<typeof pastEventSchema>;
export type PastEventList = z.infer<typeof pastEventListSchema>;
export type ApplicationList = z.infer<typeof applicationListSchema>;
export type SavedList = z.infer<typeof savedListSchema>;
export type NotificationList = z.infer<typeof notificationListSchema>;
export type CheckpointList = z.infer<typeof checkpointListSchema>;
export type History = z.infer<typeof historySchema>;
export type Progress = z.infer<typeof progressSchema>;

export const certificateSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  status: z.enum(["valid", "revoked"]),
  eventTitle: z.string().min(1),
  organizationName: z.string().min(1),
  organizationLogoUrl: z.url().nullable().default(null),
  eventDate: z.iso.date(),
  hours: z.number().nonnegative().nullable(),
  issuedAt: isoDate,
  hasPraise: z.boolean(),
  source: z.enum(["vacancy", "pastEvent"]),
});

export const certificateDetailSchema = certificateSummarySchema.extend({
  volunteerName: z.string().min(1),
  praise: z.string().nullable().default(null),
  praiseBy: z.enum(["organization", "administrator"]).nullable().default(null),
  verificationUrl: z.url(),
  revokedAt: isoDate.nullable().default(null),
});

export const certificateListSchema = z.object({
  items: z.array(certificateSummarySchema),
  total: z.number().int().nonnegative(),
});

export const publicCertificateSummarySchema = certificateSummarySchema.omit({
  id: true,
});

export const publicCertificateListSchema = z.object({
  items: z.array(publicCertificateSummarySchema),
  total: z.number().int().nonnegative(),
});

export const publicCertificateSchema = certificateDetailSchema
  .omit({ id: true })
  .extend({
    volunteerUsername: usernameField.nullable().default(null),
  });

export type CertificateSummary = z.infer<typeof certificateSummarySchema>;
export type CertificateDetail = z.infer<typeof certificateDetailSchema>;
export type CertificateList = z.infer<typeof certificateListSchema>;
export type PublicCertificateSummary = z.infer<typeof publicCertificateSummarySchema>;
export type PublicCertificateList = z.infer<typeof publicCertificateListSchema>;
export type PublicCertificate = z.infer<typeof publicCertificateSchema>;
