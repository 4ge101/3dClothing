import React from 'react';
import { Link } from 'react-router-dom';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="border border-hairline bg-white/70 px-8 py-16 text-center max-w-2xl mx-auto">
      {icon && <div className="flex justify-center mb-4 text-muted">{icon}</div>}
      <h2 className="font-display text-2xl font-medium text-ink mb-2">{title}</h2>
      <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && actionTo && (
        <div className="mt-6">
          <Link to={actionTo} className="btn-primary">
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && onAction && !actionTo && (
        <div className="mt-6">
          <button type="button" onClick={onAction} className="btn-primary">
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
