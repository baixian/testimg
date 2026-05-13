import Dexie, { type Table } from "dexie";
import type {
  ApiCallLogRecord,
  GenerationRecord,
  PromptTemplateRecord
} from "@/db/schema";

export class ImageStudioDB extends Dexie {
  generations!: Table<GenerationRecord, number>;
  userPrompts!: Table<PromptTemplateRecord, number>;
  apiCallLogs!: Table<ApiCallLogRecord, string>;

  constructor() {
    super("tutujin-clone-studio");

    this.version(1).stores({
      generations: "++id, sceneId, createdAt, status",
      userPrompts: "++id, sceneId, lastUsedAt, name",
      apiCallLogs: "id, endpoint, createdAt, status"
    });

    this.version(2).stores({
      generations: "++id, sceneId, createdAt, updatedAt, status, model",
      userPrompts: "++id, sceneId, lastUsedAt, usageCount, name",
      apiCallLogs: "id, endpoint, createdAt, status, model"
    });
  }
}

export const db = new ImageStudioDB();
