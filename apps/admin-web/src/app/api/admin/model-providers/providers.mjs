/* global AbortSignal, TextDecoder */
export const catalogue = {
  deepseek: { name: "DeepSeek", capabilities: ["chat"] },
  bailian: { name: "阿里云百炼（北京）", capabilities: ["chat", "image"] },
  ark: { name: "火山方舟（北京）", capabilities: ["chat", "image"] },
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
    ![value.chatModel, value.imageModel].every(
      (v) => typeof v === "string" && (v === "" || model.test(v)),
    ) ||
    (value.id === "deepseek" && value.imageModel) ||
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
    endpoint = "https://api.deepseek.com/chat/completions";
  }
  if (chat)
    body = {
      model,
      messages: [{ role: "user", content: chatPrompt }],
      max_tokens: 64,
      stream: false,
    };
  else if (config.id === "bailian")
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
