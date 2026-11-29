// Original Hindi and English reading passages (written for Padho Bolo; not from any textbook).
// Bundled for the browser fallback and demo mode.
import type { Passage, ReadingLanguage } from "@contracts/types";

const HINDI_PASSAGES: Passage[] = [
  {
    id: 101,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 3,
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
    level: 2,
    text: "एक छोटी चिड़िया पेड़ पर बैठी थी। उसने दाना खाया और पानी पिया। फिर वह गाना गाने लगी।",
  },
  {
    id: 201,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 2,
    text: "सोनू अपनी दादी के साथ बाज़ार गया। दादी ने आलू, टमाटर और हरी मिर्च खरीदी। सोनू को एक मीठा आम चाहिए था। दादी ने उसे सबसे बड़ा आम दिलाया। घर आकर दोनों ने खिड़की के पास बैठकर आम खाया।",
  },
  {
    id: 202,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 3,
    text: "हमारे गाँव में एक बड़ा तालाब है। सुबह वहाँ बत्तखें तैरती हैं। बच्चे किनारे पर बैठकर उन्हें रोटी के टुकड़े देते हैं। एक दिन एक छोटी बत्तख रास्ता भूल गई। पिंकी ने उसे धीरे से उसकी माँ के पास पहुँचा दिया।",
  },
  {
    id: 203,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 3,
    text: "रानी को पतंग उड़ाना बहुत पसंद है। उसकी पतंग पीली और नीली है। हवा तेज़ चली तो पतंग ऊँचे आसमान में पहुँच गई। रानी का भाई डोर पकड़ने में मदद करता है। शाम को दोनों खुशी से घर लौटते हैं।",
  },
  {
    id: 301,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 4,
    text: "अमन रोज़ सुबह जल्दी उठता है। वह अपने छोटे से बगीचे में पौधों को पानी देता है। एक दिन उसने देखा कि गुलाब के पौधे पर एक नई कली आई है। उसने अपनी बहन को बुलाया। दोनों ने तय किया कि वे रोज़ पौधों का ध्यान रखेंगे। कुछ दिनों बाद कली एक सुंदर लाल फूल बन गई। माँ ने कहा कि मेहनत का फल हमेशा मीठा होता है।",
  },
  {
    id: 302,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 2,
    text: "गाँव के स्कूल में आज मेला लगा था। बच्चों ने रंग बिरंगे झंडे लगाए। किसी ने मिट्टी के खिलौने बनाए तो किसी ने सुंदर चित्र। फातिमा ने अपनी दादी से सीखी हुई कहानी सबको सुनाई। कहानी एक समझदार कछुए की थी जो कभी हार नहीं मानता था। सबने ज़ोर से ताली बजाई। फातिमा का चेहरा खुशी से चमक उठा।",
  },
  // v3: one passage per (class, level) mirrored from the server seed bank (backend/app/seed/passages.py).
  {
    id: 111,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 1,
    text: "एक बकरी है। बकरी का रंग सफ़ेद है। वह घास खाती है। फिर वह सो जाती है।",
  },
  {
    id: 112,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 2,
    text: "हमारे पास एक तोता है। उसका नाम मिट्ठू है। मिट्ठू हरा है। वह मीठी बातें करता है। मिट्ठू को अमरूद पसंद है।",
  },
  {
    id: 113,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 3,
    text: "आज मेरा जन्मदिन है। माँ ने नए कपड़े दिए। दोस्त घर आए। हमने केक काटा और गाने गाए। पापा ने मुझे एक सुंदर किताब दी।",
  },
  {
    id: 114,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 4,
    text: "बाज़ार में बहुत रंग हैं। एक दुकान पर लाल सेब हैं। दूसरी दुकान पर हरी सब्ज़ी है। माँ ने आम खरीदे। मुझे पक्के आम बहुत पसंद हैं।",
  },
  {
    id: 115,
    grade: 1,
    language: "hi",
    source: "seed",
    level: 5,
    text: "हमारे स्कूल में आज खेल का दिन है। सब बच्चे मैदान में दौड़ रहे हैं। प्रिया सबसे तेज़ दौड़ी। उसे एक छोटा इनाम मिला। सब बच्चों ने ताली बजाई और प्रिया मुस्कुराई।",
  },
  {
    id: 211,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 1,
    text: "आज स्कूल में छुट्टी है। मैं और भैया पतंग उड़ाने गए। हवा तेज़ चल रही थी। भैया की पतंग ऊँची उड़ी। मेरी पतंग पेड़ में फँस गई। भैया ने उसे निकाला। फिर हम दोनों हँसते हुए घर लौटे।",
  },
  {
    id: 212,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 2,
    text: "मेरी कक्षा में एक नई लड़की आई। उसका नाम ज़ोया है। वह थोड़ी चुप चुप थी। मैंने उसे अपने पास बिठाया। हमने साथ में चित्र बनाए। खाने के समय हमने अपना खाना बाँटा। अब ज़ोया मेरी पक्की सहेली है।",
  },
  {
    id: 213,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 3,
    text: "पोंगल के दिन घर में रौनक थी। अम्मा ने नए चावल और गुड़ से पोंगल बनाया। अप्पा ने दरवाज़े पर आम के पत्ते बाँधे। मैंने आँगन में रंगोली बनाई। हमारी गाय को फूलों की माला पहनाई गई। सबने मिलकर केले के पत्ते पर खाना खाया।",
  },
  {
    id: 214,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 4,
    text: "सर्दी का मौसम आ गया है। सुबह बहुत कोहरा होता है। दादाजी आँगन में आग जलाकर बैठते हैं। हम सब उनके पास बैठकर हाथ सेंकते हैं। माँ गरम गरम मूँगफली और गुड़ लाती हैं। दादाजी हमें अपने बचपन की बातें बताते हैं। हमें ये बातें सुनना बहुत अच्छा लगता है।",
  },
  {
    id: 215,
    grade: 2,
    language: "hi",
    source: "seed",
    level: 5,
    text: "हमारे विद्यालय में स्वतंत्रता दिवस मनाया गया। सुबह सब बच्चे साफ़ कपड़े पहनकर आए। प्रधानाचार्य जी ने झंडा फहराया। हमने मिलकर राष्ट्रगान गाया। फिर कुछ बच्चों ने देशभक्ति के प्यारे गीत सुनाए। मेरी सहेली ने एक सुंदर कविता पढ़ी। अंत में सबको मीठे लड्डू बाँटे गए। घर लौटते समय भी हम वही गीत गा रहे थे।",
  },
  {
    id: 311,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 1,
    text: "गर्मी की एक लंबी दोपहर थी। बाहर बहुत तेज़ और गरम धूप थी। हम सब बच्चे पीपल के पेड़ की छाया में बैठे थे। तभी कुल्फ़ी वाला घंटी बजाता हुआ आया। हमने अपने पैसे मिलाकर कुल्फ़ी खरीदी। ठंडी कुल्फ़ी खाकर सबके चेहरे खिल गए। फिर हमने पेड़ के नीचे गिल्ली डंडा खेला।",
  },
  {
    id: 312,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 2,
    text: "राधा की गाय ने एक बछड़े को जन्म दिया। बछड़ा बहुत ही प्यारा था। उसका रंग सफ़ेद था और माथे पर भूरा निशान था। राधा ने उसका नाम चंदू रखा। चंदू पूरे आँगन में उछलता कूदता रहता था। स्कूल से लौटते ही राधा सबसे पहले चंदू के पास जाती थी। वह उसे बड़े प्यार से सहलाती और ताज़ा घास खिलाती थी।",
  },
  {
    id: 313,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 3,
    text: "ईद के दिन सुबह से ही घर में चहल पहल थी। अब्बू और भाईजान नमाज़ पढ़ने गए। अम्मी ने बहुत स्वादिष्ट सेवइयाँ बनाईं। मैंने नए कपड़े पहने और दादी को सलाम किया। दादी ने मुझे ईदी में कुछ पैसे दिए। दोपहर को हमारे पड़ोसी शर्मा जी का परिवार भी आया। सबने मिलकर सेवइयाँ खाईं और एक दूसरे को गले लगाकर बधाई दी।",
  },
  {
    id: 314,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 4,
    text: "हमारे शहर में एक बड़ा पुस्तकालय है। वहाँ हज़ारों पुस्तकें रखी हैं। हर शनिवार मैं अपनी दीदी के साथ वहाँ जाती हूँ। पुस्तकालय में सब लोग शांत रहकर पढ़ते हैं। मुझे जानवरों और अंतरिक्ष की किताबें सबसे अच्छी लगती हैं। पिछली बार मैंने तारों और ग्रहों के बारे में पढ़ा। अब मैं बड़ी होकर वैज्ञानिक बनना चाहती हूँ और अंतरिक्ष की यात्रा करना चाहती हूँ।",
  },
  {
    id: 315,
    grade: 3,
    language: "hi",
    source: "seed",
    level: 5,
    text: "पिछले सप्ताह हमारे विद्यालय में स्वच्छता अभियान शुरू हुआ। प्रधानाचार्य जी ने समझाया कि स्वच्छ वातावरण से हम स्वस्थ रहते हैं। हर कक्षा को एक क्षेत्र की सफ़ाई का काम मिला। हमारी कक्षा ने बगीचे को चुना। हमने सूखे पत्ते इकट्ठे किए और प्लास्टिक की थैलियाँ अलग कीं। अंत में अध्यापक जी ने हमारे परिश्रम की प्रशंसा की। अब हम सब मिलकर अपने मोहल्ले को भी स्वच्छ रखने का प्रयत्न करते हैं।",
  },
];

