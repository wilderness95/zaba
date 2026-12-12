import * as ImagePicker from 'expo-image-picker';

export class ImagePermissionError extends Error {}

/** Lets the user take a photo or choose one. Returns its URI, or null when cancelled. */
export async function pickImage(camera: boolean): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new ImagePermissionError('A fotózáshoz engedélyezd a kamerát.');
  }
  const res = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return res.canceled ? null : (res.assets[0]?.uri ?? null);
}
