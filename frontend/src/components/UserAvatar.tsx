import React, { useEffect, useState } from 'react';

export const getInitials = (name?: string): string => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const AVATAR_COLORS = [
  'bg-indigo-600 text-white',
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
  'bg-teal-600 text-white',
  'bg-cyan-600 text-white',
  'bg-purple-600 text-white',
];

export const getAvatarColor = (name?: string): string => {
  if (!name) return 'bg-slate-400 text-white';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-5 w-5 text-[9px] rounded-full',
  sm: 'h-6 w-6 text-[10px] rounded-full',
  md: 'h-7 w-7 text-xs rounded-full',
  lg: 'h-8 w-8 text-xs rounded-full',
  xl: 'h-16 w-16 text-xl rounded-2xl',
};

interface UserAvatarProps {
  name?: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  title?: string;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  title,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'User avatar'}
        title={title || name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 object-cover border border-slate-200/80 bg-white ${className}`}
      />
    );
  }

  return (
    <div
      title={title || name}
      aria-label={title || name || 'User avatar'}
      className={`flex ${sizeClass} shrink-0 items-center justify-center font-bold ${getAvatarColor(name)} ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
