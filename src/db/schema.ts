export type GenerationMode = "default" | "whiteBackground";

export type GenerationParams = {
  size: string;
  quality: string;
  n: number;
  mode: GenerationMode;
  selectedPresets: string[];
  referenceImageUrls: string[];
};

export type GenerationRecord = {
  id?: number;
  sceneId: string;
  prompt: string;
  promptSummary: string;
  model: string;
  params: GenerationParams;
  status: "success" | "error";
  imageUrl?: string;
  errorMessage?: string;
  httpCode?: number;
  latencyMs?: number;
  createdAt: number;
  updatedAt: number;
};

export type PromptTemplateRecord = {
  id?: number;
  sceneId: string | null;
  name: string;
  prompt: string;
  params: GenerationParams;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  lastUsedAt: number;
  usageCount: number;
};

export type ApiCallLogRecord = {
  id: string;
  endpoint: string;
  method: string;
  model?: string;
  status: "pending" | "ok" | "error";
  httpCode?: number;
  durationMs?: number;
  errorKind?: string;
  errorMessage?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  costNote?: string;
  createdAt: number;
};
