import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import axios from 'axios';

const LanguageContext = createContext(null);

export const languageList = [
  { code: 'en', label: 'English', native: 'English', itc: '' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', itc: 'ta-t-i0-und' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', itc: 'hi-t-i0-und' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', itc: 'te-t-i0-und' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', itc: 'kn-t-i0-und' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', itc: 'ml-t-i0-und' }
];

export const uiTranslations = {
  en: {
    customers: 'Customers',
    addCustomer: 'Add customer',
    retailers: 'Retailers',
    createRetailer: 'Create Retailer',
    all: 'All',
    withDues: 'With dues',
    emiDue: 'EMI due',
    overdue: 'Overdue',
    clearAll: 'Clear all',
    overLimit: 'Over limit',
    withPayable: 'With payable',
    noMatchingRecords: 'No matching records',
    filters: 'Filters',
    apply: 'Apply',
    notifications: 'Notifications',
    markAllAsRead: 'Mark all as read',
    unread: 'Unread',
    today: 'Today',
    yesterday: 'Yesterday',
    earlier: 'Earlier',
    noNotifications: 'No notifications',
    retry: 'Retry',
    completePayment: 'Complete payment',
    fullPay: 'Full pay',
    emiPlan: 'EMI plan',
    received: 'Received',
    balance: 'Balance',
    change: 'Change',
    fillBalance: 'Fill balance',
    confirmSale: 'Confirm sale'
  },
  ta: {
    customers: 'வாடிக்கையாளர்கள்',
    addCustomer: 'வாடிக்கையாளரைச் சேர்க்கவும்',
    retailers: 'சில்லறை வியாபாரிகள்',
    createRetailer: 'வியாபாரியை உருவாக்கு',
    all: 'அனைத்தும்',
    withDues: 'நிலுவை உள்ளவை',
    emiDue: 'EMI நிலுவை',
    overdue: 'காலதாமதமானது',
    clearAll: 'அனைத்தையும் அழி',
    overLimit: 'வரம்புக்கு மேல்',
    withPayable: 'செலுத்த வேண்டியவை',
    noMatchingRecords: 'பொருந்தும் பதிவுகள் இல்லை',
    filters: 'வடிகட்டிகள்',
    apply: 'பயன்படுத்து',
    notifications: 'அறிவிப்புகள்',
    markAllAsRead: 'அனைத்தையும் படித்ததாகக் குறி',
    unread: 'படிக்காதவை',
    today: 'இன்று',
    yesterday: 'நேற்று',
    earlier: 'முன்பு',
    noNotifications: 'அறிவிப்புகள் இல்லை',
    retry: 'மீண்டும் முயற்சி',
    completePayment: 'கட்டணத்தை முடிக்கவும்',
    fullPay: 'முழு கட்டணம்',
    emiPlan: 'EMI திட்டம்',
    received: 'பெற்றது',
    balance: 'மீதி',
    change: 'சில்லறை',
    fillBalance: 'மீதியை நிரப்பு',
    confirmSale: 'உறுதி செய்'
  },
  hi: {
    customers: 'ग्राहक',
    addCustomer: 'ग्राहक जोड़ें',
    retailers: 'खुदरा विक्रेता',
    createRetailer: 'रिटेलर बनाएं',
    all: 'सभी',
    withDues: 'बकाया वाले',
    emiDue: 'EMI बकाया',
    overdue: 'अतिदेय',
    clearAll: 'सभी साफ करें',
    overLimit: 'सीमा से अधिक',
    withPayable: 'देय राशि वाले',
    noMatchingRecords: 'कोई मिलान रिकॉर्ड नहीं',
    filters: 'फ़िल्टर',
    apply: 'लागू करें',
    notifications: 'सूचनाएं',
    markAllAsRead: 'सभी को पढ़ा हुआ चिह्नित करें',
    unread: 'अपठित',
    today: 'आज',
    yesterday: 'कल',
    earlier: 'पहले',
    noNotifications: 'कोई सूचना नहीं',
    retry: 'पुनः प्रयास करें',
    completePayment: 'भुगतान पूरा करें',
    fullPay: 'पूरा भुगतान',
    emiPlan: 'EMI योजना',
    received: 'प्राप्त',
    balance: 'बकाया',
    change: 'वापसी',
    fillBalance: 'शेष भरें',
    confirmSale: 'पुष्टि करें'
  },
  te: {
    customers: 'కస్టమర్లు',
    addCustomer: 'కస్టమర్‌ను జోడించండి',
    retailers: 'రిటైలర్లు',
    createRetailer: 'రిటైలర్‌ను సృష్టించండి',
    all: 'అన్నీ',
    withDues: 'బాకీ ఉన్నవారు',
    emiDue: 'EMI బాకీ',
    overdue: 'గడువు దాటినవి',
    clearAll: 'అన్నీ క్లియర్ చేయండి',
    overLimit: 'పరిమితికి మించి',
    withPayable: 'చెల్లించాల్సినవి',
    noMatchingRecords: 'సరిపోలే రికార్డులు లేవు',
    filters: 'ఫిల్టర్లు',
    apply: 'వర్తించు',
    notifications: 'నోటిఫికేషన్లు',
    markAllAsRead: 'అన్నీ చదివినట్లు గుర్తించు',
    unread: 'చదవనివి',
    today: 'ఈరోజు',
    yesterday: 'నిన్న',
    earlier: 'ముందు',
    noNotifications: 'నోటిఫికేషన్లు లేవు',
    retry: 'మళ్ళీ ప్రయత్నించండి',
    completePayment: 'చెల్లింపు పూర్తి చేయండి',
    fullPay: 'పూర్తి చెల్లింపు',
    emiPlan: 'EMI ప్లాన్',
    received: 'అందుకున్నది',
    balance: 'మిగిలినది',
    change: 'చిల్లర',
    fillBalance: 'మిగిలినది నింపండి',
    confirmSale: 'నిర్ధారించండి'
  },
  kn: {
    customers: 'ಗ್ರಾಹಕರು',
    addCustomer: 'ಗ್ರಾಹಕರನ್ನು ಸೇರಿಸಿ',
    retailers: 'ರಿಟೇಲರ್‌ಗಳು',
    createRetailer: 'ರಿಟೇಲರ್ ರಚಿಸಿ',
    all: 'ಎಲ್ಲಾ',
    withDues: 'ಬಾಕಿ ಇರುವವರು',
    emiDue: 'EMI ಬಾಕಿ',
    overdue: 'ಅವಧಿ ಮೀರಿದೆ',
    clearAll: 'ಎಲ್ಲವನ್ನೂ ತೆರವುಗೊಳಿಸಿ',
    overLimit: 'ಮಿತಿಗಿಂತ ಹೆಚ್ಚು',
    withPayable: 'ಪಾವತಿಸಬೇಕಾದವು',
    noMatchingRecords: 'ಹೊಂದಾಣಿಕೆಯ ದಾಖಲೆಗಳಿಲ್ಲ',
    filters: 'ಫಿಲ್ಟರ್‌ಗಳು',
    apply: 'ಅನ್ವಯಿಸು',
    notifications: 'ಅಧಿಸೂಚನೆಗಳು',
    markAllAsRead: 'ಎಲ್ಲವನ್ನೂ ಓದಿದಂತೆ ಗುರುತಿಸಿ',
    unread: 'ಓದದಿರುವುದು',
    today: 'ಇಂದು',
    yesterday: 'ನಿನ್ನೆ',
    earlier: 'ಹಿಂದಿನದು',
    noNotifications: 'ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ',
    retry: 'ಮರುಪ್ರಯತ್ನಿಸಿ',
    completePayment: 'ಪಾವತಿ ಪೂರ್ಣಗೊಳಿಸಿ',
    fullPay: 'ಪೂರ್ಣ ಪಾವತಿ',
    emiPlan: 'EMI ಯೋಜನೆ',
    received: 'ಸ್ವೀಕರಿಸಿದ',
    balance: 'ಬಾಕಿ',
    change: 'ಚಿಲ್ಲರೆ',
    fillBalance: 'ಬಾಕಿ ತುಂಬಿರಿ',
    confirmSale: 'ದೃಢೀಕರಿಸಿ'
  },
  ml: {
    customers: 'ഉപഭോക്താക്കൾ',
    addCustomer: 'ഉപഭോക്താവിനെ ചേർക്കുക',
    retailers: 'റീട്ടെയിലർമാർ',
    createRetailer: 'റീട്ടെയിലറെ ചേർക്കുക',
    all: 'എല്ലാം',
    withDues: 'കുടിശ്ശികയുള്ളവർ',
    emiDue: 'EMI കുടിശ്ശിക',
    overdue: 'കാലാവധി കഴിഞ്ഞത്',
    clearAll: 'എല്ലാം മായ്ക്കുക',
    overLimit: 'പരിധിക്ക് മുകളിൽ',
    withPayable: 'നൽകാനുള്ളത്',
    noMatchingRecords: 'പൊരുത്തപ്പെടുന്ന രേഖകളില്ല',
    filters: 'ഫിൽട്ടറുകൾ',
    apply: 'പ്രയോഗിക്കുക',
    notifications: 'അറിയിപ്പുകൾ',
    markAllAsRead: 'എല്ലാം വായിച്ചതായി അടയാളപ്പെടുത്തുക',
    unread: 'വായിക്കാത്തവ',
    today: 'ഇന്ന്',
    yesterday: 'ഇന്നലെ',
    earlier: 'മുമ്പ്',
    noNotifications: 'അറിയിപ്പുകളൊന്നുമില്ല',
    retry: 'വീണ്ടും ശ്രമിക്കുക',
    completePayment: 'പേയ്‌മെന്റ് പൂർത്തിയാക്കുക',
    fullPay: 'മുഴുവൻ തുക',
    emiPlan: 'EMI പ്ലാൻ',
    received: 'ലഭിച്ചത്',
    balance: 'ബാക്കി',
    change: 'ബാക്കി നൽകേണ്ടത്',
    fillBalance: 'ബാക്കി നിറയ്ക്കുക',
    confirmSale: 'സ്ഥിരീകരിക്കുക'
  }
};

export function LanguageProvider({ children }) {
  const [currentLang, setCurrentLang] = useState(() => {
    return localStorage.getItem('simple_billing_lang') || 'ta';
  });

  const [phoneticEnabled, setPhoneticEnabled] = useState(() => {
    const saved = localStorage.getItem('simple_billing_phonetic');
    return saved !== null ? saved === 'true' : true;
  });

  // In-memory cache for transliterated words
  const transliterationCache = useRef({});

  useEffect(() => {
    localStorage.setItem('simple_billing_lang', currentLang);
    axios.defaults.headers.common['x-language'] = currentLang;
  }, [currentLang]);

  useEffect(() => {
    // Only sync language from store settings when authenticated
    const token = localStorage.getItem('simple_billing_token');
    if (!token) return;
    axios.get('/api/settings').then(res => {
      if (res.data?.defaultLanguage) {
        const stored = localStorage.getItem('simple_billing_lang');
        if (!stored) {
          setCurrentLang(res.data.defaultLanguage);
        }
      }
    }).catch(() => {});
  }, []);

  const selectLanguage = async (code) => {
    setCurrentLang(code);
    localStorage.setItem('simple_billing_lang', code);
    axios.defaults.headers.common['x-language'] = code;
    try {
      await axios.put('/api/settings', { defaultLanguage: code });
    } catch (e) {
      // background sync
    }
  };

  useEffect(() => {
    localStorage.setItem('simple_billing_phonetic', String(phoneticEnabled));
  }, [phoneticEnabled]);

  const getLanguageInfo = (code = currentLang) => {
    return languageList.find(l => l.code === code) || languageList[0];
  };

  /**
   * Transliterate a single word from English phonetic input to target native script.
   * e.g. "vanakkam" -> "வணக்கம்", "namaste" -> "नमस्ते"
   */
  const transliterateWord = async (word, targetLang = currentLang) => {
    if (!word || !word.trim()) return word;
    const clean = word.trim().toLowerCase();

    // If English, return as-is
    if (targetLang === 'en') return word;

    const langInfo = getLanguageInfo(targetLang);
    if (!langInfo.itc) return word;

    const cacheKey = `${targetLang}:${clean}`;
    if (transliterationCache.current[cacheKey]) {
      return transliterationCache.current[cacheKey];
    }

    try {
      const res = await axios.get(`/api/transliterate?text=${encodeURIComponent(clean)}&lang=${targetLang}`);
      if (res.data?.converted) {
        const converted = res.data.converted;
        transliterationCache.current[cacheKey] = converted;
        return converted;
      }
    } catch (err) {
      console.warn('Phonetic transliteration fallback:', err?.message);
    }
    return word;
  };

  /**
   * Helper to get display name from an item/category object based on current active language
   */
  const getLocalizedName = (item, defaultName = '') => {
    if (!item) return defaultName;
    if (currentLang !== 'en' && item.translations && item.translations[currentLang]) {
      return item.translations[currentLang];
    }
    return item.name || defaultName;
  };

  const t = (key, fallback = '') => {
    return uiTranslations[currentLang]?.[key] || uiTranslations.en[key] || fallback || key;
  };

  return (
    <LanguageContext.Provider value={{
      currentLang,
      setCurrentLang,
      selectLanguage,
      phoneticEnabled,
      setPhoneticEnabled,
      languageList,
      getLanguageInfo,
      transliterateWord,
      getLocalizedName,
      t
    }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
};
