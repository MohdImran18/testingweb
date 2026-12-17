/**
 * Read a browser `File` as a data URL.
 *
 * `FileReader.result` is `string | ArrayBuffer | null`; reading it as a data URL
 * only ever produces a string, so this narrows explicitly instead of coercing
 * an `ArrayBuffer` with `String()`.
 */
export function readFileAsDataUrl(file: File, failureMessage: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error(failureMessage));
    };
    reader.onerror = () => reject(new Error(failureMessage));
    reader.readAsDataURL(file);
  });
}
