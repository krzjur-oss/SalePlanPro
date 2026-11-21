import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';

export interface SelectableTemplateItem {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface TemplateItemSelectionListProps {
  sectionTitle: string;
  items: SelectableTemplateItem[];
  selectedIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  disabled?: boolean;
  impactByItemId?: Record<string, string[]>;
}

export const TemplateItemSelectionList: React.FC<TemplateItemSelectionListProps> = ({
  sectionTitle,
  items,
  selectedIds,
  onChangeSelectedIds,
  isExpanded,
  onToggleExpand,
  disabled = false,
  impactByItemId,
}) => {
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel && item.sublabel.toLowerCase().includes(q)) ||
        (item.badge && item.badge.toLowerCase().includes(q))
    );
  }, [items, query]);

  const handleToggleItem = (id: string) => {
    if (disabled) return;
    const next = new Set(selectedSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    onChangeSelectedIds(items.filter((i) => next.has(i.id)).map((i) => i.id));
  };

  const handleSelectAll = () => {
    if (disabled) return;
    if (!query.trim()) {
      onChangeSelectedIds(items.map((i) => i.id));
      return;
    }
    const next = new Set(selectedSet);
    filteredItems.forEach((i) => next.add(i.id));
    onChangeSelectedIds(items.filter((i) => next.has(i.id)).map((i) => i.id));
  };

  const handleInvert = () => {
    if (disabled) return;
    const targetIds = new Set(filteredItems.map((i) => i.id));
    const next = new Set(selectedSet);
    targetIds.forEach((id) => {
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
    });
    onChangeSelectedIds(items.filter((i) => next.has(i.id)).map((i) => i.id));
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 border-t border-slate-200/80 pt-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          aria-label={`Rozwiń lub zwiń elementy: ${sectionTitle}`}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 hover:text-blue-900 transition cursor-pointer"
        >
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          <span>{isExpanded ? 'Zwiń listę elementów' : 'Wybierz konkretne elementy'}</span>
        </button>

        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200"
          data-testid={`counter-${sectionTitle}`}
        >
          {selectedIds.length} / {items.length}
        </span>
      </div>

      {isExpanded && (
        <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex-1 min-w-[140px]">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Szukaj w: ${sectionTitle}...`}
                aria-label={`Szukaj w: ${sectionTitle}`}
                className="w-full pl-7 pr-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-800 focus:border-blue-500 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSelectAll}
              disabled={disabled}
              className="px-2 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
            >
              Zaznacz wszystko
            </button>

            <button
              type="button"
              onClick={handleInvert}
              disabled={disabled}
              className="px-2 py-1 bg-white hover:bg-indigo-50 text-indigo-700 border border-slate-200 rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
            >
              Odwróć
            </button>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {filteredItems.map((item) => {
              const checked = selectedSet.has(item.id);
              const impacts = !checked ? impactByItemId?.[item.id] : undefined;
              return (
                <label
                  key={item.id}
                  className={`flex items-start gap-2 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer transition ${
                    checked
                      ? 'bg-white border-slate-200 text-slate-800'
                      : 'bg-slate-100/70 border-slate-200/70 text-slate-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => handleToggleItem(item.id)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold truncate">{item.label}</span>
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {item.sublabel && (
                      <div className="text-[10px] text-slate-400 truncate">{item.sublabel}</div>
                    )}
                    {impacts && impacts.length > 0 && (
                      <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                        Wpływ wykluczenia: {impacts.join(', ')}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="text-center py-3 text-[11px] text-slate-400 font-medium">
                Brak pasujących elementów
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
