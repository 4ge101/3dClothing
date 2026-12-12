import { useParams } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { EmptyState } from '@/components/ui/EmptyState';

export function PolicyPage() {
  const { type } = useParams<{ type: 'return' | 'privacy' | 'terms' }>();
  const { settings } = useStore();

  const meta =
    type === 'return'
      ? { title: 'Returns & Exchanges Policy', content: settings?.return_policy }
      : type === 'privacy'
      ? { title: 'Privacy Policy', content: settings?.privacy_policy }
      : { title: 'Terms & Conditions', content: settings?.terms_and_conditions };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
      <p className="text-[10px] uppercase tracking-widecaps text-muted mb-2">Store Policy</p>
      <h1 className="font-display text-4xl font-medium border-b border-hairline pb-5 mb-8">
        {meta.title}
      </h1>
      {meta.content?.trim() ? (
        <div className="prose prose-sm max-w-none text-muted whitespace-pre-line leading-relaxed">
          {meta.content}
        </div>
      ) : (
        <EmptyState
          title="Policy not published yet"
          description="The store owner can configure this policy anytime inside Admin Settings."
          actionLabel="Return to Storefront"
          actionTo="/"
        />
      )}
    </div>
  );
}
