'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Check, X, ArrowRight } from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

// Adaptive quiz for a single concept. Generates questions via the AI, grades
// answers locally for instant feedback, and reports each result to the mastery
// API so the learner's belief state updates in real time.
export default function QuizPanel({ docId, node, onMasteryChange }) {
  const [status, setStatus] = useState('idle'); // idle | loading | active | done | error
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [error, setError] = useState('');

  const startQuiz = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId, nodeId: node.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate quiz');

      setQuestions(data.questions);
      setIndex(0);
      setSelected(null);
      setScore(0);
      setStatus('active');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  };

  const answer = async (optionIndex) => {
    if (selected !== null) return; // already answered
    setSelected(optionIndex);

    const q = questions[index];
    const correct = optionIndex === q.correctIndex;
    if (correct) setScore(s => s + 1);

    // Report to the mastery engine (fire-and-forget; UI already advanced).
    try {
      await fetch('/api/mastery/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId, nodeId: node.id, correct, difficulty: q.difficulty }),
      });
      onMasteryChange?.();
    } catch {
      // Non-fatal: the answer feedback still shows.
    }
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      setStatus('done');
    } else {
      setIndex(i => i + 1);
      setSelected(null);
    }
  };

  if (status === 'idle' || status === 'error') {
    return (
      <div style={{ textAlign: 'center', paddingTop: '30px' }}>
        <p style={{ color: '#cbd5e1', marginBottom: '20px', lineHeight: 1.6 }}>
          Test yourself on <strong>{node.label}</strong>. Questions adapt to your current mastery, and
          every answer updates your progress.
        </p>
        {error && <p style={{ color: '#fca5a5', fontSize: '0.85rem', marginBottom: '15px' }}>{error}</p>}
        <button
          onClick={startQuiz}
          className="glass-button"
          style={{
            background: 'var(--primary)', color: 'white', border: 'none',
            display: 'inline-flex', alignItems: 'center', gap: '8px',
          }}
        >
          <Sparkles size={16} /> {status === 'error' ? 'Try again' : 'Start adaptive quiz'}
        </button>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div style={{ textAlign: 'center', paddingTop: '50px', color: '#94a3b8' }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
          style={{ width: '28px', height: '28px', border: '3px solid var(--primary)', borderTopColor: 'transparent', borderRadius: '50%', margin: '0 auto 15px' }}
        />
        Writing questions tailored to you…
      </div>
    );
  }

  if (status === 'done') {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: 'center', paddingTop: '30px' }}>
        <div style={{ fontSize: '2.5rem', fontWeight: 800, color: pct >= 75 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)' }}>
          {score}/{questions.length}
        </div>
        <p style={{ color: '#cbd5e1', margin: '10px 0 25px' }}>
          {pct >= 75 ? 'Strong work — mastery updated.' : pct >= 50 ? 'Getting there. Keep drilling.' : 'This one needs another pass.'}
        </p>
        <button onClick={startQuiz} className="glass-button" style={{ background: 'var(--primary)', color: 'white', border: 'none' }}>
          Practice again
        </button>
      </motion.div>
    );
  }

  // active
  const q = questions[index];
  const answered = selected !== null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', fontSize: '0.8rem', color: '#94a3b8' }}>
        <span>Question {index + 1} of {questions.length}</span>
        <span style={{ textTransform: 'capitalize', background: 'rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '10px' }}>{q.difficulty}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={index} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
          <p style={{ fontSize: '1.05rem', color: '#f1f5f9', lineHeight: 1.5, marginBottom: '18px', fontWeight: 600 }}>{q.question}</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {q.options.map((opt, i) => {
              const isCorrect = i === q.correctIndex;
              const isChosen = i === selected;
              let border = '1px solid var(--surface-border)';
              let bg = 'rgba(255,255,255,0.04)';
              if (answered && isCorrect) { border = '1px solid var(--success)'; bg = 'rgba(16,185,129,0.15)'; }
              else if (answered && isChosen && !isCorrect) { border = '1px solid var(--danger)'; bg = 'rgba(239,68,68,0.15)'; }

              return (
                <button
                  key={i}
                  onClick={() => answer(i)}
                  disabled={answered}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'left',
                    padding: '12px 14px', borderRadius: '10px', border, background: bg,
                    color: '#e2e8f0', cursor: answered ? 'default' : 'pointer', fontSize: '0.9rem',
                    transition: 'all 0.15s',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#94a3b8', minWidth: '18px' }}>{OPTION_LETTERS[i]}</span>
                  <span style={{ flex: 1 }}>{opt}</span>
                  {answered && isCorrect && <Check size={16} color="var(--success)" />}
                  {answered && isChosen && !isCorrect && <X size={16} color="var(--danger)" />}
                </button>
              );
            })}
          </div>

          {answered && q.explanation && (
            <motion.div
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
              style={{ marginTop: '15px', padding: '12px 14px', background: 'rgba(0,0,0,0.25)', borderRadius: '8px', borderLeft: '3px solid var(--secondary)', fontSize: '0.85rem', color: '#cbd5e1', lineHeight: 1.5 }}
            >
              {q.explanation}
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {answered && (
        <motion.button
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          onClick={next}
          className="glass-button"
          style={{ marginTop: '18px', background: 'var(--primary)', color: 'white', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
        >
          {index + 1 >= questions.length ? 'See results' : 'Next question'} <ArrowRight size={16} />
        </motion.button>
      )}
    </div>
  );
}
