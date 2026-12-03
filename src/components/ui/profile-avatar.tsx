import type { UserProfile } from "@/features/finance/types";
import { DEFAULT_PROFILE } from "@/features/settings/services/profile";
import { assetUrl } from "@/lib/asset-url";
/** Reuse the saved profile everywhere, retaining the original head-and-neck crop by default. */
export function ProfileAvatar({
  small = false,
  profile = DEFAULT_PROFILE,
}: {
  small?: boolean;
  profile?: UserProfile;
}) {
  return (
    <span
      className={`avatar profile-avatar${small ? " small-avatar" : ""}`}
      role="img"
      aria-label={profile.name}
      style={{
        backgroundImage: `url("${profile.avatar ?? assetUrl("/images/supavit-profile.jpg")}")`,
        ...(profile.avatar ? { backgroundSize: "cover", backgroundPosition: "center" } : {}),
      }}
    />
  );
}
