import "server-only";
import { siteConfig } from "@/lib/siteConfig";
import { formatRupees } from "@/lib/gst";
import { emailLogoUrl } from "@/lib/appUrl";

// Plain, self-contained HTML with inline styles - email clients strip <style>
// blocks, ignore most modern CSS, and Outlook in particular renders through
// Word's engine. A table-free, inline-styled layout is what actually survives
// that, so this deliberately does not reuse the site's Tailwind components.

function esc(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BRAND = "#d10e68";
const INK = "#180f17";
const INK_SOFT = "#3a2b37";
const INK_MUTED = "#715769";

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#faf6f9;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;color:${INK};">
    <div style="background:#ffffff;border-radius:12px;padding:28px 24px;">
      <img src="${emailLogoUrl()}" width="220" alt="${esc(siteConfig.name)} - A Unit of SNAP Tours &amp; Travel PVT LTD"
           style="display:block;border:0;outline:none;height:auto;max-width:220px;margin:0 0 22px;">

      <h1 style="margin:0 0 16px;font-size:19px;color:${INK};">${esc(title)}</h1>
      ${bodyHtml}

      <hr style="border:none;border-top:1px solid #e5d7e0;margin:24px 0 14px;">
      <p style="margin:0;font-size:12px;color:${INK_MUTED};">
        ${esc(siteConfig.address.street)}, ${esc(siteConfig.address.locality)},
        ${esc(siteConfig.address.region)} ${esc(siteConfig.address.postalCode)}<br>
        ${esc(siteConfig.phone)} &middot; ${esc(siteConfig.email)}
      </p>
    </div>
  </div>
</body>
</html>`;
}

function paragraphs(lines: string[]): string {
  return lines
    .map((line) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:${INK_SOFT};">${line}</p>`)
    .join("");
}

function detailRows(rows: [string, string][]): string {
  return `<div style="background:#faf6f9;border-radius:8px;padding:14px 16px;margin:0 0 16px;">
    ${rows
      .filter(([, value]) => value)
      .map(
        ([label, value]) =>
          `<p style="margin:0 0 6px;font-size:13px;color:${INK_SOFT};">
             <span style="color:${INK_MUTED};">${esc(label)}:</span>
             <strong style="color:${INK};">${esc(value)}</strong>
           </p>`
      )
      .join("")}
  </div>`;
}

export function itineraryEmail(input: {
  customerName: string;
  tripId: string;
  destinationName: string;
  travelWindow: string;
  totalAmount: number;
  // A package priced through hotel offers: each offer's price replaces the
  // total, which it doesn't have.
  offerPrices?: { label: string; amount: number }[];
  senderName: string;
  note?: string;
}): { subject: string; html: string } {
  const subject = `Your ${input.destinationName} itinerary (${input.tripId})`;

  const html = layout(
    `Here's your ${input.destinationName} itinerary`,
    [
      paragraphs([`Hi ${esc(input.customerName)},`]),
      paragraphs([
        `Thank you for talking to us. Your itinerary is attached as a PDF. It covers the day-by-day plan, where you'll be staying, what's included and the full cost.`,
      ]),
      detailRows([
        ["Trip ID", input.tripId],
        ["Destination", input.destinationName],
        ["Travel dates", input.travelWindow],
        ...(input.offerPrices?.length
          ? input.offerPrices.map((o): [string, string] => [o.label, formatRupees(o.amount)])
          : ([["Total", formatRupees(input.totalAmount)]] as [string, string][])),
      ]),
      input.note ? paragraphs([esc(input.note).replace(/\n/g, "<br>")]) : "",
      paragraphs([
        `Anything you'd like changed (dates, hotels, inclusions), just reply to this email and we'll rework it.`,
        `Warm regards,<br><strong>${esc(input.senderName)}</strong>`,
      ]),
    ].join("")
  );

  return { subject, html };
}

