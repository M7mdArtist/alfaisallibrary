import React, { useEffect } from 'react';
import { X, ShieldCheck, FileText, HelpCircle, Mail, MessageCircle } from 'lucide-react';
import { LegalPageKey, LegalPagesConfig } from '../utils/legalPages';

interface LegalPagesModalProps {
  isOpen: boolean;
  activePage: LegalPageKey;
  onSelectPage: (page: LegalPageKey) => void;
  onClose: () => void;
  config: LegalPagesConfig;
  libraryName?: string;
}

function renderFormattedParagraphs(text: string) {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length >= 2 && (lines[0].endsWith(':') || lines[0].endsWith('؟'))) {
      return (
        <section key={idx} className="space-y-1.5">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{lines[0]}</h3>
          {lines.slice(1).map((line, lineIdx) => (
            <p key={lineIdx} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {line}
            </p>
          ))}
        </section>
      );
    }

    return (
      <div key={idx} className="space-y-1.5">
        {lines.map((line, lineIdx) => (
          <p key={lineIdx} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {line}
          </p>
        ))}
      </div>
    );
  });
}

export const LegalPagesModal: React.FC<LegalPagesModalProps> = ({
  isOpen,
  activePage,
  onSelectPage,
  onClose,
  config,
  libraryName = 'مكتبة ثانوية الفيصل',
}) => {
  const availableTabs: Array<{ key: LegalPageKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
  if (config.privacyEnabled) {
    availableTabs.push({ key: 'privacy', label: 'سياسة الخصوصية', icon: ShieldCheck });
  }
  if (config.termsEnabled) {
    availableTabs.push({ key: 'terms', label: 'شروط الاستخدام', icon: FileText });
  }
  if (config.helpEnabled) {
    availableTabs.push({ key: 'help', label: 'المساعدة والتواصل', icon: HelpCircle });
  }

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || availableTabs.length === 0) return null;

  const effectiveTab = availableTabs.some((t) => t.key === activePage) ? activePage : availableTabs[0].key;
  const activeBodyText =
    effectiveTab === 'privacy'
      ? config.privacyText
      : effectiveTab === 'terms'
      ? config.termsText
      : config.helpText;
  const activeTitle = availableTabs.find((t) => t.key === effectiveTab)?.label || '';

  const cleanWhatsappDigits = config.whatsappContact.replace(/[^0-9]/g, '');
  const whatsappHref = cleanWhatsappDigits ? `https://wa.me/${cleanWhatsappDigits}` : '';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:max-w-2xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400">{libraryName}</p>
            <h2 id="legal-modal-title" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate">
              {activeTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs when multiple pages are enabled */}
        {availableTabs.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto scrollbar-none">
            {availableTabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.key === effectiveTab;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSelectPage(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Body Prose */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 max-w-prose">
          {renderFormattedParagraphs(activeBodyText)}

          {effectiveTab === 'help' && (config.whatsappContact || config.emailContact) && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200">قنوات التواصل الرسمية:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {config.emailContact && (
                  <a
                    href={`mailto:${config.emailContact}`}
                    className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-blue-400 transition text-xs text-slate-700 dark:text-slate-200"
                  >
                    <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">البريد الإلكتروني</p>
                      <p dir="ltr" className="font-bold truncate">
                        {config.emailContact}
                      </p>
                    </div>
                  </a>
                )}

                {config.whatsappContact && (
                  <a
                    href={whatsappHref || undefined}
                    target={whatsappHref ? '_blank' : undefined}
                    rel={whatsappHref ? 'noopener noreferrer' : undefined}
                    className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 transition text-xs text-slate-700 dark:text-slate-200"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">واتساب المكتبة</p>
                      <p dir="ltr" className="font-bold truncate">
                        {config.whatsappContact}
                      </p>
                    </div>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-bold px-5 py-2 rounded-xl transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
