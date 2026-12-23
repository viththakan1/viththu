import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_HOMEPAGE_FAQ_TITLE, DEFAULT_HOMEPAGE_FAQS } from '../../constants/homepageFaqs';
import { HelpCircle, Plus, Trash2, Save, RotateCcw, ArrowUp, ArrowDown, CheckCircle2 } from 'lucide-react';

export const AdminSeoHomepageQa = () => {
  const { settings, updateSettings, showToast } = useStore();

  const [sectionTitle, setSectionTitle] = useState(
    () => settings?.homepageFaqTitle || DEFAULT_HOMEPAGE_FAQ_TITLE
  );
  const [faqs, setFaqs] = useState(() =>
    Array.isArray(settings?.homepageFaqs) && settings.homepageFaqs.length > 0
      ? settings.homepageFaqs.map((item) => ({ q: item.q || '', a: item.a || '' }))
      : DEFAULT_HOMEPAGE_FAQS.map((item) => ({ ...item }))
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings?.homepageFaqTitle) {
      setSectionTitle(settings.homepageFaqTitle);
    }
    if (Array.isArray(settings?.homepageFaqs) && settings.homepageFaqs.length > 0) {
      setFaqs(settings.homepageFaqs.map((item) => ({ q: item.q || '', a: item.a || '' })));
    }
  }, [settings?.homepageFaqTitle, settings?.homepageFaqs]);

  const handleFieldChange = (index, field, value) => {
    setFaqs((prev) => prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)));
  };

  const handleAddFaq = () => {
    setFaqs((prev) => [...prev, { q: '', a: '' }]);
  };

  const handleRemoveFaq = (index) => {
    setFaqs((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMove = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= faqs.length) return;
    setFaqs((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleResetDefaults = () => {
    setSectionTitle(DEFAULT_HOMEPAGE_FAQ_TITLE);
    setFaqs(DEFAULT_HOMEPAGE_FAQS.map((item) => ({ ...item })));
    showToast('Loaded default Q/A items. Click Save Changes to publish.', 'info');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const cleanedFaqs = faqs
      .map((item) => ({ q: String(item.q || '').trim(), a: String(item.a || '').trim() }))
      .filter((item) => item.q && item.a);

    if (cleanedFaqs.length === 0) {
      showToast('Please add at least one complete question and answer.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      await updateSettings({
        homepageFaqTitle: String(sectionTitle || '').trim() || DEFAULT_HOMEPAGE_FAQ_TITLE,
        homepageFaqs: cleanedFaqs
      });
      showToast('Homepage Q/A updated for storefront and SEO SSR!', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to save Homepage Q/A', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-700">
            SEO &bull; Homepage Content
          </span>
          <h1 className="font-heading text-2xl font-bold text-slate-900 mt-0.5 flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-cyan-600" />
            <span>Homepage Q/A Section</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage the H2 Q/A section shown on the homepage and rendered in SSR HTML &amp; FAQPage JSON-LD schema.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors self-start"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            Section Subheading (H2)
          </label>
          <input
            type="text"
            value={sectionTitle}
            onChange={(e) => setSectionTitle(e.target.value)}
            placeholder="Frequently Asked Questions"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        <div className="space-y-4">
          {faqs.map((item, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-700 uppercase tracking-wider">
                  Question #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    title="Move Up"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === faqs.length - 1}
                    title="Move Down"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveFaq(idx)}
                    title="Remove Q/A"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Question</label>
                <input
                  type="text"
                  value={item.q}
                  onChange={(e) => handleFieldChange(idx, 'q', e.target.value)}
                  placeholder="Enter customer question..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Answer</label>
                <textarea
                  rows={3}
                  value={item.a}
                  onChange={(e) => handleFieldChange(idx, 'a', e.target.value)}
                  placeholder="Enter clear, accurate answer..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleAddFaq}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-200 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-bold transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question &amp; Answer</span>
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-bold shadow-md disabled:opacity-60 transition-colors"
          >
            {isSaving ? <CheckCircle2 className="w-4 h-4 animate-pulse" /> : <Save className="w-4 h-4" />}
            <span>{isSaving ? 'Saving...' : 'Save Homepage Q/A'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
