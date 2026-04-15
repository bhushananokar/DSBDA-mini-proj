import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onClose?: () => void;
}

export default function ErrorBanner({ message, onClose }: ErrorBannerProps) {
  return (
    <div className="bg-red/10 border border-red/20 rounded-xl p-4 flex items-center justify-between gap-4 animate-in slide-in-from-top-2 duration-300">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-red/20 rounded-lg">
          <AlertCircle className="text-red w-5 h-5" />
        </div>
        <div>
          <p className="text-sm font-bold text-red">System Error</p>
          <p className="text-xs text-red/80">{message}</p>
        </div>
      </div>
      {onClose && (
        <button onClick={onClose} className="p-1 hover:bg-red/20 rounded-lg transition-colors">
          <X className="text-red w-4 h-4" />
        </button>
      )}
    </div>
  );
}
