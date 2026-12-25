/**
 * The kitchen master menu: the sections (Sabji, Breads, Sweet...) and the items inside them
 * that chefs pick from, plus the meal packages (Full, Half, Comfort). Edited in the web admin.
 */
export interface Localized {
    en: string;
    hi: string;
    mr: string;
}

/** "choose" sections are ticked on or off; "quantity" sections (breads) get a count per item. */
export const SECTION_MODES = ["choose", "quantity"] as const;
export type SectionMode = (typeof SECTION_MODES)[number];

export const ITEM_DIETS = ["veg", "nonVeg", "both"] as const;
export type ItemDiet = (typeof ITEM_DIETS)[number];

export interface MenuSection {
    id: number;
    name: Localized;
    mode: SectionMode;
    /** Chefs may sell this section (or, for quantity sections, each item) as a priced extra. */
    addon: boolean;
    position: number;
    active: boolean;
}

export interface MenuItem {
    id: number;
    sectionId: number;
    name: Localized;
    diet: ItemDiet;
    position: number;
    active: boolean;
}

export interface MealPackage {
    id: number;
    name: Localized;
    /** How many items of a "choose" section (key: section id) the chef must offer in this package. */
    picks: Record<string, number>;
    position: number;
    active: boolean;
}

const l = (en: string, hi: string, mr: string): Localized => ({ en, hi, mr });

type SeedItem = [Localized, ItemDiet];

export interface SeedSection {
    name: Localized;
    mode: SectionMode;
    addon: boolean;
    items: SeedItem[];
}

/** Written into the database the first time the master menu is read. */
export const DEFAULT_SECTIONS: SeedSection[] = [
    {
        name: l("Sabji", "सब्ज़ी", "भाजी"),
        mode: "choose",
        addon: true,
        items: [
            [l("Bhendi Masala", "भिंडी मसाला", "भेंडी मसाला"), "veg"],
            [l("Matki Usal", "मटकी उसल", "मटकी उसळ"), "veg"],
            [l("Batata Bhaji", "बटाटा भाजी", "बटाटा भाजी"), "veg"],
            [l("Paneer Bhaji", "पनीर भाजी", "पनीर भाजी"), "veg"],
            [l("Pithla", "पिठला", "पिठलं"), "veg"],
            [l("Chole", "छोले", "छोले"), "veg"],
            [l("Baingan Bharta", "बैंगन भरता", "वांग्याचे भरीत"), "veg"],
            [l("Aloo Matar", "आलू मटर", "बटाटा वाटाणा"), "veg"],
            [l("Methi Bhaji", "मेथी भाजी", "मेथी भाजी"), "veg"],
            [l("Mix Veg", "मिक्स वेज", "मिक्स भाजी"), "veg"],
            [l("Dal Tadka", "दाल तड़का", "डाळ तडका"), "veg"],
            [l("Rajma", "राजमा", "राजमा"), "veg"],
            [l("Tomato Bhaji", "टमाटर भाजी", "टोमॅटो भाजी"), "veg"],
            [l("Chicken Rassa", "चिकन करी", "चिकन रस्सा"), "nonVeg"],
            [l("Chicken Sukka", "सूखा चिकन", "चिकन सुका"), "nonVeg"],
            [l("Egg Curry", "अंडा करी", "अंडा करी"), "nonVeg"],
            [l("Fish Fry", "मछली फ्राई", "मासे फ्राय"), "nonVeg"],
        ],
    },
    {
        name: l("Breads", "रोटी", "पोळी / भाकरी"),
        mode: "quantity",
        addon: true,
        items: [
            [l("Chapati", "चपाती", "चपाती"), "both"],
            [l("Jawari Bhakari", "ज्वार भाकरी", "ज्वारी भाकरी"), "both"],
            [l("Bajri Bhakari", "बाजरी भाकरी", "बाजरी भाकरी"), "both"],
            [l("Phulka", "फुलका", "फुलका"), "both"],
        ],
    },
    {
        name: l("Sweet", "मिठाई", "गोड पदार्थ"),
        mode: "choose",
        addon: true,
        items: [
            [l("Gulab Jamun", "गुलाब जामुन", "गुलाब जाम"), "both"],
            [l("Sheera", "शीरा", "शिरा"), "both"],
            [l("Kheer", "खीर", "खीर"), "both"],
            [l("Puran Poli", "पूरन पोली", "पुरण पोळी"), "both"],
            [l("Besan Ladoo", "बेसन लड्डू", "बेसन लाडू"), "both"],
            [l("Shrikhand", "श्रीखंड", "श्रीखंड"), "both"],
        ],
    },
    {
        name: l("Common Items", "सामान्य आइटम", "नेहमीचे पदार्थ"),
        mode: "choose",
        addon: false,
        items: [
            [l("Dal", "दाल", "वरण"), "both"],
            [l("Rice", "चावल", "भात"), "both"],
            [l("Salad", "सलाद", "कोशिंबीर"), "both"],
            [l("Papad", "पापड़", "पापड"), "both"],
            [l("Pickle", "अचार", "लोणचं"), "both"],
            [l("Dal Fry", "दाल फ्राई", "डाळ फ्राय"), "both"],
            [l("Jeera Rice", "जीरा राइस", "जिरा राईस"), "both"],
            [l("Steamed Rice", "सादा चावल", "साधा भात"), "both"],
            [l("Masale Bhaat", "मसाले भात", "मसाले भात"), "both"],
        ],
    },
];

/** How many sabji a chef offers per package; the admin can change these. */
export const DEFAULT_PACKAGES: Array<{ name: Localized; sabjiPicks: number }> = [
    { name: l("Full Meal", "फुल मील", "फुल मील"), sabjiPicks: 10 },
    { name: l("Half Meal", "हाफ मील", "हाफ मील"), sabjiPicks: 6 },
    { name: l("Comfort Meal", "कम्फर्ट मील", "कम्फर्ट मील"), sabjiPicks: 4 },
];
