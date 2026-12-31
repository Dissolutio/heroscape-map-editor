import { describe, expect, it } from 'vitest'
import { getMapStorageRisk } from '../utils/mapStorageRisk'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'

const risk = (userAgent: string, maxTouchPoints = 0, isInstalled = false) =>
  getMapStorageRisk({ userAgent, maxTouchPoints, isInstalled })

describe('map storage risk', () => {
  it('finds Safari on phones, tablets and computers', () => {
    expect(risk(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5)).toBe(
      'safari',
    )
    expect(risk(`${MAC} Version/18.5 Safari/605.1.15`)).toBe('safari')
    expect(risk(`${MAC} Version/18.5 Safari/605.1.15`, 5)).toBe('safari')
  })

  it('finds other browsers on an iPhone or iPad', () => {
    expect(
      risk(`${IPHONE} CriOS/138.0.0.0 Mobile/15E148 Safari/604.1`, 5),
    ).toBe('appleMobile')
    expect(risk(`${MAC} CriOS/138 Version/18.5 Safari/605.1.15`, 5)).toBe(
      'appleMobile',
    )
  })

  it('leaves installed apps and other browsers alone', () => {
    expect(
      risk(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5, true),
    ).toBeNull()
    for (const userAgent of [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; U; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36',
    ])
      expect(risk(userAgent)).toBeNull()
  })
})
