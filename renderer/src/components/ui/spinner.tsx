import { KeySpinner } from "../../GreekKey"

// Pandora's spinner is the P's square spiral drawing itself (see GreekKey.tsx).
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return <KeySpinner className={className} {...props} />
}

export { Spinner }
