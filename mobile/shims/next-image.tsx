import { forwardRef, type ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string | { src: string }; fill?: boolean; priority?: boolean; sizes?: string };

const Image = forwardRef<HTMLImageElement, Props>(function Image({ src, alt = "", fill, priority, style, ...props }, ref) {
  return <img {...props} ref={ref} src={typeof src === "string" ? src : src.src} alt={alt} loading={priority ? "eager" : props.loading} style={fill ? { ...style, position: "absolute", inset: 0, width: "100%", height: "100%" } : style} />;
});

export default Image;