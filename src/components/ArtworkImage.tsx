import React, { useEffect, useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ArtworkImageProps {
  src?: string;
  fallbackSrcs?: Array<string | undefined>;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  fallbackSrcs,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
}) => {
  const candidatesKey = useMemo(() => {
    const raw = [src, ...(fallbackSrcs || [])]
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean);
    return Array.from(new Set(raw)).join('\n');
  }, [src, fallbackSrcs]);

  const candidates = useMemo(
    () => (candidatesKey ? candidatesKey.split('\n') : []),
    [candidatesKey]
  );

  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidatesKey]);

  const activeSrc = candidates[candidateIdx];

  if (!activeSrc) {
    return (
      <div className="w-full h-full bg-[#EFECE5] flex flex-col items-center justify-center p-6 text-center text-stone-500 border border-stone-200">
        <ImageOff className="w-7 h-7 mb-2 text-stone-400" strokeWidth={1.5} />
        <span className="text-xs font-medium text-stone-600 line-clamp-2">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setCandidateIdx((prev) => prev + 1)}
      className={className}
    />
  );
};
