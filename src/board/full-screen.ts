import { t } from '../i18n.ts';
import { IconExitFullScreen, IconFullScreen } from '../icons.ts';
import { loadBoolean, saveBoolean } from '../shared/storage.ts';
import { applyButtonIcon } from '../shared/tools-menu.ts';

// Safari on iPad still names these with a webkit prefix.
interface WebkitDocument {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?(): Promise<void> | void;
}
interface WebkitElement {
  webkitRequestFullscreen?(): Promise<void> | void;
}

/** Set once the iPad tip about adding the board to the Home Screen has been shown. */
export const LS_HOME_SCREEN_TIP = 'zoni_board_home_screen_tip';
/** How long the Back to full screen pill stays after an exit the teacher didn't ask for. */
export const RETURN_PILL_MS = 8000;

const doc = () => document as Document & WebkitDocument;
const current = () => doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null;

/**
 * Safari and Chrome on iPad (both WebKit). They draw their own close and shrink buttons over the
 * top-left of a full-screen page, and a swipe down from the top edge or a pinch-close leaves it.
 */
export function isTouchWebKit(): boolean {
  return /Apple/.test(navigator.vendor ?? '') && navigator.maxTouchPoints > 1;
}
/** Opened from the Home Screen: already full screen, with no close button or exit gestures. */
export function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
  );
}

interface FullScreenOptions {
  /** Shows a short message in the board's status line. */
  notify?(message: string): void;
}

/**
 * The full-screen button in the zoom bar. It hides itself where the browser can't put the
 * page in full screen, such as Safari on iPhone, and in the Home Screen app, which is already
 * full screen.
 *
 * On touch screens a gesture can leave full screen by accident, and only a tap may enter it
 * again, so a Back to full screen pill is offered for a few seconds after such an exit.
 */
export function createFullScreenButton(button: HTMLButtonElement, options: FullScreenOptions = {}) {
  const root = document.documentElement as HTMLElement & WebkitElement;
  const supported = Boolean(doc().fullscreenEnabled || doc().webkitFullscreenEnabled);
  const touchWebKit = isTouchWebKit();
  button.hidden = !supported || isStandalone();

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'unlock-pill full-screen-return';
  pill.hidden = true;
  pill.innerHTML = '<span class="btn-icon" aria-hidden="true"></span><span></span>';
  applyButtonIcon(pill, IconFullScreen);
  document.body.append(pill);

  let active = Boolean(current()),
    leaving = false,
    pillTimer: number | undefined;

  function hidePill() {
    window.clearTimeout(pillTimer);
    pill.hidden = true;
  }
  function showPill() {
    hidePill();
    pill.hidden = false;
    pillTimer = window.setTimeout(hidePill, RETURN_PILL_MS);
  }
  function labels() {
    const label = t(active ? 'exitFullScreen' : 'fullScreen');
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', label);
    button.title = label;
    pill.lastElementChild!.textContent = t('backToFullScreen');
  }
  function sync() {
    const was = active;
    active = Boolean(current());
    root.classList.toggle('board-full-screen', active);
    // Room below Safari's own close and shrink buttons, so they don't cover the toolbar.
    root.classList.toggle('board-webkit-full-screen', active && touchWebKit);
    applyButtonIcon(button, active ? IconExitFullScreen : IconFullScreen);
    labels();
    if (active) hidePill();
    else if (was && !leaving && navigator.maxTouchPoints > 0) showPill();
    if (!active) leaving = false;
  }
  async function toggle() {
    try {
      if (current()) {
        leaving = true;
        await (doc().exitFullscreen?.() ?? doc().webkitExitFullscreen?.());
      } else {
        hidePill();
        await (root.requestFullscreen?.() ?? root.webkitRequestFullscreen?.());
        if (touchWebKit && !loadBoolean(LS_HOME_SCREEN_TIP)) {
          saveBoolean(LS_HOME_SCREEN_TIP, true);
          options.notify?.(t('homeScreenTip'));
        }
      }
    } catch {
      // The browser refused (e.g. not from a user gesture); the button stays as it was.
      leaving = false;
    }
  }
  button.addEventListener('click', () => void toggle());
  pill.addEventListener('click', () => void toggle());
  // The pill gives way as soon as the teacher carries on without it.
  document.addEventListener('pointerdown', (event) => {
    if (!pill.hidden && event.target !== pill && !pill.contains(event.target as Node)) hidePill();
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('i18n:change', labels);
  sync();
  return { sync, isSupported: () => supported };
}
