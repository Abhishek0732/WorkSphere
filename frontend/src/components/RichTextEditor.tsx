import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Code,
  Quote,
  List,
  ListOrdered,
  Heading2,
  AtSign,
  Eye,
  Edit3,
} from 'lucide-react';
import { RichCommentContent } from '../features/comments/RichCommentContent';
import { UserAvatar } from './UserAvatar';
import type { WorkspaceMember } from '../types';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  members?: WorkspaceMember[];
  onEscape?: () => void;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write a detailed description...',
  rows = 4,
  maxLength,
  autoFocus = false,
  disabled = false,
  members = [],
  onEscape,
}) => {
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);

  const matchingMembers = members.filter(
    (m) =>
      m.name.toLowerCase().includes(mentionQuery.toLowerCase()) ||
      m.email.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  useEffect(() => {
    setActiveMentionIndex(0);
  }, [mentionQuery, showMentions]);

  useEffect(() => {
    if (showMentions && mentionMenuRef.current) {
      mentionMenuRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [showMentions, matchingMembers.length]);

  const applyWithMax = (next: string) => {
    if (maxLength && next.length > maxLength) {
      onChange(next.slice(0, maxLength));
    } else {
      onChange(next);
    }
  };

  const insertFormatting = (prefix: string, suffix = '', defaultText = 'text') => {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.substring(start, end) || defaultText;

    const before = value.substring(0, start);
    const after = value.substring(end);
    const next = `${before}${prefix}${selected}${suffix}${after}`;
    applyWithMax(next);

    setTimeout(() => {
      textarea.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = Math.min(next.length, cursorStart + selected.length);
      textarea.setSelectionRange(cursorStart, cursorEnd);
    }, 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart;
    applyWithMax(val);

    if (members.length === 0) return;

    const textBeforeCursor = val.substring(0, pos);
    const atIndex = textBeforeCursor.lastIndexOf('@');
    if (atIndex !== -1) {
      const charBeforeAt = atIndex > 0 ? textBeforeCursor[atIndex - 1] : ' ';
      if (/\s/.test(charBeforeAt) || atIndex === 0) {
        const query = textBeforeCursor.substring(atIndex + 1);
        if (!query.includes('\n')) {
          setMentionQuery(query);
          setMentionStartIndex(atIndex);
          setShowMentions(true);
          return;
        }
      }
    }
    setShowMentions(false);
    setMentionStartIndex(null);
  };

  const selectMention = (member: WorkspaceMember) => {
    if (mentionStartIndex === null) return;
    const before = value.substring(0, mentionStartIndex);
    const textarea = textareaRef.current;
    const currentPos = textarea ? textarea.selectionStart : value.length;
    const after = value.substring(currentPos);

    const next = `${before}@${member.name} ${after}`;
    applyWithMax(next);
    setShowMentions(false);
    setMentionStartIndex(null);
    setActiveMentionIndex(0);

    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        const nextPos = Math.min(next.length, before.length + member.name.length + 2);
        textarea.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showMentions && matchingMembers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveMentionIndex((prev) => (prev + 1) % matchingMembers.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveMentionIndex((prev) => (prev - 1 + matchingMembers.length) % matchingMembers.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectMention(matchingMembers[activeMentionIndex] || matchingMembers[0]);
        return;
      }
    }

    if (e.key === 'Escape') {
      if (showMentions) {
        e.preventDefault();
        e.stopPropagation();
        setShowMentions(false);
        return;
      }
      onEscape?.();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertFormatting('**', '**', 'bold text');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertFormatting('*', '*', 'italic text');
    }
  };

  return (
    <div className="relative rounded-xl border border-slate-300 bg-white overflow-hidden transition-all focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15">
      {/* Header Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('write')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'write'
                ? 'bg-white text-indigo-600 shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Edit3 className="h-3 w-3" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('preview');
              setShowMentions(false);
            }}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-white text-indigo-600 shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="h-3 w-3" />
            <span>Preview</span>
          </button>
        </div>

        {maxLength && (
          <span className="text-[10px] font-medium text-slate-400">
            {value.length}/{maxLength}
          </span>
        )}
      </div>

      {activeTab === 'write' ? (
        <div className="relative">
          {/* Rich Text Formatting Toolbar */}
          <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-white px-2 py-1 text-slate-500">
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('## ', '', 'Heading')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Heading"
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('**', '**', 'bold text')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Bold (Ctrl+B)"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('*', '*', 'italic text')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Italic (Ctrl+I)"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('`', '`', 'code')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Inline Code"
            >
              <Code className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-[1px] bg-slate-200" />

            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('> ', '', 'quote')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Quote"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('- ', '', 'list item')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Bullet List"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertFormatting('1. ', '', 'first item')}
              className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
              title="Numbered List"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>

            {members.length > 0 && (
              <>
                <div className="mx-1 h-4 w-[1px] bg-slate-200" />
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const textarea = textareaRef.current;
                    if (!textarea) return;
                    const pos = textarea.selectionStart;
                    const before = value.substring(0, pos);
                    const after = value.substring(pos);
                    const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' @' : '@';
                    applyWithMax(`${before}${prefix}${after}`);
                    const newAtIdx = before.length + (prefix === ' @' ? 1 : 0);
                    setMentionStartIndex(newAtIdx);
                    setMentionQuery('');
                    setActiveMentionIndex(0);
                    setShowMentions(true);
                    setTimeout(() => {
                      textarea.focus();
                      textarea.setSelectionRange(before.length + prefix.length, before.length + prefix.length);
                    }, 0);
                  }}
                  className="rounded p-1.5 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer disabled:opacity-40"
                  title="Mention teammate (@)"
                >
                  <AtSign className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          <textarea
            ref={textareaRef}
            rows={rows}
            autoFocus={autoFocus}
            disabled={disabled}
            maxLength={maxLength}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="w-full resize-y bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden leading-relaxed"
          />

          {showMentions && members.length > 0 && (
            <div
              ref={mentionMenuRef}
              className="m-2 mt-0 rounded-xl border border-indigo-200 bg-slate-50/90 p-1.5 shadow-sm"
            >
              <div className="flex items-center justify-between px-2 py-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {mentionQuery ? `Mention "@${mentionQuery}"` : 'Mention Member'}
                </p>
                <span className="text-[10px] text-slate-400">
                  ↑↓ navigate · Enter select · Esc close
                </span>
              </div>
              {matchingMembers.length > 0 ? (
                <div className="max-h-40 overflow-y-auto space-y-0.5">
                  {matchingMembers.map((member, idx) => (
                    <button
                      key={member.userId}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectMention(member);
                      }}
                      onMouseEnter={() => setActiveMentionIndex(idx)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        idx === activeMentionIndex
                          ? 'bg-indigo-50 text-indigo-900 ring-1 ring-indigo-200'
                          : 'hover:bg-white'
                      }`}
                    >
                      <UserAvatar name={member.name} avatarUrl={member.avatarUrl} size="xs" />
                      <div className="min-w-0 flex-1 truncate">
                        <p className="font-semibold text-slate-800 truncate">{member.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">{member.email}</p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="px-2 py-1.5 text-xs text-slate-400 italic">
                  No workspace members matching &ldquo;@{mentionQuery}&rdquo;
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-3 bg-slate-50/50 min-h-[110px]">
          {value.trim() ? (
            <RichCommentContent content={value} members={members} />
          ) : (
            <p className="text-xs text-slate-400 italic">Nothing to preview yet. Switch back to Write to format text.</p>
          )}
        </div>
      )}
    </div>
  );
};
