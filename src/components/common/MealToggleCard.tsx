import React from 'react';
import { Utensils, Users, Plus, Minus } from 'lucide-react';
import { ToggleSwitch } from './ToggleSwitch';
import { Badge } from './Badge';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface MealToggleCardProps {
  sessionName: 'Breakfast' | 'Lunch' | 'Dinner';
  unitValue: number;
  timeRange: string;
  cutoffTime: string;
  isMealOn: boolean;
  onToggleMeal: (isOn: boolean) => void;
  guestCount: number;
  onGuestCountChange: (count: number) => void;
  onBookGuestMeals?: () => void;
  isBookingGuests?: boolean;
  notes?: string;
  onNotesChange?: (notes: string) => void;
  menuItemName?: string;
  dietaryTags?: string[];
  disabled?: boolean;
  className?: string;
  pendingState?: 'ON' | 'OFF' | null;
  isCutoffPassed?: boolean;
}

export const MealToggleCard: React.FC<MealToggleCardProps> = ({
  sessionName,
  unitValue,
  timeRange,
  cutoffTime,
  isMealOn,
  onToggleMeal,
  guestCount,
  onGuestCountChange,
  onBookGuestMeals,
  isBookingGuests = false,
  notes,
  onNotesChange,
  menuItemName,
  dietaryTags = [],
  disabled = false,
  className,
  pendingState,
  isCutoffPassed = false,
}) => {
  // If there is a pending state for tomorrow, the toggle switch reflects what will be active tomorrow
  const displayToggleOn = pendingState !== undefined && pendingState !== null ? pendingState === 'ON' : isMealOn;

  return (
    <div
      className={twMerge(
        clsx(
          'bg-white rounded-card border transition-all duration-200 p-5 shadow-level1 overflow-hidden',
          isMealOn
            ? 'border-l-4 border-l-terracotta border-slate-border/80'
            : 'border-l-4 border-l-slate-200 border-slate-border/50 bg-slate-50/30',
          disabled && 'opacity-60 pointer-events-none',
          className
        )
      )}
    >
      {/* Session Title & Master Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className={clsx(
              'w-11 h-11 rounded-button flex items-center justify-center shrink-0 transition-colors',
              isMealOn
                ? 'bg-terracotta-container text-terracotta-dark'
                : 'bg-slate-100 text-slate-muted'
            )}
          >
            <Utensils className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-display font-bold text-base text-slate-deep">
                {sessionName}
              </h4>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-canvas-tint text-slate-muted border border-slate-border/40">
                {unitValue.toFixed(1)} unit
              </span>
            </div>
            <p className="text-xs text-slate-muted mt-0.5 font-body">
              {timeRange} • Cutoff: {cutoffTime}
            </p>
          </div>
        </div>

        {/* Master ON/OFF Switch */}
        <div className="flex items-center gap-2">
          {isCutoffPassed && (
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
              Cutoff Passed
            </span>
          )}
          <span
            className={clsx(
              'text-xs font-bold uppercase tracking-wider',
              displayToggleOn ? 'text-terracotta' : 'text-slate-muted'
            )}
          >
            {displayToggleOn ? 'ON' : 'OFF'}
          </span>
          <ToggleSwitch
            checked={displayToggleOn}
            onChange={onToggleMeal}
            disabled={disabled}
            size="md"
          />
        </div>
      </div>

      {/* Sticky status details */}
      <div className="mt-3 pt-2.5 border-t border-slate-border/40 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-muted">Today:</span>
          <span className={clsx('font-bold', isMealOn ? 'text-terracotta' : 'text-slate-deep')}>
            {isMealOn ? 'ON' : 'OFF'}
          </span>
          {isCutoffPassed && <span className="text-[10px] text-slate-muted">(Locked)</span>}
        </div>

        {pendingState ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-amber-50 rounded-md border border-amber-200 text-amber-900 text-[11px]">
            <span className="font-medium">Tomorrow:</span>
            <span className="font-bold">{pendingState}</span>
            <span className="text-amber-700 text-[10px]">(Pending)</span>
          </div>
        ) : isCutoffPassed ? (
          <span className="text-[11px] text-slate-muted italic">Changes apply from tomorrow</span>
        ) : null}
      </div>

      {/* Menu & Dietary tags if provided */}
      {menuItemName && (
        <div className="mt-4 p-3 bg-canvas-tint/70 rounded-input border border-slate-border/30 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span
              className={clsx(
                'text-xs font-body',
                menuItemName === 'No dish scheduled yet'
                  ? 'text-slate-muted italic'
                  : 'font-semibold text-slate-deep'
              )}
            >
              {menuItemName}
            </span>
          </div>
          {dietaryTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-0.5">
              {dietaryTags.map((tag) => (
                <Badge key={tag} variant="dietary" size="sm">
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Guest Meals Stepper */}
      <div className="mt-4 pt-3 border-t border-slate-border/50 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-deep">
          <Users className="w-4 h-4 text-sage" />
          <span>Guest Meals (+{unitValue.toFixed(1)} rate each)</span>
        </div>

        <div className="inline-flex items-center gap-2 bg-canvas-tint px-2 py-1 rounded-full border border-slate-border/50">
          <button
            type="button"
            onClick={() => onGuestCountChange(Math.max(0, guestCount - 1))}
            disabled={disabled || guestCount <= 0}
            className="w-7 h-7 rounded-full bg-white text-slate-deep flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-subtle tactile-btn"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-display font-bold text-sm w-5 text-center text-slate-deep">
            {guestCount}
          </span>
          <button
            type="button"
            onClick={() => onGuestCountChange(guestCount + 1)}
            disabled={disabled}
            className="w-7 h-7 rounded-full bg-white text-slate-deep flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 shadow-subtle tactile-btn"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {onBookGuestMeals && guestCount > 0 && (
            <button
              type="button"
              onClick={onBookGuestMeals}
              disabled={disabled || isBookingGuests}
              className="ml-1 px-2.5 h-7 rounded-full bg-terracotta text-white text-[11px] font-bold hover:opacity-90 disabled:opacity-50 transition-all"
            >
              {isBookingGuests ? 'Booking...' : 'Book'}
            </button>
          )}
        </div>
      </div>

      {/* Notes / Special Requests */}
      {onNotesChange && (
        <div className="mt-3">
          <input
            type="text"
            value={notes || ''}
            onChange={(e) => onNotesChange(e.target.value)}
            disabled={disabled}
            placeholder="Special instructions or guest dietary note..."
            className="w-full h-10 px-3 text-xs bg-canvas-tint rounded-input border border-transparent focus:bg-white focus:border-terracotta focus:outline-none placeholder:text-slate-light"
          />
        </div>
      )}
    </div>
  );
};
