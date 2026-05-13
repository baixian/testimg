import type { GenerationRecord } from "@/db/schema";

export type HistoryBatch = {
  id: string;
  createdAt: number;
  lead: GenerationRecord;
  records: GenerationRecord[];
};

export function buildHistoryBatches(records: GenerationRecord[]) {
  const batches: HistoryBatch[] = [];
  const seen = new Map<number, HistoryBatch>();

  records.forEach((record) => {
    const existing = seen.get(record.createdAt);

    if (existing) {
      existing.records.push(record);
      return;
    }

    const nextBatch: HistoryBatch = {
      id: `${record.sceneId}-${record.createdAt}`,
      createdAt: record.createdAt,
      lead: record,
      records: [record]
    };

    seen.set(record.createdAt, nextBatch);
    batches.push(nextBatch);
  });

  return batches;
}
