import { type ReactElement, createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Button } from '../components/ui/button'
import { Checkbox, ControlLabel, Switch } from '../components/ui/checkbox'
import { TextField } from '../components/ui/input'
import { SimpleTooltip, TooltipProvider } from '../components/ui/tooltip'

/**
 * Behaviors of src/components/ui that the app and the browser tests rely on
 * (roles, accessible names, button types), checked on static markup.
 */
type TipProps = Omit<Parameters<typeof SimpleTooltip>[0], 'children'>
const tip = (props: TipProps, child: ReactElement) => {
  const all = { ...props, children: child }
  return h(SimpleTooltip, all)
}

describe('ui components', () => {
  it('Button never submits a form unless asked to', () => {
    expect(renderToStaticMarkup(h(Button, null, 'Go'))).toContain(
      'type="button"',
    )
    expect(
      renderToStaticMarkup(h(Button, { type: 'submit' }, 'Save')),
    ).toContain('type="submit"')
  })

  it('SimpleTooltip names an unlabeled child with a string title', () => {
    const html = renderToStaticMarkup(
      h(
        TooltipProvider,
        null,
        tip({ title: 'Delete piece' }, h('button', { type: 'button' }, 'x')),
      ),
    )
    expect(html).toContain('aria-label="Delete piece"')
  })

  it('SimpleTooltip keeps an existing label and skips describeChild', () => {
    const labelled = renderToStaticMarkup(
      h(
        TooltipProvider,
        null,
        tip(
          { title: 'Tip' },
          h('button', { type: 'button', 'aria-label': 'Own name' }, 'x'),
        ),
      ),
    )
    expect(labelled).toContain('aria-label="Own name"')
    expect(labelled).not.toContain('aria-label="Tip"')
    const described = renderToStaticMarkup(
      h(
        TooltipProvider,
        null,
        tip(
          { title: 'Tip', describeChild: true },
          h('button', { type: 'button' }, 'x'),
        ),
      ),
    )
    expect(described).not.toContain('aria-label="Tip"')
  })

  it('SimpleTooltip with an empty title renders the child alone', () => {
    expect(
      renderToStaticMarkup(
        tip({ title: '' }, h('button', { type: 'button' }, 'x')),
      ),
    ).toBe('<button type="button">x</button>')
  })

  it('Checkbox and Switch are native checkboxes inside a label', () => {
    for (const control of [
      h(Checkbox, { key: 'c' }),
      h(Switch, { key: 's' }),
    ]) {
      const html = renderToStaticMarkup(
        h(ControlLabel, { control, label: 'Show Glyphs' }),
      )
      expect(html).toMatch(/^<label[^>]*>.*<input type="checkbox"/)
      expect(html).toContain('Show Glyphs')
    }
  })

  it('TextField links its label to the input', () => {
    const html = renderToStaticMarkup(
      h(TextField, {
        id: 'map-name',
        label: 'Map name',
        value: '',
        readOnly: true,
      }),
    )
    expect(html).toContain('for="map-name"')
    expect(html).toContain('id="map-name"')
  })
})
