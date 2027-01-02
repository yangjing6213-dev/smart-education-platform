import { trailClient, type TrailCall } from "../../../../packages/contracts/src/growth-trail-client.ts";

import type { TrailKind } from "../../../../packages/contracts/src/growth-trail.ts";

const actions = ["feed", "detail", "publish", "remove", "report", "upload", "discard"];
const noReactions = { liked: false, likeCount: 0, commentCount: 0 };

// The website shares the board and API. Keep discussion data out of Mini page state.
export function publicationClient(
  post: Parameters<typeof trailClient>[0],
  kind: TrailKind = "trail",
): TrailCall {
  const call = trailClient(post, kind);
  return async (action, body) => {
    if (
      (action === "review" ? kind !== "homework" : !actions.includes(action)) ||
      "commentId" in body ||
      "inbox" in body ||
      (action === "detail" && "offset" in body && body.offset)
    )
      throw new Error("小程序不支持此操作。");
    const data = await call(action, body);
    if ("comments" in data)
      return { ...data, ...noReactions, comments: [], moreComments: false };
    if ("records" in data)
      return { ...data, records: data.records.map((row) => ({ ...row, ...noReactions })) };
    return data;
  };
}
