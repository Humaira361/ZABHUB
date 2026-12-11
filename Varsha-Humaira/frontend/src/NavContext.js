import { createContext } from "react";

export const NavContext = createContext({ canBack: false, back() {}, home() {} });