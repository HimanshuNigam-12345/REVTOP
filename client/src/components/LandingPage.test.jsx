import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "./LandingPage.jsx";

describe("LandingPage", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 0
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders localized landing content with links to the study workspace", () => {
    localStorage.setItem(
      "revtop_visual_prefs",
      JSON.stringify({ language: "fr", responseLanguage: "hi", theme: "classic" })
    );

    render(<LandingPage />);

    expect(
      screen.getByRole("heading", {
        name: "Transformez vos cours en révisions ciblées."
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Un parcours simple. Un meilleur entraînement."
      })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "REVTOP home" })[0]
    ).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Ouvrir REVTOP" })).toHaveAttribute(
      "href",
      "/app"
    );
    expect(
      screen.getAllByRole("link", { name: "Commencer à réviser" })
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("link", { name: "Commencer à réviser" })[0]
    ).toHaveAttribute("href", "/app");
    expect(document.documentElement).toHaveAttribute("lang", "fr");
  });

  it("changes the website language without changing the response language", () => {
    localStorage.setItem(
      "revtop_visual_prefs",
      JSON.stringify({ language: "en", responseLanguage: "hi", theme: "classic" })
    );

    render(<LandingPage />);
    fireEvent.change(screen.getByLabelText("Website Language"), {
      target: { value: "es" }
    });

    expect(
      screen.getByRole("heading", {
        name: "Convierte tus apuntes en repasos enfocados."
      })
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("revtop_visual_prefs"))).toEqual({
      language: "es",
      responseLanguage: "hi",
      theme: "classic",
      ferrisDivisions: 2
    });
  });

  it("opens the sign-in panel on the landing page and closes it", () => {
    localStorage.setItem(
      "revtop_visual_prefs",
      JSON.stringify({ language: "en", responseLanguage: "en", theme: "classic" })
    );
    render(<LandingPage />);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      screen.getByRole("dialog", { name: "Login to REVTOP" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Account Authentication" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("updates the landing header when sign-in succeeds", async () => {
    localStorage.setItem(
      "revtop_visual_prefs",
      JSON.stringify({ language: "en", responseLanguage: "en", theme: "classic" })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            token: "test-token",
            user: { username: "ada" }
          })
        })
      )
    );

    render(<LandingPage />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    fireEvent.change(screen.getByLabelText("Username"), {
      target: { value: "ada" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("@ada")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();
    expect(localStorage.getItem("revtop_jwt_token")).toBe("test-token");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(localStorage.getItem("revtop_jwt_token")).toBeNull();
  });

  it("restores the signed-in user from an existing session", async () => {
    localStorage.setItem("revtop_jwt_token", "existing-token");
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            user: { username: "grace" }
          })
        })
      )
    );

    render(<LandingPage />);

    expect(await screen.findByText("@grace")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("shows a back-to-top button while scrolling and uses the animated backdrop", async () => {
    localStorage.setItem(
      "revtop_visual_prefs",
      JSON.stringify({
        language: "en",
        responseLanguage: "en",
        theme: "classic",
        ferrisDivisions: 6
      })
    );
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    render(<LandingPage />);

    expect(screen.getByTestId("ferris-backdrop")).toHaveClass("spinning");
    expect(screen.getByTestId("ferris-backdrop")).toHaveAttribute(
      "data-divisions",
      "6"
    );
    expect(
      screen.queryByRole("button", { name: "Scroll to top" })
    ).not.toBeInTheDocument();

    Object.defineProperty(window, "scrollY", { configurable: true, value: 500 });
    fireEvent.scroll(window);
    const scrollButton = await screen.findByRole("button", {
      name: "Scroll to top"
    });
    fireEvent.click(scrollButton);

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });
});
