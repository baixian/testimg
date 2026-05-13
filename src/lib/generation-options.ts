import type { GenerationMode } from "@/db/schema";

export const imageModelOptions = ["gpt-image-2", "gpt-image-1.5"] as const;
export type ImageModel = (typeof imageModelOptions)[number];

export type SizeOption = {
  label: string;
  value: string;
  width: number;
  height: number;
  slow?: boolean;
};

export const sizeOptions: SizeOption[] = [
  { label: "1:1", value: "1024x1024", width: 36, height: 36 },
  { label: "Landscape", value: "1536x1024", width: 40, height: 27 },
  { label: "Portrait", value: "1024x1536", width: 27, height: 40 },
  { label: "2K 方形", value: "2048x2048", width: 36, height: 36, slow: true },
  { label: "2K 横屏", value: "2048x1152", width: 40, height: 23 },
  { label: "4K 横屏", value: "3840x2160", width: 40, height: 23, slow: true },
  { label: "4K 竖屏", value: "2160x3840", width: 23, height: 40, slow: true },
  { label: "Auto", value: "auto", width: 36, height: 36 }
];

export const qualityOptions = [
  { value: "low", label: "Low", hint: "约 5s" },
  { value: "medium", label: "Medium", hint: "约 15s" },
  { value: "high", label: "High", hint: "约 40s" },
  { value: "auto", label: "Auto", hint: "自动" }
] as const;
export type QualityValue = (typeof qualityOptions)[number]["value"];

export const countOptions = [1, 2, 3, 4] as const;
export type CountValue = (typeof countOptions)[number];

export const modeOptions = [
  { value: "default", label: "默认" },
  { value: "whiteBackground", label: "白底" }
] as const;

export type DefaultGenerationSettings = {
  size: string;
  quality: QualityValue;
  n: CountValue;
  mode: GenerationMode;
};

export const defaultGenerationSettings: DefaultGenerationSettings = {
  size: "1024x1024",
  quality: "medium",
  n: 1,
  mode: "default"
};

export function normalizeImageModel(model: string): ImageModel {
  return imageModelOptions.includes(model as ImageModel) ? (model as ImageModel) : imageModelOptions[0];
}

export function normalizeDefaultGenerationSettings(
  input: Partial<DefaultGenerationSettings> | DefaultGenerationSettings,
): DefaultGenerationSettings {
  const nextSize = typeof input.size === "string" && sizeOptions.some((option) => option.value === input.size)
    ? input.size
    : defaultGenerationSettings.size;
  const nextQuality = qualityOptions.some((option) => option.value === input.quality)
    ? (input.quality as QualityValue)
    : defaultGenerationSettings.quality;
  const nextCount = countOptions.includes(input.n as CountValue)
    ? (input.n as CountValue)
    : defaultGenerationSettings.n;
  const nextMode = modeOptions.some((option) => option.value === input.mode)
    ? (input.mode as GenerationMode)
    : defaultGenerationSettings.mode;

  return {
    size: nextSize,
    quality: nextQuality,
    n: nextCount,
    mode: nextMode
  };
}
