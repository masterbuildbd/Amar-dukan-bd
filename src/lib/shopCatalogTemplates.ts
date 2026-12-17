import { Product, Shop, ShopCatalogKey } from '../types';
import {
  buildPdfInventoryProducts,
  normalizeProductKey,
  PDF_INVENTORY_ITEMS,
} from './inventoryCatalog';
import { getDefaultConversionsForBase } from './units';

export interface ShopCatalogSeedItem {
  code: string;
  nameEn: string;
  nameBn: string;
  category: string;
  brand: string;
  baseUnit: string;
  unitConversions?: Record<string, number>;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice: number;
  openingStock: number;
  minStock: number;
}

export interface ShopCatalogTemplate {
  key: ShopCatalogKey;
  labelEn: string;
  labelBn: string;
  descriptionEn: string;
  descriptionBn: string;
  defaultBaseUnit: string;
  suggestedCategories: string[];
  items: ShopCatalogSeedItem[];
}

export const SHOP_CATALOG_TEMPLATES: Record<ShopCatalogKey, ShopCatalogTemplate> = {
  mudi_dokan: {
    key: 'mudi_dokan',
    labelEn: 'Mudi Dokan (Grocery & General)',
    labelBn: 'মুদি দোকান ও জেনারেল স্টোর',
    descriptionEn:
      'Complete grocery catalog: rice, flour, lentils, cooking oil, ghee, spices, sugar, salt, eggs, milk, tea, biscuits, noodles & household essentials.',
    descriptionBn:
      'সম্পূর্ণ মুদি তালিকা: চাল, আটা, ডাল, তেল, ঘি, মসলা, চিনি, লবণ, ডিম, দুধ, চা, বিস্কুট, নুডুলস ও নিত্যপ্রয়োজনীয় পণ্য।',
    defaultBaseUnit: 'KG',
    suggestedCategories: [
      'Rice & Grains',
      'Flour & Breakfast',
      'Lentils & Pulses',
      'Cooking Oil & Ghee',
      'Spices & Salt',
      'Sugar & Sweeteners',
      'Dairy & Eggs',
      'Tea, Snacks & Drinks',
      'Household & Personal Care',
    ],
    items: [
      // Rice & Grains
      { code: 'MD-101', nameEn: 'Miniket Rice Premium (50 Kg)', nameBn: 'মিনিকেট চাল প্রিমিয়াম (৫০ কেজি)', category: 'Rice & Grains', brand: 'Rashid', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 68, sellingPrice: 75, wholesalePrice: 72, openingStock: 250, minStock: 50 },
      { code: 'MD-102', nameEn: 'Nazirshail Rice (25 Kg)', nameBn: 'নাজিরশাইল চাল (২৫ কেজি)', category: 'Rice & Grains', brand: 'Teer', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 25 }, purchasePrice: 74, sellingPrice: 82, wholesalePrice: 79, openingStock: 150, minStock: 25 },
      { code: 'MD-103', nameEn: 'BR-28 / Atash Rice (50 Kg)', nameBn: 'বিআর-২৮ / আটাশ চাল (৫০ কেজি)', category: 'Rice & Grains', brand: 'Deshi', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 58, sellingPrice: 64, wholesalePrice: 61, openingStock: 200, minStock: 40 },
      { code: 'MD-104', nameEn: 'Chinigura Aromatic Rice 1 Kg', nameBn: 'চিনিগুঁড়া পোলাও চাল ১ কেজি', category: 'Rice & Grains', brand: 'Chashi', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 138, sellingPrice: 155, wholesalePrice: 148, openingStock: 40, minStock: 10 },
      { code: 'MD-105', nameEn: 'Kalijira Polao Rice (Loose)', nameBn: 'কালিজিরা পোলাও চাল (খোলা)', category: 'Rice & Grains', brand: 'Dinajpur', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 25 }, purchasePrice: 125, sellingPrice: 140, wholesalePrice: 134, openingStock: 50, minStock: 10 },
      { code: 'MD-106', nameEn: 'Indian Basmati Rice 1 Kg', nameBn: 'বাসমতী বিরিয়ানি চাল ১ কেজি', category: 'Rice & Grains', brand: 'Fortune', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 280, sellingPrice: 320, wholesalePrice: 300, openingStock: 24, minStock: 6 },
      { code: 'MD-107', nameEn: 'Deshi Chira (Flattened Rice)', nameBn: 'দেশি চিড়া', category: 'Rice & Grains', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 25 }, purchasePrice: 68, sellingPrice: 80, wholesalePrice: 75, openingStock: 40, minStock: 10 },
      { code: 'MD-108', nameEn: 'Puffed Rice (Muri) 500g', nameBn: 'দেশি মুড়ি ৫০০ গ্রাম', category: 'Rice & Grains', brand: 'Pran', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 48, sellingPrice: 58, wholesalePrice: 53, openingStock: 36, minStock: 8 },

      // Flour & Breakfast
      { code: 'MD-109', nameEn: 'Teer Atta (Wheat Flour) 2 Kg', nameBn: 'তীর আটা ২ কেজি প্যাকেট', category: 'Flour & Breakfast', brand: 'Teer', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 12 }, purchasePrice: 108, sellingPrice: 122, wholesalePrice: 116, openingStock: 48, minStock: 10 },
      { code: 'MD-110', nameEn: 'Fresh Maida (White Flour) 2 Kg', nameBn: 'ফ্রেশ ময়দা ২ কেজি প্যাকেট', category: 'Flour & Breakfast', brand: 'Fresh', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 12 }, purchasePrice: 125, sellingPrice: 142, wholesalePrice: 135, openingStock: 36, minStock: 8 },
      { code: 'MD-111', nameEn: 'Teer Suji (Semolina) 500g', nameBn: 'তীর সুজি ৫০০ গ্রাম', category: 'Flour & Breakfast', brand: 'Teer', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 38, sellingPrice: 45, wholesalePrice: 42, openingStock: 48, minStock: 10 },
      { code: 'MD-112', nameEn: 'Pure Chickpea Besan 500g', nameBn: 'খাঁটি ছোলার বেসন ৫০০ গ্রাম', category: 'Flour & Breakfast', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 72, sellingPrice: 85, wholesalePrice: 79, openingStock: 36, minStock: 8 },
      { code: 'MD-113', nameEn: 'Bonoful Laccha Semai 200g', nameBn: 'বনফুল লাচ্ছা সেমাই ২০০ গ্রাম', category: 'Flour & Breakfast', brand: 'Bonoful', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 38, sellingPrice: 45, wholesalePrice: 42, openingStock: 40, minStock: 10 },

      // Lentils & Pulses
      { code: 'MD-114', nameEn: 'Deshi Red Masoor Dal', nameBn: 'দেশি লাল মসুর ডাল', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 122, sellingPrice: 136, wholesalePrice: 130, openingStock: 100, minStock: 20 },
      { code: 'MD-115', nameEn: 'Mota Masoor Dal (Imported)', nameBn: 'মোটা মসুর ডাল (আমদানিকৃত)', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 98, sellingPrice: 112, wholesalePrice: 106, openingStock: 100, minStock: 20 },
      { code: 'MD-116', nameEn: 'Moong Dal (Vaja)', nameBn: 'ভাজা মুগ ডাল', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 25 }, purchasePrice: 145, sellingPrice: 162, wholesalePrice: 156, openingStock: 60, minStock: 15 },
      { code: 'MD-117', nameEn: 'Chola / Boot (Whole Chickpeas)', nameBn: 'ছোলা / বুট', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 96, sellingPrice: 110, wholesalePrice: 104, openingStock: 75, minStock: 15 },
      { code: 'MD-118', nameEn: 'Khesari Dal', nameBn: 'খেসারি ডাল', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 88, sellingPrice: 100, wholesalePrice: 95, openingStock: 60, minStock: 15 },
      { code: 'MD-119', nameEn: 'Mashkalai Dal (Urad)', nameBn: 'মাষকলাই ডাল', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 25 }, purchasePrice: 155, sellingPrice: 175, wholesalePrice: 168, openingStock: 40, minStock: 10 },
      { code: 'MD-120', nameEn: 'Anchor / Motor Dal (Dry Peas)', nameBn: 'অ্যাংকর / মটর ডাল', category: 'Lentils & Pulses', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 72, sellingPrice: 82, wholesalePrice: 78, openingStock: 60, minStock: 15 },

      // Cooking Oil & Ghee
      { code: 'MD-121', nameEn: 'Rupchanda Soyabean Oil 1 Liter', nameBn: 'রূপচাঁদা সয়াবিন তেল ১ লিটার', category: 'Cooking Oil & Ghee', brand: 'Rupchanda', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 12 }, purchasePrice: 165, sellingPrice: 175, wholesalePrice: 171, openingStock: 48, minStock: 12 },
      { code: 'MD-122', nameEn: 'Rupchanda Soyabean Oil 2 Liter', nameBn: 'রূপচাঁদা সয়াবিন তেল ২ লিটার', category: 'Cooking Oil & Ghee', brand: 'Rupchanda', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 8 }, purchasePrice: 328, sellingPrice: 348, wholesalePrice: 340, openingStock: 32, minStock: 8 },
      { code: 'MD-123', nameEn: 'Rupchanda Soyabean Oil 5 Liter', nameBn: 'রূপচাঁদা সয়াবিন তেল ৫ লিটার', category: 'Cooking Oil & Ghee', brand: 'Rupchanda', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 4 }, purchasePrice: 815, sellingPrice: 865, wholesalePrice: 845, openingStock: 24, minStock: 6 },
      { code: 'MD-124', nameEn: 'Teer Soyabean Oil (Loose)', nameBn: 'খোলা সয়াবিন তেল (লিটার/কেজি)', category: 'Cooking Oil & Ghee', brand: 'Teer', baseUnit: 'Liter', unitConversions: { Liter: 1, ML: 0.001 }, purchasePrice: 148, sellingPrice: 162, wholesalePrice: 156, openingStock: 80, minStock: 20 },
      { code: 'MD-125', nameEn: 'Radhuni Pure Mustard Oil 500ml', nameBn: 'রাঁধুনী খাঁটি সরিষার তেল ৫০০ মিলি', category: 'Cooking Oil & Ghee', brand: 'Radhuni', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 140, sellingPrice: 158, wholesalePrice: 150, openingStock: 36, minStock: 8 },
      { code: 'MD-126', nameEn: 'Radhuni Pure Mustard Oil 1 Liter', nameBn: 'রাঁধুনী খাঁটি সরিষার তেল ১ লিটার', category: 'Cooking Oil & Ghee', brand: 'Radhuni', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 12 }, purchasePrice: 270, sellingPrice: 300, wholesalePrice: 288, openingStock: 30, minStock: 8 },
      { code: 'MD-127', nameEn: 'Aarong Pure Cow Ghee 200g', nameBn: 'আড়ং খাঁটি গাওয়া ঘি ২০০ গ্রাম', category: 'Cooking Oil & Ghee', brand: 'Aarong', baseUnit: 'Tin', unitConversions: { Tin: 1, CTN: 24 }, purchasePrice: 295, sellingPrice: 335, wholesalePrice: 318, openingStock: 24, minStock: 6 },

      // Sugar, Salt & Sweeteners
      { code: 'MD-128', nameEn: 'Fresh Refined White Sugar', nameBn: 'ফ্রেশ সাদা চিনি', category: 'Sugar & Sweeteners', brand: 'Fresh', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 124, sellingPrice: 136, wholesalePrice: 132, openingStock: 150, minStock: 25 },
      { code: 'MD-129', nameEn: 'Deshi Lal Chini (Brown Sugar)', nameBn: 'দেশি লাল চিনি', category: 'Sugar & Sweeteners', brand: 'Local', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 138, sellingPrice: 155, wholesalePrice: 148, openingStock: 50, minStock: 10 },
      { code: 'MD-130', nameEn: 'Akher / Khejur Gur (Molasses)', nameBn: 'আখের / খেজুরের গুড়', category: 'Sugar & Sweeteners', brand: 'Deshi', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 145, sellingPrice: 170, wholesalePrice: 160, openingStock: 30, minStock: 8 },
      { code: 'MD-131', nameEn: 'ACI Pure Iodized Salt 1 Kg', nameBn: 'এসিআই পিওর আয়োডিনযুক্ত লবণ ১ কেজি', category: 'Spices & Salt', brand: 'ACI', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 25 }, purchasePrice: 34, sellingPrice: 40, wholesalePrice: 38, openingStock: 100, minStock: 20 },

      // Spices & Produce Staples
      { code: 'MD-132', nameEn: 'Radhuni Turmeric Powder 200g', nameBn: 'রাঁধুনী হলুদ গুঁড়া ২০০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 92, sellingPrice: 105, wholesalePrice: 98, openingStock: 36, minStock: 10 },
      { code: 'MD-133', nameEn: 'Radhuni Chilli Powder 200g', nameBn: 'রাঁধুনী মরিচ গুঁড়া ২০০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 108, sellingPrice: 125, wholesalePrice: 118, openingStock: 36, minStock: 10 },
      { code: 'MD-134', nameEn: 'Radhuni Coriander Powder 200g', nameBn: 'রাঁধুনী ধনিয়া গুঁড়া ২০০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 74, sellingPrice: 88, wholesalePrice: 82, openingStock: 36, minStock: 10 },
      { code: 'MD-135', nameEn: 'Radhuni Cumin (Jira) Powder 100g', nameBn: 'রাঁধুনী জিরা গুঁড়া ১০০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 125, sellingPrice: 145, wholesalePrice: 136, openingStock: 36, minStock: 10 },
      { code: 'MD-136', nameEn: 'Whole Cumin Seeds (Gota Jira)', nameBn: 'গোটা জিরা', category: 'Spices & Salt', brand: 'Import', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 820, sellingPrice: 950, wholesalePrice: 890, openingStock: 15, minStock: 3 },
      { code: 'MD-137', nameEn: 'Green Cardamom (Elach)', nameBn: 'সবুজ এলাচ', category: 'Spices & Salt', brand: 'Import', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 2800, sellingPrice: 3200, wholesalePrice: 3000, openingStock: 5, minStock: 1 },
      { code: 'MD-138', nameEn: 'Cinnamon Sticks (Daruchini)', nameBn: 'দারুচিনি', category: 'Spices & Salt', brand: 'Import', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 440, sellingPrice: 520, wholesalePrice: 485, openingStock: 10, minStock: 2 },
      { code: 'MD-139', nameEn: 'Bay Leaves (Tejpata) 100g', nameBn: 'তেজপাতা ১০০ গ্রাম', category: 'Spices & Salt', brand: 'Deshi', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 28, sellingPrice: 40, wholesalePrice: 34, openingStock: 48, minStock: 10 },
      { code: 'MD-140', nameEn: 'Radhuni Garam Masala 40g', nameBn: 'রাঁধুনী গরম মসলা ৪০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 56, sellingPrice: 65, wholesalePrice: 61, openingStock: 48, minStock: 12 },
      { code: 'MD-141', nameEn: 'Radhuni Biryani Masala 40g', nameBn: 'রাঁধুনী বিরিয়ানি মসলা ৪০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 52, sellingPrice: 60, wholesalePrice: 56, openingStock: 48, minStock: 12 },
      { code: 'MD-142', nameEn: 'Deshi Onion (Peyaj)', nameBn: 'দেশি পেঁয়াজ', category: 'Spices & Salt', brand: 'Fresh Farm', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 40 }, purchasePrice: 65, sellingPrice: 78, wholesalePrice: 72, openingStock: 80, minStock: 15 },
      { code: 'MD-143', nameEn: 'Potato (Alu)', nameBn: 'আলু', category: 'Spices & Salt', brand: 'Fresh Farm', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001, Bag: 50 }, purchasePrice: 42, sellingPrice: 50, wholesalePrice: 46, openingStock: 100, minStock: 20 },
      { code: 'MD-144', nameEn: 'Deshi Garlic (Rosun)', nameBn: 'দেশি রসুন', category: 'Spices & Salt', brand: 'Fresh Farm', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 175, sellingPrice: 205, wholesalePrice: 192, openingStock: 30, minStock: 5 },
      { code: 'MD-145', nameEn: 'Fresh Ginger (Ada)', nameBn: 'আদা', category: 'Spices & Salt', brand: 'Fresh Farm', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 165, sellingPrice: 195, wholesalePrice: 182, openingStock: 25, minStock: 5 },

      // Dairy & Eggs
      { code: 'MD-146', nameEn: 'Farm Red Egg (Single Piece)', nameBn: 'ফার্মের লাল ডিম (পিস / হালি)', category: 'Dairy & Eggs', brand: 'Farm Fresh', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12, Box: 30 }, purchasePrice: 11.5, sellingPrice: 13, wholesalePrice: 12.2, openingStock: 300, minStock: 60 },
      { code: 'MD-147', nameEn: 'Dano Full Cream Milk Powder 500g', nameBn: 'ডানো ফুল ক্রিম গুঁড়া দুধ ৫০০ গ্রাম', category: 'Dairy & Eggs', brand: 'Dano', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 410, sellingPrice: 455, wholesalePrice: 438, openingStock: 24, minStock: 6 },
      { code: 'MD-148', nameEn: 'Aarong UHT Liquid Milk 1 Liter', nameBn: 'আড়ং লিকুইড দুধ ১ লিটার', category: 'Dairy & Eggs', brand: 'Aarong', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 12 }, purchasePrice: 88, sellingPrice: 100, wholesalePrice: 95, openingStock: 36, minStock: 8 },
      { code: 'MD-149', nameEn: 'Danish Condensed Milk 397g', nameBn: 'ড্যানিশ কনডেন্সড মিল্ক ৩৯৭ গ্রাম', category: 'Dairy & Eggs', brand: 'Danish', baseUnit: 'Tin', unitConversions: { Tin: 1, CTN: 48 }, purchasePrice: 82, sellingPrice: 95, wholesalePrice: 90, openingStock: 48, minStock: 12 },

      // Tea, Snacks & Drinks
      { code: 'MD-150', nameEn: 'Ispahani Mirzapore Tea 400g', nameBn: 'ইস্পাহানি মির্জাপুর চা ৪০০ গ্রাম', category: 'Tea, Snacks & Drinks', brand: 'Ispahani', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 205, sellingPrice: 230, wholesalePrice: 220, openingStock: 40, minStock: 8 },
      { code: 'MD-151', nameEn: 'Maggi Masala Noodles 8-Pack', nameBn: 'ম্যাগি মসলা নুডুলস ৮ প্যাক', category: 'Tea, Snacks & Drinks', brand: 'Nestle', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 12 }, purchasePrice: 152, sellingPrice: 170, wholesalePrice: 162, openingStock: 36, minStock: 8 },
      { code: 'MD-152', nameEn: 'Ruchi BBQ Chanachur 300g', nameBn: 'রুচি বারবিকিউ চানাচুর ৩০০ গ্রাম', category: 'Tea, Snacks & Drinks', brand: 'Ruchi', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 68, sellingPrice: 80, wholesalePrice: 75, openingStock: 36, minStock: 8 },
      { code: 'MD-153', nameEn: 'Olympic Energy Plus Biscuit 120g', nameBn: 'অলিম্পিক এনার্জি প্লাস বিস্কুট ১২০ গ্রাম', category: 'Tea, Snacks & Drinks', brand: 'Olympic', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 24, sellingPrice: 30, wholesalePrice: 27, openingStock: 60, minStock: 12 },
      { code: 'MD-154', nameEn: 'Mum Mineral Drinking Water 500ml', nameBn: 'মাম মিনারেল ওয়াটার ৫০০ মিলি', category: 'Tea, Snacks & Drinks', brand: 'Partex', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 14, sellingPrice: 20, wholesalePrice: 17, openingStock: 72, minStock: 24 },
      { code: 'MD-155', nameEn: 'Mojo Cola Soft Drink 1 Liter', nameBn: 'মোজো সফট ড্রিংক ১ লিটার', category: 'Tea, Snacks & Drinks', brand: 'Akij', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 12 }, purchasePrice: 58, sellingPrice: 70, wholesalePrice: 64, openingStock: 36, minStock: 12 },

      // Household & Personal Care
      { code: 'MD-156', nameEn: 'Lux Velvet Bath Soap 150g', nameBn: 'লাক্স ভেলভেট সাবান ১৫০ গ্রাম', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12, CTN: 72 }, purchasePrice: 56, sellingPrice: 65, wholesalePrice: 61, openingStock: 72, minStock: 15 },
      { code: 'MD-157', nameEn: 'Dettol Original Germ Soap 75g', nameBn: 'ডেটল অরিজিনাল সাবান ৭৫ গ্রাম', category: 'Household & Personal Care', brand: 'Dettol', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 44, sellingPrice: 52, wholesalePrice: 48, openingStock: 60, minStock: 12 },
      { code: 'MD-158', nameEn: 'Rin Power White Detergent 1 Kg', nameBn: 'রিন পাওয়ার হোয়াইট ডিটারজেন্ট ১ কেজি', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 168, sellingPrice: 190, wholesalePrice: 180, openingStock: 40, minStock: 10 },
      { code: 'MD-159', nameEn: 'Wheel Laundry Bar Soap 130g', nameBn: 'হুইল কাপড় কাচা সাবান ১৩০ গ্রাম', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 22, sellingPrice: 28, wholesalePrice: 25, openingStock: 80, minStock: 20 },
      { code: 'MD-160', nameEn: 'Vim Dishwash Liquid 500ml', nameBn: 'ভিম ডিশওয়াশ লিকুইড ৫০০ মিলি', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 118, sellingPrice: 135, wholesalePrice: 128, openingStock: 30, minStock: 6 },
      { code: 'MD-161', nameEn: 'Harpic Power Plus Toilet Cleaner 500ml', nameBn: 'হারপিক টয়লেট ক্লিনার ৫০০ মিলি', category: 'Household & Personal Care', brand: 'Reckitt', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 125, sellingPrice: 145, wholesalePrice: 136, openingStock: 24, minStock: 6 },
      { code: 'MD-162', nameEn: 'ACI Black Fighter Mosquito Coil Box', nameBn: 'এসিআই মশার কয়েল বক্স', category: 'Household & Personal Care', brand: 'ACI', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 60 }, purchasePrice: 48, sellingPrice: 60, wholesalePrice: 54, openingStock: 60, minStock: 15 },
      { code: 'MD-163', nameEn: 'Bashundhara Facial Tissue Box 100s', nameBn: 'বসুন্ধরা ফেসিয়াল টিস্যু বক্স ১০০ পিস', category: 'Household & Personal Care', brand: 'Bashundhara', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 36 }, purchasePrice: 55, sellingPrice: 68, wholesalePrice: 62, openingStock: 36, minStock: 10 },
      { code: 'MD-164', nameEn: 'Pepsodent Germicheck Toothpaste 100g', nameBn: 'পেপসোডেন্ট টুথপেস্ট ১০০ গ্রাম', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 78, sellingPrice: 92, wholesalePrice: 85, openingStock: 48, minStock: 12 },
      { code: 'MD-165', nameEn: 'Teer Atta (Wheat Flour) 1 Kg', nameBn: 'তীর আটা ১ কেজি প্যাকেট', category: 'Flour & Breakfast', brand: 'Teer', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 20 }, purchasePrice: 55, sellingPrice: 64, wholesalePrice: 60, openingStock: 48, minStock: 12 },
      { code: 'MD-166', nameEn: 'Rupchanda Soyabean Oil 500ml', nameBn: 'রূপচাঁদা সয়াবিন তেল ৫০০ মিলি', category: 'Cooking Oil & Ghee', brand: 'Rupchanda', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 84, sellingPrice: 92, wholesalePrice: 88, openingStock: 48, minStock: 12 },
      { code: 'MD-167', nameEn: 'Radhuni Pure Mustard Oil 250ml', nameBn: 'রাঁধুনী খাঁটি সরিষার তেল ২৫০ মিলি', category: 'Cooking Oil & Ghee', brand: 'Radhuni', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 72, sellingPrice: 82, wholesalePrice: 78, openingStock: 40, minStock: 10 },
      { code: 'MD-168', nameEn: 'Ispahani Mirzapore Tea 200g', nameBn: 'ইস্পাহানি মির্জাপুর চা ২০০ গ্রাম', category: 'Tea, Snacks & Drinks', brand: 'Ispahani', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 30 }, purchasePrice: 104, sellingPrice: 118, wholesalePrice: 112, openingStock: 40, minStock: 10 },
      { code: 'MD-169', nameEn: 'Marks Full Cream Milk Powder 200g', nameBn: 'মার্কস ফুল ক্রিম গুঁড়া দুধ ২০০ গ্রাম', category: 'Dairy & Eggs', brand: 'Marks', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 165, sellingPrice: 185, wholesalePrice: 176, openingStock: 36, minStock: 8 },
      { code: 'MD-170', nameEn: 'Horlicks Classic Health Drink 500g', nameBn: 'হরলিক্স ক্লাসিক হেলথ ড্রিঙ্ক ৫০০ গ্রাম', category: 'Dairy & Eggs', brand: 'Horlicks', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 12 }, purchasePrice: 385, sellingPrice: 430, wholesalePrice: 410, openingStock: 18, minStock: 4 },
      { code: 'MD-171', nameEn: 'Nescafe Classic Instant Coffee 50g', nameBn: 'নেসক্যাফে ক্লাসিক কফি ৫০ গ্রাম', category: 'Tea, Snacks & Drinks', brand: 'Nestle', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 175, sellingPrice: 205, wholesalePrice: 192, openingStock: 24, minStock: 6 },
      { code: 'MD-172', nameEn: 'Dried Red Chilli Whole (Shukna Morich)', nameBn: 'আস্ত শুকনা মরিচ', category: 'Spices & Salt', brand: 'Deshi', baseUnit: 'KG', unitConversions: { KG: 1, Gram: 0.001 }, purchasePrice: 360, sellingPrice: 420, wholesalePrice: 395, openingStock: 15, minStock: 3 },
      { code: 'MD-173', nameEn: 'Panch Phoron Whole Spice Mix 100g', nameBn: 'আস্ত পাঁচফোড়ন মসলা ১০০ গ্রাম', category: 'Spices & Salt', brand: 'Local', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 38, sellingPrice: 50, wholesalePrice: 44, openingStock: 36, minStock: 10 },
      { code: 'MD-174', nameEn: 'Black Pepper & Cloves (Gol Morich/Lobongo) 50g', nameBn: 'গোলমরিচ ও লবঙ্গ ৫০ গ্রাম', category: 'Spices & Salt', brand: 'Import', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 68, sellingPrice: 85, wholesalePrice: 76, openingStock: 30, minStock: 8 },
      { code: 'MD-175', nameEn: 'Radhuni Beef / Meat Curry Masala 100g', nameBn: 'রাঁধুনী মাংস / বিফ কারি মসলা ১০০ গ্রাম', category: 'Spices & Salt', brand: 'Radhuni', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 82, sellingPrice: 95, wholesalePrice: 89, openingStock: 36, minStock: 10 },
      { code: 'MD-176', nameEn: 'Pran Tomato Sauce 340g Bottle', nameBn: 'প্রাণ টমেটো সস ৩৪০ গ্রাম বোতল', category: 'Tea, Snacks & Drinks', brand: 'Pran', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 105, sellingPrice: 125, wholesalePrice: 116, openingStock: 24, minStock: 6 },
      { code: 'MD-177', nameEn: 'Sun Potato Chips 22g (10-Pack)', nameBn: 'সান পটেটো চিপস (১০ প্যাক)', category: 'Tea, Snacks & Drinks', brand: 'Quasem', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 10 }, purchasePrice: 82, sellingPrice: 100, wholesalePrice: 92, openingStock: 40, minStock: 10 },
      { code: 'MD-178', nameEn: 'Surf Excel Easy Wash Detergent 500g', nameBn: 'সার্ফ এক্সেল ইজি ওয়াশ ৫০০ গ্রাম', category: 'Household & Personal Care', brand: 'Unilever', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 115, sellingPrice: 130, wholesalePrice: 124, openingStock: 36, minStock: 8 },
      { code: 'MD-179', nameEn: 'Match Box Bundle (12-Box Pack)', nameBn: 'দিয়াশলাই ম্যাচ বক্স (১২ পিস প্যাক)', category: 'Household & Personal Care', brand: 'Bengal Match', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 50 }, purchasePrice: 18, sellingPrice: 24, wholesalePrice: 21, openingStock: 60, minStock: 15 },
      { code: 'MD-180', nameEn: 'White Wax Candle Pack (12pcs)', nameBn: 'সাদা মোমবাতি প্যাকেট (১২ পিস)', category: 'Household & Personal Care', brand: 'Standard', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 95, sellingPrice: 120, wholesalePrice: 108, openingStock: 36, minStock: 10 },
      { code: 'MD-181', nameEn: 'Savlon Liquid Handwash Refill 170ml', nameBn: 'স্যাভলন হ্যান্ডওয়াশ রিফিল ১৭০ মিলি', category: 'Household & Personal Care', brand: 'ACI', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 68, sellingPrice: 80, wholesalePrice: 74, openingStock: 36, minStock: 8 },
      { code: 'MD-182', nameEn: 'Coca-Cola / Sprite Soft Drink 2 Liter', nameBn: 'কোকা-কোলা / স্প্রাইট ২ লিটার বোতল', category: 'Tea, Snacks & Drinks', brand: 'Coca-Cola', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 9 }, purchasePrice: 122, sellingPrice: 140, wholesalePrice: 132, openingStock: 27, minStock: 9 },
      { code: 'MD-183', nameEn: 'Pran Frooto Mango Juice 250ml', nameBn: 'প্রাণ ফ্রুটো আম জুস ২৫০ মিলি', category: 'Tea, Snacks & Drinks', brand: 'Pran', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 24, sellingPrice: 30, wholesalePrice: 27, openingStock: 48, minStock: 12 },
    ],
  },

  garments: {
    key: 'garments',
    labelEn: 'Garments & Fashion Store',
    labelBn: 'কাপড় ও গার্মেন্টস শোরুম',
    descriptionEn:
      'Complete clothing & fabric catalog: panjabi, shirts, t-shirts, jeans, chinos, lungi, saree, three-piece, kurti, borka, hijab, kids wear, winter & home textile.',
    descriptionBn:
      'সম্পূর্ণ কাপড় ও পোশাকের তালিকা: পাঞ্জাবি, শার্ট, টি-শার্ট, জিন্স, লুঙ্গি, শাড়ি, থ্রি-পিস, কুর্তি, বোরকা, হিজাব, বাচ্চাদের পোশাক, শীতবস্ত্র ও বেডশিট।',
    defaultBaseUnit: 'PCS',
    suggestedCategories: [
      "Men's Tops & Shirts",
      "Men's Pants & Lungi",
      'Ethnic & Panjabi',
      "Women's Saree & Three-Piece",
      "Women's Kurti, Borka & Hijab",
      'Kids & Baby Wear',
      'Winter Collection',
      'Home Textile & Accessories',
    ],
    items: [
      // Men's Tops & Shirts
      { code: 'GM-301', nameEn: 'Formal Full Sleeve Oxford Shirt', nameBn: 'ফরমাল ফুল স্লিভ অক্সফোর্ড শার্ট', category: "Men's Tops & Shirts", brand: 'Classic Fit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 540, sellingPrice: 820, wholesalePrice: 680, openingStock: 45, minStock: 10 },
      { code: 'GM-302', nameEn: 'Casual Check Cotton Full Shirt', nameBn: 'ক্যাজুয়াল চেক কটন ফুল শার্ট', category: "Men's Tops & Shirts", brand: 'Urban Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 480, sellingPrice: 750, wholesalePrice: 610, openingStock: 50, minStock: 10 },
      { code: 'GM-303', nameEn: 'Half Sleeve Linen Summer Shirt', nameBn: 'হাফ স্লিভ লিনেন সামার শার্ট', category: "Men's Tops & Shirts", brand: 'Breeze Fit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 420, sellingPrice: 650, wholesalePrice: 530, openingStock: 40, minStock: 8 },
      { code: 'GM-304', nameEn: 'Men Polo Pique T-Shirt 100% Cotton', nameBn: 'মেন্স পলো পিকে টি-শার্ট ১০০% কটন', category: "Men's Tops & Shirts", brand: 'Aarong Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 320, sellingPrice: 480, wholesalePrice: 400, openingStock: 70, minStock: 15 },
      { code: 'GM-305', nameEn: 'Export Quality Round Neck T-Shirt', nameBn: 'এক্সপোর্ট কোয়ালিটি গোল গলা টি-শার্ট', category: "Men's Tops & Shirts", brand: 'Export Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 185, sellingPrice: 290, wholesalePrice: 240, openingStock: 120, minStock: 25 },
      { code: 'GM-306', nameEn: 'Men Drop-Shoulder Oversized Tee', nameBn: 'মেন্স ড্রপ-শোল্ডার ওভারসাইজ টি-শার্ট', category: "Men's Tops & Shirts", brand: 'Street Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 260, sellingPrice: 420, wholesalePrice: 340, openingStock: 55, minStock: 12 },
      { code: 'GM-307', nameEn: 'Cotton Sando Vest / Genji (White)', nameBn: 'কটন স্যান্ডো গেঞ্জি (সাদা)', category: "Men's Tops & Shirts", brand: 'Classic Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 95, sellingPrice: 150, wholesalePrice: 120, openingStock: 96, minStock: 20 },

      // Men's Pants & Lungi
      { code: 'GM-308', nameEn: 'Stretch Slim-Fit Denim Jeans', nameBn: 'স্ট্রেচ স্লিম-ফিট ডেনিম জিন্স প্যান্ট', category: "Men's Pants & Lungi", brand: 'Denim Lab', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 680, sellingPrice: 1050, wholesalePrice: 860, openingStock: 60, minStock: 12 },
      { code: 'GM-309', nameEn: 'Men Cotton Twill Chino / Gabardine Pant', nameBn: 'মেন্স গ্যাবার্ডিন / চিনো প্যান্ট', category: "Men's Pants & Lungi", brand: 'Urban Stitch', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 560, sellingPrice: 850, wholesalePrice: 700, openingStock: 50, minStock: 10 },
      { code: 'GM-310', nameEn: 'Formal Tailored Trouser Pant', nameBn: 'ফরমাল অফিস ট্রাউজার প্যান্ট', category: "Men's Pants & Lungi", brand: 'Executive', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 620, sellingPrice: 950, wholesalePrice: 780, openingStock: 36, minStock: 8 },
      { code: 'GM-311', nameEn: 'Men Six-Pocket Cargo Pant', nameBn: 'সিক্স-পকেট কার্গো প্যান্ট', category: "Men's Pants & Lungi", brand: 'Trail Fit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 590, sellingPrice: 890, wholesalePrice: 740, openingStock: 30, minStock: 6 },
      { code: 'GM-312', nameEn: 'Fleece Jogger / Tracksuit Trouser', nameBn: 'জগার / ট্র্যাকসুট ট্রাউজার প্যান্ট', category: "Men's Pants & Lungi", brand: 'Sportivo', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 280, sellingPrice: 450, wholesalePrice: 360, openingStock: 48, minStock: 10 },
      { code: 'GM-313', nameEn: 'Amanat Shah Cotton Lungi (5.5 Haat)', nameBn: 'আমানত শাহ পিওর কটন লুঙ্গি (৫.৫ হাত)', category: "Men's Pants & Lungi", brand: 'Amanat Shah', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 440, sellingPrice: 620, wholesalePrice: 530, openingStock: 72, minStock: 15 },
      { code: 'GM-314', nameEn: 'Standard Check Deshi Lungi', nameBn: 'স্ট্যান্ডার্ড চেক দেশি লুঙ্গি', category: "Men's Pants & Lungi", brand: 'Sirajganj Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 260, sellingPrice: 380, wholesalePrice: 320, openingStock: 80, minStock: 15 },

      // Ethnic & Panjabi
      { code: 'GM-315', nameEn: 'Premium Cotton Panjabi (White/Maroon)', nameBn: 'প্রিমিয়াম কটন পাঞ্জাবি', category: 'Ethnic & Panjabi', brand: 'Deshi Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 850, sellingPrice: 1250, wholesalePrice: 1050, openingStock: 40, minStock: 8 },
      { code: 'GM-316', nameEn: 'Embroidered Festive Semi-Long Panjabi', nameBn: 'এমব্রয়ডারি ফেস্টিভ পাঞ্জাবি', category: 'Ethnic & Panjabi', brand: 'Noor Heritage', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1180, sellingPrice: 1750, wholesalePrice: 1450, openingStock: 30, minStock: 6 },
      { code: 'GM-317', nameEn: 'Men Cotton Aligarh Pajama', nameBn: 'আলিগড় কটন পায়জামা', category: 'Ethnic & Panjabi', brand: 'Deshi Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 260, sellingPrice: 400, wholesalePrice: 330, openingStock: 48, minStock: 10 },
      { code: 'GM-318', nameEn: 'Traditional Waistcoat / Mujib Koti', nameBn: 'কটি / ওয়েস্টকোট', category: 'Ethnic & Panjabi', brand: 'Heritage', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 780, sellingPrice: 1200, wholesalePrice: 980, openingStock: 20, minStock: 5 },

      // Women's Saree & Three-Piece
      { code: 'GM-319', nameEn: 'Ladies Unstitched Cotton Three-Piece', nameBn: 'লেডিস আনস্টিচড কটন থ্রি-পিস', category: "Women's Saree & Three-Piece", brand: 'Joypur', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 920, sellingPrice: 1380, wholesalePrice: 1150, openingStock: 40, minStock: 8 },
      { code: 'GM-320', nameEn: 'Pakistani Lawn Print Three-Piece', nameBn: 'পাকিস্তানি লন প্রিন্ট থ্রি-পিস', category: "Women's Saree & Three-Piece", brand: 'Gul Ahmed Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1350, sellingPrice: 1950, wholesalePrice: 1650, openingStock: 30, minStock: 6 },
      { code: 'GM-321', nameEn: 'Party Georgette Embroidered Three-Piece', nameBn: 'পার্টি জর্জেট কাজ করা থ্রি-পিস', category: "Women's Saree & Three-Piece", brand: 'Afsana', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1850, sellingPrice: 2650, wholesalePrice: 2250, openingStock: 20, minStock: 4 },
      { code: 'GM-322', nameEn: 'Tangail Tant Cotton Saree', nameBn: 'টাঙ্গাইল তাঁত কটন শাড়ি', category: "Women's Saree & Three-Piece", brand: 'Tangail Craft', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1150, sellingPrice: 1650, wholesalePrice: 1400, openingStock: 28, minStock: 6 },
      { code: 'GM-323', nameEn: 'Dhakai Jamdani Half-Silk Saree', nameBn: 'ঢাকাই জামদানি হাফ-সিল্ক শাড়ি', category: "Women's Saree & Three-Piece", brand: 'Narayanganj Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 2400, sellingPrice: 3450, wholesalePrice: 2950, openingStock: 16, minStock: 4 },
      { code: 'GM-324', nameEn: 'Katan / Wedding Silk Saree', nameBn: 'বিয়ে ও পার্টির কাতান শাড়ি', category: "Women's Saree & Three-Piece", brand: 'Benarasi', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 3200, sellingPrice: 4600, wholesalePrice: 3900, openingStock: 12, minStock: 3 },

      // Women's Kurti, Borka & Hijab
      { code: 'GM-325', nameEn: 'Embroidered Ladies Ready Kurti', nameBn: 'এমব্রয়ডারি করা রেডি লেডিস কুর্তি', category: "Women's Kurti, Borka & Hijab", brand: 'Noor Fashion', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 620, sellingPrice: 950, wholesalePrice: 780, openingStock: 40, minStock: 8 },
      { code: 'GM-326', nameEn: 'Ladies Cotton One-Piece Kameez', nameBn: 'লেডিস কটন সিঙ্গেল কামিজ', category: "Women's Kurti, Borka & Hijab", brand: 'Deshi Boutique', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 420, sellingPrice: 650, wholesalePrice: 530, openingStock: 45, minStock: 10 },
      { code: 'GM-327', nameEn: 'Dubai Cherry Koti Abaya Borka', nameBn: 'দুবাই চেরি কোটি আবায়া বোরকা', category: "Women's Kurti, Borka & Hijab", brand: 'Modest Wear', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1250, sellingPrice: 1850, wholesalePrice: 1550, openingStock: 24, minStock: 5 },
      { code: 'GM-328', nameEn: 'Soft Chiffon Hijab Scarf', nameBn: 'সফট শিফন হিজাব স্কার্ফ', category: "Women's Kurti, Borka & Hijab", brand: 'Modest Wear', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 165, sellingPrice: 260, wholesalePrice: 210, openingStock: 72, minStock: 15 },
      { code: 'GM-329', nameEn: 'Cotton Plazo / Ladies Salwar Pant', nameBn: 'কটন প্লাজো / লেডিস সালোয়ার প্যান্ট', category: "Women's Kurti, Borka & Hijab", brand: 'Comfort Wear', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 210, sellingPrice: 340, wholesalePrice: 275, openingStock: 48, minStock: 10 },
      { code: 'GM-330', nameEn: 'Cotton Petticoat / Saree Saya', nameBn: 'কটন পেটিকোট / শাড়ির সায়া', category: "Women's Kurti, Borka & Hijab", brand: 'Classic', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 150, sellingPrice: 240, wholesalePrice: 195, openingStock: 48, minStock: 10 },
      { code: 'GM-331', nameEn: 'Ladies Printed Cotton Orna / Dupatta', nameBn: 'লেডিস প্রিন্টেড কটন ওড়না', category: "Women's Kurti, Borka & Hijab", brand: 'Tangail Craft', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 195, sellingPrice: 300, wholesalePrice: 245, openingStock: 50, minStock: 10 },

      // Kids & Baby Wear
      { code: 'GM-332', nameEn: 'Kids Cotton T-Shirt & Shorts Set', nameBn: 'বাচ্চাদের কটন টি-শার্ট ও শর্টস সেট', category: 'Kids & Baby Wear', brand: 'Little Star', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 280, sellingPrice: 430, wholesalePrice: 350, openingStock: 48, minStock: 10 },
      { code: 'GM-333', nameEn: 'Girls Party Frock Dress', nameBn: 'বেবি গার্লস পার্টি ফ্রক', category: 'Kids & Baby Wear', brand: 'Little Star', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 520, sellingPrice: 790, wholesalePrice: 650, openingStock: 30, minStock: 6 },
      { code: 'GM-334', nameEn: 'Boys Panjabi & Pajama Eid Set', nameBn: 'ছেলে বাচ্চাদের পাঞ্জাবি ও পায়জামা সেট', category: 'Kids & Baby Wear', brand: 'Junior Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 540, sellingPrice: 820, wholesalePrice: 680, openingStock: 30, minStock: 6 },
      { code: 'GM-335', nameEn: 'Kids Denim Jeans Pant (2-10 Yrs)', nameBn: 'বাচ্চাদের ডেনিম জিন্স প্যান্ট', category: 'Kids & Baby Wear', brand: 'Junior Fit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 340, sellingPrice: 520, wholesalePrice: 430, openingStock: 36, minStock: 8 },
      { code: 'GM-336', nameEn: 'Newborn Baby Soft Romper Set', nameBn: 'নবজাতক বেবি সফট রম্পার সেট', category: 'Kids & Baby Wear', brand: 'Baby Soft', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 240, sellingPrice: 380, wholesalePrice: 310, openingStock: 36, minStock: 8 },

      // Winter Collection
      { code: 'GM-337', nameEn: 'Winter Fleece Pullover Hoodie', nameBn: 'উইন্টার ফ্লিস হুডি জ্যাকেট', category: 'Winter Collection', brand: 'North Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 580, sellingPrice: 890, wholesalePrice: 720, openingStock: 36, minStock: 8 },
      { code: 'GM-338', nameEn: 'Men Quilted Bomber Winter Jacket', nameBn: 'মেন্স উইন্টার বম্বার জ্যাকেট', category: 'Winter Collection', brand: 'Arctic Wear', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 1250, sellingPrice: 1850, wholesalePrice: 1550, openingStock: 20, minStock: 5 },
      { code: 'GM-339', nameEn: 'Ladies Winter Knit Cardigan', nameBn: 'লেডিস শীতের কার্ডিগান', category: 'Winter Collection', brand: 'Soft Wool', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 640, sellingPrice: 980, wholesalePrice: 800, openingStock: 28, minStock: 6 },
      { code: 'GM-340', nameEn: 'Kashmiri / Wool Winter Shawl', nameBn: 'কাশ্মীরি / উলের শীতের চাদর (শাল)', category: 'Winter Collection', brand: 'Kashmir Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 550, sellingPrice: 850, wholesalePrice: 700, openingStock: 30, minStock: 6 },

      // Home Textile & Accessories
      { code: 'GM-341', nameEn: 'King Size Cotton Bed Sheet + 2 Pillows', nameBn: 'কিং সাইজ কটন বিছানার চাদর ও ২টি বালিশ কভার', category: 'Home Textile & Accessories', brand: 'Home Tex', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 880, sellingPrice: 1350, wholesalePrice: 1120, openingStock: 25, minStock: 5 },
      { code: 'GM-342', nameEn: 'Turkish Thick Cotton Bath Towel', nameBn: 'বড় কটন বাথ টাওয়েল / তোয়ালে', category: 'Home Textile & Accessories', brand: 'Home Tex', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 280, sellingPrice: 440, wholesalePrice: 360, openingStock: 40, minStock: 8 },
      { code: 'GM-343', nameEn: 'Traditional Deshi Cotton Gamcha', nameBn: 'দেশি তাঁতের কটন গামছা', category: 'Home Textile & Accessories', brand: 'Sirajganj Loom', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 85, sellingPrice: 140, wholesalePrice: 110, openingStock: 80, minStock: 15 },
      { code: 'GM-344', nameEn: 'Genuine Leather Casual Belt', nameBn: 'জেনুইন লেদার বেল্ট', category: 'Home Textile & Accessories', brand: 'Apex Craft', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 260, sellingPrice: 420, wholesalePrice: 340, openingStock: 36, minStock: 8 },
      { code: 'GM-345', nameEn: 'Men Bi-Fold Leather Wallet', nameBn: 'মেন্স লেদার মানিব্যাগ (ওয়ালেট)', category: 'Home Textile & Accessories', brand: 'Apex Craft', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 320, sellingPrice: 520, wholesalePrice: 420, openingStock: 30, minStock: 6 },
      { code: 'GM-346', nameEn: 'Ankle Cotton Socks (3-Pair Pack)', nameBn: 'কটন মোজা (৩ জোড়া প্যাক)', category: 'Home Textile & Accessories', brand: 'Comfort Step', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 120, sellingPrice: 190, wholesalePrice: 155, openingStock: 48, minStock: 10 },
      { code: 'GM-347', nameEn: 'Cotton Gents Handkerchief (3-Pack)', nameBn: 'সুতি রুমাল (৩ পিস প্যাক)', category: 'Home Textile & Accessories', brand: 'Classic', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 90, sellingPrice: 150, wholesalePrice: 120, openingStock: 48, minStock: 10 },
      { code: 'GM-348', nameEn: 'School Uniform White Shirt & Navy Pant', nameBn: 'স্কুল ইউনিফর্ম শার্ট ও প্যান্ট', category: 'Kids & Baby Wear', brand: 'Campus Fit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 420, sellingPrice: 650, wholesalePrice: 530, openingStock: 36, minStock: 8 },
      { code: 'GM-349', nameEn: 'Unstitched Shirt & Pant Piece Gift Box', nameBn: 'আনস্টিচড শার্ট ও প্যান্টের গজ কাপড় গিফট বক্স', category: "Men's Tops & Shirts", brand: 'Raymond Style', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 10 }, purchasePrice: 950, sellingPrice: 1450, wholesalePrice: 1200, openingStock: 24, minStock: 5 },
      { code: 'GM-350', nameEn: 'Printed Cotton Thaan Fabric (Per Yard)', nameBn: 'সুতি প্রিন্ট থান / গজ কাপড় (প্রতি গজ)', category: "Women's Saree & Three-Piece", brand: 'Narsingdi Loom', baseUnit: 'Yard', unitConversions: { Yard: 1, Meter: 1.0936 }, purchasePrice: 115, sellingPrice: 170, wholesalePrice: 145, openingStock: 180, minStock: 30 },
      { code: 'GM-351', nameEn: 'Men Formal Tailored Blazer / Suit Coat', nameBn: 'মেন্স ফরমাল ব্লেজার / স্যুট কোট', category: 'Winter Collection', brand: 'Executive Fit', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 2450, sellingPrice: 3650, wholesalePrice: 3050, openingStock: 14, minStock: 3 },
      { code: 'GM-352', nameEn: 'Men Henley Button Neck Cotton T-Shirt', nameBn: 'মেন্স হেনলি / কলার বাটন কটন টি-শার্ট', category: "Men's Tops & Shirts", brand: 'Urban Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 245, sellingPrice: 390, wholesalePrice: 320, openingStock: 60, minStock: 12 },
      { code: 'GM-353', nameEn: 'Men Stretch Cotton Boxer Underwear', nameBn: 'মেন্স স্ট্রেচ কটন বক্সার আন্ডারওয়্যার', category: "Men's Pants & Lungi", brand: 'Comfort Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 110, sellingPrice: 180, wholesalePrice: 145, openingStock: 80, minStock: 15 },
      { code: 'GM-354', nameEn: 'Ladies Ready Embroidered Saree Blouse', nameBn: 'লেডিস রেডি এমব্রয়ডারি ব্লাউজ', category: "Women's Saree & Three-Piece", brand: 'Deshi Boutique', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 260, sellingPrice: 420, wholesalePrice: 340, openingStock: 40, minStock: 8 },
      { code: 'GM-355', nameEn: 'Ladies High-Waist Stretch Denim Jeans', nameBn: 'লেডিস স্ট্রেচ ডেনিম জিন্স প্যান্ট', category: "Women's Kurti, Borka & Hijab", brand: 'Denim Lab', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 640, sellingPrice: 980, wholesalePrice: 820, openingStock: 36, minStock: 8 },
      { code: 'GM-356', nameEn: 'Ladies Cotton Stretch Leggings / Tights', nameBn: 'লেডিস কটন লেগিংস ও টাইটস', category: "Women's Kurti, Borka & Hijab", brand: 'Comfort Wear', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 165, sellingPrice: 260, wholesalePrice: 215, openingStock: 60, minStock: 12 },
      { code: 'GM-357', nameEn: 'Men Woollen Knit Full-Sleeve Sweater', nameBn: 'মেন্স উলের শীতের সোয়েটার', category: 'Winter Collection', brand: 'North Knit', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 620, sellingPrice: 950, wholesalePrice: 780, openingStock: 30, minStock: 6 },
      { code: 'GM-358', nameEn: 'Double Bed Cotton / Magic Mosquito Net', nameBn: 'ডাবল বেড কটন ও নেট মশারি', category: 'Home Textile & Accessories', brand: 'Home Tex', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 340, sellingPrice: 520, wholesalePrice: 430, openingStock: 40, minStock: 8 },
      { code: 'GM-359', nameEn: 'Cotton Embroidered Pillow Cover (Pair)', nameBn: 'সুতি বালিশের কভার (১ জোড়া)', category: 'Home Textile & Accessories', brand: 'Home Tex', baseUnit: 'Pair', unitConversions: { Pair: 1, Dozen: 12 }, purchasePrice: 180, sellingPrice: 280, wholesalePrice: 230, openingStock: 48, minStock: 10 },
      { code: 'GM-360', nameEn: 'Boys Printed Polo & Denim Shorts Set', nameBn: 'ছেলে বাচ্চাদের পলো ও ডেনিম শর্টস সেট', category: 'Kids & Baby Wear', brand: 'Little Star', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 360, sellingPrice: 550, wholesalePrice: 455, openingStock: 36, minStock: 8 },
    ],
  },

  cosmetics: {
    key: 'cosmetics',
    labelEn: 'Cosmetics & Beauty Store',
    labelBn: 'কসমেটিকস ও বিউটি শপ',
    descriptionEn:
      'Full beauty catalog: face washes, cleansers, moisturizers, serums, sunblocks, shampoos, hair oils, lipsticks, foundation, eyeliners, perfumes & henna.',
    descriptionBn:
      'সম্পূর্ণ কসমেটিকস তালিকা: ফেসওয়াশ, ক্রিম, সিরাম, সানস্ক্রিন, শ্যাম্পু, হেয়ার অয়েল, লিপস্টিক, ফাউন্ডেশন, আইলাইনার, পারফিউম ও মেহেদি।',
    defaultBaseUnit: 'PCS',
    suggestedCategories: [
      'Skincare & Creams',
      'Face Wash & Cleansers',
      'Serums & Sunblock',
      'Haircare & Oil',
      'Makeup & Lip Care',
      'Fragrance & Body Mist',
      'Personal Grooming & Henna',
    ],
    items: [
      // Face Wash & Cleansers
      { code: 'CM-201', nameEn: 'Ponds Bright Beauty Face Wash 100g', nameBn: 'পন্ডস ব্রাইট বিউটি ফেসওয়াশ ১০০ গ্রাম', category: 'Face Wash & Cleansers', brand: 'Ponds', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12, Box: 24 }, purchasePrice: 175, sellingPrice: 210, wholesalePrice: 195, openingStock: 48, minStock: 10 },
      { code: 'CM-202', nameEn: 'Simple Refreshing Facial Wash 150ml', nameBn: 'সিম্পল রিফ্রেশিং ফেসওয়াশ ১৫০ মিলি', category: 'Face Wash & Cleansers', brand: 'Simple', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 430, sellingPrice: 520, wholesalePrice: 480, openingStock: 24, minStock: 6 },
      { code: 'CM-203', nameEn: 'Garnier Vitamin C Face Wash 100g', nameBn: 'গার্নিয়ার ভিটামিন সি ফেসওয়াশ ১০০ গ্রাম', category: 'Face Wash & Cleansers', brand: 'Garnier', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 215, sellingPrice: 265, wholesalePrice: 240, openingStock: 36, minStock: 8 },
      { code: 'CM-204', nameEn: 'Garnier Micellar Cleansing Water 125ml', nameBn: 'গার্নিয়ার মাইসেলার ক্লিনজিং ওয়াটার ১২৫ মিলি', category: 'Face Wash & Cleansers', brand: 'Garnier', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 295, sellingPrice: 350, wholesalePrice: 325, openingStock: 24, minStock: 6 },
      { code: 'CM-205', nameEn: 'Apricot Gentle Exfoliating Scrub 150g', nameBn: 'এপ্রিকট ফেসিয়াল স্ক্রাব ১৫০ গ্রাম', category: 'Face Wash & Cleansers', brand: 'St. Ives Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 240, sellingPrice: 310, wholesalePrice: 275, openingStock: 24, minStock: 6 },

      // Skincare & Creams
      { code: 'CM-206', nameEn: 'Nivea Soft Moisturizing Cream 200ml', nameBn: 'নিভিয়া সফট ময়েশ্চারাইজিং ক্রিম ২০০ মিলি', category: 'Skincare & Creams', brand: 'Nivea', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 340, sellingPrice: 410, wholesalePrice: 380, openingStock: 36, minStock: 8 },
      { code: 'CM-207', nameEn: 'Simple Hydrating Light Moisturizer 125ml', nameBn: 'সিম্পল হাইড্রেটিং লাইট ময়েশ্চারাইজার', category: 'Skincare & Creams', brand: 'Simple', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 480, sellingPrice: 560, wholesalePrice: 525, openingStock: 24, minStock: 5 },
      { code: 'CM-208', nameEn: 'Ponds White Beauty Day Cream 50g', nameBn: 'পন্ডস ব্রাইট বিউটি ডে ক্রিম ৫০ গ্রাম', category: 'Skincare & Creams', brand: 'Ponds', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 230, sellingPrice: 280, wholesalePrice: 255, openingStock: 36, minStock: 8 },
      { code: 'CM-209', nameEn: 'Vaseline Healthy Bright Lotion 400ml', nameBn: 'ভ্যাসলিন বডি লোশন ৪০০ মিলি', category: 'Skincare & Creams', brand: 'Vaseline', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 410, sellingPrice: 485, wholesalePrice: 455, openingStock: 24, minStock: 6 },
      { code: 'CM-210', nameEn: 'Vaseline Original Petroleum Jelly 100ml', nameBn: 'ভ্যাসলিন পেট্রোলিয়াম জেলি ১০০ মিলি', category: 'Skincare & Creams', brand: 'Vaseline', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 125, sellingPrice: 160, wholesalePrice: 145, openingStock: 48, minStock: 10 },
      { code: 'CM-211', nameEn: 'Pure Aloe Vera Soothing Gel 300ml', nameBn: 'অ্যালোভেরা সুদিং জেল ৩০০ মিলি', category: 'Skincare & Creams', brand: 'Nature Care', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 195, sellingPrice: 270, wholesalePrice: 235, openingStock: 30, minStock: 8 },
      { code: 'CM-212', nameEn: 'Dabur Gulabari Rose Water 120ml', nameBn: 'ডাবর গোলাপ জল ১২০ মিলি', category: 'Skincare & Creams', brand: 'Dabur', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 78, sellingPrice: 100, wholesalePrice: 90, openingStock: 40, minStock: 10 },

      // Serums & Sunblock
      { code: 'CM-213', nameEn: 'Garnier Vitamin C Brightening Serum 30ml', nameBn: 'গার্নিয়ার ভিটামিন সি সিরাম ৩০ মিলি', category: 'Serums & Sunblock', brand: 'Garnier', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 540, sellingPrice: 650, wholesalePrice: 600, openingStock: 24, minStock: 5 },
      { code: 'CM-214', nameEn: 'Niacinamide 10% + Zinc 1% Serum 30ml', nameBn: 'নায়াসিনামাইড ১০% + জিঙ্ক সিরাম ৩০ মিলি', category: 'Serums & Sunblock', brand: 'The Ordinary Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 680, sellingPrice: 850, wholesalePrice: 770, openingStock: 18, minStock: 4 },
      { code: 'CM-215', nameEn: 'Laikou Matte Sunscreen SPF 50+ 50g', nameBn: 'ম্যাট সানস্ক্রিন এসপিএফ ৫০+ ৫০ গ্রাম', category: 'Serums & Sunblock', brand: 'Laikou', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 310, sellingPrice: 390, wholesalePrice: 355, openingStock: 30, minStock: 8 },
      { code: 'CM-216', nameEn: 'Korean Hydrating Face Sheet Mask', nameBn: 'কোরিয়ান হাইড্রেটিং ফেস শিট মাস্ক', category: 'Serums & Sunblock', brand: 'Bioaqua', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 45, sellingPrice: 80, wholesalePrice: 65, openingStock: 80, minStock: 15 },

      // Haircare & Oil
      { code: 'CM-217', nameEn: 'Sunsilk Black Shine Shampoo 340ml', nameBn: 'সানসিল্ক ব্ল্যাক শাইন শ্যাম্পু ৩৪০ মিলি', category: 'Haircare & Oil', brand: 'Sunsilk', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 24 }, purchasePrice: 315, sellingPrice: 365, wholesalePrice: 345, openingStock: 36, minStock: 8 },
      { code: 'CM-218', nameEn: 'Clear Anti-Dandruff Men Shampoo 330ml', nameBn: 'ক্লিয়ার অ্যান্টি-ড্যানড্রাফ শ্যাম্পু ৩৩০ মিলি', category: 'Haircare & Oil', brand: 'Clear', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 24 }, purchasePrice: 355, sellingPrice: 415, wholesalePrice: 390, openingStock: 30, minStock: 8 },
      { code: 'CM-219', nameEn: 'Dove Intense Repair Conditioner 180ml', nameBn: 'ডাভ ইনটেন্স রিপেয়ার কন্ডিশনার ১৮০ মিলি', category: 'Haircare & Oil', brand: 'Dove', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 245, sellingPrice: 295, wholesalePrice: 275, openingStock: 24, minStock: 6 },
      { code: 'CM-220', nameEn: 'Parachute Advansed Coconut Hair Oil 300ml', nameBn: 'প্যারাসুট অ্যাডভান্সড নারিকেল তেল ৩০০ মিলি', category: 'Haircare & Oil', brand: 'Parachute', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 215, sellingPrice: 255, wholesalePrice: 238, openingStock: 40, minStock: 10 },
      { code: 'CM-221', nameEn: 'Onion Black Seed Hair Fall Oil 200ml', nameBn: 'অনিয়ন ও কালোজিরা হেয়ার অয়েল ২০০ মিলি', category: 'Haircare & Oil', brand: 'Mamaearth Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 290, sellingPrice: 380, wholesalePrice: 340, openingStock: 24, minStock: 6 },
      { code: 'CM-222', nameEn: 'Streax Walnut Hair Serum 100ml', nameBn: 'স্ট্রিক্স হেয়ার সিরাম ১০০ মিলি', category: 'Haircare & Oil', brand: 'Streax', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 280, sellingPrice: 350, wholesalePrice: 320, openingStock: 24, minStock: 6 },

      // Makeup & Lip Care
      { code: 'CM-223', nameEn: 'Fit Me Liquid Foundation 30ml', nameBn: 'ফিট মি লিকুইড ফাউন্ডেশন ৩০ মিলি', category: 'Makeup & Lip Care', brand: 'Maybelline', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 480, sellingPrice: 620, wholesalePrice: 550, openingStock: 24, minStock: 6 },
      { code: 'CM-224', nameEn: 'Ponds BB+ Glow Cream 18g', nameBn: 'পন্ডস বিবি গ্লো ক্রিম ১৮ গ্রাম', category: 'Makeup & Lip Care', brand: 'Ponds', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 175, sellingPrice: 225, wholesalePrice: 205, openingStock: 30, minStock: 8 },
      { code: 'CM-225', nameEn: 'Fit Me Matte Compact Powder', nameBn: 'ফিট মি ম্যাট কমপ্যাক্ট পাউডার', category: 'Makeup & Lip Care', brand: 'Maybelline', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 350, sellingPrice: 430, wholesalePrice: 395, openingStock: 24, minStock: 6 },
      { code: 'CM-226', nameEn: 'Velvet Matte Lipstick (Assorted Shades)', nameBn: 'ভেলভেট ম্যাট লিপস্টিক', category: 'Makeup & Lip Care', brand: 'Maybelline', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12, Dozen: 12 }, purchasePrice: 220, sellingPrice: 280, wholesalePrice: 255, openingStock: 48, minStock: 12 },
      { code: 'CM-227', nameEn: 'Glossy Plump Lip Tint & Gloss', nameBn: 'গ্লসি লিপ টিন্ট ও গ্লস', category: 'Makeup & Lip Care', brand: 'Rom&nd Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 185, sellingPrice: 260, wholesalePrice: 225, openingStock: 36, minStock: 8 },
      { code: 'CM-228', nameEn: 'Nivea Lip Balm Strawberry Shine', nameBn: 'নিভিয়া স্ট্রবেরি লিপ বাম', category: 'Makeup & Lip Care', brand: 'Nivea', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 135, sellingPrice: 175, wholesalePrice: 158, openingStock: 36, minStock: 10 },
      { code: 'CM-229', nameEn: 'Waterproof Black Eyeliner Pen', nameBn: 'ওয়াটারপ্রুফ ব্ল্যাক আইলাইনার পেন', category: 'Makeup & Lip Care', brand: 'Lakme', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 145, sellingPrice: 195, wholesalePrice: 175, openingStock: 36, minStock: 10 },
      { code: 'CM-230', nameEn: 'Iconic Jet Black Kajal Pencil', nameBn: 'জেট ব্ল্যাক কাজল পেন্সিল', category: 'Makeup & Lip Care', brand: 'Lakme', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 125, sellingPrice: 170, wholesalePrice: 150, openingStock: 36, minStock: 10 },
      { code: 'CM-231', nameEn: 'Hypercurl Volume Waterproof Mascara', nameBn: 'ওয়াটারপ্রুফ ভলিউম মাসকারা', category: 'Makeup & Lip Care', brand: 'Maybelline', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 260, sellingPrice: 350, wholesalePrice: 310, openingStock: 24, minStock: 6 },
      { code: 'CM-232', nameEn: '18-Shade Nude Eyeshadow Palette', nameBn: '১৮ কালার আইশ্যাডো প্যালেট', category: 'Makeup & Lip Care', brand: 'Huda Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 420, sellingPrice: 580, wholesalePrice: 500, openingStock: 18, minStock: 4 },
      { code: 'CM-233', nameEn: 'Glossy Nail Polish Color Pack', nameBn: 'গ্লসি নেইল পলিশ', category: 'Makeup & Lip Care', brand: 'Golden Rose', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 24 }, purchasePrice: 85, sellingPrice: 120, wholesalePrice: 105, openingStock: 60, minStock: 12 },

      // Fragrance & Body Mist
      { code: 'CM-234', nameEn: 'Fogg Scent Impressio Body Spray 150ml', nameBn: 'ফগ বডি স্প্রে ১৫০ মিলি', category: 'Fragrance & Body Mist', brand: 'Fogg', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 290, sellingPrice: 350, wholesalePrice: 325, openingStock: 30, minStock: 8 },
      { code: 'CM-235', nameEn: 'Victoria Floral Body Mist 250ml', nameBn: 'ফ্লোরাল বডি মিস্ট ২৫০ মিলি', category: 'Fragrance & Body Mist', brand: 'Signature', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 380, sellingPrice: 480, wholesalePrice: 435, openingStock: 24, minStock: 5 },
      { code: 'CM-236', nameEn: 'Nivea Fresh Roll-On Deodorant 50ml', nameBn: 'নিভিয়া রোল-অন ডিওডোরেন্ট ৫০ মিলি', category: 'Fragrance & Body Mist', brand: 'Nivea', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 195, sellingPrice: 245, wholesalePrice: 225, openingStock: 30, minStock: 8 },
      { code: 'CM-237', nameEn: 'Wild Stone Edge Perfume 100ml', nameBn: 'ওয়াইল্ড স্টোন পারফিউম ১০০ মিলি', category: 'Fragrance & Body Mist', brand: 'Wild Stone', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 480, sellingPrice: 620, wholesalePrice: 550, openingStock: 18, minStock: 4 },

      // Personal Grooming & Henna
      { code: 'CM-238', nameEn: 'Beauty Blender Makeup Sponge (2pcs)', nameBn: 'বিউটি ব্লেন্ডার মেকআপ স্পঞ্জ', category: 'Personal Grooming & Henna', brand: 'Pro Tool', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 75, sellingPrice: 130, wholesalePrice: 105, openingStock: 40, minStock: 10 },
      { code: 'CM-239', nameEn: 'Ranga Pari Active Mehndi Cone', nameBn: 'রাঙাপরি অ্যাক্টিভ মেহেদি কোন', category: 'Personal Grooming & Henna', brand: 'Ranga Pari', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 24 }, purchasePrice: 28, sellingPrice: 45, wholesalePrice: 36, openingStock: 72, minStock: 15 },
      { code: 'CM-240', nameEn: 'Ponds Sandal Talcum Powder 100g', nameBn: 'পন্ডস চন্দন ট্যালকম পাউডার ১০০ গ্রাম', category: 'Personal Grooming & Henna', brand: 'Ponds', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 115, sellingPrice: 145, wholesalePrice: 132, openingStock: 36, minStock: 8 },
      { code: 'CM-241', nameEn: 'Cotton Facial Pads (80pcs Pack)', nameBn: 'কটন মেকআপ রিমুভাল প্যাড ৮০ পিস', category: 'Personal Grooming & Henna', brand: 'Soft Touch', baseUnit: 'Packet', unitConversions: { Packet: 1, Dozen: 12 }, purchasePrice: 95, sellingPrice: 140, wholesalePrice: 120, openingStock: 36, minStock: 8 },
      { code: 'CM-242', nameEn: '10-Piece Soft Makeup Brush Set', nameBn: '১০ পিস সফট মেকআপ ব্রাশ সেট', category: 'Personal Grooming & Henna', brand: 'Glam Pro', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 290, sellingPrice: 450, wholesalePrice: 375, openingStock: 18, minStock: 4 },
      { code: 'CM-243', nameEn: 'Glow & Lovely Advanced Multi Vitamin Cream 50g', nameBn: 'গ্লো অ্যান্ড লাভলী মাল্টি ভিটামিন ক্রিম ৫০ গ্রাম', category: 'Skincare & Creams', brand: 'Unilever', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 128, sellingPrice: 155, wholesalePrice: 142, openingStock: 48, minStock: 10 },
      { code: 'CM-244', nameEn: 'Lakme Sun Expert SPF 50 Gel Sunscreen 50g', nameBn: 'ল্যাকমে সান এক্সপার্ট এসপিএফ ৫০ জেল সানস্ক্রিন', category: 'Serums & Sunblock', brand: 'Lakme', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 360, sellingPrice: 450, wholesalePrice: 410, openingStock: 24, minStock: 6 },
      { code: 'CM-245', nameEn: "Johnson's Baby Soft Lotion 200ml", nameBn: 'জনসন বেবি সফট লোশন ২০০ মিলি', category: 'Skincare & Creams', brand: "Johnson's", baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 295, sellingPrice: 360, wholesalePrice: 330, openingStock: 24, minStock: 6 },
      { code: 'CM-246', nameEn: "Johnson's Baby Powder 200g", nameBn: 'জনসন বেবি পাউডার ২০০ গ্রাম', category: 'Personal Grooming & Henna', brand: "Johnson's", baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 215, sellingPrice: 265, wholesalePrice: 240, openingStock: 30, minStock: 8 },
      { code: 'CM-247', nameEn: 'Veet Silk & Fresh Hair Removal Cream 50g', nameBn: 'ভিট হেয়ার রিমুভাল ক্রিম ৫০ গ্রাম', category: 'Personal Grooming & Henna', brand: 'Veet', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 175, sellingPrice: 215, wholesalePrice: 195, openingStock: 36, minStock: 8 },
      { code: 'CM-248', nameEn: 'Acetone Nail Polish Remover 100ml', nameBn: 'নেইল পলিশ রিমুভার লিকুইড ১০০ মিলি', category: 'Makeup & Lip Care', brand: 'Beauty Plus', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 65, sellingPrice: 100, wholesalePrice: 82, openingStock: 40, minStock: 10 },
      { code: 'CM-249', nameEn: 'Matte Long-Stay Makeup Setting Spray 100ml', nameBn: 'ম্যাট মেকআপ সেটিং ও ফিক্সার স্প্রে ১০০ মিলি', category: 'Makeup & Lip Care', brand: 'Kiss Beauty', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 240, sellingPrice: 340, wholesalePrice: 290, openingStock: 24, minStock: 5 },
      { code: 'CM-250', nameEn: 'Waterproof Eyebrow Pencil with Spoolie', nameBn: 'ওয়াটারপ্রুফ আইব্রো পেন্সিল ও ব্রাশ', category: 'Makeup & Lip Care', brand: 'Imagic', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 85, sellingPrice: 140, wholesalePrice: 112, openingStock: 48, minStock: 12 },
      { code: 'CM-251', nameEn: 'SuperStay Liquid Matte Lip Cream', nameBn: 'সুপারস্টে লিকুইড ম্যাট লিপস্টিক', category: 'Makeup & Lip Care', brand: 'Maybelline', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 265, sellingPrice: 360, wholesalePrice: 315, openingStock: 36, minStock: 8 },
      { code: 'CM-252', nameEn: 'Designer Stone Tip / Bindi & Sindoor Pack', nameBn: 'ডিজাইনার কপালের টিপ ও সিঁদুর', category: 'Personal Grooming & Henna', brand: 'Shringar', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 30, sellingPrice: 60, wholesalePrice: 45, openingStock: 72, minStock: 15 },
      { code: 'CM-253', nameEn: 'Satin Scrunchie & Hair Claw Clip Set', nameBn: 'হেয়ার ক্লিপ, কাঁটা ও স্ক্রাঞ্চি সেট', category: 'Personal Grooming & Henna', brand: 'Fashion Hair', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 55, sellingPrice: 100, wholesalePrice: 78, openingStock: 60, minStock: 15 },
      { code: 'CM-254', nameEn: 'Pure Olive Oil for Skin & Hair 100ml', nameBn: 'খাঁটি অলিভ অয়েল (জইতুন তেল) ১০০ মিলি', category: 'Haircare & Oil', brand: 'Olitalia / Figaro', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 225, sellingPrice: 280, wholesalePrice: 255, openingStock: 30, minStock: 8 },
      { code: 'CM-255', nameEn: 'Non-Alcoholic Roll-On Attar Perfume 6ml', nameBn: 'নন-অ্যালকোহলিক রোল-অন আতর ৬ মিলি', category: 'Fragrance & Body Mist', brand: 'Al-Rehab', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 110, sellingPrice: 170, wholesalePrice: 140, openingStock: 48, minStock: 12 },
      { code: 'CM-256', nameEn: 'Hydrating Rose Pore-Tightening Toner 150ml', nameBn: 'হাইড্রেটিং রোজ ফেসিয়াল টোনার ১৫০ মিলি', category: 'Face Wash & Cleansers', brand: 'Simple / Pixi Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 260, sellingPrice: 340, wholesalePrice: 300, openingStock: 24, minStock: 6 },
    ],
  },

  mobile_shop: {
    key: 'mobile_shop',
    labelEn: 'Mobile & Accessories Shop',
    labelBn: 'মোবাইল ও এক্সেসরিজ শপ',
    descriptionEn:
      'Complete telecom catalog: smartphones, feature phones, fast adapters, Type-C/Lightning cables, TWS earbuds, neckbands, power banks, 9D glass, covers, SD cards & smartwatches.',
    descriptionBn:
      'সম্পূর্ণ মোবাইল শপ তালিকা: স্মার্টফোন, বাটন ফোন, ফাস্ট চার্জার, ক্যাবল, ইয়ারবাডস, নেকব্যান্ড, পাওয়ার ব্যাংক, গ্লাস, কভার, মেমোরি কার্ড ও স্মার্টওয়াচ।',
    defaultBaseUnit: 'PCS',
    suggestedCategories: [
      'Smartphones & Phones',
      'Chargers & Adapters',
      'Data Cables',
      'Audio & Earbuds',
      'Power Banks',
      'Cases & Tempered Glass',
      'Storage & OTG',
      'Smartwatches & Gadgets',
    ],
    items: [
      // Smartphones & Phones
      { code: 'MB-401', nameEn: 'Android Smartphone 6GB/128GB (4G)', nameBn: 'অ্যান্ড্রয়েড স্মার্টফোন ৬জিবি/১২৮জিবি', category: 'Smartphones & Phones', brand: 'Redmi / Tecno', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 12800, sellingPrice: 14490, wholesalePrice: 13700, openingStock: 10, minStock: 2 },
      { code: 'MB-402', nameEn: 'Android Smartphone 8GB/128GB (4G)', nameBn: 'অ্যান্ড্রয়েড স্মার্টফোন ৮জিবি/১২৮জিবি', category: 'Smartphones & Phones', brand: 'Samsung / Redmi', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 15800, sellingPrice: 17990, wholesalePrice: 16900, openingStock: 8, minStock: 2 },
      { code: 'MB-403', nameEn: 'Android 5G Smartphone 8GB/256GB', nameBn: 'অ্যান্ড্রয়েড ৫জি স্মার্টফোন ৮জিবি/২৫৬জিবি', category: 'Smartphones & Phones', brand: 'Realme / Oppo', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 21500, sellingPrice: 23990, wholesalePrice: 22800, openingStock: 6, minStock: 2 },
      { code: 'MB-404', nameEn: 'Feature Button Phone Dual SIM', nameBn: 'বাটন মোবাইল ফোন ডুয়াল সিম', category: 'Smartphones & Phones', brand: 'Symphony / Itel', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1180, sellingPrice: 1450, wholesalePrice: 1320, openingStock: 24, minStock: 5 },

      // Chargers & Adapters
      { code: 'MB-405', nameEn: '18W Fast USB Wall Adapter', nameBn: '১৮ ওয়াট ফাস্ট ইউএসবি চার্জার অ্যাডাপ্টার', category: 'Chargers & Adapters', brand: 'Oraimo / Hoco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 320, sellingPrice: 480, wholesalePrice: 400, openingStock: 36, minStock: 8 },
      { code: 'MB-406', nameEn: '20W USB-C PD Fast Charger Adapter', nameBn: '২০ ওয়াট পিডি টাইপ-সি ফাস্ট চার্জার', category: 'Chargers & Adapters', brand: 'Anker / Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 680, sellingPrice: 950, wholesalePrice: 820, openingStock: 24, minStock: 6 },
      { code: 'MB-407', nameEn: '33W Fast USB-C Adapter Charger', nameBn: '৩৩ ওয়াট ফাস্ট টাইপ-সি চার্জার', category: 'Chargers & Adapters', brand: 'Xiaomi / Anker', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 520, sellingPrice: 750, wholesalePrice: 640, openingStock: 30, minStock: 8 },
      { code: 'MB-408', nameEn: '67W GaN Turbo Type-C Charger', nameBn: '৬৭ ওয়াট টার্বো টাইপ-সি ফাস্ট চার্জার', category: 'Chargers & Adapters', brand: 'Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1150, sellingPrice: 1550, wholesalePrice: 1350, openingStock: 16, minStock: 4 },
      { code: 'MB-409', nameEn: 'Dual-Port Fast Car Charger 36W', nameBn: 'ডুয়াল পোর্ট ফাস্ট কার চার্জার ৩৬ ওয়াট', category: 'Chargers & Adapters', brand: 'Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 360, sellingPrice: 550, wholesalePrice: 460, openingStock: 20, minStock: 5 },

      // Data Cables
      { code: 'MB-410', nameEn: 'Braided Fast Type-C Data Cable 1m', nameBn: 'ব্রেইডেড ফাস্ট টাইপ-সি ডাটা ক্যাবল ১ মিটার', category: 'Data Cables', brand: 'Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 145, sellingPrice: 250, wholesalePrice: 195, openingStock: 60, minStock: 15 },
      { code: 'MB-411', nameEn: '100W Type-C to Type-C PD Cable', nameBn: '১০০ ওয়াট টাইপ-সি টু টাইপ-সি পিডি ক্যাবল', category: 'Data Cables', brand: 'Ugreen', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 280, sellingPrice: 450, wholesalePrice: 365, openingStock: 30, minStock: 8 },
      { code: 'MB-412', nameEn: 'PD Type-C to Lightning Cable 20W', nameBn: 'আইফোন লাইটনিং ফাস্ট ক্যাবল ২০ ওয়াট', category: 'Data Cables', brand: 'Ugreen', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 260, sellingPrice: 420, wholesalePrice: 340, openingStock: 35, minStock: 8 },
      { code: 'MB-413', nameEn: 'Micro-USB Fast Charging Cable 1m', nameBn: 'মাইক্রো-ইউএসবি ফাস্ট চার্জিং ক্যাবল', category: 'Data Cables', brand: 'Oraimo / Hoco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 85, sellingPrice: 160, wholesalePrice: 120, openingStock: 60, minStock: 15 },

      // Audio & Earbuds
      { code: 'MB-414', nameEn: 'TWS Wireless Bluetooth Earbuds', nameBn: 'টিডব্লিউএস ওয়্যারলেস ব্লুটুথ ইয়ারবাডস', category: 'Audio & Earbuds', brand: 'QCY / Oraimo', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 920, sellingPrice: 1350, wholesalePrice: 1150, openingStock: 24, minStock: 6 },
      { code: 'MB-415', nameEn: 'ANC Pro Wireless Earbuds', nameBn: 'এএনসি প্রো ওয়্যারলেস ইয়ারবাডস', category: 'Audio & Earbuds', brand: 'Soundpeats', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1650, sellingPrice: 2250, wholesalePrice: 1950, openingStock: 14, minStock: 4 },
      { code: 'MB-416', nameEn: 'Bluetooth Magnetic Neckband Earphone', nameBn: 'ব্লুটুথ নেকব্যান্ড ইয়ারফোন', category: 'Audio & Earbuds', brand: 'Lenovo / Realme', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 540, sellingPrice: 790, wholesalePrice: 670, openingStock: 25, minStock: 6 },
      { code: 'MB-417', nameEn: 'Wired 3.5mm Stereo Earphone', nameBn: 'তারযুক্ত ৩.৫ মিমি ইয়ারফোন', category: 'Audio & Earbuds', brand: 'JBL / Remax', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 140, sellingPrice: 240, wholesalePrice: 190, openingStock: 60, minStock: 15 },
      { code: 'MB-418', nameEn: 'Wired Type-C Digital Earphone', nameBn: 'টাইপ-সি তারযুক্ত ডিজিটাল ইয়ারফোন', category: 'Audio & Earbuds', brand: 'Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 260, sellingPrice: 420, wholesalePrice: 340, openingStock: 30, minStock: 8 },
      { code: 'MB-419', nameEn: 'Portable Bluetooth Mini Speaker 10W', nameBn: 'পোর্টেবল ব্লুটুথ মিনি স্পিকার ১০ ওয়াট', category: 'Audio & Earbuds', brand: 'Awei / Hoco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 680, sellingPrice: 980, wholesalePrice: 840, openingStock: 18, minStock: 4 },

      // Power Banks
      { code: 'MB-420', nameEn: '10000mAh Fast Power Bank (22.5W)', nameBn: '১০০০০ এমএএইচ ফাস্ট পাওয়ার ব্যাংক', category: 'Power Banks', brand: 'Xiaomi / Oraimo', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1180, sellingPrice: 1550, wholesalePrice: 1380, openingStock: 18, minStock: 5 },
      { code: 'MB-421', nameEn: '20000mAh PD Power Bank Dual Output', nameBn: '২০০০০ এমএএইচ পাওয়ার ব্যাংক ডুয়াল পোর্ট', category: 'Power Banks', brand: 'Anker / Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 8 }, purchasePrice: 1850, sellingPrice: 2350, wholesalePrice: 2100, openingStock: 12, minStock: 4 },

      // Cases & Tempered Glass
      { code: 'MB-422', nameEn: '9D Full-Glue Matte Tempered Glass', nameBn: '৯ডি ম্যাট টেম্পার্ড স্ক্রিন প্রটেক্টর', category: 'Cases & Tempered Glass', brand: 'Gorilla', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 45, sellingPrice: 120, wholesalePrice: 80, openingStock: 150, minStock: 30 },
      { code: 'MB-423', nameEn: 'HD Clear Tempered Screen Protector', nameBn: 'এইচডি ক্লিয়ার টেম্পার্ড গ্লাস', category: 'Cases & Tempered Glass', brand: 'Gorilla', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 35, sellingPrice: 100, wholesalePrice: 65, openingStock: 150, minStock: 30 },
      { code: 'MB-424', nameEn: 'Liquid Silicone Shockproof Back Cover', nameBn: 'সিলিকন শকপ্রুফ মোবাইল ব্যাক কভার', category: 'Cases & Tempered Glass', brand: 'Nillkin / Case', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 110, sellingPrice: 220, wholesalePrice: 165, openingStock: 90, minStock: 20 },
      { code: 'MB-425', nameEn: 'Crystal Clear Anti-Yellow MagSafe Case', nameBn: 'ক্রিস্টাল ক্লিয়ার ম্যাগসেফ ব্যাক কভার', category: 'Cases & Tempered Glass', brand: 'Spigen Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 180, sellingPrice: 340, wholesalePrice: 260, openingStock: 50, minStock: 10 },
      { code: 'MB-426', nameEn: 'Metal Ring Camera Lens Protector', nameBn: 'ক্যামেরা লেন্স প্রটেক্টর রিং', category: 'Cases & Tempered Glass', brand: 'LensGuard', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 55, sellingPrice: 150, wholesalePrice: 100, openingStock: 60, minStock: 12 },

      // Storage & OTG
      { code: 'MB-427', nameEn: '32GB MicroSD Memory Card Class 10', nameBn: '৩২ জিবি মেমোরি কার্ড ক্লাস ১০', category: 'Storage & OTG', brand: 'SanDisk', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 290, sellingPrice: 420, wholesalePrice: 360, openingStock: 30, minStock: 8 },
      { code: 'MB-428', nameEn: '64GB MicroSD Memory Card Class 10', nameBn: '৬৪ জিবি মেমোরি কার্ড ক্লাস ১০', category: 'Storage & OTG', brand: 'SanDisk', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 420, sellingPrice: 580, wholesalePrice: 500, openingStock: 30, minStock: 8 },
      { code: 'MB-429', nameEn: '128GB High-Speed Memory Card U3', nameBn: '১২৮ জিবি হাই-স্পিড মেমোরি কার্ড', category: 'Storage & OTG', brand: 'SanDisk', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 780, sellingPrice: 1050, wholesalePrice: 920, openingStock: 20, minStock: 5 },
      { code: 'MB-430', nameEn: '64GB USB 3.2 Metal Pendrive', nameBn: '৬৪ জিবি মেটাল পেনড্রাইভ', category: 'Storage & OTG', brand: 'Transcend / SanDisk', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 440, sellingPrice: 620, wholesalePrice: 530, openingStock: 24, minStock: 6 },
      { code: 'MB-431', nameEn: 'USB-C 3.0 Fast OTG Adapter', nameBn: 'ইউএসবি টাইপ-সি ওটিজি অ্যাডাপ্টার', category: 'Storage & OTG', brand: 'Ugreen', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 65, sellingPrice: 130, wholesalePrice: 95, openingStock: 50, minStock: 10 },
      { code: 'MB-432', nameEn: 'Type-C to 3.5mm Audio Jack Converter', nameBn: 'টাইপ-সি টু ৩.৫ মিমি অডিও কনভার্টার', category: 'Storage & OTG', brand: 'Ugreen', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 120, sellingPrice: 220, wholesalePrice: 170, openingStock: 36, minStock: 8 },

      // Smartwatches & Gadgets
      { code: 'MB-433', nameEn: 'AMOLED Bluetooth Calling Smartwatch', nameBn: 'ব্লুটুথ কলিং অ্যামোলেড স্মার্টওয়াচ', category: 'Smartwatches & Gadgets', brand: 'Haylou / Kieslect', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1950, sellingPrice: 2650, wholesalePrice: 2300, openingStock: 14, minStock: 3 },
      { code: 'MB-434', nameEn: '22mm Silicone Smartwatch Strap', nameBn: '২২ মিমি স্মার্টওয়াচ সিলিকন স্ট্র্যাপ', category: 'Smartwatches & Gadgets', brand: 'Universal', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 95, sellingPrice: 200, wholesalePrice: 145, openingStock: 40, minStock: 10 },
      { code: 'MB-435', nameEn: 'Foldable Metal Phone Desk Stand', nameBn: 'ফোল্ডেবল মেটাল মোবাইল স্ট্যান্ড', category: 'Smartwatches & Gadgets', brand: 'Universal', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 150, sellingPrice: 260, wholesalePrice: 205, openingStock: 36, minStock: 8 },
      { code: 'MB-436', nameEn: 'Selfie Stick Tripod with BT Remote', nameBn: 'ব্লুটুথ সেলফি স্টিক ট্রাইপড স্ট্যান্ড', category: 'Smartwatches & Gadgets', brand: 'K07 / R1', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 290, sellingPrice: 460, wholesalePrice: 380, openingStock: 24, minStock: 6 },
      { code: 'MB-437', nameEn: 'Magnetic Semiconductor Phone Cooler', nameBn: 'গেমিং মোবাইল কুলিং ফ্যান', category: 'Smartwatches & Gadgets', brand: 'Memo / Plextone', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 540, sellingPrice: 790, wholesalePrice: 670, openingStock: 16, minStock: 4 },
      { code: 'MB-438', nameEn: 'Bike Handlebar Waterproof Phone Holder', nameBn: 'বাইক মোবাইল হোল্ডার স্ট্যান্ড', category: 'Smartwatches & Gadgets', brand: 'Motowolf Style', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 280, sellingPrice: 450, wholesalePrice: 365, openingStock: 20, minStock: 5 },
      { code: 'MB-439', nameEn: 'Wireless Collar Microphone (Type-C)', nameBn: 'ওয়্যারলেস কলার মাইক্রোফোন (টাইপ-সি)', category: 'Smartwatches & Gadgets', brand: 'K8 / K9', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 380, sellingPrice: 580, wholesalePrice: 480, openingStock: 18, minStock: 4 },
      { code: 'MB-440', nameEn: 'Android Smartphone 4GB/64GB Entry 4G', nameBn: 'অ্যান্ড্রয়েড স্মার্টফোন ৪জিবি/৬৪জিবি', category: 'Smartphones & Phones', brand: 'Itel / Symphony', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 8600, sellingPrice: 9990, wholesalePrice: 9300, openingStock: 10, minStock: 2 },
      { code: 'MB-441', nameEn: '10W Standard Mobile Wall Charger + Cable', nameBn: '১০ ওয়াট মোবাইল চার্জার ও ক্যাবল সেট', category: 'Chargers & Adapters', brand: 'Oraimo / Symphony', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 185, sellingPrice: 290, wholesalePrice: 235, openingStock: 48, minStock: 10 },
      { code: 'MB-442', nameEn: '45W Super Fast USB-C PD Charger Adapter', nameBn: '৪৫ ওয়াট সুপার ফাস্ট টাইপ-সি চার্জার', category: 'Chargers & Adapters', brand: 'Samsung / Anker', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 950, sellingPrice: 1350, wholesalePrice: 1150, openingStock: 18, minStock: 4 },
      { code: 'MB-443', nameEn: '3-in-1 Multi Charging USB Cable (C/Lightning/Micro)', nameBn: 'থ্রি-ইন-ওয়ান মাল্টি চার্জিং ডাটা ক্যাবল', category: 'Data Cables', brand: 'Baseus / Hoco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 165, sellingPrice: 280, wholesalePrice: 220, openingStock: 40, minStock: 10 },
      { code: 'MB-444', nameEn: 'Over-Ear Wireless Bluetooth Headphone', nameBn: 'ব্লুটুথ ওভার-ইয়ার ওয়্যারলেস হেডফোন', category: 'Audio & Earbuds', brand: 'Havit / Hoco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 1150, sellingPrice: 1590, wholesalePrice: 1380, openingStock: 14, minStock: 3 },
      { code: 'MB-445', nameEn: 'Privacy Anti-Spy Matte Tempered Glass', nameBn: 'প্রাইভেসি অ্যান্টি-স্পাই টেম্পার্ড গ্লাস', category: 'Cases & Tempered Glass', brand: 'Gorilla', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 75, sellingPrice: 180, wholesalePrice: 125, openingStock: 100, minStock: 20 },
      { code: 'MB-446', nameEn: 'UV Curved Edge Screen Tempered Glass', nameBn: 'ইউভি কার্ভড ডিসপ্লে টেম্পার্ড গ্লাস', category: 'Cases & Tempered Glass', brand: 'UV Guard', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 160, sellingPrice: 350, wholesalePrice: 250, openingStock: 40, minStock: 10 },
      { code: 'MB-447', nameEn: 'Leather Flip Wallet Phone Cover', nameBn: 'লেদার ফ্লিপ ওয়ালেট মোবাইল কভার', category: 'Cases & Tempered Glass', brand: 'Classic Case', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 185, sellingPrice: 350, wholesalePrice: 265, openingStock: 36, minStock: 8 },
      { code: 'MB-448', nameEn: 'Original Button Phone Battery (BL-5C / 4U)', nameBn: 'বাটন ফোনের অরিজিনাল ব্যাটারি (BL-5C)', category: 'Power Banks', brand: 'Symphony / Nokia', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 165, sellingPrice: 280, wholesalePrice: 220, openingStock: 40, minStock: 10 },
      { code: 'MB-449', nameEn: 'Smartphone Replacement Li-Po Battery 5000mAh', nameBn: 'স্মার্টফোন অরিজিনাল রিপ্লেসমেন্ট ব্যাটারি', category: 'Power Banks', brand: 'Original OEM', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 720, sellingPrice: 1050, wholesalePrice: 880, openingStock: 20, minStock: 5 },
      { code: 'MB-450', nameEn: 'All-in-One USB SD/TF Memory Card Reader', nameBn: 'ইউএসবি ও টাইপ-সি মেমোরি কার্ড রিডার', category: 'Storage & OTG', brand: 'Ugreen / Standard', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 85, sellingPrice: 160, wholesalePrice: 120, openingStock: 40, minStock: 10 },
      { code: 'MB-451', nameEn: 'SIM Ejector Pin & Nano-to-Standard Adapter Kit', nameBn: 'সিম অ্যাডাপ্টার ও ইজেক্টর পিন কিট', category: 'Storage & OTG', brand: 'Universal', baseUnit: 'Packet', unitConversions: { Packet: 1, Box: 50 }, purchasePrice: 25, sellingPrice: 60, wholesalePrice: 40, openingStock: 80, minStock: 15 },
      { code: 'MB-452', nameEn: '15W Magnetic Wireless Charging Pad', nameBn: '১৫ ওয়াট ম্যাগনেটিক ওয়্যারলেস চার্জার প্যাড', category: 'Chargers & Adapters', brand: 'Baseus', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 680, sellingPrice: 990, wholesalePrice: 840, openingStock: 14, minStock: 3 },
      { code: 'MB-453', nameEn: 'Mobile Screen Cleaning Spray & Fiber Cloth', nameBn: 'মোবাইল স্ক্রিন ক্লিনিং স্প্রে ও কাপড়', category: 'Cases & Tempered Glass', brand: 'CleanTech', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 75, sellingPrice: 150, wholesalePrice: 110, openingStock: 36, minStock: 8 },
      { code: 'MB-454', nameEn: 'Gaming Thumb Finger Sleeves (2-Pair Pack)', nameBn: 'মোবাইল গেমিং ফিঙ্গার স্লিভস (২ জোড়া)', category: 'Smartwatches & Gadgets', brand: 'Memo', baseUnit: 'Packet', unitConversions: { Packet: 1, Box: 30 }, purchasePrice: 55, sellingPrice: 120, wholesalePrice: 85, openingStock: 50, minStock: 12 },
    ],
  },

  electric_shop: {
    key: 'electric_shop',
    labelEn: 'Electric & Hardware Store',
    labelBn: 'ইলেকট্রিক ও হার্ডওয়্যার শপ',
    descriptionEn:
      'Complete electrical & hardware catalog: LED bulbs, tube lights, ceiling/table fans, copper cables, switchboards, breakers, holders, PVC pipes & hand tools.',
    descriptionBn:
      'সম্পূর্ণ ইলেকট্রিক ও হার্ডওয়্যার তালিকা: এলইডি বাল্ব, টিউব লাইট, ফ্যান, কপার তারের কয়েল, সুইচ বোর্ড, ব্রেকার, হোল্ডার, পাইপ ও টুলস।',
    defaultBaseUnit: 'PCS',
    suggestedCategories: [
      'LED Lighting',
      'Fans & Appliances',
      'Cables & Wires',
      'Switches & Sockets',
      'Breakers & Distribution',
      'Hardware, Pipes & Tools',
    ],
    items: [
      // LED Lighting
      { code: 'EL-501', nameEn: 'LED Bulb 5W Warm/Daylight', nameBn: 'এলইডি বাল্ব ৫ ওয়াট', category: 'LED Lighting', brand: 'Walton / Click', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10, CTN: 50 }, purchasePrice: 72, sellingPrice: 105, wholesalePrice: 88, openingStock: 100, minStock: 20 },
      { code: 'EL-502', nameEn: 'LED Bulb 9W Daylight (B22 Pin)', nameBn: 'এলইডি বাল্ব ৯ ওয়াট (পিন হোল্ডার)', category: 'LED Lighting', brand: 'Walton / Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10, CTN: 50 }, purchasePrice: 95, sellingPrice: 135, wholesalePrice: 118, openingStock: 120, minStock: 25 },
      { code: 'EL-503', nameEn: 'LED Bulb 15W High Lumen', nameBn: 'এলইডি বাল্ব ১৫ ওয়াট', category: 'LED Lighting', brand: 'Walton / Click', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10, CTN: 40 }, purchasePrice: 155, sellingPrice: 210, wholesalePrice: 185, openingStock: 80, minStock: 15 },
      { code: 'EL-504', nameEn: 'LED Bulb 24W Jumbo Daylight', nameBn: 'এলইডি বাল্ব ২৪ ওয়াট জাম্বো', category: 'LED Lighting', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10, CTN: 30 }, purchasePrice: 245, sellingPrice: 325, wholesalePrice: 290, openingStock: 40, minStock: 10 },
      { code: 'EL-505', nameEn: 'LED Tube Light 4 Feet 20W Complete', nameBn: 'এলইডি টিউব লাইট ৪ ফুট ২০ ওয়াট', category: 'LED Lighting', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 20 }, purchasePrice: 245, sellingPrice: 330, wholesalePrice: 290, openingStock: 40, minStock: 10 },
      { code: 'EL-506', nameEn: 'Emergency Rechargeable LED Light AC/DC 12W', nameBn: 'এসি/ডিসি চার্জার এলইডি বাল্ব ১২ ওয়াট', category: 'LED Lighting', brand: 'Click / Walton', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 240, sellingPrice: 340, wholesalePrice: 295, openingStock: 50, minStock: 10 },
      { code: 'EL-507', nameEn: '18W Round LED Ceiling Panel Light', nameBn: '১৮ ওয়াট রাউন্ড সিলিং প্যানেল লাইট', category: 'LED Lighting', brand: 'Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 20 }, purchasePrice: 260, sellingPrice: 360, wholesalePrice: 315, openingStock: 36, minStock: 8 },
      { code: 'EL-508', nameEn: '50W Waterproof LED Flood Light', nameBn: '৫০ ওয়াট ওয়াটারপ্রুফ ফ্লাড লাইট', category: 'LED Lighting', brand: 'Walton', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 10 }, purchasePrice: 540, sellingPrice: 750, wholesalePrice: 650, openingStock: 18, minStock: 4 },

      // Fans & Appliances
      { code: 'EL-509', nameEn: 'High-Speed Ceiling Fan 56 Inch', nameBn: 'হাই-স্পিড সিলিং ফ্যান ৫৬ ইঞ্চি', category: 'Fans & Appliances', brand: 'BRB / Walton', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 3 }, purchasePrice: 2650, sellingPrice: 3250, wholesalePrice: 2950, openingStock: 18, minStock: 3 },
      { code: 'EL-510', nameEn: 'Rechargeable 12-Inch Table Fan AC/DC', nameBn: 'চার্জার টেবিল ফ্যান ১২ ইঞ্চি এসি/ডিসি', category: 'Fans & Appliances', brand: 'Walton / Click', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 4 }, purchasePrice: 2950, sellingPrice: 3650, wholesalePrice: 3300, openingStock: 12, minStock: 3 },
      { code: 'EL-511', nameEn: 'Kitchen Exhaust Fan 8 Inch', nameBn: 'এক্সজস্ট ফ্যান ৮ ইঞ্চি', category: 'Fans & Appliances', brand: 'Click', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 6 }, purchasePrice: 820, sellingPrice: 1080, wholesalePrice: 950, openingStock: 16, minStock: 4 },
      { code: 'EL-512', nameEn: 'Wireless Remote Calling Door Bell', nameBn: 'রিমোট কলিং ডোর বেল', category: 'Fans & Appliances', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 260, sellingPrice: 380, wholesalePrice: 320, openingStock: 24, minStock: 6 },
      { code: 'EL-513', nameEn: '1200W Dry Electric Iron', nameBn: '১২০০ ওয়াট ইলেকট্রিক আয়রন (ইস্ত্রি)', category: 'Fans & Appliances', brand: 'Miyako / Walton', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 10 }, purchasePrice: 720, sellingPrice: 980, wholesalePrice: 850, openingStock: 15, minStock: 3 },

      // Cables & Wires
      { code: 'EL-514', nameEn: 'BRB Pure Copper Wire 1.0 rm (90m Coil)', nameBn: 'বিআরবি কপার তার ১.০ আরএম (৯০ মিটার কয়েল)', category: 'Cables & Wires', brand: 'BRB Cable', baseUnit: 'Roll', unitConversions: { Roll: 1, Meter: 0.0111 }, purchasePrice: 1680, sellingPrice: 1980, wholesalePrice: 1850, openingStock: 20, minStock: 4 },
      { code: 'EL-515', nameEn: 'BRB Pure Copper Wire 1.5 rm (90m Coil)', nameBn: 'বিআরবি কপার তার ১.৫ আরএম (৯০ মিটার কয়েল)', category: 'Cables & Wires', brand: 'BRB Cable', baseUnit: 'Roll', unitConversions: { Roll: 1, Meter: 0.0111 }, purchasePrice: 2350, sellingPrice: 2750, wholesalePrice: 2580, openingStock: 18, minStock: 4 },
      { code: 'EL-516', nameEn: 'BBS Pure Copper Wire 2.5 rm (90m Coil)', nameBn: 'বিবিএস কপার তার ২.৫ আরএম (৯০ মিটার কয়েল)', category: 'Cables & Wires', brand: 'BBS Cable', baseUnit: 'Roll', unitConversions: { Roll: 1, Meter: 0.0111 }, purchasePrice: 3750, sellingPrice: 4300, wholesalePrice: 4050, openingStock: 14, minStock: 4 },
      { code: 'EL-517', nameEn: 'Flexible 2-Core Parallel Wire (90m Coil)', nameBn: 'ফ্লেক্সিবল টু-কোর প্যারালাল তার (৯০ মিটার)', category: 'Cables & Wires', brand: 'Partex / BRB', baseUnit: 'Roll', unitConversions: { Roll: 1, Meter: 0.0111 }, purchasePrice: 1450, sellingPrice: 1780, wholesalePrice: 1620, openingStock: 16, minStock: 4 },

      // Switches & Sockets
      { code: 'EL-518', nameEn: '1-Gang Modular Switch', nameBn: '১ গ্যাং মডিউলার সুইচ', category: 'Switches & Sockets', brand: 'Click / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 62, sellingPrice: 95, wholesalePrice: 78, openingStock: 100, minStock: 20 },
      { code: 'EL-519', nameEn: '2-Gang Modular Switch Board', nameBn: '২ গ্যাং মডিউলার সুইচ বোর্ড', category: 'Switches & Sockets', brand: 'Click / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 98, sellingPrice: 145, wholesalePrice: 120, openingStock: 80, minStock: 15 },
      { code: 'EL-520', nameEn: '4-Gang Modular Switch Board', nameBn: '৪ গ্যাং মডিউলার সুইচ বোর্ড', category: 'Switches & Sockets', brand: 'Click / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 165, sellingPrice: 240, wholesalePrice: 205, openingStock: 60, minStock: 12 },
      { code: 'EL-521', nameEn: '5-Pin Universal Power Socket 16A', nameBn: '৫-পিন পাওয়ার সকেট ১৬ অ্যাম্পিয়ার', category: 'Switches & Sockets', brand: 'Click', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 145, sellingPrice: 210, wholesalePrice: 180, openingStock: 60, minStock: 12 },
      { code: 'EL-522', nameEn: 'Combined 16A Power Switch & Socket', nameBn: 'কম্বাইন্ড ১৬ অ্যাম্পিয়ার এসি/ফ্রিজ সকেট', category: 'Switches & Sockets', brand: 'Click / Walton', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 235, sellingPrice: 340, wholesalePrice: 290, openingStock: 40, minStock: 10 },
      { code: 'EL-523', nameEn: '4-Socket Multi-Plug Extension 3 Meter', nameBn: '৪ সকেট মাল্টিপ্লাগ এক্সটেনশন ৩ মিটার', category: 'Switches & Sockets', brand: 'Walton / Click', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 20 }, purchasePrice: 280, sellingPrice: 390, wholesalePrice: 340, openingStock: 45, minStock: 10 },
      { code: 'EL-524', nameEn: 'Rotary Fan Regulator / Dimmer Switch', nameBn: 'ফ্যান রেগুলেটর ডিমার সুইচ', category: 'Switches & Sockets', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 155, sellingPrice: 225, wholesalePrice: 190, openingStock: 45, minStock: 10 },
      { code: 'EL-525', nameEn: 'Batten / Pendant Bulb Holder Heavy', nameBn: 'ব্যাটেন ও পেন্ডেন্ট বাল্ব হোল্ডার', category: 'Switches & Sockets', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 38, sellingPrice: 65, wholesalePrice: 52, openingStock: 120, minStock: 25 },
      { code: 'EL-526', nameEn: '3-Pin Heavy Duty 16A Top Plug', nameBn: '৩-পিন হেভি ডিউটি টপ প্লাগ', category: 'Switches & Sockets', brand: 'Superstar', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 52, sellingPrice: 85, wholesalePrice: 68, openingStock: 80, minStock: 15 },
      { code: 'EL-527', nameEn: 'PVC Surface Switch Box (3x3 Inch)', nameBn: 'পিভিসি সুইচ বক্স (৩×৩ ইঞ্চি)', category: 'Switches & Sockets', brand: 'RFL', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 18, sellingPrice: 30, wholesalePrice: 24, openingStock: 150, minStock: 30 },

      // Breakers & Distribution
      { code: 'EL-528', nameEn: 'MCB Circuit Breaker 16A Single Pole', nameBn: 'এমসিবি সার্কিট ব্রেকার ১৬ অ্যাম্পিয়ার', category: 'Breakers & Distribution', brand: 'ABB / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 195, sellingPrice: 290, wholesalePrice: 245, openingStock: 36, minStock: 8 },
      { code: 'EL-529', nameEn: 'MCB Circuit Breaker 32A Single Pole', nameBn: 'এমসিবি সার্কিট ব্রেকার ৩২ অ্যাম্পিয়ার', category: 'Breakers & Distribution', brand: 'ABB / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 210, sellingPrice: 310, wholesalePrice: 265, openingStock: 36, minStock: 8 },
      { code: 'EL-530', nameEn: 'MCB Circuit Breaker 63A Double Pole', nameBn: 'এমসিবি ডাবল পোল মেইন ব্রেকার ৬৩ অ্যাম্পিয়ার', category: 'Breakers & Distribution', brand: 'ABB / Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 6 }, purchasePrice: 440, sellingPrice: 620, wholesalePrice: 530, openingStock: 24, minStock: 6 },
      { code: 'EL-531', nameEn: '8-Way Metal Distribution Box (DB)', nameBn: '৮-ওয়ে ডিস্ট্রিবিউশন (ডিবি) বক্স', category: 'Breakers & Distribution', brand: 'Energypac', baseUnit: 'PCS', unitConversions: { PCS: 1, CTN: 10 }, purchasePrice: 520, sellingPrice: 740, wholesalePrice: 630, openingStock: 16, minStock: 4 },

      // Hardware, Pipes & Tools
      { code: 'EL-532', nameEn: 'PVC Black Insulation Tape Roll', nameBn: 'পিভিসি ইলেকট্রিক ইনসুলেশন টেপ', category: 'Hardware, Pipes & Tools', brand: 'Osaka', baseUnit: 'Roll', unitConversions: { Roll: 1, Box: 10 }, purchasePrice: 18, sellingPrice: 35, wholesalePrice: 25, openingStock: 200, minStock: 40 },
      { code: 'EL-533', nameEn: 'PVC Electrical Conduit Pipe 3/4" (10ft)', nameBn: 'পিভিসি ইলেকট্রিক পাইপ ৩/৪ ইঞ্চি (১০ ফুট)', category: 'Hardware, Pipes & Tools', brand: 'RFL', baseUnit: 'PCS', unitConversions: { PCS: 1, Bundle: 25 }, purchasePrice: 65, sellingPrice: 95, wholesalePrice: 80, openingStock: 100, minStock: 20 },
      { code: 'EL-534', nameEn: 'Cable Clip Nail Pack (8mm 100pcs)', nameBn: 'তারের ক্লিপ প্যাক ৮ মিমি (১০০ পিস)', category: 'Hardware, Pipes & Tools', brand: 'Standard', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 50 }, purchasePrice: 28, sellingPrice: 50, wholesalePrice: 38, openingStock: 80, minStock: 15 },
      { code: 'EL-535', nameEn: 'Neon Electrical Tester Screwdriver', nameBn: 'ইলেকট্রিক টেস্টার স্ক্রু-ড্রাইভার', category: 'Hardware, Pipes & Tools', brand: 'Ingco', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 45, sellingPrice: 80, wholesalePrice: 62, openingStock: 60, minStock: 12 },
      { code: 'EL-536', nameEn: '8-Inch Insulated Combination Pliers', nameBn: '৮ ইঞ্চি ইনসুলেটেড প্লায়ার্স (প্লাস)', category: 'Hardware, Pipes & Tools', brand: 'Ingco / Total', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 280, sellingPrice: 420, wholesalePrice: 350, openingStock: 24, minStock: 6 },
      { code: 'EL-537', nameEn: 'Star & Flat Reversible Screwdriver', nameBn: 'টু-ইন-ওয়ান স্টার/ফ্ল্যাট স্ক্রু-ড্রাইভার', category: 'Hardware, Pipes & Tools', brand: 'Ingco', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 120, sellingPrice: 190, wholesalePrice: 155, openingStock: 36, minStock: 8 },
      { code: 'EL-538', nameEn: '40W Electric Soldering Iron Kit', nameBn: '৪০ ওয়াট সোল্ডারিং আয়রন (তাতাল)', category: 'Hardware, Pipes & Tools', brand: 'Ingco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 240, sellingPrice: 350, wholesalePrice: 300, openingStock: 20, minStock: 5 },
      { code: 'EL-539', nameEn: 'Royal Bolt & Wall Screw Assortment Box', nameBn: 'রয়্যাল প্লাগ ও স্ক্রু সেট', category: 'Hardware, Pipes & Tools', brand: 'Hardware Pro', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 20 }, purchasePrice: 65, sellingPrice: 110, wholesalePrice: 85, openingStock: 50, minStock: 10 },
      { code: 'EL-540', nameEn: '16-Oz Steel Claw Hammer', nameBn: 'স্টিল হাতুড়ি (ক্ল হ্যামার)', category: 'Hardware, Pipes & Tools', brand: 'Total', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 260, sellingPrice: 380, wholesalePrice: 320, openingStock: 18, minStock: 4 },
      { code: 'EL-541', nameEn: 'Heavy Duty Padlock 50mm Brass', nameBn: '৫০ মিমি পিতলের ভারী তালা', category: 'Hardware, Pipes & Tools', brand: 'Globe / Yale', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 185, sellingPrice: 280, wholesalePrice: 230, openingStock: 36, minStock: 8 },
      { code: 'EL-542', nameEn: '10-Meter Heavy Measuring Tape', nameBn: '১০ মিটার মেজারিং ফিতা (টেপ)', category: 'Hardware, Pipes & Tools', brand: 'Ingco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 12 }, purchasePrice: 165, sellingPrice: 250, wholesalePrice: 210, openingStock: 24, minStock: 6 },
    ],
  },

  pharmacy: {
    key: 'pharmacy',
    labelEn: 'Pharmacy & Healthcare',
    labelBn: 'ফার্মেসি ও হেলথকেয়ার',
    descriptionEn:
      'Complete pharmacy catalog: essential tablets/capsules, gastric & allergy relief, syrups, ORS saline, vitamins, first aid, antiseptic, devices & baby/hygiene care.',
    descriptionBn:
      'সম্পূর্ণ ফার্মেসি তালিকা: প্রয়োজনীয় ট্যাবলেট, গ্যাস্ট্রিক ও অ্যালার্জি ওষুধ, সিরাপ, স্যালাইন, ভিটামিন, ফার্স্ট-এইড, মেডিকেল ডিভাইস ও ডায়াপার/হাইজিন।',
    defaultBaseUnit: 'PCS',
    suggestedCategories: [
      'Pain, Fever & Allergy',
      'Gastric & Digestive',
      'Syrups & Oral Saline',
      'Vitamins & Supplements',
      'First Aid & Antiseptic',
      'Medical Devices',
      'Baby & Feminine Care',
    ],
    items: [
      // Pain, Fever & Allergy
      { code: 'PH-601', nameEn: 'Paracetamol 500mg Tablet (10s Strip)', nameBn: 'প্যারাসিটামল ৫০০ মিগ্রা (১০ পিসের পাতা)', category: 'Pain, Fever & Allergy', brand: 'Beximco / Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 50 }, purchasePrice: 10, sellingPrice: 12, wholesalePrice: 11, openingStock: 250, minStock: 50 },
      { code: 'PH-602', nameEn: 'Napa Extra 500mg+65mg (10s Strip)', nameBn: 'নাপা এক্সট্রা ট্যাবলেট (১০ পিস পাতা)', category: 'Pain, Fever & Allergy', brand: 'Beximco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 30 }, purchasePrice: 21, sellingPrice: 25, wholesalePrice: 23, openingStock: 180, minStock: 30 },
      { code: 'PH-603', nameEn: 'Ace Plus Paracetamol+Caffeine (10s Strip)', nameBn: 'এইস প্লাস ট্যাবলেট (১০ পিস পাতা)', category: 'Pain, Fever & Allergy', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 30 }, purchasePrice: 21, sellingPrice: 25, wholesalePrice: 23, openingStock: 150, minStock: 30 },
      { code: 'PH-604', nameEn: 'Cetirizine 10mg Anti-Allergy (10s Strip)', nameBn: 'সেটিরিজিন ১০ মিগ্রা (অ্যালার্জির ওষুধ)', category: 'Pain, Fever & Allergy', brand: 'Square / Incepta', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 30 }, purchasePrice: 25, sellingPrice: 30, wholesalePrice: 27.5, openingStock: 120, minStock: 25 },
      { code: 'PH-605', nameEn: 'Fexofenadine 120mg (Fexo 10s Strip)', nameBn: 'ফেক্সো ১২০ মিগ্রা ট্যাবলেট (১০ পিস পাতা)', category: 'Pain, Fever & Allergy', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 68, sellingPrice: 80, wholesalePrice: 74, openingStock: 80, minStock: 20 },
      { code: 'PH-606', nameEn: 'Montelukast 10mg Tablet (10s Strip)', nameBn: 'মন্টেলুকাস্ট ১০ মিগ্রা ট্যাবলেট (১০ পিস)', category: 'Pain, Fever & Allergy', brand: 'Beximco / Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 135, sellingPrice: 160, wholesalePrice: 148, openingStock: 60, minStock: 12 },

      // Gastric & Digestive
      { code: 'PH-607', nameEn: 'Omeprazole 20mg Capsule (Seclo 10s Strip)', nameBn: 'সেকলো ২০ মিগ্রা ক্যাপসুল (১০ পিস পাতা)', category: 'Gastric & Digestive', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 51, sellingPrice: 60, wholesalePrice: 55, openingStock: 180, minStock: 30 },
      { code: 'PH-608', nameEn: 'Esomeprazole 20mg Tablet (Sergel 10s Strip)', nameBn: 'সারজেল ২০ মিগ্রা ট্যাবলেট (১০ পিস পাতা)', category: 'Gastric & Digestive', brand: 'Healthcare', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 15 }, purchasePrice: 59, sellingPrice: 70, wholesalePrice: 64, openingStock: 180, minStock: 30 },
      { code: 'PH-609', nameEn: 'Pantoprazole 20mg (Pantonic 10s Strip)', nameBn: 'প্যান্টোনিক্স ২০ মিগ্রা (১০ পিস পাতা)', category: 'Gastric & Digestive', brand: 'Incepta', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 15 }, purchasePrice: 59, sellingPrice: 70, wholesalePrice: 64, openingStock: 120, minStock: 20 },
      { code: 'PH-610', nameEn: 'Domperidone 10mg (Motigut 10s Strip)', nameBn: 'মোটিগাট ১০ মিগ্রা ট্যাবলেট (১০ পিস)', category: 'Gastric & Digestive', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 30, sellingPrice: 35, wholesalePrice: 32, openingStock: 100, minStock: 20 },
      { code: 'PH-611', nameEn: 'Antacid Max Chewable Tablet (10s Strip)', nameBn: 'অ্যান্টাসিড চুষে খাওয়ার ট্যাবলেট', category: 'Gastric & Digestive', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 30 }, purchasePrice: 17, sellingPrice: 20, wholesalePrice: 18.5, openingStock: 120, minStock: 25 },

      // Syrups & Oral Saline
      { code: 'PH-612', nameEn: 'SMC Orsaline-N Packet (Single)', nameBn: 'এসএমসি ওরস্যালাইন-এন প্যাকেট', category: 'Syrups & Oral Saline', brand: 'SMC', baseUnit: 'Packet', unitConversions: { Packet: 1, Box: 25 }, purchasePrice: 4.8, sellingPrice: 6, wholesalePrice: 5.5, openingStock: 400, minStock: 60 },
      { code: 'PH-613', nameEn: 'SMC Tasty Saline (Mango/Orange)', nameBn: 'এসএমসি টেস্টি স্যালাইন', category: 'Syrups & Oral Saline', brand: 'SMC', baseUnit: 'Packet', unitConversions: { Packet: 1, Box: 25 }, purchasePrice: 5.2, sellingPrice: 7, wholesalePrice: 6.2, openingStock: 250, minStock: 50 },
      { code: 'PH-614', nameEn: 'Antacid Plus Suspension 200ml', nameBn: 'অ্যান্টাসিড প্লাস সিরাপ ২০০ মিলি', category: 'Syrups & Oral Saline', brand: 'Square', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 78, sellingPrice: 95, wholesalePrice: 88, openingStock: 40, minStock: 10 },
      { code: 'PH-615', nameEn: 'Adovas Herbal Cough Syrup 100ml', nameBn: 'অ্যাডোভাস কাশির সিরাপ ১০০ মিলি', category: 'Syrups & Oral Saline', brand: 'Square', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 72, sellingPrice: 85, wholesalePrice: 79, openingStock: 48, minStock: 10 },
      { code: 'PH-616', nameEn: 'Tusca / Basok Cough Syrup 100ml', nameBn: 'টাস্কা / বাসক কাশির সিরাপ ১০০ মিলি', category: 'Syrups & Oral Saline', brand: 'Square / Acme', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 82, sellingPrice: 100, wholesalePrice: 92, openingStock: 36, minStock: 8 },
      { code: 'PH-617', nameEn: 'Napa Pediatric Paracetamol Syrup 60ml', nameBn: 'বাচ্চাদের নাপা সিরাপ ৬০ মিলি', category: 'Syrups & Oral Saline', brand: 'Beximco', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 29, sellingPrice: 35, wholesalePrice: 32, openingStock: 60, minStock: 12 },

      // Vitamins & Supplements
      { code: 'PH-618', nameEn: 'Vitamin C 250mg Chewable (Ceevit 10s)', nameBn: 'সিভিট ভিটামিন সি ২৫০ মিগ্রা (১০ পিস)', category: 'Vitamins & Supplements', brand: 'Square', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 25 }, purchasePrice: 16, sellingPrice: 20, wholesalePrice: 18, openingStock: 150, minStock: 30 },
      { code: 'PH-619', nameEn: 'Vitamin B-Complex (Bextram/B-50 10s)', nameBn: 'ভিটামিন বি-কমপ্লেক্স (১০ পিস পাতা)', category: 'Vitamins & Supplements', brand: 'Beximco', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 20 }, purchasePrice: 22, sellingPrice: 28, wholesalePrice: 25, openingStock: 100, minStock: 20 },
      { code: 'PH-620', nameEn: 'Calcium 500mg + Vitamin D3 (15s Strip)', nameBn: 'ক্যালসিয়াম + ভিটামিন ডি৩ ট্যাবলেট', category: 'Vitamins & Supplements', brand: 'Square / Incepta', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 102, sellingPrice: 120, wholesalePrice: 112, openingStock: 60, minStock: 12 },
      { code: 'PH-621', nameEn: 'Zinc Sulfate Syrup 100ml (Baby)', nameBn: 'জিঙ্ক সালফেট সিরাপ ১০০ মিলি', category: 'Vitamins & Supplements', brand: 'Square', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 46, sellingPrice: 55, wholesalePrice: 50, openingStock: 40, minStock: 10 },
      { code: 'PH-622', nameEn: 'GlaxoD Glucose Energy Powder 400g', nameBn: 'গ্লুকোজ এনার্জি পাউডার ৪০০ গ্রাম', category: 'Vitamins & Supplements', brand: 'Glaxo', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 24 }, purchasePrice: 148, sellingPrice: 180, wholesalePrice: 168, openingStock: 36, minStock: 8 },

      // First Aid & Antiseptic
      { code: 'PH-623', nameEn: '3-Ply Surgical Face Mask (50pcs Box)', nameBn: 'থ্রি-প্লাই সার্জিক্যাল মাস্ক (৫০ পিস বক্স)', category: 'First Aid & Antiseptic', brand: 'MediCare', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 40 }, purchasePrice: 95, sellingPrice: 140, wholesalePrice: 120, openingStock: 40, minStock: 10 },
      { code: 'PH-624', nameEn: 'Alcohol Hand Sanitizer 250ml', nameBn: 'হ্যান্ড স্যানিটাইজার ২৫০ মিলি', category: 'First Aid & Antiseptic', brand: 'Hexisol', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 110, sellingPrice: 145, wholesalePrice: 130, openingStock: 36, minStock: 8 },
      { code: 'PH-625', nameEn: 'Savlon Antiseptic Liquid 500ml', nameBn: 'স্যাভলন অ্যান্টিসেপটিক লিকুইড ৫০০ মিলি', category: 'First Aid & Antiseptic', brand: 'ACI', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 12 }, purchasePrice: 145, sellingPrice: 180, wholesalePrice: 165, openingStock: 30, minStock: 6 },
      { code: 'PH-626', nameEn: 'Povidone-Iodine Antiseptic Solution 100ml', nameBn: 'পভিসেপ / ভায়োডিন অ্যান্টিসেপটিক ১০০ মিলি', category: 'First Aid & Antiseptic', brand: 'Jayson', baseUnit: 'Bottle', unitConversions: { Bottle: 1, CTN: 24 }, purchasePrice: 68, sellingPrice: 85, wholesalePrice: 76, openingStock: 36, minStock: 8 },
      { code: 'PH-627', nameEn: 'Absorbent Surgical Cotton Roll 100g', nameBn: 'সার্জিক্যাল তুলা (কটন রোল) ১০০ গ্রাম', category: 'First Aid & Antiseptic', brand: 'SafeCare', baseUnit: 'Roll', unitConversions: { Roll: 1, Dozen: 12 }, purchasePrice: 42, sellingPrice: 65, wholesalePrice: 54, openingStock: 48, minStock: 10 },
      { code: 'PH-628', nameEn: 'Cotton Bandage Roll 4 Inch', nameBn: 'কটন ব্যান্ডেজ রোল ৪ ইঞ্চি', category: 'First Aid & Antiseptic', brand: 'SafeCare', baseUnit: 'Roll', unitConversions: { Roll: 1, Dozen: 12 }, purchasePrice: 22, sellingPrice: 35, wholesalePrice: 28, openingStock: 80, minStock: 15 },
      { code: 'PH-629', nameEn: 'Adhesive Band-Aid Strips (20s Box)', nameBn: 'ব্যান্ড-এইড স্ট্রিপ ২০ পিস বক্স', category: 'First Aid & Antiseptic', brand: 'OneTouch', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 24 }, purchasePrice: 45, sellingPrice: 70, wholesalePrice: 58, openingStock: 50, minStock: 10 },
      { code: 'PH-630', nameEn: 'Disposable 5ml Sterile Syringe (Box/PCS)', nameBn: 'ডিসপোজেবল ৫ মিলি সিরিঞ্জ', category: 'First Aid & Antiseptic', brand: 'JMI', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 100 }, purchasePrice: 7, sellingPrice: 12, wholesalePrice: 9, openingStock: 200, minStock: 40 },
      { code: 'PH-631', nameEn: 'Surgical Micropore Paper Tape 1 Inch', nameBn: 'মাইক্রোপোর সার্জিক্যাল টেপ ১ ইঞ্চি', category: 'First Aid & Antiseptic', brand: '3M Style', baseUnit: 'Roll', unitConversions: { Roll: 1, Box: 12 }, purchasePrice: 38, sellingPrice: 60, wholesalePrice: 48, openingStock: 48, minStock: 10 },

      // Medical Devices
      { code: 'PH-632', nameEn: 'Digital Clinical Thermometer', nameBn: 'ডিজিটাল ক্লিনিক্যাল থার্মোমিটার', category: 'Medical Devices', brand: 'Omron / Rossmax', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 155, sellingPrice: 230, wholesalePrice: 195, openingStock: 24, minStock: 6 },
      { code: 'PH-633', nameEn: 'Automatic Digital BP Monitor', nameBn: 'ডিজিটাল ব্লাড প্রেসার মেশিন', category: 'Medical Devices', brand: 'Omron', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 2650, sellingPrice: 3350, wholesalePrice: 3000, openingStock: 8, minStock: 2 },
      { code: 'PH-634', nameEn: 'Digital Blood Sugar Glucometer Kit', nameBn: 'ডিজিটাল গ্লুকোমিটার (ডায়াবেটিস মাপার যন্ত্র)', category: 'Medical Devices', brand: 'Accu-Chek / VivaChek', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 980, sellingPrice: 1350, wholesalePrice: 1180, openingStock: 12, minStock: 3 },
      { code: 'PH-635', nameEn: 'Glucometer Blood Test Strips (25s Box)', nameBn: 'ডায়াবেটিস টেস্ট স্ট্রিপ (২৫ পিস বক্স)', category: 'Medical Devices', brand: 'VivaChek', baseUnit: 'Box', unitConversions: { Box: 1, CTN: 20 }, purchasePrice: 360, sellingPrice: 480, wholesalePrice: 420, openingStock: 24, minStock: 6 },
      { code: 'PH-636', nameEn: 'Fingertip Pulse Oximeter', nameBn: 'পালস অক্সিমিটার', category: 'Medical Devices', brand: 'Jumper / Rossmax', baseUnit: 'PCS', unitConversions: { PCS: 1, Box: 10 }, purchasePrice: 650, sellingPrice: 950, wholesalePrice: 800, openingStock: 12, minStock: 3 },
      { code: 'PH-637', nameEn: 'Compressor Nebulizer Machine', nameBn: 'নেবুলাইজার মেশিন', category: 'Medical Devices', brand: 'Omron / Getwell', baseUnit: 'PCS', unitConversions: { PCS: 1 }, purchasePrice: 1650, sellingPrice: 2250, wholesalePrice: 1950, openingStock: 8, minStock: 2 },

      // Baby & Feminine Care
      { code: 'PH-638', nameEn: 'Baby Diaper Pants Medium (30pcs Pack)', nameBn: 'বেবি ডায়াপার প্যান্ট এম সাইজ (৩০ পিস)', category: 'Baby & Feminine Care', brand: 'Twinkle / NeoCare', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 8 }, purchasePrice: 460, sellingPrice: 560, wholesalePrice: 515, openingStock: 24, minStock: 6 },
      { code: 'PH-639', nameEn: 'Sanitary Napkin Ultra Wings (8pcs Pack)', nameBn: 'স্যানিটারি ন্যাপকিন আল্ট্রা (৮ পিস)', category: 'Baby & Feminine Care', brand: 'Senora / Freedom', baseUnit: 'Packet', unitConversions: { Packet: 1, CTN: 24 }, purchasePrice: 88, sellingPrice: 110, wholesalePrice: 98, openingStock: 48, minStock: 12 },
      { code: 'PH-640', nameEn: 'Rubber Hot Water Bag 2 Liter', nameBn: 'রাবার হট ওয়াটার ব্যাগ ২ লিটার', category: 'Baby & Feminine Care', brand: 'MediCare', baseUnit: 'PCS', unitConversions: { PCS: 1, Dozen: 12 }, purchasePrice: 180, sellingPrice: 260, wholesalePrice: 220, openingStock: 20, minStock: 5 },
    ],
  },

  restaurant_kitchen: {
    key: 'restaurant_kitchen',
    labelEn: 'Kitchen & Catering Wholesale',
    labelBn: 'কিচেন ও ক্যাটারিং হোলসেল',
    descriptionEn:
      'Full 213-item bulk wholesale catering, spices, frozen meat/seafood, fresh produce & packaging catalog.',
    descriptionBn:
      '২১৩টি কিচেন ও ক্যাটারিং হোলসেল মসলা, চাল, তেল, ফ্রোজেন মিট ও প্যাকেজিং পণ্য।',
    defaultBaseUnit: 'KG',
    suggestedCategories: [
      'Dry Spices',
      'Dry Legumes',
      'Grains & Rice',
      'Cooking Oil',
      'Frozen Meat',
      'Fresh Vegetables',
      'Plastic Packaging',
    ],
    items: [],
  },
};

export const ALL_SHOP_CATALOG_KEYS = Object.keys(SHOP_CATALOG_TEMPLATES) as ShopCatalogKey[];

export function getCatalogTemplateMeta(key?: ShopCatalogKey): ShopCatalogTemplate {
  if (key && SHOP_CATALOG_TEMPLATES[key]) {
    return SHOP_CATALOG_TEMPLATES[key];
  }
  return SHOP_CATALOG_TEMPLATES.mudi_dokan;
}

export function getCatalogItemCount(key: ShopCatalogKey): number {
  if (key === 'restaurant_kitchen') {
    return PDF_INVENTORY_ITEMS.length;
  }
  return getCatalogTemplateMeta(key).items.length;
}

export function inferShopCatalogKey(shop?: Partial<Shop> | null): ShopCatalogKey {
  if (shop?.businessType && SHOP_CATALOG_TEMPLATES[shop.businessType]) {
    return shop.businessType;
  }
  const nameLower = (shop?.name || '').toLowerCase();
  if (/cosmetic|beauty|skincare|makeup|parlour|parlor|shringar|bangle|churi/.test(nameLower)) return 'cosmetics';
  if (/garment|fashion|cloth|apparel|tailor|wear|saree|boutique|kapor|panjabi|textile|fabrics|borka/.test(nameLower))
    return 'garments';
  if (/mobile|phone|telecom|gadget|smart|cell/.test(nameLower)) return 'mobile_shop';
  if (/electric|hardware|wire|fan|light|cable/.test(nameLower)) return 'electric_shop';
  if (/pharma|med|drug|clinic|health/.test(nameLower)) return 'pharmacy';
  if (/kitchen|catering|restaurant|hotel|asfan/.test(nameLower)) return 'restaurant_kitchen';
  if (shop?.shopModel === 'Grocery & Spice' || shop?.shopModel === 'Wholesale & Bag') {
    return 'mudi_dokan';
  }
  return 'mudi_dokan';
}

/**
 * Resolves which business catalog system a product strictly belongs to.
 * Returns null only for legacy custom products created before `catalogKey` existed.
 */
export function resolveProductCatalogKey(
  prod: Pick<Product, 'id' | 'catalogKey'>
): ShopCatalogKey | null {
  if (prod.catalogKey && SHOP_CATALOG_TEMPLATES[prod.catalogKey]) {
    return prod.catalogKey;
  }
  const id = prod.id || '';
  if (id.startsWith('cat_')) {
    const matched = ALL_SHOP_CATALOG_KEYS.find((k) => id.startsWith(`cat_${k}_`));
    if (matched) return matched;
  }
  if (id.startsWith('pdf_item_')) {
    return 'restaurant_kitchen';
  }
  if (id.startsWith('test_prod_') || id === 'prod_1' || id === 'prod_2' || id === 'prod_3' || id.startsWith('grc_prod_')) {
    return 'mudi_dokan';
  }
  return null;
}

/**
 * Returns true ONLY if `prod` belongs strictly to `targetKey`.
 * Products from any other business system (or untagged) return false.
 */
export function doesProductBelongToCatalog(
  prod: Pick<Product, 'id' | 'catalogKey'>,
  targetKey: ShopCatalogKey
): boolean {
  const resolved = resolveProductCatalogKey(prod);
  return resolved === targetKey;
}

/**
 * Returns true if a product clearly belongs to a DIFFERENT shop catalog template
 * (or legacy kitchen/grocery seed) than `targetKey`, while preserving custom products.
 */
export function isProductFromOtherCatalog(
  prod: Pick<Product, 'id' | 'code' | 'catalogKey'>,
  targetKey: ShopCatalogKey
): boolean {
  const id = prod.id || '';
  if (id === 'prod_1' || id === 'prod_2' || id === 'prod_3' || id.startsWith('grc_prod_')) {
    return true;
  }
  const resolved = resolveProductCatalogKey(prod);
  if (resolved !== null) {
    return resolved !== targetKey;
  }
  return false;
}

export function getNextProductNumber(products: Pick<Product, 'productNumber'>[]): string {
  let maxNum = 0;
  products.forEach((p, idx) => {
    const raw = (p.productNumber || '').replace(/\D/g, '');
    const parsed = raw ? Number(raw) : idx + 1;
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  });
  return String(Math.max(maxNum, products.length) + 1).padStart(3, '0');
}

export function formatProductNumber(
  prod: Pick<Product, 'productNumber'>,
  fallbackIndex?: number
): string {
  if (prod.productNumber && prod.productNumber.trim()) {
    return prod.productNumber.trim().startsWith('#')
      ? prod.productNumber.trim()
      : `#${prod.productNumber.trim()}`;
  }
  if (typeof fallbackIndex === 'number' && fallbackIndex >= 0) {
    return `#${String(fallbackIndex + 1).padStart(3, '0')}`;
  }
  return '#---';
}

export function findProductByScanQuery(
  products: Product[],
  rawQuery: string
): Product | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  const cleanNum = q.replace(/^#/, '');

  return (
    products.find((p) => (p.barcode || '').trim().toLowerCase() === q) ||
    products.find((p) => (p.qrData || '').trim().toLowerCase() === q) ||
    products.find((p) => (p.code || '').trim().toLowerCase() === q) ||
    products.find((p) => {
      const pNum = (p.productNumber || '').trim().toLowerCase().replace(/^#/, '');
      if (!pNum) return false;
      return (
        pNum === cleanNum ||
        (/^\d+$/.test(cleanNum) && /^\d+$/.test(pNum) && Number(pNum) === Number(cleanNum))
      );
    }) ||
    null
  );
}

export function buildTemplateCatalogProducts(
  templateKey: ShopCatalogKey,
  shopId: string,
  shopCode: string,
  timestamp?: string,
  allowedModules: ('pos' | 'inventory' | 'purchases' | 'barcodes')[] = [
    'pos',
    'inventory',
    'purchases',
    'barcodes',
  ],
  managedBy = 'Developer (Developer)',
  warehouseName = 'Main Store'
): Product[] {
  const now = timestamp || new Date().toISOString();
  const targetWh = warehouseName.trim() || 'Main Store';

  if (templateKey === 'restaurant_kitchen') {
    return buildPdfInventoryProducts(shopId, shopCode, now).map((item, idx) => ({
      ...item,
      catalogKey: 'restaurant_kitchen',
      productNumber: String(idx + 1).padStart(3, '0'),
      warehouse: targetWh,
      locationStocks: { [targetWh]: item.currentStock },
      allowedModules,
      managedBy,
    }));
  }

  const template = getCatalogTemplateMeta(templateKey);
  return template.items.map((item, idx) => ({
    id: `cat_${templateKey}_${item.code.toLowerCase()}`,
    shopId,
    catalogKey: templateKey,
    productNumber: String(idx + 1).padStart(3, '0'),
    nameEn: item.nameEn,
    nameBn: item.nameBn,
    code: item.code,
    barcode: `894${templateKey.slice(0, 2).toUpperCase()}${item.code.replace(/\D/g, '').padStart(6, '0')}`,
    qrData: `${shopCode}:${item.code}`,
    category: item.category,
    brand: item.brand,
    description: `${template.labelEn} catalog item`,
    purchasePrice: item.purchasePrice,
    sellingPrice: item.sellingPrice,
    wholesalePrice: item.wholesalePrice,
    openingStock: item.openingStock,
    currentStock: item.openingStock,
    minStock: item.minStock,
    baseUnit: item.baseUnit,
    unitConversions: item.unitConversions || getDefaultConversionsForBase(item.baseUnit),
    warehouse: targetWh,
    locationStocks: { [targetWh]: item.openingStock },
    damagedQty: 0,
    expiredQty: 0,
    returnedQty: 0,
    allowedModules,
    managedBy,
    createdAt: now,
    updatedAt: now,
  }));
}

export function mergeTemplateCatalogWithoutDuplicates(
  existingProducts: Product[],
  templateKey: ShopCatalogKey,
  shopId: string,
  shopCode: string,
  timestamp?: string,
  allowedModules: ('pos' | 'inventory' | 'purchases' | 'barcodes')[] = [
    'pos',
    'inventory',
    'purchases',
    'barcodes',
  ],
  managedBy = 'Developer (Developer)',
  warehouseName = 'Main Store'
): { merged: Product[]; added: Product[] } {
  const candidates = buildTemplateCatalogProducts(
    templateKey,
    shopId,
    shopCode,
    timestamp,
    allowedModules,
    managedBy,
    warehouseName
  );

  // Separate products already in this system from products isolated in other systems
  const seenIds = new Set<string>();
  const targetSeenCodes = new Set<string>();
  const targetSeenNames = new Set<string>();
  const dedupedAll: Product[] = [];

  for (const prod of existingProducts) {
    const idKey = prod.id;
    if (seenIds.has(idKey)) continue;
    const belongsToTarget = doesProductBelongToCatalog(prod, templateKey);
    if (belongsToTarget) {
      const codeKey = prod.code.trim().toLowerCase();
      const nameKey = normalizeProductKey(prod.nameEn);
      if (codeKey && targetSeenCodes.has(codeKey)) continue;
      if (nameKey && targetSeenNames.has(nameKey)) continue;
      if (codeKey) targetSeenCodes.add(codeKey);
      if (nameKey) targetSeenNames.add(nameKey);
    }
    seenIds.add(idKey);
    dedupedAll.push(prod);
  }

  const added: Product[] = [];
  for (const candidate of candidates) {
    const idKey = candidate.id;
    const codeKey = candidate.code.trim().toLowerCase();
    const nameKey = normalizeProductKey(candidate.nameEn);
    if (seenIds.has(idKey) || targetSeenCodes.has(codeKey) || targetSeenNames.has(nameKey)) {
      continue;
    }
    seenIds.add(idKey);
    targetSeenCodes.add(codeKey);
    targetSeenNames.add(nameKey);
    added.push(candidate);
  }

  return {
    merged: [...dedupedAll, ...added],
    added,
  };
}
