"""Original Hindi and English seed passages (written for Padho Bolo; not from any textbook).

Word counts (via app.scoring.tokenise): Class 1 → 20–30, Class 2 → 40–50,
Class 3 → 60–70. Hindi Class 3 passages include conjuncts (क्ष, त्र, श्र, द्ध, स्त); English Class 3
passages include harder words (thought, through, because, station, monsoon).
"""
from __future__ import annotations

from sqlmodel import Session, select

from app.models import Passage

SEED_PASSAGES: list[dict] = [
    # ---- Class 1 -------------------------------------------------------------
    {
        "grade": 1,
        "text": (
            "हमारी गाय का नाम लाली है। लाली का रंग भूरा है। "
            "वह हरी घास खाती है। लाली हमें मीठा दूध देती है। "
            "मुझे लाली बहुत अच्छी लगती है।"
        ),
    },
    {
        "grade": 1,
        "text": (
            "आज बारिश आई। आसमान में काले बादल हैं। मीना छाता लेकर बाहर गई। "
            "रास्ते में पानी भरा था। मीना ने पानी में कागज़ की नाव चलाई। वह खुश हो गई।"
        ),
    },
    {
        "grade": 1,
        "text": (
            "राजू रोज़ स्कूल जाता है। उसके बस्ते में किताब और कलम है। "
            "स्कूल में उसके बहुत दोस्त हैं। सब मिलकर खेलते हैं और गाना गाते हैं।"
        ),
    },
    # ---- Class 2 -------------------------------------------------------------
    {
        "grade": 2,
        "text": (
            "रविवार को मैं माँ के साथ बाज़ार गई। बाज़ार में बहुत भीड़ थी। "
            "एक दुकान पर लाल टमाटर और हरी मिर्च रखी थीं। माँ ने आलू, प्याज़ और केले खरीदे। "
            "फलवाले चाचा ने मुझे एक मीठा अमरूद दिया। घर लौटकर हमने मिलकर खाना बनाया।"
        ),
    },
    {
        "grade": 2,
        "text": (
            "गर्मी की छुट्टी में हम नानी के घर गए। हम रेलगाड़ी से गए। "
            "रेलगाड़ी छुक-छुक करती हुई चली। खिड़की से पेड़, खेत और नदी दिखे। "
            "एक स्टेशन पर पापा ने गरम चाय और समोसे लिए। शाम को हम नानी के गाँव पहुँच गए। "
            "नानी हमें देखकर बहुत खुश हुईं।"
        ),
    },
    {
        "grade": 2,
        "text": (
            "दिवाली आने वाली है। हमने पूरे घर की सफ़ाई की। दीदी ने आँगन में सुंदर रंगोली बनाई। "
            "मैंने मिट्टी के दीयों में तेल डाला। शाम को सबने मिलकर दीये जलाए। "
            "दादी ने सबको लड्डू और मिठाई बाँटी। चारों ओर रोशनी ही रोशनी थी।"
        ),
    },
    # ---- Class 3 -------------------------------------------------------------
    {
        "grade": 3,
        "text": (
            "किसान श्याम का खेत गाँव के पास है। वह रोज़ सुबह जल्दी उठकर खेत में श्रम करता है। "
            "इस साल अच्छी बारिश हुई, इसलिए फ़सल लहलहा रही है। "
            "श्याम का बेटा मोहन तीसरी कक्षा में पढ़ता है। स्कूल से लौटकर वह पिता की मदद करता है। वह पौधों को पानी देता है और चिड़ियों को भगाता है। "
            "मोहन कहता है कि मेहनत का फल मीठा होता है।"
        ),
    },
    {
        "grade": 3,
        "text": (
            "हमारे गाँव में हर साल दशहरे का मेला लगता है। इस बार मैं अपने मित्र अक्षय के साथ मेले में गया। "
            "वहाँ झूले, खिलौने और मिठाइयों की दुकानें थीं। हमने बड़े झूले पर बैठकर पूरा मेला देखा। "
            "शाम को रावण का पुतला जलाया गया। "
            "दादाजी ने बताया कि यह त्योहार सच्चाई की जीत का प्रतीक है। "
            "हमें सदा सच बोलना चाहिए और मन को शुद्ध रखना चाहिए।"
        ),
    },
    {
        "grade": 3,
        "text": (
            "सोमवार को हमारी कक्षा में नई अध्यापिका आईं। उनका नाम श्रद्धा है। "
            "उन्होंने हमें पेड़ों के बारे में बताया। पेड़ हमें छाया, फल और स्वच्छ हवा देते हैं। "
            "फिर हम सब मैदान में गए और हर बच्चे ने एक छोटा पौधा लगाया। "
            "मेरे दोस्त ने अपनी पुस्तक में उस पौधे का चित्र बनाया। "
            "अध्यापिका ने कहा कि हमें रोज़ अपने पौधे को पानी देना चाहिए।"
        ),
    },
]



