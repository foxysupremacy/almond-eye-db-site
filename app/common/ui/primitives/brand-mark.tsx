export function BrandMark({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const sizeClass = size === "sm" ? "h-7 w-7" : "h-8 w-8 lg:h-9 lg:w-9";
  return (
    <img
      src="/assets/icon.png"
      alt=""
      width={36}
      height={36}
      className={`${sizeClass} shrink-0 rounded-lg object-contain ${className}`}
    />
  );
}
