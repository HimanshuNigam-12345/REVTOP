import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import App from "./App.jsx";
import LandingPage from "./components/LandingPage.jsx";

const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
const isWorkspaceRoute = currentPath === "/app";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isWorkspaceRoute ? <App /> : <LandingPage />}
  </StrictMode>
);
