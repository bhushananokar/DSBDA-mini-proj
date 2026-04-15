import React from 'react';

export default function SkeletonCard() {
  return (
    <div className="bg-surface-container-low rounded-xl p-6 ghost-border animate-pulse space-y-4">
      <div className="flex justify-between">
        <div className="w-20 h-3 bg-surface-container-highest rounded" />
        <div className="w-8 h-8 bg-surface-container-highest rounded-lg" />
      </div>
      <div className="w-32 h-8 bg-surface-container-highest rounded" />
    </div>
  );
}
