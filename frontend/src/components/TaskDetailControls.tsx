import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, UserPlus } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import type { User, WorkspaceMember } from '../types';

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const computeMenuCoords = (
  triggerEl: HTMLElement,
  minMenuWidth: number | undefined,
  align: 'left' | 'right',
  preferDropUp: boolean,
  hasSearch: boolean
): MenuCoords => {
  const rect = triggerEl.getBoundingClientRect();
  const margin = 12;
  const targetWidth = minMenuWidth ? Math.max(rect.width, minMenuWidth) : rect.width;
  const width = Math.min(targetWidth, window.innerWidth - margin * 2);

  let left = align === 'right' ? rect.right - width : rect.left;
  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const desiredHeight = hasSearch ? 260 : 220;
  const openUpward = preferDropUp ? spaceAbove >= 140 || spaceAbove > spaceBelow : spaceBelow < 180 && spaceAbove > spaceBelow;

  if (openUpward) {
    return {
      left,
      width,
      bottom: window.innerHeight - rect.top + 6,
      maxHeight: Math.max(120, Math.min(desiredHeight, spaceAbove - 6)),
    };
  }

  return {
    left,
    width,
    top: rect.bottom + 6,
    maxHeight: Math.max(120, Math.min(desiredHeight, spaceBelow - 6)),
  };
};

interface AssigneeDropdownProps {
  value: string | null;
  members: WorkspaceMember[];
  currentUser: User | null;
  selectedName?: string;
  selectedEmail?: string;
  selectedAvatarUrl?: string;
  onChange: (userId: string | null) => void;
  dropUp?: boolean;
  align?: 'left' | 'right';
}

