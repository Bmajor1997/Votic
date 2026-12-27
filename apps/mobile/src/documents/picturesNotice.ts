import { Alert } from "react-native";

/** Tells the person that a PDF was read from its text alone, when some of its pages have pictures. */
export function show_pictures_notice(pages: number) {
  if (pages < 1) return;
  Alert.alert(
    "Pictures weren't read",
    `Votic read the text in this PDF. ${pages === 1 ? "1 page has" : `${pages} pages have`} pictures, and any words inside them aren't included. To add one, scan that page with your camera.`,
  );
}
