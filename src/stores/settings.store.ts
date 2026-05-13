import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  defaultGenerationSettings,
  imageModelOptions,
  normalizeDefaultGenerationSettings,
  normalizeImageModel,
  type DefaultGenerationSettings,
  type ImageModel
} from "@/lib/generation-options";

type SettingsState = {
  apiBaseUrl: string;
  apiKey: string;
  model: ImageModel;
  defaultGeneration: DefaultGenerationSettings;
  setApiBaseUrl: (apiBaseUrl: string) => void;
  setApiKey: (apiKey: string) => void;
  setModel: (model: string) => void;
  setDefaultGeneration: (next: Partial<DefaultGenerationSettings>) => void;
  resetDefaultGeneration: () => void;
  resetAllSettings: () => void;
  hasValidConfig: () => boolean;
};

export const defaultApiBaseUrl = "https://api.tutujin.app/v1";
const settingsStorageKey = "ai-image-settings";
const legacySettingsStorageKey = "tutujin-settings";

function migrateSettingsStorageKey() {
  if (typeof window === "undefined") {
    return;
  }

  const nextValue = window.localStorage.getItem(settingsStorageKey);

  if (nextValue !== null) {
    return;
  }

  const legacyValue = window.localStorage.getItem(legacySettingsStorageKey);

  if (legacyValue !== null) {
    window.localStorage.setItem(settingsStorageKey, legacyValue);
  }
}

migrateSettingsStorageKey();

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      apiBaseUrl: defaultApiBaseUrl,
      apiKey: "",
      model: imageModelOptions[0],
      defaultGeneration: defaultGenerationSettings,
      setApiBaseUrl: (apiBaseUrl) => set({ apiBaseUrl }),
      setApiKey: (apiKey) => set({ apiKey }),
      setModel: (model) => set({ model: normalizeImageModel(model) }),
      setDefaultGeneration: (next) =>
        set((state) => ({
          defaultGeneration: normalizeDefaultGenerationSettings({
            ...state.defaultGeneration,
            ...next
          })
        })),
      resetDefaultGeneration: () => set({ defaultGeneration: defaultGenerationSettings }),
      resetAllSettings: () =>
        set({
          apiBaseUrl: defaultApiBaseUrl,
          apiKey: "",
          model: imageModelOptions[0],
          defaultGeneration: defaultGenerationSettings
        }),
      hasValidConfig: () => {
        const { apiBaseUrl, apiKey, model } = get();
        return Boolean(apiBaseUrl.trim() && apiKey.trim() && model.trim());
      }
    }),
    {
      name: settingsStorageKey,
      storage: createJSONStorage(() => window.localStorage),
      merge: (persistedState, currentState) => {
        const typedState = persistedState as Partial<SettingsState> | undefined;

        return {
          ...currentState,
          apiBaseUrl:
            typeof typedState?.apiBaseUrl === "string" ? typedState.apiBaseUrl : currentState.apiBaseUrl,
          apiKey: typeof typedState?.apiKey === "string" ? typedState.apiKey : currentState.apiKey,
          model: normalizeImageModel(typedState?.model ?? currentState.model),
          defaultGeneration: normalizeDefaultGenerationSettings(
            typedState?.defaultGeneration ?? currentState.defaultGeneration
          )
        };
      }
    },
  ),
);
