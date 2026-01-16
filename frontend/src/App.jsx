import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

import * as XLSX from "xlsx";

const API = "http://127.0.0.1:8000";

function toNumberOrNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1; 
  if (b === null || b === undefined) return -1;
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b);
  return a < b ? -1 : 1;
}


export default function App() {
  const [companies, setCompanies] = useState([]);
  const [symbol, setSymbol] = useState("");
  const [error, setError] = useState("");
  const [loadingSeed5, setLoadingSeed5] = useState(false);
  const [loadingSeed20, setLoadingSeed20] = useState(false);

  // filtre
  const [peMin, setPeMin] = useState("");
  const [peMax, setPeMax] = useState("");
  const [pbMin, setPbMin] = useState("");
  const [pbMax, setPbMax] = useState("");

  // sortare
  const [sortKey, setSortKey] = useState("symbol"); 
  const [sortDir, setSortDir] = useState("asc"); 

  // limită pentru grafice (top N)
  const [topN, setTopN] = useState(10);

  const params = useMemo(() => {
    const p = {};
    const pe_min = toNumberOrNull(peMin);
    const pe_max = toNumberOrNull(peMax);
    const pb_min = toNumberOrNull(pbMin);
    const pb_max = toNumberOrNull(pbMax);

    if (pe_min !== null) p.pe_min = pe_min;
    if (pe_max !== null) p.pe_max = pe_max;
    if (pb_min !== null) p.pb_min = pb_min;
    if (pb_max !== null) p.pb_max = pb_max;

    return p;
  }, [peMin, peMax, pbMin, pbMax]);


  //export in excel

function exportExcel() {
  if (sortedCompanies.length === 0) {
    alert("No companies to export.");
    return;
  }

  const data = sortedCompanies.map(c => ({
    Symbol: c.symbol,
    Name: c.name || "",
    "P/E": c.pe ?? "",
    "P/B": c.pb ?? "",
    Updated: c.updated_at ? new Date(c.updated_at).toLocaleString() : ""
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Companies");

  XLSX.writeFile(workbook, "companies.xlsx");
}



  async function loadCompanies() {
    setError("");
    try {
      const res = await axios.get(`${API}/companies`, { params });
      setCompanies(res.data);
    } catch (e) {
      setError("We can not access backend");
    }
  }

  async function addOrRefresh() {
    setError("");
    const s = symbol.trim().toUpperCase();
    if (!s) return;

    try {
      await axios.post(`${API}/companies/${encodeURIComponent(s)}`);
      setSymbol("");
      await loadCompanies();
    } catch (e) {
      setError("Error adding.");
    }
  }

  async function seed5() {
    setError("");
    setLoadingSeed5(true);
    try {
      await axios.post(`${API}/companies/seed`);
      await loadCompanies();
    } catch (e) {
      setError("Error seeding 5.");
    } finally {
      setLoadingSeed5(false);
    }
  }

  async function seed20() {
    setError("");
    setLoadingSeed20(true);
    try {
      await axios.post(`${API}/companies/seed20`);
      await loadCompanies();
    } catch (e) {
      setError("Error seeding 20");
    } finally {
    setLoadingSeed20(false);
    }
  }

  async function clearAll() {
    setError("");
    if (!confirm("Are you sure you want to delete all companies?")) return;

    try {
      await axios.delete(`${API}/companies`);
      await loadCompanies();
    } catch (e) {
      setError("We could not delete them all.");
    }
  }

  async function deleteCompany(id) {
  if (!confirm("Delete this company?")) return;

  try {
    await axios.delete(`${API}/companies/${id}`);
    await loadCompanies();
  } catch (e) {
    setError("We could not delete.");
  }
}


  useEffect(() => {
    loadCompanies();
    
  }, [params]);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const sortedCompanies = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;

    return [...companies].sort((x, y) => {
      let ax = x[sortKey];
      let ay = y[sortKey];

      // updated_at: sort după date
      if (sortKey === "updated_at") {
        ax = ax ? new Date(ax).getTime() : null;
        ay = ay ? new Date(ay).getTime() : null;
      }

      return compare(ax, ay) * dir;
    });
  }, [companies, sortKey, sortDir]);

  
  const chartDataPE = useMemo(() => {
    const withPE = sortedCompanies
      .filter((c) => c.pe !== null && c.pe !== undefined)
      .map((c) => ({ symbol: c.symbol, value: Number(c.pe) }));

    
    withPE.sort((a, b) => b.value - a.value);

    return withPE.slice(0, topN);
  }, [sortedCompanies, topN]);

  const chartDataPB = useMemo(() => {
    const withPB = sortedCompanies
      .filter((c) => c.pb !== null && c.pb !== undefined)
      .map((c) => ({ symbol: c.symbol, value: Number(c.pb) }));

    withPB.sort((a, b) => b.value - a.value);

    return withPB.slice(0, topN);
  }, [sortedCompanies, topN]);

  const sortArrow = (key) => {
    if (sortKey !== key) return "";
    return sortDir === "asc" ? " ▲" : " ▼";
  };

  const thStyle = {
    cursor: "pointer",
    userSelect: "none",
  };

  return (
    <div style={{ width: "min(1100px, 100%)", padding: "40px 16px" }}>


      <h1 style={{ textAlign: "center", marginTop: 0 }}>StockMetrics (P/E & P/B)</h1>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <input
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          placeholder="Symbol (ex: AAPL)"
          style={{ padding: 10, width: 220 }}
        />
        <button onClick={addOrRefresh} style={{ padding: "10px 14px" }}>
          Add Company
        </button>
        <button onClick={seed5} disabled={loadingSeed5} style={{ padding: "10px 14px" }}>
          {loadingSeed5 ? "Seeding 5..." : "Seed 5 companies"}
        </button>
        <button onClick={seed20} disabled={loadingSeed20} style={{ padding: "10px 14px" }}>
          {loadingSeed20 ? "Seeding 20..." : "Seed 20 companies"}
        </button>
        <button onClick={clearAll} style={{ padding: "10px 14px" }}>
          Delete all data
        </button>
        <button onClick={exportExcel} style={{ padding: "10px 14px" }}>
          Export in Excel
        </button>

      </div>

      <h3>Filtre</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 18 }}>
        <input value={peMin} onChange={(e) => setPeMin(e.target.value)} placeholder="P/E min" style={{ padding: 10 }} />
        <input value={peMax} onChange={(e) => setPeMax(e.target.value)} placeholder="P/E max" style={{ padding: 10 }} />
        <input value={pbMin} onChange={(e) => setPbMin(e.target.value)} placeholder="P/B min" style={{ padding: 10 }} />
        <input value={pbMax} onChange={(e) => setPbMax(e.target.value)} placeholder="P/B max" style={{ padding: 10 }} />
      </div>
  
      {error && (
        <div style={{ background: "#ffe8e8", border: "1px solid #ffb3b3", padding: 12, marginBottom: 12 }}>
          {error}
        </div>
      )}

      {/* Controls grafice */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "16px 0" }}>
        <div><b>Graphs</b></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span>Top N:</span>
          <select value={topN} onChange={(e) => setTopN(Number(e.target.value))} style={{ padding: 8 }}>
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={20}>20</option>
          </select>
        </div>
      </div>

      {/* Grafice */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 22 }}>
        <div style={{ border: "1px solid #ddd", borderRadius: 10, padding: 12 }}>
          <h3 style={{ marginTop: 0 }}>P/E (Top {topN})</h3>
          <div style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartDataPE}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="symbol" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ border: "1px solid #ddd", borderRadius: 10, padding: 12 }}>
          <h3 style={{ marginTop: 0 }}>P/B (Top {topN})</h3>
          <div style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartDataPB}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="symbol" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tabel + sortare */}
      <h3>Companies</h3>
