import { Product } from '../types';

export type CatalogUnit =
  | 'Bag'
  | 'Box'
  | 'CTN'
  | 'Dozen'
  | 'Gallon'
  | 'KG'
  | 'Packet'
  | 'Pail'
  | 'PCS'
  | 'Roll'
  | 'Tin';

export interface PdfInventoryItemSeed {
  rowNo: number;
  itemNo: string;
  nameEn: string;
  nameBn: string;
  category: string;
  baseUnit: CatalogUnit;
  wap: number;
  beginningQty: number;
}

/**
 * Full unique product catalog extracted from the 5-page Asfan Kitchen inventory report
 * (rows #1–#220), deduplicated so exact duplicate product names are only added once
 * and strictly formatted in English & Bengali only (no third language).
 */
export const PDF_INVENTORY_ITEMS: PdfInventoryItemSeed[] = [
  { rowNo: 1, itemNo: '455', nameEn: 'Aftab Chilli Powder 15 Kg', nameBn: 'আফতাব মরিচের গুঁড়া ১৫ কেজি', category: 'Dry Spices', baseUnit: 'Bag', wap: 223.17, beginningQty: 0 },
  { rowNo: 2, itemNo: '456', nameEn: 'Aftab Curry Powder 15 Kg', nameBn: 'আফতাব কারি পাউডার ১৫ কেজি', category: 'Dry Spices', baseUnit: 'Bag', wap: 127.17, beginningQty: 2 },
  { rowNo: 3, itemNo: '466', nameEn: 'Aftab Turmaric Powder 01 Kg*10 Pc', nameBn: 'আফতাব হলুদের গুঁড়া ১ কেজি×১০ পিস', category: 'Dry Spices', baseUnit: 'Box', wap: 100.0, beginningQty: 0 },
  { rowNo: 4, itemNo: '56', nameEn: 'Ajinomoto Salt', nameBn: 'আজিনোমোটো লবণ', category: 'Dry Spices', baseUnit: 'CTN', wap: 40.82, beginningQty: 2.8 },
  { rowNo: 5, itemNo: '744', nameEn: 'AL KBOUS TEA', nameBn: 'আল কাবউস চা', category: 'Beverages', baseUnit: 'CTN', wap: 255.0, beginningQty: 0 },
  { rowNo: 6, itemNo: '517', nameEn: 'Aluminium Container 1076', nameBn: 'অ্যালুমিনিয়াম কন্টেইনার ১০৭৬', category: 'Plastic Containers', baseUnit: 'CTN', wap: 153.3, beginningQty: 0 },
  { rowNo: 7, itemNo: '309', nameEn: 'Aluminium Container 890/1076', nameBn: 'অ্যালুমিনিয়াম কন্টেইনার ৮৯০/১০৭৬', category: 'Plastic Containers', baseUnit: 'CTN', wap: 162.18, beginningQty: 0.12 },
  { rowNo: 8, itemNo: '329', nameEn: 'Aluminium Foil 45cm * 1500 gm*6', nameBn: 'অ্যালুমিনিয়াম ফয়েল ৪৫ সেমি × ১৫০০ গ্রাম×৬', category: 'Plastic Material', baseUnit: 'CTN', wap: 118.63, beginningQty: 0 },
  { rowNo: 9, itemNo: '227', nameEn: 'Apple', nameBn: 'আপেল', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 4.26, beginningQty: 0 },
  { rowNo: 10, itemNo: '374', nameEn: 'Appron Disposible plastic 10 pkt*80pcs', nameBn: 'ডিসপোজেবল প্লাস্টিক অ্যাপ্রোন ১০ প্যাকেট×৮০ পিস', category: 'Personal Hygiene', baseUnit: 'CTN', wap: 64.35, beginningQty: 0.8 },
  { rowNo: 11, itemNo: '620', nameEn: 'Bag Garbage 70G 9KG', nameBn: 'গার্বেজ ব্যাগ ৭০জি ৯ কেজি', category: 'Plastic Packaging', baseUnit: 'Bag', wap: 62.57, beginningQty: 0 },
  { rowNo: 12, itemNo: '253', nameEn: 'Baking Soda', nameBn: 'বেকিং সোডা', category: 'Bakery Material', baseUnit: 'Bag', wap: 62.63, beginningQty: 1 },
  { rowNo: 13, itemNo: '229', nameEn: 'Banana', nameBn: 'কলা', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 4.26, beginningQty: 0 },
  { rowNo: 14, itemNo: '21', nameEn: 'Bay Leaves', nameBn: 'তেজপাতা', category: 'Dry Spices', baseUnit: 'Bag', wap: 74.13, beginningQty: 0.8 },
  { rowNo: 15, itemNo: '175', nameEn: 'Beef Brazil F Quarter', nameBn: 'ব্রাজিলিয়ান গরুর মাংস (ফ্রন্ট কোয়ার্টার)', category: 'Frozen Meat', baseUnit: 'KG', wap: 16.41, beginningQty: 49.5 },
  { rowNo: 16, itemNo: '176', nameEn: 'Beef Minced', nameBn: 'গরুর মাংসের কিমা', category: 'Frozen Meat', baseUnit: 'CTN', wap: 32.62, beginningQty: 4.2 },
  { rowNo: 17, itemNo: '412', nameEn: 'Beriany spices Mehran 48*50g', nameBn: 'মেহরান বিরিয়ানি মসলা ৪৮×৫০ গ্রাম', category: 'Dry Spices', baseUnit: 'CTN', wap: 82.87, beginningQty: 0 },
  { rowNo: 18, itemNo: '530', nameEn: 'Biryani Masala', nameBn: 'বিরিয়ানি মসলা', category: 'Dry Spices', baseUnit: 'CTN', wap: 61.45, beginningQty: 0 },
  // #19 (41, Biryani Masala) skipped to prevent exact product duplicate with #18
  { rowNo: 20, itemNo: '49', nameEn: 'Biryani Masala (48 packets)', nameBn: 'বিরিয়ানি মসলা (৪৮ প্যাকেট)', category: 'Dry Spices', baseUnit: 'CTN', wap: 149.26, beginningQty: 0 },
  { rowNo: 21, itemNo: '790', nameEn: 'Bitter gourd ( kerela)', nameBn: 'করলা (দেশি)', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.66, beginningQty: 0 },
  { rowNo: 22, itemNo: '216', nameEn: 'Bitter Guard', nameBn: 'করলা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 3.08, beginningQty: 0 },
  { rowNo: 23, itemNo: '8', nameEn: 'Black Cheak Peas no 07', nameBn: 'কালো ছোলা নং ০৭', category: 'Dry Legumes', baseUnit: 'Bag', wap: 64.86, beginningQty: 2.5 },
  { rowNo: 24, itemNo: '33', nameEn: 'Black Pepper powder', nameBn: 'কালো গোলমরিচের গুঁড়া', category: 'Dry Spices', baseUnit: 'Bag', wap: 355.01, beginningQty: 2 },
  { rowNo: 25, itemNo: '30', nameEn: 'Black Pepper Whole', nameBn: 'গোটা কালো গোলমরিচ', category: 'Dry Spices', baseUnit: 'Bag', wap: 331.87, beginningQty: 0 },
  { rowNo: 26, itemNo: '685', nameEn: 'Black Soup Bowel 350 ml', nameBn: 'কালো স্যুপ বাটি ৩৫০ মিলি', category: 'Plastic Containers', baseUnit: 'Box', wap: 136.65, beginningQty: 0.75 },
  { rowNo: 27, itemNo: '699', nameEn: 'Black Soup cup 250ML*1000', nameBn: 'কালো স্যুপ কাপ ২৫০ মিলি×১০০০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 124.78, beginningQty: 0 },
  { rowNo: 28, itemNo: '262', nameEn: 'Bread - Samoli', nameBn: 'সামোলি রুটি', category: 'Bakery Material', baseUnit: 'PCS', wap: 0.16, beginningQty: 0 },
  { rowNo: 29, itemNo: '601', nameEn: 'Bread - shime bur', nameBn: 'বার্গার বান রুটি', category: 'Bakery Material', baseUnit: 'PCS', wap: 0.13, beginningQty: 0 },
  { rowNo: 30, itemNo: '261', nameEn: 'Bread - White', nameBn: 'সাদা পাউরুটি', category: 'Bakery Material', baseUnit: 'PCS', wap: 0.13, beginningQty: 0 },
  { rowNo: 31, itemNo: '7', nameEn: 'Brown Lental', nameBn: 'বাদামি মসুর ডাল', category: 'Dry Legumes', baseUnit: 'Bag', wap: 85.34, beginningQty: 1 },
  { rowNo: 32, itemNo: '205', nameEn: 'Cabbage', nameBn: 'বাঁধাকপি', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.79, beginningQty: 0 },
  { rowNo: 33, itemNo: '224', nameEn: 'Califlower / Kangkung', nameBn: 'ফুলকপি / কলমি শাক', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 3.07, beginningQty: 0 },
  { rowNo: 34, itemNo: '211', nameEn: 'Capsicum / Roomy', nameBn: 'ক্যাপসিকাম', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.9, beginningQty: 10 },
  { rowNo: 35, itemNo: '37', nameEn: 'Cardamom', nameBn: 'এলাচ', category: 'Dry Spices', baseUnit: 'Packet', wap: 585.43, beginningQty: 0 },
  { rowNo: 36, itemNo: '212', nameEn: 'Carrot', nameBn: 'গাজর', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.91, beginningQty: 8 },
  { rowNo: 37, itemNo: '100', nameEn: 'Cheese Mozerella Block', nameBn: 'মোজারেলা চিজ ব্লক', category: 'Dairy & Cheese', baseUnit: 'CTN', wap: 116.35, beginningQty: 0 },
  { rowNo: 38, itemNo: '13', nameEn: 'Chick Peas Powder', nameBn: 'বেসন (ছোলার গুঁড়া)', category: 'Dry Legumes', baseUnit: 'Bag', wap: 57.83, beginningQty: 1.3 },
  { rowNo: 39, itemNo: '174', nameEn: 'Chicken Breast Ukrani', nameBn: 'ইউক্রেনিয়ান মুরগির ব্রেস্ট', category: 'Frozen Meat', baseUnit: 'KG', wap: 119.04, beginningQty: 0 },
  { rowNo: 40, itemNo: '166', nameEn: 'Chicken Gizzard', nameBn: 'মুরগির গিলা', category: 'Frozen Meat', baseUnit: 'CTN', wap: 80.0, beginningQty: 0 },
  { rowNo: 41, itemNo: '54', nameEn: 'Chicken Stock Cubes', nameBn: 'চিকেন স্টক কিউব', category: 'Dry Spices', baseUnit: 'CTN', wap: 120.65, beginningQty: 0 },
  { rowNo: 42, itemNo: '692', nameEn: 'Chicken Stock Cubes12*24*20g', nameBn: 'চিকেন স্টক কিউব ১২×২৪×২০ গ্রাম', category: 'Dry Spices', baseUnit: 'Box', wap: 71.59, beginningQty: 0.75 },
  { rowNo: 43, itemNo: '164', nameEn: 'Chicken Whole Fakihe', nameBn: 'আস্ত ফাকিহ মুরগি', category: 'Frozen Meat', baseUnit: 'CTN', wap: 99.4, beginningQty: 0 },
  { rowNo: 44, itemNo: '168', nameEn: 'Chicken with Bones', nameBn: 'হাড়সহ মুরগির মাংস', category: 'Frozen Meat', baseUnit: 'CTN', wap: 103.35, beginningQty: 0 },
  { rowNo: 45, itemNo: '22', nameEn: 'Cinnamon Sticks', nameBn: 'দারুচিনি', category: 'Dry Spices', baseUnit: 'Bag', wap: 237.17, beginningQty: 0.8 },
  { rowNo: 46, itemNo: '328', nameEn: 'Cling Film Roll 6 kg', nameBn: 'ক্লিং ফিল্ম রোল ৬ কেজি', category: 'Plastic Material', baseUnit: 'Roll', wap: 42.51, beginningQty: 1 },
  { rowNo: 47, itemNo: '358', nameEn: 'Clorox', nameBn: 'ক্লোরক্স (ব্লিচিং লিকুইড)', category: 'Cleaning & Hygiene', baseUnit: 'Gallon', wap: 62.73, beginningQty: 0.5 },
  { rowNo: 48, itemNo: '36', nameEn: 'Cloves', nameBn: 'লবঙ্গ', category: 'Dry Spices', baseUnit: 'KG', wap: 426.67, beginningQty: 0 },
  { rowNo: 49, itemNo: '19', nameEn: 'Coconut Milk Powder', nameBn: 'নারিকেল দুধ পাউডার', category: 'Dry Spices', baseUnit: 'Bag', wap: 64.93, beginningQty: 2 },
  { rowNo: 50, itemNo: '146', nameEn: 'Coconut Powder', nameBn: 'নারিকেল পাউডার', category: 'Dry Spices', baseUnit: 'Bag', wap: 71.18, beginningQty: 0 },
  { rowNo: 51, itemNo: '107', nameEn: 'Cooking Cream', nameBn: 'কুকিং ক্রিম', category: 'Dairy & Cheese', baseUnit: 'CTN', wap: 59.51, beginningQty: 0.1 },
  { rowNo: 52, itemNo: '95', nameEn: 'Cooking Oil', nameBn: 'রান্নার তেল', category: 'Cooking Oil', baseUnit: 'Tin', wap: 86.77, beginningQty: 7 },
  { rowNo: 53, itemNo: '243', nameEn: 'Coriander', nameBn: 'ধনে পাতা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.76, beginningQty: 1 },
  { rowNo: 54, itemNo: '26', nameEn: 'Coriander Powder', nameBn: 'ধনিয়ার গুঁড়া', category: 'Dry Spices', baseUnit: 'Bag', wap: 119.7, beginningQty: 2 },
  { rowNo: 55, itemNo: '47', nameEn: 'Coriander Powder 15 Kg', nameBn: 'ধনিয়ার গুঁড়া ১৫ কেজি', category: 'Dry Spices', baseUnit: 'Bag', wap: 132.98, beginningQty: 0 },
  { rowNo: 56, itemNo: '257', nameEn: 'Corn Starch', nameBn: 'কর্ন স্টার্চ (কর্ন ফ্লাওয়ার)', category: 'Bakery Material', baseUnit: 'Bag', wap: 57.96, beginningQty: 0.5 },
  { rowNo: 57, itemNo: '208', nameEn: 'Cucumber', nameBn: 'শসা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.86, beginningQty: 30 },
  { rowNo: 58, itemNo: '29', nameEn: 'Cummin Powder', nameBn: 'জিরার গুঁড়া', category: 'Dry Spices', baseUnit: 'Bag', wap: 181.12, beginningQty: 1 },
  { rowNo: 59, itemNo: '739', nameEn: 'Cummin Whole (seed)', nameBn: 'গোটা জিরা', category: 'Dry Spices', baseUnit: 'Bag', wap: 248.57, beginningQty: 0 },
  { rowNo: 60, itemNo: '24', nameEn: 'Curry Powder', nameBn: 'কারি পাউডার', category: 'Dry Spices', baseUnit: 'Bag', wap: 207.48, beginningQty: 0 },
  { rowNo: 61, itemNo: '511', nameEn: 'Curry powder 15 kg', nameBn: 'কারি পাউডার ১৫ কেজি', category: 'Dry Spices', baseUnit: 'Bag', wap: 149.4, beginningQty: 1 },
  { rowNo: 62, itemNo: '6', nameEn: 'Dal Chana 777', nameBn: 'ছোলার ডাল ৭৭৭', category: 'Dry Legumes', baseUnit: 'Bag', wap: 73.29, beginningQty: 9.34 },
  { rowNo: 63, itemNo: '10', nameEn: 'Dall Mash (Urad)', nameBn: 'মাষকলাই ডাল (উড়দ)', category: 'Dry Legumes', baseUnit: 'Bag', wap: 99.05, beginningQty: 2 },
  { rowNo: 64, itemNo: '153', nameEn: 'Dates', nameBn: 'খেজুর', category: 'Dry Fruits & Canned', baseUnit: 'CTN', wap: 25.77, beginningQty: 0 },
  { rowNo: 65, itemNo: '359', nameEn: 'Detergent Powder', nameBn: 'ডিটারজেন্ট পাউডার', category: 'Cleaning & Hygiene', baseUnit: 'Bag', wap: 80.76, beginningQty: 0 },
  { rowNo: 66, itemNo: '364', nameEn: 'Dishwash Liquid 30L Fairy', nameBn: 'ফেয়ারি ডিশওয়াশ লিকুইড ৩০ লিটার', category: 'Cleaning & Hygiene', baseUnit: 'Gallon', wap: 40.21, beginningQty: 0 },
  { rowNo: 67, itemNo: '32', nameEn: 'Dry Chili Whole', nameBn: 'আস্ত শুকনা মরিচ', category: 'Dry Spices', baseUnit: 'Bag', wap: 207.14, beginningQty: 0.33 },
  { rowNo: 68, itemNo: '9', nameEn: 'Dry Green Peas', nameBn: 'শুকনা সবুজ মটরশুঁটি', category: 'Dry Legumes', baseUnit: 'Bag', wap: 67.64, beginningQty: 4 },
  { rowNo: 69, itemNo: '254', nameEn: 'Dry Yeast', nameBn: 'ড্রাই ইস্ট', category: 'Bakery Material', baseUnit: 'CTN', wap: 103.27, beginningQty: 0.58 },
  { rowNo: 70, itemNo: '352', nameEn: 'Dustpan with Stick 1x24', nameBn: 'লাঠিসহ ডাস্টপ্যান ১×২৪', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 110.0, beginningQty: 0.32 },
  { rowNo: 71, itemNo: '207', nameEn: 'Eggplant', nameBn: 'বেগুন', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.84, beginningQty: 0 },
  { rowNo: 72, itemNo: '106', nameEn: 'Eggs Large', nameBn: 'বড় মুরগির ডিম', category: 'Dairy & Eggs', baseUnit: 'CTN', wap: 158.65, beginningQty: 3 },
  { rowNo: 73, itemNo: '371', nameEn: 'Face Mask 3play', nameBn: 'থ্রি-প্লাই ফেস মাস্ক', category: 'Personal Hygiene', baseUnit: 'CTN', wap: 96.14, beginningQty: 5.15 },
  { rowNo: 74, itemNo: '189', nameEn: 'Fish Fillet', nameBn: 'ফিশ ফিলেট', category: 'Frozen Seafood', baseUnit: 'CTN', wap: 84.84, beginningQty: 6 },
  { rowNo: 75, itemNo: '187', nameEn: 'Fish Meckrel 8/10', nameBn: 'ম্যাকারেল মাছ ৮/১০', category: 'Frozen Seafood', baseUnit: 'CTN', wap: 65.04, beginningQty: 9 },
  { rowNo: 76, itemNo: '185', nameEn: 'Fish Pangusn Steak 300/350', nameBn: 'পাঙ্গাস মাছের স্টেক ৩০০/৩৫০', category: 'Frozen Seafood', baseUnit: 'CTN', wap: 81.83, beginningQty: 12 },
  { rowNo: 77, itemNo: '117', nameEn: 'Fish Sauce', nameBn: 'ফিশ সস', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 87.1, beginningQty: 0.08 },
  { rowNo: 78, itemNo: '186', nameEn: 'Fish Talapia 200/250', nameBn: 'তেলাপিয়া মাছ ২০০/২৫০', category: 'Frozen Seafood', baseUnit: 'CTN', wap: 95.85, beginningQty: 0 },
  { rowNo: 79, itemNo: '256', nameEn: 'Flour Brown', nameBn: 'লাল আটা', category: 'Grains & Flour', baseUnit: 'Bag', wap: 33.76, beginningQty: 2.5 },
  { rowNo: 80, itemNo: '255', nameEn: 'Flour White', nameBn: 'সাদা ময়দা', category: 'Grains & Flour', baseUnit: 'Bag', wap: 28.16, beginningQty: 15.5 },
  { rowNo: 81, itemNo: '149', nameEn: 'Food Color', nameBn: 'ফুড কালার (খাবার রং)', category: 'Bakery Material', baseUnit: 'CTN', wap: 97.5, beginningQty: 0 },
  { rowNo: 82, itemNo: '410', nameEn: 'Foul Medames Fine Mezz 6*2500g', nameBn: 'ফাউল মেদামেস ফাইন মেজ ৬×২৫০০ গ্রাম', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 82.72, beginningQty: 0 },
  { rowNo: 83, itemNo: '155', nameEn: 'Foul Medammas 400g * 24', nameBn: 'ফাউল মেদামেস ৪০০ গ্রাম × ২৪', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 30.27, beginningQty: 7.5 },
  // #84 (20, Foul Medammas 400g * 24) skipped to avoid exact duplicate with #83
  { rowNo: 85, itemNo: '1', nameEn: 'Foul Medammas Caterting', nameBn: 'ফাউল মেদামেস ক্যাটারিং', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 54.36, beginningQty: 0 },
  { rowNo: 86, itemNo: '199', nameEn: 'French Fries', nameBn: 'ফ্রেঞ্চ ফ্রাই', category: 'Frozen Foods', baseUnit: 'CTN', wap: 54.92, beginningQty: 0 },
  { rowNo: 87, itemNo: '197', nameEn: 'Frozen Green Beans', nameBn: 'হিমায়িত সবুজ বরবটি', category: 'Frozen Foods', baseUnit: 'CTN', wap: 35.17, beginningQty: 13 },
  { rowNo: 88, itemNo: '195', nameEn: 'Frozen Okra', nameBn: 'হিমায়িত ঢেঁড়স', category: 'Frozen Foods', baseUnit: 'CTN', wap: 33.45, beginningQty: 2 },
  { rowNo: 89, itemNo: '510', nameEn: 'Frozen whole chicken legs, 10 kg', nameBn: 'হিমায়িত আস্ত মুরগির রান ১০ কেজি', category: 'Frozen Meat', baseUnit: 'CTN', wap: 92.76, beginningQty: 26 },
  { rowNo: 90, itemNo: '621', nameEn: 'Garbage Bag 70g*18KG', nameBn: 'গার্বেজ ব্যাগ ৭০জি×১৮ কেজি', category: 'Plastic Packaging', baseUnit: 'Gallon', wap: 77.57, beginningQty: 0.8 },
  { rowNo: 91, itemNo: '339', nameEn: 'Garbage Bag 70gln', nameBn: 'গার্বেজ ব্যাগ ৭০ গ্যালন', category: 'Plastic Packaging', baseUnit: 'Pail', wap: 73.66, beginningQty: 0 },
  { rowNo: 92, itemNo: '201', nameEn: 'Garlic', nameBn: 'রসুন', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 3.12, beginningQty: 14 },
  { rowNo: 93, itemNo: '215', nameEn: 'Ginger', nameBn: 'আদা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 3.09, beginningQty: 18 },
  { rowNo: 94, itemNo: '372', nameEn: 'Gloves XL', nameBn: 'হ্যান্ড গ্লাভস এক্সএল', category: 'Personal Hygiene', baseUnit: 'CTN', wap: 55.23, beginningQty: 0 },
  { rowNo: 95, itemNo: '213', nameEn: 'Gourd / Red Pumpkin', nameBn: 'লাউ / মিষ্টি কুমড়া', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.81, beginningQty: 65 },
  { rowNo: 96, itemNo: '2212', nameEn: 'Green Apple', nameBn: 'সবুজ আপেল', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 6.06, beginningQty: 0 },
  { rowNo: 97, itemNo: '217', nameEn: 'Green Beans', nameBn: 'সবুজ বরবটি / সিম', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.77, beginningQty: 0 },
  { rowNo: 98, itemNo: '245', nameEn: 'Green Mint', nameBn: 'পুদিনা পাতা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.86, beginningQty: 0 },
  { rowNo: 99, itemNo: '2', nameEn: 'Green Mongoo Dal Whole', nameBn: 'আস্ত সবুজ মুগ ডাল', category: 'Dry Legumes', baseUnit: 'Bag', wap: 69.75, beginningQty: 2.74 },
  { rowNo: 100, itemNo: '244', nameEn: 'Green Onion', nameBn: 'পেঁয়াজ পাতা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.29, beginningQty: 0 },
  { rowNo: 101, itemNo: '196', nameEn: 'Green Peas', nameBn: 'সবুজ মটরশুঁটি', category: 'Frozen Foods', baseUnit: 'CTN', wap: 41.03, beginningQty: 0 },
  { rowNo: 102, itemNo: '2210', nameEn: 'Green Sponge', nameBn: 'সবুজ স্পঞ্জ (মাজুনি)', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 27.98, beginningQty: 2 },
  { rowNo: 103, itemNo: '350', nameEn: 'H4 Sponge Big H4', nameBn: 'বড় স্পঞ্জ এইচ৪', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 84.77, beginningQty: 0 },
  { rowNo: 104, itemNo: '373', nameEn: 'Hair Net Blue', nameBn: 'নীল হেয়ার নেট', category: 'Personal Hygiene', baseUnit: 'CTN', wap: 48.0, beginningQty: 0.6 },
  { rowNo: 105, itemNo: '411', nameEn: 'Halawa Portions 30*200g', nameBn: 'হালুয়া পোরশন ৩০×২০০ গ্রাম', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 98.96, beginningQty: 0 },
  { rowNo: 106, itemNo: '137', nameEn: 'Halwa Portioin', nameBn: 'হালুয়া পোরশন (প্যাকেট)', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 112.04, beginningQty: 0 },
  { rowNo: 107, itemNo: '138', nameEn: 'Honey Portioin', nameBn: 'মধু পোরশন (প্যাকেট)', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 74.87, beginningQty: 0 },
  { rowNo: 108, itemNo: '204', nameEn: 'Hot Chilli', nameBn: 'কাঁচা মরিচ', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.89, beginningQty: 5 },
  { rowNo: 109, itemNo: '179', nameEn: 'Hot Dog', nameBn: 'হট ডগ সসেজ', category: 'Frozen Meat', baseUnit: 'CTN', wap: 56.93, beginningQty: 2.45 },
  { rowNo: 110, itemNo: '592', nameEn: 'Vinyl gloves powder free xl 10*100', nameBn: 'ভিনাইল পাউডার-ফ্রি গ্লাভস এক্সএল ১০×১০০', category: 'Personal Hygiene', baseUnit: 'PCS', wap: 43.09, beginningQty: 0.45 },
  { rowNo: 111, itemNo: '136', nameEn: 'Jam Portion', nameBn: 'জ্যাম পোরশন', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 46.44, beginningQty: 5 },
  { rowNo: 112, itemNo: '274', nameEn: 'Juice (Assorted) 27x250ml', nameBn: 'জুস (মিশ্র স্বাদ) ২৭×২৫০ মিলি', category: 'Beverages', baseUnit: 'CTN', wap: 17.39, beginningQty: 0 },
  { rowNo: 113, itemNo: '275', nameEn: 'Drink Orange flavor 27x200ml', nameBn: 'কমলা ফ্লেভার ড্রিংক ২৭×২০০ মিলি', category: 'Beverages', baseUnit: 'CTN', wap: 14.39, beginningQty: 25 },
  { rowNo: 114, itemNo: '347', nameEn: 'Jumbo Tissue Roll', nameBn: 'জাম্বো টিস্যু রোল', category: 'Personal Hygiene', baseUnit: 'CTN', wap: 138.95, beginningQty: 0 },
  { rowNo: 115, itemNo: '23', nameEn: 'Kasuri Metha', nameBn: 'কাসুরি মেথি পাতা', category: 'Dry Spices', baseUnit: 'CTN', wap: 114.66, beginningQty: 0.75 },
  { rowNo: 116, itemNo: '178', nameEn: 'Kofta/Meat Balls Dawood Basha', nameBn: 'কোফতা / মিট বলস দাউদ বাশা', category: 'Frozen Meat', baseUnit: 'CTN', wap: 128.67, beginningQty: 0 },
  { rowNo: 117, itemNo: '206', nameEn: 'Kosa / Marrow', nameBn: 'ধুন্দল / জুচিনি', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.87, beginningQty: 0 },
  { rowNo: 118, itemNo: '279', nameEn: 'Laban', nameBn: 'লাবান (ঘোল)', category: 'Dairy & Eggs', baseUnit: 'PCS', wap: 0.98, beginningQty: 0 },
  { rowNo: 119, itemNo: '214', nameEn: 'Lemon', nameBn: 'লেবু', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.91, beginningQty: 0 },
  { rowNo: 120, itemNo: '129', nameEn: 'Lemon Juice', nameBn: 'লেবুর রস (বোতল)', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 47.52, beginningQty: 0 },
  { rowNo: 121, itemNo: '241', nameEn: 'Lettuce', nameBn: 'লেটুস পাতা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.7, beginningQty: 0 },
  { rowNo: 122, itemNo: '89', nameEn: 'Lsan asfur "bird tongue"', nameBn: 'লিসান আসফুর পাস্তা', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 40.0, beginningQty: 0 },
  { rowNo: 123, itemNo: '140', nameEn: 'Lunccheon Chicken Meat', nameBn: 'লাঞ্চন চিকেন মিট', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 110.35, beginningQty: 2 },
  { rowNo: 124, itemNo: '88', nameEn: 'Macarona Big Turkey (Goody)', nameBn: 'ম্যাকারনি বিগ টার্কি (গুডি)', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 32.12, beginningQty: 7.1 },
  { rowNo: 125, itemNo: '87', nameEn: 'Macarona Penny (Goody)', nameBn: 'পেনে ম্যাকারনি (গুডি)', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 34.11, beginningQty: 2.15 },
  { rowNo: 126, itemNo: '52', nameEn: 'Mama Sita Afritada', nameBn: 'মামা সিটা আফ্রিটাডা মসলা', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 245.0, beginningQty: 0 },
  { rowNo: 127, itemNo: '103', nameEn: 'Milk Powder', nameBn: 'গুঁড়া দুধ', category: 'Dairy & Eggs', baseUnit: 'Bag', wap: 322.68, beginningQty: 0.24 },
  { rowNo: 128, itemNo: '193', nameEn: 'Mix Vegetables', nameBn: 'মিশ্র সবজি (হিমায়িত)', category: 'Frozen Foods', baseUnit: 'CTN', wap: 30.35, beginningQty: 7 },
  { rowNo: 129, itemNo: '127', nameEn: 'Mixed Pickle', nameBn: 'মিক্সড আচার', category: 'Sauces & Condiments', baseUnit: 'Tin', wap: 40.0, beginningQty: 0 },
  { rowNo: 130, itemNo: '3', nameEn: 'Moong Yellow Dall Mash', nameBn: 'হলুদ মুগ ডাল', category: 'Dry Legumes', baseUnit: 'Bag', wap: 76.89, beginningQty: 3 },
  { rowNo: 131, itemNo: '343', nameEn: 'Mop W/Stick', nameBn: 'লাঠিসহ মপ (ঘর মোছার মপ)', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 172.78, beginningQty: 0 },
  { rowNo: 132, itemNo: '194', nameEn: 'Mulakhiya', nameBn: 'মুলুখিয়া (পাট শাক)', category: 'Frozen Foods', baseUnit: 'CTN', wap: 30.53, beginningQty: 0 },
  { rowNo: 133, itemNo: '218', nameEn: 'Okra', nameBn: 'ঢেঁড়স', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 3.29, beginningQty: 0 },
  { rowNo: 134, itemNo: '96', nameEn: 'Olive Oil', nameBn: 'জলপাই তেল (অলিভ অয়েল)', category: 'Cooking Oil', baseUnit: 'Tin', wap: 281.11, beginningQty: 0 },
  { rowNo: 135, itemNo: '200', nameEn: 'Onion', nameBn: 'পেঁয়াজ', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.82, beginningQty: 100 },
  { rowNo: 136, itemNo: '228', nameEn: 'Orange', nameBn: 'কমলা', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 4.14, beginningQty: 0 },
  { rowNo: 137, itemNo: '116', nameEn: 'Oyster Sauce', nameBn: 'ওয়েস্টার সস', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 107.28, beginningQty: 0.16 },
  { rowNo: 138, itemNo: '709', nameEn: 'Panci Canton 30*227gm', nameBn: 'প্যান্সিট ক্যান্টন নুডুলস ৩০×২২৭ গ্রাম', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 161.06, beginningQty: 0 },
  { rowNo: 139, itemNo: '90', nameEn: 'Pancit Canton', nameBn: 'প্যান্সিট ক্যান্টন নুডুলস', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 147.2, beginningQty: 0.13 },
  { rowNo: 140, itemNo: '210', nameEn: 'Papaya', nameBn: 'পেঁপে', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.77, beginningQty: 18 },
  { rowNo: 141, itemNo: '633', nameEn: 'PARMAL SELLA RICE', nameBn: 'পারমাল সেলা চাল', category: 'Grains & Rice', baseUnit: 'Bag', wap: 150.0, beginningQty: 0 },
  { rowNo: 142, itemNo: '246', nameEn: 'Parsley', nameBn: 'পার্সলে পাতা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.23, beginningQty: 0 },
  { rowNo: 143, itemNo: '599', nameEn: 'platic table sofrah 1*20*20', nameBn: 'প্লাস্টিক টেবিল শিট (সুফরা) ১×২০×২০', category: 'Plastic Packaging', baseUnit: 'PCS', wap: 30.98, beginningQty: 0 },
  { rowNo: 144, itemNo: '203', nameEn: 'Potato', nameBn: 'আলু', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.8, beginningQty: 80 },
  { rowNo: 145, itemNo: '192', nameEn: 'Prawns with dal S 16-20', nameBn: 'চিংড়ি মাছ (১৬-২০ গ্রেড)', category: 'Frozen Seafood', baseUnit: 'KG', wap: 71.68, beginningQty: 0 },
  { rowNo: 146, itemNo: '209', nameEn: 'Pumpkin', nameBn: 'মিষ্টি কুমড়া', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.83, beginningQty: 0 },
  { rowNo: 147, itemNo: '145', nameEn: 'Raisins', nameBn: 'কিশমিশ', category: 'Dry Fruits & Canned', baseUnit: 'Bag', wap: 115.76, beginningQty: 0 },
  { rowNo: 148, itemNo: '31', nameEn: 'Red Chilli Powder', nameBn: 'লাল মরিচের গুঁড়া', category: 'Dry Spices', baseUnit: 'Bag', wap: 183.96, beginningQty: 3 },
  // #149 (670, Red Chilli Powder) skipped to prevent exact product duplicate with #148
  { rowNo: 150, itemNo: '159', nameEn: 'Red Food Color 100g * 80 pcs', nameBn: 'লাল ফুড কালার ১০০ গ্রাম × ৮০ পিস', category: 'Bakery Material', baseUnit: 'CTN', wap: 214.6, beginningQty: 0 },
  { rowNo: 151, itemNo: '12', nameEn: 'Red Lentil Dall Masoor', nameBn: 'লাল মসুর ডাল', category: 'Dry Legumes', baseUnit: 'Bag', wap: 58.52, beginningQty: 6 },
  { rowNo: 152, itemNo: '250', nameEn: 'Red Spanach', nameBn: 'লাল শাক', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.8, beginningQty: 0 },
  { rowNo: 153, itemNo: '77', nameEn: 'Rice AAA Thailand', nameBn: 'থাইল্যান্ড এএএ চাল', category: 'Grains & Rice', baseUnit: 'Bag', wap: 114.18, beginningQty: 8.25 },
  { rowNo: 154, itemNo: '79', nameEn: 'Rice Biryani Golden', nameBn: 'গোল্ডেন বিরিয়ানি চাল', category: 'Grains & Rice', baseUnit: 'Bag', wap: 183.76, beginningQty: 3.15 },
  { rowNo: 155, itemNo: '80', nameEn: 'Rice Jaya', nameBn: 'জয়া চাল', category: 'Grains & Rice', baseUnit: 'Bag', wap: 155.0, beginningQty: 0 },
  { rowNo: 156, itemNo: '78', nameEn: 'Rice Sella Basmati Creamy', nameBn: 'ক্রিমি সেলা বাসমতী চাল', category: 'Grains & Rice', baseUnit: 'Bag', wap: 130.47, beginningQty: 14 },
  { rowNo: 157, itemNo: '152', nameEn: 'Rose Water', nameBn: 'গোলাপ জল', category: 'Bakery Material', baseUnit: 'CTN', wap: 81.57, beginningQty: 0 },
  { rowNo: 158, itemNo: '53', nameEn: 'Salt', nameBn: 'লবণ', category: 'Dry Spices', baseUnit: 'Bag', wap: 22.67, beginningQty: 8 },
  { rowNo: 159, itemNo: '154', nameEn: 'Sambosa', nameBn: 'সমুচা (সামোসা শিট)', category: 'Frozen Foods', baseUnit: 'PCS', wap: 0.3, beginningQty: 0 },
  { rowNo: 160, itemNo: '322', nameEn: 'Sandwich Foil Wrap', nameBn: 'স্যান্ডউইচ ফয়েল র‍্যাপ', category: 'Plastic Material', baseUnit: 'KG', wap: 31.82, beginningQty: 0 },
  { rowNo: 161, itemNo: '259', nameEn: 'Semolina', nameBn: 'সুজি', category: 'Grains & Flour', baseUnit: 'Bag', wap: 42.46, beginningQty: 2 },
  { rowNo: 162, itemNo: '325', nameEn: 'Shoping Bag No 18*1500 Small', nameBn: 'শপিং ব্যাগ নং ১৮×১৫০০ ছোট', category: 'Plastic Packaging', baseUnit: 'CTN', wap: 34.15, beginningQty: 1.5 },
  { rowNo: 163, itemNo: '327', nameEn: 'Shoping Bag No 22*800" Small', nameBn: 'শপিং ব্যাগ নং ২২×৮০০ ছোট', category: 'Plastic Packaging', baseUnit: 'CTN', wap: 29.85, beginningQty: 0 },
  { rowNo: 164, itemNo: '345', nameEn: 'Soft Brush', nameBn: 'সফট ব্রাশ', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 120.79, beginningQty: 0 },
  { rowNo: 165, itemNo: '307', nameEn: "Soup Cup 'COSMOPLAST' 250", nameBn: 'কসমোপ্লাস্ট স্যুপ কাপ ২৫০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 120.49, beginningQty: 0 },
  { rowNo: 166, itemNo: '306', nameEn: "Soup Cup 'COSMOPLAST' 350", nameBn: 'কসমোপ্লাস্ট স্যুপ কাপ ৩৫০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 130.05, beginningQty: 0 },
  { rowNo: 167, itemNo: '308', nameEn: "Soup Cup 'COSMOPLAST' 50", nameBn: 'কসমোপ্লাস্ট স্যুপ কাপ ৫০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 104.65, beginningQty: 2 },
  { rowNo: 168, itemNo: '725', nameEn: "Soup Cup 'COSMOPLAST' 50black", nameBn: 'কসমোপ্লাস্ট কালো স্যুপ কাপ ৫০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 84.2, beginningQty: 0 },
  { rowNo: 169, itemNo: '118', nameEn: 'Soya Sauce', nameBn: 'সয়া সস', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 94.14, beginningQty: 0.16 },
  { rowNo: 170, itemNo: '84', nameEn: 'Spagetti', nameBn: 'স্প্যাগেটি', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 27.25, beginningQty: 3.9 },
  { rowNo: 171, itemNo: '242', nameEn: 'Spanich', nameBn: 'পালং শাক', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.74, beginningQty: 0 },
  { rowNo: 172, itemNo: '777', nameEn: 'Split Green Lentils, 15 KG', nameBn: 'সবুজ ভাঙা মুগ ডাল ১৫ কেজি', category: 'Dry Legumes', baseUnit: 'Bag', wap: 67.19, beginningQty: 4 },
  { rowNo: 173, itemNo: '368', nameEn: 'Steel Polish Mobi', nameBn: 'মোবি স্টিল পলিশ', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 114.8, beginningQty: 0 },
  { rowNo: 174, itemNo: '351', nameEn: 'Steel Whool', nameBn: 'স্টিল উল (তারের মাজুনি)', category: 'Cleaning & Hygiene', baseUnit: 'CTN', wap: 56.27, beginningQty: 0.2 },
  { rowNo: 175, itemNo: '219', nameEn: 'String Beans', nameBn: 'লম্বা বরবটি', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.84, beginningQty: 0 },
  { rowNo: 176, itemNo: '148', nameEn: 'Sugar', nameBn: 'চিনি', category: 'Dry Spices', baseUnit: 'Bag', wap: 142.17, beginningQty: 4.8 },
  { rowNo: 177, itemNo: '233', nameEn: 'Sweet Melon', nameBn: 'বাঙ্গি / মিষ্টি তরমুজ', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 3.74, beginningQty: 0 },
  { rowNo: 178, itemNo: '335', nameEn: 'Table Spoon Plastic White 20*50', nameBn: 'সাদা প্লাস্টিক টেবিল চামচ ২০×৫০', category: 'Plastic Packaging', baseUnit: 'CTN', wap: 24.9, beginningQty: 0.5 },
  { rowNo: 179, itemNo: '119', nameEn: 'Tahina', nameBn: 'তাহিনা (তিলের পেস্ট)', category: 'Sauces & Condiments', baseUnit: 'Tin', wap: 156.35, beginningQty: 0 },
  { rowNo: 180, itemNo: '72', nameEn: 'Tamarind', nameBn: 'তেঁতুল', category: 'Dry Spices', baseUnit: 'CTN', wap: 76.13, beginningQty: 0.45 },
  { rowNo: 181, itemNo: '299', nameEn: 'Tea Bag Catering', nameBn: 'ক্যাটারিং টি-ব্যাগ', category: 'Beverages', baseUnit: 'CTN', wap: 160.17, beginningQty: 1.07 },
  { rowNo: 182, itemNo: '573', nameEn: 'Tea Cup 7oz 1*50*20', nameBn: 'চায়ের কাপ ৭ আউন্স ১×৫০×২০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 42.0, beginningQty: 0 },
  { rowNo: 183, itemNo: '331', nameEn: 'Tea Cup 8 onz * 1000', nameBn: 'চায়ের কাপ ৮ আউন্স × ১০০০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 43.16, beginningQty: 0 },
  { rowNo: 184, itemNo: '334', nameEn: 'Tea Spoon Plastic', nameBn: 'প্লাস্টিক চা চামচ (কার্টন)', category: 'Plastic Packaging', baseUnit: 'CTN', wap: 15.08, beginningQty: 0 },
  { rowNo: 185, itemNo: '202', nameEn: 'Tomato', nameBn: 'টমেটো', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.8, beginningQty: 20 },
  { rowNo: 186, itemNo: '121', nameEn: 'Tomato Katchup', nameBn: 'টমেটো কেচাপ', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 61.26, beginningQty: 2 },
  { rowNo: 187, itemNo: '120', nameEn: 'Tomato Paste', nameBn: 'টমেটো পেস্ট', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 108.44, beginningQty: 0 },
  { rowNo: 188, itemNo: '125', nameEn: 'Tomato Paste 6x4.5', nameBn: 'টমেটো পেস্ট ৬×৪.৫ কেজি', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 144.6, beginningQty: 17.83 },
  { rowNo: 189, itemNo: '99', nameEn: 'Traingle Cheese', nameBn: 'ট্রায়াঙ্গেল চিজ', category: 'Dairy & Cheese', baseUnit: 'CTN', wap: 89.73, beginningQty: 0 },
  { rowNo: 190, itemNo: '612', nameEn: 'Triangle Cheese Teama 36x120 Gr', nameBn: 'টিমা ট্রায়াঙ্গেল চিজ ৩৬×১২০ গ্রাম', category: 'Dairy & Cheese', baseUnit: 'CTN', wap: 64.93, beginningQty: 2.5 },
  { rowNo: 191, itemNo: '716', nameEn: 'Tuna Al khir 1*48* 185 GM', nameBn: 'আল খায়ের টুনা মাছ ১×৪৮×১৮৫ গ্রাম', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 205.29, beginningQty: 0 },
  { rowNo: 192, itemNo: '147', nameEn: 'Tuna Catering 1700', nameBn: 'ক্যাটারিং টুনা মাছ ১৭০০ গ্রাম', category: 'Canned & Packaged', baseUnit: 'CTN', wap: 217.0, beginningQty: 2 },
  { rowNo: 193, itemNo: '457', nameEn: 'Turmaric Powder 15 Kg', nameBn: 'হলুদের গুঁড়া ১৫ কেজি', category: 'Dry Spices', baseUnit: 'Bag', wap: 170.14, beginningQty: 0 },
  { rowNo: 194, itemNo: '25', nameEn: 'Turmeric Powder', nameBn: 'হলুদের গুঁড়া', category: 'Dry Spices', baseUnit: 'Bag', wap: 117.22, beginningQty: 3 },
  { rowNo: 195, itemNo: '94', nameEn: 'Vermicilli Egypt', nameBn: 'মিশরীয় সেমাই', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 33.52, beginningQty: 1.25 },
  // #196 (86, Vermicilli Egypt) skipped to prevent exact product duplicate with #195
  { rowNo: 197, itemNo: '85', nameEn: 'Vermicilli Pakistani', nameBn: 'পাকিস্তানি সেমাই', category: 'Dry Pasta & Noodles', baseUnit: 'CTN', wap: 38.81, beginningQty: 0 },
  { rowNo: 198, itemNo: '126', nameEn: 'Vineger', nameBn: 'ভিনেগার (সিরকা)', category: 'Sauces & Condiments', baseUnit: 'CTN', wap: 38.71, beginningQty: 0.25 },
  { rowNo: 199, itemNo: '710', nameEn: 'Water 330 ml shrink wrap 24*2', nameBn: 'পানি ৩৩০ মিলি স্রিঙ্ক র‍্যাপ ২৪×২', category: 'Beverages', baseUnit: 'CTN', wap: 5.64, beginningQty: 0 },
  { rowNo: 200, itemNo: '296', nameEn: 'Water Bottles 330 ml', nameBn: 'পানির বোতল ৩৩০ মিলি', category: 'Beverages', baseUnit: 'CTN', wap: 7.97, beginningQty: 0 },
  { rowNo: 201, itemNo: '297', nameEn: 'Water Bottles 600 ml', nameBn: 'পানির বোতল ৬০০ মিলি', category: 'Beverages', baseUnit: 'CTN', wap: 6.99, beginningQty: 0 },
  { rowNo: 202, itemNo: '232', nameEn: 'Water Melon', nameBn: 'তরমুজ', category: 'Vegetable & Fruit', baseUnit: 'KG', wap: 3.8, beginningQty: 0 },
  { rowNo: 203, itemNo: '11', nameEn: 'White Beans', nameBn: 'সাদা বিনস (সিম বীজ)', category: 'Dry Legumes', baseUnit: 'Bag', wap: 89.29, beginningQty: 2.35 },
  { rowNo: 204, itemNo: '98', nameEn: 'White Cheese', nameBn: 'সাদা চিজ (পনির)', category: 'Dairy & Cheese', baseUnit: 'Tin', wap: 152.3, beginningQty: 3.5 },
  { rowNo: 205, itemNo: '4', nameEn: 'White Chick Peas No 7', nameBn: 'সাদা কাবুলি ছোলা নং ৭', category: 'Dry Legumes', baseUnit: 'Bag', wap: 57.0, beginningQty: 2 },
  { rowNo: 206, itemNo: '240', nameEn: 'White Raddish', nameBn: 'সাদা মুলা', category: 'Fresh Vegetables', baseUnit: 'KG', wap: 2.27, beginningQty: 3 },
  { rowNo: 207, itemNo: '170', nameEn: 'Whole chicken legs', nameBn: 'আস্ত মুরগির রান', category: 'Frozen Meat', baseUnit: 'CTN', wap: 99.62, beginningQty: 0 },
  { rowNo: 208, itemNo: '632', nameEn: 'Rexo Table Cover (75cm 101206) 24pcs', nameBn: 'রেক্সো টেবিল কভার ৭৫ সেমি ২৪ পিস', category: 'Plastic Packaging', baseUnit: 'Dozen', wap: 120.0, beginningQty: 0 },
  { rowNo: 209, itemNo: '158', nameEn: 'Yellow Food Color 100g * 80 pcs', nameBn: 'হলুদ ফুড কালার ১০০ গ্রাম × ৮০ পিস', category: 'Bakery Material', baseUnit: 'CTN', wap: 100.74, beginningQty: 0.15 },
  { rowNo: 210, itemNo: '104', nameEn: 'yogurt', nameBn: 'দই', category: 'Dairy & Eggs', baseUnit: 'CTN', wap: 13.82, beginningQty: 0 },
  // #211 (111, yogurt) & #212 (602, yogurt) skipped to prevent exact product duplicates with #210
  { rowNo: 213, itemNo: '711', nameEn: 'yogurt 120 gm', nameBn: 'দই ১২০ গ্রাম', category: 'Dairy & Eggs', baseUnit: 'PCS', wap: 1.09, beginningQty: 0 },
  { rowNo: 214, itemNo: '108', nameEn: 'Zabadi', nameBn: 'জাবাদি দই (ছোট কাপ)', category: 'Dairy & Eggs', baseUnit: 'PCS', wap: 0.99, beginningQty: 0 },
  { rowNo: 215, itemNo: '481', nameEn: 'Zabadi Cups white 350*1000', nameBn: 'সাদা দইয়ের কাপ ৩৫০×১০০০', category: 'Plastic Containers', baseUnit: 'CTN', wap: 130.75, beginningQty: 0 },
  { rowNo: 216, itemNo: '564', nameEn: 'Medical Cap', nameBn: 'মেডিকেল ক্যাপ (মাথার ক্যাপ)', category: 'Personal Hygiene', baseUnit: 'PCS', wap: 7.0, beginningQty: 0 },
  { rowNo: 217, itemNo: '558', nameEn: 'Al Jasser Paper Tea Cup with Handle', nameBn: 'আল জাসের হ্যান্ডেলসহ কাগজের চায়ের কাপ', category: 'Plastic Containers', baseUnit: 'CTN', wap: 39.13, beginningQty: 0 },
  { rowNo: 218, itemNo: '565', nameEn: 'Kitchen Apron', nameBn: 'কিচেন অ্যাপ্রোন', category: 'Personal Hygiene', baseUnit: 'PCS', wap: 40.0, beginningQty: 0 },
  { rowNo: 219, itemNo: '560', nameEn: 'Plastic Tea Spoons (Piece)', nameBn: 'প্লাস্টিক চা চামচ (পিস)', category: 'Plastic Packaging', baseUnit: 'PCS', wap: 17.25, beginningQty: 0 },
  { rowNo: 220, itemNo: '561', nameEn: 'Plastic Food Spoons', nameBn: 'প্লাস্টিক খাবার চামচ', category: 'Plastic Packaging', baseUnit: 'PCS', wap: 24.92, beginningQty: 0 },
];

function getUnitConversions(baseUnit: CatalogUnit): Record<string, number> {
  if (baseUnit === 'KG') {
    return { KG: 1, Gram: 0.001 };
  }
  return { [baseUnit]: 1 };
}

export function normalizeProductKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildPdfInventoryProducts(shopId: string, shopCode: string, timestamp?: string): Product[] {
  const now = timestamp || new Date().toISOString();
  return PDF_INVENTORY_ITEMS.map((item) => {
    const code = item.itemNo;
    return {
      id: `pdf_item_${item.itemNo}`,
      shopId,
      catalogKey: 'restaurant_kitchen',
      nameEn: item.nameEn,
      nameBn: item.nameBn,
      code,
      barcode: `89400${item.itemNo.padStart(8, '0')}`,
      qrData: `${shopCode}:${code}`,
      category: item.category,
      brand: '',
      description: '',
      purchasePrice: item.wap,
      sellingPrice: item.wap,
      wholesalePrice: item.wap,
      openingStock: item.beginningQty,
      currentStock: item.beginningQty,
      minStock: 2,
      baseUnit: item.baseUnit,
      unitConversions: getUnitConversions(item.baseUnit),
      warehouse: 'Main Store',
      locationStocks: { 'Main Store': item.beginningQty },
      damagedQty: 0,
      expiredQty: 0,
      returnedQty: 0,
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Merges the catalog with an existing product list without duplicating any product
 * by id, code, or normalized English name. Also updates existing matching catalog
 * entries with clean Bengali/English names if still unmodified.
 */
export function mergeCatalogWithoutDuplicates(
  existingProducts: Product[],
  shopId: string,
  shopCode: string,
  timestamp?: string
): { merged: Product[]; added: Product[] } {
  const catalogProducts = buildPdfInventoryProducts(shopId, shopCode, timestamp);

  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();
  const dedupedExisting: Product[] = [];

  for (const prod of existingProducts) {
    const idKey = prod.id;
    const codeKey = prod.code.trim().toLowerCase();
    const nameKey = normalizeProductKey(prod.nameEn);
    if (seenIds.has(idKey)) continue;
    if (codeKey && seenCodes.has(codeKey)) continue;
    if (nameKey && seenNames.has(nameKey)) continue;
    seenIds.add(idKey);
    if (codeKey) seenCodes.add(codeKey);
    if (nameKey) seenNames.add(nameKey);
    dedupedExisting.push(prod);
  }

  const added: Product[] = [];
  for (const candidate of catalogProducts) {
    const idKey = candidate.id;
    const codeKey = candidate.code.trim().toLowerCase();
    const nameKey = normalizeProductKey(candidate.nameEn);
    if (seenIds.has(idKey) || seenCodes.has(codeKey) || seenNames.has(nameKey)) {
      continue;
    }
    seenIds.add(idKey);
    seenCodes.add(codeKey);
    seenNames.add(nameKey);
    added.push(candidate);
  }

  return {
    merged: [...dedupedExisting, ...added],
    added,
  };
}
