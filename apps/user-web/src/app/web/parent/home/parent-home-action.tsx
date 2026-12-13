import { LoaderCircle } from "lucide-react";
import { TongxinIcon, type TongxinIconName } from "../../tongxin-icon";
import type { ComponentPropsWithoutRef } from "react";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import styles from "./parent-home.module.css";

type ParentHomeActionProps = Omit<ComponentPropsWithoutRef<"button">, "className"> & {
  icon?: TongxinIconName;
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
  const buttonStyle = variant === "primary" ? sharedStyles.primaryButton : sharedStyles.secondaryButton;

  return (
    <button
      {...props}
      className={`${buttonStyle} ${styles.actionButton} ${styles.homeAction}`}
      data-variant={variant}
      disabled={disabled || pending}
      type={type}
    >
      {pending ? <LoaderCircle aria-hidden="true" className={styles.pendingIcon} focusable="false" size={17} />
        : icon && <TongxinIcon name={icon} size={17} />}
      {children}
    </button>
  );
}
