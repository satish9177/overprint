import { context, navigateTo, showLoginPrompt, showShareSheet, showToast } from '@devvit/web/client';

export const fmtTime = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
};

export const fmtCountdown = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

export const plural = (n: number, word: string): string => {
  if (n === 1) return `${n} ${word}`;
  if (word === 'domino') return `${n} dominoes`;
  return `${n} ${/(sh|ch|s|x|z)$/.test(word) ? `${word}es` : `${word}s`}`;
};

export function storeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

/** Devvit context is undefined when the page is opened outside Reddit (local preview). */
export function devvitPostData(): Record<string, unknown> | null {
  try {
    const pd: unknown = context?.postData;
    if (pd && typeof pd === 'object' && !Array.isArray(pd)) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(pd)) out[k] = v;
      return out;
    }
  } catch {
    // outside reddit
  }
  return null;
}

export function toast(text: string): void {
  try {
    showToast(text);
  } catch {
    console.log('[toast]', text);
  }
}

export function openUrl(url: string): void {
  try {
    navigateTo(url);
  } catch {
    window.open(url, '_blank');
  }
}

export function askLogin(): void {
  try {
    showLoginPrompt();
  } catch {
    toast('Log in to Reddit to save your streak');
  }
}

export async function share(title: string, text: string): Promise<void> {
  try {
    await showShareSheet({ title, text });
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      toast('Result copied');
    } catch {
      toast('Could not share right now');
    }
  }
}

export const LETTERS = 'ABCDEFGHIJKL';
