import { useState } from "react";
import { api } from "../api";
import { BATCHES, CAMPUSES } from "../constants";
import PasswordInput from "../components/PasswordInput";

export default function Signup({ onOtpSent, goLogin, savedForm }) {
  // savedForm: the form is filled again when the user comes back from the OTP screen
  const [form, setForm] = useState({
    role: "student", program: "BSCS", zab_id: "", full_name: "", email: "",
    campus: "Karachi", batch: BATCHES.includes("2023") ? "2023" : BATCHES[0], password: "", confirm_password: "",
    ...(savedForm || {}),
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isStudent = form.role === "student";

  // one handler for every field: it uses the field's "name" attribute
  function change(e) {
    setError("");
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm_password) {
      return setError("Passwords do not match");
    }
    if (form.password.length < 8) {
      return setError("Password must be at least 8 characters long");
    }
    if (form.password.length > 72) {
      return setError("Password must be 8 to 72 characters long");
    }
    if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return setError("Password must contain at least one letter and one number");
    }

    setLoading(true);
    try {
      // The backend checks the form and e-mails a 6-digit code. The account is only
      // created after the code is entered on the next screen.
      const sent = await api("/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          zab_id: form.zab_id.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          batch: isStudent ? form.batch : null,   // only students have a batch
        }),
      });
      onOtpSent({
        email: sent.email || form.email.trim().toLowerCase(),
        zab_id: form.zab_id.trim(),
        campus: form.campus,
        // passwords are not kept if the user comes back to edit the form
        form: { ...form, password: "", confirm_password: "" },
      });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <form className="card wide" onSubmit={handleSubmit}>
      <h2>Sign-up</h2>
      <div className="grid">
        <div>
          <label htmlFor="zab_id">ZAB ID</label>
          <input className="input" id="zab_id" name="zab_id" value={form.zab_id} onChange={change}
                 placeholder="your ID" inputMode="numeric" required />
        </div>
        <div>
          <label htmlFor="full_name">Full name</label>
          <input className="input" id="full_name" name="full_name" value={form.full_name} onChange={change}
                 placeholder="Your name" maxLength={120} required />
        </div>
        <div>
          <label htmlFor="email">E-mail</label>
          <input className="input" id="email" name="email" type="email" value={form.email} onChange={change}
                 placeholder="Your SZABIST e-mail" required />
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            A verification code will be sent to this e-mail.
          </div>
        </div>
        <div>
          <label htmlFor="role">Role</label>
          <select className="input" id="role" name="role" value={form.role} onChange={change}>
            <option value="student">Student</option>
            <option value="supervisor">Supervisor</option>
            <option value="coordinator">Coordinator</option>
          </select>
        </div>
        <div>
          <label htmlFor="program">Program</label>
          <select className="input" id="program" name="program" value={form.program} onChange={change}>
            <option>BSCS</option>
            <option>BSSE</option>
          </select>
        </div>
        <div>
          <label htmlFor="campus">Campus</label>
          <select className="input" id="campus" name="campus" value={form.campus} onChange={change}>
            {CAMPUSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        {/* only students have a batch */}
        {isStudent && (
          <div>
            <label htmlFor="batch">Batch</label>
            <select className="input" id="batch" name="batch" value={form.batch} onChange={change}>
              {BATCHES.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="password">Password</label>
          <PasswordInput id="password" name="password" value={form.password} onChange={change}
                         placeholder="Min 8, letters + a number" required />
        </div>
        <div>
          <label htmlFor="confirm_password">Confirm password</label>
          <PasswordInput id="confirm_password" name="confirm_password" value={form.confirm_password}
                         onChange={change} placeholder="Re-enter" required />
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      <button className="btn" type="submit" disabled={loading}>
        {loading ? "Sending code..." : "Send verification code"}
      </button>
      <div className="switch-text">Already registered? <a href="#" onClick={(e) => { e.preventDefault(); goLogin(); }}>Login</a></div>
    </form>
  );
}