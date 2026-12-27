import "react";

declare module "react" {
  interface SVGAttributes<T> {
    transformOrigin?: string;
  }
}
