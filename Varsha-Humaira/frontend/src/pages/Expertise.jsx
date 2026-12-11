import { saveProfile } from "../profileApi";
import ExpertiseForm from "../components/ExpertiseForm";
import TopBar from "../components/TopBar";

export default function Expertise({ user, onLogout, onDone }) {
  async function save(body) {
    await saveProfile(user, body);
    await onDone();   
  }

  return (
    <div>
      <TopBar user={user} onLogout={onLogout} />
      <main className="page">
        <div className="panel welcome">
          <div className="panel-head"><h2>Welcome, {user.full_name.split(" ")[0]}!</h2></div>
          <div className="panel-body">
            <p className="lead">
              Before you start, tell us what you work on. The Partner Finder uses this to suggest the
              right partners for you. You can change everything later from your profile.
            </p>
          </div>
        </div>

        <ExpertiseForm user={user} initial={{}} onSave={save} submitLabel="Save and continue" />
      </main>
    </div>
  );
}