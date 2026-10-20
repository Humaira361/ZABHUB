import logo from "../assets/logo.png";
import { ROLE_NAMES } from "../constants";

function Row({ label, value }) {
  return (
    <div className="row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

export default function Home({ user, onLogout }) {
  return (
    <div>
      <header className="home-top">
        <div className="brand"><img src={logo} alt="" /><span>ZabHub</span></div>
        <button className="logout-btn" type="button" onClick={onLogout}>Logout</button>
      </header>

      <main className="page">
        <h1>Welcome, {user.full_name}</h1>
        <p className="lead">{ROLE_NAMES[user.role]} · {user.campus} campus</p>

        <div className="panel">
          <div className="panel-head"><h2>Your details</h2></div>
          <div className="panel-body">
            <Row label="ZAB ID" value={user.zab_id} />
            <Row label="E-mail" value={user.email} />
            <Row label="Role" value={ROLE_NAMES[user.role]} />
            <Row label="Campus" value={user.campus} />
            {user.program && <Row label="Program" value={user.program} />}
            {/* staff have no batch */}
            {user.role === "student" && user.batch && <Row label="Batch" value={user.batch} />}
          </div>
        </div>
      </main>
    </div>
  );
}