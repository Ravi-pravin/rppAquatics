import { useState } from 'react';

function AvatarImage({ src, onFail }) {
  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      className="profile-avatar-img"
      onError={onFail}
    />
  );
}

export default function ProfileAvatar({ avatarUrl = '', name = '', size = 'sm' }) {
  const [failedUrl, setFailedUrl] = useState('');
  const showPhoto = Boolean(avatarUrl && failedUrl !== avatarUrl);
  const sizeClass = size === 'lg' ? 'profile-avatar-lg' : 'profile-avatar-sm';

  return (
    <span className={`profile-avatar ${sizeClass}`} aria-hidden="true" title={name || undefined}>
      {showPhoto ? (
        <AvatarImage
          key={avatarUrl}
          src={avatarUrl}
          onFail={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        <svg
          className="profile-avatar-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 21a8 8 0 0 0-16 0" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )}
    </span>
  );
}
