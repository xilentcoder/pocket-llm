import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Directory,
  DownloadTask,
  File as FSFile,
  Paths,
} from "expo-file-system";
import type { DownloadProgress } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { initLlama } from "llama.rn";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  formatPrompt,
  getStopTokens,
} from "@/utils/llamaFormat";

export interface HFGGUFModel {
  id: string;
  downloads: number;
  likes: number;
  tags: string[];
  siblings?: HFFileSibling[];
}

export interface HFFileSibling {
  rfilename: string;
  lfs?: { size: number; sha256: string };
}

export interface GGUFFile {
  modelId: string;
  filename: string;
  downloadUrl: string;
  sizeBytes?: number;
}

export interface SavedModel {
  id: string;
  modelId: string;
  filename: string;
  localPath: string;
  sizeBytes: number;
  savedAt: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  isStreaming?: boolean;
}

interface LLMContextType {
  searchResults: HFGGUFModel[];
  isSearching: boolean;
  searchModels: (q: string) => Promise<void>;
  clearSearch: () => void;

  selectedModel: HFGGUFModel | null;
  modelFiles: GGUFFile[];
  isFetchingFiles: boolean;
  selectModel: (model: HFGGUFModel | null) => void;

  savedModels: SavedModel[];
  downloadingId: string | null;
  downloadProgress: number;
  downloadFile: (file: GGUFFile) => Promise<void>;
  deleteModel: (id: string) => Promise<void>;

  loadedModelId: string | null;
  isLoadingModel: boolean;
  loadModel: (saved: SavedModel) => Promise<void>;
  unloadModel: () => Promise<void>;

  messages: Message[];
  isGenerating: boolean;
  sendMessage: (content: string) => void;
  stopGeneration: () => void;
  clearChat: () => void;
}

const LLMContext = createContext<LLMContextType | null>(null);
const SAVED_MODELS_KEY = "gguf_saved_models_v2";

function getModelsDir(): Directory {
  return new Directory(Paths.document, "gguf_models");
}

