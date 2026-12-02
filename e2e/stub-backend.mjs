import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.STUB_PORT ?? 3212);
const APP_URL = process.env.E2E_APP_URL ?? "http://127.0.0.1:3211";
const FAIL_PATHS = (process.env.STUB_FAIL_PATHS ?? "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
const FAILING_SEARCH = "__fail__";
const SERVER_ERROR = { statusCode: 500, message: "Internal server error" };
const ACCESS_TOKEN_TTL_SECONDS = Number(process.env.STUB_ACCESS_TTL ?? 259_200);
const DAY = 86_400_000;
const START = Date.now();

const OPTIONAL_PROFILE_PARTS = [
  "hometownRegion",
  "gradeYear",
  "phone",
  "telegram",
  "instagram",
  "linkedin",
];
const REQUIRED_PROFILE_PARTS = [
  "bio",
  "region",
  "city",
  "school",
  "languages",
  "links",
  "joined",
  "activity",
];
const KNOWN_PROFILE_PARTS = [...OPTIONAL_PROFILE_PARTS, ...REQUIRED_PROFILE_PARTS];
const CONTACT_PROFILE_PARTS = ["phone", "telegram", "instagram", "linkedin"];

const DISTRICTS = [
  {
    id: "1726294",
    region: "tashkent-city",
    kind: "district",
    name: {
      uz: "Chilonzor tumani",
      ru: "Чиланзарский район",
      en: "Chilonzor District",
    },
  },
  {
    id: "1726266",
    region: "tashkent-city",
    kind: "district",
    name: {
      uz: "Yunusobod tumani",
      ru: "Юнусабадский район",
      en: "Yunusobod District",
    },
  },
  {
    id: "1718401",
    region: "samarkand",
    kind: "city",
    name: { uz: "Samarqand shahri", ru: "г. Самарканд", en: "Samarqand City" },
  },
];
const INSTITUTIONS = [
  {
    id: "school-1726294-45",
    type: "school",
    region: "tashkent-city",
    districtId: "1726294",
    name: { uz: "45-son maktab", ru: "Школа № 45", en: "School No. 45" },
  },
  {
    id: "school-osm-w2",
    type: "school",
    region: "tashkent-city",
    districtId: "1726294",
    name: {
      uz: "2-son akademik litsey",
      ru: "Академический лицей № 2",
      en: "Academic lyceum No. 2",
    },
  },
  {
    id: "university-q651133",
    type: "university",
    region: "tashkent-city",
    districtId: "1726266",
    name: {
      uz: "Oʻzbekiston milliy universiteti",
      ru: "Национальный университет Узбекистана",
      en: "National University of Uzbekistan",
    },
  },
];

const MAHALLAS = [
  {
    id: "mahalla-4021",
    districtId: "1726294",
    name: { uz: "Bunyodkor MFY", ru: "Bunyodkor MFY", en: "Bunyodkor MFY" },
  },
  {
    id: "mahalla-4022",
    districtId: "1726294",
    name: { uz: "Qatortol MFY", ru: "Qatortol MFY", en: "Qatortol MFY" },
  },
];

function findMahalla(id) {
  const listed = MAHALLAS.find((item) => item.id === id);
  if (listed) return listed;
  const match = /^mahalla-(\d{7})-other$/.exec(id);
  if (!match || !DISTRICTS.some((item) => item.id === match[1])) return null;
  return {
    id,
    districtId: match[1],
    name: { uz: "Boshqa mahalla", ru: "Другая махалля", en: "Other mahalla" },
  };
}

function numberedSchool(id) {
  const match = /^school-(\d{7})-([1-9]\d{0,2})$/.exec(id);
  if (!match || Number(match[2]) > 399) return null;
  const district = DISTRICTS.find((item) => item.id === match[1]);
  if (!district) return null;
  const number = Number(match[2]);
  return {
    id,
    type: "school",
    region: district.region,
    districtId: district.id,
    name: {
      uz: `${number}-son maktab`,
      ru: `Школа № ${number}`,
      en: `School No. ${number}`,
    },
  };
}

function entry(item) {
  return item ? { id: item.id, name: item.name } : null;
}

function resolvePlace(body, current) {
  const errors = {};
  const patch = {};
  if (body.districtId !== undefined) {
    const district = DISTRICTS.find((item) => item.id === body.districtId);
    if (!body.districtId) {
      Object.assign(patch, { districtId: null, district: null });
    } else if (!district) {
      errors.districtId = ["unknownDistrict"];
    } else {
      Object.assign(patch, {
        districtId: district.id,
        district: entry(district),
        region: district.region,
        city: district.name.uz,
      });
    }
  }
  if (!errors.districtId) {
    const districtId =
      patch.districtId !== undefined ? patch.districtId : (current?.districtId ?? null);
    const districtChanged = districtId !== (current?.districtId ?? null);
    if (body.mahallaId === undefined) {
      if (districtChanged) Object.assign(patch, { mahallaId: null, mahalla: null });
    } else if (!body.mahallaId) {
      Object.assign(patch, { mahallaId: null, mahalla: null });
    } else {
      const mahalla = findMahalla(body.mahallaId);
      if (!mahalla) errors.mahallaId = ["unknownMahalla"];
      else if (mahalla.districtId !== districtId)
        errors.mahallaId = ["mahallaOutsideDistrict"];
      else Object.assign(patch, { mahallaId: mahalla.id, mahalla: entry(mahalla) });
    }
  }
  if (body.educationType === "gap_year") {
    Object.assign(patch, {
      educationType: "gap_year",
      institutionId: null,
      institution: null,
      school: "",
      gradeYear: "",
    });
  } else if (body.educationType === null) {
    Object.assign(patch, {
      educationType: null,
      institutionId: null,
      institution: null,
    });
  } else if (body.institutionId) {
    const institution =
      INSTITUTIONS.find((item) => item.id === body.institutionId) ??
      numberedSchool(body.institutionId);
    if (!institution) errors.institutionId = ["unknownInstitution"];
    else if (body.educationType && institution.type !== body.educationType)
      errors.institutionId = ["institutionTypeMismatch"];
    else
      Object.assign(patch, {
        educationType: institution.type,
        institutionId: institution.id,
        institution: entry(institution),
        school: institution.name.uz,
      });
  } else if (body.educationType) {
    Object.assign(patch, { educationType: body.educationType });
    if (current?.educationType !== body.educationType)
      Object.assign(patch, { institutionId: null, institution: null });
  }
  return { errors, patch };
}

function normalizeHiddenParts(parts) {
  return OPTIONAL_PROFILE_PARTS.filter((part) => parts.includes(part));
}

function contactPublicationRequired(previouslyHidden, nextHidden) {
  return CONTACT_PROFILE_PARTS.some(
    (part) => previouslyHidden.includes(part) && !nextHidden.includes(part),
  );
}

function at(days, hour = 9) {
  const base = new Date(START);
  base.setUTCHours(hour - 5, 0, 0, 0);
  return new Date(base.getTime() + days * DAY).toISOString();
}

const organizations = {
  reading: {
    id: "org-reading",
    name: "Chilonzor Reading Corners",
    slug: "reading",
    logoUrl: null,
    verified: true,
  },
  green: {
    id: "org-green",
    name: "Green Corridor Group",
    slug: "green",
    logoUrl: null,
    verified: false,
  },
  desk: {
    id: "org-desk",
    name: "Volunteer Support Desk",
    slug: "desk",
    logoUrl: null,
    verified: true,
  },
  sport: {
    id: "org-sport",
    name: "City Sports Day Team",
    slug: "sport",
    logoUrl: null,
    verified: true,
  },
};

const opportunities = [
  {
    id: "opp-debate",
    publishedAt: at(-1, 10),
    slug: "city-youth-debate",
    kind: "competition",
    title: "City youth debate",
    description: "Take part in a moderated debate with other young people.",
    requirements: ["Be 15 or older"],
    organization: organizations.desk,
    region: "tashkent-city",
    city: "Tashkent",
    locationName: "Youth centre",
    format: "onsite",
    status: "open",
    startsAt: at(15, 10),
    endsAt: at(15, 14),
    applicationDeadline: at(8, 18),
    capacity: 16,
    estimatedTotalHours: null,
    accepted: 0,
    questions: [],
    sourcedByYvc: true,
  },
  {
    id: "opp-book-drive",
    publishedAt: at(-2, 10),
    imageUrl: "/logo/social/og-image-1200x630.png",
    slug: "winter-book-drive",
    title: "Winter book drive",
    description:
      "Sort donated books, label them and pack them for the reading corners.",
    requirements: ["Be 15 or older", "Free on the collection day"],
    organization: organizations.reading,
    region: "tashkent-city",
    city: "Tashkent",
    locationName: "Chilonzor library",
    format: "onsite",
    status: "open",
    startsAt: at(12, 10),
    endsAt: at(12, 14),
    applicationDeadline: at(5, 18),
    capacity: 20,
    estimatedTotalHours: 4,
    accepted: 4,
    questions: [
      {
        id: "q-why",
        prompt: "Why does this matter to you?",
        helpText: "Two or three sentences.",
        type: "long_text",
        required: true,
        maxLength: 600,
        options: null,
      },
    ],
    sourcedByYvc: true,
  },
  {
    id: "opp-riverbank",
    publishedAt: at(-3, 10),
    slug: "riverbank-clean-up",
    title: "Riverbank clean-up",
    description: "Gloves and bags are provided. Wear shoes you can get muddy.",
    requirements: [],
    organization: organizations.green,
    region: "samarkand",
    city: "Samarkand",
    locationName: null,
    format: "onsite",
    status: "open",
    startsAt: at(10, 8),
    endsAt: at(10, 12),
    applicationDeadline: at(2, 18),
    capacity: null,
    estimatedTotalHours: 4,
    accepted: 0,
    questions: [],
    sourcedByYvc: false,
  },
  {
    id: "opp-translation",
    publishedAt: at(-4, 10),
    slug: "remote-translation-support",
    title: "Remote translation support",
    description: "Work from home in your own time over two weeks.",
    requirements: ["Comfortable writing in two of the three languages"],
    organization: organizations.desk,
    region: "tashkent-region",
    city: null,
    locationName: null,
    format: "remote",
    status: "open",
    startsAt: at(14, 9),
    endsAt: null,
    applicationDeadline: at(7, 18),
    capacity: 10,
    estimatedTotalHours: 12,
    accepted: 2,
    questions: [
      {
        id: "q-pair",
        prompt: "Which language pair suits you best?",
        helpText: null,
        type: "single_select",
        required: true,
        maxLength: null,
        options: [
          { value: "uz-ru", label: "Uzbek and Russian" },
          { value: "uz-en", label: "Uzbek and English" },
          { value: "ru-en", label: "Russian and English" },
        ],
      },
      {
        id: "q-tools",
        prompt: "Which tools have you used?",
        helpText: null,
        type: "multi_select",
        required: false,
        maxLength: null,
        options: [
          { value: "docs", label: "Google Docs" },
          { value: "sheets", label: "Spreadsheets" },
        ],
      },
    ],
    sourcedByYvc: false,
  },
  {
    id: "opp-marathon",
    publishedAt: at(-5, 10),
    slug: "city-marathon-water-stations",
    title: "City marathon water stations",
    description: "Shifts of three hours. Breakfast provided.",
    requirements: ["Arrive by 6:30"],
    organization: organizations.sport,
    region: "tashkent-city",
    city: "Tashkent",
    locationName: "Navoiy Park",
    format: "onsite",
    status: "open",
    startsAt: at(3, 6),
    endsAt: at(3, 10),
    applicationDeadline: at(1, 18),
    capacity: 60,
    estimatedTotalHours: 4,
    accepted: 12,
    acceptanceMode: "automatic",
    questions: [],
    sourcedByYvc: true,
  },
  {
    id: "opp-read-aloud",
    publishedAt: at(-6, 10),
    slug: "read-aloud-day",
    title: "Read-aloud day",
    description: "Books are provided.",
    requirements: [],
    organization: organizations.reading,
    region: "fergana",
    city: "Fergana",
    locationName: null,
    format: "onsite",
    status: "open",
    startsAt: at(-1, 9),
    endsAt: at(-1, 12),
    applicationDeadline: at(-2, 18),
    capacity: 8,
    estimatedTotalHours: 3,
    accepted: 8,
    questions: [],
    sourcedByYvc: false,
  },
];

function serializeOpportunity(item, detail) {
  const spotsRemaining =
    item.capacity === null ? undefined : Math.max(0, item.capacity - item.accepted);
  const base = {
    id: item.id,
    kind: item.kind ?? "volunteering",
    slug: item.slug,
    title: item.title,
    organization: item.organization,
    region: item.region,
    city: item.city ?? undefined,
    format: item.format,
    status:
      spotsRemaining === 0
        ? "full"
        : item.status === "open" && new Date(item.applicationDeadline) <= new Date()
          ? "closed"
          : item.status,
    startsAt: item.startsAt,
    publishedAt: item.publishedAt,
    endsAt: item.endsAt ?? undefined,
    applicationDeadline: item.applicationDeadline,
    imageUrl: item.imageUrl ?? undefined,
    capacity: item.capacity ?? undefined,
    estimatedTotalHours: item.estimatedTotalHours ?? undefined,
    spotsRemaining,
    acceptanceMode: item.acceptanceMode ?? "manual",
  };
  if (!detail) return base;
  return {
    ...base,
    description: item.description,
    requirements: item.requirements,
    locationName: item.locationName ?? undefined,
    questions: item.questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      helpText: question.helpText ?? undefined,
      type: question.type,
      required: question.required,
      maxLength: question.maxLength ?? undefined,
      options: question.options ?? undefined,
    })),
    sourcedByYvc: item.sourcedByYvc,
  };
}

