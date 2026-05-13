import { db } from "@/db";
import type { GenerationParams, PromptTemplateRecord } from "@/db/schema";

type CreatePromptTemplateInput = {
  name: string;
  sceneId: string | null;
  prompt: string;
  params: GenerationParams;
  tags: string[];
};

export async function createPromptTemplate(input: CreatePromptTemplateInput) {
  const now = Date.now();

  const record: PromptTemplateRecord = {
    name: input.name.trim(),
    sceneId: input.sceneId,
    prompt: input.prompt.trim(),
    params: input.params,
    tags: input.tags,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: now,
    usageCount: 0
  };

  const id = await db.userPrompts.add(record);
  return { ...record, id };
}

export async function markPromptTemplateUsed(id: number) {
  const existing = await db.userPrompts.get(id);

  if (!existing) {
    return null;
  }

  const updated: PromptTemplateRecord = {
    ...existing,
    lastUsedAt: Date.now(),
    usageCount: existing.usageCount + 1
  };

  await db.userPrompts.put(updated);
  return updated;
}

export async function deletePromptTemplate(id: number) {
  await db.userPrompts.delete(id);
}
