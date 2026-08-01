type BrandMarkProps = {
  className?: string;
  large?: boolean;
};

export function BrandMark({ className = "", large = false }: BrandMarkProps) {
  const classes = ["brand-mark", large ? "brand-mark--large" : "", className]
    .filter(Boolean)
    .join(" ");
  const size = large ? 64 : 38;

  return (
    <img
      alt=""
      aria-hidden="true"
      className={classes}
      decoding="async"
      draggable={false}
      height={size}
      src="/icons/principaldesk-192.png"
      width={size}
    />
  );
}
