// Copy reviewed by Claude, 2026-12-20.
// Room OS user-facing strings not already present in lib/content.ts.
// Imported by room-os.tsx, terminal.tsx and windows.tsx.

export const OS_STRINGS = {
  brand: "Meridian",
  dialogLabel: "Meridian desktop interface",
  clockLabel: "Local time",
  taskbarLabel: "Open windows",
  windows: {
    projects: "Projects",
    terminal: "Terminal",
    assistant: "Meridian Assistant",
  },
  windowActions: {
    hide: "Hide",
    show: "Show",
    focusSuffix: "window",
  },
  projects: {
    subtitle: "Everything I've shipped, one click away",
    countLabel: "projects",
    openAction: "Open",
  },
  terminal: {
    prompt: "adnan@meridian:~$",
    inputLabel: "Terminal command input",
    outputLabel: "Terminal output",
    welcome: [
      "Meridian shell. Type help to look around.",
      "Tab completes commands and project names.",
    ],
    helpLines: [
      "help            Show available commands",
      "ls              List files and project slugs",
      "whoami          Who built this",
      "cat about.txt   The short version",
      "open <slug>     Open a project page",
      "clear           Start over",
    ],
    whoami: "adnan: computer science at UCalgary, co-founder of Puzzled, next in line at TotalTex.",
    aboutFile: "about.txt",
    catUsage: "Usage: cat about.txt",
    catNotFound: "File not found. Try: cat about.txt",
    openUsage: "Usage: open <slug>. Run ls to see project slugs.",
    openNotFound: "Project not found. Available slugs:",
    openingPrefix: "Opening /work/",
    unknownCommand: "Not a command here. Try help.",
    completionsPrefix: "Matches:",
  },
  assistant: {
    badge: "Demo",
    requestLabel: "Request",
    requestText: "Rebuild the portfolio hero as a 3D room",
    stageHeading: "Who is on it",
    statusWorking: "Working",
    statusDone: "Shipped",
    statusReduced: "Static view (reduced motion)",
    stages: {
      planned: "planned",
      building: "building",
      review: "review",
      done: "done",
    },
    lanes: [
      { id: "claude", name: "Claude", role: "Leads, designs, writes" },
      { id: "codex", name: "Codex", role: "Builds the 3D assets" },
      { id: "gemini", name: "Gemini", role: "Builds, records, reviews" },
    ],
  },
} as const;
