import React, { useMemo, useRef, useState } from "react";

function classNames(...xs) { return xs.filter(Boolean).join(" "); }

function currency(n) {
  const v = Number(n ?? 0);
  if (Number.isNaN(v)) return "–";
  return v.toLocaleString(undefined, { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
}

function computeBalance(total, paid) {
  const t = Number(total ?? 0);
  const p = Number(paid ?? 0);
  return t - p;
}

function statusFromBalance(balance) {
  if (balance < 0) return { label: "Overpaid", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
  if (balance === 0) return { label: "Cleared", tone: "bg-sky-50 text-sky-700 ring-sky-200" };
  if (balance > 0 && balance <= 10000) return { label: "Near Clear", tone: "bg-amber-50 text-amber-700 ring-amber-200" };
  return { label: "Owing", tone: "bg-rose-50 text-rose-700 ring-rose-200" };
}

const seed = [
  { student_id: "STU001", first_name: "Ada", last_name: "Okafor", class: "JSS1", term: "2025 T1", total_fees: 120000, amount_paid: 90000 },
  { student_id: "STU002", first_name: "Bola", last_name: "Adeyemi", class: "SS2", term: "2025 T1", total_fees: 150000, amount_paid: 150000 },
  { student_id: "STU003", first_name: "Chinedu", last_name: "Eze", class: "JSS2", term: "2025 T1", total_fees: 125000, amount_paid: 130000 },
  { student_id: "STU004", first_name: "Fatima", last_name: "Aliyu", class: "SS1", term: "2025 T1", total_fees: 140000, amount_paid: 45000 },
];

function useSort(initial) {
  const [sort, setSort] = useState(initial);
  function onSort(col) {
    setSort(s => {
      if (!s || s.key !== col) return { key: col, dir: "asc" };
      if (s.dir === "asc") return { key: col, dir: "desc" };
      return { key: null, dir: null };
    });
  }
  return { sort, onSort };
}

function sorter(sort) {
  if (!sort?.key) return (a, b) => 0;
  const key = sort.key; const dir = sort.dir === "desc" ? -1 : 1;
  return (a, b) => {
    const av = a[key]; const bv = b[key];
    if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
    return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
  };
}

function downloadCsv(rows) {
  const headers = ["student_id","first_name","last_name","class","term","total_fees","amount_paid"];
  const csv = [headers.join(",")].concat(
    rows.map(r => headers.map(h => String(r[h] ?? "").replaceAll('"','""')).map(v => /[,\\n"]/.test(v) ? `"${v}"` : v).join(","))
  ).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `students_${Date.now()}.csv`; a.click();
  URL.revokeObjectURL(url);
}

function readCsv(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = reader.result?.toString() ?? "";
        const lines = text.split(/\r?\n/).filter(Boolean);
        if (lines.length === 0) return resolve([]);
        const headers = lines[0].split(",").map(h => h.trim());
        const idx = (h) => headers.indexOf(h);
        const out = lines.slice(1).map(line => {
          const cols = [];
          let cur = ""; let inQ = false;
          for (let i=0; i<line.length; i++) {
            const ch = line[i];
            if (ch === '"') { inQ = !inQ; continue; }
            if (ch === ',' && !inQ) { cols.push(cur); cur = ""; continue; }
            cur += ch;
          }
          cols.push(cur);
          const rec = (h) => cols[idx(h)]?.trim() ?? "";
          return {
            student_id: rec("student_id"),
            first_name: rec("first_name"),
            last_name:  rec("last_name"),
            class:      rec("class"),
            term:       rec("term"),
            total_fees: Number(rec("total_fees")) || 0,
            amount_paid:Number(rec("amount_paid")) || 0,
          };
        });
        resolve(out);
      } catch(err) { reject(err); }
    };
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

export default function App() {
  const [rows, setRows] = useState(seed);
  const [q, setQ] = useState("");
  const [klass, setKlass] = useState("All");
  const [status, setStatus] = useState("All");
  const fileRef = useRef(null);
  const { sort, onSort } = useSort({ key: null, dir: null });

  const classes = useMemo(() => {
    const s = new Set(rows.map(r => r.class));
    return ["All", ...Array.from(s).sort()];
  }, [rows]);

  const derived = useMemo(() => {
    let list = rows.map(r => ({ ...r, balance: computeBalance(r.total_fees, r.amount_paid) }));
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter(r => (
        r.student_id.toLowerCase().includes(needle) ||
        r.first_name.toLowerCase().includes(needle) ||
        r.last_name.toLowerCase().includes(needle)
      ));
    }
    if (klass !== "All") list = list.filter(r => r.class === klass);
    if (status !== "All") list = list.filter(r => statusFromBalance(r.balance).label === status);
    list = list.sort(sorter(sort));
    const totals = list.reduce((acc, r) => {
      acc.total_fees += Number(r.total_fees)||0;
      acc.amount_paid += Number(r.amount_paid)||0;
      acc.balance += Number(r.balance)||0;
      return acc;
    }, { total_fees:0, amount_paid:0, balance:0 });
    return { list, totals };
  }, [rows, q, klass, status, sort]);

  function updateCell(id, key, value) {
    setRows(prev => prev.map(r => r.student_id === id ? { ...r, [key]: value } : r));
  }

  function addBlankRow() {
    const n = rows.length + 1;
    setRows(prev => [{
      student_id: `STU${String(n).padStart(3,'0')}`,
      first_name: "",
      last_name: "",
      class: "JSS1",
      term: "2025 T1",
      total_fees: 0,
      amount_paid: 0,
    }, ...prev]);
  }

  async function onImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = await readCsv(file);
    if (parsed?.length) setRows(prev => mergeById(prev, parsed));
    if (fileRef.current) fileRef.current.value = ""; // reset
  }

  function mergeById(prev, incoming) {
    const map = new Map(prev.map(r => [r.student_id, r]));
    for (const r of incoming) map.set(r.student_id, { ...map.get(r.student_id), ...r });
    return Array.from(map.values());
  }

  function ExportButton() {
    return (
      <button onClick={() => downloadCsv(derived.list)}
        className="px-3 py-2 rounded-xl border border-slate-300 shadow-sm hover:shadow transition">
        Export CSV
      </button>
    );
  }

  const counts = React.useMemo(() => {
    const c = { All: rows.length };
    for (const r of rows) {
      const b = computeBalance(r.total_fees, r.amount_paid);
      const s = statusFromBalance(b).label;
      c[s] = (c[s]||0)+1;
    }
    return c;
  }, [rows]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 backdrop-blur bg-white/80 border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">School Fees Tracker</h1>
            <p className="text-sm text-slate-600">Spreadsheet‑style tracking for students, classes, and payments.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={addBlankRow}
              className="px-3 py-2 rounded-xl bg-slate-900 text-white shadow hover:opacity-90">Add Row</button>
            <ExportButton />
            <label className="px-3 py-2 rounded-xl border border-slate-300 shadow-sm hover:shadow transition cursor-pointer">
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onImport} />
              Import CSV
            </label>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid md:grid-cols-4 gap-3 mb-4">
          <div className="col-span-2">
            <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search by ID, first or last name..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 shadow-sm focus:ring-2 focus:ring-slate-400 outline-none" />
          </div>
          <div>
            <select value={klass} onChange={e=>setKlass(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 shadow-sm">
              {classes.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <select value={status} onChange={e=>setStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 shadow-sm">
              {['All','Cleared','Near Clear','Owing','Overpaid'].map(s => (
                <option key={s} value={s}>
                  {s}{s==='All'?'':` (${counts[s]||0})`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-3 mb-4">
          <StatCard title="Total Fees" value={currency(derived.totals.total_fees)} />
          <StatCard title="Amount Paid" value={currency(derived.totals.amount_paid)} />
          <StatCard title="Outstanding Balance" value={currency(derived.totals.balance)} />
        </div>

        <div className="overflow-x-auto border rounded-2xl bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                {HeaderCell({label:'ID', onClick:()=>onSort('student_id'), active:sort.key==='student_id', dir:sort.dir})}
                {HeaderCell({label:'First Name', onClick:()=>onSort('first_name'), active:sort.key==='first_name', dir:sort.dir})}
                {HeaderCell({label:'Last Name', onClick:()=>onSort('last_name'), active:sort.key==='last_name', dir:sort.dir})}
                {HeaderCell({label:'Class', onClick:()=>onSort('class'), active:sort.key==='class', dir:sort.dir})}
                {HeaderCell({label:'Term', onClick:()=>onSort('term'), active:sort.key==='term', dir:sort.dir})}
                {HeaderCell({label:'Total Fees', onClick:()=>onSort('total_fees'), active:sort.key==='total_fees', dir:sort.dir, numeric:true})}
                {HeaderCell({label:'Amount Paid', onClick:()=>onSort('amount_paid'), active:sort.key==='amount_paid', dir:sort.dir, numeric:true})}
                {HeaderCell({label:'Balance', onClick:()=>onSort('balance'), active:sort.key==='balance', dir:sort.dir, numeric:true})}
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {derived.list.map((r, idx) => (
                <tr key={r.student_id} className={idx%2?"bg-white":"bg-slate-50"}>
                  <td className="px-3 py-2 font-medium">{r.student_id}</td>
                  <td className="px-3 py-2">
                    <input className="w-40 px-2 py-1 rounded-lg border border-slate-300"
                      value={r.first_name} onChange={e=>updateCell(r.student_id,'first_name', e.target.value)} />
                  </td>
                  <td className="px-3 py-2">
                    <input className="w-40 px-2 py-1 rounded-lg border border-slate-300"
                      value={r.last_name} onChange={e=>updateCell(r.student_id,'last_name', e.target.value)} />
                  </td>
                  <td className="px-3 py-2">
                    <input className="w-28 px-2 py-1 rounded-lg border border-slate-300"
                      value={r.class} onChange={e=>updateCell(r.student_id,'class', e.target.value)} />
                  </td>
                  <td className="px-3 py-2">
                    <input className="w-28 px-2 py-1 rounded-lg border border-slate-300"
                      value={r.term} onChange={e=>updateCell(r.student_id,'term', e.target.value)} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input type="number" className="w-28 px-2 py-1 rounded-lg border border-slate-300 text-right"
                      value={r.total_fees}
                      onChange={e=>updateCell(r.student_id,'total_fees', Number(e.target.value)||0)} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input type="number" className="w-28 px-2 py-1 rounded-lg border border-slate-300 text-right"
                      value={r.amount_paid}
                      onChange={e=>updateCell(r.student_id,'amount_paid', Number(e.target.value)||0)} />
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">{currency(r.balance)}</td>
                  <td className="px-3 py-2">
                    {(() => { const s = statusFromBalance(r.balance); return (
                      <span className={classNames("inline-flex items-center gap-1 px-2 py-1 rounded-full ring-1 text-xs", s.tone)}>
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-current opacity-60" />
                        {s.label}
                      </span>
                    ); })()}
                  </td>
                  <td className="px-3 py-2">
                    <button onClick={()=>setRows(prev=>prev.filter(x=>x.student_id!==r.student_id))}
                      className="px-2 py-1 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50">Delete</button>
                  </td>
                </tr>
              ))}
              {derived.list.length === 0 && (
                <tr><td colSpan={10} className="px-3 py-6 text-center text-slate-500">No records match your filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 text-sm text-slate-600">
          <p className="mb-2 font-semibold">CSV Columns (order matters):</p>
          <code className="inline-block bg-slate-100 px-3 py-1 rounded-xl">student_id, first_name, last_name, class, term, total_fees, amount_paid</code>
          <ul className="list-disc ml-6 mt-3 space-y-1">
            <li><strong>Balance</strong> auto‑computes. <strong>Status</strong> is derived from balance.</li>
            <li>Use <em>Export CSV</em> to get an example with your current data and correct headers.</li>
            <li>To plug in a backend later, replace the local state with fetch calls to your API.</li>
          </ul>
        </div>
      </main>

      <footer className="max-w-7xl mx-auto px-4 py-10 text-xs text-slate-500">
        Built with ❤️ using React + Tailwind. Extend as needed.
      </footer>
    </div>
  );
}

function HeaderCell({label, onClick, active, dir, numeric}) {
  return (
    <th className={classNames("px-3 py-2 text-left select-none", numeric && "text-right")}
        onClick={onClick} title="Click to sort">
      <div className="inline-flex items-center gap-1 cursor-pointer">
        <span>{label}</span>
        <span className="text-slate-400 text-xs">{active ? (dir==='asc'?'▲':'▼') : '↕'}</span>
      </div>
    </th>
  );
}

function StatCard({title, value}) {
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-slate-500">{title}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}
