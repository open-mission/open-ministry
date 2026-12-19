"use client";

import { useSyncExternalStore } from "react";

import { CURRENT_APP_VERSION } from "@/config/release-notes-version";
import type { ReleaseNote } from "@/config/release-notes";

const STORAGE_KEY = "openministry:last_seen_release";

type ReleaseNotesState = {
  isOpen: boolean;
  activeRelease: ReleaseNote | null;
  hasCheckedAutoOpen: boolean;
};

let state: ReleaseNotesState = {
  isOpen: false,
  activeRelease: null,
  hasCheckedAutoOpen: false,
};

let releaseNotesPromise: Promise<typeof import("@/config/release-notes")> | null =
  null;
let openRequest = 0;
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function loadReleaseNotes() {
  releaseNotesPromise ??= import("@/config/release-notes").catch((error) => {
    releaseNotesPromise = null;
    throw error;
  });
  return releaseNotesPromise;
}

export const releaseNotesStore = {
  getSnapshot(): ReleaseNotesState {
    return state;
  },

  getServerSnapshot(): ReleaseNotesState {
    return state;
  },

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  async open(version?: string) {
    const request = ++openRequest;
    let notes: typeof import("@/config/release-notes");

    try {
      notes = await loadReleaseNotes();
    } catch {
      return;
    }

    if (request !== openRequest) return;

    const defaultRelease = notes.RELEASE_NOTES.find(
      (release) => release.version === CURRENT_APP_VERSION,
    ) ?? notes.RELEASE_NOTES[0];
    const target = version
      ? notes.RELEASE_NOTES.find((release) => release.version === version) ??
        defaultRelease
      : defaultRelease;

    if (!target) return;

    state = {
      ...state,
      isOpen: true,
      activeRelease: target,
    };
    emitChange();
  },

  close() {
    openRequest += 1;

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, CURRENT_APP_VERSION);
      } catch {
        // Ignora erros de localStorage
      }
    }

    state = {
      ...state,
      isOpen: false,
    };
    emitChange();
  },

  checkAutoOpen() {
    if (state.hasCheckedAutoOpen || typeof window === "undefined") return;

    let shouldAutoOpen = false;
    try {
      const lastSeen = localStorage.getItem(STORAGE_KEY);
      shouldAutoOpen = !lastSeen || lastSeen !== CURRENT_APP_VERSION;
    } catch {
      // Ignora erro de acesso ao localStorage
    }

    state = {
      ...state,
      hasCheckedAutoOpen: true,
    };
    emitChange();

    if (shouldAutoOpen) {
      void this.open();
    }
  },
};

export function useReleaseNotesStore() {
  return useSyncExternalStore(
    releaseNotesStore.subscribe,
    releaseNotesStore.getSnapshot,
    releaseNotesStore.getServerSnapshot,
  );
}
