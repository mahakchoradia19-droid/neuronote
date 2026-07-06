'use client';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function ReviewMode({ docId, onClose }) {
  const [queue, setQueue] = useState([]);
  const [current, setCurrent] = useState(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);

  const fetchQueue = useCallback(async () => {
    try {
      const res = await fetch(`/api/review/queue?docId=${docId}`);
      const data = await res.json();
      setQueue(data.queue || []);
      setStats(data.stats);
      if (data.queue?.length > 0) {
        setCurrent(data.queue[0]);
      }
      setLoading(false);
    } catch (err) {
      console.error('Failed to load review queue:', err);
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    // Async fetch-on-mount; setState calls happen after an awaited network
    // call, not synchronously during the effect, so there's no render loop.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchQueue();
  }, [fetchQueue]);

  const handleGrade = async (quality) => {
    if (!current) return;

    try {
      await fetch('/api/review/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flashcardId: current.id, quality }),
      });

      const newIndex = index + 1;
      if (newIndex < queue.length) {
        setIndex(newIndex);
        setCurrent(queue[newIndex]);
        setFlipped(false);
      } else {
        // Session complete
        setCurrent(null);
      }
    } catch (err) {
      console.error('Failed to grade card:', err);
    }
  };

  if (loading) return <div style={{ padding: '20px', color: '#94a3b8' }}>Loading review session...</div>;

  if (!current) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{ padding: '40px 20px', textAlign: 'center' }}
      >
        <h2 style={{ fontSize: '1.8rem', color: '#10b981', marginBottom: '10px' }}>
          {queue.length === 0 ? '✨ All caught up!' : '🎉 Session complete!'}
        </h2>
        <p style={{ color: '#cbd5e1', marginBottom: '30px' }}>
          {queue.length === 0
            ? 'No cards due today. Great consistency!'
            : `You reviewed ${index} cards. Your brain will thank you tomorrow.`}
        </p>
        <button
          onClick={onClose}
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            background: 'var(--primary)',
            color: 'white',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Done
        </button>
      </motion.div>
    );
  }

  const progress = ((index + 1) / queue.length) * 100;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{ padding: '20px', height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      {/* Progress bar */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.85rem' }}>
          <span style={{ color: '#cbd5e1' }}>
            Card {index + 1} of {queue.length}
          </span>
          <span style={{ color: '#94a3b8' }}>{Math.round(progress)}%</span>
        </div>
        <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #3b82f6, #8b5cf6)',
              width: `${progress}%`,
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Card */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: '30px' }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ rotateY: 0, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: 180, opacity: 0 }}
            style={{
              perspective: '1000px',
              cursor: 'pointer',
              minHeight: '300px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
            onClick={() => setFlipped(!flipped)}
          >
            <div
              style={{
                background: flipped ? 'rgba(16,185,129,0.1)' : 'rgba(59,130,246,0.1)',
                border: flipped ? '2px solid #10b981' : '2px solid #3b82f6',
                borderRadius: '12px',
                padding: '40px',
                textAlign: 'center',
                minHeight: '300px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                transition: 'all 0.3s ease',
              }}
            >
              {!flipped ? (
                <>
                  <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '20px' }}>Question</p>
                  <p
                    style={{
                      fontSize: '1.2rem',
                      color: '#e2e8f0',
                      fontWeight: '600',
                      lineHeight: '1.6',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {current.flashcard.split(/\\n|\n/)[0]}
                  </p>
                  <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '30px' }}>Click to reveal answer</p>
                </>
              ) : (
                <>
                  <p style={{ color: '#10b981', fontSize: '0.9rem', marginBottom: '20px' }}>Answer</p>
                  <p
                    style={{
                      fontSize: '1.1rem',
                      color: '#e2e8f0',
                      lineHeight: '1.8',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {current.flashcard.split(/\\n|\n/).slice(1).join('\n')}
                  </p>
                  <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '30px' }}>How well did you know this?</p>
                </>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Grade buttons (only show after flip) */}
      {flipped && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}
        >
          {[
            { label: 'Again', quality: 1, color: '#ef4444' },
            { label: 'Hard', quality: 2, color: '#f59e0b' },
            { label: 'Good', quality: 4, color: '#3b82f6' },
            { label: 'Easy', quality: 5, color: '#10b981' },
          ].map(({ label, quality, color }) => (
            <button
              key={label}
              onClick={() => handleGrade(quality)}
              style={{
                padding: '12px 16px',
                borderRadius: '8px',
                background: `${color}20`,
                border: `2px solid ${color}`,
                color: color,
                fontWeight: 'bold',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={e => {
                e.target.style.background = `${color}40`;
                e.target.style.transform = 'scale(1.05)';
              }}
              onMouseLeave={e => {
                e.target.style.background = `${color}20`;
                e.target.style.transform = 'scale(1)';
              }}
            >
              {label}
            </button>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
