import type { VolunteerProfile } from "@/lib/profile/completion";
import type { ProfileFormValues } from "@/lib/profile/input";

export const ONBOARDING_STEPS = [
  "welcome",
  "username",
  "about",
  "place",
  "study",
  "contact",
  "done",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const PROFILE_STEPS = ["about", "place", "study", "contact"] as const;
export type ProfileStep = (typeof PROFILE_STEPS)[number];

export const FORM_STEPS = ["username", "about", "place", "study", "contact"] as const;
export type FormStep = (typeof FORM_STEPS)[number];
export const FORM_STEP_COUNT = FORM_STEPS.length;

export const PROFILE_STEP_FIELDS = {
  about: ["fullName", "bio"],
  place: ["region", "districtId", "mahallaId"],
  study: ["educationType", "institutionId", "gradeYear", "languages"],
  contact: ["phone", "telegram", "instagram", "linkedin", "links"],
} as const satisfies Record<ProfileStep, readonly (keyof ProfileFormValues)[]>;

export type StepDirection = "forward" | "back";

export function isOnboardingStep(value: unknown): value is OnboardingStep {
  return (
    typeof value === "string" && (ONBOARDING_STEPS as readonly string[]).includes(value)
  );
}

export function isFormStep(step: OnboardingStep): step is FormStep {
  return (FORM_STEPS as readonly string[]).includes(step);
}

export const PLACE_STEPS = ["place", "study"] as const;

export function isPlaceStep(step: OnboardingStep): boolean {
  return (PLACE_STEPS as readonly string[]).includes(step);
}

export function isProfileStep(step: OnboardingStep): step is ProfileStep {
  return (PROFILE_STEPS as readonly string[]).includes(step);
}

export function stepIndex(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step);
}

export function nextStep(step: OnboardingStep): OnboardingStep {
  return (
    ONBOARDING_STEPS[Math.min(stepIndex(step) + 1, ONBOARDING_STEPS.length - 1)] ??
    "done"
  );
}

export function previousStep(step: OnboardingStep): OnboardingStep | null {
  if (step === "welcome" || step === "done") return null;
  return ONBOARDING_STEPS[stepIndex(step) - 1] ?? null;
}

export function formStepNumber(step: FormStep): number {
  return FORM_STEPS.indexOf(step) + 1;
}

export function completedFormSteps(step: OnboardingStep): number {
  return FORM_STEPS.filter((candidate) => stepIndex(candidate) < stepIndex(step))
    .length;
}

export type PassParts = {
  name: boolean;
  place: boolean;
  languages: boolean;
  contact: boolean;
  sealed: boolean;
};

export const PASS_PART_KEYS = [
  "name",
  "place",
  "languages",
  "contact",
  "sealed",
] as const satisfies readonly (keyof PassParts)[];

export function passParts(profile: VolunteerProfile, step: OnboardingStep): PassParts {
  return {
    name: profile.fullName.trim().length >= 2,
    place: profile.districtId !== null || profile.region !== null,
    languages: profile.languages.length > 0,
    contact: profile.phone.trim().length > 0 || profile.telegram.trim().length > 0,
    sealed: step === "done",
  };
}
