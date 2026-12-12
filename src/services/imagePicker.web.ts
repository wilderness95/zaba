export class ImagePermissionError extends Error {}

/**
 * Web file picker. Own implementation instead of expo-image-picker's, which can throw
 * "removeChild … not a child" when the browser fires both `change` and `cancel`.
 * Resolves exactly once; `camera` asks mobile browsers to open the camera.
 */
export function pickImage(camera: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    let settled = false;
    const finish = (uri: string | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(uri);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      finish(file ? URL.createObjectURL(file) : null);
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}
