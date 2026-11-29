import React, { useState, useEffect, useCallback } from 'react';
import {
  Receipt,
  PlusCircle,
  Search,
  RefreshCw,
  Info,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import type { ExpenseDto, ExpenseCategory, CreateExpenseRequest } from '../../types';
import { getTodayDhaka } from '../../utils/dhakaDate';
import {
  Card,
  Button,
  Input,
  Modal,
  Alert,
  Skeleton,
} from '../../components/common';
import { clsx } from 'clsx';

interface CategoryConfig {
  id: ExpenseCategory;
  label: string;
  shortLabel: string;
  accountingRule: string;
  description: string;
  badgeStyle: string;
}

const CATEGORIES: CategoryConfig[] = [
  {
    id: 'MEAL_VARIABLE',
    label: 'Meal Variable (Groceries, Meat, Fish, Veg, Spices)',
    shortLabel: 'Meal Variable',
    accountingRule: 'Meal Rate pool: Σ Expenses / Σ Consumed Meals',
    description: 'Groceries, vegetables, meat, fish, spices, cooking oil, rice, dal.',
    badgeStyle: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  },
  {
    id: 'FIXED_OVERHEAD',
    label: 'Fixed Overhead (Cook Salary, Gas, Utilities, Wi-Fi, Feasts)',
    shortLabel: 'Fixed Overhead',
    accountingRule: 'Equal 1/N split across all active mess members',
    description: 'Cook/maid salary, LPG gas refills, electricity, water, Wi-Fi, cleaning supplies, feasts and picnics.',
    badgeStyle: 'bg-blue-50 text-blue-700 border-blue-300',
  },
];

const ALL_CATEGORY_CONFIGS: Record<string, { shortLabel: string; badgeStyle: string }> = {
  MEAL_VARIABLE: { shortLabel: 'Meal Variable', badgeStyle: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  FIXED_OVERHEAD: { shortLabel: 'Fixed Overhead', badgeStyle: 'bg-blue-50 text-blue-700 border-blue-300' },
};

/**
 * Validates expense item descriptions to prevent empty, too-short, or keyboard-mashed garbage input.
 */
const validateExpenseTitle = (title: string): string | null => {
  const trimmed = title.trim();
  if (!trimmed) return 'Please enter an expense title / description.';
  if (trimmed.length < 3) return 'Expense title must be at least 3 characters long.';
  if (trimmed.length > 120) return 'Expense title must be under 120 characters.';
  // Must contain letters (supports English and Bengali)
  if (!/[a-zA-Z\u0980-\u09FF]/.test(trimmed)) {
    return 'Expense title must contain descriptive text/letters.';
  }
  // Prevent single repeated character spam (e.g. "aaaaa" or "......")
  if (/^(.)\1{3,}$/i.test(trimmed)) {
    return 'Expense title appears invalid (repeated characters).';
  }
  // Detect keyboard mashing in long continuous words without vowels (e.g., "ratgaeynyre" or "qwrtyp")
  const words = trimmed.split(/\s+/);
  for (const word of words) {
    const cleanWord = word.replace(/[^a-zA-Z]/g, '');
    if (cleanWord.length >= 7 && !/[aeiouyAEIOUY]/.test(cleanWord)) {
      return `"${word}" does not appear to be a valid item name.`;
    }
  }
  return null;
};

export const ManagerExpenseScreen: React.FC = () => {
  const { activeMembership } = useAuth();
  const [expenses, setExpenses] = useState<ExpenseDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<ExpenseCategory>('MEAL_VARIABLE');
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newExpenseDate, setNewExpenseDate] = useState(
    getTodayDhaka() // Use Asia/Dhaka date — toISOString() gives UTC which is one day behind pre-6 AM
  );
  const [newReceiptUrl, setNewReceiptUrl] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Soft confirmation modal state for oversized amounts
  const [showHighAmountModal, setShowHighAmountModal] = useState(false);
  const [pendingExpensePayload, setPendingExpensePayload] = useState<CreateExpenseRequest | null>(null);

  // Correction modal state
  const [expenseToCorrect, setExpenseToCorrect] = useState<ExpenseDto | null>(null);
  const [correctionAmount, setCorrectionAmount] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [isSubmittingCorrection, setIsSubmittingCorrection] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fetchExpenses = useCallback(async () => {
    if (!activeMembership?.messId) return;
    setIsLoading(true);
    try {
      const data = await api.get<ExpenseDto[]>(
        `/expenses?messId=${activeMembership.messId}`
      );
      setExpenses(data);
    } catch (err: any) {
      console.error('Failed to load expenses:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to fetch expense records',
      });
    } finally {
      setIsLoading(false);
    }
  }, [activeMembership?.messId]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const handleOpenModal = () => {
    setNewCategory('MEAL_VARIABLE');
    setNewTitle('');
    setNewAmount('');
    setNewReceiptUrl('');
    setNewNotes('');
    setIsModalOpen(true);
  };

  const executeCreateExpense = async (payload: CreateExpenseRequest) => {
    if (!activeMembership?.messId) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      await api.post<ExpenseDto>('/expenses', {
        ...payload,
        messId: activeMembership.messId,
      });

      setFeedback({
        type: 'success',
        message: `Successfully recorded ৳${payload.amount.toFixed(2)} under ${
          CATEGORIES.find((c) => c.id === payload.category)?.shortLabel
        } for "${payload.title}".`,
      });

      // Reset modal fields
      setIsModalOpen(false);
      setShowHighAmountModal(false);
      setPendingExpensePayload(null);
      setNewTitle('');
      setNewAmount('');
      setNewReceiptUrl('');
      setNewNotes('');

      // Refresh list
      await fetchExpenses();
    } catch (err: any) {
      console.error('Failed to create expense:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to record expense. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMembership?.messId) return;

    const titleError = validateExpenseTitle(newTitle);
    if (titleError) {
      setFeedback({ type: 'error', message: titleError });
      return;
    }

    const parsedAmount = parseFloat(newAmount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ type: 'error', message: 'Please enter a valid expense amount' });
      return;
    }
    if (parsedAmount > 10000000) {
      setFeedback({ type: 'error', message: 'Expense amount exceeds the maximum allowable ceiling of ৳10,000,000.' });
      return;
    }

    const payload: CreateExpenseRequest = {
      category: newCategory,
      title: newTitle.trim(),
      amount: parsedAmount,
      expenseDate: newExpenseDate,
      receiptUrl: newReceiptUrl.trim() || undefined,
      notes: newNotes.trim() || undefined,
    };

    // Sanity check: Check for unusually large amount
    const avgExpense = expenses.length > 0 ? totalExpenseSum / expenses.length : 0;
    const isUnusuallyHigh = parsedAmount >= 50000 || (avgExpense > 0 && parsedAmount >= 10 * avgExpense && parsedAmount >= 10000);

    if (isUnusuallyHigh) {
      setPendingExpensePayload(payload);
      setShowHighAmountModal(true);
      return;
    }

    await executeCreateExpense(payload);
  };

  const handleCreateCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseToCorrect || !activeMembership?.messId) return;

    const parsedDeduction = parseFloat(correctionAmount);
    if (isNaN(parsedDeduction) || parsedDeduction <= 0) {
      setFeedback({ type: 'error', message: 'Please enter a valid positive deduction amount.' });
      return;
    }

    if (!correctionReason.trim()) {
      setFeedback({ type: 'error', message: 'A reason is required to record an expense correction.' });
      return;
    }

    const existingCorrectionsSum = expenses
      .filter((exp) => exp.correctsExpenseId === expenseToCorrect.id)
      .reduce((sum, exp) => sum + Math.abs(exp.amount), 0);

    const maxAllowable = expenseToCorrect.amount - existingCorrectionsSum;
    if (parsedDeduction > maxAllowable) {
      setFeedback({
        type: 'error',
        message: `Correction amount (৳${parsedDeduction.toFixed(2)}) cannot exceed remaining expense balance of ৳${maxAllowable.toFixed(2)}.`,
      });
      return;
    }

    setIsSubmittingCorrection(true);
    try {
      await api.post<ExpenseDto>('/expenses', {
        category: expenseToCorrect.category,
        title: `Correction: ${expenseToCorrect.title}`,
        amount: -parsedDeduction,
        expenseDate: getTodayDhaka(),
        reason: correctionReason.trim(),
        correctsExpenseId: expenseToCorrect.id,
        messId: activeMembership.messId,
      });

      setFeedback({
        type: 'success',
        message: `Successfully recorded correction of -৳${parsedDeduction.toFixed(2)} for "${expenseToCorrect.title}".`,
      });
      setExpenseToCorrect(null);
      setCorrectionAmount('');
      setCorrectionReason('');
      await fetchExpenses();
    } catch (err: any) {
      console.error('Failed to create correction:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to record correction entry.',
      });
    } finally {
      setIsSubmittingCorrection(false);
    }
  };

  // Filtered expenses
  const filteredExpenses = React.useMemo(() => {
    return expenses.filter((exp) => {
      const matchCategory =
        selectedCategory === 'ALL' || exp.category === selectedCategory;
      const matchSearch =
        searchQuery === '' ||
        exp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.recordedByName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (exp.notes && exp.notes.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCategory && matchSearch;
    });
  }, [expenses, selectedCategory, searchQuery]);

  // Aggregate totals
  const totalExpenseSum = React.useMemo(() => {
    return expenses.reduce((sum, e) => sum + e.amount, 0);
  }, [expenses]);

  // Category breakdown amounts
  const categoryTotals = React.useMemo(() => {
    const totals: Record<string, number> = {};
    for (const cat of CATEGORIES) {
      totals[cat.id] = 0;
    }
    for (const e of expenses) {
      totals[e.category] = (totals[e.category] || 0) + e.amount;
    }
    return totals;
  }, [expenses]);

  const role = activeMembership?.role;
  const isManager = role === 'PRIMARY_MANAGER' || role === 'MANAGER' || role === 'OWNER';

  if (!isManager) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="p-8 bg-status-error/10 border border-status-error/30 rounded-card inline-flex flex-col items-center gap-3">
          <ShieldAlert className="w-12 h-12 text-status-error" />
          <h2 className="text-xl font-bold font-display text-slate-deep">Access Denied</h2>
          <p className="text-sm text-slate-muted max-w-md">
            Only mess managers and owners have permission to access the expense management ledger and record purchases.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-card border border-slate-border shadow-subtle">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-terracotta">
            <Receipt className="w-4 h-4" />
            <span>4-Tier Expense Accounting</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-slate-deep mt-1">
            Mess Expenses Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-muted mt-0.5 max-w-2xl">
            Streamlined 4-tier model: variable meal ingredients, equal fixed overhead, 100% individual
            charges, and opt-in ad-hoc event splits.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchExpenses}
            isLoading={isLoading}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenModal}
            className="shadow-level1"
          >
            <PlusCircle className="w-4 h-4 mr-1.5" />
            Add New Expense
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert
          type={feedback.type}
          title={feedback.type === 'success' ? 'Expense Saved' : 'Error'}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      {/* 4-Tier Spend Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Total Card */}
        <div className="p-4 rounded-card bg-terracotta-container/30 border border-terracotta/40">
          <div className="text-[11px] font-bold text-terracotta-dark uppercase tracking-wider">
            Total Cycle Procurement
          </div>
          <div className="font-display font-extrabold text-xl sm:text-2xl text-slate-deep mt-1">
            ৳{totalExpenseSum.toLocaleString('en-US', { minimumFractionDigits: 0 })}
          </div>
          <div className="text-[10px] text-slate-muted mt-0.5">
            {expenses.length} total entries recorded
          </div>
        </div>

        {/* 4 Categories */}
        {CATEGORIES.map((cat) => {
          const amt = categoryTotals[cat.id] || 0;
          const pct = totalExpenseSum > 0 ? (amt / totalExpenseSum) * 100 : 0;
          return (
            <div
              key={cat.id}
              className="p-4 rounded-card bg-white border border-slate-border shadow-subtle flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-muted uppercase tracking-wider">
                    {cat.shortLabel}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {pct.toFixed(1)}%
                  </span>
                </div>
                <div className="font-display font-extrabold text-lg sm:text-xl text-slate-deep mt-1">
                  ৳{amt.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                </div>
              </div>
              <div className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100 flex items-center gap-1">
                <Info className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{cat.accountingRule}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Filter Bar */}
      <Card className="p-4 border border-slate-border shadow-subtle space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={clsx(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all tactile-btn',
                selectedCategory === 'ALL'
                  ? 'bg-slate-deep text-white shadow-subtle'
                  : 'bg-slate-100 text-slate-muted hover:bg-slate-200'
              )}
            >
              All Tiers ({expenses.length})
            </button>
            {CATEGORIES.map((cat) => {
              const count = expenses.filter((e) => e.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={clsx(
                    'px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all tactile-btn',
                    selectedCategory === cat.id
                      ? 'bg-terracotta text-white shadow-subtle'
                      : 'bg-canvas-tint text-slate-muted hover:bg-canvas-tint/80 border border-slate-border/60'
                  )}
                >
                  {cat.shortLabel} ({count})
                </button>
              );
            })}
          </div>

          {/* Text Search Input */}
          <div className="w-full md:w-72">
            <Input
              placeholder="Search title, member, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4 text-slate-muted" />}
            />
          </div>
        </div>

        {/* Mobile Card Conversion (< md) */}
        <div className="md:hidden space-y-3 p-3">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full rounded-card" />
              <Skeleton className="h-24 w-full rounded-card" />
            </div>
          ) : filteredExpenses.length === 0 ? (
            <div className="p-8 text-center text-slate-muted bg-canvas-tint/40 rounded-card border border-slate-border">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-2 text-slate-400">
                <Receipt className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm text-slate-deep">No expenses found</p>
              <p className="text-xs text-slate-muted mt-1">
                {searchQuery || selectedCategory !== 'ALL'
                  ? 'Try clearing your filters or search terms.'
                  : 'Record your first expense by clicking "Add New Expense" above.'}
              </p>
            </div>
          ) : (
            filteredExpenses.map((exp) => {
              const isCorr = exp.isCorrection || !!exp.correctsExpenseId || exp.amount < 0;
              const catConfig = ALL_CATEGORY_CONFIGS[exp.category];
              return (
                <div
                  key={exp.id}
                  className={clsx(
                    'bg-white border rounded-card p-4 shadow-subtle flex flex-col gap-2.5',
                    isCorr ? 'border-rose-300 bg-rose-50/20' : 'border-slate-border'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isCorr ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border bg-rose-50 text-rose-700 border-rose-300">
                          CORRECTION
                        </span>
                      ) : (
                        <span
                          className={clsx(
                            'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border',
                            catConfig?.badgeStyle || 'bg-slate-100 text-slate-700 border-slate-200'
                          )}
                        >
                          {catConfig?.shortLabel || exp.category}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-muted">{exp.expenseDate}</span>
                      {!isCorr && (
                        <button
                          type="button"
                          onClick={() => {
                            setExpenseToCorrect(exp);
                            setCorrectionAmount('');
                            setCorrectionReason('');
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-terracotta border border-terracotta/40 rounded-full hover:bg-terracotta/10 transition-colors"
                          title="Record negative correction"
                        >
                          Correct
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex-1">
                      <h4 className="font-bold text-slate-deep text-sm leading-tight">{exp.title}</h4>
                      {isCorr && (
                        <span className="text-[11px] font-semibold text-rose-700 block mt-0.5">
                          Linked to: {exp.correctedExpenseTitle || 'Original expense'}
                        </span>
                      )}
                    </div>
                    <span
                      className={clsx(
                        'font-display font-extrabold text-base shrink-0',
                        isCorr ? 'text-rose-700' : 'text-slate-deep'
                      )}
                    >
                      {isCorr ? '-' : ''}৳{Math.abs(exp.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Accounting Allocation */}
                  <div className="text-xs">
                    {exp.category === 'FIXED_OVERHEAD' ? (
                      <span className="text-[11px] text-blue-700 font-medium">
                        Equal 1/N overhead share among all active members
                      </span>
                    ) : (
                      <span className="text-[11px] text-emerald-700 font-medium">
                        Pooled meal cost → factors into meal rate
                      </span>
                    )}
                  </div>

                  {exp.notes && (
                    <p className="text-[11px] text-slate-muted italic bg-canvas-tint/60 p-2 rounded">
                      {exp.notes}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-muted pt-1 border-t border-slate-border/50">
                    <span>By: {exp.recordedByName}</span>
                    {exp.receiptUrl && (
                      <span className="text-terracotta underline font-medium">
                        Receipt Ref: {exp.receiptUrl}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Expenses Table (Desktop / Tablet >= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-canvas-tint/90 border-b border-slate-border text-slate-deep">
                <th className="p-3 font-display font-bold">Date</th>
                <th className="p-3 font-display font-bold">Tier / Category</th>
                <th className="p-3 font-display font-bold">Title & Allocation</th>
                <th className="p-3 font-display font-bold">Recorded By</th>
                <th className="p-3 font-display font-bold text-right">Amount (BDT)</th>
                <th className="p-3 font-display font-bold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    <Skeleton className="h-6 w-full mb-2" />
                    <Skeleton className="h-6 w-3/4 mx-auto" />
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-muted">
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-2 text-slate-400">
                      <Receipt className="w-6 h-6" />
                    </div>
                    <p className="font-bold text-sm text-slate-deep">No expenses found</p>
                    <p className="text-xs text-slate-muted mt-1">
                      {searchQuery || selectedCategory !== 'ALL'
                        ? 'Try clearing your filters or search terms.'
                        : 'Record your first expense by clicking "Add New Expense" above.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => {
                  const isCorr = exp.isCorrection || !!exp.correctsExpenseId || exp.amount < 0;
                  const catConfig = ALL_CATEGORY_CONFIGS[exp.category];
                  return (
                    <tr
                      key={exp.id}
                      className={clsx(
                        'transition-colors',
                        isCorr ? 'bg-rose-50/30 hover:bg-rose-50/50' : 'hover:bg-canvas-tint/40'
                      )}
                    >
                      <td className="p-3 font-semibold text-slate-deep whitespace-nowrap">
                        {exp.expenseDate}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {isCorr ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border bg-rose-50 text-rose-700 border-rose-300">
                            CORRECTION
                          </span>
                        ) : (
                          <span
                            className={clsx(
                              'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border',
                              catConfig?.badgeStyle || 'bg-slate-100 text-slate-700 border-slate-200'
                            )}
                          >
                            {catConfig?.shortLabel || exp.category}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-deep text-sm">
                          {exp.title}
                        </div>
                        {isCorr && (
                          <span className="text-[11px] font-semibold text-rose-700 block mt-0.5">
                            Linked to: {exp.correctedExpenseTitle || 'Original expense'}
                          </span>
                        )}

                        {/* Accounting Allocation Label */}
                        <div className="mt-1">
                          {exp.category === 'FIXED_OVERHEAD' ? (
                            <span className="text-[11px] text-blue-700 font-medium">
                              Equal 1/N overhead share among all active members
                            </span>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Pooled meal cost → factors into meal rate
                            </span>
                          )}
                        </div>

                        {exp.notes && (
                          <p className="text-[11px] text-slate-muted mt-1 italic">
                            {exp.notes}
                          </p>
                        )}
                        {exp.receiptUrl && (
                          <span className="text-[10px] text-terracotta underline mt-0.5 block">
                            Receipt Ref: {exp.receiptUrl}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-muted whitespace-nowrap">
                        {exp.recordedByName}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <span
                          className={clsx(
                            'font-display font-extrabold text-sm sm:text-base',
                            isCorr ? 'text-rose-700' : 'text-slate-deep'
                          )}
                        >
                          {isCorr ? '-' : ''}৳{Math.abs(exp.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {!isCorr ? (
                          <button
                            type="button"
                            onClick={() => {
                              setExpenseToCorrect(exp);
                              setCorrectionAmount('');
                              setCorrectionReason('');
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-terracotta border border-terracotta/40 rounded hover:bg-terracotta/10 transition-colors"
                            title="Record negative correction"
                          >
                            Correct
                          </button>
                        ) : (
                          <span className="text-xs text-slate-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add Expense Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title="Record Mess Expense (4-Tier Accounting)"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          {/* Category Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-deep mb-1">
              Expense Tier / Category <span className="text-terracotta">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CATEGORIES.map((cat) => {
                const isSelected = newCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setNewCategory(cat.id);
                    }}
                    className={clsx(
                      'text-left p-3 rounded-card border transition-all text-xs flex flex-col justify-between',
                      isSelected
                        ? 'border-terracotta bg-terracotta/5 shadow-subtle ring-1 ring-terracotta'
                        : 'border-slate-border bg-white hover:border-slate-300'
                    )}
                  >
                    <div>
                      <div className="font-bold text-slate-deep flex items-center justify-between">
                        <span>{cat.shortLabel}</span>
                        {isSelected && (
                          <span className="w-2 h-2 rounded-full bg-terracotta" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-muted mt-1 leading-snug">
                        {cat.description}
                      </p>
                    </div>
                    <div className="text-[10px] text-terracotta font-semibold mt-2 pt-1 border-t border-slate-100">
                      {cat.accountingRule}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Info: FIXED_OVERHEAD */}
          {newCategory === 'FIXED_OVERHEAD' && (
            <div className="p-3 rounded-card bg-blue-50/70 border border-blue-200 flex items-start gap-2 text-xs text-blue-800">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong>Fixed Overhead Accounting:</strong> This expense (cook salary, gas, utilities, Wi-Fi, feasts, and picnics) is divided equally (1/N) across all active members in this mess cycle, regardless of meals eaten or days present.
              </div>
            </div>
          )}

          {/* Conditional Info: MEAL_VARIABLE */}
          {newCategory === 'MEAL_VARIABLE' && (
            <div className="p-3 rounded-card bg-emerald-50/70 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-800">
              <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Meal Variable Accounting:</strong> This expense directly funds the kitchen grocery pool.
                It is divided by total consumed meals (including guest meals) to determine the per-meal rate.
              </div>
            </div>
          )}

          {/* Title / Description */}
          <div>
            <label className="block text-xs font-bold text-slate-deep mb-1">
              Title / Item Description <span className="text-terracotta">*</span>
            </label>
            <Input
              placeholder="e.g. 25kg Miniket Rice, Beef 5kg, Cook Salary for Sept"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
          </div>

          {/* Amount and Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-deep mb-1">
                Amount (BDT) <span className="text-terracotta">*</span>
              </label>
              <Input
                type="number"
                placeholder="2500"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-deep mb-1">
                Date of Purchase / Billing
              </label>
              <Input
                type="date"
                value={newExpenseDate}
                onChange={(e) => setNewExpenseDate(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Receipt Reference */}
          <div>
            <label className="block text-xs font-bold text-slate-deep mb-1">
              Receipt Reference / Voucher ID (Optional)
            </label>
            <Input
              placeholder="e.g. VOUCHER-2026-09-001 or memo number"
              value={newReceiptUrl}
              onChange={(e) => setNewReceiptUrl(e.target.value)}
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-deep mb-1">
              Notes & Supplier Details (Optional)
            </label>
            <textarea
              className="w-full h-16 p-3 rounded-input bg-[#F4F0E8] border border-transparent focus:border-terracotta focus:ring-1 focus:ring-terracotta outline-none text-xs text-slate-deep resize-none"
              placeholder="Purchased from Kawran Bazar vendor with cash memo..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="shadow-level1"
            >
              Confirm & Record Expense
            </Button>
          </div>
        </form>
      </Modal>

      {/* High-Amount Soft Confirmation Modal */}
      <Modal
        isOpen={showHighAmountModal}
        onClose={() => !isSubmitting && setShowHighAmountModal(false)}
        title="Unusually High Amount Confirmation"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-card bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-bold text-sm">
                This amount (৳{pendingExpensePayload?.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}) looks unusually high. Are you sure?
              </p>
              <p>
                You are recording this expense under{' '}
                <strong>
                  {CATEGORIES.find((c) => c.id === pendingExpensePayload?.category)?.shortLabel}
                </strong>
                .
              </p>
              {pendingExpensePayload?.category === 'MEAL_VARIABLE' && (
                <p className="text-amber-800 font-medium">
                  Notice: Meal Variable expenses directly drive the mess meal rate. An oversized entry—especially early in the cycle with low meal counts—can produce an extreme meal rate and generate large negative due warnings for students.
                </p>
              )}
            </div>
          </div>

          <div className="p-3 rounded-input bg-canvas-tint/70 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-muted">Title:</span>
              <span className="font-semibold text-slate-deep">{pendingExpensePayload?.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-muted">Category:</span>
              <span className="font-semibold text-slate-deep">
                {CATEGORIES.find((c) => c.id === pendingExpensePayload?.category)?.shortLabel}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-muted">Amount:</span>
              <span className="font-bold font-display text-slate-deep text-sm">
                ৳{pendingExpensePayload?.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowHighAmountModal(false)}
              disabled={isSubmitting}
            >
              Go Back &amp; Check
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (pendingExpensePayload) {
                  executeCreateExpense(pendingExpensePayload);
                }
              }}
              isLoading={isSubmitting}
              className="bg-amber-600 hover:bg-amber-700 text-white border-transparent"
            >
              Yes, Record ৳{pendingExpensePayload?.amount.toLocaleString()}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Create Negative Correction Modal */}
      <Modal
        isOpen={!!expenseToCorrect}
        onClose={() => !isSubmittingCorrection && setExpenseToCorrect(null)}
        title="Record Expense Correction (Negative Entry)"
        maxWidth="md"
      >
        {expenseToCorrect && (
          <form onSubmit={handleCreateCorrection} className="space-y-4">
            <div className="p-3.5 rounded-card bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-bold">Correcting: "{expenseToCorrect.title}"</p>
              <p>
                Original Amount: <strong>৳{expenseToCorrect.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong> ({expenseToCorrect.category})
              </p>
              <p className="text-amber-800">
                Expenses cannot be edited or deleted. A correction adds a negative entry that references this expense and reduces its category total.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-deep mb-1">
                Deduction Amount (৳) <span className="text-terracotta">*</span>
              </label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={expenseToCorrect.amount}
                placeholder="Enter amount to deduct"
                value={correctionAmount}
                onChange={(e) => setCorrectionAmount(e.target.value)}
                required
              />
              <span className="text-[11px] text-slate-muted block mt-1">
                Will be recorded as -৳{parseFloat(correctionAmount) > 0 ? parseFloat(correctionAmount).toFixed(2) : '0.00'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-deep mb-1">
                Reason for Correction <span className="text-terracotta">*</span>
              </label>
              <textarea
                className="w-full px-3 py-2 text-xs border border-slate-border rounded-input focus:outline-none focus:ring-1 focus:ring-terracotta"
                rows={3}
                placeholder="Explain why this correction is being made (e.g., receipt overcharge, kitchen return)..."
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setExpenseToCorrect(null)}
                disabled={isSubmittingCorrection}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmittingCorrection}
              >
                Submit Correction
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
