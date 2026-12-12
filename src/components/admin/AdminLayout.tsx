import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Boxes,
  Compass,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Sliders,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { SetupBanner } from '@/components/ui/SetupBanner';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/hero-studio', label: '3D Hero Studio (AI)', icon: Sparkles },
  { to: '/admin/world', label: '3D World Manager', icon: Compass },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/categories', label: 'Categories & Collections', icon: FolderTree },
  { to: '/admin/homepage', label: 'Homepage & Promotions', icon: Sliders },
  { to: '/admin/settings', label: 'Store Settings', icon: Settings },
];

export function AdminLayout() {
  const { user, signOut } = useAuth();
  const { settings } = useStore();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/admin/login', { replace: true });
  };

  const navList = (
    <nav aria-label="Admin navigation" className="flex-1 px-3 py-5 space-y-1">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-ink text-canvas'
                : 'text-muted hover:text-ink hover:bg-linen'
            }`
          }
        >
          <Icon className="w-4 h-4 shrink-0" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <SetupBanner />

      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-hairline bg-white">
          <div className="h-16 px-5 border-b border-hairline flex items-center justify-between">
            <Link to="/admin" className="min-w-0">
              <p className="font-display text-lg font-medium uppercase tracking-editorial truncate">
                {settings?.brand_name || 'Admin'}
              </p>
              <p className="text-[10px] uppercase tracking-editorial text-muted">Control Center</p>
            </Link>
          </div>
          {navList}
          <div className="p-4 border-t border-hairline space-y-2">
            <Link
              to="/"
              target="_blank"
              className="flex items-center justify-between px-3 py-2 text-xs text-muted hover:text-ink hover:bg-linen transition-colors"
            >
              <span>View Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-800 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div className="w-64 bg-white border-r border-hairline flex flex-col shadow-xl">
              <div className="h-16 px-5 border-b border-hairline flex items-center justify-between">
                <span className="font-display text-lg uppercase tracking-editorial">
                  {settings?.brand_name || 'Admin'}
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close sidebar"
                  className="p-1 text-muted hover:text-ink"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navList}
              <div className="p-4 border-t border-hairline space-y-2">
                <Link
                  to="/"
                  className="flex items-center justify-between px-3 py-2 text-xs text-muted hover:text-ink"
                >
                  <span>View Storefront</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-800 hover:bg-red-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss navigation"
              className="flex-1 bg-ink/40"
              onClick={() => setSidebarOpen(false)}
            />
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 border-b border-hairline bg-white px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open admin menu"
                className="lg:hidden p-1.5 text-ink"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-[11px] uppercase tracking-editorial text-muted hidden sm:inline">
                Administrator Dashboard
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="text-muted hidden sm:inline truncate max-w-[220px]">
                {user?.email}
              </span>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 border border-hairline px-3 py-1.5 text-[11px] uppercase tracking-editorial hover:border-ink transition-colors"
              >
                Storefront
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
