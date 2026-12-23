import { AppLanguage } from '../types';

export function formatBDT(amount: number, lang: AppLanguage = 'en'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safe);
  return `৳${formatted}`;
}

export function formatBDDate(dateInput?: string | number | null, lang: AppLanguage = 'en'): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidBDMobile(mobile: string): boolean {
  const cleaned = mobile.replace(/[\s-]/g, '');
  return /^(\+?88)?01[3-9]\d{8}$/.test(cleaned) || /^\+?[0-9]{7,15}$/.test(cleaned);
}

const LOCAL_BN_DICTIONARY: Record<string, string> = {
  rice: 'চাল',
  'miniket rice': 'মিনিকেট চাল',
  'nazirshail rice': 'নাজিরশাইল চাল',
  'basmati rice': 'বাসমতী চাল',
  'chinigura rice': 'চিনিগুঁড়া পোলাও চাল',
  lentils: 'মসুর ডাল',
  'mosur dal': 'মসুর ডাল',
  'mug dal': 'মুগ ডাল',
  'khesari dal': 'খেসারি ডাল',
  'cholar dal': 'ছোলার ডাল',
  chickpeas: 'ছোলা / বুট',
  sugar: 'চিনি',
  salt: 'লবণ',
  'black salt': 'বিট লবণ',
  molasses: 'গুড়',
  oil: 'তেল',
  'soybean oil': 'সয়াবিন তেল',
  'mustard oil': 'সরিষার তেল',
  ghee: 'গাওয়া ঘি',
  flour: 'আটা / ময়দা',
  atta: 'আটা',
  maida: 'ময়দা',
  suji: 'সুজি',
  besan: 'বেসন',
  turmeric: 'হলুদের গুঁড়া',
  'turmeric powder': 'হলুদের গুঁড়া',
  'chili powder': 'মরিচের গুঁড়া',
  'coriander powder': 'ধনিয়ার গুঁড়া',
  'cumin powder': 'জিরার গুঁড়া',
  cumin: 'গোটা জিরা',
  'garam masala': 'গরম মসলা',
  'biryani masala': 'বিরিয়ানি মসলা',
  cardamom: 'এলাচ',
  cinnamon: 'দারুচিনি',
  cloves: 'লবঙ্গ',
  'black pepper': 'কালো গোলমরিচ',
  'bay leaf': 'তেজপাতা',
  'baking powder': 'বেকিং পাউডার',
  tea: 'চা পাতা',
  coffee: 'কফি',
  milk: 'দুধ',
  'milk powder': 'গুঁড়া দুধ',
  egg: 'ডিম',
  soap: 'সাবান',
  shampoo: 'শ্যাম্পু',
  detergent: 'ডিটারজেন্ট পাউডার',
  toothpaste: 'টুথপেস্ট',
  dishwash: 'ডিশওয়াশ লিকুইড',
  biscuit: 'বিস্কুট',
  noodles: 'নুডুলস',
  semai: 'সেমাই',
  onion: 'পেঁয়াজ',
  potato: 'আলু',
  garlic: 'রসুন',
  ginger: 'আদা',
  cement: 'সিমেন্ট',
  rod: 'রড',
  paint: 'রং',
  medicine: 'ওষুধ',
  shirt: 'শার্ট',
  panjabi: 'পাঞ্জাবি',
  saree: 'শাড়ি',
};

export function lookupLocalBengaliDictionary(englishName: string): string | null {
  const key = englishName.trim().toLowerCase();
  if (!key) return null;
  if (LOCAL_BN_DICTIONARY[key]) return LOCAL_BN_DICTIONARY[key];
  for (const [en, bn] of Object.entries(LOCAL_BN_DICTIONARY)) {
    if (key.includes(en)) return bn;
  }
  return null;
}

