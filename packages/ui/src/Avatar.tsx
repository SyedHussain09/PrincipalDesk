type AvatarProps = {
  name: string;
  size?: "small" | "medium";
};

export function Avatar({ name, size = "medium" }: AvatarProps) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join("");

  return (
    <span aria-hidden="true" className={`avatar avatar--${size}`}>
      {initials}
    </span>
  );
}
