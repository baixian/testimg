import type { GenerationParams } from "@/db/schema";

const KEY = "tutujin-clone-draft";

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
}

export function takeGeneratorDraft(): StoredGeneratorDraft | null {
  const raw = window.sessionStorage.getItem(KEY);

  if (!raw) {
    return null;
  }

  window.sessionStorage.removeItem(KEY);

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
