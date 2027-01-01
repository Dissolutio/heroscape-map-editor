/** The people in THANKS.md: one "- **Name**: what they did" line each. */
export function parseThanks(markdown: string) {
  return [...markdown.matchAll(/^- \*\*(.+?)\*\*: (.+)$/gm)].map(
    ([, name, text]) => ({ name, text }),
  )
}