function applicable(item) {
  return item.status === "open" && new Date(item.applicationDeadline) > new Date();
}

const REQUIRED_PROFILE_FIELDS = [
  "fullName",
  "bio",
  "region",
  "district",
  "education",
  "gradeYear",
  "languages",
  "telegram",
];

function missingForApplying(state) {
  const profile = state.profile;
  const filled = (field) => {
    if (!profile) return false;
    if (field === "fullName") return profile.fullName.trim().length >= 2;
    if (field === "region") return Boolean(profile.region);
    if (field === "district") return Boolean(profile.districtId);
    if (field === "education")
      return (
        profile.educationType === "gap_year" ||
        (Boolean(profile.educationType) && Boolean(profile.institutionId))
      );
    if (field === "gradeYear")
      return (
        profile.educationType === "gap_year" || profile.gradeYear.trim().length > 0
      );
    if (field === "languages") return profile.languages.length > 0;
    return profile[field].trim().length > 0;
  };
  return [
    ...(state.account.usernameSource === "generated" ? ["username"] : []),
    ...REQUIRED_PROFILE_FIELDS.filter((field) => !filled(field)),
    ...(profile?.mahallaId ? [] : ["mahalla"]),
  ];
}

function refuseUnready(response, state) {
  const fields = missingForApplying(state);
  if (fields.length === 0) return false;
  send(response, 409, {
    code: state.profile ? "profileIncomplete" : "profileRequired",
    fields,
  });
  return true;
}

const CHECKPOINTS = [
  { key: "profile", group: "start", metric: "profileComplete", target: 1, xp: 50 },
];

function rewardHistory(state) {
  return CHECKPOINTS.flatMap((checkpoint) => {
    const claimedAt = state.checkpointsClaimed?.get(checkpoint.key);
    return claimedAt
      ? [
          {
            id: `reward-${checkpoint.key}`,
            key: checkpoint.key,
            xpAwarded: checkpoint.xp,
            claimedAt,
          },
        ]
      : [];
  });
}

const PROFILE_REWARD_LIMIT = 1000;

const PROFILE_REQUIRED = ["fullName", "bio", "region", "districtId", "telegram"];

function checkpointFacts(state) {
  const profile = state.profile;
  const complete =
    Boolean(state.account.avatarUrl) &&
    state.account.usernameSource !== "generated" &&
    profile !== null &&
    PROFILE_REQUIRED.every((field) => String(profile[field] ?? "").trim().length > 0) &&
    (profile.educationType === "gap_year" ||
      (Boolean(profile.institutionId) &&
        String(profile.gradeYear ?? "").trim().length > 0)) &&
    (profile.languages ?? []).length > 0;
  return { profileComplete: complete ? 1 : 0 };
}

function checkpointList(state) {
  state.checkpointsReached ??= new Map();
  state.checkpointsClaimed ??= new Map();
  state.profileRewardsClaimed ??= state.profileRewardsExhausted
    ? PROFILE_REWARD_LIMIT
    : 700;
  const remaining = PROFILE_REWARD_LIMIT - state.profileRewardsClaimed;
  const facts = checkpointFacts(state);
  const items = CHECKPOINTS.map((checkpoint) => {
    if (
      facts[checkpoint.metric] >= checkpoint.target &&
      !state.checkpointsReached.has(checkpoint.key)
    )
      state.checkpointsReached.set(checkpoint.key, at(-2, 9));
    const completedAt = state.checkpointsReached.get(checkpoint.key) ?? null;
    const claimed = state.checkpointsClaimed.has(checkpoint.key);
    return {
      key: checkpoint.key,
      group: checkpoint.group,
      target: checkpoint.target,
      progress:
        completedAt && (claimed || state.account.avatarUrl)
          ? checkpoint.target
          : Math.min(facts[checkpoint.metric], checkpoint.target),
      xp: checkpoint.xp,
      completedAt,
      claimedAt: state.checkpointsClaimed.get(checkpoint.key) ?? null,
      rewardState: claimed
        ? "claimed"
        : remaining === 0
          ? "exhausted"
          : completedAt && state.account.avatarUrl
            ? "ready"
            : "locked",
      rewardLimit: PROFILE_REWARD_LIMIT,
      rewardsRemaining: remaining,
      rewardReserved: claimed,
    };
  });
  const reached = items.filter((item) => item.completedAt !== null);
  return {
    items,
    claimingEnabled: true,
    completed: reached.length,
    total: items.length,
    claimed: reached.filter((item) => item.claimedAt).length,
    xpEarned: reached
      .filter((item) => item.claimedAt)
      .reduce((total, item) => total + item.xp, 0),
    xpClaimable: reached
      .filter((item) => item.rewardState === "ready")
      .reduce((total, item) => total + item.xp, 0),
    xpAvailable: CHECKPOINTS.reduce((total, item) => total + item.xp, 0),
  };
}

