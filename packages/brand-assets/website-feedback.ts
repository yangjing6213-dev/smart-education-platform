export class WebsiteFeedbackError extends Error {
  constructor(message: string) { super(message); this.name = "WebsiteFeedbackError"; }
}
// Only messages authored by this UI may reach the page. Native fetch/JSON errors
// can contain implementation details and are always replaced with local copy.
export function websiteFeedbackMessage(error: unknown): string {
  if (error instanceof WebsiteFeedbackError) return error.message;
  if (error instanceof TypeError) return "网络连接暂不可用，请恢复后刷新重试。";
  return "资料暂不可用，请稍后刷新核对。";
}
