import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LS_HOME_SCREEN_TIP,
  RETURN_PILL_MS,
  createFullScreenButton,
} from '../../src/board/full-screen.ts';
import { setLang } from '../../src/i18n.ts';

function setup() {
  document.body.innerHTML = '<button id="fs"><span class="btn-icon"></span></button>';
  return document.getElementById('fs');
}
function stub(name, value) {
  Object.defineProperty(document, name, { configurable: true, value });
}
function touchPoints(count) {
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: count });
}
function vendor(name) {
  Object.defineProperty(navigator, 'vendor', { configurable: true, value: name });
}
/** A browser that can go full screen; `leave()` is an exit the page didn't ask for. */
function fullScreenBrowser() {
  stub('fullscreenEnabled', true);
  stub('fullscreenElement', null);
  const enter = () => {
    stub('fullscreenElement', document.documentElement);
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  const leave = () => {
    stub('fullscreenElement', null);
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  const request = vi.fn(async () => enter());
  const exit = vi.fn(async () => leave());
  document.documentElement.requestFullscreen = request;
  stub('exitFullscreen', exit);
  return { enter, leave, request, exit };
}
const returnPill = () => document.querySelector('.full-screen-return');
const root = () => document.documentElement.classList;

describe('Full screen button', () => {
  beforeEach(() => setLang('en'));
  afterEach(() => {
    for (const name of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen'])
      delete document[name];
    delete document.documentElement.requestFullscreen;
    delete navigator.maxTouchPoints;
    delete navigator.vendor;
    document.documentElement.className = '';
  });

  it('hides itself where the browser cannot go full screen', () => {
    stub('fullscreenEnabled', false);
    const button = setup();
    createFullScreenButton(button);
    expect(button.hidden).toBe(true);
  });

  it('enters and leaves full screen, and its label follows', async () => {
    stub('fullscreenEnabled', true);
    stub('fullscreenElement', null);
    const request = vi.fn(async () => {
      stub('fullscreenElement', document.documentElement);
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    const exit = vi.fn(async () => {
      stub('fullscreenElement', null);
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    document.documentElement.requestFullscreen = request;
    stub('exitFullscreen', exit);
    const button = setup();
    createFullScreenButton(button);
    expect(button.hidden).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Full screen');
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    expect(request).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-label')).toBe('Exit full screen');
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(exit).toHaveBeenCalledTimes(1);
    expect(button.title).toBe('Full screen');
  });

  it('marks the page while it is full screen, and leaves room for Safari buttons on iPad', async () => {
    vendor('Apple Computer, Inc.');
    touchPoints(5);
    const browser = fullScreenBrowser();
    createFullScreenButton(setup());
    expect(root().contains('board-full-screen')).toBe(false);
    browser.enter();
    expect(root().contains('board-full-screen')).toBe(true);
    expect(root().contains('board-webkit-full-screen')).toBe(true);
    browser.leave();
    expect(root().contains('board-full-screen')).toBe(false);
    expect(root().contains('board-webkit-full-screen')).toBe(false);
  });

  it('keeps the toolbar in place in full screen on other browsers', () => {
    vendor('Google Inc.');
    touchPoints(5);
    const browser = fullScreenBrowser();
    createFullScreenButton(setup());
    browser.enter();
    expect(root().contains('board-full-screen')).toBe(true);
    expect(root().contains('board-webkit-full-screen')).toBe(false);
  });

  it('offers a way back after a gesture leaves full screen on a touch screen', async () => {
    touchPoints(5);
    const browser = fullScreenBrowser();
    const button = setup();
    createFullScreenButton(button);
    browser.enter();
    expect(returnPill().hidden).toBe(true);
    browser.leave();
    expect(returnPill().hidden).toBe(false);
    expect(returnPill().textContent).toBe('Back to full screen');
    returnPill().click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    expect(browser.request).toHaveBeenCalledTimes(1);
    expect(returnPill().hidden).toBe(true);
  });

  it('offers no way back when the button left full screen, and hides the offer in time', async () => {
    touchPoints(5);
    const browser = fullScreenBrowser();
    const button = setup();
    createFullScreenButton(button);
    browser.enter();
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(returnPill().hidden).toBe(true);

    browser.enter();
    browser.leave();
    expect(returnPill().hidden).toBe(false);
    const [hide] = window.setTimeout.mock.calls.findLast(([, delay]) => delay === RETURN_PILL_MS);
    hide();
    expect(returnPill().hidden).toBe(true);

    browser.enter();
    browser.leave();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(returnPill().hidden).toBe(true);
  });

  it('offers no way back with a mouse, where leaving full screen is deliberate', () => {
    touchPoints(0);
    const browser = fullScreenBrowser();
    createFullScreenButton(setup());
    browser.enter();
    browser.leave();
    expect(returnPill().hidden).toBe(true);
  });

  it('suggests the Home Screen once on iPad, where gestures can leave full screen', async () => {
    vendor('Apple Computer, Inc.');
    touchPoints(5);
    const browser = fullScreenBrowser();
    const notify = vi.fn();
    const button = setup();
    createFullScreenButton(button, { notify });
    button.click();
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(notify.mock.calls[0][0]).toContain('Add to Home Screen');
    expect(localStorage.getItem(LS_HOME_SCREEN_TIP)).not.toBeNull();
    browser.leave();
    button.click();
    await vi.waitFor(() => expect(browser.request).toHaveBeenCalledTimes(2));
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('hides itself in the Home Screen app, which is already full screen', () => {
    fullScreenBrowser();
    window.matchMedia.mockImplementation((query) => ({
      matches: query === '(display-mode: standalone)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const button = setup();
    createFullScreenButton(button);
    expect(button.hidden).toBe(true);
  });
});
