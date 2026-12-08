import type { ActiveTab, FeatureSettings } from '../types/invoice';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: ActiveTab;
  settings: FeatureSettings;
  onSelectTab: (tab: ActiveTab) => void;
  onCreateNewInvoice: () => void;
  invoiceCount: number;
  templateCount: number;
  clientCount: number;
}

export function TopBar({
  activeTab,
  settings,
  onSelectTab,
  onCreateNewInvoice,
  invoiceCount,
  templateCount,
  clientCount,
}: TopBarProps) {
  const navItems: { id: ActiveTab; label: string; count: number | null }[] = [
    { id: 'editor', label: 'Create', count: null },
    ...(settings.showClientsDirectory
      ? [{ id: 'clients' as ActiveTab, label: 'Clients', count: clientCount }]
      : []),
    { id: 'invoices', label: 'Invoices', count: invoiceCount },
    ...(settings.showTemplates
      ? [{ id: 'templates' as ActiveTab, label: 'Templates', count: templateCount }]
      : []),
    { id: 'profile', label: 'Profile', count: null },
    { id: 'settings', label: 'Settings', count: null },
  ];

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#18181B] focus:text-white focus:px-4 focus:py-2 focus:rounded-md focus:text-sm"
      >
        Skip to content
      </a>
      <header className="no-print bg-white border-b border-zinc-200/90">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#editor"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('editor');
            }}
            className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            Folio
          </a>

          {/* Zone 2: Clean single-line text navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-14 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'text-zinc-950 font-semibold'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== null && (
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                      {item.count}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1D4ED8]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Optional install button (auto-hidden when installed) + Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onCreateNewInvoice}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Invoice
            </button>
          </div>
        </div>

        {/* Compact mobile navigation row with 44px touch targets */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-zinc-200/80 px-2 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive ? 'text-zinc-950 font-semibold' : 'text-zinc-500 active:text-zinc-900'
                }`}
              >
                <span>{item.label}</span>
                {item.count !== null && (
                  <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                    {item.count}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>
    </>
  );
}
