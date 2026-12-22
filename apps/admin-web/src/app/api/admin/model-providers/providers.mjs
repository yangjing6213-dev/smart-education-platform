/* global AbortSignal, TextDecoder */
export const catalogue = {
  deepseek: {
    name: "DeepSeek", capabilities: ["chat"],
    models: [
      { id: "deepseek-v4-pro", purpose: "复杂推理与多步骤分析" },
      { id: "deepseek-flash", purpose: "快速问答与短文摘要" },
    ],
  },
  bailian: {
    name: "阿里云百炼（北京）", capabilities: ["chat", "image"],
    models: [
      { id: "qwen-plus", purpose: "通用问答与文稿整理" },
      { id: "qwen-flash", purpose: "快速分类与信息提取" },
      { id: "qwen3.5-plus", purpose: "长文理解与综合分析" },
    ],
  },
  ark: {
    name: "火山方舟（北京）", capabilities: ["chat", "image"],
    models: [
      { id: "doubao-seed-2-1-lite-260915", purpose: "日常对话与要点归纳" },
      { id: "doubao-seed-2-1-pro-260915", purpose: "复杂问题分析与推理" },
    ],
  },
  zhipu: {
    name: "智谱 GLM", capabilities: ["chat"],
    models: [
      { id: "glm-5.1", purpose: "多步骤分析与任务规划" },
      { id: "glm-4.7-flash", purpose: "轻量问答与文本整理" },
    ],
  },
  tokenhub: {
    name: "腾讯云 TokenHub", capabilities: ["chat"],
    models: [
      { id: "hy4", purpose: "复杂阅读与多步推理" },
      { id: "hy4-flash", purpose: "快速问答与内容提炼" },
      { id: "hy3", purpose: "通用对话与归纳分析" },
    ],
  },
  siliconflow: {
    name: "硅基流动", capabilities: ["chat"],
    models: [
      { id: "Qwen/Qwen3-32B", purpose: "中文问答与推理" },
      { id: "Qwen/Qwen3.8-27B", purpose: "长文档理解与摘要" },
    ],
  },
};

// Only this fixed, server-side mapping may determine the destination of a key.
const chatEndpoints = {
  deepseek: "https://api.deepseek.com/chat/completions",
  zhipu: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
  tokenhub: "https://tokenhub.tencentmaas.com/v1/chat/completions",
  siliconflow: "https://api.siliconflow.cn/v1/chat/completions",
};

export class ProviderError extends Error {
  constructor(status) {
    super("Provider configuration request failed");
    this.status = status;
  }
}

export function known(id) {
  return typeof id === "string" && Object.hasOwn(catalogue, id);
}

export function validate(value) {
  const fields = ["id", "chatModel", "imageModel", "enabled", "revision", "apiKey", "workspaceId"];
  const model = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
  if (
    !value ||
    !known(value.id) ||
    Object.keys(value).some((key) => !fields.includes(key)) ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0 ||
    typeof value.enabled !== "boolean" ||
    typeof value.chatModel !== "string" ||
    value.chatModel.length > 128 ||
    (value.chatModel && !(value.id === "siliconflow" ? value.chatModel.split("/") : [value.chatModel])
      .every(part => model.test(part))) ||
    typeof value.imageModel !== "string" ||
    (value.imageModel && (!model.test(value.imageModel) || !catalogue[value.id].capabilities.includes("image"))) ||
    (value.enabled && !value.chatModel && !value.imageModel) ||
    (value.apiKey !== undefined &&
      (typeof value.apiKey !== "string" || !/^[!-~]{8,512}$/.test(value.apiKey)))
  )
    throw new ProviderError(400);
  const workspace = value.workspaceId ?? "";
  if (
    typeof workspace !== "string" ||
    (workspace &&
      (value.id !== "bailian" || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(workspace))) ||
    (value.id === "bailian" && value.enabled && !workspace)
  )
    throw new ProviderError(400);
}

// Only fixed diagnostic prompts are exposed to administrators. The provider URL
// and credentials never come from a probe request.
export async function probe(config, capability, key, transport) {
  const chat = capability === "chat";
  const model = chat ? config.chatModel : config.imageModel;
  if (!model || !catalogue[config.id].capabilities.includes(capability))
    throw new ProviderError(400);
  const chatPrompt = "请只回复 OK。";
  const imagePrompt = "白色背景上的一个蓝色正方形。";
  let endpoint;
  let body;
  if (config.id === "bailian") {
    const base = "https://" + config.workspaceId + ".cn-beijing.maas.aliyuncs.com";
    endpoint =
      base +
      (chat
        ? "/compatible-mode/v1/chat/completions"
        : "/api/v1/services/aigc/multimodal-generation/generation");
  } else if (config.id === "ark") {
    endpoint =
      "https://ark.cn-beijing.volces.com/api/v3/" +
      (chat ? "chat/completions" : "images/generations");
  } else {
    endpoint = chatEndpoints[config.id];
    if (!endpoint) throw new ProviderError(400);
  }
  if (chat) {
    body = {
      model,
      messages: [{ role: "user", content: chatPrompt }],
      max_tokens: 64,
      stream: false,
    };
    // A reasoning trace can consume the entire budget before the short diagnostic answer.
    if (catalogue[config.id].models.some(item => item.id === model)) {
      if (config.id === "bailian" || config.id === "siliconflow") body.enable_thinking = false;
      else body.thinking = { type: "disabled" };
    }
  } else if (config.id === "bailian")
    body = {
      model,
      input: { messages: [{ role: "user", content: [{ text: imagePrompt }] }] },
      parameters: { n: 1 },
    };
  else body = { model, prompt: imagePrompt, response_format: "url", watermark: true };
  const response = await transport(endpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(chat ? 30000 : 90000),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new ProviderError(502);
  }
  const value = await readSmallJson(response.body, 131072, 502);
  const result = chat
    ? value?.choices?.[0]?.message?.content
    : config.id === "bailian"
      ? value?.output?.choices?.[0]?.message?.content?.[0]?.image
      : value?.data?.[0]?.url;
  if (typeof result !== "string" || !result.trim() || (!chat && !result.startsWith("https://")))
    throw new ProviderError(502);
}

export async function readSmallJson(body, limit, status) {
  if (!body) throw new ProviderError(status);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let length = 0,
    text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new ProviderError(status);
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new ProviderError(status);
  } finally {
    reader.releaseLock();
  }
}
