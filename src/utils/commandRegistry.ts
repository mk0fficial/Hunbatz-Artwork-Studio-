/**
 * Universal Command Registry & Fuzzy Matcher for Hunbatz Artwork Studio
 */

export type CommandCategory =
  | 'Workspace'
  | '3D Relight'
  | 'Tools'
  | 'Adjustments & Filters'
  | 'Layers'
  | 'Canvas';

export interface StudioCommand {
  id: string;
  title: string;
  subtitle?: string;
  category: CommandCategory;
  keywords: string[];
  shortcut?: string;
  action: () => void;
}

/**
 * Pure fuzzy + weighted search matcher (unit-testable without DOM).
 */
export function filterStudioCommands(
  commands: StudioCommand[],
  rawQuery: string
): StudioCommand[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return commands;

  const tokens = query.split(/\s+/).filter(Boolean);

  const scored: { cmd: StudioCommand; score: number }[] = [];

  for (const cmd of commands) {
    const title = cmd.title.toLowerCase();
    const subtitle = (cmd.subtitle || '').toLowerCase();
    const cat = cmd.category.toLowerCase();
    const kw = cmd.keywords.join(' ').toLowerCase();
    const haystack = `${title} ${subtitle} ${cat} ${kw}`;

    let score = 0;
    let allTokensMatch = true;

    for (const token of tokens) {
      if (title === token) {
        score += 120;
      } else if (title.startsWith(token)) {
        score += 80;
      } else if (title.includes(token)) {
        score += 55;
      } else if (kw.includes(token)) {
        score += 38;
      } else if (cat.includes(token) || subtitle.includes(token)) {
        score += 24;
      } else if (isSubsequence(token, haystack)) {
        score += 12;
      } else {
        allTokensMatch = false;
        break;
      }
    }

    if (allTokensMatch && score > 0) {
      scored.push({ cmd, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.cmd.title.localeCompare(b.cmd.title));
  return scored.map((s) => s.cmd);
}

function isSubsequence(needle: string, haystack: string): boolean {
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) ni++;
  }
  return ni === needle.length;
}
