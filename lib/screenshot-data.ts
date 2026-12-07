// The formats the backend accepts, recognised by the original bytes and not by
// the filename or the picker's MIME metadata.
function imageMime(base64: string) {
  return base64.startsWith("iVBORw0KGgo")
    ? "image/png"
    : base64.startsWith("/9j/")
      ? "image/jpeg"
      : base64.startsWith("UklGR") &&
          atob(base64.slice(0, 16)).slice(8, 12) === "WEBP"
        ? "image/webp"
        : null;
}

// Anything else, such as the HEIC photos an iPhone takes, must be converted.
export function isSupportedImage(base64: string) {
  return imageMime(base64) !== null;
}

export function screenshotDataUrl(base64: string) {
  const mime = imageMime(base64);
  if (!mime) throw new Error("Choose a PNG, JPEG, or WebP screenshot.");
  return `data:${mime};base64,${base64}`;
}

export const MAX_CONVERTED_SHORT_SIDE = 1536;

// How to shrink an image that is converted: the shorter side is capped, so a
// camera photo gets small while a long scrolling screenshot keeps its width and
// its text stays readable. Null means the size is kept.
export function convertedSize(width: number, height: number) {
  if (Math.min(width, height) <= MAX_CONVERTED_SHORT_SIDE) return null;
  return width <= height
    ? { width: MAX_CONVERTED_SHORT_SIDE }
    : { height: MAX_CONVERTED_SHORT_SIDE };
}