export function LLMProvider({ children }: { children: React.ReactNode }) {
  const [searchResults, setSearchResults] = useState<HFGGUFModel[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [selectedModel, setSelectedModel] = useState<HFGGUFModel | null>(null);
  const [modelFiles, setModelFiles] = useState<GGUFFile[]>([]);
  const [isFetchingFiles, setIsFetchingFiles] = useState(false);

  const [savedModels, setSavedModels] = useState<SavedModel[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const [loadedModelId, setLoadedModelId] = useState<string | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const llamaCtxRef = useRef<Awaited<ReturnType<typeof initLlama>> | null>(null);
  const streamingIdRef = useRef<string | null>(null);
  const streamingContentRef = useRef("");
  const messagesRef = useRef<Message[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    AsyncStorage.getItem(SAVED_MODELS_KEY).then((raw) => {
      if (raw) {
        try {
          setSavedModels(JSON.parse(raw));
        } catch {}
      }
    });
    try {
      const dir = getModelsDir();
      if (!dir.exists) dir.create({ intermediates: true });
    } catch {}
  }, []);

  const searchModels = useCallback(async (q: string) => {
    setIsSearching(true);
    try {
      const url = `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&filter=gguf&sort=downloads&direction=-1&limit=25`;
      const res = await fetch(url);
      const data: HFGGUFModel[] = await res.json();
      setSearchResults(data);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    setSearchResults([]);
    setSelectedModel(null);
    setModelFiles([]);
  }, []);

  const selectModel = useCallback(async (model: HFGGUFModel | null) => {
    setSelectedModel(model);
    setModelFiles([]);
    if (!model) return;

    setIsFetchingFiles(true);
    try {
      const res = await fetch(`https://huggingface.co/api/models/${model.id}`);
      const data: HFGGUFModel = await res.json();
      const files: GGUFFile[] = (data.siblings ?? [])
        .filter((s) => s.rfilename.endsWith(".gguf"))
        .map((s) => ({
          modelId: model.id,
          filename: s.rfilename,
          downloadUrl: `https://huggingface.co/${model.id}/resolve/main/${encodeURIComponent(s.rfilename)}`,
          sizeBytes: s.lfs?.size,
        }))
        .sort((a, b) => (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0));
      setModelFiles(files);
    } catch {
      setModelFiles([]);
    } finally {
      setIsFetchingFiles(false);
    }
  }, []);

  const downloadFile = useCallback(async (file: GGUFFile) => {
    const fileId = `${file.modelId}/${file.filename}`;
    setDownloadingId(fileId);
    setDownloadProgress(0);

    let progressSub: { remove: () => void } | null = null;
    try {
      const subDir = new Directory(
        getModelsDir(),
        file.modelId.replace(/\//g, "__")
      );
      if (!subDir.exists) subDir.create({ intermediates: true });

      const destFile = new FSFile(subDir, file.filename);
      if (destFile.exists) destFile.delete();

      const task = new DownloadTask(file.downloadUrl, destFile);

      progressSub = task.addListener(
        "progress",
        (p: DownloadProgress) => {
          if (p.totalBytesExpectedToWrite > 0) {
            setDownloadProgress(
              Math.round((p.totalBytesWritten / p.totalBytesExpectedToWrite) * 100)
            );
          }
        }
      );

      const downloaded = await task.downloadAsync();
      if (!downloaded) throw new Error("Download cancelled or failed");

      const saved: SavedModel = {
        id: fileId,
        modelId: file.modelId,
        filename: file.filename,
        localPath: downloaded.uri,
        sizeBytes: file.sizeBytes ?? 0,
        savedAt: Date.now(),
      };

      setSavedModels((prev) => {
        const updated = [...prev.filter((m) => m.id !== fileId), saved];
        AsyncStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(updated));
        return updated;
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error("[Download error]", e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      progressSub?.remove();
      setDownloadingId(null);
      setDownloadProgress(0);
    }
  }, []);

  const deleteModel = useCallback(
    async (id: string) => {
      const model = savedModels.find((m) => m.id === id);
      if (model) {
        try {
          const f = new FSFile(model.localPath);
          if (f.exists) f.delete();
        } catch {}
        if (loadedModelId === id) {
          await llamaCtxRef.current?.release().catch(() => {});
          llamaCtxRef.current = null;
          setLoadedModelId(null);
        }
      }
      setSavedModels((prev) => {
        const updated = prev.filter((m) => m.id !== id);
        AsyncStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(updated));
        return updated;
      });
    },
    [savedModels, loadedModelId]
  );

  const loadModel = useCallback(
    async (saved: SavedModel) => {
      if (isLoadingModel) return;
      setIsLoadingModel(true);
      try {
        if (llamaCtxRef.current) {
          await llamaCtxRef.current.release().catch(() => {});
          llamaCtxRef.current = null;
          setLoadedModelId(null);
        }
        const ctx = await initLlama({
          model: saved.localPath,
          use_mlock: false,
          n_ctx: 2048,
          n_batch: 512,
          n_threads: 4,
          n_gpu_layers: 0,
        });
        llamaCtxRef.current = ctx;
        setLoadedModelId(saved.id);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {
        console.error("[Load model error]", e);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } finally {
        setIsLoadingModel(false);
      }
    },
    [isLoadingModel]
  );

  const unloadModel = useCallback(async () => {
    await llamaCtxRef.current?.release().catch(() => {});
    llamaCtxRef.current = null;
    setLoadedModelId(null);
  }, []);

  const sendMessage = useCallback(
    (content: string) => {
      if (!llamaCtxRef.current || isGenerating || !loadedModelId) return;

      const userMsg: Message = {
        id: `msg_${Date.now()}`,
        role: "user",
        content,
        timestamp: Date.now(),
      };
      const assistantId = `msg_${Date.now() + 1}`;
      const assistantMsg: Message = {
        id: assistantId,
        role: "assistant",
        content: "",
        timestamp: Date.now() + 1,
        isStreaming: true,
      };

      const history = [...messagesRef.current, userMsg];
      setMessages([...history, assistantMsg]);
      setIsGenerating(true);
      streamingIdRef.current = assistantId;
      streamingContentRef.current = "";

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const modelId =
        savedModels.find((m) => m.id === loadedModelId)?.modelId ?? "";
      const prompt = formatPrompt(
        [
          { role: "system", content: "You are a helpful AI assistant." },
          ...history.map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })),
        ],
        modelId
      );

      llamaCtxRef.current
        .completion(
          {
            prompt,
            n_predict: 512,
            temperature: 0.7,
            top_p: 0.9,
            stop: getStopTokens(modelId),
            seed: -1,
          },
          (data: { token: string }) => {
            if (!streamingIdRef.current) return;
            streamingContentRef.current += data.token;
            const updated = streamingContentRef.current;
            const sid = streamingIdRef.current;
            setMessages((prev) =>
              prev.map((m) => (m.id === sid ? { ...m, content: updated } : m))
            );
          }
        )
        .then(() => {
          const sid = streamingIdRef.current;
          if (sid) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === sid ? { ...m, isStreaming: false } : m
              )
            );
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
        })
        .catch(() => {})
        .finally(() => {
          streamingIdRef.current = null;
          streamingContentRef.current = "";
          setIsGenerating(false);
        });
    },
    [isGenerating, loadedModelId, savedModels]
  );

  const stopGeneration = useCallback(() => {
    if (!isGenerating || !llamaCtxRef.current) return;
    llamaCtxRef.current.stopCompletion().catch(() => {});
    const sid = streamingIdRef.current;
    if (sid) {
      setMessages((prev) =>
        prev.map((m) => (m.id === sid ? { ...m, isStreaming: false } : m))
      );
    }
    streamingIdRef.current = null;
    streamingContentRef.current = "";
    setIsGenerating(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [isGenerating]);

  const clearChat = useCallback(() => {
    setMessages([]);
  }, []);

  const value: LLMContextType = {
    searchResults,
    isSearching,
    searchModels,
    clearSearch,
    selectedModel,
    modelFiles,
    isFetchingFiles,
    selectModel,
    savedModels,
    downloadingId,
    downloadProgress,
    downloadFile,
    deleteModel,
    loadedModelId,
    isLoadingModel,
    loadModel,
    unloadModel,
    messages,
    isGenerating,
    sendMessage,
    stopGeneration,
    clearChat,
  };

  return <LLMContext.Provider value={value}>{children}</LLMContext.Provider>;
}

export function useLLM() {
  const ctx = useContext(LLMContext);
  if (!ctx) throw new Error("useLLM must be used within LLMProvider");
  return ctx;
}
