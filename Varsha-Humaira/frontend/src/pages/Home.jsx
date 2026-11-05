import { useEffect, useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dateParts(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return { day: "-", mon: "" };
  return { day: d.getDate(), mon: MONTHS[d.getMonth()] };
}

function Cell({ label, value, hint, state }) {
  return (
    <div className="dx-cell">
      <span className="dx-cell-label">
        {state && <i className={`dx-dot ${state}`} />}
        {label}
      </span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export default function Home({ user, onLogout, onNavigate }) {
  const isStudent = user.role === "student";
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/dashboard").then(setD).catch((e) => setError(e.message));
  }, []);

  const loading = !d && !error;
  const show = (fn) => (error ? "-" : loading ? "..." : fn());

  const group = d?.group;
  const req = d?.requests;
  const deadlines = d?.deadlines || [];
  const notes = d?.notifications?.latest || [];
  const unread = d?.notifications?.unread || 0;

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="home">
      <main className="page dx">
        {/* Welcome hero */}
        <section className="dx-hero">
          <div className="dx-hero-text">
            <p className="dx-eyebrow">Dashboard</p>
            <h1>Welcome, {user.full_name}</h1>
          </div>
          {isStudent && (
            <div className="dx-hero-cta">
              <p>Find a project partner, open a profile to see skills and tools, then send a request.</p>
              <button type="button" className="dx-cta" onClick={() => onNavigate("partners")}>
                Find partner
              </button>
            </div>
          )}
        </section>

        {error && <div className="error">{error}</div>}

        {/* One single board: status row on top, content below, no gaps */}
        <section className="dx-card dx-board">
          {isStudent && (
            <div className="dx-strip">
              <Cell
                label="Profile"
                state={d ? (d.profile_completed ? "ok" : "warn") : undefined}
                value={show(() => (d.profile_completed ? "Completed" : "Not completed"))}
              />
              <Cell
                label="Group"
                state={group ? "ok" : d ? "warn" : undefined}
                value={show(() => (group ? `Group ${group.group_code}` : "Not formed"))}
                hint={group ? `${group.student_count} student${group.student_count === 1 ? "" : "s"}` : "Find a partner to start"}
              />
              <Cell
                label="Requests sent"
                value={show(() => req.sent)}
                hint={req ? (req.incoming > 0 ? `${req.incoming} waiting for your reply` : "None waiting for you") : undefined}
              />
              <Cell
                label="Supervisor"
                state={group?.supervisor_name ? "ok" : d ? "warn" : undefined}
                value={show(() => group?.supervisor_name || "Not assigned")}
              />
            </div>
          )}

          <div className="dx-main">
            <div className="dx-col">
              <div className="dx-sec">
                <div className="dx-sec-head">
                  <h2>Notifications</h2>
                  {unread > 0 && <span className="dx-pill">{unread} new</span>}
                </div>
                {loading && <p className="dx-empty">Loading...</p>}
                {!loading && notes.length === 0 && <p className="dx-empty">No notifications yet.</p>}
                {notes.map((n) => (
                  <div className={`dx-note ${n.is_read ? "" : "unread"}`} key={n.id}>
                    <i className="dx-dot" />
                    <div>
                      <b>{n.title}</b>
                      <p>{n.message}</p>
                    </div>
                  </div>
                ))}
              </div>

              {isStudent && (
                <div className="dx-sec">
                  <div className="dx-sec-head">
                    <h2>Upcoming deadlines</h2>
                  </div>
                  {loading && <p className="dx-empty">Loading...</p>}
                  {!loading && deadlines.length === 0 && <p className="dx-empty">No deadlines have been set yet.</p>}
                  {deadlines.map((x) => {
                    const p = dateParts(x.due_at);
                    return (
                      <div className="dx-deadline" key={x.id}>
                        <div className="dx-date">
                          <b>{p.day}</b>
                          <span>{p.mon}</span>
                        </div>
                        <span className="dx-dl-title">{x.title}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="dx-col dx-side">
              <div className="dx-sec">
                <div className="dx-sec-head">
                  <h2>Announcements</h2>
                </div>
                <p className="dx-empty">No announcements yet.</p>
              </div>
              {isStudent && (
                <div className="dx-sec">
                  <div className="dx-sec-head">
                    <h2>Find a supervisor</h2>
                  </div>
                  <p className="dx-empty">
                    {group?.supervisor_name
                      ? `Your supervisor is ${group.supervisor_name}.`
                      : "Browse supervisors, check their areas of interest, then send a request."}
                  </p>
                  <button type="button" className="dx-cta dx-cta-sm" onClick={() => onNavigate("supervisors")}>
                    Find supervisor
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}