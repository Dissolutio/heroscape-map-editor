import { describe, expect, it, vi } from 'vitest'
import { createBackStack } from '../utils/backStack'

// A session history that, like a browser's, traverses later than it is asked.
function fakeWindow() {
  const listeners: Record<string, ((event: unknown) => void)[]> = {}
  const emit = (type: string, event: unknown = {}) => {
    for (const listener of listeners[type] ?? []) listener(event)
  }
  const entries = [{ state: null as unknown, href: '/before' }]
  entries.push({ state: null, href: '/hs?m=abc' })
  let index = 1
  const traverse = (delta: number) => {
    setTimeout(() => {
      index += delta
      emit('popstate', { state: entries[index].state })
    })
  }
  const win = {
    location: {
      get href() {
        return entries[index].href
      },
    },
    history: {
      get state() {
        return entries[index].state
      },
      pushState(state: unknown, _title: string, url?: string) {
        const href = url ?? entries[index].href
        entries.splice(++index, Infinity, { state, href })
        emit('pushState')
      },
      replaceState(state: unknown, _title: string, url?: string) {
        entries[index] = { state, href: url ?? win.location.href }
        emit('replaceState')
      },
      go: vi.fn(traverse),
    },
    addEventListener(type: string, listener: (event: unknown) => void) {
      listeners[type] ??= []
      listeners[type].push(listener)
    },
  }
  return {
    win: win as unknown as Window,
    go: win.history.go,
    back: () => traverse(-1),
    forward: () => traverse(1),
    press: () => emit('pointerdown'),
    index: () => index,
    href: () => entries[index].href,
  }
}
// fake timers, so a loaded machine cannot reorder the traversals
vi.useFakeTimers()
const settle = () => vi.advanceTimersByTimeAsync(5)

function setup() {
  const fake = fakeWindow()
  return { fake, stack: createBackStack(fake.win) }
}

describe('back stack', () => {
  it('closes the open thing on Back, then lets Back leave', async () => {
    const { fake, stack } = setup()
    const close = vi.fn()
    const release = stack.add(close)
    await settle()
    expect(fake.index()).toBe(2)
    fake.back()
    await settle()
    release()
    await settle()
    expect(close).toHaveBeenCalledOnce()
    expect(fake.index()).toBe(1)
    expect(fake.go).not.toHaveBeenCalled()
  })

  it('leaves no entry behind when closed another way', async () => {
    const { fake, stack } = setup()
    const close = vi.fn()
    const release = stack.add(close)
    await settle()
    release()
    await settle()
    expect(fake.index()).toBe(1)
    expect(close).not.toHaveBeenCalled()
  })

  it('closes only the newest of two things', async () => {
    const { fake, stack } = setup()
    const print = vi.fn()
    const menu = vi.fn()
    stack.add(print)
    stack.add(menu)
    await settle()
    fake.back()
    await settle()
    expect(menu).toHaveBeenCalledOnce()
    expect(print).not.toHaveBeenCalled()
    expect(fake.index()).toBe(2)
  })

  it('leaves history alone when one thing replaces another', async () => {
    const { fake, stack } = setup()
    const release = stack.add(vi.fn())
    await settle()
    release()
    stack.add(vi.fn())
    await settle()
    expect(fake.index()).toBe(2)
    expect(fake.go).not.toHaveBeenCalled()
  })

  it('opens again before its own step back has landed', async () => {
    const { fake, stack } = setup()
    const release = stack.add(vi.fn())
    await settle()
    release()
    await Promise.resolve()
    const close = vi.fn()
    stack.add(close)
    await settle()
    expect(fake.index()).toBe(2)
    expect(close).not.toHaveBeenCalled()
  })

  it('keeps the URL that is on screen', async () => {
    const { fake, stack } = setup()
    const release = stack.add(vi.fn())
    await settle()
    fake.win.history.replaceState(fake.win.history.state, '', '/hs')
    release()
    await settle()
    expect(fake.href()).toBe('/hs')
    stack.add(vi.fn())
    await settle()
    fake.win.history.replaceState(fake.win.history.state, '', '/hs?v=b')
    fake.back()
    await settle()
    expect(fake.href()).toBe('/hs?v=b')
  })

  it('returns to the menu that opened a dialog, only on Back', async () => {
    const { fake, stack } = setup()
    const reopen = vi.fn()
    const menu = stack.add(vi.fn())
    await settle()
    menu()
    stack.returnOnBack(reopen)
    const close = vi.fn()
    let release = stack.add(close)
    await settle()
    fake.back()
    await settle()
    expect(close).toHaveBeenCalledOnce()
    expect(reopen).toHaveBeenCalledOnce()
    release()

    reopen.mockClear()
    stack.returnOnBack(reopen)
    release = stack.add(vi.fn())
    await settle()
    release()
    await settle()
    expect(reopen).not.toHaveBeenCalled()
    expect(fake.index()).toBe(1)

    stack.add(vi.fn())
    await settle()
    fake.back()
    await settle()
    expect(reopen).not.toHaveBeenCalled()
  })

  it('still returns after a StrictMode remount', async () => {
    const { fake, stack } = setup()
    const reopen = vi.fn()
    const close = vi.fn()
    stack.returnOnBack(reopen)
    stack.add(close)()
    stack.add(close)
    await settle()
    fake.back()
    await settle()
    expect(reopen).toHaveBeenCalledOnce()
  })

  it('forgets the menu if the person acts before anything opens', async () => {
    const { fake, stack } = setup()
    const reopen = vi.fn()
    stack.returnOnBack(reopen)
    fake.press()
    stack.add(vi.fn())
    await settle()
    fake.back()
    await settle()
    expect(reopen).not.toHaveBeenCalled()
  })

  it('steps back off a dead entry reached by Forward', async () => {
    const { fake, stack } = setup()
    stack.add(vi.fn())
    await settle()
    fake.back()
    await settle()
    fake.forward()
    await settle()
    expect(fake.index()).toBe(1)
  })
})
