import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("pd-shimmer rounded-2xl bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
