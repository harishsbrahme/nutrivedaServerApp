/** Choices shown in the mobile apps. Stored in MongoDB so the admin can change them. */
export interface Localized {
    en: string;
    hi: string;
    mr: string;
}

export interface CatalogOption {
    key: string;
    label: Localized;
    hint?: Localized;
}

export interface FoodTypeOption extends CatalogOption {
    defaultPrice: number;
}

export interface Catalog {
    supportPhone: string;
    deliveryDistancesKm: number[];
    capacity: { min: number; max: number; step: number; default: number };
    foodTypes: FoodTypeOption[];
    cookingStyles: CatalogOption[];
    meals: CatalogOption[];
    dishes: { veg: Localized[]; nonVeg: Localized[] };
    specialities: Localized[];
}

const l = (en: string, hi: string, mr: string): Localized => ({ en, hi, mr });
const option = (key: string, en: string, hi: string, mr: string): CatalogOption => ({ key, label: l(en, hi, mr) });

/** Seeded into the database the first time the catalog is read. */
export const DEFAULT_CATALOG: Catalog = {
    supportPhone: "",
    deliveryDistancesKm: [3, 4, 5],
    capacity: { min: 5, max: 200, step: 5, default: 25 },
    foodTypes: [
        { ...option("veg", "Veg", "शाकाहारी", "शाकाहारी"), defaultPrice: 70 },
        { ...option("nonVeg", "Non-veg", "मांसाहारी", "मांसाहारी"), defaultPrice: 110 },
        {
            ...option("protein", "Protein meal", "प्रोटीन भोजन", "प्रोटीन जेवण"),
            hint: l("Light, filling and healthy meals", "हल्का, पेट भरने वाला और सेहतमंद खाना", "हलकं, पोटभर आणि पौष्टिक जेवण"),
            defaultPrice: 100,
        },
    ],
    cookingStyles: [
        option("maharashtrian", "Maharashtrian", "महाराष्ट्रीयन", "महाराष्ट्रीयन"),
        option("gujarati", "Gujarati", "गुजराती", "गुजराती"),
        option("northIndian", "North Indian", "उत्तर भारतीय", "उत्तर भारतीय"),
        option("southIndian", "South Indian", "दक्षिण भारतीय", "दक्षिण भारतीय"),
        option("jain", "Jain", "जैन", "जैन"),
        option("other", "Other", "अन्य", "इतर"),
    ],
    meals: [
        option("breakfast", "Breakfast", "नाश्ता", "नाश्ता"),
        option("lunch", "Lunch", "दोपहर का खाना", "दुपारचे जेवण"),
        option("dinner", "Dinner", "रात का खाना", "रात्रीचे जेवण"),
        option("bulk", "Bulk", "थोक ऑर्डर", "मोठी ऑर्डर"),
    ],
    dishes: {
        veg: [
            l("Bhindi Fry", "भिंडी फ्राई", "भेंडी फ्राय"),
            l("Matki Usal", "मटकी उसल", "मटकी उसळ"),
            l("Pithla", "पिठला", "पिठलं"),
            l("Paneer Masala", "पनीर मसाला", "पनीर मसाला"),
            l("Chole", "छोले", "छोले"),
            l("Bhakri", "भाकरी", "भाकरी"),
            l("3 Chapati", "3 रोटी", "3 पोळी"),
            l("Amti", "आमटी", "आमटी"),
            l("Varan (Dal)", "दाल", "वरण"),
            l("Steamed Rice", "चावल", "भात"),
            l("Papad", "पापड़", "पापड"),
        ],
        nonVeg: [
            l("Chicken Rassa", "चिकन करी", "चिकन रस्सा"),
            l("Chicken Sukka", "सूखा चिकन", "चिकन सुका"),
            l("Egg Curry", "अंडा करी", "अंडा करी"),
            l("Egg Bhurji", "अंडा भुर्जी", "अंडा भुर्जी"),
            l("Fish Fry", "मछली फ्राई", "मासे फ्राय"),
            l("Bhakri", "भाकरी", "भाकरी"),
            l("3 Chapati", "3 रोटी", "3 पोळी"),
            l("Steamed Rice", "चावल", "भात"),
            l("Sol Kadhi", "सोल कढ़ी", "सोलकढी"),
        ],
    },
    specialities: [
        l("Puran Poli", "पूरन पोली", "पुरण पोळी"),
        l("Misal Pav", "मिसल पाव", "मिसळ पाव"),
        l("Bharli Vangi", "भरवां बैंगन", "भरली वांगी"),
    ],
};
