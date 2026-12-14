export type LegalPageKey = 'privacy' | 'terms' | 'help';

export const DEFAULT_PRIVACY_POLICY_TEXT =
  'نلتزم في مكتبة ثانوية الفيصل بالحفاظ على خصوصية بيانات الطلاب والمعلمين وأعضاء الهيئة التعليمية.\n\n1. البيانات التي يتم حفظها:\nتقتصر البيانات المسجلة على الاسم، ورقم الهوية أو الرقم الأكاديمي، والصف الدراسي، وسجل الاستعارات والاقتباسات المعتمدة لأغراض تنظيم المكتبة فقط.\n\n2. استخدام البيانات:\nتُستخدم هذه المعلومات لتسهيل عمليات البحث، واعتماد طلبات الاستعارة، ومتابعة إرجاع الكتب، ونشر الاقتباسات المعتمدة في مجلة الفيصل وفق الصلاحيات المحددة.\n\n3. حماية المعلومات:\nلا يتم مشاركة بيانات المستعيرين مع أي جهات خارجية، وتقتصر إدارتها على مشرفي المكتبة المخولين فقط.';

export const DEFAULT_TERMS_OF_USE_TEXT =
  'يخضع استخدام بوابة مكتبة ثانوية الفيصل والخدمات المرتبطة بها للضوابط الآتية:\n\n1. المحافظة على الكتب:\nيلتزم المستعير بالمحافظة على سلامة الكتاب المعار ونظافته وعدم الكتابة عليه أو إتلافه.\n\n2. الالتزام بمواعيد الإعارة:\nتُعاد الكتب المستعارة قبل انتهاء المدة المحددة، وفي حال الاستعارة الداخلية تقتصر القراءة داخل قاعة المكتبة.\n\n3. الاستخدام المسؤول للمنصة:\nيُحظر مشاركة بيانات الدخول مع الغير أو إساءة استخدام نظام طلبات الاستعارة أو إرسال اقتباسات مخالفة للذوق العام أو الدقة اللغوية.';

export const DEFAULT_HELP_FAQ_TEXT =
  'أهلاً بك في مركز المساعدة لبوابة مكتبة ثانوية الفيصل:\n\n• كيف أبحث عن كتاب؟\nاستخدم شريط البحث في الصفحة الرئيسية للبحث بالعنوان أو اسم المؤلف أو التصنيف أو رقم الرف والعمود.\n\n• كيف أعرف مكان الكتاب في المكتبة؟\nتظهر بطاقة كل كتاب رقم العمود وحرف الرف والرمز التصنيفي لمساعدتك في الوصول السريع إليه داخل القاعة.\n\n• كيف أطلب استعارة كتاب؟\nسجل دخولك بحسابك المدرسي، ثم اضغط على زر "طلب استعارة" في تفاصيل الكتاب، وسيقوم أمين المكتبة بمراجعة الطلب واعتماده.\n\n• هل واجهت مشكلة في حسابك أو بيانات الدخول؟\nيرجى مراجعة مشرف المكتبة في قاعة مصادر التعلم أو التواصل عبر القنوات الموضحة أدناه.';

export interface LegalPagesConfig {
  masterEnabled: boolean;
  privacyEnabled: boolean;
  privacyText: string;
  termsEnabled: boolean;
  termsText: string;
  helpEnabled: boolean;
  helpText: string;
  whatsappContact: string;
  emailContact: string;
}

export function parseLegalPagesConfig(settings?: Record<string, any> | null): LegalPagesConfig {
  const masterEnabled = settings ? settings.legal_pages_enabled !== 'false' : true;
  const privacyEnabled = settings ? settings.privacy_policy_enabled !== 'false' : true;
  const termsEnabled = settings ? settings.terms_of_use_enabled !== 'false' : true;
  const helpEnabled = settings ? settings.help_faq_enabled !== 'false' : true;

  return {
    masterEnabled,
    privacyEnabled: masterEnabled && privacyEnabled,
    privacyText: String(settings?.privacy_policy_text || '').trim() || DEFAULT_PRIVACY_POLICY_TEXT,
    termsEnabled: masterEnabled && termsEnabled,
    termsText: String(settings?.terms_of_use_text || '').trim() || DEFAULT_TERMS_OF_USE_TEXT,
    helpEnabled: masterEnabled && helpEnabled,
    helpText: String(settings?.help_faq_text || '').trim() || DEFAULT_HELP_FAQ_TEXT,
    whatsappContact: String(settings?.library_whatsapp_contact || '').trim(),
    emailContact: String(settings?.library_email_contact || '').trim(),
  };
}