const ENGLISH_PASSAGES: Passage[] = [
  {
    id: 1101,
    grade: 1,
    language: "en",
    source: "seed",
    level: 3,
    text: "Riya has a red ball. She plays with her dog Moti. The ball goes up and up. Moti jumps and gets it. Riya claps her hands.",
  },
  {
    id: 1102,
    grade: 1,
    language: "en",
    source: "seed",
    level: 3,
    text: "It is raining today. Ravi makes a paper boat. He puts it in the water. The boat goes far. Ravi is very happy.",
  },
  {
    id: 1103,
    grade: 1,
    language: "en",
    source: "seed",
    level: 3,
    text: "I see a big cow. The cow is white. She eats green grass. She gives us milk. I give her water to drink.",
  },
  {
    id: 1201,
    grade: 2,
    language: "en",
    source: "seed",
    level: 4,
    text: "On Sunday, Meena went to the market with her father. They bought tomatoes, onions and a big yellow mango. Meena carried the bag of fruit. A man was selling balloons near the gate. Father bought her a blue one. Meena held it all the way home.",
  },
  {
    id: 1202,
    grade: 2,
    language: "en",
    source: "seed",
    level: 2,
    text: "Aman goes to school by bus. He sits near the window and looks outside. He sees fields, trees and a small river. Today his friend Salma sat next to him. They shared a roti and some pickle. The ride felt very short.",
  },
  {
    id: 1203,
    grade: 2,
    language: "en",
    source: "seed",
    level: 3,
    text: "Grandma tells the best stories at night. Tonight she told us about a clever crow. The crow could not reach the water in a pot. It dropped small stones into the pot, one by one. The water came up and the crow drank it.",
  },
  {
    id: 1301,
    grade: 3,
    language: "en",
    source: "seed",
    level: 4,
    text: "Every summer, Neha visits her uncle's farm in the village. In the morning she helps him water the plants. The farm has rows of wheat, a mango tree and two buffaloes. One day a storm came and the sky turned dark. Neha and her uncle covered the young plants with old sacks. The next morning, every plant was safe. Her uncle smiled and said she was a true farmer.",
  },
  {
    id: 1302,
    grade: 3,
    language: "en",
    source: "seed",
    level: 5,
    text: "Our train left the station early in the morning. Arjun pressed his face to the window and counted the bridges. A tea seller walked past calling, chai, chai! Mother bought two cups and a packet of biscuits. Outside, the green fields slowly changed to hills. When the train went through a long tunnel, everything became dark. Arjun laughed when the light came back. He wanted the journey to never end.",
  },
  {
    id: 1303,
    grade: 3,
    language: "en",
    source: "seed",
    level: 5,
    text: "The school was getting ready for the festival of lights. The children made paper lamps and colourful rangoli at the gate. Farah painted a peacock with bright blue feathers. Kabir was nervous because he had to read a poem on stage. His teacher said, take a deep breath and read slowly. Kabir read every line clearly, and everyone clapped. That evening, the whole school glowed with tiny lamps.",
  },
];

export const LOCAL_PASSAGES: Passage[] = [...HINDI_PASSAGES, ...ENGLISH_PASSAGES];

/**
 * Picks a passage for the grade and reading language, avoiding the last one read when possible.
 * v3: with `level`, only passages at the nearest available level (ties → the easier one) are used.
 */
export function pickLocalPassage(
  grade: number,
  lastPassageId: number | null,
  rand: () => number = Math.random,
  language: ReadingLanguage = "hi",
  level?: number,
): Passage {
  const inLang = LOCAL_PASSAGES.filter((p) => p.language === language);
  const forGrade = inLang.filter((p) => p.grade === grade);
  let pool = forGrade.length ? forGrade : inLang.filter((p) => p.grade === 2);
  if (level !== undefined && pool.length) {
    const have = [...new Set(pool.map((p) => p.level ?? 1))];
    const best = have.reduce((a, b) => {
      const da = Math.abs(a - level);
      const db = Math.abs(b - level);
      return db < da || (db === da && b < a) ? b : a;
    });
    pool = pool.filter((p) => (p.level ?? 1) === best);
  }
  const options = pool.length > 1 ? pool.filter((p) => p.id !== lastPassageId) : pool;
  return options[Math.floor(rand() * options.length) % options.length];
}