export const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  en: {
    brand: 'DokanOS',
    loginTitle: 'Sign in to your workspace',
    developerPortal: 'Developer Admin',
    shopPortal: 'Shop Owner & Staff',
    demoPortal: 'Demo / Test Copy',
    username: 'Username',
    password: 'Password',
    rememberMe: 'Remember me on this device',
    forgotPassword: 'Forgot password?',
    signIn: 'Sign In',
    connectGoogle: 'Connect Google Workspace Identity',
    overview: 'Dashboard',
    pos: 'POS & Sales',
    invoices: 'Invoices',
    products: 'Products',
    inventory: 'Inventory',
    transfers: 'Location Transfers',
    transferOut: 'Location Transfer Out',
    transferIn: 'Location Transfer In',
    prnNav: 'PRN (Requisition)',
    poNav: 'PO (Purchase Order)',
    grNav: 'GR / GRN (Receipt)',
    purchases: 'All Purchases & Docs',
    suppliers: 'Suppliers',
    customers: 'Customers & Due',
    sms: 'SMS Reminders',
    profitLoss: 'Profit & Loss',
    hr: 'HR & Payroll',
    expenses: 'Expenses',
    accounts: 'Cash & Bankbook',
    reports: 'Reports & Export',
    barcodes: 'Barcode & QR',
    notifications: 'Notifications',
    staffRbac: 'Staff & Roles',
    security: 'Activity & Security',
    settings: 'Shop Profile & Custom',
    logout: 'Logout',
    todaySales: "Today's Sales",
    todayPurchase: "Today's Purchase",
    totalSales: 'Total Sales',
    totalPurchase: 'Total Purchase',
    totalProducts: 'Total Products',
    availableStock: 'Available Stock',
    lowStock: 'Low Stock Products',
    totalCustomers: 'Total Customers',
    totalSuppliers: 'Total Suppliers',
    customerDue: 'Customer Due',
    supplierDue: 'Supplier Due',
    totalExpenses: 'Total Expenses',
    grossProfit: 'Gross Profit',
    netProfit: 'Net Profit',
    demoBanner: 'Demo Sandbox Environment — Sample data is isolated and resets upon expiration.',
    shopsManagement: 'Shop Accounts',
    subscriptions: 'Subscriptions',
    demoManager: 'Demo & Test Copy',
    backups: 'Database Backup',
    devSettings: 'Developer Settings',
  },
  bn: {
    brand: 'দোকান-ওএস',
    loginTitle: 'আপনার কর্মক্ষেত্রে সাইন ইন করুন',
    developerPortal: 'ডেভেলপার অ্যাডমিন',
    shopPortal: 'দোকান মালিক ও স্টাফ',
    demoPortal: 'ডেমো / টেস্ট কপি',
    username: 'ইউজারনেম',
    password: 'পাসওয়ার্ড',
    rememberMe: 'এই ডিভাইসে মনে রাখুন',
    forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
    signIn: 'সাইন ইন করুন',
    connectGoogle: 'গুগল অ্যাকাউন্ট সংযুক্ত করুন',
    overview: 'ড্যাশবোর্ড',
    pos: 'পিওএস ও বিক্রয়',
    invoices: 'ইনভয়েস তালিকা',
    products: 'পণ্য ব্যবস্থাপনা',
    inventory: 'ইনভেন্টরি ও স্টক',
    transfers: 'লোকেশন ট্রান্সফার',
    transferOut: 'লোকেশন ট্রান্সফার আউট',
    transferIn: 'লোকেশন ট্রান্সফার ইন',
    prnNav: 'PRN (রিকুইজিশন)',
    poNav: 'PO (পারচেজ অর্ডার)',
    grNav: 'GR / জিআরএন (রিসিপ্ট)',
    purchases: 'সকল ক্রয় ও চালান',
    suppliers: 'সরবরাহকারী',
    customers: 'ক্রেতা ও বাকি',
    sms: 'এসএমএস রিমাইন্ডার',
    profitLoss: 'লাভ ও ক্ষতি',
    hr: 'কর্মী ও বেতন',
    expenses: 'খরচ ব্যবস্থাপনা',
    accounts: 'ক্যাশ ও ব্যাংকবুক',
    reports: 'রিপোর্ট ও এক্সপোর্ট',
    barcodes: 'বারকোড ও কিউআর',
    notifications: 'নোটিফিকেশন',
    staffRbac: 'স্টাফ ও অনুমতি',
    security: 'অ্যাক্টিভিটি ও নিরাপত্তা',
    settings: 'দোকান প্রোফাইল ও কাস্টম',
    logout: 'লগ আউট',
    todaySales: 'আজকের বিক্রয়',
    todayPurchase: 'আজকের ক্রয়',
    totalSales: 'মোট বিক্রয়',
    totalPurchase: 'মোট ক্রয়',
    totalProducts: 'মোট পণ্য',
    availableStock: 'মজুদ স্টক',
    lowStock: 'স্বল্প স্টক পণ্য',
    totalCustomers: 'মোট ক্রেতা',
    totalSuppliers: 'মোট সরবরাহকারী',
    customerDue: 'ক্রেতার বাকি',
    supplierDue: 'সরবরাহকারীর পাওনা',
    totalExpenses: 'মোট খরচ',
    grossProfit: 'মোট লাভ',
    netProfit: 'নিট লাভ',
    demoBanner: 'ডেমো স্যান্ডবক্স পরিবেশ — নমুনা ডেটা সম্পূর্ণ আলাদা এবং মেয়াদ শেষে রিসেট হবে।',
    shopsManagement: 'দোকান অ্যাকাউন্ট',
    subscriptions: 'সাবস্ক্রিপশন',
    demoManager: 'ডেমো ও টেস্ট কপি',
    backups: 'ডাটাবেস ব্যাকআপ',
    devSettings: 'ডেভেলপার সেটিংস',
  },
};

export function t(lang: AppLanguage, key: string): string {
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
}
