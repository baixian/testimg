import { RotateCcw, Trash2 } from "lucide-react";
import { db } from "@/db";
import type { ApiCallLogRecord } from "@/db/schema";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { useLiveQueryState } from "@/lib/data/useLiveQueryState";

export function ApiCallLogsPage() {
  const logs = useLiveQueryState<ApiCallLogRecord[]>(
    () => db.apiCallLogs.orderBy("createdAt").reverse().limit(100).toArray(),
    [],
    [],
  );

  async function handleClear() {
    await db.apiCallLogs.clear();
  }

  return (
    <div className="px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="API Logs"
            title="调用日志"
            description="这里已经接上真实请求日志。每次发图像请求都会记录 endpoint、状态、耗时、HTTP 状态和错误信息。"
          />
          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-2 rounded-full border border-ink-border px-4 py-2 text-sm text-ink-text transition hover:border-err/30 hover:text-err"
          >
            <Trash2 size={14} />
            清空日志
          </button>
        </div>

        <div className="overflow-hidden rounded-[28px] border border-ink-border bg-ink-surface/70 shadow-card">
          <div className="grid grid-cols-[1.2fr_0.6fr_0.7fr_0.7fr_0.8fr_1fr] gap-4 border-b border-ink-border px-5 py-4 text-xs uppercase tracking-[0.18em] text-ink-muted">
            <span>Endpoint</span>
            <span>Method</span>
            <span>Status</span>
            <span>HTTP</span>
            <span>Duration</span>
            <span>Created</span>
          </div>

          {logs.length === 0 ? (
            <div className="px-5 py-8 text-sm text-ink-sub">
              暂无日志。去任意场景发起一次真实生成请求，这里就会出现记录。
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="border-b border-ink-border/70 px-5 py-4 last:border-b-0"
              >
                <div className="grid grid-cols-[1.2fr_0.6fr_0.7fr_0.7fr_0.8fr_1fr] gap-4 text-sm text-ink-sub">
                  <span className="truncate">{log.endpoint}</span>
                  <span>{log.method}</span>
                  <span>{log.status}</span>
                  <span>{log.httpCode ?? "-"}</span>
                  <span>{log.durationMs ? `${log.durationMs}ms` : "-"}</span>
                  <span>{new Date(log.createdAt).toLocaleString("zh-CN")}</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-muted">
                  {log.model ? <span className="rounded-full border border-ink-border px-2 py-1">{log.model}</span> : null}
                  {log.errorKind ? <span className="rounded-full border border-err/20 px-2 py-1 text-err">{log.errorKind}</span> : null}
                  {typeof log.inputTokens === "number" ? (
                    <span className="rounded-full border border-ink-border px-2 py-1">
                      in {log.inputTokens}
                    </span>
                  ) : null}
                  {typeof log.outputTokens === "number" ? (
                    <span className="rounded-full border border-ink-border px-2 py-1">
                      out {log.outputTokens}
                    </span>
                  ) : null}
                  {typeof log.costUsd === "number" ? (
                    <span className="rounded-full border border-ink-border px-2 py-1">
                      ${log.costUsd.toFixed(4)}
                    </span>
                  ) : null}
                </div>

                {log.errorMessage ? (
                  <p className="mt-3 text-sm leading-7 text-err">{log.errorMessage}</p>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="rounded-[28px] border border-ink-border bg-ink-surface/60 p-5 shadow-card">
          <div className="flex items-center gap-2 text-accent">
            <RotateCcw size={16} />
            <span className="text-sm font-medium">日志说明</span>
          </div>
          <p className="mt-3 text-sm leading-7 text-ink-sub">
            当前日志由前端直接写入 IndexedDB，不依赖后端。如果接口返回 usage 或成本字段，也会一并保存。
          </p>
        </div>
      </div>
    </div>
  );
}