# Original English passages: simple, natural English in Indian everyday contexts.
SEED_PASSAGES_EN: list[dict] = [
    {"grade": 1, "text": 'Riya has a red kite. She runs to the park with her dad. The wind is strong. Up, up goes the kite! Riya claps and sings.'},
    {"grade": 1, "text": 'It is raining. Ravi has a big blue umbrella. He jumps in the water. Splash! His shoes are wet. Maa laughs and gives him a towel.'},
    {"grade": 1, "text": 'Meena goes to school by bus. She has a green bag and a lunch box. In the box there are two rotis and a sweet mango.'},
    {"grade": 2, "text": 'On Sunday, Ravi went to the market with his grandmother. The market was busy and full of colours. They bought tomatoes, onions and a bunch of bananas. Grandma asked for fresh coriander. On the way home, Ravi carried the heavy bag by himself. Grandma said he was very strong.'},
    {"grade": 2, "text": 'Meena and her brother sat by the window of the train. Green fields and small villages went past very fast. A man sold hot tea and peanuts. At every stop, people got on and off. Meena waved at a cow near the track. She wanted the trip to last forever.'},
    {"grade": 2, "text": 'Tonight is Diwali. Riya and her mother made a bright rangoli near the door. Her father lit small clay lamps in every window. The whole street was shining with lights. Friends came over to share sweets. Riya wore her new yellow dress and smiled all evening.'},
    {"grade": 3, "text": 'Every year, Arjun\'s family waits for the monsoon because their farm needs water. This year the rain came late, and everyone was worried. Arjun\'s grandfather looked at the sky each morning and said, "Be patient." One night, Arjun woke up to the sound of thunder. Heavy rain was falling on the roof. He ran outside and laughed as the cool drops soaked through his shirt. Now the fields could drink.'},
    {"grade": 3, "text": 'Kavya reached the railway station early with her uncle. She had never travelled so far before. The platform was crowded, and a voice announced that their train was late. Kavya felt nervous, but her uncle bought her a book of puzzles. She thought about her cousins waiting in the big city. When the train finally arrived, she found her seat by the window and waved goodbye to the noisy station.'},
    {"grade": 3, "text": 'Our school started a project to plant trees near the playground. Each class was given a sapling to look after. Ours was a neem tree. We watered it every morning and built a fence around it so the goats could not eat its leaves. In the summer, some leaves turned brown, and we thought it would die. But by the end of the monsoon, it was taller than our teacher.'},
]

SEEDS_BY_LANGUAGE: dict[str, list[dict]] = {"hi": SEED_PASSAGES, "en": SEED_PASSAGES_EN}

def seed_passages(session: Session) -> int:
    """Seed every language that has no seed passages yet. Returns rows inserted.

    Idempotent: an existing v1 database (Hindi seeds only) gets the English seeds added.
    """
    inserted = 0
    for language, passages in SEEDS_BY_LANGUAGE.items():
        exists = session.exec(
            select(Passage).where(Passage.language == language, Passage.source == "seed").limit(1)
        ).first()
        if exists is not None:
            continue
        for p in passages:
            session.add(Passage(grade=p["grade"], text=p["text"], source="seed", language=language))
            inserted += 1
    session.commit()
    return inserted
