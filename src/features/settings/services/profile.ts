import type { UserProfile } from "@/features/finance/types";

export const DEFAULT_PROFILE: UserProfile = { name: "Supavit Mungmalee" };
export const MAX_AVATAR_LENGTH = 500_000;

/** Backups accept only bounded local raster images, never executable or remote image URLs. */
export function isUserProfile(value: unknown): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as UserProfile;
  return (
    typeof profile.name === "string" &&
    profile.name.trim().length > 0 &&
    profile.name.length <= 80 &&
    (profile.avatar === undefined ||
      (typeof profile.avatar === "string" &&
        profile.avatar.length <= MAX_AVATAR_LENGTH &&
        /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(profile.avatar)))
  );
}
