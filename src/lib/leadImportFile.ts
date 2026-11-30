import "server-only";
import { parse } from "csv-parse/sync";
import readExcelFile from "read-excel-file/node";
import { MAX_COLUMNS, MAX_ROWS, looksLikeHeader, type Table } from "@/lib/leadImport";

/** A problem the person can fix, worded for them. */
export class ImportFileError extends Error {}

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const startsWith = (b: Buffer, sig: number[]) => sig.every((x, i) => b[i] === x);

const cell = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isInteger(v) ? v.toFixed(0) : String(v);
  return String(v).trim();
};

/** The raw rows of an uploaded .xlsx or CSV, as text. Shared by every importer. */
export async function readGrid(data: Buffer, prefer: (row: string[]) => boolean = () => false): Promise<string[][]> {
  let grid: string[][];
  if (startsWith(data, ZIP)) {
    let sheets: { sheet: string; data: unknown[][] }[];
    try {
      sheets = (await readExcelFile(data)) as unknown as { sheet: string; data: unknown[][] }[];
    } catch {
      throw new ImportFileError("This Excel file could not be read. Save it again as .xlsx or CSV and upload.");
    }
    const grids = sheets.map((s) => s.data.map((r) => r.map(cell)));
    // The leads are not always on the first sheet: take the first one with a heading row and data under it.
    grid =
      grids.find((g) => g.findIndex((r) => prefer(r)) >= 0 && g.length > 1) ??
      grids.find((g) => g.some((r) => r.some((c) => c !== ""))) ??
      [];
  } else if (startsWith(data, OLE)) {
    throw new ImportFileError("This is an old .xls file. Save it as .xlsx or CSV and upload again.");
  } else {
    if (data.subarray(0, 8192).includes(0)) throw new ImportFileError("This does not look like a spreadsheet.");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      throw new ImportFileError('Save the file as "CSV UTF-8" and upload again. Names in Hindi are lost in other encodings.');
    }
    const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
    const delimiter = [",", ";", "\t"].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
    try {
      const records: unknown[][] = parse(text, { delimiter, bom: true, relax_column_count: true, skip_empty_lines: true, relax_quotes: true });
      grid = records.map((r) => r.map(cell));
    } catch (err) {
      throw new ImportFileError(`The file could not be read as CSV: ${err instanceof Error ? err.message : "unknown problem"}`);
    }
  }

  return grid;
}

/** Reads a leads spreadsheet: finds the heading row (the one naming a phone column) and the rows under it. */
export async function readLeadTable(data: Buffer): Promise<Table> {
  const grid = await readGrid(data, looksLikeHeader);
  const filled = (row: string[]) => row.some((c) => c !== "");
  let start = grid.findIndex(filled);
  if (start < 0) throw new ImportFileError("The file has no data.");
  const at = grid.slice(0, start + 15).findIndex((r) => filled(r) && looksLikeHeader(r.map((c) => c.trim())));
  if (at >= 0) start = at;
  const header = grid[start].map((c) => c.trim());
  while (header.length > 0 && header[header.length - 1] === "") header.pop();
  if (header.length === 0) throw new ImportFileError("The first row must name the columns.");
  if (header.length > MAX_COLUMNS) throw new ImportFileError(`The file has more than ${MAX_COLUMNS} columns.`);
  const rows = grid.slice(start + 1).map((row) => header.map((_h, i) => row[i] ?? ""));
  if (rows.length > MAX_ROWS) throw new ImportFileError(`The file has more than ${MAX_ROWS.toLocaleString("en-IN")} rows. Split it and upload in parts.`);
  return { header, rows };
}
