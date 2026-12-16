import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

// jsdom gaps used by the app / Recharts.
window.matchMedia =
  window.matchMedia ||
  ((query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }))

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = window.ResizeObserver || ResizeObserverStub

// Never open real sockets in tests.
class FakeWebSocket {
  constructor() {
    this.readyState = 0
  }
  send() {}
  close() {}
}
window.WebSocket = FakeWebSocket
globalThis.WebSocket = FakeWebSocket
window.scrollTo = () => {}
