import React, { useState } from 'react';
import { AtSign, X, Maximize2, Download } from 'lucide-react';
import { downloadMediaFile } from '../../utils/downloadMedia';
import type { WorkspaceMember } from '../../types';

export const stripMarkdown = (text?: string): string => {
  if (!text) return '';
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[image]')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
};

interface RichCommentContentProps {
  content: string;
  members?: WorkspaceMember[];
}

const SAFE_DATA_IMAGE_SRC_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const isSafeImageSrc = (src: string): boolean => {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().startsWith('data:')) {
    return SAFE_DATA_IMAGE_SRC_RE.test(trimmed);
  }
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
};

export const RichCommentContent: React.FC<RichCommentContentProps> = ({ content, members = [] }) => {
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);

  // Parse markdown images !\[(.*?)\]\((.*?)\) and split into segments
  const renderFormattedText = (text: string) => {
    // Member names sorted by length descending so longer full names match first
    const sortedMembers = [...members].sort((a, b) => b.name.length - a.name.length);

    // Build regex pattern for known member names
    const memberPatterns = sortedMembers.map((m) => m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const mentionRegex = memberPatterns
      ? new RegExp(`(@(?:${memberPatterns})|@[a-zA-Z0-9_.-]+)`, 'g')
      : /(@[a-zA-Z0-9_.-]+)/g;

    const parts = text.split(mentionRegex);

    return parts.map((part, index) => {
      if (part.startsWith('@')) {
        const rawName = part.substring(1);
        const isKnown = members.some((m) => m.name.toLowerCase() === rawName.toLowerCase());

        return (
          <span
            key={index}
            className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors ${
              isKnown
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <AtSign className="h-2.5 w-2.5 opacity-70" />
            <span>{rawName}</span>
          </span>
        );
      }

      // Check inline code: `code`
      const codeParts = part.split(/(`[^`]+`)/g);
      return codeParts.map((sub, sIdx) => {
        if (sub.startsWith('`') && sub.endsWith('`') && sub.length > 1) {
          return (
            <code
              key={`${index}-${sIdx}`}
              className="rounded-md bg-slate-100 border border-slate-200 px-1 py-0.5 font-mono text-[11px] text-pink-600"
            >
              {sub.slice(1, -1)}
            </code>
          );
        }

        // Check bold **bold**
        const boldParts = sub.split(/(\*\*[^*]+\*\*)/g);
        return boldParts.map((bSub, bIdx) => {
          if (bSub.startsWith('**') && bSub.endsWith('**') && bSub.length > 3) {
            return (
              <strong key={`${index}-${sIdx}-${bIdx}`} className="font-bold text-slate-900">
                {bSub.slice(2, -2)}
              </strong>
            );
          }

          // Check italic *italic*
          const italicParts = bSub.split(/(\*[^*]+\*)/g);
          return italicParts.map((iSub, iIdx) => {
            if (iSub.startsWith('*') && iSub.endsWith('*') && iSub.length > 2) {
              return (
                <em key={`${index}-${sIdx}-${bIdx}-${iIdx}`} className="italic">
                  {iSub.slice(1, -1)}
                </em>
              );
            }
            return iSub;
          });
        });
      });
    });
  };

  // Split lines into blocks (images, blockquotes, lists, standard lines)
  const lines = content.split('\n');

  return (
    <div className="space-y-1.5 text-xs text-slate-800 leading-relaxed break-words">
      {lines.map((line, lIdx) => {
        const trimmed = line.trim();

        // Check for markdown image: ![alt](url)
        const imageMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
        if (imageMatch) {
          const alt = imageMatch[1];
          const src = imageMatch[2];
          if (!isSafeImageSrc(src)) {
            return (
              <p key={lIdx} className="text-[11px] italic text-slate-400">
                [Blocked unsafe image source]
              </p>
            );
          }

          return (
            <div key={lIdx} className="my-2 group relative inline-block max-w-full">
              <img
                src={src}
                alt={alt || 'Attached image'}
                loading="lazy"
                onClick={() => setLightboxImage({ src, alt: alt || 'Attached image' })}
                className="max-h-72 max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-xs cursor-zoom-in hover:shadow-md transition-shadow"
              />
              <div className="absolute right-2 top-2 flex items-center gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadMediaFile(src, alt || 'attachment');
                  }}
                  className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 transition-colors cursor-pointer"
                  title="Download image"
                  aria-label={`Download ${alt || 'image'}`}
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxImage({ src, alt: alt || 'Attached image' })}
                  className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 transition-colors cursor-pointer"
                  title="View full resolution"
                  aria-label="View full resolution"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        }

        // Headings (#, ##, ###)
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={lIdx} className="text-xs font-bold text-slate-900 pt-1">
              {renderFormattedText(trimmed.slice(4))}
            </h5>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h4 key={lIdx} className="text-sm font-bold text-slate-900 pt-1">
              {renderFormattedText(trimmed.slice(3))}
            </h4>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h3 key={lIdx} className="text-base font-bold text-slate-900 pt-1">
              {renderFormattedText(trimmed.slice(2))}
            </h3>
          );
        }

        // Check for Blockquote
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={lIdx}
              className="my-1 border-l-2 border-indigo-400 bg-slate-50 px-3 py-1 italic text-slate-600 rounded-r-md"
            >
              {renderFormattedText(trimmed.slice(2))}
            </blockquote>
          );
        }

        // Check for Ordered List item
        const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (orderedMatch) {
          return (
            <div key={lIdx} className="ml-2 flex items-start gap-2 text-slate-700">
              <span className="font-semibold text-slate-500 shrink-0">{orderedMatch[1]}.</span>
              <span className="min-w-0 flex-1">{renderFormattedText(orderedMatch[2])}</span>
            </div>
          );
        }

        // Check for Bullet List item
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <li key={lIdx} className="ml-4 list-disc text-slate-700">
              {renderFormattedText(trimmed.slice(2))}
            </li>
          );
        }

        // Standard paragraph line
        if (!trimmed) {
          return <div key={lIdx} className="h-2" />;
        }

        return <p key={lIdx}>{renderFormattedText(line)}</p>;
      })}

      {/* Lightbox Modal for Fullscreen Image View */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-h-[90vh] max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
            <div className="absolute -top-11 left-0 right-0 flex items-center justify-between gap-4">
              <span className="truncate text-xs font-medium text-white/90">{lightboxImage.alt}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadMediaFile(lightboxImage.src, lightboxImage.alt)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/35 transition-colors cursor-pointer"
                  title="Download image"
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="rounded-full bg-white/20 p-1.5 text-white hover:bg-white/35 transition-colors cursor-pointer"
                  title="Close"
                  aria-label="Close lightbox"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              className="max-h-[85vh] max-w-[85vw] rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
