export function certificateBelongsTo(
  certificate: { volunteerUsername: string | null },
  username: string,
): boolean {
  if (certificate.volunteerUsername === null) return false;
  return certificate.volunteerUsername.toLowerCase() === username.toLowerCase();
}
