// Where this CRM lives, for links that leave the app (emails, reset links) and
// for the logo image in emails. Production is crm.snapingo.com; set APP_URL to
// change it (for example http://localhost:3000 while developing, so a reset
// link opens the local copy).
export function appUrl(): string {
  return (process.env.APP_URL?.trim() || "https://crm.snapingo.com").replace(/\/$/, "");
}

/** The logo (with its "A Unit of SNAP Tours & Travel PVT LTD" line) used at the top of every email. */
export function emailLogoUrl(): string {
  return `${appUrl()}/email-logo.png`;
}
