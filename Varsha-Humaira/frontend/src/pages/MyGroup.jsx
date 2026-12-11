import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import { photoUrl } from "../profileApi";

const STATUS = {
  open: "Group formed",
  request_pending: "Supervisor request sent",
  confirmed: "Supervisor confirmed",
  completed: "Completed",
};

const POLL_MS = 3000;   

const firstName = (name) => (name || "").split(" ")[0];

function timeOf(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dayOf(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

export default function MyGroup({ user, onLogout, onNavigate }) {
  const [group, setGroup] = useState(undefined);   
  const [error, setError] = useState("");
  const [tab, setTab] = useState("chat");          
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);   
  const [deleting, setDeleting] = useState(false);
  const lastId = useRef(0);
  const listRef = useRef(null);

  useEffect(() => {
    api("/group/me").then((r) => setGroup(r.group)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!group) return;
    let alive = true;

    async function load() {
      try {
        const fresh = await api(`/group/messages?after=${lastId.current}`);
        if (!alive || fresh.length === 0) return;
        lastId.current = fresh[fresh.length - 1].id;
        setMessages((old) => [...old, ...fresh]);
      } catch { /* the next round tries again */ }
    }

    load();
    const timer = setInterval(load, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [group]);

  useEffect(() => {
    const box = listRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, tab]);

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      await api("/group/messages", { method: "POST", body: JSON.stringify({ body }) });
      setText("");
      const fresh = await api(`/group/messages?after=${lastId.current}`);
      if (fresh.length) {
        lastId.current = fresh[fresh.length - 1].id;
        setMessages((old) => [...old, ...fresh]);
      }
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  }

  async function deleteGroup() {
    setDeleting(true);
    setError("");
    try {
      await api("/group/me", { method: "DELETE" });
      setGroup(null);
      setMessages([]);
      lastId.current = 0;
    } catch (err) {
      setError(err.message);
    }
    setConfirmDel(false);
    setDeleting(false);
  }

  const members = group ? group.members : [];
  const students = members.filter((m) => m.role === "student");
  const supervisor = members.find((m) => m.role === "supervisor");
  const groupName = group
    ? group.group_code
      ? `Group ${group.group_code}`
      : students.map((m) => firstName(m.full_name)).join(" & ")
    : "";

  let lastDay = "";

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="group">
      <main className="page grp-page">
        {error && <div className="error">{error}</div>}
        {group === undefined && !error && <p className="muted">Loading...</p>}

        {group === null && (
          <div className="empty">
            You are not in a group yet. Find a partner and send a request, or accept a request on your dashboard.
            <div style={{ marginTop: 14 }}>
              <button type="button" className="btn-navy" onClick={() => onNavigate("partners")}>Find partner</button>
            </div>
          </div>
        )}

        {group && (
          <div className="wa">
            <div className="wa-head">
              <span className="wa-logo">{(groupName || "G")[0].toUpperCase()}</span>
              <div className="wa-title">
                <b>{groupName}</b>
                <span>
                  {members.map((m) => (m.is_me ? "You" : firstName(m.full_name))).join(", ")}
                  {" · "}{STATUS[group.status] || group.status}
                </span>
              </div>
            </div>

            <div className="wa-tabs">
              <button type="button" className={tab === "chat" ? "on" : ""} onClick={() => setTab("chat")}>Chat</button>
              <button type="button" className={tab === "members" ? "on" : ""} onClick={() => setTab("members")}>Members</button>
              <button type="button" disabled>Tasks <em className="soon">Soon</em></button>
              <button type="button" disabled>Progress <em className="soon">Soon</em></button>
              <button type="button" disabled>Work links <em className="soon">Soon</em></button>
            </div>

            {tab === "chat" && (
              <>
                {!supervisor && (
                  <div className="wa-banner">
                    <span>
                      {group.status === "request_pending"
                        ? "Your supervisor request is waiting for an answer."
                        : "Your group has no supervisor yet."}
                    </span>
                    <button type="button" className="btn-navy" onClick={() => onNavigate("supervisors")}>
                      {group.status === "request_pending" ? "View request" : "Find supervisor"}
                    </button>
                  </div>
                )}

                <div className="wa-list" ref={listRef}>
                  {messages.length === 0 && <p className="wa-empty">No messages yet. Say hello to your group.</p>}
                  {messages.map((m) => {
                    const day = dayOf(m.created_at);
                    const showDay = day !== lastDay;
                    lastDay = day;
                    return (
                      <div key={m.id}>
                        {showDay && <div className="wa-day"><span>{day}</span></div>}
                        {m.kind === "system" ? (
                          <div className="wa-system"><span>{m.body}</span></div>
                        ) : (
                          <div className={"wa-row " + (m.is_me ? "me" : "other")}>
                            <div className="wa-bubble">
                              {!m.is_me && <b className="wa-name">{m.sender || "Member"}</b>}
                              <span className="wa-text">{m.body}</span>
                              <small>{timeOf(m.created_at)}</small>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form className="wa-compose" onSubmit={send}>
                  <textarea
                    className="wa-input"
                    rows={1}
                    maxLength={1000}
                    value={text}
                    placeholder="Type a message"
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) send(e);
                    }}
                  />
                  <button type="submit" className="btn-navy" disabled={!text.trim() || sending}>Send</button>
                </form>
              </>
            )}

            {tab === "members" && (
              <div className="wa-members">
                <div className="grp-summary">
                  <div><span>Group number</span><b>{group.group_code || "Not assigned yet"}</b></div>
                  <div><span>Status</span><b>{STATUS[group.status] || group.status}</b></div>
                  <div><span>Students</span><b>{students.length}</b></div>
                  <div><span>Supervisor</span><b>{supervisor ? supervisor.full_name : "Not assigned"}</b></div>
                </div>
                <div className="sheet">
                  <div className="dir-head"><span>Group members</span><span>Role</span></div>
                  {members.map((m) => (
                    <div className="dir-row" key={m.zab_id}>
                      <div className="dir-who" style={{ cursor: "default" }}>
                        <Avatar name={m.full_name} src={photoUrl(m.photo_url)} className="av-lg" />
                        <span className="dir-text">
                          <b>{m.full_name}{m.is_me ? " (You)" : ""}</b>
                          <span className="muted">
                            {[m.zab_id, m.program, m.batch && `Batch ${m.batch}`, m.campus].filter(Boolean).join(" · ")}
                          </span>
                          <span className="muted">{m.email}</span>
                        </span>
                      </div>
                      <span className={"grp-role " + m.role}>
                        {m.role === "student" ? (m.is_me ? "You" : "Partner") : "Supervisor"}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grp-danger">
                  <div>
                    <b>Delete group</b>
                    <small>
                      {supervisor || !group.can_delete
                        ? "Your group has a supervisor, so it cannot be deleted now."
                        : "This removes you and your partner from the group. You can then find new partners."}
                    </small>
                  </div>
                  {!confirmDel ? (
                    <button type="button" className="btn-danger" disabled={!!supervisor || !group.can_delete}
                            onClick={() => setConfirmDel(true)}>Delete group</button>
                  ) : (
                    <div className="grp-confirm">
                      <span>Are you sure?</span>
                      <button type="button" className="btn-danger" disabled={deleting} onClick={deleteGroup}>
                        {deleting ? "Deleting..." : "Yes, delete"}
                      </button>
                      <button type="button" className="btn-back" disabled={deleting} onClick={() => setConfirmDel(false)}>Cancel</button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </AppShell>
  );
}