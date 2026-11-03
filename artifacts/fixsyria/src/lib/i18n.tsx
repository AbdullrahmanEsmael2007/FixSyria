import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export type Lang = 'en' | 'ar';

const en = {
  brand: 'FixSyria',
  tagline: 'Make the street visible. Follow the repair.',
  search: 'Search streets, issues, places',
  all: 'All',
  allCities: 'All cities',
  campuses: 'Campuses',
  damascusUni: 'Damascus University',
  baathUni: 'Al-Baath University',
  Damascus: 'Damascus', Aleppo: 'Aleppo', Homs: 'Homs', Latakia: 'Latakia',
  cat_roads: 'Roads & Potholes',
  cat_lighting: 'Lighting & Cables',
  cat_water: 'Water & Sewage',
  cat_sanitation: 'Debris & Sanitation',
  cat_transport: 'Transport Stops',
  cat_potential: 'Potential issue',
  st_pending: 'Pending Review',
  st_scheduled: 'Scheduled',
  st_in_progress: 'In Progress',
  st_resolved: 'Resolved',
  sort_priority: 'Highest priority',
  sort_recent: 'Most recent',
  sort_near: 'Near me',
  nearMe: 'Near me',
  locating: 'Locating you',
  geoDenied: 'Location permission was denied. Allow it in your browser settings to use Near Me.',
  geoUnavailable: 'Your position could not be determined. Try again outdoors or drag the pin.',
  geoTimeout: 'Locating took too long. Please try again.',
  geoUnsupported: 'This browser does not support GPS location.',
  geoOutside: 'You appear to be outside Syria. Place the pin manually on the map.',
  total: 'Reports', open: 'Open', inProgress: 'In progress', resolved: 'Fixed', upvotes: 'Upvotes',
  reportIssue: 'Report an issue',
  issues: 'issues',
  noResults: 'Nothing here yet',
  noResultsBody: 'No reports match these filters. Clear them, or be the first to report what you see.',
  clearFilters: 'Clear filters',
  loadError: 'Could not load reports',
  loadErrorBody: 'Check your connection. We will keep trying every 30 seconds.',
  retry: 'Retry',
  upvote: 'Upvote', upvoted: 'Upvoted',
  upvoteThanks: 'Thanks. Your voice raises this issue in the queue.',
  alreadyVoted: 'You already supported this issue from this browser.',
  photos: 'Photos', repairProof: 'Proof of repair', before: 'Before', after: 'After',
  reported: 'Reported', updated: 'Updated', urgent: 'Urgent',
  away: 'away', directions: 'Open in maps', share: 'Copy link', linkCopied: 'Link copied',
  close: 'Close', back: 'Back', next: 'Next', submit: 'Submit report', cancel: 'Cancel',
  step: 'Step', of: 'of',
  step1Title: 'Where is it, and what does it look like?',
  step2Title: 'Tell the city what is broken',
  addPhoto: 'Add photo', takePhoto: 'Take or upload a photo',
  photoHint: 'JPEG, PNG or WebP, up to 10 MB. At least one photo.',
  uploading: 'Uploading', uploadFailed: 'Upload failed',
  badType: 'Only JPEG, PNG or WebP images are allowed.',
  tooBig: 'That image is larger than 10 MB.',
  maxPhotos: 'Up to 5 photos per report.',
  useGps: 'Use my GPS', dragPin: 'Drag the pin or tap the map to set the exact spot.',
  outside: 'Pick a point inside Syria.',
  city: 'City', locationLabel: 'Street or landmark', locationPh: 'e.g. Baghdad St, near Al-Sabeh Bahrat',
  category: 'Category', title: 'Title', titlePh: 'e.g. Deep pothole across the right lane',
  description: 'Description (optional)', descriptionPh: 'How big, how long, who it affects',
  checkingDup: 'Checking nearby reports',
  dupTitle: 'Is this the issue you are reporting?',
  dupBody: 'These open reports are within 50 metres. Nearby does not always mean the same issue. Choose a match to add all your photos, or keep a separate report.',
  dupYes: 'Same issue — support and add all photos', dupNo: 'No, this is a different issue',
  dupAddEvidence: 'Same issue — add all photos (already supported)',
  metresAway: 'metres away',
  evidenceSaved: 'All your photos were saved to the existing issue.',
  created: 'Report submitted. It is now on the map.',
  createFailed: 'Could not submit the report',
  signInTitle: 'Sign in to upload photos',
  signInBody: 'Browsing and voting are open to everyone. Photos are stored securely, so uploads need an account. Your report will be waiting when you return.',
  signIn: 'Log in', signOut: 'Log out',
  admin: 'Manage', explore: 'Map',
  adminTitle: 'Repair queue',
  adminSub: 'Sorted by community priority. Move issues forward and attach proof of repair.',
  demoAccess: 'Demo access',
  demoNote: 'Demo management — anyone can use Manage to update or delete reports. This is not secure staff access.',
  enterDemo: 'Enter demo management view',
  exitDemo: 'Exit demo view',
  moveTo: 'Move to', setStatus: 'Update status',
  uploadProof: 'Upload proof of repair',
  proofHint: 'Attach after-photos, then mark as resolved.',
  markResolved: 'Mark resolved with proof',
  statusUpdated: 'Status updated',
  updateFailed: 'Update failed',
  emptyColumn: 'Clear for now',
  noPhoto: 'No photo',
  mapDark: 'Dark map', mapLight: 'Light map',
  language: 'العربية',
  notFound: 'This street does not exist',
  notFoundBody: 'The page you are looking for is not on the map.',
  goHome: 'Back to the map',
  list: 'List', map: 'Map',
  reportNotFound: 'This report could not be loaded.',
  required: 'Required',
  titleMin: 'At least 3 characters',
  needPhoto: 'Add at least one photo',
  needLocation: 'Describe the street or landmark',
  justNow: 'just now',
};

