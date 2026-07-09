'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, ChevronDown, ChevronUp, Zap } from 'lucide-react';
import { LEVEL_COLORS, LEVEL_LABELS } from '@/lib/mastery-colors';

const LEVEL_ORDER = ['mastered', 'learning', 'weak', 'new'];

function readinessColor(pct) {
  if (pct >= 75) return 'var(--success)';
  if (pct >= 45) return 'var(--warning)';
  return 'var(--danger)';
}

// Exam-readiness dashboard: the "how close am I?" panel. Presentational —
// all numbers come from the mastery API via props.
export default function MasteryDashboard({ summary, onSelectConcept, onStartSession }) {
  const [open, setOpen] = useState(true);
  if (!summary || summary.total === 0) return null;

  const { counts, readiness, weakSpots } = summary;

  return (
    <motion.div
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', damping: 22, delay: 0.3 }}
      className="glass-panel"
      style={{
        position: 'absolute', left: '20px', bottom: '20px', width: '350px',
        padding: '18px', zIndex: 10, boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
      }}
    >
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', padding: 0,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.95rem' }}>
          <Target size={16} color="var(--primary)" /> Exam Readiness
        </span>
        {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>

      {/* Readiness headline (always visible) */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', margin: '12px 0 8px' }}>
        <span style={{ fontSize: '2.4rem', fontWeight: 800, color: readinessColor(readiness), lineHeight: 1 }}>
          {readiness}%
        </span>
        <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
          {counts.mastered}/{summary.total} concepts mastered
        </span>
      </div>
      <div style={{ height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
        <motion.div
          initial={{ width: 0 }} animate={{ width: `${readiness}%` }}
          transition={{ duration: 0.6 }}
          style={{ height: '100%', background: readinessColor(readiness) }}
        />
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
          >
            {/* Level breakdown */}
            <div style={{ display: 'flex', gap: '6px', margin: '15px 0' }}>
              {LEVEL_ORDER.map(level => (
                <div key={level} style={{ flex: 1, textAlign: 'center', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', padding: '8px 4px' }}>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: LEVEL_COLORS[level] }}>{counts[level]}</div>
                  <div style={{ fontSize: '0.62rem', color: '#94a3b8', marginTop: '2px' }}>{LEVEL_LABELS[level]}</div>
                </div>
              ))}
            </div>

            {/* Weak spots */}
            {weakSpots.length > 0 && (
              <>
                <h4 style={{ fontSize: '0.8rem', color: '#cbd5e1', margin: '5px 0 8px' }}>Study these next</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                  {weakSpots.map(spot => (
                    <button
                      key={spot.id}
                      onClick={() => onSelectConcept?.(spot.id)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        background: 'rgba(255,255,255,0.04)', border: '1px solid var(--surface-border)',
                        borderRadius: '8px', padding: '8px 10px', cursor: 'pointer', textAlign: 'left',
                        color: '#e2e8f0', fontSize: '0.82rem',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{spot.label}</span>
                      <span style={{ fontSize: '0.65rem', color: '#f59e0b', marginLeft: '8px' }}>★ {spot.importance}</span>
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => onStartSession?.(weakSpots)}
                  className="glass-button"
                  style={{
                    width: '100%', marginTop: '12px', background: 'linear-gradient(90deg, var(--primary), var(--secondary))',
                    color: 'white', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 700,
                  }}
                >
                  <Zap size={16} /> Study weakest concept
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
