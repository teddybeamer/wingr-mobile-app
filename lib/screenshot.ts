import {
  convertedSize,
  isSupportedImage,
  screenshotDataUrl,
} from "./screenshot-data";
import { File } from "expo-file-system";
import { MAX_IMAGE_BYTES } from "../supabase/functions/_shared/conversation";

const CONVERTED_QUALITY = 0.85;

// Any image iOS can open (HEIC, AVIF, TIFF, a very large photo), as a JPEG.
async function convertToJpeg(uri: string) {
  // Loaded only here: a dev build from before this package was added would fail
  // on import.
  const { ImageManipulator, SaveFormat } =
    await import("expo-image-manipulator");
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  const size = convertedSize(image.width, image.height);
  if (size)
    image = await ImageManipulator.manipulate(image).resize(size).renderAsync();
  const { base64, uri: convertedUri } = await image.saveAsync({
    base64: true,
    compress: CONVERTED_QUALITY,
    format: SaveFormat.JPEG,
  });
  try {
    new File(convertedUri).delete();
  } catch {
    // Our own copy in the cache directory; iOS clears it eventually.
  }
  if (!base64) throw new Error("WiNGR could not convert that image.");
  return base64;
}

// PNG, JPEG and WebP under the limit are sent as they are, so text in a chat
// stays sharp. Everything else is converted first.
export async function readScreenshot(uri: string) {
  let stage = "create-file";
  let file: File | null = null;
  let fileExists: boolean | null = null;
  let fileSize: number | null = null;
  try {
    file = new File(uri);
    stage = "validate-file";
    fileExists = file.exists;
    fileSize = file.size;
    if (!fileExists) throw new Error("That image is no longer available.");
    let base64: string | null = null;
    if (fileSize <= MAX_IMAGE_BYTES) {
      stage = "read-base64";
      base64 = await file.base64();
    }
    const converted = base64 === null || !isSupportedImage(base64);
    if (base64 === null || converted) {
      stage = "convert-image";
      base64 = await convertToJpeg(uri);
    }
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      console.info("[Wingr screenshot] local read complete", {
        base64Length: base64.length,
        converted,
        fileSize,
      });
    }
    stage = "identify-image-format";
    return screenshotDataUrl(base64);
  } catch (failure) {
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      console.info("[Wingr screenshot] local read failed", {
        errorName: failure instanceof Error ? failure.name : "unknown",
        fileExists,
        fileSize,
        stage,
      });
    }
    throw failure;
  }
}
