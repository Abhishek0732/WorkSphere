import React, { useState, useRef, useEffect } from 'react';
import {
  Bold,
  Italic,
  Code,
  Quote,
  List,
  Image as ImageIcon,
  AtSign,
  Eye,
  Edit3,
  Loader2,
  Send,
  X,
  Download,
  Check,
} from 'lucide-react';
import { downloadMediaFile } from '../../utils/downloadMedia';
import type { User, WorkspaceMember } from '../../types';
import { RichCommentContent } from './RichCommentContent';
import { UserAvatar } from '../../components/UserAvatar';

interface AttachedImage {
  id: string;
  name: string;
  dataUrl: string;
}

interface RichCommentEditorProps {
  members: WorkspaceMember[];
  currentUser: User | null;
  onSubmit: (content: string) => Promise<void>;
  placeholder?: string;
  initialContent?: string;
  initialExpanded?: boolean;
  submitLabel?: string;
  onCancel?: () => void;
}

const parseInitialCommentContent = (raw?: string): { text: string; images: AttachedImage[] } => {
  if (!raw) return { text: '', images: [] };
  const textLines: string[] = [];
  const images: AttachedImage[] = [];

  raw.split('\n').forEach((line, idx) => {
    const match = line.trim().match(/^!\[(.*?)\]\((.*?)\)$/);
    if (match) {
      images.push({
        id: `existing-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        name: match[1] || 'image',
        dataUrl: match[2],
      });
    } else {
      textLines.push(line);
    }
  });

  return {
    text: textLines.join('\n').trim(),
    images,
  };
};

// Client-side image compression: keeps images crisp, max 1200px, JPEG 0.85
const processImageFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const MAX_WIDTH = 1200;
        const MAX_HEIGHT = 1200;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH || height > MAX_HEIGHT) {
          if (width > height) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          } else {
            width = Math.round((width * MAX_HEIGHT) / height);
            height = MAX_HEIGHT;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export const RichCommentEditor: React.FC<RichCommentEditorProps> = ({
  members,
  currentUser,
  onSubmit,
  placeholder = 'Add a comment... (Type @ to mention, paste images directly)',
  initialContent,
  initialExpanded = false,
  submitLabel,
  onCancel,
}) => {
  const initialParsed = parseInitialCommentContent(initialContent);
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [content, setContent] = useState(initialParsed.text);
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>(initialParsed.images);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Mention dropdown state
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);

  // Filter members by query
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

  // Insert markdown tag at cursor
  const insertFormatting = (prefix: string, suffix = '', defaultText = 'text') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.substring(start, end) || defaultText;

    const before = content.substring(0, start);
    const after = content.substring(end);
    const newContent = `${before}${prefix}${selected}${suffix}${after}`;

    setContent(newContent);

    setTimeout(() => {
      textarea.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      textarea.setSelectionRange(cursorStart, cursorEnd);
    }, 0);
  };

  // Image attachment helper (renders live preview thumbnail instead of raw base64 in textarea)
  const attachImage = (dataUrl: string, filename = 'image') => {
    const safeName = filename.replace(/[\[\]()\r\n]/g, '').trim() || 'image';
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setAttachedImages((prev) => [...prev, { id, name: safeName, dataUrl }]);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  const removeAttachedImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  };

  const buildCombinedContent = () => {
    const parts: string[] = [];
    if (content.trim()) {
      parts.push(content.trim());
    }
    for (const img of attachedImages) {
      parts.push(`![${img.name}](${img.dataUrl})`);
    }
    return parts.join('\n\n');
  };

  // Handle image file selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, GIF, WebP).');
      return;
    }

    try {
      setIsUploadingImage(true);
      const dataUrl = await processImageFile(file);
      attachImage(dataUrl, file.name);
    } catch {
      alert('Failed to attach image. Please try again.');
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Handle clipboard paste (Screenshots & images directly pasted with Ctrl+V)
  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          try {
            setIsUploadingImage(true);
            const dataUrl = await processImageFile(file);
            attachImage(dataUrl, 'screenshot');
          } catch {
            alert('Failed to paste screenshot.');
          } finally {
            setIsUploadingImage(false);
          }
        }
        return;
      }
    }
  };

  // Handle textarea text changes and detect `@` triggers
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart;
    setContent(val);

    // Look back from current cursor to find `@`
    const textBeforeCursor = val.substring(0, pos);
    const atIndex = textBeforeCursor.lastIndexOf('@');

    if (atIndex !== -1) {
      const charBeforeAt = atIndex > 0 ? textBeforeCursor[atIndex - 1] : ' ';
      // Only trigger if preceded by space or start of line
      if (/\s/.test(charBeforeAt) || atIndex === 0) {
        const query = textBeforeCursor.substring(atIndex + 1);
        // Ensure no newline in mention query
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

  // Insert selected mention into textarea
  const selectMention = (member: WorkspaceMember) => {
    if (mentionStartIndex === null) return;

    const before = content.substring(0, mentionStartIndex);
    const textarea = textareaRef.current;
    const currentPos = textarea ? textarea.selectionStart : content.length;
    const after = content.substring(currentPos);

    const newContent = `${before}@${member.name} ${after}`;
    setContent(newContent);
    setShowMentions(false);
    setMentionStartIndex(null);
    setActiveMentionIndex(0);

    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        const nextPos = before.length + member.name.length + 2;
        textarea.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showMentions) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setShowMentions(false);
      return;
    }

    if (matchingMembers.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveMentionIndex((prev) => (prev + 1) % matchingMembers.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveMentionIndex((prev) => (prev - 1 + matchingMembers.length) % matchingMembers.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectMention(matchingMembers[activeMentionIndex] || matchingMembers[0]);
    }
  };

  // Submit comment
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const combined = buildCombinedContent();
    if (!combined || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await onSubmit(combined);
      if (!onCancel) {
        setContent('');
        setAttachedImages([]);
        setIsExpanded(false);
        setActiveTab('write');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // If collapsed, render Jira-style "Add a comment..." pill
  if (!isExpanded) {
    return (
      <div
        onClick={() => setIsExpanded(true)}
        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs hover:border-indigo-400 hover:shadow-xs transition-all cursor-pointer group"
      >
        <UserAvatar name={currentUser?.name} avatarUrl={currentUser?.avatarUrl} size="md" />
        <span className="text-xs text-slate-400 group-hover:text-slate-600 transition-colors">
          {placeholder}
        </span>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border-2 border-indigo-400/80 bg-white shadow-sm overflow-hidden transition-all">
      {/* Top Header & Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('write')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
              activeTab === 'write' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
              activeTab === 'preview' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowMentions(false);
            if (onCancel) {
              onCancel();
            } else {
              setIsExpanded(false);
            }
          }}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
          title={onCancel ? 'Cancel editing' : 'Collapse editor'}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Editor Body */}
      {activeTab === 'write' ? (
        <div className="p-3 space-y-2 relative">
          {/* Markdown & Jira Formatting Toolbar */}
          <div className="flex flex-wrap items-center gap-1 pb-1 text-slate-600 border-b border-slate-100">
            <button
              type="button"
              onClick={() => insertFormatting('**', '**', 'bold text')}
              className="rounded-md p-1.5 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Bold (**text**)"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('*', '*', 'italic text')}
              className="rounded-md p-1.5 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Italic (*text*)"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('`', '`', 'code')}
              className="rounded-md p-1.5 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Inline Code (`code`)"
            >
              <Code className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('> ', '', 'quote')}
              className="rounded-md p-1.5 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Quote (> quote)"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('- ', '', 'list item')}
              className="rounded-md p-1.5 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Bullet List (- item)"
            >
              <List className="h-3.5 w-3.5" />
            </button>

            <span className="h-3.5 w-px bg-slate-200 mx-1" />

            {/* Attach Image Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingImage}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Attach or upload image"
            >
              <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
              <span>Image</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* Mention Button */}
            <button
              type="button"
              onClick={() => {
                const textarea = textareaRef.current;
                const pos = textarea ? textarea.selectionStart : content.length;
                const before = content.substring(0, pos);
                const after = content.substring(pos);
                const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' @' : '@';
                const newAtIdx = before.length + (prefix === ' @' ? 1 : 0);
                setContent(`${before}${prefix}${after}`);
                setMentionQuery('');
                setMentionStartIndex(newAtIdx);
                setActiveMentionIndex(0);
                setShowMentions(true);
                setTimeout(() => {
                  if (textarea) {
                    textarea.focus();
                    const nextPos = before.length + prefix.length;
                    textarea.setSelectionRange(nextPos, nextPos);
                  }
                }, 0);
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Mention a team member (@name)"
            >
              <AtSign className="h-3.5 w-3.5 text-indigo-500" />
              <span>Mention</span>
            </button>

            {isUploadingImage && (
              <span className="flex items-center gap-1 text-[11px] text-indigo-600 font-medium ml-auto">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Attaching image...</span>
              </span>
            )}
          </div>

          {/* Textarea */}
          <textarea
            ref={textareaRef}
            rows={4}
            value={content}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="Write your comment... Type @ to mention someone, or press Ctrl+V to paste an image screenshot directly."
            className="w-full resize-y rounded-lg border-0 bg-transparent p-1 text-xs text-slate-900 focus:outline-hidden leading-relaxed min-h-[90px]"
          />

          {/* Jira-style Mention Autocomplete Panel (below textarea so typed text stays visible) */}
          {showMentions && members.length > 0 && (
            <div
              ref={mentionMenuRef}
              className="rounded-xl border border-indigo-200 bg-slate-50/90 p-1.5 shadow-sm"
            >
              <div className="flex items-center justify-between px-2 py-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {mentionQuery ? `Mention "@${mentionQuery}"` : 'Mention member'}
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

          {/* Live Image Thumbnail Strip */}
          {attachedImages.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Attached Images ({attachedImages.length})
              </p>
              <div className="flex flex-wrap gap-2.5">
                {attachedImages.map((img) => (
                  <div
                    key={img.id}
                    className="group relative rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-2xs"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-24 max-w-[180px] rounded-lg object-contain bg-white"
                    />
                    <div className="mt-1 flex items-center justify-between gap-1.5 px-0.5">
                      <p
                        className="max-w-[130px] truncate text-[10px] font-medium text-slate-500"
                        title={img.name}
                      >
                        {img.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => downloadMediaFile(img.dataUrl, img.name)}
                        className="rounded p-0.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                        title="Download image"
                        aria-label={`Download ${img.name}`}
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachedImage(img.id)}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-800 p-1 text-white shadow-sm hover:bg-rose-600 transition-colors cursor-pointer"
                      title="Remove image"
                      aria-label={`Remove ${img.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Preview Tab */
        <div className="p-4 bg-slate-50/50 min-h-[120px]">
          {content.trim() || attachedImages.length > 0 ? (
            <RichCommentContent content={buildCombinedContent()} members={members} />
          ) : (
            <p className="text-xs text-slate-400 italic">Nothing to preview yet. Write some markdown or paste an image!</p>
          )}
        </div>
      )}

      {/* Footer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2 text-xs">
        <span className="hidden sm:inline text-[11px] text-slate-400">
          Pro-tip: Paste screenshots directly with <kbd className="font-mono bg-white border border-slate-200 px-1 py-0.5 rounded shadow-2xs">Ctrl+V</kbd>
        </span>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => {
              setShowMentions(false);
              if (onCancel) {
                onCancel();
              } else {
                setIsExpanded(false);
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={(!content.trim() && attachedImages.length === 0) || isSubmitting}
            title={submitLabel || 'Send comment'}
            aria-label={submitLabel || 'Send comment'}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : submitLabel ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>{submitLabel}</span>
              </>
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
