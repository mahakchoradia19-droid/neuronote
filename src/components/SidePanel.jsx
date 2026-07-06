'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, BookOpen, Layers } from 'lucide-react';

export default function SidePanel({ node, docId, onClose }) {
  const [activeTab, setActiveTab] = useState('summary'); // summary, practice, chat
  const [chatQuery, setChatQuery] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [isChatting, setIsChatting] = useState(false);

  // Reset the tab when a different node is selected (adjust-state-during-render
  // pattern, avoids an extra effect + re-render).
  const [prevNode, setPrevNode] = useState(null);
  if (node !== prevNode) {
    setPrevNode(node);
    if (node) setActiveTab('summary');
  }

  const isVisible = Boolean(node);

  const handleChatSubmit = async (e) => {
    e.preventDefault();
    if (!chatQuery.trim() || !docId) return;

    const query = chatQuery;
    setChatQuery('');
    setChatHistory(prev => [...prev, { role: 'user', content: query }]);
    setIsChatting(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId, query }),
      });
      const data = await res.json();
      
      setChatHistory(prev => [...prev, { role: 'ai', content: data.reply || data.error }]);
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [...prev, { role: 'ai', content: 'Connection failed.' }]);
    } finally {
      setIsChatting(false);
    }
  };

  if (!node && !isVisible) return null;

  return (
    <motion.div 
      initial={{ x: 500 }}
      animate={{ x: isVisible && node ? 0 : 500 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="glass-panel" 
      style={{
        position: 'absolute',
        right: '20px',
        top: '20px',
        width: '450px',
        bottom: '20px',
        padding: '25px',
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '-10px 0 30px rgba(0,0,0,0.5)'
      }}
    >
      <button 
        onClick={onClose}
        style={{
          position: 'absolute', top: '15px', right: '15px',
          background: 'rgba(255,255,255,0.1)', border: 'none',
          color: 'white', borderRadius: '50%', width: '30px', height: '30px',
          cursor: 'pointer', zIndex: 20
        }}
      >✕</button>

      {node && (
        <>
          <div style={{ paddingRight: '30px' }}>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--primary)', margin: '0 0 10px', lineHeight: 1.2 }}>
              {node.label}
            </h2>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
              <span style={{ 
                background: node.importance > 7 ? 'var(--danger)' : node.importance > 4 ? 'var(--warning)' : 'var(--success)',
                padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold'
              }}>
                Exam Yield: {node.importance}/10
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '5px', marginBottom: '20px', background: 'rgba(0,0,0,0.2)', padding: '5px', borderRadius: '10px' }}>
            {['summary', 'practice', 'chat'].map(tab => (
              <button 
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{ 
                  flex: 1, padding: '8px', border: 'none', borderRadius: '6px', cursor: 'pointer',
                  background: activeTab === tab ? 'rgba(255,255,255,0.1)' : 'transparent',
                  color: activeTab === tab ? 'white' : '#94a3b8',
                  textTransform: 'capitalize', fontSize: '0.85rem', fontWeight: 'bold',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px'
                }}
              >
                {tab === 'summary' && <BookOpen size={16} />}
                {tab === 'practice' && <Layers size={16} />}
                {tab === 'chat' && <MessageSquare size={16} />}
                {tab}
              </button>
            ))}
          </div>
          
          <div style={{ flex: 1, overflowY: 'auto', paddingRight: '5px' }}>
            <AnimatePresence mode="wait">
              {activeTab === 'summary' && (
                <motion.div key="summary" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <p style={{ lineHeight: 1.6, fontSize: '1rem', color: '#e2e8f0', marginBottom: '20px' }}>
                    {node.summary}
                  </p>
                  
                  {node.formulas && (
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '15px', borderRadius: '8px', borderLeft: '4px solid var(--secondary)' }}>
                      <h3 style={{ fontSize: '1rem', margin: '0 0 10px 0', color: 'var(--secondary)' }}>Key Formulas / Takeaways</h3>
                      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                        {node.formulas}
                      </pre>
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === 'practice' && (
                <motion.div key="practice" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {node.flashcard && (
                    <div style={{ marginBottom: '20px' }}>
                      <h3 style={{ fontSize: '1rem', color: 'var(--secondary)', marginBottom: '10px' }}>Active Recall Flashcard</h3>
                      <div className="glass-panel" style={{ padding: '15px', background: 'rgba(255,255,255,0.05)' }}>
                        <p style={{ fontWeight: 'bold', margin: '0 0 10px' }}>{node.flashcard.split(/\\n|\n/)[0]}</p>
                        <p style={{ color: '#94a3b8', margin: 0, whiteSpace: 'pre-wrap' }}>{node.flashcard.split(/\\n|\n/).slice(1).join('\n')}</p>
                      </div>
                    </div>
                  )}
                  {node.mcq && (
                    <div>
                      <h3 style={{ fontSize: '1rem', color: 'var(--primary)', marginBottom: '10px' }}>Exam Simulation (MCQ)</h3>
                      <div className="glass-panel" style={{ padding: '15px', background: 'rgba(255,255,255,0.05)' }}>
                        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
                          {node.mcq}
                        </pre>
                      </div>
                    </div>
                  )}
                  {(!node.flashcard && !node.mcq) && (
                    <p style={{ color: '#64748b' }}>No practice materials generated for this node.</p>
                  )}
                </motion.div>
              )}

              {activeTab === 'chat' && (
                <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div style={{ flex: 1, overflowY: 'auto', marginBottom: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {chatHistory.length === 0 ? (
                      <p style={{ color: '#64748b', textAlign: 'center', marginTop: '50px' }}>Ask anything about the entire textbook.</p>
                    ) : (
                      chatHistory.map((msg, i) => (
                        <div key={i} style={{ 
                          alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                          background: msg.role === 'user' ? 'var(--primary)' : 'rgba(255,255,255,0.1)',
                          padding: '10px 15px', borderRadius: '12px', maxWidth: '85%',
                          fontSize: '0.9rem', lineHeight: 1.4
                        }}>
                          {msg.content}
                        </div>
                      ))
                    )}
                    {isChatting && (
                      <div style={{ alignSelf: 'flex-start', color: '#94a3b8', fontSize: '0.8rem' }}>AI is thinking...</div>
                    )}
                  </div>
                  <form onSubmit={handleChatSubmit} style={{ display: 'flex', gap: '10px' }}>
                    <input 
                      type="text" 
                      value={chatQuery} 
                      onChange={e => setChatQuery(e.target.value)} 
                      placeholder="Ask the AI Tutor..." 
                      className="glass-input" 
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="glass-button" disabled={isChatting || !chatQuery.trim()}>
                      Send
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </>
      )}
    </motion.div>
  );
}
