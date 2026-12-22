import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import AppShell from "../components/AppShell";

const SHOW_FIRST = 4;   
const MAX_ADVISORS = 3; 

const CHOICE_STATUS = {
  holding: "Has your request now",
  waiting: "Waiting for his turn",
  declined: "Declined",
  accepted: "Accepted",
};

// "AI, Data Science (ML, DL), and Cloud" -> ["AI", "Data Science (ML, DL)", "Cloud"]
function splitList(text) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of text || "") {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim().replace(/^and\s+/i, "").replace(/\.$/, "")).filter(Boolean);
}

const initialOf = (name) => (name || "?").replace(/^Dr\.?\s*/i, "")[0] || "?";

const fmtDate = (d) =>
  d ? new Date(d).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

export default function Supervisors({ user, onLogout, onNavigate }) {
  const [info, setInfo] = useState(null);        // what the server says about our group and request
  const [advisors, setAdvisors] = useState([]);  // the advisor list (backend/advisors.csv)
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);         // "+N more" opened
  const [openKey, setOpenKey] = useState("");    // advisor whose details are open
  const [openIdea, setOpenIdea] = useState(0);   // idea whose description is open (1 or 2)
  const [confirmKey, setConfirmKey] = useState("");   // advisor we are about to send the request to
  const [form, setForm] = useState({ idea1_title: "", idea1_description: "", idea2_title: "", idea2_description: "" });
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState(null);   // { key, message }: shown under that advisor's row
  const [toast, setToast] = useState("");             // the green pop-up
  const [busy, setBusy] = useState(false);

  const load = () => {
    api("/supervisors/request").then(setInfo).catch((e) => setError(e.message));
    api("/supervisors/directory").then(setAdvisors).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const keyOf = (a) => a.email || a.full_name;

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return advisors.filter((a) => !t || [a.full_name, a.specialization, a.email].join(" ").toLowerCase().includes(t));
  }, [advisors, q]);

  const searching = q.trim() !== "";
  const shown = searching || all ? matches : matches.slice(0, SHOW_FIRST);
  const hidden = matches.length - shown.length;

  const setField = (name) => (e) => setForm({ ...form, [name]: e.target.value });
  const ideasDone = ["idea1_title", "idea1_description", "idea2_title", "idea2_description"]
    .every((k) => form[k].trim());

  const req = info?.request;
  const pending = !!req && req.status === "PENDING";
  const canFirst = !!info?.can_send;   // no request yet: write the two ideas, then send to the first advisor
  const canAdd = !!info?.can_add;      // a request is out: add more advisors (3 at most)
  const canSend = canFirst || canAdd;
  const requestedIds = pending ? req.supervisors.map((s) => s.supervisor_id) : [];
  const ideas = req
    ? [
        { n: 1, title: req.idea1, description: req.idea1_description },
        ...(req.idea2 ? [{ n: 2, title: req.idea2, description: req.idea2_description }] : []),
      ]
    : [];

  function askSend(a) {
    setError("");
    setSendError(null);
    if (a.slots_available <= 0) {
      setSendError({ key: keyOf(a), message: "Slots are closed" });
      return;
    }
    if (canFirst && !ideasDone) {
      setError("Write both ideas (title and description) first, then send the request.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setConfirmKey(keyOf(a));
  }

  async function send(a) {
    setBusy(true);
    setError("");
    setSendError(null);
    try {
      if (canAdd) {
        await api("/supervisors/request/add", { method: "POST", body: JSON.stringify({ supervisor_id: a.supervisor_id }) });
      } else {
        await api("/supervisors/request", {
          method: "POST",
          body: JSON.stringify({ ...form, supervisor_ids: [a.supervisor_id] }),
        });
      }
      setConfirmKey("");
      setToast(`Request sent to ${a.full_name}`);
      load();
    } catch (err) {

      setSendError({ key: keyOf(a), message: err.message || "The request could not be sent" });
      setConfirmKey("");
    }
    setBusy(false);
  }

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="supervisors">
      {toast && <div className="toast" role="status">{toast}</div>}
      <main className="page">
        <h1>Find a supervisor</h1>
        <p className="lead">
          {canFirst && "Write your two project ideas, then send a request to the advisor you want."}
          {canAdd && "Your request is out. You can ask up to 3 advisors with the same two ideas."}
          {!canSend && "Browse the advisors and see their details."}
        </p>

        {error && <div className="error">{error}</div>}
        {!info && !error && <p className="muted">Loading...</p>}

        {info && info.group === false && (
          <div className="empty" style={{ marginBottom: 18 }}>
            You need a group before you can ask a supervisor. Find a partner first.
            <div style={{ marginTop: 14 }}>
              <button type="button" className="btn-navy" onClick={() => onNavigate("partners")}>Find partner</button>
            </div>
          </div>
        )}

        {info?.supervisor_name && (
          <div className="success" style={{ marginBottom: 18 }}>
            Your supervisor is <b>{info.supervisor_name}</b>. He is now in your group chat.
            <div style={{ marginTop: 10 }}>
              <button type="button" className="btn-navy" onClick={() => onNavigate("group")}>Open group</button>
            </div>
          </div>
        )}

        {pending && !info.supervisor_name && (
          <div className="sheet req-sum" style={{ marginBottom: 18 }}>
            <div className="req-line">
              <span className="req-label">Asked ({req.supervisors.length} of {MAX_ADVISORS})</span>
              <div className="req-advs">
                {req.supervisors.map((s) => (
                  <span className="req-adv" key={s.order} title={CHOICE_STATUS[s.status] || s.status}>
                    <i>{s.order}</i>
                    <b>{s.name}</b>
                    <small>{CHOICE_STATUS[s.status] || s.status}</small>
                  </span>
                ))}
              </div>
            </div>
            <div className="req-line">
              <span className="req-label">Ideas</span>
              <div className="req-ideas">
                <div className="req-idea-tabs">
                  {ideas.map((i) => (
                    <button type="button" key={i.n} className={`idea-tab ${openIdea === i.n ? "on" : ""}`}
                            aria-expanded={openIdea === i.n}
                            onClick={() => setOpenIdea(openIdea === i.n ? 0 : i.n)}>
                      {i.title}
                    </button>
                  ))}
                </div>
                {ideas.filter((i) => i.n === openIdea).map((i) => (
                  <div className="idea-desc" key={i.n}>
                    <p>{i.description}</p>
                    <small>Sent on {fmtDate(req.sent_at)}{req.expires_at ? ` · Answer expected before ${fmtDate(req.expires_at)}` : ""}</small>
                  </div>
                ))}
              </div>
            </div>
            <p className="muted req-note">
              The first advisor answers first. If he declines, your request goes to the next one.
            </p>
          </div>
        )}

        {/* 1. the two ideas: only before the first request is sent */}
        {canFirst && (
          <div className="sheet" style={{ marginBottom: 18 }}>
            <div className="sec">
              <div className="sec-head"><h3>1. Your two project ideas</h3></div>
              <div className="idea-grid">
                <div className="idea-box">
                  <h4>Idea 1</h4>
                  <label>Title</label>
                  <input className="input" maxLength={255} value={form.idea1_title} onChange={setField("idea1_title")} />
                  <label>Description</label>
                  <textarea className="input sup-area" maxLength={2000} value={form.idea1_description}
                            onChange={setField("idea1_description")} />
                </div>
                <div className="idea-box">
                  <h4>Idea 2</h4>
                  <label>Title</label>
                  <input className="input" maxLength={255} value={form.idea2_title} onChange={setField("idea2_title")} />
                  <label>Description</label>
                  <textarea className="input sup-area" maxLength={2000} value={form.idea2_description}
                            onChange={setField("idea2_description")} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* the advisors: 4 first, then "+N more". Each one has its own Send request. */}
        {advisors.length > 0 && (
          <div className="sheet adv">
            <div className="sec">
              <div className="sec-head">
                <h3>{canFirst ? "2. Choose an advisor" : canAdd ? "Add another advisor" : "Advisors"}</h3>
                <span className="count">{matches.length} of {advisors.length} advisors</span>
              </div>
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
                     placeholder="Search by name or specialization" aria-label="Search advisors" />
            </div>
            <div className="dir-head"><span>Advisor</span><span>{canSend ? "Request" : "Details"}</span></div>

            {matches.length === 0 && <p className="muted" style={{ padding: "14px 22px" }}>No advisor matches your search.</p>}

            {shown.map((a) => {
              const key = keyOf(a);
              const open = openKey === key;
              const confirming = confirmKey === key;
              const requested = a.supervisor_id != null && requestedIds.includes(a.supervisor_id);
              const left = a.slots_available;
              return (
                <div className={`adv-item${open ? " open" : ""}${requested ? " requested" : ""}`} key={key}>
                  <div className="adv-row">
                    <button type="button" className="adv-who" aria-expanded={open}
                            onClick={() => setOpenKey(open ? "" : key)}>
                      <span className="av-lg av">{initialOf(a.full_name)}</span>
                      <span className="adv-name">
                        <b>{a.full_name}</b>
                        <small>{[a.designation, left > 0 ? `${left} slot${left === 1 ? "" : "s"} left` : "No slots left"].filter(Boolean).join(" · ")}</small>
                      </span>
                    </button>

                    <div className="adv-actions">
                      <button type="button" className="btn-back dir-btn" onClick={() => setOpenKey(open ? "" : key)}>
                        {open ? "Hide" : "Details"}
                      </button>
                      {requested && <span className="adv-requested">Request sent</span>}
                      {canSend && !requested && !confirming && (
                        <button type="button" className="btn-navy dir-btn" disabled={!a.supervisor_id || busy}
                                title={a.supervisor_id ? undefined : "This advisor has not signed up on ZabHub yet"}
                                onClick={() => askSend(a)}>
                          {a.supervisor_id ? "Send request" : "Not on ZabHub yet"}
                        </button>
                      )}
                      {canSend && !requested && confirming && (
                        <span className="adv-confirm">
                          <span>Send to {a.full_name.split(" ")[0]}?</span>
                          <button type="button" className="btn-navy dir-btn" disabled={busy} onClick={() => send(a)}>
                            {busy ? "Sending..." : "Yes, send"}
                          </button>
                          <button type="button" className="btn-back dir-btn" disabled={busy} onClick={() => setConfirmKey("")}>
                            Cancel
                          </button>
                        </span>
                      )}
                    </div>
                  </div>

                  {sendError && sendError.key === key && (
                    <div className="error adv-error">Request not sent: {sendError.message}</div>
                  )}

                  {open && (
                    <div className="adv-detail">
                      <div className="adv-grid">
                        <div><span>Designation</span><b>{a.designation || "-"}</b></div>
                        <div><span>Qualification</span><b>{a.qualification || "-"}</b></div>
                        <div><span>Office room</span><b>{a.office_room || "-"}</b></div>
                        <div><span>Email</span><b className="adv-email">{a.email || "-"}</b></div>
                      </div>
                      <div className="adv-block">
                        <span>Specialization</span>
                        <div className="chips">
                          {splitList(a.specialization).length === 0 && <b>-</b>}
                          {splitList(a.specialization).map((s) => <span className="chip" key={s}>{s}</span>)}
                        </div>
                      </div>
                      <div className="adv-block">
                        <span>Slots</span>
                        <b>{a.slots_filled} of {a.slots_total} filled · {a.slots_available} available</b>
                        <span className="adv-slots" aria-hidden="true">
                          {Array.from({ length: a.slots_total }, (_, i) => (
                            <i key={i} className={i < a.slots_filled ? "full" : ""} />
                          ))}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {!searching && matches.length > SHOW_FIRST && (
              <div className="adv-more">
                <button type="button" className="btn-back" onClick={() => setAll(!all)}>
                  {all ? "Show fewer" : `+${hidden} more advisors`}
                </button>
              </div>
            )}
          </div>
        )}

        {info?.group && !canSend && !info.supervisor_name && !pending && (
          <div className="empty" style={{ marginTop: 18 }}>
            Your group cannot send a supervisor request right now ({info.group_status}).
          </div>
        )}
      </main>
    </AppShell>
  );
}