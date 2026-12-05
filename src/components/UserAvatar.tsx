import React, { useState, useEffect } from 'react';
import { isSafeAvatarUrl } from '../utils/avatar';

interface UserAvatarProps {
  user?: {
    full_name?: string;
    username?: string;
    avatar_url?: string;
  } | null;
  sizeClass?: string;
  roundedClass?: string;
  bgClass?: string;
  textClass?: string;
  fallbackLabel?: string;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  sizeClass = 'w-8 h-8',
  roundedClass = 'rounded-full',
  bgClass = 'bg-blue-600 text-white',
  textClass = 'text-xs font-bold',
  fallbackLabel = 'م',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarSrc = user?.avatar_url;

  useEffect(() => {
    setImgFailed(false);
  }, [avatarSrc]);

  const showImage = Boolean(avatarSrc && isSafeAvatarUrl(avatarSrc) && !imgFailed);
  const displayName = (user?.full_name || user?.username || fallbackLabel).trim();
  const initial = displayName ? displayName.charAt(0) : fallbackLabel;

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${
        showImage ? 'bg-slate-200 dark:bg-slate-800' : bgClass
      } ${textClass} flex items-center justify-center overflow-hidden shrink-0 select-none ${className}`}
    >
      {showImage ? (
        <img
          src={avatarSrc}
          alt={displayName}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};
