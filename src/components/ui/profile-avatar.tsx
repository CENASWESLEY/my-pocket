/** Keep the source photo intact; this frame crops its head and neck consistently at every size. */
export function ProfileAvatar({ small = false }: { small?: boolean }) {
  return (
    <span
      className={`avatar profile-avatar${small ? " small-avatar" : ""}`}
      role="img"
      aria-label="Supavit Mungmalee"
    />
  );
}
