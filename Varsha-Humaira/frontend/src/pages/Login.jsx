import { useState } from "react";
import { api, TOKEN_KEY } from "../api";
import { CAMPUSES } from "../constants";
import PasswordInput from "../components/PasswordInput";

export default function Login({ prefill, notice, onLoggedIn, goSignup }) {
  const [zabId, setZabId] = useState(prefill.zab_id);
  const [campus, setCampus] = useState(prefill.campus);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ zab_id: zabId.trim(), campus, password }),
      });
      localStorage.setItem(TOKEN_KEY, data.access_token); 
      await onLoggedIn();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Login</h2>
      <p className="sub">Students, supervisors and the coordinator can login to their own personalized home page.</p>
      {notice && <div className="success">{notice}</div>}

      <label htmlFor="zab">ZAB ID or e-mail</label>
      <input className="input" id="zab" value={zabId} onChange={(e) => setZabId(e.target.value)}
             placeholder="Students: ZAB ID. Supervisors: e-mail" autoComplete="username" required />

      <label htmlFor="pass">Password</label>
      <PasswordInput id="pass" value={password} onChange={(e) => setPassword(e.target.value)}
                     autoComplete="current-password" required />

      <label htmlFor="campus">Campus</label>
      <select className="input" id="campus" value={campus} onChange={(e) => setCampus(e.target.value)}>
        {CAMPUSES.map((c) => <option key={c}>{c}</option>)}
      </select>

      {error && <div className="error">{error}</div>}
      <button className="btn" type="submit" disabled={loading}>Login</button>
      <div className="switch-text">New to ZabHub? <a href="#" onClick={(e) => { e.preventDefault(); goSignup(); }}>Create an account</a></div>
    </form>
  );
}