export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function formatPrompt(messages: ChatMessage[], modelId: string): string {
  const lower = modelId.toLowerCase();

  if (lower.includes("llama-3") || lower.includes("llama3")) {
    let prompt = "<|begin_of_text|>";
    for (const msg of messages) {
      prompt += `<|start_header_id|>${msg.role}<|end_header_id|>\n\n${msg.content}<|eot_id|>\n`;
    }
    prompt += "<|start_header_id|>assistant<|end_header_id|>\n\n";
    return prompt;
  }

  if (
    lower.includes("llama-2") ||
    lower.includes("llama2") ||
    lower.includes("mistral") ||
    lower.includes("mixtral")
  ) {
    let systemContent = "";
    const dialogMsgs = messages.filter((m) => {
      if (m.role === "system") {
        systemContent = m.content;
        return false;
      }
      return true;
    });
    let prompt = "<s>";
    for (let i = 0; i < dialogMsgs.length; i++) {
      const msg = dialogMsgs[i];
      if (msg.role === "user") {
        let text = msg.content;
        if (i === 0 && systemContent) {
          text = `<<SYS>>\n${systemContent}\n<</SYS>>\n\n${text}`;
        }
        prompt += `[INST] ${text} [/INST]`;
      } else if (msg.role === "assistant") {
        prompt += ` ${msg.content}</s><s>`;
      }
    }
    return prompt;
  }

  if (lower.includes("phi-3") || lower.includes("phi3")) {
    let prompt = "";
    for (const msg of messages) {
      if (msg.role === "system") {
        prompt += `<|system|>\n${msg.content}<|end|>\n`;
      } else if (msg.role === "user") {
        prompt += `<|user|>\n${msg.content}<|end|>\n`;
      } else if (msg.role === "assistant") {
        prompt += `<|assistant|>\n${msg.content}<|end|>\n`;
      }
    }
    prompt += "<|assistant|>\n";
    return prompt;
  }

  let prompt = "";
  for (const msg of messages) {
    prompt += `<|im_start|>${msg.role}\n${msg.content}<|im_end|>\n`;
  }
  prompt += "<|im_start|>assistant\n";
  return prompt;
}

export function getStopTokens(modelId: string): string[] {
  const lower = modelId.toLowerCase();
  const base = ["</s>", "<|endoftext|>"];

  if (lower.includes("llama-3") || lower.includes("llama3")) {
    return [...base, "<|eot_id|>", "<|end_of_text|>", "<|start_header_id|>"];
  }
  if (lower.includes("llama") || lower.includes("mistral") || lower.includes("mixtral")) {
    return [...base, "[INST]", "<<SYS>>"];
  }
  if (lower.includes("phi")) {
    return [...base, "<|end|>", "<|user|>", "<|assistant|>", "<|system|>"];
  }
  return [...base, "<|im_end|>", "<|im_start|>"];
}

export function formatSize(bytes: number): string {
  if (!bytes) return "Unknown size";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  }
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export function extractQuant(filename: string): string {
  const match = filename.match(/\.(Q\d+[^.]*|F16|F32|BF16)\./i);
  return match?.[1]?.toUpperCase() ?? "";
}

export function quantLabel(quant: string): string {
  if (!quant) return "";
  const q = quant.toUpperCase();
  if (q === "Q4_K_M") return "Recommended";
  if (q === "Q4_K_S") return "Small";
  if (q === "Q8_0") return "High quality";
  if (q === "Q2_K") return "Very small";
  if (q === "F16") return "Full precision";
  if (q === "Q5_K_M" || q === "Q5_K_S") return "Good quality";
  return "";
}
