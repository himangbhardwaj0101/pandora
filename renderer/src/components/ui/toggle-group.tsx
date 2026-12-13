
import * as React from "react"
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { type VariantProps } from "class-variance-authority"
import { cn } from "cn"

import { toggleVariants } from "@/components/ui/toggle"

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
  }
>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  pill,
  children,
  ...props
}: ToggleGroupPrimitive.Props &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
    /** Classes for a pill that slides under the pressed item (transitions.dev
     *  sliding tabs, 250 ms). Leave out for the plain per-item background. */
    pill?: string
  }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const root = ref.current, p = pillRef.current
    if (pill === undefined || !root || !p) return
    let first = true
    const place = () => {
      const on = root.querySelector<HTMLElement>(':scope > [aria-pressed="true"]')
      if (!on) { p.style.opacity = "0"; return }
      if (first) p.setAttribute("data-first", "")
      p.style.opacity = "1"
      p.style.width = on.offsetWidth + "px"
      p.style.height = on.offsetHeight + "px"
      p.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`
      if (first) { first = false; requestAnimationFrame(() => p.removeAttribute("data-first")) }
    }
    place()
    const mo = new MutationObserver(place)
    mo.observe(root, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] })
    const ro = new ResizeObserver(() => { p.setAttribute("data-first", ""); place(); requestAnimationFrame(() => p.removeAttribute("data-first")) })
    ro.observe(root)
    return () => { mo.disconnect(); ro.disconnect() }
  }, [pill])
  return (
    <ToggleGroupPrimitive
      ref={ref}
      data-pill={pill === undefined ? undefined : ""}
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group relative flex w-fit flex-row items-center gap-[--spacing(var(--gap))] data-[spacing=0]:data-[variant=outline]:rounded-2xl data-vertical:flex-col data-vertical:items-stretch",
        className
      )}
      {...props}
    >
      {pill !== undefined && <span ref={pillRef} aria-hidden className={cn("pd-tabs-pill", pill)} />}
      <ToggleGroupContext.Provider
        value={{ variant, size, spacing, orientation }}
      >
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-2 group-data-[spacing=0]/toggle-group:shadow-none focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-1.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-1.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-2xl group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-2xl group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-2xl group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-2xl data-[state=on]:bg-muted group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        className
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  )
}

export { ToggleGroup, ToggleGroupItem }