function currentNotifications(state) {
  const [reward] = checkpointList(state).items;
  return state.notifications.flatMap((item) => {
    if (item.kind !== "checkpoint.ready") return [item];
    if (!reward?.completedAt) return [];
    return [
      {
        ...item,
        data: {
          ...item.data,
          rewardState: reward.rewardState === "locked" ? "ready" : reward.rewardState,
        },
      },
    ];
  });
}

function freshAccount() {
  return {
    email: null,
    emailVerified: false,
    telegramIdentity: null,
    username: "dilnoza_k",
    usernameSource: "generated",
    usernameEditable: true,
    avatarUrl: null,
    authMethods: { telegram: false, google: false, password: false },
  };
}

function counterparty(displayName, authMethods) {
  return { displayName, authMethods };
}

function seededMergeRequests() {
  const asking = counterparty("Bekzod Rustamov", {
    telegram: true,
    google: true,
    password: false,
  });
  return [
    {
      id: "merge-incoming",
      status: "pending",
      direction: "incoming",
      requestedVia: "google",
      createdAt: at(0, 9),
      expiresAt: at(1, 9),
      counterparty: asking,
    },
    {
      id: "merge-reauth",
      status: "pending",
      direction: "incoming",
      requestedVia: "telegram",
      createdAt: at(0, 8),
      expiresAt: at(1, 8),
      counterparty: asking,
    },
    {
      id: "merge-expired",
      status: "pending",
      direction: "incoming",
      requestedVia: "password",
      createdAt: at(-1, 8),
      expiresAt: at(1, 7),
      counterparty: asking,
    },
  ];
}

function freshState() {
  return {
    account: { ...freshAccount(), usernameSource: "custom" },
    mergeRequests: seededMergeRequests(),
    connectStates: new Set(),
    googleConnectStates: new Set(),
    user: {
      id: "user-dilnoza",
      displayName: "Dilnoza Karimova",
      roles: ["volunteer"],
      createdAt: at(-40),
    },
    profile: {
      fullName: "Dilnoza Karimova",
      bio: "",
      school: "Academic lyceum No. 2",
      gradeYear: "2",
      region: "tashkent-city",
      city: "Tashkent",
      districtId: "1726294",
      district: entry(DISTRICTS[0]),
      mahallaId: MAHALLAS[0].id,
      mahalla: entry(MAHALLAS[0]),
      educationType: "school",
      institutionId: "school-osm-w2",
      institution: entry(INSTITUTIONS[1]),
      languages: ["uz", "ru", "en"],
      skills: ["translation", "reading aloud"],
      phone: "",
      phoneVerified: false,
      telegram: "dilnoza_k",
      instagram: "dilnoza.codes",
      linkedin: "https://www.linkedin.com/in/dilnoza-k",
      links: ["https://portfolio.example/dilnoza"],
      updatedAt: at(-3),
    },
    preferences: {
      notifyTelegram: true,
      notifyEmail: false,
      remindDeadlines: true,
      notifyDecisions: true,
      profileToOrganisers: true,
      levelPublic: false,
      publicProfileEnabled: true,
    },
    applications: [
      {
        id: "app-book-drive",
        status: "draft",
        opportunityId: "opp-book-drive",
        createdAt: at(-1, 20),
        updatedAt: at(-1, 20),
        submittedAt: null,
        reviewedAt: null,
        withdrawnAt: null,
        answers: [],
        profileSnapshot: null,
        reviewerNote: null,
        attendance: null,
      },
      {
        id: "app-riverbank",
        status: "accepted",
        opportunityId: "opp-riverbank",
        createdAt: at(-6, 19),
        updatedAt: at(-4, 11),
        submittedAt: at(-6, 19),
        reviewedAt: at(-4, 11),
        withdrawnAt: null,
        answers: [],
        profileSnapshot: {
          fullName: "Dilnoza Karimova",
          bio: "Student volunteer interested in community projects.",
          region: "tashkent-city",
          city: "Tashkent",
          school: "Academic lyceum No. 2",
          gradeYear: "2",
          languages: ["uz", "ru", "en"],
          skills: ["translation", "reading aloud"],
          phone: "",
          telegram: "dilnoza_k",
          links: [],
        },
        reviewerNote: null,
        attendance: {
          id: "attendance-riverbank",
          outcome: "awaiting_confirmation",
          scheduledHours: 4,
          confirmedHours: null,
          resolvedAt: null,
        },
      },
    ],
    saved: ["opp-riverbank", "opp-translation"],
    record: {
      counts: {
        attended: 5,
        acceptedResolved: 6,
        acceptedUnconfirmed: 1,
        standoutReviews: false,
      },
      level: "active",
      hours: 22,
      hoursVerified: true,
    },
    history: [
      {
        id: "h-riverbank",
        source: "attendance",
        opportunityTitle: "Riverbank clean-up",
        organization: "Green Tashkent Initiative",
        eventDate: at(10, 8),
        eventEndsAt: at(10, 12),
        outcome: "awaiting_confirmation",
        kind: "volunteering",
        applicationId: "app-riverbank",
        imageUrl: null,
      },
      {
        id: "h-read-aloud",
        source: "attendance",
        opportunityTitle: "Read-aloud day",
        organization: "Chilonzor Reading Corners",
        eventDate: at(-1, 9),
        eventEndsAt: at(-1, 12),
        outcome: "awaiting_confirmation",
        kind: "volunteering",
        hours: undefined,
        applicationId: null,
        imageUrl: null,
      },
      {
        id: "h-sorting",
        source: "attendance",
        opportunityTitle: "Winter clothing sorting day",
        organization: "Volunteer Support Desk",
        eventDate: at(-12, 9),
        eventEndsAt: at(-12, 13),
        outcome: "attended",
        kind: "volunteering",
        hours: 4,
        xpAwarded: 40,
        applicationId: "app-book-drive",
        imageUrl: "/logo/social/og-image-1200x630.png",
      },
      {
        id: "h-ideas",
        source: "attendance",
        opportunityTitle: "Youth Ideas Competition",
        organization: "Volunteer Support Desk",
        eventDate: at(-16, 10),
        eventEndsAt: at(-16, 17),
        outcome: "attended",
        kind: "competition",
        placement: "contributor",
        xpAwarded: 30,
        applicationId: null,
        imageUrl: null,
      },
      {
        id: "h-archive",
        source: "attendance",
        opportunityTitle: "Photo archive digitisation",
        organization: "Chilonzor Reading Corners",
        eventDate: at(-20, 9),
        eventEndsAt: at(-20, 15),
        outcome: "attended",
        kind: "volunteering",
        hours: 6,
        xpAwarded: 60,
        applicationId: null,
        imageUrl: null,
      },
      {
        id: "h-past-reading",
        source: "manual",
        opportunityTitle: "Neighborhood reading day",
        organization: "Chilonzor Reading Corners",
        eventDate: at(-45, 9),
        eventEndsAt: null,
        outcome: "attended",
        kind: "volunteering",
        hours: 2,
        xpAwarded: 0,
        countsTowardProgress: false,
        applicationId: null,
        imageUrl: null,
      },
    ],
    notifications: [
      {
        id: "00000000-0000-4000-8000-000000000091",
        kind: "application.reviewed",
        title: "Application update",
        body: "Your application status is now accepted.",
        data: {
          applicationId: "app-riverbank",
          userId: "user-dilnoza",
          status: "accepted",
        },
        readAt: null,
        createdAt: at(-4, 11),
      },
      {
        id: "n-received",
        kind: "application.submitted",
        title: "Application received",
        body: "Your application was submitted successfully.",
        data: { applicationId: "app-riverbank", volunteerId: "user-dilnoza" },
        readAt: at(-6, 20),
        createdAt: at(-6, 19),
      },
      {
        id: "n-archive",
        kind: "attendance.resolved",
        title: "Attendance update",
        body: "Your attendance was marked attended.",
        data: {
          attendanceId: "h-archive",
          userId: "user-dilnoza",
          outcome: "attended",
        },
        readAt: at(-19, 12),
        createdAt: at(-19, 12),
      },
      {
        id: "n-merge",
        kind: "account.merge.requested",
        title: "bekzod@example.org asked to join dilnoza@example.org",
        body: "Merge request merge-incoming is waiting.",
        data: null,
        readAt: at(-1, 20),
        createdAt: at(-1, 19),
      },
      {
        id: "n-level",
        kind: "level.reached",
        title: "New level reached",
        body: "You reached the Volunteer level with 10 verified volunteer hours.",
        data: {
          userId: "user-dilnoza",
          level: "volunteer",
          minHours: 10,
          verifiedHours: 10,
        },
        readAt: at(-12, 18),
        createdAt: at(-12, 17),
      },
      {
        id: "n-checkpoints",
        kind: "checkpoint.ready",
        title: "Reward ready to claim",
        body: 'You reached "Complete your profile". Claim 50 XP in Tasks.',
        data: {
          userId: "user-dilnoza",
          checkpoints: [{ key: "profile", xp: 50 }],
          xp: 50,
        },
        readAt: at(-2, 10),
        createdAt: at(-2, 9),
      },
    ],
  };
}

