import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import { getPartner, getSentRequests, sendRequest, cancelRequest } from "../partnerApi";

function Tags({ items }) {
  return items && items.length
    ? <div className="chips">{items.map((x) => <span key={x} className="chip">{x}</span>)}</div>
    : <span className="muted">Nothing added yet</span>;
}

function Section({ title, children }) {
  return (
    <section className="sec">
      <div className="sec-head"><h3>{title}</h3></div>
      {children}
    </section>
  );
}

export default function PartnerProfile({ user, partner, onBack, onLogout, onNavigate }) {
  const [s, setS] = useState(partner);          
  const [requestId, setRequestId] = useState(null);   // my waiting request to this student
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getPartner(partner).then((r) => { if (alive) setS(r); });
    getSentRequests().then((map) => { if (alive) setRequestId(map[partner.zab_id] ?? null); });
    return () => { alive = false; };
  }, []);

  async function send() {
    setBusy(true);
    setError("");
    try {
      const res = await sendRequest(user, s);
      setRequestId(res.id);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      await cancelRequest(requestId);
      setRequestId(null);
    } catch (e) {
      setError(e.message);
      setRequestId((await getSentRequests())[partner.zab_id] ?? null);
    }
    setBusy(false);
  }

  const sent = requestId != null;

  return (
    <AppShell user={user} onLogout={onLogout} onNavigate={onNavigate} active="partners">
      <main className="page">
        <div className="page-head">
          <div className="person">
            <Avatar name={s.full_name} src={s.photo} className="avatar" zoom />
            <div>
              <h1>{s.full_name}</h1>
              <p className="lead">{[s.program, s.batch && `Batch ${s.batch}`, s.campus && `${s.campus} campus`].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <div className="dir-actions">
            {sent && s.in_group !== true ? (
              <button type="button" className="btn-back" onClick={cancel} disabled={busy}>
                {busy ? "Cancelling..." : "Cancel request"}
              </button>
            ) : (
              <button type="button" className="btn-navy" onClick={send} disabled={busy || s.in_group === true}
                      title={s.in_group === true ? "This student is already in a group" : undefined}>
                {s.in_group === true ? "Already in a group" : busy ? "Please wait..." : "Send request"}
              </button>
            )}
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        {sent && <div className="success">Your request was sent to {s.full_name.split(" ")[0]}.</div>}

        <div className="sheet">
          <section className="sec">
            <div className="fields wide-fields">
              <div className="field"><span>ZAB ID</span><b>{s.zab_id || "-"}</b></div>
              <div className="field"><span>Program</span><b>{s.program || "-"}</b></div>
              <div className="field"><span>Batch</span><b>{s.batch || "-"}</b></div>
              <div className="field"><span>Campus</span><b>{s.campus || "-"}</b></div>
              {s.email && <div className="field"><span>E-mail</span><b>{s.email}</b></div>}
            </div>
          </section>
          <Section title="About">
            {s.bio ? <p className="sec-text">{s.bio}</p> : <span className="muted">Nothing added yet</span>}
          </Section>
          <Section title="Domains"><Tags items={s.domains} /></Section>
          <Section title="Programming Languages"><Tags items={s.languages} /></Section>
          <Section title="Skills"><Tags items={s.skills} /></Section>
          <Section title="Technologies and tools"><Tags items={s.tools} /></Section>
        </div>
      </main>
    </AppShell>
  );
}