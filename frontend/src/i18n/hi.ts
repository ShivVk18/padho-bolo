// Hindi (default) UI + spoken copy. Placeholders use {name}. Warm tone, never "fail".
import { dashHi } from "./areas/dash";
import { learnHi } from "./areas/learn";
import { shellHi } from "./areas/shell";
import { voiceHi } from "./areas/voice";
import { webHi } from "./areas/web";
import { accountHi } from "./areas/account";

export const baseHi = {
  appName: "पढ़ो बोलो",
  replay: "फिर से सुनें",
  back: "पीछे",
  next: "आगे",
  loading: "थोड़ा रुकिए…",
  modeServer: "🖥 सर्वर",
  modeBrowser: "💻 इसी डिवाइस पर",
  modeDemo: "🎬 डेमो",
  modeWaiting: "⏳ तैयार हो रहा है",
  savedOnPhone: "इस डिवाइस पर सहेजा गया",
  noHindiVoice: "इस ब्राउज़र में हिंदी आवाज़ नहीं मिली, इसलिए बात लिखकर दिखा रहे हैं।",

  consentTitle: "नमस्ते! मैं उल्लू दीदी हूँ।",
  consentBody: "मैं आपके बच्चे को पढ़ते हुए सुनूँगी और आपको बताऊँगी कि कैसा पढ़ा। बच्चे की आवाज़ जाँच के तुरंत बाद मिटा दी जाती है। सिर्फ़ अंक सहेजे जाते हैं।",
  consentSpeak: "नमस्ते! मैं उल्लू दीदी हूँ। मैं आपके बच्चे को पढ़ते हुए सुनूँगी और आपको बताऊँगी। बच्चे की आवाज़ जाँच के तुरंत बाद मिटा दी जाती है। ठीक है, तो बड़ा हरा बटन दबाइए।",
  consentAgree: "ठीक है, शुरू करें",

  setupNameQ: "बच्चे का नाम क्या है?",
  setupNameSpeak: "बच्चे का नाम लिखिए, फिर आगे वाला बटन दबाइए।",
  setupNamePlaceholder: "नाम लिखिए",
  setupGradeQ: "बच्चा किस कक्षा में है?",
  setupGradeSpeak: "बच्चा किस कक्षा में है? एक पेंसिल मतलब कक्षा एक, दो पेंसिल मतलब कक्षा दो, तीन पेंसिल मतलब कक्षा तीन।",
  gradeLabel: "कक्षा {n}",
  setupAvatarQ: "एक प्यारा जानवर चुनिए",
  setupAvatarSpeak: "अपने बच्चे के लिए एक प्यारा जानवर चुनिए।",
  avatar_lion: "शेर",
  avatar_elephant: "हाथी",
  avatar_parrot: "तोता",
  avatar_rabbit: "खरगोश",
  avatar_monkey: "बंदर",
  avatar_cat: "बिल्ली",

  homeBubble: "आज की कहानी तैयार है!",
  homeSpeak: "आज की कहानी तैयार है। बच्चे को स्क्रीन के सामने बिठाइए और बटन दबाइए।",
  homeStart: "आज की कहानी पढ़ें",
  thisWeek: "इस हफ़्ते",
  storiesCount: "{n} कहानियाँ",
  progress: "प्रगति",
  settings: "सेटिंग्स",

  readSpeak: "{name}, यह कहानी ज़ोर से पढ़ो। पहले शुरू करें बटन दबाओ।",
  readStart: "शुरू करें",
  readStop: "रुकें",
  listening: "मैं सुन रही हूँ…",
  readHint: "पढ़ना खत्म हो जाए तो रुकें दबाओ।",
  micDenied: "माइक की अनुमति दीजिए। ऊपर ताले वाले निशान पर दबाकर माइक चालू करें।",
  noSpeech: "आवाज़ नहीं आई। थोड़ा ज़ोर से पढ़ो।",
  networkErr: "ब्राउज़र में जाँच के लिए इंटरनेट चाहिए। इंटरनेट चालू करके फिर कोशिश करें।",
  openInChrome: "कृपया Chrome ब्राउज़र में खोलें",
  micUnsupported: "इस ब्राउज़र में रिकॉर्डिंग नहीं हो पा रही। कृपया Chrome ब्राउज़र में खोलें।",

  checking: "जाँच हो रही है…",
  checkingSpeak: "जाँच हो रही है। थोड़ा रुकिए।",
  errorGeneric: "कुछ गड़बड़ हो गई। कोई बात नहीं, फिर से कोशिश करें।",

  resultLabel: "शब्द प्रति मिनट",
  badgeMore: "+{n} शब्द",
  badgeStreak: "🔥 {n} दिन",
  badgeRecord: "⭐ नया रिकॉर्ड",
  wordsCorrect: "{total} में से {n} शब्द सही",
  legendTitle: "निशान का मतलब",
  status_correct: "सही",
  status_wrong: "अलग पढ़ा",
  status_skipped: "छूट गया",
  status_check: "फिर देखें",
  heardAs: "सुना: {heard}",
  listenAgain: "फिर से सुनें",
  nextStory: "अगली कहानी",
  tryAgainTitle: "फिर से कोशिश करें",
  tryAgainBody: "आवाज़ साफ़ नहीं आई। माइक के पास बैठकर ज़ोर से पढ़ो।",
  tryAgainSpeak: "आवाज़ साफ़ सुनाई नहीं दी। कोई बात नहीं, माइक के पास बैठकर फिर से पढ़ो।",

  progressTitle: "{name} की प्रगति",
  progressSpeak: "यह {name} की प्रगति है। इस हफ़्ते कैसा रहा, सुनने के लिए बड़ा बटन दबाइए।",
  weekButton: "इस हफ़्ते कैसा रहा?",
  noAttempts: "अभी कोई कहानी नहीं पढ़ी। चलो पहली कहानी पढ़ें!",
  best: "सबसे अच्छा",
  streak: "लगातार दिन",
  chartLabel: "हर कहानी में शब्द प्रति मिनट",
  recordDay: "नया रिकॉर्ड",

  settingsSpeak: "यहाँ आप बच्चे के पढ़ने की भाषा, ऐप की भाषा और बोलने की रफ़्तार बदल सकते हैं, या सारा डेटा मिटा सकते हैं।",
  language: "ऐप की भाषा",
  speechRate: "बोलने की रफ़्तार",
  slower: "धीमा",
  faster: "तेज़",
  testVoice: "आवाज़ सुनें",
  testVoiceText: "नमस्ते! मैं उल्लू दीदी हूँ।",
  deleteAll: "सारा डेटा मिटाएँ",
  deleteConfirm: "क्या आप सच में सब मिटाना चाहते हैं? यह वापस नहीं आएगा।",
  deleteYes: "हाँ, मिटा दें",
  deleteNo: "नहीं",
  deleted: "सब मिटा दिया गया।",
  exitDemo: "डेमो बंद करें",
  about: "ऐप के बारे में",
  privacyNote: "बच्चे की आवाज़ कभी सहेजी नहीं जाती।",

  waitingTitle: "उल्लू दीदी तैयार हो रही हैं…",
  waitingBody: "आवाज़ पहचानने वाला मॉडल चालू हो रहा है। एक-दो मिनट लगेंगे।",
  waitingSpeak: "उल्लू दीदी तैयार हो रही हैं। एक-दो मिनट रुकिए, या ब्राउज़र में ही जाँच कीजिए।",
  useBrowser: "ब्राउज़र में ही जाँचें",

  // Reading language (what the CHILD reads) — separate from the app language above.
  setupLangQ: "बच्चा कौन सी भाषा पढ़ेगा?",
  setupLangSpeak: "बच्चा कौन सी भाषा पढ़ना सीखेगा? हिंदी के लिए अ वाला बटन, अंग्रेज़ी के लिए A वाला बटन दबाइए। बाद में कभी भी बदल सकते हैं।",
  readingLanguage: "पढ़ने की भाषा",
  readingLangHint: "बाद में कभी भी बदल सकते हैं",
  readLangName_hi: "हिंदी",
  readLangName_en: "अंग्रेज़ी",
  readLangSub_hi: "हिंदी की कहानियाँ",
  readLangSub_en: "English stories",
  switchedTo: "ठीक है, अब {lang} की कहानियाँ आएँगी।",
  readingIn: "{lang} में पढ़ रहे हैं",
} as const;

// v3: each agent owns one area file in ./areas (no shared-file edits).
export const hi = { ...baseHi, ...shellHi, ...voiceHi, ...learnHi, ...dashHi, ...webHi, ...accountHi } as const;

export type MessageKey = keyof typeof hi;
export type Messages = Record<MessageKey, string>;
