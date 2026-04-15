import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'tertiary' | 'outline';
  className?: string;
}

export default function Badge({ children, variant = 'primary', className }: BadgeProps) {
  const variants = {
    primary: 'bg-blue/10 text-blue border-blue/20',
    secondary: 'bg-green/10 text-green border-green/20',
    tertiary: 'bg-red/10 text-red border-red/20',
    outline: 'bg-transparent text-muted border-border/20',
  };

  return (
    <span className={cn("px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border", variants[variant], className)}>
      {children}
    </span>
  );
}
