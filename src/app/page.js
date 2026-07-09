'use client';
import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { Target, Star } from 'lucide-react';
import SidePanel from '@/components/SidePanel';
import MasteryDashboard from '@/components/MasteryDashboard';

// Dynamically import GraphViewer because it relies on window
const GraphViewer = dynamic(() => import('@/components/GraphViewer'), { ssr: false });

const MAX_REFERENCE_IMAGES = 5;

export default function Home() {
  const [file, setFile] = useState(null);
  const [referenceImages, setReferenceImages] = useState([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [graphData, setGraphData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [panelTab, setPanelTab] = useState('summary');
  const [panelSignal, setPanelSignal] = useState(0);
  const [savedGraphs, setSavedGraphs] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Mastery Engine state
  const [masteryByNode, setMasteryByNode] = useState({});
  const [masterySummary, setMasterySummary] = useState(null);
  const [colorMode, setColorMode] = useState('importance'); // 'importance' | 'mastery'

  useEffect(() => {
    fetch('/api/graphs')
      .then(res => res.json())
      .then(data => {
        if (data.documents) {
          setSavedGraphs(data.documents);
        }
      })
      .catch(err => console.error("Error fetching graphs:", err));
  }, []);

  const refreshMastery = useCallback(async (docId) => {
    if (!docId) return;
    try {
      const res = await fetch(`/api/mastery?docId=${docId}`);
      if (!res.ok) return;
      const data = await res.json();
      setMasteryByNode(data.masteryByNode || {});
      setMasterySummary(data.summary || null);
    } catch (err) {
      console.error('Error fetching mastery:', err);
    }
  }, []);

  // Open a concept in the side panel on a given tab (bumps a signal so the
  // panel switches tabs even when re-selecting the same concept).
  const selectNode = useCallback((node, tab = 'summary') => {
    setSelectedNode(node);
    setPanelTab(tab);
    setPanelSignal(s => s + 1);
  }, []);

  const selectConceptById = useCallback((nodeId, tab = 'quiz') => {
    const node = graphData?.nodes?.find(n => n.id === nodeId);
    if (node) selectNode(node, tab);
  }, [graphData, selectNode]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setIsUploading(true);
    setError('');
    setNotice('');

    const formData = new FormData();
    formData.append('file', file);
    if (customPrompt.trim()) formData.append('prompt', customPrompt.trim());
    referenceImages.forEach(img => formData.append('images', img));

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      if (data.warning) setNotice(data.warning);

      await loadGraph(data.docId);

      const graphsRes = await fetch('/api/graphs');
      const graphsData = await graphsRes.json();
      if (graphsData.documents) setSavedGraphs(graphsData.documents);

      setFile(null);
      setReferenceImages([]);
      setCustomPrompt('');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const loadGraph = async (docId) => {
    try {
      const res = await fetch(`/api/graphs/${docId}`);
      if (!res.ok) throw new Error('Failed to load graph');
      const data = await res.json();
      setGraphData(data);
      setSelectedNode(null);
      refreshMastery(docId);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>

      {/* 3D Background Layer */}
      {graphData ? (
        <GraphViewer
          graphData={graphData}
          onNodeClick={(node) => selectNode(node, 'summary')}
          colorMode={colorMode}
          masteryByNode={masteryByNode}
        />
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none' }}
        >
          {isUploading ? 'Processing textbook with AI...' : 'Upload a PDF or select a saved graph to begin.'}
        </motion.div>
      )}

      {/* Colour-mode toggle: Importance vs. My Mastery (top-centre) */}
      {graphData && (
        <motion.div
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="glass-panel"
          style={{
            position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)',
            zIndex: 10, display: 'flex', gap: '4px', padding: '5px', borderRadius: '12px',
          }}
        >
          {[
            { key: 'importance', label: 'Importance', Icon: Star },
            { key: 'mastery', label: 'My Mastery', Icon: Target },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setColorMode(key)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px',
                borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700,
                background: colorMode === key ? 'var(--primary)' : 'transparent',
                color: colorMode === key ? 'white' : '#94a3b8',
              }}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </motion.div>
      )}

      {/* Side Panel for Node Details, Quiz & AI Tutor */}
      <SidePanel
        node={selectedNode}
        docId={graphData ? graphData.docId : null}
        masteryByNode={masteryByNode}
        openTab={panelTab}
        openSignal={panelSignal}
        onMasteryChange={() => refreshMastery(graphData?.docId)}
        onClose={() => setSelectedNode(null)}
      />

      {/* Exam-readiness dashboard (bottom-left) */}
      {graphData && (
        <MasteryDashboard
          summary={masterySummary}
          onSelectConcept={(id) => selectConceptById(id, 'quiz')}
          onStartSession={(weakSpots) => weakSpots[0] && selectConceptById(weakSpots[0].id, 'quiz')}
        />
      )}

      {/* Main Glassmorphic UI Overlay (Top Left) */}
      <motion.div 
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', damping: 20, delay: 0.2 }}
        className="glass-panel"
        style={{ 
          position: 'absolute', 
          top: '20px', 
          left: '20px', 
          padding: '20px', 
          width: '350px',
          zIndex: 10,
          boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
        }}
      >
        <h1 style={{ fontSize: '1.8rem', marginBottom: '5px', color: 'var(--primary)', fontWeight: 800, background: 'linear-gradient(90deg, #3b82f6, #8b5cf6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          ScholarNode
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '20px' }}>
          Turn any PDF into a 3D knowledge graph
        </p>

        {error && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5', padding: '10px', borderRadius: '8px', marginBottom: '15px', fontSize: '0.85rem' }}>
            {error}
          </motion.div>
        )}

        {notice && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fcd34d', padding: '10px', borderRadius: '8px', marginBottom: '15px', fontSize: '0.85rem' }}>
            {notice}
          </motion.div>
        )}

        <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>Upload new textbook (PDF)</label>
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setFile(e.target.files[0])}
            className="glass-input"
          />

          <button
            type="button"
            onClick={() => setShowAdvanced(v => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              fontSize: '0.8rem',
              cursor: 'pointer',
              textAlign: 'left',
              padding: '2px 0',
            }}
          >
            {showAdvanced ? '▾' : '▸'} Add syllabus, reference photos & custom instructions
          </button>

          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div>
                <label style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'block', marginBottom: '5px' }}>
                  Reference photos (syllabus, extra pages, notes — up to {MAX_REFERENCE_IMAGES})
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  multiple
                  onChange={(e) => {
                    const picked = Array.from(e.target.files).slice(0, MAX_REFERENCE_IMAGES);
                    setReferenceImages(picked);
                  }}
                  className="glass-input"
                />
                {referenceImages.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                    {referenceImages.map((img, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '0.75rem',
                          color: '#cbd5e1',
                          background: 'rgba(255,255,255,0.08)',
                          padding: '4px 8px',
                          borderRadius: '6px',
                        }}
                      >
                        🖼️ {img.name.slice(0, 20)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'block', marginBottom: '5px' }}>
                  Custom instructions (e.g. &quot;focus on chapters 3-5&quot;, &quot;prioritize what&apos;s in the syllabus photo&quot;)
                </label>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value.slice(0, 2000))}
                  placeholder="Tell the AI what to emphasize..."
                  className="glass-input"
                  rows={3}
                  style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>
            </motion.div>
          )}

          <motion.button
            whileHover={!file || isUploading ? {} : { scale: 1.02 }}
            whileTap={!file || isUploading ? {} : { scale: 0.98 }}
            type="submit" 
            className="glass-button" 
            disabled={!file || isUploading}
            style={{ 
              opacity: (!file || isUploading) ? 0.5 : 1,
              background: isUploading ? 'var(--surface-border)' : 'var(--primary)',
              color: 'white',
              border: 'none',
              marginTop: '5px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center'
            }}
          >
            {isUploading ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                style={{ width: '16px', height: '16px', border: '2px solid white', borderTopColor: 'transparent', borderRadius: '50%' }}
              />
            ) : 'Generate 3D Mind Map'}
          </motion.button>
        </form>

        {savedGraphs.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginTop: '25px', borderTop: '1px solid var(--surface-border)', paddingTop: '15px' }}>
            <h3 style={{ fontSize: '0.9rem', color: '#cbd5e1', marginBottom: '10px' }}>Your Saved Graphs</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
              {savedGraphs.map((doc, idx) => (
                <motion.button
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  key={doc.id}
                  onClick={() => loadGraph(doc.id)}
                  className="glass-button"
                  style={{ textAlign: 'left', fontSize: '0.85rem', padding: '8px 12px' }}
                >
                  📄 {doc.filename}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </motion.div>
    </main>
  );
}
