import { createContext } from "react";

// Lets the top bar (inside AppShell) reach "Back" and "Home" without every page passing them down.
// App.jsx fills it in. canBack is false when there is no earlier screen to return to.
export const NavContext = createContext({ canBack: false, back() {}, home() {} });