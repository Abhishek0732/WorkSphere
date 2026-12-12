import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, FolderKanban, Briefcase, CheckCircle2, Loader2 } from 'lucide-react';
import { searchApi } from '../api/endpoints';
import type { GlobalSearchResult, SearchHit } from '../types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResult | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setLoading(true);
        const data = await searchApi.global(trimmed);
        setResults(data);
      } catch {
        // ignore transient search errors
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [query, isOpen]);

  if (!isOpen) return null;

  const totalResults =
    (results?.workspaces.length ?? 0) +
    (results?.projects.length ?? 0) +
    (results?.tasks.length ?? 0);

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  const renderSection = (label: string, items: SearchHit[], icon: React.ReactNode) => {
    if (items.length === 0) return null;
    return (
      <div>
        <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <div className="space-y-1">
          {items.map((hit) => (
            <button
              key={`${hit.type}-${hit.id}`}
              type="button"
              onClick={() => handleNavigate(hit.url)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {icon}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">{hit.title}</p>
                {hit.subtitle && (
                  <p className="text-[11px] text-slate-500 truncate">{hit.subtitle}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 backdrop-blur-xs pt-16 sm:pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workspaces, projects, or tasks (e.g. WEB-1)..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-indigo-600 shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {!query.trim() && (
            <p className="py-8 text-center text-xs text-slate-400">
              Start typing to jump quickly to any workspace, project, or task key across WorkSphere.
            </p>
          )}

          {query.trim() && !loading && totalResults === 0 && (
            <p className="py-8 text-center text-xs text-slate-500">
              No matching workspaces, projects, or tasks found for &ldquo;{query.trim()}&rdquo;.
            </p>
          )}

          {results &&
            renderSection(
              'Tasks',
              results.tasks,
              <CheckCircle2 className="h-4 w-4 text-indigo-500 shrink-0" />
            )}
          {results &&
            renderSection(
              'Projects',
              results.projects,
              <FolderKanban className="h-4 w-4 text-emerald-500 shrink-0" />
            )}
          {results &&
            renderSection(
              'Workspaces',
              results.workspaces,
              <Briefcase className="h-4 w-4 text-amber-500 shrink-0" />
            )}
        </div>
      </div>
    </div>
  );
};
