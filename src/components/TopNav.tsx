import { MapPin, CalendarClock, Navigation, LayoutDashboard, Bell } from 'lucide-react';
import type { AppView } from '../types/transit';

interface TopNavProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  activeAlertsCount: number;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'map', label: 'Live Map' },
  { id: 'schedules', label: 'Schedules' },
  { id: 'driver', label: 'Driver' },
  { id: 'fleet', label: 'Fleet' },
];

export function TopNav({ activeView, onChangeView, activeAlertsCount }: TopNavProps) {
  return (
    <>
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 h-14 sm:h-16">
        <div className="h-full max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onChangeView('map')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded"
          >
            Live Transport
          </button>

          {/* Zone 2: 4 single-line text navigation links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded ${
                    isActive
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-blue-700" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onChangeView('alerts')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
                activeView === 'alerts'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Alerts</span>
              {activeAlertsCount > 0 && (
                <span className="tabular-nums text-xs opacity-90">({activeAlertsCount})</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Compact mobile thumb-zone navigation (keeps sticky footprint compact) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-14"
      >
        <button
          type="button"
          onClick={() => onChangeView('map')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium ${
            activeView === 'map' ? 'text-blue-700' : 'text-slate-600'
          }`}
        >
          <MapPin className="w-4 h-4" aria-hidden="true" />
          <span>Map</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('schedules')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium ${
            activeView === 'schedules' ? 'text-blue-700' : 'text-slate-600'
          }`}
        >
          <CalendarClock className="w-4 h-4" aria-hidden="true" />
          <span>Times</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('driver')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium ${
            activeView === 'driver' ? 'text-blue-700' : 'text-slate-600'
          }`}
        >
          <Navigation className="w-4 h-4" aria-hidden="true" />
          <span>Driver</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('fleet')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium ${
            activeView === 'fleet' ? 'text-blue-700' : 'text-slate-600'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
          <span>Fleet</span>
        </button>
      </nav>
    </>
  );
}
