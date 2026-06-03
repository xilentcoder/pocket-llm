import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform, View } from "react-native";
import WebView from "react-native-webview";

export interface HFModelResult {
  id: string;
  modelId?: string;
  downloads: number;
  likes: number;
  tags: string[];
  pipeline_tag?: string;
  cardData?: { language?: string[] };
}

export interface SavedModel {
  id: string;
  name: string;
  sizeLabel: string;
  savedAt: number;
  isChatModel: boolean;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  isStreaming?: boolean;
}

interface LLMContextType {
  savedModels: SavedModel[];
  loadedModelId: string | null;
  isLoadingModel: boolean;
  loadProgress: number;
  loadProgressFile: string;
  saveModel: (model: SavedModel) => Promise<void>;
  removeModel: (id: string) => Promise<void>;
  loadModel: (modelId: string) => void;
  unloadModel: () => void;

  searchResults: HFModelResult[];
  isSearching: boolean;
  searchModels: (q: string) => Promise<void>;
  clearSearch: () => void;

  messages: Message[];
  isGenerating: boolean;
  isWebViewReady: boolean;
  sendMessage: (content: string) => void;
  stopGeneration: () => void;
  clearChat: () => void;
}

const LLMContext = createContext<LLMContextType | null>(null);

const SAVED_MODELS_KEY = "llm_saved_models";

const INFERENCE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
</head>
<body>
<script>
  window.onerror = function(msg, src, line) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'JS_ERROR', error: msg + ' (line ' + line + ')'
      }));
    }
  };
<\/script>
<script>
  var pipe = null;
  var loadedModelId = null;
  window.stopRequested = false;

  function post(data) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    }
  }

  async function processMsg(msg) {
    var type = msg.type;
    var payload = msg.payload || {};
    var requestId = msg.requestId;

    if (type === 'LOAD_MODEL') {
      var modelId = payload.modelId;
      try {
        if (loadedModelId === modelId && pipe) {
          post({ type: 'MODEL_LOADED', requestId: requestId, modelId: modelId });
          return;
        }
        pipe = null;
        loadedModelId = null;
        var mod = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0');
        var pipelineFn = mod.pipeline;
        var TextStreamer = mod.TextStreamer;
        window._TextStreamer = TextStreamer;
        pipe = await pipelineFn('text-generation', modelId, {
          dtype: 'q4',
          progress_callback: function(p) {
            post({ type: 'DOWNLOAD_PROGRESS', requestId: requestId,
              progress: Math.round(p.progress || 0),
              status: p.status, file: p.file || '' });
          }
        });
        loadedModelId = modelId;
        post({ type: 'MODEL_LOADED', requestId: requestId, modelId: modelId });
      } catch(e) {
        post({ type: 'MODEL_ERROR', requestId: requestId, error: String(e && e.message ? e.message : e) });
      }
    }

    if (type === 'GENERATE') {
      if (!pipe) {
        post({ type: 'GENERATE_ERROR', requestId: requestId, error: 'No model loaded' });
        return;
      }
      window.stopRequested = false;
      try {
        var TextStreamer = window._TextStreamer;
        var streamer = new TextStreamer(pipe.tokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: function(text) {
            if (window.stopRequested) {
              throw new Error('__USER_STOPPED__');
            }
            post({ type: 'GENERATE_TOKEN', requestId: requestId, token: text });
          }
        });
        var input = payload.messages || payload.prompt;
        await pipe(input, {
          max_new_tokens: payload.maxNewTokens || 512,
          do_sample: true,
          temperature: 0.7,
          repetition_penalty: 1.1,
          streamer: streamer
        });
        post({ type: 'GENERATE_DONE', requestId: requestId });
      } catch(e) {
        var errMsg = String(e && e.message ? e.message : e);
        if (errMsg.indexOf('__USER_STOPPED__') !== -1) {
          post({ type: 'GENERATE_STOPPED', requestId: requestId });
        } else {
          post({ type: 'GENERATE_ERROR', requestId: requestId, error: errMsg });
        }
      }
    }

    if (type === 'STOP') {
      window.stopRequested = true;
      post({ type: 'STOP_ACK', requestId: requestId });
    }

    if (type === 'UNLOAD') {
      pipe = null;
      loadedModelId = null;
      window.stopRequested = false;
      post({ type: 'UNLOADED', requestId: requestId });
    }
  }

  window.handleRNMessage = function(dataStr) {
    try {
      var msg = JSON.parse(dataStr);
      processMsg(msg);
    } catch(e) {}
  };

  post({ type: 'WEBVIEW_READY' });
