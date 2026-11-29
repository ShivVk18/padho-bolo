// Original Hindi and English reading passages (written for Padho Bolo; not from any textbook).
// Bundled for the browser fallback and demo mode.
import type { Passage, ReadingLanguage } from "@contracts/types";

const HINDI_PASSAGES: Passage[] = [
  {
    id: 101,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 1,
    text: "मीना के पास एक लाल गेंद है। वह गेंद से खेलती है। गेंद दूर चली गई। मीना का कुत्ता गेंद ले आया। मीना हँस पड़ी।",
  },
  {
    id: 102,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 1,
    text: "आज बारिश हुई। राजू ने कागज़ की नाव बनाई। नाव पानी में चली। राजू ताली बजाने लगा।",
  },
  {
    id: 103,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 1,
    text: "एक छोटी चिड़िया पेड़ पर बैठी थी। उसने दाना खाया और पानी पिया। फिर वह गाना गाने लगी।",
  },
  {
    id: 201,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 1,
    text: "सोनू अपनी दादी के साथ बाज़ार गया। दादी ने आलू, टमाटर और हरी मिर्च खरीदी। सोनू को एक मीठा आम चाहिए था। दादी ने उसे सबसे बड़ा आम दिलाया। घर आकर दोनों ने खिड़की के पास बैठकर आम खाया।",
  },
  {
    id: 202,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 1,
    text: "हमारे गाँव में एक बड़ा तालाब है। सुबह वहाँ बत्तखें तैरती हैं। बच्चे किनारे पर बैठकर उन्हें रोटी के टुकड़े देते हैं। एक दिन एक छोटी बत्तख रास्ता भूल गई। पिंकी ने उसे धीरे से उसकी माँ के पास पहुँचा दिया।",
  },
  {
    id: 203,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 1,
    text: "रानी को पतंग उड़ाना बहुत पसंद है। उसकी पतंग पीली और नीली है। हवा तेज़ चली तो पतंग ऊँचे आसमान में पहुँच गई। रानी का भाई डोर पकड़ने में मदद करता है। शाम को दोनों खुशी से घर लौटते हैं।",
  },
  {
    id: 301,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 1,
    text: "अमन रोज़ सुबह जल्दी उठता है। वह अपने छोटे से बगीचे में पौधों को पानी देता है। एक दिन उसने देखा कि गुलाब के पौधे पर एक नई कली आई है। उसने अपनी बहन को बुलाया। दोनों ने तय किया कि वे रोज़ पौधों का ध्यान रखेंगे। कुछ दिनों बाद कली एक सुंदर लाल फूल बन गई। माँ ने कहा कि मेहनत का फल हमेशा मीठा होता है।",
  },
  {
    id: 302,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 1,
    text: "गाँव के स्कूल में आज मेला लगा था। बच्चों ने रंग बिरंगे झंडे लगाए। किसी ने मिट्टी के खिलौने बनाए तो किसी ने सुंदर चित्र। फातिमा ने अपनी दादी से सीखी हुई कहानी सबको सुनाई। कहानी एक समझदार कछुए की थी जो कभी हार नहीं मानता था। सबने ज़ोर से ताली बजाई। फातिमा का चेहरा खुशी से चमक उठा।",
  },
];

const ENGLISH_PASSAGES: Passage[] = [
  {
    id: 1101,
    grade: 1,
    language: "en",
    source: "seed",
    level: 1,
    text: "Riya has a red ball. She plays with her dog Moti. The ball goes up and up. Moti jumps and gets it. Riya claps her hands.",
  },
  {
    id: 1102,
    grade: 1,
    language: "en",
    source: "seed",
    level: 1,
    text: "It is raining today. Ravi makes a paper boat. He puts it in the water. The boat goes far. Ravi is very happy.",
  },
  {
    id: 1103,
    grade: 1,
    language: "en",
    source: "seed",
    level: 1,
    text: "I see a big cow. The cow is white. She eats green grass. She gives us milk. I give her water to drink.",
  },
  {
    id: 1201,
    grade: 2,
    language: "en",
    source: "seed",
    level: 1,
    text: "On Sunday, Meena went to the market with her father. They bought tomatoes, onions and a big yellow mango. Meena carried the bag of fruit. A man was selling balloons near the gate. Father bought her a blue one. Meena held it all the way home.",
  },
  {
    id: 1202,
    grade: 2,
    language: "en",
    source: "seed",
    level: 1,
    text: "Aman goes to school by bus. He sits near the window and looks outside. He sees fields, trees and a small river. Today his friend Salma sat next to him. They shared a roti and some pickle. The ride felt very short.",
  },
  {
    id: 1203,
    grade: 2,
    language: "en",
    source: "seed",
    level: 1,
    text: "Grandma tells the best stories at night. Tonight she told us about a clever crow. The crow could not reach the water in a pot. It dropped small stones into the pot, one by one. The water came up and the crow drank it.",
  },
  {
    id: 1301,
    grade: 3,
    language: "en",
    source: "seed",
    level: 1,
    text: "Every summer, Neha visits her uncle's farm in the village. In the morning she helps him water the plants. The farm has rows of wheat, a mango tree and two buffaloes. One day a storm came and the sky turned dark. Neha and her uncle covered the young plants with old sacks. The next morning, every plant was safe. Her uncle smiled and said she was a true farmer.",
  },
  {
    id: 1302,
    grade: 3,
    language: "en",
    source: "seed",
    level: 1,
    text: "Our train left the station early in the morning. Arjun pressed his face to the window and counted the bridges. A tea seller walked past calling, chai, chai! Mother bought two cups and a packet of biscuits. Outside, the green fields slowly changed to hills. When the train went through a long tunnel, everything became dark. Arjun laughed when the light came back. He wanted the journey to never end.",
  },
  {
    id: 1303,
    grade: 3,
    language: "en",
    source: "seed",
    level: 1,
    text: "The school was getting ready for the festival of lights. The children made paper lamps and colourful rangoli at the gate. Farah painted a peacock with bright blue feathers. Kabir was nervous because he had to read a poem on stage. His teacher said, take a deep breath and read slowly. Kabir read every line clearly, and everyone clapped. That evening, the whole school glowed with tiny lamps.",
  },
];

export const LOCAL_PASSAGES: Passage[] = [...HINDI_PASSAGES, ...ENGLISH_PASSAGES];

/** Picks a passage for the grade and reading language, avoiding the last one read when possible. */
export function pickLocalPassage(
  grade: number,
  lastPassageId: number | null,
  rand: () => number = Math.random,
  language: ReadingLanguage = "hi",
): Passage {
  const inLang = LOCAL_PASSAGES.filter((p) => p.language === language);
  const forGrade = inLang.filter((p) => p.grade === grade);
  const pool = forGrade.length ? forGrade : inLang.filter((p) => p.grade === 2);
  const options = pool.length > 1 ? pool.filter((p) => p.id !== lastPassageId) : pool;
  return options[Math.floor(rand() * options.length) % options.length];
}
