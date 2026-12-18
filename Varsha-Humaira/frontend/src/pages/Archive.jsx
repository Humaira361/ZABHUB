import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";
import "../Archive.css";

const STEP = 20;   // the list grows 20 projects at a time

export default function Archive({ user, onLogout, onNavigate }) {
  const [projects, setProjects] = useState(null);   // null = still loading
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [batch, setBatch] = useState("");
  const [domain, setDomain] = useState("");
  const [limit, setLimit] = useState(STEP);

  useEffect(() => {
    api("/archive").then(setProjects).catch((e) => setError(e.message));
  }, []);

  // the filter lists come from the data itself
  const batches = useMemo(
    () => [...new Set((projects || []).flatMap((p) => p.batches))].sort().reverse(),
    [projects],
  );
  const domains = useMemo(
    () => [...new Set((projects || []).flatMap((p) => p.domains))].sort((a, b) => a.localeCompare(b)),
    [projects],
  );

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (projects || []).filter((p) => {
      if (batch && !p.batches.includes(batch)) return false;
      if (domain && !p.domains.includes(domain)) return false;
      if (t && !(p.project_name + " " + p.description).toLowerCase().includes(t)) return false;
      return true;
    });
  }, [projects, q, batch, domain]);

  const shown = matches.slice(0, limit);
  const filtering = !!(q.trim() || batch || domain);

  function change(setter) {
    return (e) => { setter(e.target.value); setLimit(STEP); };
  }
  function clearFilters() { setQ(""); setBatch(""); setDomain(""); setLimit(STEP); }

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="archive">
      <main className="page">
        <h1>Project archive</h1>
        <p className="lead">Past final year projects.</p>

        {error && <div className="error">{error}</div>}
        {!projects && !error && <p className="muted">Loading...</p>}

        {projects && (
          <>
            <div className="search-bar">
              <input className="input" type="search" value={q} onChange={change(setQ)}
                     placeholder="Search by project name or words in the description" aria-label="Search projects" />
              <select className="input" value={batch} onChange={change(setBatch)} aria-label="Filter by batch">
                <option value="">All batches</option>
                {batches.map((b) => <option key={b} value={b}>Batch {b}</option>)}
              </select>
              <select className="input" value={domain} onChange={change(setDomain)} aria-label="Filter by domain">
                <option value="">All domains</option>
                {domains.map((d) => <option key={d}>{d}</option>)}
              </select>
              {filtering && <button type="button" className="btn-back search-clear" onClick={clearFilters}>Clear</button>}
            </div>

            <p className="count" style={{ margin: "14px 0 10px" }}>
              {matches.length} of {projects.length} projects
            </p>

            {matches.length === 0 && (
              <div className="empty">No project matches. Try a different word or clear the filters.</div>
            )}

            {matches.length > 0 && (
              <div className="arct-wrap">
                <table className="arct">
                  <thead>
                    <tr>
                      <th className="col-title">Project</th>
                      <th className="col-domain">Domain</th>
                      <th className="col-batch">Batch</th>
                      <th className="col-desc">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((p) => (
                      <tr key={p.id}>
                        <td className="col-title" data-label="Project">
                          <span className="arct-title">{p.project_name}</span>
                        </td>
                        <td className="col-domain" data-label="Domain">
                          <div className="arct-domains">
                            {p.domains.map((d) => (
                              <span className="arct-domain" key={d}>{d}</span>
                            ))}
                          </div>
                        </td>
                        <td className="col-batch" data-label="Batch">
                          <div className="arct-batches">
                            {p.batches.map((b) => (
                              <span className="arct-batch" key={b}>{b}</span>
                            ))}
                          </div>
                        </td>
                        <td className="col-desc" data-label="Description">
                          <p className="arct-desc">{p.description}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {matches.length > shown.length && (
                  <div className="arct-more">
                    <button type="button" className="btn-back" onClick={() => setLimit(limit + STEP)}>
                      +{matches.length - shown.length} more projects
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}