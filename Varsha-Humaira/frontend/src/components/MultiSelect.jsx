import { useEffect, useId, useRef, useState } from "react";

export default function MultiSelect({ label, hint, options = [], value = [], max, placeholder, onChange, required }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [isTypingMode, setIsTypingMode] = useState(false); // Naya state: custom type karne ke liye
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const listId = useId();

  const typed = text.trim();
  // Safe filtering (agar options undefined ho toh crash na ho)
  const safeOptions = options || [];
  const safeValue = value || [];

  const left = safeOptions.filter((o) => !safeValue.includes(o) && o.toLowerCase().includes(typed.toLowerCase()));
  const exists = safeOptions.some((o) => o.toLowerCase() === typed.toLowerCase()) || safeValue.some((v) => v.toLowerCase() === typed.toLowerCase());
  const canAddOwn = typed.length > 0 && typed.length <= 80 && !exists;
  const rows = [...left.map((o) => ({ label: o, own: false })), ...(canAddOwn ? [{ label: typed, own: true }] : [])];
  const full = safeValue.length >= max;

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  
  useEffect(() => { setHi(0); }, [text]);

  function add(label) {
    if (full || safeValue.some((v) => v.toLowerCase() === label.toLowerCase())) return;
    onChange([...safeValue, label]);
    setText("");
    setHi(0);
    setIsTypingMode(false);
  }
  
  function remove(label) { onChange(safeValue.filter((v) => v !== label)); }

  function onKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") { 
      e.preventDefault(); 
      if (open && rows[hi]) add(rows[hi].label); 
      else if (canAddOwn) add(typed); 
    }
    else if (e.key === "Escape") { setOpen(false); setIsTypingMode(false); setText(""); }
    else if (e.key === "Backspace" && !text && safeValue.length) remove(safeValue[safeValue.length - 1]);
  }

  function handlePlusClick() {
    setIsTypingMode(true);
    setOpen(false);
    setText("");
  }

  return (
    <div className="ms" ref={box}>
      <div className="ms-label">
        <span>{label}{required && <b className="req"> *</b>}</span>
        <span className={"ms-count" + (full ? " full" : "")}>{safeValue.length}/{max}</span>
      </div>
      {hint && <div className="ms-hint">{hint}</div>}

      {/* Agar Typing Mode ON hai */}
      {isTypingMode ? (
        <div className="ms-box open custom-typing-box">
          <input 
            className="ms-input" 
            value={text} 
            placeholder="Type and press Enter..."
            autoFocus
            onChange={(e) => setText(e.target.value)} 
            onKeyDown={onKey} 
          />
          <button 
            type="button" 
            className="btn-small custom-add-btn" 
            onClick={() => canAddOwn ? add(typed) : setIsTypingMode(false)}
          >
            {canAddOwn ? "Add" : "Cancel"}
          </button>
        </div>
      ) : (
        /* Normal Mode (Dropdown + Plus Button) */
        <div className={"ms-box" + (open ? " open" : "") + (full ? " disabled" : "")}>
          <input className="ms-input" value={text} disabled={full}
                 placeholder={full ? `Maximum ${max} reached` : placeholder}
                 role="combobox" aria-expanded={open} aria-controls={listId} aria-label={label}
                 maxLength={80}
                 onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
                 onChange={(e) => { setText(e.target.value); setOpen(true); }} onKeyDown={onKey} 
          />
          
          {!full && (
            <button 
              type="button" 
              className="ms-plus-btn" 
              title="Add your own"
              onClick={handlePlusClick}
            >
              +
            </button>
          )}

          <button type="button" className="ms-caret" tabIndex={-1} aria-label="Show list" disabled={full}
                  onClick={() => setOpen((o) => !o)}>
            &#9662;
          </button>

          {open && !full && (
            <ul className="ms-list" id={listId} role="listbox">
              {rows.length === 0 && <li className="ms-empty">Nothing left to choose. Click "+" to add your own.</li>}
              {rows.map((r, i) => (
                <li key={r.label + r.own} role="option" aria-selected={i === hi}
                    className={"ms-row" + (i === hi ? " hi" : "") + (r.own ? " own" : "")}
                    onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); add(r.label); }}>
                  {r.own ? <>+ Add &ldquo;{r.label}&rdquo;</> : r.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {safeValue.length > 0 && (
        <div className="ms-chips">
          {safeValue.map((v) => (
            <span key={v} className="ms-chip">{v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => remove(v)}>&times;</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}