<\/script>
</body>
</html>
`;

let requestCounter = 0;
function nextRequestId() {
  requestCounter += 1;
  return `req_${requestCounter}_${Date.now()}`;
}

export function LLMProvider({ children }: { children: React.ReactNode }) {
  const webviewRef = useRef<WebView>(null);
  const [isWebViewReady, setIsWebViewReady] = useState(false);

  const [savedModels, setSavedModels] = useState<SavedModel[]>([]);
  const [loadedModelId, setLoadedModelId] = useState<string | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadProgressFile, setLoadProgressFile] = useState("");

  const [searchResults, setSearchResults] = useState<HFModelResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const streamingIdRef = useRef<string | null>(null);
  const streamingContentRef = useRef("");
  const currentLoadRequestId = useRef<string | null>(null);
  const currentGenRequestId = useRef<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(SAVED_MODELS_KEY).then((raw) => {
      if (raw) {
        try {
          setSavedModels(JSON.parse(raw));
        } catch {}
      }
    });
  }, []);

  const persistModels = useCallback(async (models: SavedModel[]) => {
    await AsyncStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(models));
    setSavedModels(models);
  }, []);

  const saveModel = useCallback(
    async (model: SavedModel) => {
      setSavedModels((prev) => {
        const exists = prev.find((m) => m.id === model.id);
        const updated = exists
          ? prev.map((m) => (m.id === model.id ? model : m))
          : [...prev, model];
        AsyncStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(updated));
        return updated;
      });
    },
    []
  );

  const removeModel = useCallback(
    async (id: string) => {
      setSavedModels((prev) => {
        const updated = prev.filter((m) => m.id !== id);
        AsyncStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(updated));
        return updated;
      });
      if (loadedModelId === id) {
        sendToWebView({ type: "UNLOAD", requestId: nextRequestId() });
        setLoadedModelId(null);
      }
    },
    [loadedModelId]
  );

  const sendToWebView = useCallback((message: object) => {
    if (!webviewRef.current) return;
    const js = `
      if (typeof window.handleRNMessage === 'function') {
        window.handleRNMessage(${JSON.stringify(JSON.stringify(message))});
      }
      true;
    `;
    webviewRef.current.injectJavaScript(js);
  }, []);

  const loadModel = useCallback(
    (modelId: string) => {
      const reqId = nextRequestId();
      currentLoadRequestId.current = reqId;
      setIsLoadingModel(true);
      setLoadProgress(0);
      setLoadProgressFile("Initializing…");
      sendToWebView({ type: "LOAD_MODEL", requestId: reqId, payload: { modelId } });
    },
    [sendToWebView]
  );

  const unloadModel = useCallback(() => {
    sendToWebView({ type: "UNLOAD", requestId: nextRequestId() });
    setLoadedModelId(null);
  }, [sendToWebView]);

  const searchModels = useCallback(async (q: string) => {
    setIsSearching(true);
    try {
      const url = `https://huggingface.co/api/models?library=transformers.js&pipeline_tag=text-generation&search=${encodeURIComponent(q)}&sort=downloads&direction=-1&limit=20`;
      const res = await fetch(url);
      const data: HFModelResult[] = await res.json();
      setSearchResults(data);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    setSearchResults([]);
  }, []);

  const sendMessage = useCallback(
    (content: string) => {
      if (!loadedModelId || isGenerating) return;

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

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setIsGenerating(true);
      streamingIdRef.current = assistantId;
      streamingContentRef.current = "";

      const reqId = nextRequestId();
      currentGenRequestId.current = reqId;

      setMessages((prev) => {
        const allMsgs = [...prev];
        const chatMessages = allMsgs
          .filter((m) => !m.isStreaming || m.id === assistantId)
          .map((m) => ({ role: m.role, content: m.content }))
          .filter((m) => m.role === "user" || m.role === "assistant");

        const conversationMsgs = [
          { role: "system", content: "You are a helpful AI assistant." },
          ...chatMessages.filter((m) => m.content.length > 0),
        ];

        sendToWebView({
          type: "GENERATE",
          requestId: reqId,
          payload: {
            messages: conversationMsgs,
            prompt: content,
            maxNewTokens: 512,
          },
        });
        return prev;
      });

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
    [loadedModelId, isGenerating, sendToWebView]
  );

  const stopGeneration = useCallback(() => {
    if (!isGenerating) return;
    // Set the flag directly in WebView global scope — faster than going through handleRNMessage
    webviewRef.current?.injectJavaScript("window.stopRequested = true; true;");
    // Immediately finalize state on the RN side so the UI responds instantly
    const sid = streamingIdRef.current;
    if (sid) {
      setMessages((prev) =>
        prev.map((m) => (m.id === sid ? { ...m, isStreaming: false } : m))
      );
    }
    streamingIdRef.current = null;
    streamingContentRef.current = "";
    setIsGenerating(false);
  }, [isGenerating]);

  const clearChat = useCallback(() => {
    setMessages([]);
    streamingIdRef.current = null;
    streamingContentRef.current = "";
  }, []);

  const handleWebViewMessage = useCallback(
    (event: { nativeEvent: { data: string } }) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }

      const type = msg.type as string;
      const requestId = msg.requestId as string | undefined;

      if (type === "WEBVIEW_READY") {
        setIsWebViewReady(true);
        return;
      }

      if (type === "JS_ERROR") {
        console.warn("[WebView JS Error]", msg.error);
        return;
      }

      if (type === "DOWNLOAD_PROGRESS") {
        if (requestId === currentLoadRequestId.current) {
          const progress = msg.progress as number;
          const file = (msg.file as string) || "";
          if (progress != null) setLoadProgress(progress);
          if (file) setLoadProgressFile(file.split("/").pop() ?? file);
        }
        return;
      }

      if (type === "MODEL_LOADED") {
        if (requestId === currentLoadRequestId.current) {
          const modelId = msg.modelId as string;
          setLoadedModelId(modelId);
          setIsLoadingModel(false);
          setLoadProgress(100);
          setLoadProgressFile("");
          saveModel({
            id: modelId,
            name: modelId.split("/").pop() ?? modelId,
            sizeLabel: "Downloaded",
            savedAt: Date.now(),
            isChatModel: modelId.toLowerCase().includes("instruct"),
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        return;
      }

      if (type === "MODEL_ERROR") {
        if (requestId === currentLoadRequestId.current) {
          setIsLoadingModel(false);
          setLoadProgress(0);
          setLoadProgressFile("");
          console.error("[Model Error]", msg.error);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        return;
      }

      if (type === "GENERATE_TOKEN") {
        if (requestId === currentGenRequestId.current && streamingIdRef.current) {
          const token = msg.token as string;
          streamingContentRef.current += token;
          const content = streamingContentRef.current;
          const sid = streamingIdRef.current;
          setMessages((prev) =>
            prev.map((m) => (m.id === sid ? { ...m, content } : m))
          );
        }
        return;
      }

      if (type === "GENERATE_DONE") {
        if (requestId === currentGenRequestId.current) {
          const sid = streamingIdRef.current;
          if (sid) {
            setMessages((prev) =>
              prev.map((m) => (m.id === sid ? { ...m, isStreaming: false } : m))
            );
          }
          streamingIdRef.current = null;
          streamingContentRef.current = "";
          setIsGenerating(false);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        return;
      }

      if (type === "GENERATE_STOPPED") {
        if (requestId === currentGenRequestId.current) {
          const sid = streamingIdRef.current;
          if (sid) {
            setMessages((prev) =>
              prev.map((m) => (m.id === sid ? { ...m, isStreaming: false } : m))
            );
          }
          streamingIdRef.current = null;
          streamingContentRef.current = "";
          setIsGenerating(false);
        }
        return;
      }

      if (type === "GENERATE_ERROR") {
        if (requestId === currentGenRequestId.current) {
          const sid = streamingIdRef.current;
          if (sid) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === sid
                  ? { ...m, content: "Error generating response.", isStreaming: false }
                  : m
              )
            );
          }
          streamingIdRef.current = null;
          streamingContentRef.current = "";
          setIsGenerating(false);
        }
        return;
      }
    },
    [saveModel]
  );

  const value: LLMContextType = {
    savedModels,
    loadedModelId,
    isLoadingModel,
    loadProgress,
    loadProgressFile,
    saveModel,
    removeModel,
    loadModel,
    unloadModel,
    searchResults,
    isSearching,
    searchModels,
    clearSearch,
    messages,
    isGenerating,
    isWebViewReady,
    sendMessage,
    stopGeneration,
    clearChat,
  };

  return (
    <LLMContext.Provider value={value}>
      {children}
      <View
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          top: -9999,
          left: -9999,
          opacity: 0,
          overflow: "hidden",
        }}
        pointerEvents="none"
      >
        <WebView
          ref={webviewRef}
          source={{ html: INFERENCE_HTML, baseUrl: "https://huggingface.co" }}
          onMessage={handleWebViewMessage}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          cacheEnabled={true}
          originWhitelist={["*"]}
          style={{ height: 1, width: 1 }}
          scrollEnabled={false}
          {...(Platform.OS === "android" ? { mixedContentMode: "compatibility" } : {})}
        />
      </View>
    </LLMContext.Provider>
  );
}

export function useLLM() {
  const ctx = useContext(LLMContext);
  if (!ctx) throw new Error("useLLM must be used within LLMProvider");
  return ctx;
}
