'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Sparkles, CheckCircle2 } from 'lucide-react';

export default function Paywall({ onUnlock }) {
  const [isProcessing, setIsProcessing] = useState(false);

  const handleSubscribe = () => {
    setIsProcessing(true);
    // Simulate Stripe checkout delay
    setTimeout(() => {
      setIsProcessing(false);
      onUnlock();
    }, 1500);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(20px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="glass-panel"
          style={{
            padding: '40px',
            maxWidth: '500px',
            width: '90%',
            textAlign: 'center',
            background: 'linear-gradient(145deg, rgba(30,41,59,0.9) 0%, rgba(15,23,42,0.9) 100%)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.1) inset'
          }}
        >
          <motion.div 
            animate={{ rotate: [0, 5, -5, 0] }} 
            transition={{ repeat: Infinity, duration: 5 }}
            style={{ 
              width: '80px', height: '80px', margin: '0 auto 20px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)',
              borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 30px var(--primary-glow)'
            }}
          >
            <Lock size={32} color="white" />
          </motion.div>

          <h2 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 10px', background: 'linear-gradient(to right, #fff, #94a3b8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            ScholarNode Pro
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '1.1rem', marginBottom: '30px', lineHeight: 1.5 }}>
            The elite AI tutoring engine for Medical & Law students. Guarantee your boards.
          </p>

          <div style={{ textAlign: 'left', marginBottom: '30px', background: 'rgba(0,0,0,0.2)', padding: '20px', borderRadius: '12px' }}>
            {[
              "RAG-powered conversational textbook AI",
              "Auto-generated Anki flashcards & MCQs",
              "Interactive 3D molecular mind maps",
              "Spaced repetition analytics"
            ].map((feature, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', color: '#cbd5e1' }}>
                <CheckCircle2 size={18} color="var(--success)" />
                <span style={{ fontSize: '0.95rem' }}>{feature}</span>
              </div>
            ))}
          </div>

          <button 
            onClick={handleSubscribe}
            disabled={isProcessing}
            style={{
              width: '100%',
              padding: '16px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(to right, var(--primary), var(--secondary))',
              color: 'white',
              fontSize: '1.1rem',
              fontWeight: 'bold',
              cursor: isProcessing ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              boxShadow: '0 10px 25px -5px var(--primary-glow)',
              transition: 'transform 0.2s',
              transform: isProcessing ? 'scale(0.98)' : 'scale(1)'
            }}
          >
            {isProcessing ? 'Processing Payment...' : (
              <>
                <Sparkles size={20} />
                Subscribe for $1,000 / month
              </>
            )}
          </button>
          
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '15px' }}>
            Cancel anytime. 100% Pass Guarantee.
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
