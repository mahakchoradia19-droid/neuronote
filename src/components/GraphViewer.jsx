'use client';
import { useRef, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import * as THREE from 'three';
import { masteryHSL } from '@/lib/mastery-colors';

const ForceGraph3D = dynamic(() => import('react-force-graph-3d'), { ssr: false });

export default function GraphViewer({ graphData, onNodeClick, colorMode = 'importance', masteryByNode = {} }) {
  const fgRef = useRef();
  // This component is only loaded client-side (dynamic import with ssr: false),
  // so window is available during the initial render.
  const [dimensions, setDimensions] = useState(() =>
    typeof window === 'undefined'
      ? { width: 800, height: 600 }
      : { width: window.innerWidth, height: window.innerHeight }
  );

  useEffect(() => {
    const handleResize = () => {
      setDimensions({
        width: window.innerWidth,
        height: window.innerHeight
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Re-render node objects when the colour mode or mastery data changes, since
  // react-force-graph caches the Three.js object per node otherwise.
  useEffect(() => {
    fgRef.current?.refresh?.();
  }, [colorMode, masteryByNode]);

  const handleClick = useCallback(node => {
    // Aim at node from outside it
    const distance = 40;
    const distRatio = 1 + distance/Math.hypot(node.x, node.y, node.z);
    
    if (fgRef.current) {
      fgRef.current.cameraPosition(
        { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio }, // new position
        node, // lookAt ({ x, y, z })
        3000  // ms transition duration
      );
    }
    
    if (onNodeClick) {
      onNodeClick(node);
    }
  }, [fgRef, onNodeClick]);

  if (!graphData || !graphData.nodes) return null;

  return (
    <div style={{ position: 'absolute', top: 0, left: 0, zIndex: 0 }}>
      <ForceGraph3D
        ref={fgRef}
        width={dimensions.width}
        height={dimensions.height}
        graphData={graphData}
        nodeLabel="label"
        nodeAutoColorBy="importance"
        nodeVal="val"
        onNodeClick={handleClick}
        linkWidth={1.5}
        linkColor={() => 'rgba(255,255,255,0.2)'}
        nodeThreeObject={node => {
          const color = new THREE.Color();
          let opacity = 0.9;

          if (colorMode === 'mastery') {
            // Colour by the learner's mastery: red (unknown) → green (mastered).
            const entry = masteryByNode[node.id];
            const mastery = entry?.mastery ?? 0;
            const { h, s, l } = masteryHSL(mastery);
            color.setHSL(h, s, l);
            // Dim not-yet-studied concepts so attention goes to what's in progress.
            opacity = (entry?.level ?? 'new') === 'new' ? 0.45 : 0.92;
          } else {
            // Colour by exam importance: blue (low) → red (high).
            const hue = (10 - (node.importance || 5)) / 10 * 0.6;
            color.setHSL(hue, 1, 0.5);
          }

          const material = new THREE.MeshPhongMaterial({
            color: color,
            transparent: true,
            opacity,
            shininess: 100,
          });

          // Sphere radius based on val
          const r = Math.sqrt(Math.max(1, node.val || 5)) * 2;
          const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(r, 32, 32),
            material
          );
          
          return sphere;
        }}
        backgroundColor="#00000000" // transparent
      />
    </div>
  );
}
