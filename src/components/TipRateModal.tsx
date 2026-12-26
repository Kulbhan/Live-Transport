import { useState } from 'react';
import { Star, X } from 'lucide-react';
import type { DriverProfile, TransitVehicle } from '../types/transit';

interface TipRateModalProps {
  vehicle: TransitVehicle;
  driver: DriverProfile;
  onClose: () => void;
  onSendTip: (driverId: string, amount: number, note: string) => Promise<unknown>;
  onSubmitRating: (
    driverId: string,
    stars: number,
    tag: string,
    comment: string,
  ) => Promise<unknown>;
}

const TIP_PRESETS = [10, 20, 50, 100];
const FEEDBACK_TAGS = [
  'On time',
  'Smooth driving',
  'Clean vehicle',
  'Helpful stops',
  'Accurate tracking',
];

export function TipRateModal({
  vehicle,
  driver,
  onClose,
  onSendTip,
  onSubmitRating,
}: TipRateModalProps) {
  const [tipAmount, setTipAmount] = useState<number>(20);
  const [tipNote, setTipNote] = useState('Thank you for arriving on time');
  const [stars, setStars] = useState(5);
  const [selectedTag, setSelectedTag] = useState('On time');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'tip' | 'rate'>('tip');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmitTip(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSendTip(driver.id, tipAmount, tipNote);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send tip.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitRating(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitRating(driver.id, stars, selectedTag, comment);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record rating.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tip-rate-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
          <div>
            <h2 id="tip-rate-title" className="font-display text-lg font-bold text-slate-900">
              {driver.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {vehicle.fleetNumber} · {driver.ratingAvg.toFixed(1)} rating · {driver.punctualityPct}% punctual
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('tip')}
              className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'tip'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Punctuality Tip
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rate')}
              className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'rate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rate Service
            </button>
          </div>
        </div>

        {error && (
          <p className="mx-5 mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {activeTab === 'tip' ? (
          <form onSubmit={handleSubmitTip} className="p-5 space-y-4">
            <p className="text-sm text-slate-600">
              Reward drivers who share live location and stay on schedule. 100% counts toward their daily punctuality bonus.
            </p>
            <div className="grid grid-cols-4 gap-2">
              {TIP_PRESETS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setTipAmount(amount)}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                    tipAmount === amount
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  ₹{amount}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="tip-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Optional note
              </label>
              <input
                id="tip-note"
                type="text"
                maxLength={100}
                value={tipNote}
                onChange={(e) => setTipNote(e.target.value)}
                className="w-full h-11 px-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-lg bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer tabular-nums"
            >
              {submitting ? 'Sending...' : `Send ₹${tipAmount} Bonus Tip`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitRating} className="p-5 space-y-4">
            <p className="text-sm text-slate-600">
              Citizen ratings help public transport authorities recognize punctual drivers and improve nationwide service quality.
            </p>
            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStars(value)}
                  aria-label={`Rate ${value} out of 5 stars`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-amber-50 cursor-pointer"
                >
                  <Star
                    className={`w-7 h-7 ${
                      value <= stars
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Service feedback
              </span>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      selectedTag === tag
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="rating-comment" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Additional comment (optional)
              </label>
              <input
                id="rating-comment"
                type="text"
                maxLength={180}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what went well or needs attention"
                className="w-full h-11 px-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-lg bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Official Rating'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
