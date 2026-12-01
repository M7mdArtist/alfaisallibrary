// Helper to search and find the closest matching cover image for a book title and author

export interface CoverCandidate {
  url: string;
  title: string;
  source: string;
  score?: number;
}

// Escape XML entities for safe SVG embedding
function escapeXml(unsafe: string): string {
  return (unsafe || '').replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      case '"':
        return '&quot;';
      default:
        return c;
    }
  });
}

// Split Arabic / English text into balanced lines without breaking words
function wrapTextToLines(text: string, maxCharsPerLine: number, maxLines = 4): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['كتاب'];

  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (!currentLine) {
      currentLine = word;
    } else if ((currentLine + ' ' + word).length <= maxCharsPerLine) {
      currentLine += ' ' + word;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);

  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    trimmed[maxLines - 1] =
      trimmed[maxLines - 1].length > maxCharsPerLine - 3
        ? trimmed[maxLines - 1].slice(0, maxCharsPerLine - 3) + '...'
        : trimmed[maxLines - 1] + '...';
    return trimmed;
  }
  return lines;
}

// Build raw SVG markup for a custom hardcover book cover
export function buildBookCoverSvgString(title: string, author = 'المكتبة المدرسية', category = ''): string {
  const cleanTitle = (title || 'كتاب مدرسي').trim();
  const cleanAuthor = (author || 'المكتبة المدرسية').trim();

  // Choose a rich color palette based on title and category
  let theme: 'emerald' | 'navy' | 'burgundy' | 'amber' | 'indigo' = 'navy';
  const lower = (cleanTitle + ' ' + category).toLowerCase();

  if (
    lower.includes('دين') ||
    lower.includes('إسلام') ||
    lower.includes('قرآن') ||
    lower.includes('سيرة') ||
    lower.includes('حديث') ||
    lower.includes('فقه') ||
    lower.includes('سنة') ||
    lower.includes('صالحين')
  ) {
    theme = 'emerald';
  } else if (
    lower.includes('تاريخ') ||
    lower.includes('خلفاء') ||
    lower.includes('حضار') ||
    lower.includes('عرب') ||
    lower.includes('أندلس')
  ) {
    theme = 'amber';
  } else if (
    lower.includes('شعر') ||
    lower.includes('أدب') ||
    lower.includes('رواية') ||
    lower.includes('قصة') ||
    lower.includes('لغة')
  ) {
    theme = 'burgundy';
  } else if (
    lower.includes('حاسب') ||
    lower.includes('تقني') ||
    lower.includes('فيزياء') ||
    lower.includes('كيمياء') ||
    lower.includes('علوم') ||
    lower.includes('رياضيات')
  ) {
    theme = 'indigo';
  }

  const palettes = {
    emerald: { bg: '#064e3b', border: '#34d399', gold: '#fbbf24', accent: '#065f46', pattern: '🌿' },
    navy: { bg: '#0f172a', border: '#38bdf8', gold: '#fbbf24', accent: '#1e293b', pattern: '📖' },
    burgundy: { bg: '#4c0519', border: '#fb7185', gold: '#f59e0b', accent: '#881337', pattern: '✒️' },
    amber: { bg: '#78350f', border: '#fde047', gold: '#f59e0b', accent: '#92400e', pattern: '📜' },
    indigo: { bg: '#1e1b4b', border: '#818cf8', gold: '#38bdf8', accent: '#312e81', pattern: '⚛️' },
  };

  const p = palettes[theme];

  // Dynamically wrap title and scale font size so it NEVER overflows horizontally or vertically
  let maxChars = 20;
  if (cleanTitle.length <= 16) {
    maxChars = 16;
  } else if (cleanTitle.length <= 35) {
    maxChars = 19;
  } else if (cleanTitle.length <= 60) {
    maxChars = 22;
  } else {
    maxChars = 24;
  }

  const titleLines = wrapTextToLines(cleanTitle, maxChars, 4);

  let titleFontSize = 21;
  if (titleLines.length === 1) {
    titleFontSize = cleanTitle.length > 14 ? 19 : 22;
  } else if (titleLines.length === 2) {
    titleFontSize = 18;
  } else if (titleLines.length === 3) {
    titleFontSize = 15.5;
  } else {
    titleFontSize = 13.5;
  }

  const titleLineHeight = titleFontSize * 1.38;
  const titleCenterY = 285;
  const startY = titleCenterY - ((titleLines.length - 1) * titleLineHeight) / 2;

  const titleSvgElements = titleLines
    .map((line, idx) => {
      const y = (startY + idx * titleLineHeight).toFixed(1);
      return `<text x="200" y="${y}" font-family="'Segoe UI', Tahoma, Arial, sans-serif" font-size="${titleFontSize}" fill="#ffffff" text-anchor="middle" font-weight="900" direction="rtl">${escapeXml(
        line
      )}</text>`;
    })
    .join('\n    ');

  const displayAuthor = cleanAuthor.length > 34 ? cleanAuthor.slice(0, 32) + '...' : cleanAuthor;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
    <defs>
      <linearGradient id="spine" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#000" stop-opacity="0.65"/>
        <stop offset="6%" stop-color="#fff" stop-opacity="0.2"/>
        <stop offset="12%" stop-color="#000" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#000" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="glow" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.7"/>
        <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.95"/>
      </linearGradient>
    </defs>
    <rect width="400" height="600" fill="${p.bg}" rx="14"/>
    <rect x="18" y="18" width="364" height="564" fill="none" stroke="${p.gold}" stroke-width="2" rx="10"/>
    <rect x="26" y="26" width="348" height="548" fill="url(#glow)" rx="8"/>
    
    <!-- Ornaments -->
    <path d="M 28 50 L 50 28 M 372 50 L 350 28 M 28 550 L 50 572 M 372 550 L 350 572" stroke="${p.gold}" stroke-width="2" fill="none"/>
    
    <!-- Header -->
    <text x="200" y="80" font-family="'Segoe UI', Tahoma, Arial, sans-serif" font-size="12.5" fill="${p.gold}" text-anchor="middle" font-weight="bold" letter-spacing="1">مكتبة ثانوية الفيصل النموذجية</text>
    <line x1="80" y1="95" x2="320" y2="95" stroke="${p.gold}" stroke-width="1" stroke-dasharray="4,4"/>

    <!-- Central Emblem -->
    <circle cx="200" cy="160" r="44" fill="${p.bg}" stroke="${p.gold}" stroke-width="2.5"/>
    <circle cx="200" cy="160" r="38" fill="none" stroke="${p.border}" stroke-width="1" stroke-dasharray="3,3"/>
    <text x="200" y="172" font-size="30" text-anchor="middle">${p.pattern}</text>

    <!-- Title Multi-line (Auto-wrapped, centered, guaranteed within bounds) -->
    <g>
    ${titleSvgElements}
    </g>

    <line x1="120" y1="365" x2="280" y2="365" stroke="${p.gold}" stroke-width="1.5"/>

    <text x="200" y="398" font-family="'Segoe UI', Tahoma, Arial, sans-serif" font-size="14.5" fill="${p.border}" text-anchor="middle" font-weight="bold" direction="rtl">
      ${escapeXml(displayAuthor)}
    </text>

    ${category ? `<text x="200" y="432" font-family="'Segoe UI', Tahoma, Arial, sans-serif" font-size="11.5" fill="#94a3b8" text-anchor="middle" direction="rtl">التصنيف: ${escapeXml(category)}</text>` : ''}

    <!-- Footer Barcode Badge -->
    <rect x="70" y="505" width="260" height="38" rx="6" fill="#000000" fill-opacity="0.4" stroke="${p.gold}" stroke-width="0.8"/>
    <text x="200" y="529" font-family="monospace" font-size="12" fill="${p.gold}" text-anchor="middle" font-weight="bold">KOHA-ILS • الفهرس الآلي الموحد</text>

    <!-- Book Spine 3D illusion -->
    <rect width="32" height="600" fill="url(#spine)"/>
  </svg>`;

  return svg;
}

// Build a compact relative URL served lazily via /api/books/cover instead of embedding ~4KB per book in JSON
export function buildCompactCoverUrl(title: string, author = 'المكتبة المدرسية', category = ''): string {
  const params = new URLSearchParams();
  params.set('t', (title || 'كتاب مدرسي').trim().slice(0, 120));
  if (author && author.trim() && author.trim() !== 'المكتبة المدرسية') {
    params.set('a', author.trim().slice(0, 80));
  }
  if (category && category.trim()) {
    params.set('c', category.trim().slice(0, 60));
  }
  return `/api/books/cover?${params.toString()}`;
}

// Generate an elegant, customized hardcover SVG book cover data URI tailored to the title
export function generateBookCoverSvg(title: string, author = 'المكتبة المدرسية', category = ''): string {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(buildBookCoverSvgString(title, author, category));
}

// Search online across multiple repositories for closest matching book cover
export async function searchBestBookCover(
  title: string,
  author = '',
  category = ''
): Promise<{ coverUrl: string; candidates: CoverCandidate[] }> {
  const cleanTitle = (title || '').trim();
  if (!cleanTitle) {
    const fallback = generateBookCoverSvg('كتاب مدرسي', author, category);
    return { coverUrl: fallback, candidates: [{ url: fallback, title: 'غلاف افتراضي', source: 'النظام' }] };
  }

  const candidates: CoverCandidate[] = [];

  // Helper to test if image URL is valid and doesn't fail
  const addCandidate = (url: string, candTitle: string, source: string, score = 5) => {
    if (!url || typeof url !== 'string') return;
    if (url.endsWith('.pdf') || url.endsWith('.tif') || url.endsWith('.tiff')) return;
    if (candidates.some((c) => c.url === url)) return;
    candidates.push({ url, title: candTitle, source, score });
  };

  // 1. Search Open Library (Very fast, huge international and Arabic catalog)
  try {
    const olQuery = cleanTitle + (author ? ` ${author}` : '');
    const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(olQuery)}&limit=4`;
    const res = await fetch(olUrl, { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const data = await res.json();
      for (const doc of data?.docs || []) {
        if (doc.cover_i) {
          addCandidate(
            `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
            doc.title || cleanTitle,
            'مكتبة OpenLibrary العالمية',
            9
          );
        }
      }
    }
  } catch {}

  // 2. Search Arabic Wikipedia (Excellent for famous Arabic, Islamic, literary and scientific books)
  try {
    const wikiUrl = `https://ar.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      cleanTitle + ' (كتاب)'
    )}&gsrlimit=3&prop=pageimages&pithumbsize=700&format=json&origin=*`;
    const res = await fetch(wikiUrl, { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const p of pages as any[]) {
        if (p.thumbnail?.source) {
          addCandidate(p.thumbnail.source, p.title, 'ويكيبيديا العربية', 8);
        }
      }
    }
  } catch {}

  // 3. Fallback Wikipedia search with title alone
  if (candidates.length === 0) {
    try {
      const wikiUrl2 = `https://ar.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        cleanTitle
      )}&gsrlimit=3&prop=pageimages&pithumbsize=700&format=json&origin=*`;
      const res = await fetch(wikiUrl2, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {});
        for (const p of pages as any[]) {
          if (p.thumbnail?.source) {
            addCandidate(p.thumbnail.source, p.title, 'ويكيبيديا العربية', 7);
          }
        }
      }
    } catch {}
  }

  // 4. Search Wikimedia Commons for book scans and title covers
  if (candidates.length === 0) {
    try {
      const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        cleanTitle + ' غلاف'
      )}&gsrnamespace=6&prop=imageinfo&iiprop=url&iiurlwidth=700&format=json&origin=*`;
      const res = await fetch(commonsUrl, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        for (const p of Object.values(data?.query?.pages || {}) as any[]) {
          const url = p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url;
          if (url) {
            addCandidate(url, p.title.replace(/^File:/i, ''), 'مستودع ويكيميديا العالمي', 6);
          }
        }
      }
    } catch {}
  }

  // 5. Always include the custom-tailored SVG hardcover as an option
  const generatedCover = generateBookCoverSvg(cleanTitle, author, category);
  candidates.push({
    url: generatedCover,
    title: `غلاف فاخر مصمم لـ "${cleanTitle}"`,
    source: 'مولد الأغلفة الملكي التلقائي',
    score: 5
  });

  return {
    coverUrl: candidates[0]?.url || generatedCover,
    candidates
  };
}
