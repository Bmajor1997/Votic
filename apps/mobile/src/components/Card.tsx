import { PropsWithChildren } from "react";
import { AppCard } from "./AppCard";

/** The standard card. Kept as a short name for existing screens; see AppCard. */
export function Card({ children }: PropsWithChildren) {
  return <AppCard>{children}</AppCard>;
}
