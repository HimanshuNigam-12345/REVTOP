import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.jsx";

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  });
}

describe("REVTOP React Workflows", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 0
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a back-to-top button after scrolling and returns to the page top when clicked", async () => {
    vi.stubGlobal("fetch", vi.fn(() => jsonResponse({ success: true })));
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    render(<App />);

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

  it("renders REVTOP branding, switches input modes, generates MCQs + summary, and scores quiz", async () => {
    const fetchMock = vi.fn((url) => {
      if (url === "/api/health") {
        return jsonResponse({ success: true, status: "ok", database: "connected" });
      }
      if (url === "/api/generate") {
        return jsonResponse({
          success: true,
          source: { inputType: "text", title: "React Hooks", charCount: 120 },
          provider: "local",
          summary: {
            overview: "React Hooks allow function components to manage state and side effects.",
            keyPoints: ["useState manages local state", "useEffect handles side effects"]
          },
          questions: [
            {
              type: "mcq",
              difficulty: "medium",
              questionText: "Which hook manages local component state?",
              options: ["useState", "useMemo", "useRef", "useId"],
              correctIndex: 0,
              explanation: "useState returns a stateful value and updater."
            }
          ]
        });
      }
      return jsonResponse({ success: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(screen.getByRole("heading", { name: "REVTOP" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "REVTOP home" })
    ).toHaveAttribute("href", "/");
    expect(screen.getByText("RE")).toBeInTheDocument();
    expect(screen.getByText("TOP")).toBeInTheDocument();
    expect(screen.queryByAltText("REVTOP Logo")).not.toBeInTheDocument();
    expect(screen.getByTestId("ferris-backdrop")).toHaveAttribute(
      "data-divisions",
      "2"
    );
    await waitFor(() => {
      expect(screen.getByText("API: ok")).toBeInTheDocument();
    });

    // Switch input modes cleanly
    const sourceSelect = screen.getByLabelText(/Input Source/i);
    fireEvent.change(sourceSelect, { target: { value: "url" } });
    expect(screen.getByLabelText(/Article URL/i)).toBeInTheDocument();

    fireEvent.change(sourceSelect, { target: { value: "document" } });
    expect(screen.getByLabelText(/Upload Document/i)).toBeInTheDocument();

    fireEvent.change(sourceSelect, { target: { value: "text" } });
    fireEvent.change(screen.getByLabelText(/Study Content/i), {
      target: {
        value:
          "React Hooks let function components use state and lifecycle features cleanly."
      }
    });

    fireEvent.click(screen.getByRole("button", { name: /Generate Questions/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Topic Summary/i })
      ).toBeInTheDocument();
      expect(
        screen.getByText(/React Hooks allow function components/i)
      ).toBeInTheDocument();
    });

    // Separate page navigation: proceed from Topic Summary page to Practice Quiz page
    fireEvent.click(screen.getByRole("button", { name: /Start Practice Quiz/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Which hook manages local component state\?/i)
      ).toBeInTheDocument();
    });

    // Interactive quiz scoring
    fireEvent.click(screen.getByRole("button", { name: /useState/i }));
    fireEvent.click(screen.getByTestId("check-answers-top"));

    expect(screen.getByTestId("quiz-score")).toHaveTextContent("Quiz Score: 1 / 1");
    expect(
      screen.getByText(/useState returns a stateful value and updater\./i)
    ).toBeInTheDocument();
  });

  it("supports sign-in, saving items, managing templates, and updating theme preferences", async () => {
    const savedQuestions = [
      {
        id: 101,
        questionType: "mcq",
        difficulty: "easy",
        inputType: "document",
        sourceTitle: "sql-notes.pdf",
        concept: "SQL Queries",
        questionText: "What does SELECT * return?",
        payload: { options: ["All columns", "First row", "Schema", "Index"], correctIndex: 0 }
      },
      {
        id: 102,
        questionType: "summary",
        difficulty: "medium",
        inputType: "url",
        sourceTitle: "HTTP Basics",
        concept: "HTTP Protocol",
        questionText: "HTTP is stateless.",
        payload: { overview: "HTTP is stateless.", keyPoints: ["Request/Response"] }
      }
    ];
    const templates = [
      {
        id: 1,
        templateName: "Exam-Ready Recall",
        templateText: "Focus on definitions.",
        isDefault: true
      }
    ];

    const fetchMock = vi.fn((url, options = {}) => {
      if (url === "/api/health") {
        return jsonResponse({ success: true, status: "ok", database: "connected" });
      }
      if (url === "/api/auth/login") {
        return jsonResponse({
          success: true,
          message: "Login successful.",
          token: "fake-jwt-token",
          user: { id: 1, username: "ada_dev" }
        });
      }
      if (url === "/api/preferences" && (!options.method || options.method === "GET")) {
        return jsonResponse({
          success: true,
          preferences: { theme: "classic", language: "en" }
        });
      }
      if (url === "/api/preferences" && options.method === "PUT") {
        const body = JSON.parse(options.body);
        return jsonResponse({
          success: true,
          message: "Preferences updated successfully.",
          preferences: body
        });
      }
      if (url === "/api/templates" && (!options.method || options.method === "GET")) {
        return jsonResponse({ success: true, templates });
      }
      if (url === "/api/templates" && options.method === "POST") {
        const body = JSON.parse(options.body);
        const created = { id: 99, ...body, isDefault: false };
        templates.push(created);
        return jsonResponse({ success: true, message: "Template saved.", template: created }, 201);
      }
      if (url === "/api/analytics") {
        return jsonResponse({
          success: true,
          analytics: {
            totalGenerations: 3,
            savedItemsCount: savedQuestions.length,
            customTemplatesCount: 1,
            recentActions: []
          }
        });
      }
      if (url.startsWith("/api/questions") && (!options.method || options.method === "GET")) {
        const qs = new URLSearchParams(url.split("?")[1] || "");
        const conceptParam = qs.get("concept") || "";
        const sourceParam = qs.get("source") || "";
        const inputTypeParam = qs.get("inputType") || "";
        const filtered = savedQuestions.filter((item) => {
          if (conceptParam && item.concept !== conceptParam) return false;
          if (sourceParam && item.sourceTitle !== sourceParam) return false;
          if (inputTypeParam && item.inputType !== inputTypeParam) return false;
          return true;
        });
        return jsonResponse({
          success: true,
          total: filtered.length,
          concepts: ["HTTP Protocol", "SQL Queries"],
          sources: [
            { title: "HTTP Basics", inputType: "url" },
            { title: "sql-notes.pdf", inputType: "document" }
          ],
          items: filtered
        });
      }
      if (url.startsWith("/api/questions/") && options.method === "DELETE") {
        return jsonResponse({ success: true, deletedId: 101 });
      }
      return jsonResponse({ success: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    // Open sign-in panel and login
    fireEvent.click(screen.getByRole("button", { name: /Sign In \/ Register/i }));
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: "ada_dev" }
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "secret123" }
    });
    fireEvent.click(screen.getByRole("button", { name: /^Login$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("logged-in-user")).toHaveTextContent("@ada_dev");
    });

    // Navigate to Saved Library, filter by Source & Concept, and delete item
    fireEvent.click(screen.getByRole("button", { name: /Saved Library/i }));
    await waitFor(() => {
      expect(screen.getByText(/What does SELECT \* return\?/i)).toBeInTheDocument();
      expect(screen.getByText(/HTTP is stateless\./i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Filter by Source Used/i), {
      target: { value: "sql-notes.pdf" }
    });
    await waitFor(() => {
      expect(screen.getByText(/What does SELECT \* return\?/i)).toBeInTheDocument();
      expect(screen.queryByText(/HTTP is stateless\./i)).not.toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Filter by Concept/i), {
      target: { value: "SQL Queries" }
    });
    await waitFor(() => {
      expect(screen.getByText(/What does SELECT \* return\?/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/i }));
    await waitFor(() => {
      expect(screen.queryByText(/What does SELECT \* return\?/i)).not.toBeInTheDocument();
    });

    // Navigate to Templates and create custom template
    fireEvent.click(screen.getByRole("button", { name: /^Templates$/i }));
    fireEvent.change(screen.getByLabelText(/Template Name/i), {
      target: { value: "Oral Exam Prep" }
    });
    fireEvent.change(screen.getByLabelText(/Prompt Instructions/i), {
      target: { value: "Focus on concise explanations." }
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Template/i }));
    await waitFor(() => {
      expect(screen.getByText("Oral Exam Prep")).toBeInTheDocument();
    });

    // Navigate to Preferences & Stats, click palette card & adjust Ferris wheel range slider
    fireEvent.click(screen.getByRole("button", { name: /Preferences & Stats/i }));
    fireEvent.click(screen.getByTestId("theme-card-emerald_coral"));
    fireEvent.change(screen.getByLabelText(/Ferris Wheel Divisions/i), {
      target: { value: "8" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Update Preferences/i }));

    await waitFor(() => {
      expect(document.body.getAttribute("data-theme")).toBe("emerald_coral");
      expect(screen.getByTestId("ferris-backdrop")).toHaveAttribute(
        "data-divisions",
        "8"
      );
    });

    // Odd division (5) renders 5 SVG wedges including the theme's distinct polarityMix color
    fireEvent.change(screen.getByLabelText(/Ferris Wheel Divisions/i), {
      target: { value: "5" }
    });
    const wheelPaths = screen
      .getByTestId("ferris-backdrop")
      .querySelectorAll("svg.ferris-wheel path");
    expect(wheelPaths.length).toBe(5);
    expect(wheelPaths[4].getAttribute("fill")).toBe("#f59e0b");
  });

  it("provides clickable blank options, stem/negation-aware open grading, bottom check button, and summary length switching", async () => {
    const fetchMock = vi.fn((url, options = {}) => {
      if (url === "/api/health") {
        return jsonResponse({ success: true, status: "ok", database: "connected" });
      }
      if (url === "/api/generate/summary") {
        const body = JSON.parse(options.body);
        return jsonResponse({
          success: true,
          summaryLength: body.summaryLength,
          provider: "local",
          summary: {
            concept: "A detailed overview of web protocols…",
            overview: `Summary (${body.summaryLength}) overview of web protocols.`,
            keyPoints:
              body.summaryLength === "detailed"
                ? ["HTTP over TCP", "DNS lookup", "ACID guarantees", "TLS security"]
                : ["HTTP over TCP"]
          }
        });
      }
      if (url === "/api/generate/evaluate") {
        return jsonResponse({
          success: true,
          provider: "local",
          evaluations: null
        });
      }
      if (url === "/api/generate") {
        return jsonResponse({
          success: true,
          source: {
            inputType: "text",
            title: "HTTP Protocols",
            charCount: 200,
            extractedText:
              "HTTP runs over TCP, DNS resolves domain names, and ACID ensures database reliability."
          },
          provider: "local",
          summaryLength: "medium",
          summary: {
            concept: "Comprehensive overview of the C…",
            overview: "Balanced summary of HTTP, DNS, and ACID.",
            keyPoints: ["HTTP uses TCP", "DNS maps domains"]
          },
          questions: [
            {
              type: "mcq",
              difficulty: "easy",
              questionText: "Which protocol is stateless?",
              options: ["HTTP", "FTP", "SSH", "SMTP"],
              correctIndex: 0,
              explanation: "HTTP is stateless."
            },
            {
              type: "fill_in_the_blank",
              difficulty: "easy",
              questionText: "HTTP runs over _____.",
              answer: "TCP",
              options: ["UDP", "TCP", "ICMP", "ARP"],
              explanation: "HTTP uses TCP transport."
            },
            {
              type: "matching",
              difficulty: "medium",
              questionText: "Match each term to its role:",
              pairs: [
                { term: "GET", match: "Retrieve resource" },
                { term: "POST", match: "Create resource" }
              ],
              explanation: "Standard HTTP methods."
            },
            {
              type: "short_answer",
              difficulty: "medium",
              questionText: "What does DNS resolve?",
              sampleAnswer: "Domain names into IP addresses.",
              explanation: "DNS translates hostnames."
            },
            {
              type: "long_answer",
              difficulty: "hard",
              questionText: "Explain ACID transactions in databases.",
              sampleAnswer: "Atomicity, Consistency, Isolation, and Durability guarantee reliable database transactions.",
              explanation: "Core relational guarantees."
            }
          ]
        });
      }
      return jsonResponse({ success: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("API: ok")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Study Content/i), {
      target: {
        value:
          "HTTP runs over TCP, DNS resolves domain names, and ACID ensures database reliability."
      }
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate Questions/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Topic Summary/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByText("HTTP Protocols")).toBeInTheDocument();

    // Change summary length dynamically on Topic Summary page
    fireEvent.click(screen.getByRole("button", { name: "Detailed" }));
    await waitFor(() => {
      expect(
        screen.getByText(/Summary \(detailed\) overview of web protocols\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText("HTTP Protocols")).toBeInTheDocument();

    // Navigate to dedicated Practice Quiz page
    fireEvent.click(screen.getByRole("button", { name: /Start Practice Quiz/i }));
    await waitFor(() => {
      expect(screen.getByText(/Generated Questions \(5\)/i)).toBeInTheDocument();
    });

    // 1. MCQ
    fireEvent.click(screen.getByRole("button", { name: /HTTP$/i }));

    // 2. Fill in the blank clickable option button
    fireEvent.click(screen.getByRole("button", { name: /B\.\s*TCP/i }));

    // 3. Matching dropdowns
    fireEvent.change(screen.getByLabelText("Match for GET"), {
      target: { value: "Retrieve resource" }
    });
    fireEvent.change(screen.getByLabelText("Match for POST"), {
      target: { value: "Create resource" }
    });

    // 4. Short answer (using stemmed/typo-tolerant wording: "translating" / "domains")
    fireEvent.change(screen.getByLabelText(/Your Short Answer/i), {
      target: { value: "It maps domain names to IP addressess." }
    });

    // 5. Long answer
    fireEvent.change(screen.getByLabelText(/Your Detailed Answer/i), {
      target: {
        value:
          "ACID stands for Atomicity, Consistency, Isolation, and Durability to guarantee reliable database transactions."
      }
    });

    // Click bottom Check Answers button
    fireEvent.click(screen.getByTestId("check-answers-bottom"));

    await waitFor(() => {
      expect(screen.getByTestId("quiz-score")).toHaveTextContent("Quiz Score: 5 / 5");
      expect(screen.getByTestId("quiz-score-bottom")).toHaveTextContent("Score: 5 / 5");
    });
  });

  it("auto-detects AI provider from pasted key and allows selecting custom OpenAI-compatible endpoints", async () => {
    let capturedBody = null;
    const fetchMock = vi.fn((url, options = {}) => {
      if (url === "/api/health") {
        return jsonResponse({ success: true, status: "ok", database: "connected" });
      }
      if (url === "/api/generate") {
        capturedBody = JSON.parse(options.body);
        return jsonResponse({
          success: true,
          source: { inputType: "text", title: "Custom AI", charCount: 80 },
          provider: capturedBody.provider,
          summary: { overview: "Custom endpoint summary.", keyPoints: ["Key 1"] },
          questions: [
            {
              type: "mcq",
              difficulty: "medium",
              questionText: "Sample MCQ?",
              options: ["A", "B", "C", "D"],
              correctIndex: 0,
              explanation: "Because A."
            }
          ]
        });
      }
      return jsonResponse({ success: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("API: ok")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Optional AI API Key/i), {
      target: { value: "gsk_sample_key_123" }
    });
    expect(screen.getByTestId("detected-provider-hint")).toHaveTextContent(
      "Detected: Groq"
    );

    fireEvent.change(screen.getByLabelText(/AI Provider/i), {
      target: { value: "custom" }
    });
    fireEvent.change(screen.getByLabelText(/Custom API Base URL/i), {
      target: { value: "http://localhost:11434/v1" }
    });
    fireEvent.change(screen.getByLabelText(/Optional Model/i), {
      target: { value: "llama3.2" }
    });
    fireEvent.change(screen.getByLabelText(/Study Content/i), {
      target: {
        value: "Testing custom OpenAI-compatible provider wiring in REVTOP Studio."
      }
    });

    fireEvent.click(screen.getByRole("button", { name: /Generate Questions/i }));

    await waitFor(() => {
      expect(capturedBody).not.toBeNull();
      expect(capturedBody.provider).toBe("custom");
      expect(capturedBody.customBaseUrl).toBe("http://localhost:11434/v1");
      expect(capturedBody.model).toBe("llama3.2");
      expect(capturedBody.apiKey).toBe("gsk_sample_key_123");
    });
  });

  it("keeps website language and generated response language independent", async () => {
    let generatePayload = null;
    const fetchMock = vi.fn((url, options = {}) => {
      if (url === "/api/health") {
        return jsonResponse({ success: true, status: "ok", database: "connected" });
      }
      if (url === "/api/generate") {
        generatePayload = JSON.parse(options.body);
        return jsonResponse({
          success: true,
          source: { inputType: "text", title: "Notas", charCount: 80 },
          provider: "local",
          language: generatePayload.language,
          summary: {
            concept: "Biología",
            overview: "सारांश हिंदी में।",
            keyPoints: ["मुख्य बिंदु"]
          },
          questions: [
            {
              type: "mcq",
              difficulty: "easy",
              concept: "Biología",
              questionText: "¿Pregunta de prueba?",
              options: ["Opción A", "Opción B", "Opción C", "Opción D"],
              correctIndex: 0,
              explanation: "Explicación."
            }
          ]
        });
      }
      return jsonResponse({ success: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("API: ok")).toBeInTheDocument();
    });

    // Switch only the website language to Spanish in Preferences & Stats
    fireEvent.click(screen.getByRole("button", { name: /Preferences & Stats/i }));
    fireEvent.change(screen.getByLabelText(/Website Language/i), {
      target: { value: "es" }
    });

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("es");
      expect(
        screen.getByRole("button", { name: /Estudio Generador/i })
      ).toBeInTheDocument();
    });

    // Set generated responses to Hindi without changing the Spanish interface
    fireEvent.change(screen.getByLabelText(/Idioma de respuesta de IA/i), {
      target: { value: "hi" }
    });
    expect(document.documentElement.lang).toBe("es");

    // Navigate back to Studio (now translated) and submit generation
    fireEvent.click(screen.getByRole("button", { name: /Estudio Generador/i }));
    fireEvent.change(screen.getByLabelText(/Contenido de Estudio/i), {
      target: {
        value: "La fotosíntesis convierte la energía solar en energía química."
      }
    });
    fireEvent.click(screen.getByRole("button", { name: /Generar Preguntas/i }));

    await waitFor(() => {
      expect(generatePayload).not.toBeNull();
      expect(generatePayload.language).toBe("hi");
      expect(screen.getByText("सारांश हिंदी में।")).toBeInTheDocument();
    });
  });
});