export const AssigneeDropdown: React.FC<AssigneeDropdownProps> = ({
  value,
  members,
  currentUser,
  selectedName,
  selectedEmail,
  selectedAvatarUrl,
  onChange,
  dropUp = false,
  align = 'left',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hasSearch = members.length > 4;

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    setCoords(computeMenuCoords(triggerRef.current, 240, align, dropUp, hasSearch));
  }, [align, dropUp, hasSearch]);

  useLayoutEffect(() => {
    if (isOpen) {
      updateCoords();
    }
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const handleReposition = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      updateCoords();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen, updateCoords]);

  const matchedMember = value ? members.find((m) => m.userId === value) : undefined;
  const displayName =
    matchedMember?.name || selectedName || (value && currentUser?.id === value ? currentUser.name : undefined);
  const displayEmail =
    matchedMember?.email || selectedEmail || (value && currentUser?.id === value ? currentUser.email : undefined);
  const displayAvatar =
    matchedMember?.avatarUrl || selectedAvatarUrl || (value && currentUser?.id === value ? currentUser.avatarUrl : undefined);

  const q = search.trim().toLowerCase();
  const otherMembers = members.filter((m) => {
    if (currentUser && m.userId === currentUser.id) return false;
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
  });

  const showCurrentUser =
    currentUser &&
    (!q ||
      currentUser.name.toLowerCase().includes(q) ||
      currentUser.email.toLowerCase().includes(q) ||
      'assign to me'.includes(q));

  const selectUser = (nextId: string | null) => {
    setIsOpen(false);
    setSearch('');
    if (nextId !== value) {
      onChange(nextId);
    }
  };

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setSearch('');
        }}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border bg-white p-2.5 text-left transition-all cursor-pointer ${
          isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/15'
            : 'border-slate-200 hover:border-slate-300 shadow-2xs'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {value && displayName ? (
            <>
              <UserAvatar name={displayName} avatarUrl={displayAvatar} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
                {displayEmail && <p className="text-[10px] text-slate-400 truncate">{displayEmail}</p>}
              </div>
            </>
          ) : (
            <>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                <UserPlus className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-medium text-slate-500 truncate">Unassigned</span>
            </>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            isOpen ? 'rotate-180 text-indigo-600' : ''
          }`}
        />
      </button>

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
            }}
            className="z-[70] rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden"
          >
            {hasSearch && (
              <div className="border-b border-slate-100 p-2 bg-slate-50/70">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search teammate..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>
            )}

            <div
              style={{ maxHeight: Math.max(110, coords.maxHeight - (hasSearch ? 48 : 0)) }}
              className="overflow-y-auto py-1 divide-y divide-slate-50"
              role="listbox"
            >
              {!q && (
                <button
                  type="button"
                  onClick={() => selectUser(null)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    !value ? 'bg-indigo-50/70 text-indigo-700 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                      <UserPlus className="h-3 w-3" />
                    </div>
                    <span className="truncate">Unassigned</span>
                  </div>
                  {!value && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                </button>
              )}

              {showCurrentUser && currentUser && (
                <button
                  type="button"
                  onClick={() => selectUser(currentUser.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    value === currentUser.id
                      ? 'bg-indigo-50/70 text-indigo-700'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <UserAvatar name={currentUser.name} avatarUrl={currentUser.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">
                        {currentUser.name}{' '}
                        <span className="text-[10px] font-medium text-indigo-600">(You)</span>
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{currentUser.email}</p>
                    </div>
                  </div>
                  {value === currentUser.id && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                </button>
              )}

              {otherMembers.map((m) => {
                const isSelected = value === m.userId;
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => selectUser(m.userId)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected ? 'bg-indigo-50/70 text-indigo-700' : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{m.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">{m.email}</p>
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                  </button>
                );
              })}

              {q && !showCurrentUser && otherMembers.length === 0 && (
                <p className="px-3 py-4 text-center text-xs text-slate-400">No matching members</p>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  badgeClass?: string;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  placeholder?: string;
  dropUp?: boolean;
  align?: 'left' | 'right';
  minMenuWidth?: number;
  searchable?: boolean;
  triggerClassName?: string;
  title?: string;
}

export function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  disabled = false,
  placeholder = 'Select...',
  dropUp = false,
  align = 'left',
  minMenuWidth,
  searchable,
  triggerClassName = 'w-full px-3 py-2 text-xs font-semibold',
  title,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasSearch = searchable ?? options.length > 7;

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    setCoords(computeMenuCoords(triggerRef.current, minMenuWidth, align, dropUp, hasSearch));
  }, [minMenuWidth, align, dropUp, hasSearch]);

  useLayoutEffect(() => {
    if (isOpen) {
      updateCoords();
    }
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const handleReposition = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      updateCoords();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen, updateCoords]);

  const selected = options.find((o) => o.value === value);
  const q = search.trim().toLowerCase();
  const visibleOptions = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  const wrapperClass = triggerClassName.includes('w-full')
    ? 'relative w-full'
    : 'relative inline-block max-w-full';

  return (
    <div className={wrapperClass} onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title || selected?.label}
        onClick={() => {
          setIsOpen((prev) => !prev);
          setSearch('');
        }}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`flex items-center justify-between gap-2 rounded-lg border bg-white text-left transition-all ${triggerClassName} ${
          disabled
            ? 'border-slate-200 text-slate-400 cursor-not-allowed bg-slate-50'
            : isOpen
              ? 'border-indigo-500 ring-2 ring-indigo-500/15 text-slate-900 cursor-pointer'
              : 'border-slate-300 text-slate-800 shadow-2xs hover:border-slate-400 cursor-pointer'
        }`}
      >
        <span className="truncate">
          {selected ? (
            selected.badgeClass ? (
              <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${selected.badgeClass}`}>
                {selected.label}
              </span>
            ) : (
              selected.label
            )
          ) : (
            <span className="text-slate-400 font-normal">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            isOpen ? 'rotate-180 text-indigo-600' : ''
          }`}
        />
      </button>

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
            }}
            className="z-[70] rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden"
          >
            {hasSearch && (
              <div className="border-b border-slate-100 p-2 bg-slate-50/70">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter options..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>
            )}

            <div
              style={{ maxHeight: Math.max(100, coords.maxHeight - (hasSearch ? 48 : 0)) }}
              className="py-1 overflow-y-auto"
              role="listbox"
            >
              {visibleOptions.length === 0 ? (
                <p className="px-3 py-3 text-center text-xs text-slate-400">No matches</p>
              ) : (
                visibleOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        setSearch('');
                        if (opt.value !== value) {
                          onChange(opt.value);
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/70 text-indigo-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        {opt.badgeClass ? (
                          <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${opt.badgeClass}`}>
                            {opt.label}
                          </span>
                        ) : (
                          opt.label
                        )}
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
