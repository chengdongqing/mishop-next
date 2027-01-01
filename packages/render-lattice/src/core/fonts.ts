/** Resource lookup data remains platform-neutral; browser loading belongs to adapters. */
export interface FontRequest {
  family: string;
  weight: string | number;
  style: "normal" | "italic";
}
export interface FontSource {
  url: string;
  mime?: string;
  format?: "woff2" | "woff" | "truetype" | "opentype";
  /** Descriptor override for variable fonts or weight ranges. */
  weight?: string | number;
  style?: "normal" | "italic";
}
export interface FontProvider {
  resolve(request: FontRequest): Promise<FontSource | undefined>;
}
