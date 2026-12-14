export interface DynamicSeoParams {
  currentPath: string;
  viewMode: 'student' | 'supervisor';
  isNotFound: boolean;
  libraryName?: string;
  schoolName?: string;
  heroSubtitle?: string;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertStructuredData(libraryName: string, schoolName: string, origin: string, description: string): void {
  if (typeof document === 'undefined') return;
  const scriptId = 'library-structured-data';
  let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  const schemaGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Library', 'EducationalOrganization'],
        '@id': `${origin}/#library`,
        name: libraryName,
        alternateName: schoolName,
        url: `${origin}/`,
        logo: `${origin}/pwa-512x512.png`,
        image: `${origin}/pwa-512x512.png`,
        description,
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        name: libraryName,
        url: `${origin}/`,
        inLanguage: 'ar',
        publisher: { '@id': `${origin}/#library` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  scriptEl.textContent = JSON.stringify(schemaGraph);
}

export function syncDocumentSeo({
  currentPath,
  viewMode,
  isNotFound,
  libraryName,
  schoolName,
  heroSubtitle,
}: DynamicSeoParams): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const cleanLibName = (libraryName || '').trim() || 'مكتبة ثانوية الفيصل';
  const cleanSchoolName = (schoolName || '').trim() || 'ثانوية الفيصل';
  const cleanHeroSub =
    (heroSubtitle || '').trim() ||
    'ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً';
  const origin = window.location.origin;
  const imageUrl = `${origin}/pwa-512x512.png`;

  let pageTitle = `${cleanLibName} — الفهرس المدرسي والبحث المباشر`;
  let description = `${cleanLibName} (${cleanSchoolName}): ${cleanHeroSub}`;
  let robots = 'index, follow';
  let canonicalUrl = `${origin}/`;

  if (isNotFound) {
    pageTitle = `الصفحة غير موجودة (404) | ${cleanLibName}`;
    description = `الصفحة المطلوبة غير متوفرة. يمكنك العودة إلى فهرس ${cleanLibName} أو مجلة الفيصل الأسبوعية.`;
    robots = 'noindex, nofollow';
    canonicalUrl = `${origin}${currentPath || '/'}`;
  } else if (currentPath === '/magazines') {
    pageTitle = `مجلة الفيصل الأسبوعية | ${cleanLibName}`;
    description = `أرشيف إصدارات مجلة الفيصل الأسبوعية الصادرة عن ${cleanLibName} ومختارات القراءة الطلابية.`;
    robots = 'index, follow';
    canonicalUrl = `${origin}/magazines`;
  } else if (currentPath === '/magazines/submit') {
    pageTitle = `إرسال اقتباس — مجلة الفيصل | ${cleanLibName}`;
    description = `شارك باقتباساتك الأدبية والعلمية المختارة للنشر في مجلة الفيصل الأسبوعية التابعة لـ ${cleanLibName}.`;
    robots = 'index, follow';
    canonicalUrl = `${origin}/magazines/submit`;
  } else if (viewMode === 'supervisor') {
    pageTitle = `لوحة الإدارة والفهرسة | ${cleanLibName}`;
    description = `لوحة تحكم مشرفي ${cleanLibName} لإدارة الكتب، الإعارة، والمستعيرين.`;
    robots = 'noindex, nofollow';
    canonicalUrl = `${origin}/`;
  }

  document.title = pageTitle;
  upsertCanonicalLink(canonicalUrl);
  upsertMetaTag('name', 'description', description);
  upsertMetaTag('name', 'robots', robots);

  upsertMetaTag('property', 'og:site_name', cleanLibName);
  upsertMetaTag('property', 'og:locale', 'ar_SA');
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:title', pageTitle);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', imageUrl);
  upsertMetaTag('property', 'og:image:alt', `شعار ${cleanLibName}`);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', pageTitle);
  upsertMetaTag('name', 'twitter:description', description);
  upsertMetaTag('name', 'twitter:image', imageUrl);

  upsertStructuredData(cleanLibName, cleanSchoolName, origin, description);
}
