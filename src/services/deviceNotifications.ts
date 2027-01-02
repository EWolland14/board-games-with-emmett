/**
 * Device & Browser Notification Helper (Web Notification API)
 * -----------------------------------------------------------
 * Delivers real OS / mobile browser notifications when another user sends
 * (or accepts) a friend request, and tracks already-alerted events in
 * localStorage so background polling never repeats the same alert.
 */

const SEEN_EVENTS_KEY = 'emmetts_shelf_seen_friend_notifs_v1';

export type DeviceNotifPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getDeviceNotifPermission(): DeviceNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestDeviceNotifPermission(): Promise<DeviceNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export function sendDeviceNotification(
  title: string,
  body: string,
  options?: { tag?: string; onClick?: () => void }
): boolean {
  if (getDeviceNotifPermission() !== 'granted') return false;
  try {
    const notif = new window.Notification(title, {
      body,
      tag: options?.tag,
    });
    notif.onclick = () => {
      window.focus();
      options?.onClick?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function loadSeenNotifKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_EVENTS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function markNotifKeysSeen(keys: string[]): void {
  if (keys.length === 0) return;
  try {
    const set = loadSeenNotifKeys();
    for (const k of keys) set.add(k);
    // Keep last 200 keys bounded
    const trimmed = Array.from(set).slice(-200);
    localStorage.setItem(SEEN_EVENTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}
