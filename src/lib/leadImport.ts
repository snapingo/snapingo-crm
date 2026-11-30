// Pure rules for importing leads from a spreadsheet: which column is which,
// how a phone number is cleaned, and which rows can be filed. No database and
// no file reading here, so every rule can be tested on its own.
// Modelled on the reference CRM's import (header guess, one column used once,
// row numbers that match the sheet, extra columns kept as details).

export const FIELDS = ["name", "phone", "email", "destination", "city"] as const;
export type Field = (typeof FIELDS)[number];

export const FIELD_LABELS: Record<Field, string> = {
  name: "Name",
  phone: "Phone",
  email: "Email",
  destination: "Destination",
  city: "City (travelling from)",
};

export const MAX_ROWS = 5000;
export const MAX_COLUMNS = 40;

export interface Table {
  header: string[];
  rows: string[][];
}

/** Names people give these columns, lower case and without spaces or marks. */
const SYNONYMS: Record<Field, string[]> = {
  name: ["name", "fullname", "leadname", "customername", "clientname", "travellername", "guestname", "customer", "naam", "नाम"],
  phone: [
    "phone", "mobile", "mobilenumber", "mobileno", "phonenumber", "phoneno", "contact", "contactnumber", "contactno",
    "whatsapp", "whatsappnumber", "cell", "mob",
  ],
  email: ["email", "emailid", "emailaddress", "mail", "mailid"],
  destination: ["destination", "place", "trip", "tripto", "interestedin", "package", "packagename", "destinationname", "travelto", "goingto"],
  city: ["city", "fromcity", "departurecity", "travellingfrom", "travelingfrom", "currentcity", "location", "town"],
};

export const normalizeHeader = (h: string): string =>
  h.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");

export type Mapping = Partial<Record<Field, number>>;

/** Guesses columns from their headings. A column is used once; the first match wins. */
export function detectMapping(header: readonly string[]): { mapping: Mapping; unmapped: string[] } {
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const field of FIELDS) {
    const wanted = SYNONYMS[field];
    const at = header.findIndex((h, i) => !used.has(i) && wanted.includes(normalizeHeader(h)));
    if (at >= 0) {
      mapping[field] = at;
      used.add(at);
    }
  }
  return { mapping, unmapped: header.filter((h, i) => !used.has(i) && h !== "") };
}

/** A row that names a phone column is the heading row, so a title above it is skipped. */
export const looksLikeHeader = (cells: readonly string[]): boolean => detectMapping(cells).mapping.phone !== undefined;

/** Applies a person's choice ("phone is column 3", or -1 for "none") over the guess. */
export function applyOverride(base: Mapping, override: Partial<Record<Field, number>> | undefined, columns: number): Mapping {
  const mapping = { ...base };
  for (const field of FIELDS) {
    const choice = override?.[field];
    if (choice === undefined) continue;
    if (choice < 0) delete mapping[field];
    else if (Number.isInteger(choice) && choice < columns) mapping[field] = choice;
  }
  return mapping;
}

/**
 * A phone number as it is stored: "+" and digits. Ten digits (or 0 + ten) are
 * taken as Indian mobiles; a leading + or 00 keeps its country code. Anything
 * else is refused with a reason, because guessing a country would file a wrong number.
 */
export function normalizePhone(raw: string): { ok: true; phone: string } | { ok: false; problem: string } {
  const text = raw.trim();
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(text.replace(/\s/g, ""))) {
    return { ok: false, problem: "The number was turned into a short form by Excel (like 9.8E+09). Format the column as Text and enter it again." };
  }
  if (!/^[+\d][\d\s\-().]*$/.test(text)) return { ok: false, problem: "Phone number has letters or symbols it should not" };
  const digits = text.replace(/\D/g, "");
  const international = text.startsWith("+") || digits.startsWith("00");
  const body = digits.startsWith("00") ? digits.slice(2) : digits;
  if (international) {
    return body.length >= 7 && body.length <= 15 ? { ok: true, phone: `+${body}` } : { ok: false, problem: "Phone number needs 7 to 15 digits" };
  }
  if (body.length === 10) return { ok: true, phone: `+91${body}` };
  if (body.length === 11 && body.startsWith("0")) return { ok: true, phone: `+91${body.slice(1)}` };
  if (body.length === 12 && body.startsWith("91")) return { ok: true, phone: `+${body}` };
  return { ok: false, problem: "Phone number needs 10 digits, or a country code with +" };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ImportLead {
  row: number;
  name: string;
  phone: string;
  email?: string;
  destination?: string;
  city?: string;
  details?: string;
}

