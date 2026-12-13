
import * as React from "react"
import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

const ROOT = "pd-switch peer group/switch relative inline-flex shrink-0 items-center rounded-2xl border-2 transition-all outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-5 data-[size=default]:w-8 data-[size=sm]:h-4 data-[size=sm]:w-6 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary group-has-[:focus-visible]/field-label:data-checked:border-primary data-unchecked:border-transparent data-unchecked:bg-input/90 group-has-[:focus-visible]/field-label:data-unchecked:border-transparent data-disabled:cursor-not-allowed data-disabled:opacity-50"
const THUMB = "pd-switch-thumb pointer-events-none block rounded-2xl bg-background shadow-sm ring-0 not-dark:bg-clip-padding group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 dark:data-checked:bg-primary-foreground dark:data-unchecked:bg-foreground"

function Switch({
  className,
  size = "default",
  onCheckedChange,
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  // The thumb's overshoot (transitions.dev Toggle) plays only after a real
  // change, never when the switch first appears.
  const [init, setInit] = React.useState(false)
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      data-init={init ? "" : undefined}
      onCheckedChange={(v, e) => { setInit(true); onCheckedChange?.(v, e) }}
      className={cn(
        ROOT,
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={THUMB}
      />
    </SwitchPrimitive.Root>
  )
}

// The same picture of a switch, for rows that are themselves the control
// (a menuitemcheckbox): nothing inside it to focus or announce twice.
function SwitchLook({ checked, size = "default", className }: { checked: boolean; size?: "sm" | "default"; className?: string }) {
  const state = checked ? { "data-checked": "" } : { "data-unchecked": "" }
  return (
    <span aria-hidden data-slot="switch" data-size={size} {...state} className={cn(ROOT, "pointer-events-none", className)}>
      <span data-slot="switch-thumb" {...state} className={THUMB} />
    </span>
  )
}

export { Switch, SwitchLook }
