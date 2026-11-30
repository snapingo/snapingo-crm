"use client";

import { useRef, useState, useTransition } from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import { importLeadsAction, type ImportResult } from "@/lib/actions/leadImport";
import { FIELDS, FIELD_LABELS, problemsCsv, type Field } from "@/lib/leadImport";

type Staff = { id: string; name: string; role: string };
type Preview = Extract<ImportResult, { mode: "preview" }>;

function downloadProblems(problems: Preview["problems"]) {
  const url = URL.createObjectURL(new Blob([problemsCsv(problems)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "lead-import-problems.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function LeadImportForm({ staff, backHref }: { staff: Staff[]; backHref: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [override, setOverride] = useState<Partial<Record<Field, number>>>({});
  const [assigneeId, setAssigneeId] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const send = (f: File, mode: "preview" | "import", map: Partial<Record<Field, number>>) => {
    const fd = new FormData();
    fd.set("file", f);
    fd.set("mode", mode);
    fd.set("mapping", JSON.stringify(map));
    fd.set("assigneeId", assigneeId);
    start(async () => {
      try {
        setResult(await importLeadsAction(fd));
      } catch {
        setResult({ error: "Could not reach the server. Check the connection and try again." });
      }
    });
  };

  const preview = result && "mode" in result && result.mode === "preview" ? result : null;
  const done = result && "mode" in result && result.mode === "import" ? result : null;
  const error = result && "error" in result ? result.error : null;
  const problemCount = preview?.problems.length ?? done?.problems.length ?? 0;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">1. Choose the file</h2>
        <p className="mt-1 text-sm text-ink-500">
          CSV or Excel (.xlsx), up to 5,000 rows. The first row should name the columns: Name and Phone are needed; Email, Destination and City are
          optional. Any other column is kept in the lead&apos;s message.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={input}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Leads file"
            className="max-w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-ink-700"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setOverride({});
              setResult(null);
              if (f) send(f, "preview", {});
            }}
          />
          {pending && !preview && <span className="text-sm text-ink-500">Reading the file...</span>}
        </div>
        {error && (
          <p className="mt-3 text-sm font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
      </section>

      {preview && file && (
        <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink-900">
            <FileSpreadsheet className="h-4 w-4 text-ink-400" aria-hidden /> 2. Check what will be added
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Ready to add", preview.ready, "text-emerald-700"],
              ["Already in CRM", preview.alreadyInCrm, "text-ink-700"],
              ["Repeated in file", preview.repeatsInFile, "text-ink-700"],
              ["Need fixing", preview.problems.length, preview.problems.length ? "text-red-600" : "text-ink-700"],
            ].map(([label, n, tone]) => (
              <div key={label as string} className="rounded-xl bg-ink-50/70 px-4 py-3">
                <p className="text-xs font-semibold text-ink-500">{label}</p>
                <p className={`mt-1 text-2xl font-bold ${tone}`}>{n}</p>
              </div>
            ))}
          </div>

          <h3 className="mt-6 text-sm font-semibold text-ink-900">Which column is which</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FIELDS.map((f) => (
              <label key={f} className="text-sm">
                <span className="font-medium text-ink-700">
                  {FIELD_LABELS[f]}
                  {(f === "name" || f === "phone") && " *"}
                </span>
                <select
                  value={override[f] ?? preview.mapping[f] ?? -1}
                  onChange={(e) => {
                    const next = { ...override, [f]: Number(e.target.value) };
                    setOverride(next);
                    send(file, "preview", next);
                  }}
                  className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm"
                >
                  <option value={-1}>Not in the file</option>
                  {preview.header.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {preview.sample.length > 0 && (
            <div className="mt-6 overflow-x-auto rounded-xl border border-ink-100">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Destination</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {preview.sample.map((r) => (
                    <tr key={r.row}>
                      <td className="px-3 py-2 text-ink-500">{r.row}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2">{r.phone}</td>
                      <td className="px-3 py-2">{r.email ?? ""}</td>
                      <td className="px-3 py-2">{r.destination ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-ink-100 px-3 py-2 text-xs text-ink-500">First {preview.sample.length} of {preview.ready} ready rows.</p>
            </div>
          )}

          {preview.problems.length > 0 && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-red-700">{preview.problems.length} row(s) will be skipped</h3>
                <button
                  type="button"
                  onClick={() => downloadProblems(preview.problems)}
                  className="flex items-center gap-1.5 rounded-full border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:border-brand-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden /> Download these rows
                </button>
              </div>
              <ul className="mt-2 max-h-48 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-red-100 bg-red-50/40 text-sm">
                {preview.problems.slice(0, 50).map((p) => (
                  <li key={p.row} className="px-3 py-2">
                    <span className="font-semibold text-ink-700">Row {p.row}</span> <span className="text-ink-600">{p.name ?? p.phone ?? ""}</span>{" "}
                    <span className="text-red-700">{p.problem}</span>
                  </li>
                ))}
              </ul>
              {preview.problems.length > 50 && <p className="mt-1 text-xs text-ink-500">Showing the first 50. Download the file for all of them.</p>}
            </div>
          )}

          <h2 className="mt-8 font-heading text-base font-bold text-ink-900">3. Add the leads</h2>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="font-medium text-ink-700">Give them to (optional)</span>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1 block min-w-52 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Leave unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={pending || preview.ready === 0}
              onClick={() => send(file, "import", override)}
              className="rounded-full bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
            >
              {pending ? "Adding..." : `Add ${preview.ready} lead${preview.ready === 1 ? "" : "s"}`}
            </button>
          </div>
        </section>
      )}

      {done && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5" role="status">
          <p className="font-heading text-base font-bold text-emerald-800">
            {done.created} lead{done.created === 1 ? "" : "s"} added{done.assignedTo ? ` and given to ${done.assignedTo}` : ""}.
          </p>
          <p className="mt-1 text-sm text-emerald-800">
            {done.skipped} skipped (already in the CRM or repeated in the file), {problemCount} had problems.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a href={backHref} className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">
              Open leads
            </a>
            {done.problems.length > 0 && (
              <button type="button" onClick={() => downloadProblems(done.problems)} className="rounded-full border border-emerald-300 px-5 py-2 text-sm font-semibold text-emerald-800">
                Download rows with problems
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
