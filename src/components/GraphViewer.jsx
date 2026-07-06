'use client';
import { useRef, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import * as THREE from 'three';

const ForceGraph3D = dynamic(() => import('react-force-graph-3d'), { ssr: false });

export default function GraphViewer({ graphData, onNodeClick }) {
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
          // Custom glowing sphere material
          const color = new THREE.Color();
          // Use importance to color from blue to red
          const hue = (10 - (node.importance || 5)) / 10 * 0.6; // 0.6 is blue, 0 is red
          color.setHSL(hue, 1, 0.5);

          const material = new THREE.MeshPhongMaterial({
            color: color,
            transparent: true,
            opacity: 0.9,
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
