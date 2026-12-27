import React from "react";
import RawSvg, { type SvgProps } from "react-native-svg";
import { SCREEN_SCALE, s } from "../utils/screenScale";

export * from "react-native-svg";

/** Ozel cizimli ikonlar icin <Svg>: sayi olarak verilen genislik/yukseklik
 * ekran olcegiyle carpilir (bkz. utils/screenScale.ts). */
const ScaledSvg = React.forwardRef<any, SvgProps>((props, ref) => {
  if (SCREEN_SCALE === 1) return <RawSvg {...props} ref={ref} />;
  const { width, height } = props;
  return (
    <RawSvg
      {...props}
      ref={ref}
      width={typeof width === "number" ? s(width) : width}
      height={typeof height === "number" ? s(height) : height}
    />
  );
});
ScaledSvg.displayName = "Svg";
export default ScaledSvg;
