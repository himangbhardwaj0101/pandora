import { cn } from "cn"
import { os } from "@/os"

function Kbd({ className, children, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-md bg-muted px-2 font-sans text-xs font-medium text-muted-foreground select-none in-data-[slot=input-group]:bg-input in-data-[slot=tooltip-content]:h-[18px] in-data-[slot=tooltip-content]:min-w-[18px] in-data-[slot=tooltip-content]:rounded-[5px] in-data-[slot=tooltip-content]:px-[6px] in-data-[slot=tooltip-content]:bg-foreground/10 in-data-[slot=tooltip-content]:text-[11px] [&_svg:not([class*='size-'])]:size-3",
        className
      )}
      {...props}
    >
      {typeof children === "string" ? os(children) : children}
    </kbd>
  )
}

function KbdGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  )
}

export { Kbd, KbdGroup }
