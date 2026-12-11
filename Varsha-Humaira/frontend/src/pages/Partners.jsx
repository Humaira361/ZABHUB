import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import { listPartners, getSentIds, sendRequest } from "../partnerApi";
import { getOptions } from "../profileApi";

export const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

export default function Partners({ user, onLogout, onNavigate, onOpen }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [domain, setDomain] = useState("");
  const [language, setLanguage] = useState("");   
  const [skill, setSkill] = useState("");
  const [sent, setSent] = useState([]);      
  const [busy, setBusy] = useState("");
  const [domains, setDomains] = useState([]);    
  const [languages, setLanguages] = useState([]);
  const [skills, setSkills] = useState([]);

  useEffect(() => {
    getSentIds().then(setSent);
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
      await sendRequest(user, s);
      setSent((ids) => [...ids, s.zab_id]);
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  const shown = useMemo(() => {
    if (!list) return [];
    const t = q.trim().toLowerCase();
    const has = (arr, v) => (arr || []).some((x) => String(x).toLowerCase() === v.toLowerCase());
    return list.filter((s) => {
      if (domain && !has(s.domains, domain)) return false;
      if (language && !has(s.languages, language)) return false;
      if (skill && !has(s.skills, skill)) return false;
      if (!t) return true;
      const hay = [s.full_name, s.zab_id, s.bio, ...s.domains, ...(s.languages || []), ...s.skills, ...s.tools].join(" ").toLowerCase();
      return hay.includes(t);
    });
  }, [list, q, domain, language, skill]);

  const filtering = !!(q.trim() || domain || language || skill);
  function clearFilters() { setQ(""); setDomain(""); setLanguage(""); setSkill(""); }

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="partners">
      <main className="page">
        <h1>Find a partner</h1>
        <p className="lead">Click a name to see the full profile, or send a request straight from the list.</p>

        <div className="search-bar">
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
                 placeholder="Search by name, ZAB ID, programming language, skill, domain or tool" aria-label="Search students" />
          <select className="input" value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Filter by domain">
            <option value="">All domains</option>
            {domains.map((d) => <option key={d}>{d}</option>)}
          </select>
          <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Filter by programming language">
            <option value="">All programming languages</option>
            {languages.map((d) => <option key={d}>{d}</option>)}
          </select>
          <select className="input" value={skill} onChange={(e) => setSkill(e.target.value)} aria-label="Filter by skill">
            <option value="">All skills</option>
            {skills.map((d) => <option key={d}>{d}</option>)}
          </select>
          {filtering && <button type="button" className="btn-back search-clear" onClick={clearFilters}>Clear</button>}
        </div>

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
                  const done = sent.includes(s.zab_id);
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
                      <button type="button" className="btn-navy dir-btn" disabled={taken || done || busy === s.zab_id}
                              title={taken ? "This student is already in a group" : undefined}
                              onClick={() => send(s)}>
                        {taken ? "Already in a group" : done ? "Request sent" : busy === s.zab_id ? "Sending..." : "Send request"}
                      </button>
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