export default function Logo({ withText = true }: { withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <img src="/logo.svg" alt="" className="size-7" />
      {withText && <span className="text-[16px] font-bold tracking-tight text-foreground">openReach</span>}
    </span>
  );
}
