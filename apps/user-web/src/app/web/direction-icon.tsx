import { Triangle } from "lucide-react";

export function DirectionIcon({ direction = "right" }: Readonly<{ direction?: "left" | "right" | "down" }>) {
  return (
    <Triangle
      aria-hidden="true"
      className="tongxin-direction"
      data-direction={direction}
      fill="currentColor"
      focusable="false"
      size={12}
    />
  );
}