function newAccountState(email, fullName) {
  const state = freshState();
  state.user = {
    id: `user-new-${issued + 1}`,
    displayName: String(fullName ?? "").trim(),
    roles: ["volunteer"],
    createdAt: new Date().toISOString(),
  };
  state.account = {
    ...freshAccount(),
    email: email ?? null,
    username: `user_new_${issued + 1}`,
    usernameSource: "generated",
    authMethods: { telegram: false, google: false, password: true },
  };
  state.mergeRequests = [];
  state.legal = {
    version: LEGAL_VERSION,
    accepted: false,
    leaderboard: false,
    pendingOnboarding: true,
  };
  state.profile = null;
  state.applications = [];
  state.saved = [];
  state.record = {
    counts: {
      attended: 0,
      acceptedResolved: 0,
      acceptedUnconfirmed: 0,
      standoutReviews: false,
    },
    level: "newcomer",
    hours: 0,
    hoursVerified: true,
  };
  state.history = [];
  state.notifications = [];
  return state;
}

const sessions = new Map();
const legalAdmissions = new Map();
const LEGAL_VERSION = "2026-12-01";
const refreshTokens = new Map();
const pendingStates = new Set();
const googleChallenges = new Set();
const SEEDED_EMAIL = "dilnoza@example.org";
const SEEDED_PASSWORD = "seven purple lanterns";
const passwordAccounts = new Map([[SEEDED_EMAIL, SEEDED_PASSWORD]]);
let issued = 0;
let started = 0;
let challenged = 0;
let connectStarted = 0;
let connectChallenged = 0;
let merged = 0;

function issueSession(state) {
  issued += 1;
  const accessToken = `e2e-access-${issued}`;
  const refreshToken = `e2e-refresh-${issued}`;
  sessions.set(accessToken, state);
  refreshTokens.set(refreshToken, state);
  return {
    userId: state.user.id,
    accessToken,
    accessTokenExpiresAt: Math.floor(Date.now() / 1000) + ACCESS_TOKEN_TTL_SECONDS,
    displayName: state.user.displayName,
    roles: state.user.roles,
  };
}

function passwordState(email) {
  const state = freshState();
  state.account.email = email;
  state.account.authMethods.password = true;
  return state;
}

function requesterState() {
  const state = freshState();
  state.user = {
    id: "user-bekzod",
    displayName: "Bekzod Rustamov",
    roles: ["volunteer"],
    createdAt: at(-60),
  };
  state.profile = {
    ...state.profile,
    fullName: "Bekzod Rustamov",
    telegram: "bekzod_r",
  };
  state.account = {
    email: "bekzod@example.org",
    emailVerified: true,
    telegramIdentity: { username: "bekzod_r", linkedAt: at(-60) },
    username: "bekzod_r",
    usernameSource: "telegram",
    usernameEditable: true,
    avatarUrl: null,
    authMethods: { telegram: true, google: true, password: false },
  };
  state.mergeRequests = [];
  return state;
}

function serializeAccount(state) {
  return { id: state.user.id, authMethods: state.account.authMethods };
}

function connectionOutcome(state, provider, code) {
  if (code === "connect-conflict") {
    return { status: 409, body: { code: "accountConnectionConflict" } };
  }
  if (code === "connect-pending") {
    return { status: 409, body: { code: "accountMergeAlreadyPending" } };
  }
  if (code === "connect-unavailable") {
    return { status: 503, body: { code: "accountLinkingUnavailable" } };
  }
  if (code === "connect-already") {
    return {
      status: 200,
      body: { outcome: "alreadyLinked", account: serializeAccount(state) },
    };
  }
  if (code === "connect-approval") {
    merged += 1;
    const request = {
      id: `merge-outgoing-${merged}`,
      status: "pending",
      direction: "outgoing",
      requestedVia: provider,
      createdAt: new Date().toISOString(),
      expiresAt: at(1, 12),
      counterparty: counterparty("Bekzod Rustamov", {
        telegram: true,
        google: false,
        password: true,
      }),
    };
    state.mergeRequests.push(request);
    return {
      status: 200,
      body: { outcome: "approvalRequired", mergeRequest: request },
    };
  }

  if (provider === "telegram") {
    state.account.authMethods.telegram = true;
    state.account.telegramIdentity = {
      username: "dilnoza_k",
      linkedAt: new Date().toISOString(),
    };
  }
  if (provider === "google") {
    state.account.authMethods.google = true;
    state.account.email = state.account.email ?? "dilnoza@example.org";
  }
  return { status: 200, body: { outcome: "linked", account: serializeAccount(state) } };
}

function findMergeRequest(state, id) {
  return state.mergeRequests.find((candidate) => candidate.id === id);
}

function resolveMergeRequest(state, id, resolution) {
  const request = findMergeRequest(state, id);
  if (!request) return { status: 404, body: { code: "accountMergeRequestNotFound" } };
  if (request.status !== "pending") {
    return { status: 409, body: { code: "accountMergeRequestNotPending" } };
  }
  if (id === "merge-expired" || new Date(request.expiresAt) <= new Date()) {
    request.status = "expired";
    return { status: 409, body: { code: "accountMergeRequestExpired" } };
  }
  if (resolution === "cancel" && request.direction !== "outgoing") {
    return { status: 409, body: { code: "accountMergeRequestNotPending" } };
  }
  if (resolution !== "cancel" && request.direction !== "incoming") {
    return { status: 409, body: { code: "accountMergeRequestNotPending" } };
  }
  if (resolution === "approve" && id === "merge-reauth") {
    return { status: 403, body: { code: "recentAuthenticationRequired" } };
  }

  request.status =
    resolution === "approve"
      ? "completed"
      : resolution === "reject"
        ? "rejected"
        : "cancelled";
  request.decidedAt = new Date().toISOString();
  if (resolution === "approve") request.completedAt = request.decidedAt;

  if (resolution !== "approve") return { status: 200, body: { request } };

  return {
    status: 200,
    body: { outcome: "merged", request, session: issueSession(requesterState()) },
  };
}

function serializeApplication(state, item, detail) {
  const opportunity = opportunities.find(
    (candidate) => candidate.id === item.opportunityId,
  );
  const summary = {
    id: item.id,
    status: item.status,
    opportunity: serializeOpportunity(opportunity, false),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    submittedAt: item.submittedAt ?? undefined,
    reviewedAt: item.reviewedAt ?? undefined,
    withdrawnAt: item.withdrawnAt ?? undefined,
    attendance: item.attendance ?? undefined,
  };
  if (!detail) return summary;
  return {
    ...summary,
    answers: item.answers,
    profileSnapshot: item.profileSnapshot ?? undefined,
    reviewerNote: item.reviewerNote ?? undefined,
  };
}

