import type { GenerationParams } from "@/db/schema";

const KEY = "ai-image-draft";
const LEGACY_KEY = "tutujin-clone-draft";

export type StoredGeneratorDraft = {
  sceneId: string;
  prompt: string;
  params: GenerationParams;
  historyBatchCreatedAt?: number;
  historyResultIndex?: number;
  historyRecordId?: number;
};

export function stashGeneratorDraft(draft: StoredGeneratorDraft) {
  window.sessionStorage.setItem(KEY, JSON.stringify(draft));
  window.sessionStorage.removeItem(LEGACY_KEY);
}

export function takeGeneratorDraft(): StoredGeneratorDraft | null {
  const raw = window.sessionStorage.getItem(KEY) ?? window.sessionStorage.getItem(LEGACY_KEY);

  if (!raw) {
    return null;
  }

  window.sessionStorage.removeItem(KEY);
  window.sessionStorage.removeItem(LEGACY_KEY);

  try {
    const parsed = JSON.parse(raw) as StoredGeneratorDraft;
    if (!parsed || typeof parsed.sceneId !== "string" || typeof parsed.prompt !== "string") {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
