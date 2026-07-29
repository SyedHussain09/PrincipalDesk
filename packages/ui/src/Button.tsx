import { Slot } from "@radix-ui/react-slot";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: "primary" | "secondary" | "quiet" | "danger";
  size?: "default" | "compact";
  asChild?: boolean;
};

export function Button({
  children,
  className = "",
  variant = "primary",
  size = "default",
  asChild = false,
  type = "button",
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : "button";
  const buttonType = asChild ? undefined : type;
  return (
    <Component
      className={`button button--${variant} button--${size} ${className}`.trim()}
      type={buttonType}
      {...props}
    >
      {children}
    </Component>
  );
}
