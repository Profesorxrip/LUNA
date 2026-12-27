import React from "react";
import { SCREEN_SCALE, s } from "../utils/screenScale";

/** Bir ikon bilesenini, "size" degeri ekran olcegiyle carpilan haliyle sarar.
 * Olcek 1 ise (normal telefon) bilesen oldugu gibi doner. */
export function scaledIcon<C extends React.ComponentType<any>>(Component: C, defaultSize = 24): C {
  if (SCREEN_SCALE === 1) return Component;
  const Scaled = React.forwardRef<unknown, any>((props, ref) => {
    const size = typeof props.size === "number" ? props.size : props.size === undefined ? defaultSize : undefined;
    return React.createElement(Component as any, size === undefined ? { ...props, ref } : { ...props, size: s(size), ref });
  });
  Scaled.displayName = (Component as any).displayName || (Component as any).name || "ScaledIcon";
  return Scaled as unknown as C;
}
