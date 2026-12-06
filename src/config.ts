/** Chapter-wide settings that only change with a code deploy. */
export const TIMEZONE = "America/Chicago";

/** The Slack user ID that is always an admin, so the owner can never be locked out. */
export function ownerSlackId(): string | undefined {
  const id = process.env.OWNER_SLACK_ID?.trim();
  return id ? id : undefined;
}