export interface Problem {
  row: number;
  name?: string;
  phone?: string;
  problem: string;
}

const MAX_DETAIL_VALUE = 200;
const MAX_DETAILS = 1500;

/** The cells no field claims, kept as one line: "Heading: value; Heading: value". */
export function detailsOf(header: readonly string[], cells: readonly string[], mapping: Mapping): string | undefined {
  const used = new Set(Object.values(mapping));
  const parts: string[] = [];
  header.forEach((heading, at) => {
    const value = (cells[at] ?? "").trim();
    if (used.has(at) || heading === "" || value === "") return;
    parts.push(`${heading}: ${value.length > MAX_DETAIL_VALUE ? `${value.slice(0, MAX_DETAIL_VALUE)}…` : value}`);
  });
  if (parts.length === 0) return undefined;
  const text = parts.join("; ");
  return text.length > MAX_DETAILS ? `${text.slice(0, MAX_DETAILS)}…` : text;
}

export interface ImportPlan {
  ready: ImportLead[];
  problems: Problem[];
  /** Rows whose phone appears earlier in the same file. */
  repeatsInFile: number;
  /** Rows whose phone already belongs to a lead in the CRM. */
  alreadyInCrm: number;
  /** Rows that were completely empty and skipped silently. */
  blank: number;
}

/**
 * Sorts every row into: can be filed, has a problem (with the reason and its
 * row number in the sheet, heading = row 1), repeats an earlier row, or is
 * already in the CRM. `existingPhones` holds normalized phones already stored.
 */
export function planImport(table: Table, mapping: Mapping, existingPhones: ReadonlySet<string>): ImportPlan {
  const plan: ImportPlan = { ready: [], problems: [], repeatsInFile: 0, alreadyInCrm: 0, blank: 0 };
  const seen = new Set<string>();
  const cell = (cells: readonly string[], field: Field) => {
    const at = mapping[field];
    return at === undefined ? "" : (cells[at] ?? "").trim();
  };
  table.rows.forEach((cells, i) => {
    const row = i + 2;
    const name = cell(cells, "name");
    const rawPhone = cell(cells, "phone");
    const email = cell(cells, "email");
    const destination = cell(cells, "destination");
    const city = cell(cells, "city");
    if (!name && !rawPhone && !email && !destination && !city) {
      plan.blank++;
      return;
    }
    const fail = (problem: string) => plan.problems.push({ row, name: name || undefined, phone: rawPhone || undefined, problem });
    if (name.length < 2) return fail("Name is required (at least 2 letters)");
    if (!rawPhone) return fail("Phone number is required");
    const phone = normalizePhone(rawPhone);
    if (!phone.ok) return fail(phone.problem);
    if (email && !EMAIL_RE.test(email)) return fail("Email does not look right");
    if (seen.has(phone.phone)) {
      plan.repeatsInFile++;
      return;
    }
    seen.add(phone.phone);
    if (existingPhones.has(phone.phone)) {
      plan.alreadyInCrm++;
      return;
    }
    const details = detailsOf(table.header, cells, mapping);
    plan.ready.push({
      row,
      name,
      phone: phone.phone,
      ...(email && { email }),
      ...(destination && { destination }),
      ...(city && { city }),
      ...(details && { details }),
    });
  });
  return plan;
}

/** The problem rows as CSV text, so a person can fix them and upload again. */
export function problemsCsv(problems: readonly Problem[]): string {
  const q = (v: string | number | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return ["Row,Name,Phone,Problem", ...problems.map((p) => [p.row, p.name, p.phone, p.problem].map(q).join(","))].join("\n");
}
