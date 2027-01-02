import { afterEach, describe, expect, it, vi } from 'vitest'
import { installCtrlWheelZoom } from '../world/camera/ctrlWheelZoom'

const setUp = () => {
  const page = new EventTarget()
  vi.stubGlobal('window', page)
  const canvas = new EventTarget()
  const remove = installCtrlWheelZoom(canvas as HTMLElement)
  const send = (target: EventTarget, type: string, ctrlKey: boolean) => {
    const event = Object.defineProperty(new Event(type), 'ctrlKey', {
      value: ctrlKey,
      configurable: true,
    }) as WheelEvent
    target.dispatchEvent(event)
    return event.ctrlKey
  }
  return {
    remove,
    key: (type: 'keydown' | 'keyup', ctrlKey: boolean) =>
      send(page, type, ctrlKey),
    blur: () => page.dispatchEvent(new Event('blur')),
    ctrlWheel: () => send(canvas, 'wheel', true),
  }
}

describe('Ctrl + scroll zoom', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('looks like a plain scroll only while the Ctrl key is down', () => {
    const { key, blur, ctrlWheel, remove } = setUp()
    key('keydown', true)
    expect(ctrlWheel()).toBe(false)
    key('keyup', false)
    expect(ctrlWheel()).toBe(true)
    key('keydown', true)
    blur()
    expect(ctrlWheel()).toBe(true)
    key('keydown', true)
    remove()
    expect(ctrlWheel()).toBe(true)
  })

  it('leaves a trackpad pinch alone', () => {
    expect(setUp().ctrlWheel()).toBe(true)
  })
})