type Dict = typeof en;
export type TKey = keyof Dict;

const ar: Dict = {
  brand: 'أصلح سوريا',
  tagline: 'اجعل الشارع مرئياً. تابع الإصلاح.',
  search: 'ابحث عن شارع أو مشكلة أو مكان',
  all: 'الكل',
  allCities: 'كل المدن',
  campuses: 'الجامعات',
  damascusUni: 'جامعة دمشق',
  baathUni: 'جامعة البعث',
  Damascus: 'دمشق', Aleppo: 'حلب', Homs: 'حمص', Latakia: 'اللاذقية',
  cat_roads: 'الطرق والحفر',
  cat_lighting: 'الإنارة والأسلاك',
  cat_water: 'المياه والصرف الصحي',
  cat_sanitation: 'الأنقاض والنظافة',
  cat_transport: 'مواقف وسائط النقل',
  cat_potential: 'خطر محتمل',
  st_pending: 'قيد المراجعة',
  st_scheduled: 'مجدولة',
  st_in_progress: 'قيد التنفيذ',
  st_resolved: 'تم الإصلاح',
  sort_priority: 'الأعلى أولوية',
  sort_recent: 'الأحدث',
  sort_near: 'بالقرب مني',
  nearMe: 'بالقرب مني',
  locating: 'جارٍ تحديد موقعك',
  geoDenied: 'تم رفض إذن الموقع. اسمح به من إعدادات المتصفح لاستخدام ميزة بالقرب مني.',
  geoUnavailable: 'تعذر تحديد موقعك. حاول في مكان مفتوح أو اسحب الدبوس.',
  geoTimeout: 'استغرق تحديد الموقع وقتاً طويلاً. حاول مجدداً.',
  geoUnsupported: 'هذا المتصفح لا يدعم تحديد الموقع.',
  geoOutside: 'يبدو أنك خارج سوريا. ضع الدبوس يدوياً على الخريطة.',
  total: 'البلاغات', open: 'مفتوحة', inProgress: 'قيد التنفيذ', resolved: 'أُصلحت', upvotes: 'تأييد',
  reportIssue: 'أبلغ عن مشكلة',
  issues: 'مشكلة',
  noResults: 'لا شيء هنا بعد',
  noResultsBody: 'لا توجد بلاغات تطابق هذه الفلاتر. امسحها أو كن أول من يبلغ عما تراه.',
  clearFilters: 'مسح الفلاتر',
  loadError: 'تعذر تحميل البلاغات',
  loadErrorBody: 'تحقق من اتصالك. سنعيد المحاولة كل ٣٠ ثانية.',
  retry: 'إعادة المحاولة',
  upvote: 'تأييد', upvoted: 'تم التأييد',
  upvoteThanks: 'شكراً. صوتك يرفع هذه المشكلة في قائمة الأولويات.',
  alreadyVoted: 'لقد أيدت هذه المشكلة مسبقاً من هذا المتصفح.',
  photos: 'الصور', repairProof: 'إثبات الإصلاح', before: 'قبل', after: 'بعد',
  reported: 'أُبلغ', updated: 'حُدّث', urgent: 'عاجل',
  away: 'بعيداً', directions: 'افتح في الخرائط', share: 'نسخ الرابط', linkCopied: 'تم نسخ الرابط',
  close: 'إغلاق', back: 'رجوع', next: 'التالي', submit: 'إرسال البلاغ', cancel: 'إلغاء',
  step: 'الخطوة', of: 'من',
  step1Title: 'أين المشكلة، وكيف تبدو؟',
  step2Title: 'أخبر المدينة بما هو معطل',
  addPhoto: 'أضف صورة', takePhoto: 'التقط صورة أو ارفعها',
  photoHint: 'JPEG أو PNG أو WebP، حتى ١٠ ميغابايت. صورة واحدة على الأقل.',
  uploading: 'جارٍ الرفع', uploadFailed: 'فشل الرفع',
  badType: 'يُسمح فقط بصور JPEG أو PNG أو WebP.',
  tooBig: 'حجم الصورة أكبر من ١٠ ميغابايت.',
  maxPhotos: 'حتى ٥ صور لكل بلاغ.',
  useGps: 'استخدم موقعي', dragPin: 'اسحب الدبوس أو انقر على الخريطة لتحديد المكان بدقة.',
  outside: 'اختر نقطة داخل سوريا.',
  city: 'المدينة', locationLabel: 'الشارع أو المعلم', locationPh: 'مثال: شارع بغداد، قرب السبع بحرات',
  category: 'الفئة', title: 'العنوان', titlePh: 'مثال: حفرة عميقة في المسار الأيمن',
  description: 'الوصف (اختياري)', descriptionPh: 'ما حجمها، منذ متى، ومن تؤثر عليه',
  checkingDup: 'جارٍ التحقق من البلاغات القريبة',
  dupTitle: 'هل هذه هي المشكلة التي تبلغ عنها؟',
  dupBody: 'هذه بلاغات مفتوحة ضمن ٥٠ متراً. القرب لا يعني دائماً أنها المشكلة نفسها. اختر البلاغ المطابق لإضافة جميع صورك، أو أنشئ بلاغاً منفصلاً.',
  dupYes: 'نفس المشكلة — أيّد وأضف جميع الصور', dupNo: 'لا، هذه مشكلة مختلفة',
  dupAddEvidence: 'نفس المشكلة — أضف جميع الصور (تم التأييد سابقاً)',
  metresAway: 'متر بعيداً',
  evidenceSaved: 'تم حفظ جميع صورك في البلاغ الموجود.',
  created: 'تم إرسال البلاغ. إنه الآن على الخريطة.',
  createFailed: 'تعذر إرسال البلاغ',
  signInTitle: 'سجّل الدخول لرفع الصور',
  signInBody: 'التصفح والتأييد متاحان للجميع. تُحفظ الصور بأمان، لذا يتطلب الرفع حساباً. سيكون بلاغك بانتظارك عند عودتك.',
  signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج',
  admin: 'الإدارة', explore: 'الخريطة',
  adminTitle: 'قائمة الإصلاح',
  adminSub: 'مرتبة حسب أولوية المجتمع. انقل المشكلات للأمام وأرفق إثبات الإصلاح.',
  demoAccess: 'وصول تجريبي',
  demoNote: 'إدارة تجريبية — يمكن لأي شخص استخدام الإدارة لتحديث البلاغات أو حذفها. هذه ليست صلاحيات موظفين آمنة.',
  enterDemo: 'ادخل واجهة الإدارة التجريبية',
  exitDemo: 'الخروج من الواجهة التجريبية',
  moveTo: 'انقل إلى', setStatus: 'تحديث الحالة',
  uploadProof: 'ارفع إثبات الإصلاح',
  proofHint: 'أرفق صور ما بعد الإصلاح، ثم حدد الحالة كمُصلحة.',
  markResolved: 'تحديد كمُصلحة مع الإثبات',
  statusUpdated: 'تم تحديث الحالة',
  updateFailed: 'فشل التحديث',
  emptyColumn: 'لا شيء حالياً',
  noPhoto: 'لا صورة',
  mapDark: 'خريطة داكنة', mapLight: 'خريطة فاتحة',
  language: 'English',
  notFound: 'هذا الشارع غير موجود',
  notFoundBody: 'الصفحة التي تبحث عنها ليست على الخريطة.',
  goHome: 'العودة إلى الخريطة',
  list: 'القائمة', map: 'الخريطة',
  reportNotFound: 'تعذر تحميل هذا البلاغ.',
  required: 'مطلوب',
  titleMin: '٣ أحرف على الأقل',
  needPhoto: 'أضف صورة واحدة على الأقل',
  needLocation: 'صف الشارع أو المعلم',
  justNow: 'الآن',
};

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: TKey) => string;
  dark: boolean;
  setDark: (d: boolean) => void;
  adminMode: boolean;
  setAdminMode: (v: boolean) => void;
}

