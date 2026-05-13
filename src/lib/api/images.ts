import { db } from "@/db";
import type { ApiCallLogRecord, GenerationParams, GenerationRecord } from "@/db/schema";
import {
  getBrowserRequestUrl,
  normalizeBrowserFetchError,
  resolveImagesEndpoint
} from "@/lib/api/browser-request";

export type GenerateImagesInput = {
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  params: GenerationParams;
  sceneId: string;
};

export type GenerateImagesResult = {
  records: GenerationRecord[];
  log: ApiCallLogRecord;
};

type ImagesApiResponse = {
  data?: Array<{ url?: string; b64_json?: string }>;
  images?: Array<{ url?: string; b64_json?: string }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cost_usd?: number;
    cost_note?: string;
  };
  error?: {
    message?: string;
    type?: string;
  };
};

class LoggedApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoggedApiError";
  }
}

function createLogId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function toDataUrl(b64: string) {
  return `data:image/png;base64,${b64}`;
}

function summarizePrompt(prompt: string) {
  return prompt.trim().replace(/\s+/g, " ").slice(0, 120);
}

function getErrorMessage(data: ImagesApiResponse | null, fallbackStatus: number) {
  const type = data?.error?.type;
  const message = data?.error?.message;

  if (type === "permission_error" && message === "Image generation is not enabled for this group") {
    return "当前 API Key 所在 group 未开通图片生成功能。请在 Bossclaw 后台切换到已开通的 group，或为当前 group 开通图片生成权限。";
  }

  if (message === "Invalid API key") {
    return "API Key 无效，请检查 Bossclaw / OpenAI 兼容密钥是否填写正确。";
  }

  return message ?? `HTTP ${fallbackStatus}`;
}

function extractErrorKind(data: ImagesApiResponse | null) {
  return data?.error?.type ?? "http_error";
}

async function readJsonSafely(response: Response) {
  try {
    return (await response.json()) as ImagesApiResponse;
  } catch {
    return null;
  }
}

export async function generateImages(
  input: GenerateImagesInput,
): Promise<GenerateImagesResult> {
  const endpoint = resolveImagesEndpoint(input.apiBaseUrl);
  const requestUrl = getBrowserRequestUrl(endpoint);
  const logId = createLogId();
  const startedAt = Date.now();

  const pendingLog: ApiCallLogRecord = {
    id: logId,
    endpoint,
    method: "POST",
    model: input.model,
    status: "pending",
    createdAt: startedAt
  };

  await db.apiCallLogs.put(pendingLog);

  const body = {
    model: input.model,
    prompt: input.prompt,
    n: input.params.n,
    size: input.params.size,
    quality: input.params.quality,
    response_format: "url",
    ...(input.params.referenceImageUrls.length > 0
      ? { image: input.params.referenceImageUrls }
      : {})
  };

  try {
    const response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey}`
      },
      body: JSON.stringify(body)
    });

    const json = await readJsonSafely(response);
    const durationMs = Date.now() - startedAt;

    if (!response.ok) {
      const failedLog: ApiCallLogRecord = {
        ...pendingLog,
        status: "error",
        durationMs,
        httpCode: response.status,
        errorKind: extractErrorKind(json),
        errorMessage: getErrorMessage(json, response.status)
      };
      await db.apiCallLogs.put(failedLog);
      throw new LoggedApiError(failedLog.errorMessage ?? "接口请求失败");
    }

    const images = (json?.data ?? json?.images ?? [])
      .map((entry) => entry.url ?? (entry.b64_json ? toDataUrl(entry.b64_json) : undefined))
      .filter((entry): entry is string => Boolean(entry));

    if (images.length === 0) {
      const failedLog: ApiCallLogRecord = {
        ...pendingLog,
        status: "error",
        durationMs,
        httpCode: response.status,
        errorKind: "invalid_response",
        errorMessage: "接口返回成功，但没有可用图片。"
      };
      await db.apiCallLogs.put(failedLog);
      throw new LoggedApiError(failedLog.errorMessage ?? "接口返回无图片");
    }

    const createdAt = Date.now();
    const records: GenerationRecord[] = images.map((imageUrl) => ({
      sceneId: input.sceneId,
      prompt: input.prompt,
      promptSummary: summarizePrompt(input.prompt),
      model: input.model,
      params: input.params,
      status: "success",
      imageUrl,
      createdAt,
      updatedAt: createdAt,
      latencyMs: durationMs,
      httpCode: response.status
    }));

    await db.generations.bulkAdd(records);

    const successLog: ApiCallLogRecord = {
      ...pendingLog,
      status: "ok",
      durationMs,
      httpCode: response.status,
      inputTokens: json?.usage?.input_tokens,
      outputTokens: json?.usage?.output_tokens,
      costUsd: json?.usage?.cost_usd,
      costNote: json?.usage?.cost_note
    };

    await db.apiCallLogs.put(successLog);

    return {
      records,
      log: successLog
    };
  } catch (error) {
    if (error instanceof LoggedApiError) {
      throw error;
    }

    if (error instanceof Error) {
      const durationMs = Date.now() - startedAt;
      const errorMessage = normalizeBrowserFetchError(endpoint, error);
      await db.apiCallLogs.put({
        ...pendingLog,
        status: "error",
        durationMs,
        errorKind: "network",
        errorMessage
      });

      throw new Error(errorMessage);
    }

    throw error;
  }
}
