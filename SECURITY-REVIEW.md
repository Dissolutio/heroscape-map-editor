# CodeQL finding review

## `js/incomplete-multi-character-sanitization`

**Assessment:** Low confidence candidate; no exploitable vulnerability
demonstrated.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | ⚪ LOW | `src/data/readVirtualscapeMapFile.ts` | 203–205 | The VirtualScape RTF-to-text conversion removes multi-character patterns with regular expressions. Removing formatting tokens can expose text that resembles another control word, so the conversion may leave RTF-like content behind. No executable markup or other unsafe sink was found in the traced import path; the scenario is used as map notes and rendered as React text. | 3/10 |

### Scope and limitations

The candidate is in `rtfToText`, which processes the scenario field from a
user-selected VirtualScape map file. The resulting scenario is passed into map
notes. The inspected rendering path uses React text, which escapes markup. No
path from this value to an executable markup or code sink was identified.

The repository did not include CodeQL alert details or a SARIF database, so the
reported alert location could not be independently confirmed. This is a
source-level assessment, not a verification that CodeQL no longer reports the
pattern.

### Recommendation

Do not treat this candidate as a confirmed security vulnerability or make a
security fix solely to suppress the query. If complete RTF conversion is
required, evaluate a dedicated parser and add import tests for escaped braces,
backslashes, and control-word-like text. Reassess if a downstream consumer ever
interprets the imported scenario as markup or executable content.