const I18nCtx = createContext<Ctx | null>(null);

function stored<T extends string>(key: string, fallback: T): T {
  try { return (localStorage.getItem(key) as T) || fallback; } catch { return fallback; }
}

function setDemoCookie(admin: boolean) {
  document.cookie = `fs_demo_role=${admin ? 'admin' : 'user'}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}

export function AppPrefsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [lang, setLangS] = useState<Lang>(() => stored<Lang>('fs:lang', 'en'));
  const [dark, setDarkS] = useState(() => stored<string>('fs:dark', '0') === '1');
  const [adminMode, setAdminS] = useState(() => {
    const admin = window.location.pathname.replace(/\/+$/, '').endsWith('/admin');
    setDemoCookie(admin);
    return admin;
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.classList.toggle('map-dark', dark);
  }, [dark]);

  const setLang = useCallback((l: Lang) => { setLangS(l); localStorage.setItem('fs:lang', l); }, []);
  const setDark = useCallback((d: boolean) => { setDarkS(d); localStorage.setItem('fs:dark', d ? '1' : '0'); }, []);
  const setAdminMode = useCallback((v: boolean) => {
    setDemoCookie(v);
    setAdminS(v);
    localStorage.setItem('fs:admin', v ? '1' : '0');
    queryClient.invalidateQueries();
  }, [queryClient]);
  const t = useCallback((k: TKey) => (lang === 'ar' ? ar : en)[k] ?? k, [lang]);

  const value = useMemo(() => ({ lang, setLang, t, dark, setDark, adminMode, setAdminMode }), [lang, setLang, t, dark, setDark, adminMode, setAdminMode]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('useI18n outside provider');
  return c;
}