function validateAnswers(opportunity, answers, requireComplete) {
  const errors = {};
  const byId = new Map(
    opportunity.questions.map((question) => [question.id, question]),
  );
  for (const key of Object.keys(answers)) {
    if (!byId.has(key)) errors[`answers.${key}`] = ["Unknown question"];
  }
  for (const question of opportunity.questions) {
    const value = answers[question.id];
    const empty = value === undefined || value === "" || value.length === 0;
    if (requireComplete && question.required && empty) {
      errors[`answers.${question.id}`] = ["Answer is required"];
      continue;
    }
    if (value === undefined) continue;
    const multi = question.type === "multi_select";
    if ((multi && !Array.isArray(value)) || (!multi && Array.isArray(value))) {
      errors[`answers.${question.id}`] = ["Answer has the wrong type"];
    }
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

const leaderboardRoster = Array.from({ length: 29 }, (_, index) => ({
  displayName: `Volunteer ${String(index + 1).padStart(2, "0")}`,
  username: `volunteer_${String(index + 1).padStart(2, "0")}`,
  avatarUrl: null,
  profileVisible: true,
  xp: 3000 - index * 90,
}));

const VIEWER_XP = 320;

const LEVEL_LADDER = [
  { key: "newcomer", minHours: 0 },
  { key: "volunteer", minHours: 10 },
  { key: "supervisor", minHours: 50 },
  { key: "coordinator", minHours: 100 },
  { key: "leader", minHours: 250 },
];

function levelOfHours(hours) {
  return LEVEL_LADDER.filter((step) => step.minHours <= hours).at(-1).key;
}

function progressOf(state) {
  const verifiedHours = Math.max(0, state.record.hours ?? 0);
  const index = LEVEL_LADDER.findIndex(
    (step) => step.key === levelOfHours(verifiedHours),
  );
  const next = LEVEL_LADDER[index + 1] ?? null;
  const viewer = GENERATED_USERNAME.test(state.account.username)
    ? null
    : leaderboard(state, new URLSearchParams()).viewer;
  return {
    verifiedHours,
    xp: viewer?.xp ?? 0,
    rank: viewer?.rank ?? null,
    level: LEVEL_LADDER[index].key,
    nextLevel: next
      ? {
          ...next,
          hoursToGo: Math.round((next.minHours - verifiedHours) * 100) / 100,
        }
      : null,
    levels: LEVEL_LADDER,
  };
}
const VOLUNTEERS_WITHOUT_HANDLE = 12;
const GENERATED_USERNAME = /^user_[0-9a-f]{20}$/;

function leaderboard(state, query) {
  const viewerRow = {
    displayName: state.user.displayName,
    username: state.account.username,
    avatarUrl: state.account.avatarUrl,
    profileVisible: state.preferences.publicProfileEnabled,
    xp: VIEWER_XP,
  };
  const joined = state.legal?.leaderboard !== false;
  const rows = [...leaderboardRoster, ...(joined ? [viewerRow] : [])]
    .sort((a, b) => b.xp - a.xp || a.username.localeCompare(b.username))
    .map((row, index) => ({
      rank: index + 1,
      ...row,
      isCurrentUser: row.username === state.account.username,
    }));

  const page = Math.max(1, Number(query.get("page") ?? 1));
  const pageSize = Math.max(1, Number(query.get("pageSize") ?? 25));
  const offset = (page - 1) * pageSize;

  return {
    items: rows.slice(offset, offset + pageSize),
    page,
    pageSize,
    total: rows.length,
    volunteerTotal: rows.length + VOLUNTEERS_WITHOUT_HANDLE,
    viewer: (() => {
      const row = rows.find((candidate) => candidate.isCurrentUser);
      if (!row) return { ...viewerRow, rank: null };
      return row
        ? {
            rank: row.rank,
            displayName: row.displayName,
            username: row.username,
            avatarUrl: row.avatarUrl,
            profileVisible: row.profileVisible,
            xp: row.xp,
          }
        : null;
    })(),
    scoring: {
      attendedEventXp: 50,
      confirmedHourXp: 10,
      rounding: "nearest-total",
      defaults: {
        xpPerHour: 10,
        xpWinner: 50,
        xpContributor: 30,
        xpAttendee: 10,
        xpNoShowPenalty: 10,
      },
    },
  };
}

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(body === undefined ? "" : JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function listOpportunities(query) {
  const q = (query.get("q") ?? "").toLowerCase();
  const region = query.get("region");
  const format = query.get("format");
  const kind = query.get("kind");
  const openOnly = query.get("openOnly") === "true";
  const sort = query.get("sort") ?? "deadline";
  const page = Number(query.get("page") ?? 1);
  const pageSize = Number(query.get("pageSize") ?? 12);

  let items = opportunities.filter(
    (item) =>
      (!q ||
        `${item.title} ${item.description} ${item.organization.name}`
          .toLowerCase()
          .includes(q)) &&
      (!region || item.region === region) &&
      (!format || item.format === format) &&
      (!kind || (item.kind ?? "volunteering") === kind) &&
      (!openOnly || applicable(item)),
  );
  const time = (item) =>
    new Date(sort === "startDate" ? item.startsAt : item.applicationDeadline).getTime();
  items = items.sort((a, b) => {
    const openA = applicable(a) ? 0 : 1;
    const openB = applicable(b) ? 0 : 1;
    return (
      openA - openB ||
      (sort === "newest"
        ? new Date(b.publishedAt) - new Date(a.publishedAt)
        : time(a) - time(b))
    );
  });
  const offset = (page - 1) * pageSize;
  return {
    items: items
      .slice(offset, offset + pageSize)
      .map((item) => serializeOpportunity(item, false)),
    page,
    pageSize,
    total: items.length,
  };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);
  const method = request.method ?? "GET";
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const writes = ["POST", "PUT", "PATCH"].includes(method);
  const json = request.headers["content-type"]?.startsWith("application/json");
  const body = writes && json ? await readJson(request) : {};
  if (writes && !json) {
    for await (const _chunk of request) void _chunk;
  }

  if (path === "/" || path === "/health/live")
    return send(response, 200, { status: "ok" });
  if (FAIL_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)))
    return send(response, 500, SERVER_ERROR);

  if (path === "/auth/telegram/authorize" && method === "POST") {
    started += 1;
    const state = `e2e-state-${String(started).padStart(4, "0")}-minted-by-the-stub`;
    pendingStates.add(state);
    const authorizationUrl = `http://127.0.0.1:${PORT}/oauth/auth?state=${encodeURIComponent(state)}`;
    return send(response, 201, { authorizationUrl, state, expiresAt: at(0, 23) });
  }
  if (path === "/oauth/auth" && method === "GET") {
    const callback = new URL("/api/auth/telegram/callback", APP_URL);
    callback.searchParams.set("code", "e2e-code");
    callback.searchParams.set("state", url.searchParams.get("state") ?? "");
    response.writeHead(302, { location: callback.toString() });
    return response.end();
  }
  if (path === "/auth/telegram/callback" && method === "POST") {
    if (!pendingStates.delete(body.state))
      return send(response, 401, { code: "invalidLoginState" });
    if (body.code === "no-phone") return send(response, 403, { code: "phoneRequired" });
    if (
      ![
        "e2e-code",
        "e2e-profile-exhausted",
        "e2e-session-ends-on-write",
        "e2e-legacy-place",
        "e2e-no-mahalla",
      ].includes(body.code)
    )
      return send(response, 401, { code: "invalidAuthorizationCode" });
    const opened = freshState();
    if (body.code === "e2e-profile-exhausted") {
      opened.profile.bio = "A complete volunteer profile.";
      opened.profileRewardsExhausted = true;
      opened.account.avatarUrl = `http://127.0.0.1:${PORT}/avatar.webp`;
    }
    if (body.code === "e2e-session-ends-on-write") opened.endsOnWrite = true;
    if (body.code === "e2e-legacy-place") {
      Object.assign(opened.profile, {
        bio: "I help at city events.",
        city: "Chilonzor",
        school: "45-maktab",
        districtId: null,
        district: null,
        mahallaId: null,
        mahalla: null,
        educationType: null,
        institutionId: null,
        institution: null,
      });
    }
    if (body.code === "e2e-no-mahalla") {
      Object.assign(opened.profile, {
        bio: "I help at city events.",
        mahallaId: null,
        mahalla: null,
      });
    }
    opened.account.authMethods.telegram = true;
    opened.account.telegramIdentity = { username: "dilnoza_k", linkedAt: at(-40) };
    opened.account.usernameSource = "telegram";
    opened.account.usernameEditable = true;
    return send(response, 201, issueSession(opened));
  }
  if (path === "/oauth/connect" && method === "GET") {
    const callback = new URL("/api/auth/connect/telegram/callback", APP_URL);
    callback.searchParams.set("code", url.searchParams.get("code") ?? "connect-link");
    callback.searchParams.set("state", url.searchParams.get("state") ?? "");
    response.writeHead(302, { location: callback.toString() });
    return response.end();
  }
  if (path === "/auth/google/challenge" && method === "POST") {
    challenged += 1;
    const suffix = String(challenged).padStart(4, "0");
    const state = `e2e-google-state-${suffix}-minted-by-the-stub`;
    googleChallenges.add(state);
    return send(response, 201, {
      state,
      nonce: `e2e-google-nonce-${suffix}-minted`,
      expiresAt: at(0, 23),
    });
  }
  if (path === "/auth/google/complete" && method === "POST") {
    if (!googleChallenges.delete(body.state))
      return send(response, 401, { code: "invalidGoogleState" });
    if (body.credential !== "e2e-google-id-token")
      return send(response, 401, { code: "invalidGoogleCredential" });
    const opened = freshState();
    opened.account.email = SEEDED_EMAIL;
    opened.account.emailVerified = true;
    opened.account.authMethods.google = true;
    return send(response, 200, issueSession(opened));
  }
  if (path === "/legal/admissions" && method === "POST") {
    if (
      body.version !== LEGAL_VERSION ||
      body.accepted !== true ||
      !["uz", "ru", "en"].includes(body.locale)
    )
      return send(response, 422, { code: "validationFailed" });
    const token = randomUUID() + randomUUID();
    legalAdmissions.set(token, body);
    return send(response, 201, {
      token,
      expiresAt: new Date(Date.now() + 1800000).toISOString(),
    });
  }
  if (path === "/auth/password/signup" && method === "POST") {
    if (body.admissionToken && !legalAdmissions.delete(body.admissionToken))
      return send(response, 403, { code: "legalConsentRequired" });
    if (body.email === SEEDED_EMAIL)
      return send(response, 409, { code: "emailUnavailable" });
    if (String(body.password ?? "").length < 15)
      return send(response, 422, { code: "weakPassword" });
    passwordAccounts.set(body.email, body.password);
    return send(response, 201, {
      ...issueSession(newAccountState(body.email, body.fullName)),
      isNewUser: true,
    });
  }
  if (path === "/auth/password/login" && method === "POST") {
    if (passwordAccounts.get(body.email) !== body.password) {
      return send(response, 401, { code: "invalidCredentials" });
    }
    return send(response, 200, issueSession(passwordState(body.email)));
  }
  if (path === "/auth/refresh" && method === "POST") {
    const state = refreshTokens.get(body.refreshToken);
    if (!state) return send(response, 401, { code: "invalidRefreshToken" });
    refreshTokens.delete(body.refreshToken);
    return send(response, 201, issueSession(state));
  }
  if (path === "/past-events" && method === "GET")
    return send(response, 200, {
      items: [
        {
          id: "past-event-reading-day",
          title: "Neighborhood reading day",
          eventDate: at(-45, 9).slice(0, 10),
          organization: organizations.reading,
          volunteers: 12,
          hours: 30.5,
        },
      ],
      page: 1,
      pageSize: Number(url.searchParams.get("pageSize") ?? 12),
      total: 1,
    });
  if (path === "/opportunities" && method === "GET")
    return url.searchParams.get("q") === FAILING_SEARCH
      ? send(response, 500, SERVER_ERROR)
      : send(response, 200, listOpportunities(url.searchParams));
  if (path.startsWith("/opportunities/") && method === "GET") {
    const item = opportunities.find(
      (candidate) => candidate.slug === path.slice("/opportunities/".length),
    );
    return item
      ? send(response, 200, serializeOpportunity(item, true))
      : send(response, 404, { code: "opportunityNotFound" });
  }

  if (path === "/directories/districts" && method === "GET") {
    return send(response, 200, { items: DISTRICTS });
  }
  if (path === "/directories/mahallas" && method === "GET") {
    const districtId = url.searchParams.get("districtId") ?? "";
    if (!/^\d{7}$/.test(districtId))
      return send(response, 422, {
        code: "validationFailed",
        errors: { districtId: ["matches"] },
      });
    return send(response, 200, {
      items: MAHALLAS.filter((item) => item.districtId === districtId),
    });
  }
  if (path === "/directories/institutions" && method === "GET") {
    const type = url.searchParams.get("type");
    const districtId = url.searchParams.get("districtId");
    if (type === "school" && !districtId && !url.searchParams.get("region"))
      return send(response, 422, {
        code: "validationFailed",
        errors: { districtId: ["districtOrRegionRequired"] },
      });
    return send(response, 200, {
      items: INSTITUTIONS.filter(
        (item) => item.type === type && (!districtId || item.districtId === districtId),
      ),
    });
  }
  const token = (request.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const state = sessions.get(token);
  if (!state) return send(response, 401, { code: "unauthenticated" });
  if (state.endsOnWrite && method !== "GET") {
    sessions.delete(token);
    return send(response, 401, { code: "unauthenticated" });
  }

  state.legal ??= { version: LEGAL_VERSION, accepted: true, leaderboard: true };
  state.legalRequests ??= [];
  const legalState = () => ({
    ...state.legal,
    leaderboard: state.legal.accepted && state.legal.leaderboard,
    publicProfile: state.legal.accepted && state.preferences.publicProfileEnabled,
  });
  if (path === "/me/legal" && method === "GET")
    return send(response, 200, legalState());
  if (path === "/me/legal/requests" && method === "GET")
    return send(response, 200, { items: [...state.legalRequests].reverse() });
  if (path === "/me/legal/accept" && method === "POST") {
    if (body.version !== LEGAL_VERSION || body.accepted !== true)
      return send(response, 422, { code: "validationFailed" });
    state.legal.accepted = true;
    state.legal.pendingOnboarding = false;
    state.legal.leaderboard = body.leaderboard === true;
    state.preferences.publicProfileEnabled = true;
    return send(response, 201, { id: state.user.id, status: "accepted" });
  }
  if (path === "/me/legal/choices" && method === "PUT") {
    if (!state.legal.accepted)
      return send(response, 403, { code: "legalConsentRequired" });
    if (typeof body.leaderboard === "boolean")
      state.legal.leaderboard = body.leaderboard;
    if (body.publicProfile === false)
      return send(response, 403, { code: "publicationRequired" });
    return send(response, 200, legalState());
  }
  if (path === "/me/legal/requests" && method === "POST") {
    const item = {
      id: randomUUID(),
      kind: body.kind,
      message: body.message,
      status: "open",
      resolution: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    state.legalRequests.push(item);
    if (["withdrawal", "erasure"].includes(body.kind)) {
      state.legal.accepted = false;
      state.legal.leaderboard = false;
      state.preferences.publicProfileEnabled = false;
    }
    return send(response, 201, { id: item.id, status: item.status });
  }
  const pendingAllowed =
    state.legal.pendingOnboarding &&
    ((method === "GET" && ["/me", "/profile"].includes(path)) ||
      (method === "PUT" && ["/me/username", "/profile"].includes(path)));
  if (
    !state.legal.accepted &&
    !pendingAllowed &&
    !path.startsWith("/me/legal") &&
    path !== "/auth/logout"
  )
    return send(response, 403, { code: "legalConsentRequired" });
  if (path === "/auth/logout" && method === "POST") {
    sessions.delete(token);
    return send(response, 201, { loggedOut: true });
  }
  if (path === "/reports" && method === "POST") {
    state.reports ??= new Map();
    state.reportFailures ??= new Set();
    if (
      String(body.description).startsWith("__fail_once__") &&
      !state.reportFailures.has(body.submissionId)
    ) {
      state.reportFailures.add(body.submissionId);
      return send(response, 503, { code: "server" });
    }
    if (!state.reports.has(body.submissionId))
      state.reports.set(body.submissionId, {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      });
    return send(response, 201, state.reports.get(body.submissionId));
  }
  if (path === "/auth/password/change" && method === "POST") {
    const currentEmail = state.account.email;
    if (state.account.authMethods.password) {
      if (!currentEmail || passwordAccounts.get(currentEmail) !== body.currentPassword)
        return send(response, 401, { code: "invalidCredentials" });
      if (body.newPassword === body.currentPassword)
        return send(response, 422, { code: "passwordUnchanged" });
    } else {
      const requestedEmail = currentEmail ?? body.email;
      if (!requestedEmail) return send(response, 422, { code: "emailRequired" });
      if (passwordAccounts.has(requestedEmail) && requestedEmail !== currentEmail)
        return send(response, 409, { code: "emailAlreadyRegistered" });
      state.account.email = requestedEmail;
      state.account.authMethods.password = true;
    }
    passwordAccounts.set(state.account.email, body.newPassword);
    return send(response, 200, issueSession(state));
  }
  if (path === "/leaderboard" && method === "GET") {
    return send(response, 200, leaderboard(state, url.searchParams));
  }
  const publicProfileMatch = /^\/public\/profiles\/([^/]+)$/.exec(path);
  if (publicProfileMatch && method === "GET") {
    const username = decodeURIComponent(publicProfileMatch[1]).toLowerCase();
    const rosterEntry = leaderboardRoster.find((row) => row.username === username);
    const isViewer = username === state.account.username;
    if (!rosterEntry && !isViewer) {
      return send(response, 404, { code: "publicProfileNotFound" });
    }
    if (isViewer && !state.preferences.publicProfileEnabled) {
      return send(response, 404, { code: "publicProfileNotFound" });
    }
    const profile = isViewer ? state.profile : null;
    const hidden = new Set(profile?.hiddenFields ?? []);
    const shown = (part, value, empty) => (hidden.has(part) ? empty : value);
    const activity = isViewer
      ? state.history
          .filter((item) => item.outcome === "attended")
          .map((item) => ({
            id: item.id,
            source: item.source ?? "attendance",
            kind: item.kind,
            title: item.opportunityTitle,
            organization: item.organization,
            eventDate: item.eventDate.slice(0, 10),
            hours: item.hours ?? null,
            placement: item.placement ?? null,
            xpAwarded: item.xpAwarded ?? 0,
            countsTowardProgress: item.countsTowardProgress ?? true,
          }))
      : [
          {
            id: "roster-cleanup",
            source: "attendance",
            kind: "volunteering",
            title: "Riverside cleanup",
            organization: "Volunteer Support Desk",
            eventDate: at(-30, 9).slice(0, 10),
            hours: 3,
            placement: null,
            xpAwarded: 30,
            countsTowardProgress: true,
          },
        ];
    return send(response, 200, {
      displayName: profile?.fullName ?? rosterEntry.displayName,
      username,
      avatarUrl: isViewer ? state.account.avatarUrl : rosterEntry.avatarUrl,
      bio: profile?.bio ?? "Community volunteer and student.",
      region: profile?.region ?? "tashkent-city",
      city: profile?.city ?? "Tashkent",
      district: profile ? (profile.district ?? null) : entry(DISTRICTS[0]),
      school: profile?.school ?? "Academic lyceum No. 2",
      educationType: profile ? (profile.educationType ?? null) : "school",
      institution: profile ? (profile.institution ?? null) : entry(INSTITUTIONS[1]),
      gradeYear: shown("gradeYear", profile?.gradeYear ?? "2", ""),
      languages: profile?.languages ?? ["uz", "ru", "en"],
      phone: shown("phone", profile?.phone || "+998 90 123 45 67", ""),
      telegram: shown("telegram", profile?.telegram ?? username, ""),
      instagram: shown("instagram", profile?.instagram ?? "volontyorlar.uz", ""),
      linkedin: shown(
        "linkedin",
        profile?.linkedin ?? "https://www.linkedin.com/in/volontyorlar-uz",
        "",
      ),
      links: profile?.links ?? ["https://portfolio.example/volunteer"],
      joinedAt: state.user.createdAt,
      level: isViewer ? progressOf(state).level : "volunteer",
      xp: isViewer ? VIEWER_XP : rosterEntry.xp,
      stats: {
        attendedEvents: isViewer ? state.record.counts.attended : 5,
        confirmedHours: isViewer ? (state.record.hours ?? 0) : 18,
      },
      pastEvents: activity
        .filter((item) => item.source === "manual")
        .map((item) => ({
          id: item.id,
          title: item.title,
          organization: item.organization,
          eventDate: item.eventDate,
          hours: item.hours ?? 0,
          xpAwarded: item.xpAwarded,
          countsTowardProgress: item.countsTowardProgress,
        })),
      activity,
      rewards: isViewer ? rewardHistory(state) : [],
    });
  }
  if (path === "/me/username" && method === "PUT") {
    const requested = String(body.username ?? "");
    if (!/^[a-z0-9_]{5,32}$/.test(requested)) {
      return send(response, 422, {
        code: "validationFailed",
        errors: { username: ["usernameCharacters"] },
      });
    }
    if (GENERATED_USERNAME.test(requested)) {
      return send(response, 409, { code: "usernameReserved" });
    }
    if (leaderboardRoster.some((row) => row.username === requested)) {
      return send(response, 409, { code: "usernameUnavailable" });
    }
    if (
      ["leaderboard", "settings", "profile", "profiles", "admin"].includes(requested)
    ) {
      return send(response, 409, { code: "usernameReserved" });
    }
    state.account.username = requested;
    state.account.usernameSource = "custom";
    state.account.usernameEditable = true;
    return send(response, 200, {
      username: requested,
      usernameSource: "custom",
      usernameEditable: true,
    });
  }
  if (path === "/me" && method === "GET") {
    return send(response, 200, {
      ...state.user,
      email: state.account.email ?? null,
      emailVerified: state.account.emailVerified,
      username: state.account.username,
      usernameSource: state.account.usernameSource,
      usernameEditable: state.account.usernameEditable,
      avatarUrl: state.account.avatarUrl,
      publicProfileEnabled: state.preferences.publicProfileEnabled,
      authMethods: state.account.authMethods,
      telegramIdentity: state.account.telegramIdentity,
      preferences: state.preferences,
    });
  }

  if (path === "/me/account-connections/telegram/authorize" && method === "POST") {
    connectStarted += 1;
    const connectState = `e2e-connect-state-${String(connectStarted).padStart(4, "0")}-minted-by-the-stub`;
    state.connectStates.add(connectState);
    return send(response, 201, {
      authorizationUrl: `http://127.0.0.1:${PORT}/oauth/connect?state=${encodeURIComponent(connectState)}`,
      state: connectState,
      expiresAt: at(0, 23),
    });
  }
  if (path === "/me/account-connections/telegram/complete" && method === "POST") {
    if (!state.connectStates.delete(body.state)) {
      return send(response, 401, { code: "invalidLoginState" });
    }
    const outcome = connectionOutcome(state, "telegram", body.code);
    return send(response, outcome.status, outcome.body);
  }
  if (path === "/me/account-connections/google/challenge" && method === "POST") {
    connectChallenged += 1;
    const suffix = String(connectChallenged).padStart(4, "0");
    const connectState = `e2e-connect-google-${suffix}-minted-by-the-stub`;
    state.googleConnectStates.add(connectState);
    return send(response, 201, {
      state: connectState,
      nonce: `e2e-connect-nonce-${suffix}-minted`,
      expiresAt: at(0, 23),
    });
  }
  if (path === "/me/account-connections/google/complete" && method === "POST") {
    if (!state.googleConnectStates.delete(body.state)) {
      return send(response, 401, { code: "invalidGoogleState" });
    }
    const outcome = connectionOutcome(state, "google", body.credential);
    return send(response, outcome.status, outcome.body);
  }
  if (path === "/me/account-connections/password/verify" && method === "POST") {
    if (!body.email || !body.password) {
      return send(response, 422, { code: "validationFailed" });
    }
    if (passwordAccounts.get(body.email) !== body.password) {
      return send(response, 401, { code: "invalidCredentials" });
    }
    const outcome = connectionOutcome(
      state,
      "password",
      body.email === SEEDED_EMAIL ? "connect-approval" : "connect-link",
    );
    if (outcome.body.outcome === "linked") {
      state.account.email = body.email;
      state.account.authMethods.password = true;
      outcome.body.account = serializeAccount(state);
    }
    return send(response, outcome.status, outcome.body);
  }
  if (path === "/me/account-merge-requests" && method === "GET") {
    const pending = state.mergeRequests.filter(
      (request) =>
        request.status === "pending" && new Date(request.expiresAt) > new Date(),
    );
    return send(response, 200, {
      incoming: pending.filter((request) => request.direction === "incoming"),
      outgoing: pending.filter((request) => request.direction === "outgoing"),
    });
  }
  const mergeMatch =
    /^\/me\/account-merge-requests\/([^/]+)(?:\/(approve|reject|cancel))?$/.exec(path);
  if (mergeMatch) {
    const [, id, resolution] = mergeMatch;
    if (!resolution && method === "GET") {
      const request = findMergeRequest(state, id);
      return request
        ? send(response, 200, request)
        : send(response, 404, { code: "accountMergeRequestNotFound" });
    }
    if (resolution && method === "POST") {
      const outcome = resolveMergeRequest(state, id, resolution);
      return send(response, outcome.status, outcome.body);
    }
  }
  if (path === "/me/preferences" && method === "GET")
    return send(response, 200, state.preferences);
  if (path === "/me/preferences" && method === "PUT") {
    Object.assign(state.preferences, body);
    return send(response, 200, state.preferences);
  }
  if (path === "/me/avatar" && method === "PUT") {
    state.account.avatarUrl = `http://127.0.0.1:${PORT}/avatar.webp`;
    return send(response, 200, { avatarUrl: state.account.avatarUrl });
  }
  if (path === "/me/avatar" && method === "DELETE") {
    state.account.avatarUrl = null;
    return send(response, 200, { avatarUrl: null });
  }
  if (path === "/profile/place" && method === "PUT") {
    if (!state.profile) return send(response, 404, { code: "profileNotFound" });
    const { errors, patch } = resolvePlace(body, state.profile);
    if (Object.keys(errors).length > 0)
      return send(response, 422, { code: "validationFailed", errors });
    state.profile = {
      ...state.profile,
      ...patch,
      gradeYear: patch.gradeYear ?? body.gradeYear ?? state.profile.gradeYear,
      updatedAt: new Date().toISOString(),
    };
    return send(response, 200, state.profile);
  }
  if (path === "/profile" && method === "GET") {
    return state.profile
      ? send(response, 200, state.profile)
      : send(response, 404, { code: "profileNotFound" });
  }
  if (path === "/profile" && method === "PUT") {
    if (typeof body.fullName !== "string" || body.fullName.trim().length < 2) {
      return send(response, 422, {
        code: "validationFailed",
        errors: { fullName: ["fullName must be longer than or equal to 2 characters"] },
      });
    }
    if (
      body.hiddenFields !== undefined &&
      !(
        Array.isArray(body.hiddenFields) &&
        body.hiddenFields.every((part) => KNOWN_PROFILE_PARTS.includes(part))
      )
    ) {
      return send(response, 422, {
        code: "validationFailed",
        errors: { hiddenFields: ["each value in hiddenFields must be a known part"] },
      });
    }
    if (
      body.hiddenFields !== undefined &&
      !body.confirmContactPublication &&
      contactPublicationRequired(
        state.profile ? (state.profile.hiddenFields ?? []) : ["phone"],
        body.hiddenFields,
      )
    ) {
      return send(response, 400, {
        code: "profileContactConfirmationRequired",
        errors: { hiddenFields: ["profileContactConfirmationRequired"] },
      });
    }
    const malformed = {
      ...(body.phone && !/^\+[1-9]\d{7,14}$/.test(body.phone)
        ? { phone: ["phone must match /^$|^\\+[1-9]\\d{7,14}$/ regular expression"] }
        : {}),
      ...(body.telegram && !/^[A-Za-z0-9_]{5,32}$/.test(body.telegram)
        ? {
            telegram: [
              "telegram must match /^$|^[A-Za-z0-9_]{5,32}$/ regular expression",
            ],
          }
        : {}),
    };
    if (Object.keys(malformed).length > 0) {
      return send(response, 422, { code: "validationFailed", errors: malformed });
    }
    const place = resolvePlace(body, state.profile);
    if (Object.keys(place.errors).length > 0)
      return send(response, 422, { code: "validationFailed", errors: place.errors });
    const profileBody = { ...body };
    delete profileBody.confirmContactPublication;
    for (const key of ["districtId", "educationType", "institutionId"])
      delete profileBody[key];
    state.profile = {
      ...(state.profile ?? { hiddenFields: ["phone"] }),
      ...profileBody,
      ...place.patch,
      ...(body.hiddenFields === undefined
        ? {}
        : { hiddenFields: normalizeHiddenParts(body.hiddenFields) }),
      fullName: body.fullName.trim(),
      phoneVerified: false,
      updatedAt: new Date().toISOString(),
    };
    state.user.displayName = state.profile.fullName;
    return send(response, 200, state.profile);
  }
  if (path === "/profile/visibility" && method === "PUT") {
    if (
      !Array.isArray(body.hiddenFields) ||
      !body.hiddenFields.every((part) => KNOWN_PROFILE_PARTS.includes(part))
    ) {
      return send(response, 422, {
        code: "validationFailed",
        errors: { hiddenFields: ["each value in hiddenFields must be a known part"] },
      });
    }
    if (!state.profile) return send(response, 404, { code: "profileNotFound" });
    const hiddenFields = normalizeHiddenParts(body.hiddenFields);
    if (
      !body.confirmContactPublication &&
      contactPublicationRequired(state.profile.hiddenFields ?? [], hiddenFields)
    ) {
      return send(response, 400, {
        code: "profileContactConfirmationRequired",
        errors: { hiddenFields: ["profileContactConfirmationRequired"] },
      });
    }
    state.profile = {
      ...state.profile,
      hiddenFields,
      updatedAt: new Date().toISOString(),
    };
    return send(response, 200, state.profile);
  }
  if (path === "/record" && method === "GET") return send(response, 200, state.record);
  if (path === "/record/progress" && method === "GET")
    return send(response, 200, progressOf(state));
  if (
    path.startsWith("/checkpoints/") &&
    path.endsWith("/claim") &&
    method === "POST"
  ) {
    const key = path.split("/")[2];
    const item = checkpointList(state).items.find((item) => item.key === key);
    if (!item) return send(response, 422, { code: "validation" });
    if (item.rewardState === "exhausted")
      return send(response, 409, { code: "checkpointRewardExhausted" });
    if (!item.completedAt) return send(response, 409, { code: "checkpointNotReached" });
    if (!state.checkpointsClaimed.has(key)) {
      if (!state.account.avatarUrl)
        return send(response, 409, { code: "checkpointPhotoRequired" });
      state.checkpointsClaimed.set(key, new Date().toISOString());
      state.profileRewardsClaimed += 1;
      state.record.xp += item.xp;
    }
    return send(response, 200, {
      key,
      xp: item.xp,
      claimedAt: state.checkpointsClaimed.get(key),
    });
  }

  if (path === "/checkpoints" && method === "GET")
    return send(response, 200, checkpointList(state));
  if (path === "/record/history" && method === "GET")
    return send(response, 200, {
      items: state.history,
      total: state.history.length,
      rewards: rewardHistory(state),
      deductions: [
        {
          id: "00000000-0000-4000-8000-0000000000d1",
          kind: "adjustment",
          xp: -20,
          reason: "Left the event early",
          createdAt: "2026-09-12T09:00:00.000Z",
        },
      ],
    });
  if (path === "/notifications" && method === "GET") {
    const items = currentNotifications(state);
    return send(response, 200, {
      items,
      unread: items.filter((item) => item.readAt === null).length,
    });
  }
  if (/^\/notifications\/[^/]+\/read$/.test(path) && method === "PATCH") {
    const id = path.split("/")[2];
    const item = state.notifications.find((item) => item.id === id);
    if (!item) return send(response, 404, { code: "notificationNotFound" });
    item.readAt = new Date().toISOString();
    return send(response, 200, { id, read: true });
  }
  if (path === "/notifications/read-all" && method === "POST") {
    let updated = 0;
    for (const item of state.notifications)
      if (item.readAt === null) {
        item.readAt = new Date().toISOString();
        updated += 1;
      }
    return send(response, 201, { updated });
  }
  if (path === "/saved" && method === "GET") {
    const items = state.saved.map((id) =>
      serializeOpportunity(
        opportunities.find((item) => item.id === id),
        false,
      ),
    );
    return send(response, 200, { items, total: items.length });
  }
  if (path === "/saved" && method === "POST") {
    if (!opportunities.some((item) => item.id === body.opportunityId))
      return send(response, 404, { code: "opportunityNotFound" });
    if (!state.saved.includes(body.opportunityId))
      state.saved.unshift(body.opportunityId);
    return send(response, 201, {
      opportunityId: body.opportunityId,
      savedAt: new Date().toISOString(),
    });
  }
  if (path.startsWith("/saved/") && method === "DELETE") {
    const id = path.slice("/saved/".length);
    state.saved = state.saved.filter((candidate) => candidate !== id);
    return send(response, 200, { opportunityId: id, saved: false });
  }
  if (path === "/applications" && method === "GET") {
    const items = [...state.applications]
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .map((item) => serializeApplication(state, item, false));
    return send(response, 200, { items, total: items.length });
  }
  if (path === "/applications/by-opportunity" && method === "GET") {
    const item = state.applications.find(
      (candidate) => candidate.opportunityId === url.searchParams.get("opportunityId"),
    );
    return item
      ? send(response, 200, serializeApplication(state, item, true))
      : send(response, 404, { code: "applicationNotFound" });
  }
  if (path === "/applications" && method === "POST") {
    const existing = state.applications.find(
      (candidate) => candidate.opportunityId === body.opportunityId,
    );
    if (existing)
      return send(response, 201, serializeApplication(state, existing, true));
    const opportunity = opportunities.find(
      (candidate) => candidate.id === body.opportunityId,
    );
    if (!opportunity) return send(response, 404, { code: "opportunityNotFound" });
    if (!applicable(opportunity))
      return send(response, 409, { code: "opportunityUnavailable" });
    if (refuseUnready(response, state)) return;
    const item = {
      id: `app-${opportunity.slug}`,
      status: "draft",
      opportunityId: opportunity.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      submittedAt: null,
      reviewedAt: null,
      withdrawnAt: null,
      answers: [],
      profileSnapshot: null,
      reviewerNote: null,
      attendance: null,
    };
    state.applications.push(item);
    return send(response, 201, serializeApplication(state, item, true));
  }
  const applicationMatch =
    /^\/applications\/([^/]+)(?:\/(draft|submit|withdraw))?$/.exec(path);
  if (applicationMatch) {
    const [, id, action] = applicationMatch;
    const item = state.applications.find((candidate) => candidate.id === id);
    if (!item) return send(response, 404, { code: "applicationNotFound" });
    const opportunity = opportunities.find(
      (candidate) => candidate.id === item.opportunityId,
    );
    if (!action && method === "GET")
      return send(response, 200, serializeApplication(state, item, true));
    if (
      (action === "draft" && method === "PATCH") ||
      (action === "submit" && method === "POST")
    ) {
      if (!["draft", "withdrawn"].includes(item.status))
        return send(response, 409, { code: "applicationNotEditable" });
      if (!applicable(opportunity))
        return send(response, 409, { code: "opportunityUnavailable" });
      const answers = body.answers ?? {};
      const errors = validateAnswers(opportunity, answers, action === "submit");
      if (errors) return send(response, 400, { code: "invalidAnswers", errors });
      if (action === "submit" && refuseUnready(response, state)) return;
      if (item.status === "withdrawn") {
        item.status = "draft";
        item.submittedAt = null;
        item.reviewedAt = null;
        item.withdrawnAt = null;
        item.reviewerNote = null;
        item.profileSnapshot = null;
        item.attendance = null;
      }
      item.answers = Object.entries(answers).map(([questionId, value]) => {
        const question = opportunity.questions.find(
          (candidate) => candidate.id === questionId,
        );
        return { questionId, prompt: question?.prompt, type: question?.type, value };
      });
      item.updatedAt = new Date().toISOString();
      if (action === "submit") {
        const automatic = opportunity.acceptanceMode === "automatic";
        if (
          automatic &&
          opportunity.capacity !== null &&
          opportunity.accepted >= opportunity.capacity
        ) {
          return send(response, 409, { code: "opportunityUnavailable" });
        }
        item.status = automatic ? "accepted" : "submitted";
        item.submittedAt = item.updatedAt;
        if (automatic) {
          item.reviewedAt = item.updatedAt;
          item.attendance = {
            id: `attendance-${opportunity.slug}`,
            outcome: "awaiting_confirmation",
            scheduledHours: opportunity.estimatedTotalHours,
            confirmedHours: null,
            resolvedAt: null,
          };
        }
        item.profileSnapshot = {
          username: state.account.username,
          fullName: state.profile.fullName,
          bio: state.profile.bio,
          region: state.profile.region,
          city: state.profile.city,
          school: state.profile.school,
          gradeYear: state.profile.gradeYear,
          languages: state.profile.languages,
          phone: state.profile.phone,
          telegram: state.profile.telegram,
          instagram: state.profile.instagram,
          linkedin: state.profile.linkedin,
          links: state.profile.links,
        };
      }
      return send(response, 200, serializeApplication(state, item, true));
    }
    if (action === "withdraw" && method === "POST") {
      if (!["submitted", "under_review", "accepted"].includes(item.status)) {
        return send(response, 409, { code: "applicationCannotBeWithdrawn" });
      }
      if (
        item.status === "accepted" &&
        (new Date(opportunity.startsAt) <= new Date() ||
          item.attendance?.outcome !== "awaiting_confirmation")
      ) {
        return send(response, 409, { code: "applicationCannotBeWithdrawn" });
      }
      item.status = "withdrawn";
      item.attendance = null;
      item.withdrawnAt = new Date().toISOString();
      item.updatedAt = item.withdrawnAt;
      return send(response, 201, serializeApplication(state, item, true));
    }
  }

  return send(response, 404, { code: "notFound" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`stub backend listening on http://127.0.0.1:${PORT}`);
});
