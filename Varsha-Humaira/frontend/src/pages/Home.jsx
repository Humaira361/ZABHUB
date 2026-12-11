import { useEffect, useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";
import { acceptRequest, cancelRequest, declineRequest } from "../partnerApi";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dateParts(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return { day: "-", mon: "" };
  return { day: d.getDate(), mon: MONTHS[d.getMonth()] };
}

function Cell({ label, value, hint, state, onClick }) {
  return (
    <div className={"dx-cell" + (onClick ? " clickable" : "")} onClick={onClick}
         role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined}
         onKeyDown={onClick ? (e) => { if (e.key === "Enter") onClick(); } : undefined}>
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

  const [busyId, setBusyId] = useState(null);
  const [flash, setFlash] = useState("");

  const load = () => api("/dashboard").then(setD).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function answer(r, accept) {
    setBusyId(r.id);
    setError("");
    setFlash("");
    try {
      if (accept === "cancel") {
        await cancelRequest(r.id);
        setFlash(`Request to ${r.full_name} cancelled.`);
      } else if (accept) {
        const res = await acceptRequest(r.id);
        setFlash(`You and ${r.full_name} are now a group${res.group_code ? ` (Group ${res.group_code})` : ""}.`);
      } else {
        await declineRequest(r.id);
        setFlash(`Request from ${r.full_name} declined.`);
      }
      await load();
    } catch (e) {
      setError(e.message);
      await load();   
    }
    setBusyId(null);
  }

  async function readNote(n) {
    if (n.is_read) return;
    setD((old) => old && {
      ...old,
      notifications: {
        unread: Math.max(0, (old.notifications?.unread || 0) - 1),
        latest: old.notifications.latest.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
      },
    });
    try {
      await api(`/dashboard/notifications/${n.id}/read`, { method: "POST" });
    } catch {
      load();   
    }
  }

  const loading = !d && !error;
  const show = (fn) => (error ? "-" : loading ? "..." : fn());

  const group = d?.group;
  const req = d?.requests;
  const deadlines = d?.deadlines || [];
  const incoming = d?.incoming_requests || [];
  const sentList = d?.sent_requests || [];
  const notes = d?.notifications?.latest || [];
  const unread = d?.notifications?.unread || 0;

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="home">
      <main className="page dx">
        <section className="dx-hero">
          <div className="dx-hero-text">
            <p className="dx-eyebrow">ZABHUB · FYP</p>
            <h1>Welcome back, {user.full_name}</h1>
            <p className="dx-hero-sub">
              {isStudent
                ? "Your FYP workspace is ready. Here's the latest for your account."
                : "Your FYP workspace is ready."}
            </p>
          </div>
          <div className="dx-hero-side">
            <span className="dx-badge">
              {user.role.charAt(0).toUpperCase() + user.role.slice(1)}{user.campus ? ` · ${user.campus}` : ""}
            </span>
            {isStudent && (
              <button type="button" className="dx-cta" onClick={() => onNavigate("partners")}>
                Find partner
              </button>
            )}
          </div>
        </section>

        {error && <div className="error">{error}</div>}
        {flash && <div className="success">{flash}</div>}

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
                value={show(() => (group ? (group.group_code ? `Group ${group.group_code}` : "Group formed") : "Not formed"))}
                hint={group ? `${group.student_count} student${group.student_count === 1 ? "" : "s"}` : "Find a partner to start"}
                onClick={group ? () => onNavigate("group") : undefined}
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
              {isStudent && (
                <div className="dx-sec">
                  <div className="dx-sec-head">
                    <h2>Partner requests</h2>
                    {incoming.length > 0 && <span className="dx-pill">{incoming.length} waiting</span>}
                  </div>
                  {loading && <p className="dx-empty">Loading...</p>}
                  {!loading && incoming.length === 0 && <p className="dx-empty">No partner requests waiting for you.</p>}
                  {incoming.map((r) => (
                    <div className="dx-req" key={r.id}>
                      <div className="dx-req-who">
                        <b>{r.full_name}</b>
                        <p>{[r.zab_id, r.program, r.batch && `Batch ${r.batch}`, r.campus].filter(Boolean).join(" · ")}</p>
                        {r.message && <p>"{r.message}"</p>}
                      </div>
                      <div className="dx-req-btns">
                        <button type="button" className="btn-navy" disabled={busyId === r.id || !!group}
                                title={group ? "You are already in a group" : undefined}
                                onClick={() => answer(r, true)}>Accept</button>
                        <button type="button" className="btn-back" disabled={busyId === r.id}
                                onClick={() => answer(r, false)}>Decline</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isStudent && sentList.length > 0 && (
                <div className="dx-sec">
                  <div className="dx-sec-head">
                    <h2>Requests you sent</h2>
                  </div>
                  {sentList.map((r) => (
                    <div className="dx-req" key={r.id}>
                      <div className="dx-req-who">
                        <b>{r.full_name}</b>
                        <p>{[r.zab_id, r.program, r.batch && `Batch ${r.batch}`, r.campus].filter(Boolean).join(" · ")} · waiting for reply</p>
                      </div>
                      <div className="dx-req-btns">
                        <button type="button" className="btn-back" disabled={busyId === r.id}
                                onClick={() => answer(r, "cancel")}>Cancel request</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="dx-sec">
                <div className="dx-sec-head">
                  <h2>Notifications</h2>
                  {unread > 0 && <span className="dx-pill">{unread} new</span>}
                </div>
                {loading && <p className="dx-empty">Loading...</p>}
                {!loading && notes.length === 0 && <p className="dx-empty">No notifications yet.</p>}
                {notes.map((n) => (
                  <div className={`dx-note ${n.is_read ? "" : "unread"}`} key={n.id}
                       role="button" tabIndex={0} title={n.is_read ? undefined : "Click to mark as read"}
                       onClick={() => readNote(n)}
                       onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); readNote(n); } }}>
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