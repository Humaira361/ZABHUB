import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import { listPartners, getSentRequests, sendRequest, cancelRequest } from "../partnerApi";
import { getOptions } from "../profileApi";

const MAX_FILTERS = 3; // total chosen from all three drop-downs together
const FIELD = { domain: "domains", language: "languages", skill: "skills" };

export const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

export default function Partners({ user, onLogout, onNavigate, onOpen }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState([]);   // [{ type, value }]
  const [sent, setSent] = useState({});       // { zab_id: request id }
  const [busy, setBusy] = useState("");
  const [domains, setDomains] = useState([]);    
  const [languages, setLanguages] = useState([]);
  const [skills, setSkills] = useState([]);

  useEffect(() => {
    getSentRequests().then(setSent);
    listPartners(user).then(setList).catch((e) => setError(e.message));
    getOptions().then((all) => {
      const labels = (cat) => all.filter((o) => o.category === cat).map((o) => o.label);
      setDomains(labels("domain"));
      setLanguages(labels("language"));
      setSkills(labels("skill"));
    });
  }, []);

  async function send(s) {
    setBusy(s.zab_id);
    setError("");
    try {
      const res = await sendRequest(user, s);
      setSent((old) => ({ ...old, [s.zab_id]: res.id }));
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  async function cancel(s) {
    setBusy(s.zab_id);
    setError("");
    try {
      await cancelRequest(sent[s.zab_id]);
      setSent(({ [s.zab_id]: _gone, ...rest }) => rest);
    } catch (e) {
      setError(e.message);           // e.g. the other student answered already
      setSent(await getSentRequests());
    }
    setBusy("");
  }

  const full = picked.length >= MAX_FILTERS;
  const addFilter = (type, value) => setPicked((old) =>
    !value || old.length >= MAX_FILTERS || old.some((f) => f.type === type && f.value === value)
      ? old : [...old, { type, value }]);
  const removeFilter = (type, value) =>
    setPicked((old) => old.filter((f) => !(f.type === type && f.value === value)));

  const shown = useMemo(() => {
    if (!list) return [];
    const t = q.trim().toLowerCase();
    const has = (arr, v) => (arr || []).some((x) => String(x).toLowerCase() === v.toLowerCase());
    return list.filter((s) => {
      // a student must have ALL the chosen items
      if (!picked.every((f) => has(s[FIELD[f.type]], f.value))) return false;
      if (!t) return true;
      const hay = [s.full_name, s.zab_id, s.bio, ...s.domains, ...(s.languages || []), ...s.skills, ...s.tools].join(" ").toLowerCase();
      return hay.includes(t);
    });
  }, [list, q, picked]);

  const filtering = !!(q.trim() || picked.length);
  function clearFilters() { setQ(""); setPicked([]); }

  // one drop-down: choosing an item adds it below, then the box goes back to its title
  const dropdown = (type, title, options, label) => (
    <select className="input" value="" disabled={full} aria-label={label}
            onChange={(e) => addFilter(type, e.target.value)}>
      <option value="">{title}</option>
      {options.filter((o) => !picked.some((f) => f.type === type && f.value === o))
              .map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="partners">
      <main className="page">
        <h1>Find a partner</h1>
        <p className="lead">Click a name to see the full profile, or send a request straight from the list.</p>

        <div className="search-bar">
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
                 placeholder="Search by name, ZAB ID, programming language, skill, domain or tool" aria-label="Search students" />
          {dropdown("domain", "Add a domain", domains, "Filter by domain")}
          {dropdown("language", "Add a programming language", languages, "Filter by programming language")}
          {dropdown("skill", "Add a skill", skills, "Filter by skill")}
          {filtering && <button type="button" className="btn-back search-clear" onClick={clearFilters}>Clear</button>}
        </div>

        {picked.length > 0 && (
          <div className="filter-picks">
            {picked.map((f) => (
              <span key={f.type + f.value} className="chip">
                {f.value}
                <button type="button" aria-label={`Remove ${f.value}`}
                        onClick={() => removeFilter(f.type, f.value)}>&times;</button>
              </span>
            ))}
          </div>
        )}

        {error && <div className="error">{error}</div>}
        {!list && !error && <p className="muted">Loading profiles...</p>}

        {list && (
          <>
            <p className="count">{shown.length} of {list.length} students</p>
            {shown.length === 0 ? (
              <div className="empty">
                {list.length === 0
                  ? "No other student has completed a profile yet."
                  : "No student matches your search. Try a different word or clear the filters."}
              </div>
            ) : (
              <div className="sheet">
                <div className="dir-head"><span>Student</span><span>Request</span></div>
                {shown.map((s) => {
                  const done = sent[s.zab_id] != null;
                  const taken = s.in_group === true;   
                  return (
                    <div key={s.zab_id} className="dir-row">
                      <button type="button" className="dir-who" onClick={() => onOpen(s)} title="View profile">
                        <Avatar name={s.full_name} src={s.photo} className="av-lg" />
                        <span className="dir-text">
                          <b>{s.full_name}</b>
                          <span className="muted">{[s.program, s.batch && `Batch ${s.batch}`, s.campus].filter(Boolean).join(" · ")}</span>
                        </span>
                      </button>
                      <div className="dir-actions">
                        {done && !taken ? (
                          <button type="button" className="btn-back dir-btn" disabled={busy === s.zab_id}
                                  onClick={() => cancel(s)}>
                            {busy === s.zab_id ? "Cancelling..." : "Cancel request"}
                          </button>
                        ) : (
                          <button type="button" className="btn-navy dir-btn" disabled={taken || busy === s.zab_id}
                                  title={taken ? "This student is already in a group" : undefined}
                                  onClick={() => send(s)}>
                            {taken ? "Already in a group" : busy === s.zab_id ? "Please wait..." : "Send request"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}