// A call-to-action button that survives email clients: a padded, coloured
// link (a real <button> is not supported in email).
function button(href: string, label: string): string {
  return `<p style="margin:0 0 16px;">
    <a href="${esc(href)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 26px;border-radius:999px;">${esc(label)}</a>
  </p>`;
}

/** The link as plain text too, for people whose email app blocks buttons. */
function linkFallback(href: string): string {
  return paragraphs([
    `If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all;color:${INK_MUTED};">${esc(href)}</span>`,
  ]);
}

/** "Forgot password" email. The link works once and expires after `minutes`. */
export function passwordResetEmail(input: { name: string; link: string; minutes: number }): {
  subject: string;
  html: string;
} {
  const html = layout(
    "Reset your password",
    [
      paragraphs([`Hi ${esc(input.name)},`]),
      paragraphs([
        `Someone asked to reset the password for your ${esc(siteConfig.name)} CRM account. Use the button below to choose a new one.`,
      ]),
      button(input.link, "Choose a new password"),
      paragraphs([
        `The link works once and expires in ${input.minutes} minutes. If you didn't ask for this, ignore this email; your password has not changed.`,
      ]),
      linkFallback(input.link),
    ].join("")
  );
  return { subject: `Reset your ${siteConfig.name} CRM password`, html };
}

/** Welcome email for a new account: a link to choose their own password. */
export function welcomeEmail(input: {
  name: string;
  email: string;
  roleLabel: string;
  link: string;
  hours: number;
  signInUrl: string;
}): { subject: string; html: string } {
  const html = layout(
    `Welcome to ${siteConfig.name} CRM`,
    [
      paragraphs([`Hi ${esc(input.name)},`]),
      paragraphs([`Your ${esc(siteConfig.name)} CRM account is ready. Choose a password to start using it.`]),
      detailRows([
        ["Your login", input.email],
        ["Your role", input.roleLabel],
      ]),
      button(input.link, "Set your password"),
      paragraphs([
        `This link works once and expires in ${input.hours} hours. After that, ask an admin to send you a new one, or use "Forgot password" on the sign-in page.`,
        `Sign in at <a href="${esc(input.signInUrl)}" style="color:${BRAND};">${esc(input.signInUrl)}</a>.`,
      ]),
      linkFallback(input.link),
    ].join("")
  );
  return { subject: `Welcome to ${siteConfig.name} CRM - set your password`, html };
}

/** For people whose account already works: where to sign in and what to do if they forgot the password. No link to set one. */
export function loginInfoEmail(input: {
  name: string;
  email: string;
  roleLabel: string;
  signInUrl: string;
}): { subject: string; html: string } {
  const html = layout(
    `Your ${siteConfig.name} CRM login`,
    [
      paragraphs([`Hi ${esc(input.name)},`]),
      paragraphs([`You can sign in to the ${esc(siteConfig.name)} CRM with the details below. Use the password you already have.`]),
      detailRows([
        ["Sign in at", input.signInUrl],
        ["Your login", input.email],
        ["Your role", input.roleLabel],
      ]),
      button(input.signInUrl, "Open the CRM"),
      paragraphs([
        `If you've forgotten your password, choose "Forgot password?" on the sign-in page and we'll email you a link to set a new one.`,
      ]),
    ].join("")
  );
  return { subject: `Your ${siteConfig.name} CRM login`, html };
}

/** Tells a Super Admin that someone is waiting for a decision (work-from-home sign-in or leave). */
export function approvalRequestEmail(input: { to: string; person: string; what: string; detail: string; link: string }): {
  subject: string;
  html: string;
} {
  const html = layout(
    input.what,
    [
      paragraphs([`Hi ${esc(input.to)},`]),
      paragraphs([`<strong>${esc(input.person)}</strong> is waiting for your decision: ${esc(input.what.toLowerCase())}.`, esc(input.detail)]),
      button(input.link, "Open and decide"),
      linkFallback(input.link),
    ].join("")
  );
  return { subject: `${input.person}: ${input.what}`, html };
}
