/**
 * Maps edited repository file paths to home-page section selectors and agent metadata.
 * Imported by SwarmOverlay to position and colour each live agent cursor.
 */

export interface SwarmTarget {
  sectionSelector: string;
  agent: string;
  color: string;
}

export const AGENT_COLORS: Record<string, string> = {
  Claude: "#DF855D",
  Codex: "#8FBFA2",
  Gemini: "#7FB2E5",
  Sonnet: "#D9B26F",
  Agent: "#BECFD4",
};

const RULES: [string, string, string][] = [
  ["components/room/", "#main > section:first-of-type, .room-scene", "Sonnet (room)"],
  ["components/sections/hero", "#main > section:first-of-type, .room-scene", "Sonnet (room)"],
  ["components/intro/", "body", "Sonnet (room)"],
  ["components/work/", "#work", "Gemini Helium"],
  ["lib/work-media", "#work", "Gemini Helium"],
  ["components/services/", "#services", "Gemini Helium"],
  ["components/sections/other-things", ".other-things, [class*=other]", "Sonnet (site)"],
  ["components/sections/journey", ".journey, [class*=journey]", "Codex Sol"],
  ["components/ui/journey-zipper", ".journey, [class*=journey]", "Codex Sol"],
  ["public/journey", ".journey, [class*=journey]", "Codex Sol"],
  ["components/sections/tools", ".tools, [class*=tools]", "Sonnet (site)"],
  ["public/room/", ".room-scene", "Codex Astra"],
  ["assets-src/room/", ".room-scene", "Codex Astra"],
  ["lib/content.ts", "#main", "Claude (lead)"],
  ["docs/", "#main", "Claude (lead)"],
];

/** Returns the display colour for an agent name based on its model prefix. */
export function getAgentColor(agent: string): string {
  const key = Object.keys(AGENT_COLORS).find((name) => agent.startsWith(name));
  return key ? AGENT_COLORS[key] : AGENT_COLORS.Agent;
}

/** Resolves a repo-relative file path to its target selector, agent name, and colour. */
export function mapFileToTarget(file: string): SwarmTarget {
  const normalized = file.replaceAll("\\", "/").replace(/^\.\//, "");
  const hit = RULES.find(([prefix]) => normalized.startsWith(prefix));
  const agent = hit ? hit[2] : "Agent";
  return { sectionSelector: hit ? hit[1] : "#main", agent, color: getAgentColor(agent) };
}
