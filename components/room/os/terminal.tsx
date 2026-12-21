"use client";
// Room OS interactive offline terminal with command execution and Tab completion.
// Rendered inside the Terminal window by room-os.tsx.

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { HERO, WORK } from "../../../lib/content";
import { OS_STRINGS } from "./os-strings";

type LogTone = "default" | "muted" | "error" | "ok";

type LogEntry = {
  id: number;
  text: string;
  tone: LogTone;
};

const COMMANDS = ["help", "ls", "whoami", "cat", "open", "clear"] as const;

// Finds the longest shared prefix across a non-empty list of completion strings.
function longestCommonPrefix(items: string[]): string {
  if (items.length === 0) return "";
  let prefix = items[0];
  for (let i = 1; i < items.length; i += 1) {
    while (!items[i].startsWith(prefix) && prefix.length > 0) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

// Builds initial welcome lines for the terminal session.
function createInitialLog(): LogEntry[] {
  return OS_STRINGS.terminal.welcome.map((text, index) => ({
    id: index + 1,
    text,
    tone: "muted",
  }));
}

// Interactive offline shell supporting help, ls, whoami, cat about.txt, open <slug>, clear and Tab completion.
export function TerminalView({ onNavigate }: { onNavigate: (href: string) => void }) {
  const [entries, setEntries] = useState<LogEntry[]>(createInitialLog);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const nextIdRef = useRef(OS_STRINGS.terminal.welcome.length + 1);
  const logRef = useRef<HTMLUListElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Keep the latest output scrolled into view whenever lines are appended.
  useEffect(() => {
    const list = logRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [entries]);

  // Appends one or more lines to the terminal scrollback.
  function appendLines(lines: { text: string; tone?: LogTone }[]) {
    setEntries((prev) => [
      ...prev,
      ...lines.map((line) => {
        const id = nextIdRef.current;
        nextIdRef.current += 1;
        return { id, text: line.text, tone: line.tone ?? "default" };
      }),
    ]);
  }

  // Parses and runs a single shell command line.
  function runCommand(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;

    setHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(null);

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts[1] ?? "";

    if (cmd === "clear") {
      setEntries([]);
      return;
    }

    const echoed: { text: string; tone?: LogTone }[] = [
      { text: `${OS_STRINGS.terminal.prompt} ${trimmed}`, tone: "muted" },
    ];

    if (cmd === "help") {
      appendLines([
        ...echoed,
        ...OS_STRINGS.terminal.helpLines.map((line) => ({ text: line })),
      ]);
      return;
    }

    if (cmd === "ls") {
      const slugs = WORK.map((project) => project.slug);
      appendLines([
        ...echoed,
        { text: `${OS_STRINGS.terminal.aboutFile}  ${slugs.join("  ")}` },
      ]);
      return;
    }

    if (cmd === "whoami") {
      appendLines([...echoed, { text: OS_STRINGS.terminal.whoami }]);
      return;
    }

    if (cmd === "cat") {
      if (!arg) {
        appendLines([...echoed, { text: OS_STRINGS.terminal.catUsage, tone: "error" }]);
      } else if (arg === OS_STRINGS.terminal.aboutFile) {
        appendLines([...echoed, { text: HERO.lead }]);
      } else {
        appendLines([...echoed, { text: OS_STRINGS.terminal.catNotFound, tone: "error" }]);
      }
      return;
    }

    if (cmd === "open") {
      if (!arg) {
        appendLines([...echoed, { text: OS_STRINGS.terminal.openUsage, tone: "error" }]);
        return;
      }
      const match = WORK.find((project) => project.slug === arg);
      if (!match) {
        const slugList = WORK.map((project) => project.slug).join(", ");
        appendLines([
          ...echoed,
          { text: `${OS_STRINGS.terminal.openNotFound} ${slugList}`, tone: "error" },
        ]);
        return;
      }
      appendLines([
        ...echoed,
        { text: `${OS_STRINGS.terminal.openingPrefix}${match.slug}`, tone: "ok" },
      ]);
      onNavigate(`/work/${match.slug}`);
      return;
    }

    appendLines([...echoed, { text: OS_STRINGS.terminal.unknownCommand, tone: "error" }]);
  }

  // Handles form submission for the command prompt.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = input;
    setInput("");
    runCommand(current);
  }

  // Completes commands, about.txt, or project slugs on Tab; leaves empty input Tab alone for keyboard navigation.
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowUp") {
      if (history.length === 0) return;
      event.preventDefault();
      const nextIndex = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex]);
      return;
    }

    if (event.key === "ArrowDown") {
      if (historyIndex === null) return;
      event.preventDefault();
      if (historyIndex >= history.length - 1) {
        setHistoryIndex(null);
        setInput("");
      } else {
        const nextIndex = historyIndex + 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex]);
      }
      return;
    }

    if (event.key !== "Tab" || event.shiftKey) return;

    const value = input.trimStart();
    // Allow normal keyboard Tab navigation out of the terminal when nothing is typed.
    if (!value) return;

    const hasSpace = value.includes(" ");
    let prefix = "";
    let candidates: string[] = [];
    let query = "";

    if (!hasSpace) {
      query = value.toLowerCase();
      candidates = COMMANDS.filter((command) => command.startsWith(query));
    } else {
      const spaceIdx = value.indexOf(" ");
      const cmd = value.slice(0, spaceIdx).toLowerCase();
      query = value.slice(spaceIdx + 1).trimStart();
      prefix = `${cmd} `;

      if (cmd === "open") {
        candidates = WORK.map((project) => project.slug).filter((slug) =>
          slug.startsWith(query.toLowerCase()),
        );
      } else if (cmd === "cat") {
        candidates = [OS_STRINGS.terminal.aboutFile].filter((file) =>
          file.startsWith(query.toLowerCase()),
        );
      }
    }

    if (candidates.length === 0) return;
    event.preventDefault();

    if (candidates.length === 1) {
      const completed = `${prefix}${candidates[0]}`;
      // Append trailing space after commands that take an argument.
      const needsArg = !hasSpace && (candidates[0] === "cat" || candidates[0] === "open");
      setInput(needsArg ? `${completed} ` : completed);
      return;
    }

    const common = longestCommonPrefix(candidates);
    if (common.length > query.length) {
      setInput(`${prefix}${common}`);
    } else {
      appendLines([
        {
          text: `${OS_STRINGS.terminal.completionsPrefix} ${candidates.join("  ")}`,
          tone: "muted",
        },
      ]);
    }
  }

  return (
    <div
      className="ros-terminal"
      onClick={() => {
        inputRef.current?.focus();
      }}
    >
      <ul
        ref={logRef}
        className="ros-terminal-log"
        aria-label={OS_STRINGS.terminal.outputLabel}
        aria-live="polite"
      >
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={
              entry.tone === "default"
                ? "ros-terminal-line"
                : `ros-terminal-line ros-terminal-line--${entry.tone}`
            }
          >
            {entry.text}
          </li>
        ))}
      </ul>

      <form className="ros-terminal-form" onSubmit={handleSubmit}>
        <span className="ros-terminal-prompt" aria-hidden="true">
          {OS_STRINGS.terminal.prompt}
        </span>
        <input
          ref={inputRef}
          type="text"
          className="ros-terminal-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={OS_STRINGS.terminal.inputLabel}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          enterKeyHint="send"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
