import { isDesktop } from '../platform'
import { ROUTES } from '../ROUTES'

/** The desktop app's own address means nothing to anyone else. */
export const getShareBaseUrl = () =>
  isDesktop
    ? `https://hexoscape.com${ROUTES.heroscapeHome}`
    : window.location.origin + window.location.pathname
