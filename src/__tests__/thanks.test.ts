import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { parseThanks } from '../data/thanks'

it('reads every person in THANKS.md', () => {
  const markdown = readFileSync(resolve(process.cwd(), 'THANKS.md'), 'utf8')
  const people = parseThanks(markdown)
  // A line written another way would be left out of the app
  expect(people).toHaveLength(markdown.match(/^\s*[-*] /gm)?.length ?? 0)
  expect(people.map(({ name }) => name)).toContain('Didier')
})
