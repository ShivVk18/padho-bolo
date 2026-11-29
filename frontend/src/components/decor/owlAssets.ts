import type { OwlMood } from "./Owl";

/** Mood → image file in /public/images (AI-generated mascot art). */
const MOOD_FILE: Record<OwlMood, string> = {
  idle: "owl-wave.png",
  listening: "owl-listen.png",
  thinking: "owl-think.png",
  happy: "owl-happy.png",
};

/** Bilingual descriptive alt text (Hindi first: the app's default language). */
export const OWL_ALT: Record<OwlMood, string> = {
  idle: "उल्लू दीदी हाथ हिलाकर नमस्ते कर रही हैं — Ollie the Owl waving hello",
  listening: "उल्लू दीदी कान पर पंख रखकर ध्यान से सुन रही हैं — Ollie the Owl listening carefully",
  thinking: "उल्लू दीदी आवर्धक लेंस से जाँच रही हैं — Ollie the Owl checking with a magnifying glass",
  happy: "उल्लू दीदी ख़ुशी से पंख उठा रही हैं — Ollie the Owl cheering with wings up",
};

export function owlImageSrc(mood: OwlMood): string {
  return `${import.meta.env.BASE_URL}images/${MOOD_FILE[mood]}`;
}
