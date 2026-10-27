import { useEffect, useState } from "react";
import { api } from "../api";
import { ROLE_NAMES } from "../constants";
import AppShell from "../components/AppShell";

function Row({ label, value }) {
  return (
    <div className="row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="panel">
      <div className="panel-head"><h2>{title}</h2></div>
      <div className="panel-body">{children}</div>
    </div>
  );
}

const when = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export default function Home({ user, onLogout, onNavigate }) {
  const isStudent = user.role === "student";
  const [d, setD] = useState(null);        // the answer of GET /dashboard
  const [error, setError] = useState("");

  // the numbers come from the database through the backend /dashboard route
  useEffect(() => {
    api("/dashboard").then(setD).catch((e) => setError(e.message));
  }, []);

  const loading = !d && !error;
  const show = (fn) => (error ? "-" : loading ? "..." : fn());   // "..." while loading, "-" if the server failed

  const group = d?.group;
  const req = d?.requests;
  const deadlines = d?.deadlines || [];
  const notes = d?.notifications?.latest || [];
  const unread = d?.notifications?.unread || 0;

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="home">
      <main className="page">
        <h1>Welcome, {user.full_name}</h1>
        <p className="lead">{ROLE_NAMES[user.role]} · {user.campus} campus</p>

        {error && <div className="error">{error}</div>}

        {isStudent && (
          <div className="stats">
            <Stat label="Profile" value={show(() => (d.profile_completed ? "Completed" : "Not completed"))} />
            <Stat label="Group"
                  value={show(() => (group ? `Group ${group.group_code}` : "Not formed"))}
                  hint={group ? `${group.student_count} student${group.student_count === 1 ? "" : "s"}` : "Find a partner to start"} />
            <Stat label="Requests sent"
                  value={show(() => req.sent)}
                  hint={req ? (req.incoming > 0 ? `${req.incoming} waiting for your reply` : "No requests waiting for you") : undefined} />
            <Stat label="Supervisor" value={show(() => (group?.supervisor_name || "Not assigned"))} />
          </div>
        )}

        <div className="dash-grid">
          {isStudent && (
            <Panel title="Next step">
              <p className="sec-text pad">Find a project partner. Open a profile to see skills and tools, then send a request.</p>
              <div className="pad-b">
                <button type="button" className="btn-navy" onClick={() => onNavigate("partners")}>Find partner</button>
              </div>
            </Panel>
          )}

          <Panel title="Announcements">
            <p className="muted pad">No announcements yet.</p>
          </Panel>

          {isStudent && (
            <Panel title="Upcoming deadlines">
              {loading && <p className="muted pad">Loading...</p>}
              {!loading && deadlines.length === 0 && <p className="muted pad">No deadlines have been set yet.</p>}
              {deadlines.map((x) => <Row key={x.id} label={x.title} value={when(x.due_at)} />)}
            </Panel>
          )}

          <Panel title={unread > 0 ? `Notifications (${unread} new)` : "Notifications"}>
            {loading && <p className="muted pad">Loading...</p>}
            {!loading && notes.length === 0 && <p className="muted pad">No notifications yet.</p>}
            {notes.map((n) => (
              <div className="row" key={n.id}>
                <div>
                  <b>{n.title}</b>
                  <div className="muted">{n.message}</div>
                </div>
                {!n.is_read && <em className="soon">New</em>}
              </div>
            ))}
          </Panel>

          <Panel title="Your details">
            <Row label="ZAB ID" value={user.zab_id} />
            <Row label="E-mail" value={user.email} />
            <Row label="Role" value={ROLE_NAMES[user.role]} />
            <Row label="Campus" value={user.campus} />
            {user.program && <Row label="Program" value={user.program} />}
            {isStudent && user.batch && <Row label="Batch" value={user.batch} />}
          </Panel>
        </div>
      </main>
    </AppShell>
  );
}