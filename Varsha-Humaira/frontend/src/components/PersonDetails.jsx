import { useRef } from "react";
import Avatar from "./Avatar";

function Field({ label, value }) {
  return (
    <div className="field">
      <span>{label}</span>
      <b>{value || "-"}</b>
    </div>
  );
}

// Avatar + account details (read-only).
// Give it onPhotoPick to show the small camera button (like LinkedIn) on the avatar.
export default function PersonDetails({ user, note, photo, onPhotoPick, onPhotoRemove, busy }) {
  const input = useRef(null);
  const isStudent = user.role === "student";

  return (
    <section className="sec">
      <div className="person">
        <div className="avatar-wrap">
          <Avatar name={user.full_name} src={photo} className="avatar" zoom />
          {onPhotoPick && (
            <>
              <button type="button" className="cam" title="Change photo" aria-label="Change photo"
                      disabled={busy} onClick={() => input.current.click()}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>
              <input ref={input} type="file" accept="image/png,image/jpeg" hidden
                     onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) onPhotoPick(f); }} />
              {photo && onPhotoRemove && (
                <button type="button" className="link photo-remove" disabled={busy} onClick={onPhotoRemove}>
                  Remove
                </button>
              )}
            </>
          )}
        </div>
        <div className="fields">
          <Field label="Full name" value={user.full_name} />
          <Field label="ZAB ID" value={user.zab_id} />
          <Field label="Program" value={user.program} />
          {isStudent ? <Field label="Batch" value={user.batch} /> : <Field label="Role" value={user.role} />}
          <Field label="Campus" value={user.campus} />
          <Field label="E-mail" value={user.email} />
        </div>
      </div>
      {note && <p className="note">{note}</p>}
    </section>
  );
}