<table width="100%" cellPadding="10" style={{ borderCollapse: "collapse" }}>
  <thead>
    <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
      <th style={thStyle} onClick={() => toggleSort("symbol")}>
        Symbol{sortArrow("symbol")}
      </th>
      <th style={thStyle} onClick={() => toggleSort("name")}>
        Name{sortArrow("name")}
      </th>
      <th style={thStyle} onClick={() => toggleSort("pe")}>
        P/E{sortArrow("pe")}
      </th>
      <th style={thStyle} onClick={() => toggleSort("pb")}>
        P/B{sortArrow("pb")}
      </th>
      <th style={thStyle} onClick={() => toggleSort("updated_at")}>
        Updated{sortArrow("updated_at")}
      </th>
      <th>Actions</th>
    </tr>
  </thead>

  <tbody>
    {sortedCompanies.map((c) => (
      <tr key={c.id} style={{ borderBottom: "1px solid #f0f0f0" }}>
        <td><b>{c.symbol}</b></td>
        <td>{c.name || "-"}</td>
        <td>{c.pe ?? "-"}</td>
        <td>{c.pb ?? "-"}</td>
        <td>{c.updated_at ? new Date(c.updated_at).toLocaleString() : "-"}</td>
        <td>
          <button
            onClick={() => deleteCompany(c.id)}
            style={{
              padding: "6px 10px",
              borderRadius: 6,
              cursor: "pointer",
              border: "1px solid #ff4d4d",
              background: "transparent",
              color: "#ff4d4d",
              }}
            >
              Delete
            </button>
         </td>
        </tr>
      ))}

      {sortedCompanies.length === 0 && (
        <tr>
          <td colSpan="6" style={{ padding: 14, color: "#666" }}>
            Nu există companii în DB (apasă “Seed 5”).
          </td>
        </tr>
      )}
    </tbody>
  </table>


      <p style={{ marginTop: 14, color: "#666" }}>
        Tip: click on the table header to sort (click again = reverse the sort).
      </p>
    </div>
  );
}
