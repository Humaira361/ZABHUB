import { useState } from "react";

export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="password-box">
      <input className="input" type={visible ? "text" : "password"} {...props} />
      <button type="button" className="eye" aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}>
        &#128065;
      </button>
    </div>
  );
}