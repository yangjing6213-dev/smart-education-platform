import console from "node:console";
// Offline provider onboarding. Print the synthetic exercise with --request, or
// pipe the model's JSON content to --check. Neither command sends a request.
import { Buffer } from "node:buffer";
import process from "node:process";
import { pathToFileURL } from "node:url";

const hints = [
  { id: "columns", text: "请先把两个加数按数位对齐，从哪一列开始算？" },
  { id: "carry", text: "观察两个加数的个位，相加时需要向十位进一吗？" },
];
const maxBytes = 4096;

export function makeProbe(...args) {
  if (args.length) throw new Error("只接受内置合成练习。");
  return {
    question: "238 + 165 = ？",
    level: 0,
    instruction:
      '请选择适合首次尝试后的引导。只返回一个 JSON 对象，格式为 {"hintId":"选中的编号"}。',
    allowedHints: hints.map((hint) => ({ ...hint })),
  };
}

export function checkReply(content) {
  if (typeof content !== "string" || Buffer.byteLength(content) > maxBytes) {
    throw new Error("响应超长或格式不符。");
  }
  const reply = JSON.parse(content);
  if (!reply || typeof reply !== "object" || Object.keys(reply).length !== 1) {
    throw new Error("响应必须只包含 hintId。");
  }
  const hint = hints.find(({ id }) => id === reply.hintId);
  if (!hint) throw new Error("响应中的提示编号不在允许范围内。");
  return hint.text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, ...args] = process.argv.slice(2);
    if (command === "--request" && !args.length) {
      console.log(JSON.stringify(makeProbe(), null, 2));
    } else if (command === "--check" && !args.length) {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of process.stdin) {
        bytes += chunk.length;
        if (bytes > maxBytes) throw new Error("响应超长。");
        chunks.push(chunk);
      }
      console.log(checkReply(Buffer.concat(chunks).toString("utf8")));
    } else {
      throw new Error("参数无效。");
    }
  } catch {
    console.error("未通过。使用 --request 生成合成练习，或使用 --check 从标准输入核对提示编号。");
    process.exitCode = 1;
  }
}
