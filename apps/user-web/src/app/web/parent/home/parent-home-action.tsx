import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import styles from "./parent-home.module.css";

type ParentHomeActionProps = Omit<ComponentPropsWithoutRef<"button">, "className"> & {
  icon: LucideIcon;
  pending?: boolean;
  variant?: "primary" | "secondary";
};

export function ParentHomeAction({
  children,
  disabled,
  icon,
  pending = false,
  type = "button",
  variant = "primary",
  ...props
}: ParentHomeActionProps) {
  const Icon = pending ? LoaderCircle : icon;
  const buttonStyle = variant === "primary" ? sharedStyles.primaryButton : sharedStyles.secondaryButton;

  return (
    <button
      {...props}
      className={`${buttonStyle} ${styles.actionButton} ${styles.homeAction}`}
      data-variant={variant}
      disabled={disabled || pending}
      type={type}
    >
      <Icon aria-hidden="true" className={pending ? styles.pendingIcon : undefined} focusable="false" size={17} />
      {children}
    </button>
  );
}
