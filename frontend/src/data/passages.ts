// Original Hindi reading passages (written for Padho Bolo; not from any textbook).
// Bundled for the browser fallback and demo mode.
import type { Passage } from "@contracts/types";

export const LOCAL_PASSAGES: Passage[] = [
  {
    id: 101,
    grade: 1,
    source: "seed",
    text: "मीना के पास एक लाल गेंद है। वह गेंद से खेलती है। गेंद दूर चली गई। मीना का कुत्ता गेंद ले आया। मीना हँस पड़ी।",
  },
  {
    id: 102,
    grade: 1,
    source: "seed",
    text: "आज बारिश हुई। राजू ने कागज़ की नाव बनाई। नाव पानी में चली। राजू ताली बजाने लगा।",
  },
  {
    id: 103,
    grade: 1,
    source: "seed",
    text: "एक छोटी चिड़िया पेड़ पर बैठी थी। उसने दाना खाया और पानी पिया। फिर वह गाना गाने लगी।",
  },
  {
    id: 201,
    grade: 2,
    source: "seed",
    text: "सोनू अपनी दादी के साथ बाज़ार गया। दादी ने आलू, टमाटर और हरी मिर्च खरीदी। सोनू को एक मीठा आम चाहिए था। दादी ने उसे सबसे बड़ा आम दिलाया। घर आकर दोनों ने खिड़की के पास बैठकर आम खाया।",
  },
  {
    id: 202,
    grade: 2,
    source: "seed",
    text: "हमारे गाँव में एक बड़ा तालाब है। सुबह वहाँ बत्तखें तैरती हैं। बच्चे किनारे पर बैठकर उन्हें रोटी के टुकड़े देते हैं। एक दिन एक छोटी बत्तख रास्ता भूल गई। पिंकी ने उसे धीरे से उसकी माँ के पास पहुँचा दिया।",
  },
  {
    id: 203,
    grade: 2,
    source: "seed",
    text: "रानी को पतंग उड़ाना बहुत पसंद है। उसकी पतंग पीली और नीली है। हवा तेज़ चली तो पतंग ऊँचे आसमान में पहुँच गई। रानी का भाई डोर पकड़ने में मदद करता है। शाम को दोनों खुशी से घर लौटते हैं।",
  },
  {
    id: 301,
    grade: 3,
    source: "seed",
    text: "अमन रोज़ सुबह जल्दी उठता है। वह अपने छोटे से बगीचे में पौधों को पानी देता है। एक दिन उसने देखा कि गुलाब के पौधे पर एक नई कली आई है। उसने अपनी बहन को बुलाया। दोनों ने तय किया कि वे रोज़ पौधों का ध्यान रखेंगे। कुछ दिनों बाद कली एक सुंदर लाल फूल बन गई। माँ ने कहा कि मेहनत का फल हमेशा मीठा होता है।",
  },
  {
    id: 302,
    grade: 3,
    source: "seed",
    text: "गाँव के स्कूल में आज मेला लगा था। बच्चों ने रंग बिरंगे झंडे लगाए। किसी ने मिट्टी के खिलौने बनाए तो किसी ने सुंदर चित्र। फातिमा ने अपनी दादी से सीखी हुई कहानी सबको सुनाई। कहानी एक समझदार कछुए की थी जो कभी हार नहीं मानता था। सबने ज़ोर से ताली बजाई। फातिमा का चेहरा खुशी से चमक उठा।",
  },
];

/** Picks a passage for the grade, avoiding the last one read when possible. */
export function pickLocalPassage(grade: number, lastPassageId: number | null, rand: () => number = Math.random): Passage {
  const forGrade = LOCAL_PASSAGES.filter((p) => p.grade === grade);
  const pool = forGrade.length ? forGrade : LOCAL_PASSAGES.filter((p) => p.grade === 2);
  const options = pool.length > 1 ? pool.filter((p) => p.id !== lastPassageId) : pool;
  return options[Math.floor(rand() * options.length) % options.length];
}
