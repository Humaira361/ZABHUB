import { useEffect, useState } from "react";

const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

// A round avatar: the photo when there is one, otherwise the initials.
// className decides the size/colour ("avatar", "av-lg", "av" ...).
// zoom: clicking the photo opens it big (like LinkedIn); Esc, X or a click outside closes it.
export default function Avatar({ name, src, className = "avatar", zoom = false }) {
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => setBad(false), [src]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const hasPhoto = src && !bad;
  const canZoom = zoom && hasPhoto;

  return (
    <>
      <span
        className={className + (canZoom ? " zoomable" : "")}
        {...(canZoom ? {
          role: "button", tabIndex: 0, title: "View photo", "aria-label": "View photo",
          onClick: () => setOpen(true),
          onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } },
        } : {})}
      >
        {hasPhoto ? <img src={src} alt="" onError={() => setBad(true)} /> : initials(name)}
      </span>

      {open && (
        <div className="lightbox" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={name || "Photo"}>
          <button type="button" className="lb-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
          <img src={src} alt={name || "Profile photo"} onClick={(e) => e.stopPropagation()} />
          {name && <div className="lb-name">{name}</div>}
        </div>
      )}
    </>
  );
}