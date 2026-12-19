"use client";

import { quadtree } from 'd3-quadtree';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Dataset } from '../../lib/explorer/dataset';
import { components, type Graph } from '../../lib/explorer/graph';
import type { ViewConfig } from '../../lib/explorer/investigations';
import type { MethodRun } from '../../lib/explorer/methods';
import styles from './explorer.module.css';

type Point = { id: string; x: number; y: number };
type Viewport = { x: number; y: number; scale: number };
const colors = ['#70d5e7', '#f3ba69', '#bca5f4', '#7be0ad', '#f49cb3', '#afc9fb', '#e6db86', '#c6d9aa', '#f7936d', '#f099e0', '#71b3fd', '#99dec3', '#beb9ad'];
const sequential = ['#8aadca', '#67bdd6', '#63d8e5', '#9ce6c1', '#f5cc79'];
const paletteIndex = (label: string) => [...label].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 0) % colors.length;
export const nodeLabel = (id: string) => id.length > 15 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;

export function QuestionField({ dataset, graph, view, selected, active, similarity, communities, focus, onPick, onLayer }: {
  dataset: Dataset; graph: Graph; view: ViewConfig; selected: string[]; active: string | null; similarity?: MethodRun['derived']; communities?: MethodRun['communities']; focus: string;
  onPick: (id: string) => void; onLayer: (layer: 'derived' | 'communities', visible: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [positions, setPositions] = useState<Float32Array | null>(null);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, scale: 1 });
  const gesture = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const previousFit = useRef('');
  const ids = useMemo(() => dataset.nodes.map(node => node.id), [dataset]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setPositions(null);
    setError('');
    previousFit.current = '';
    if (!ids.length) return;
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Float32Array>) => setPositions(data);
      worker.onerror = () => setError('The force layout could not finish. The same observations are available in the table.');
      worker.postMessage({ ids, links: dataset.edges.map(e => [e.source, e.target]), seed: view.seed });
    } catch {
      setError('This browser could not start the force layout. Use the table to inspect observations.');
    }
    return () => worker?.terminate();
  }, [ids, dataset, view.seed]);

  const points = useMemo(() => {
    const result = new Map<string, Point>();
    if (positions?.length !== ids.length * 2) return result;
    ids.forEach((id, index) => {
      if (graph.nodes.has(id)) result.set(id, { id, x: positions[index * 2], y: positions[index * 2 + 1] });
    });
    return result;
  }, [positions, ids, graph]);
  const index = useMemo(() => quadtree<Point>().x(p => p.x).y(p => p.y).addAll([...points.values()]), [points]);
  const componentColors = useMemo(() => view.color === 'Component' ? new Map(components(graph).flatMap((group, i) => group.map(id => [id, i] as const))) : null, [graph, view.color]);
  const colorValues = useMemo(() => {
    if (view.color !== 'Category' && view.color !== 'Interrogative') return new Map<string, string>();
    const labels = new Set<string>();
    for (const { observation } of graph.nodes.values()) labels.add((view.color === 'Category' ? observation.category : observation.interrogative) ?? 'Unrecorded');
    return new Map([...labels].sort().map((label, i) => [label, label === 'Unrecorded' ? '#aab9c9' : colors[i % colors.length]]));
  }, [graph, view.color]);
  const maxColorValue = useMemo(() => {
    let largest = 0;
    if (view.color === 'Degree' || view.color === 'Response count') for (const node of graph.nodes.values()) {
      largest = Math.max(largest, view.color === 'Degree' ? node.degree : node.responses);
    }
    return largest;
  }, [view.color, graph]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  function fit() {
    if (!points.size || !size.width || !size.height) return;
    let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
    for (const p of points.values()) {
      xMin = Math.min(xMin, p.x); xMax = Math.max(xMax, p.x);
      yMin = Math.min(yMin, p.y); yMax = Math.max(yMax, p.y);
    }
    const scale = Math.min(4, Math.max(20, size.width - 72) / Math.max(25, xMax - xMin), Math.max(20, size.height - 64) / Math.max(25, yMax - yMin));
    setViewport({ scale, x: size.width / 2 - (xMin + xMax) * scale / 2, y: size.height / 2 - (yMin + yMax) * scale / 2 });
  }

  useEffect(() => {
    if (!positions || !points.size || !size.width) return;
    const signature = `${dataset.id}:${view.seed}:${focus}:${size.width}:${size.height}`;
    if (previousFit.current !== signature) { previousFit.current = signature; fit(); }
  });

  useEffect(() => {
    const element = canvas.current;
    if (!element || !size.width || !size.height) return;
    const context = element.getContext('2d');
    if (!context) return;
    const dpr = window.devicePixelRatio || 1;
    element.width = Math.round(size.width * dpr);
    element.height = Math.round(size.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const px = (p: Point) => p.x * viewport.scale + viewport.x;
    const py = (p: Point) => p.y * viewport.scale + viewport.y;
    const radius = (id: string) => {
      const node = graph.nodes.get(id)!;
      const value = view.size === 'Responses' ? node.responses : view.size === 'Degree' ? node.degree : view.size === 'In-degree centrality' ? node.incoming.length : 0;
      return Math.min(13, Math.max(2, viewport.scale * 3) + Math.sqrt(value) * 1.5);
    };
    const drawEdges = (edges: { source: string; target: string }[], derived: boolean) => {
      context.strokeStyle = derived ? '#ffd2ed' : '#dca961';
      context.globalAlpha = derived ? 0.6 : 0.68;
      context.setLineDash(derived ? [4, 5] : []);
      context.lineWidth = derived ? 1 : 1.35;
      context.beginPath();
      for (const { source, target } of edges) {
        const a = points.get(source), b = points.get(target);
        if (!a || !b) continue;
        const dx = px(b) - px(a), dy = py(b) - py(a);
        const distance = Math.hypot(dx, dy);
        if (distance < 1) continue;
        const end = radius(target);
        const ux = dx / distance, uy = dy / distance;
        const x = px(b) - ux * end, y = py(b) - uy * end;
        context.moveTo(px(a), py(a)); context.lineTo(x, y);
        if (!derived && distance > radius(source) + end + 8) {
          context.moveTo(x - ux * 5 - uy * 3, y - uy * 5 + ux * 3); context.lineTo(x, y);
          context.lineTo(x - ux * 5 + uy * 3, y - uy * 5 - ux * 3);
        }
      }
      context.stroke(); context.setLineDash([]); context.globalAlpha = 1;
    };
    drawEdges(graph.edges, false);
    if (view.derived && similarity?.length) drawEdges(similarity, true);
    for (const [id, point] of points) {
      const x = px(point), y = py(point);
      if (x < -18 || y < -18 || x > size.width + 18 || y > size.height + 18) continue;
      const row = graph.nodes.get(id)!;
      if (view.color === 'Degree' || view.color === 'Response count') {
        const value = view.color === 'Degree' ? row.degree : row.responses;
        context.fillStyle = sequential[Math.round((value / Math.max(maxColorValue, 1)) * (sequential.length - 1))];
      } else if (view.color === 'Component') context.fillStyle = colors[paletteIndex(String(componentColors?.get(id)))];
      else context.fillStyle = colorValues.get((view.color === 'Category' ? row.observation.category : row.observation.interrogative) ?? 'Unrecorded')!;
      const r = radius(id);
      context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill();
      const community = communities?.[id];
      if (selectedSet.has(id) || id === active || (view.communities && community !== undefined)) {
        context.beginPath(); context.arc(x, y, r + 2.5, 0, Math.PI * 2);
        context.strokeStyle = id === active || selectedSet.has(id) ? '#ffffff' : colors[community! % colors.length];
        context.lineWidth = id === active ? 2.5 : 1.35; context.stroke();
      }
    }
  }, [points, graph, viewport, size, componentColors, active, selectedSet, view, similarity, communities, colorValues, maxColorValue]);

  const zoom = useCallback((factor: number, x = size.width / 2, y = size.height / 2) => {
    setViewport(v => {
      const scale = Math.min(30, Math.max(0.015, v.scale * factor));
      const ratio = scale / v.scale;
      return { scale, x: x - (x - v.x) * ratio, y: y - (y - v.y) * ratio };
    });
  }, [size]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    function wheel(event: WheelEvent) {
      if (!element || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoom(event.deltaY < 0 ? 1.18 : 0.85, event.clientX - rect.left, event.clientY - rect.top);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [zoom]);

  function keyboard(event: KeyboardEvent) {
    const pans: Record<string, [number, number]> = { ArrowLeft: [36, 0], ArrowRight: [-36, 0], ArrowUp: [0, 36], ArrowDown: [0, -36] };
    if (event.key in pans) {
      event.preventDefault(); const [x, y] = pans[event.key]; setViewport(v => ({ ...v, x: v.x + x, y: v.y + y }));
    } else if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(1.25); }
    else if (event.key === '-') { event.preventDefault(); zoom(0.8); }
    else if (event.key === 'Home') { event.preventDefault(); fit(); }
  }

  function release(event: PointerEvent<HTMLCanvasElement>) {
    if (gesture.current && !gesture.current.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - rect.left - viewport.x) / viewport.scale;
      const y = (event.clientY - rect.top - viewport.y) / viewport.scale;
      const point = index.find(x, y, 16 / viewport.scale);
      if (point) onPick(point.id);
    }
    gesture.current = null;
  }

  return <>
    <div className={styles.map} ref={box}>
      <canvas ref={canvas} tabIndex={0} aria-label="Question network. Use the table to select questions by keyboard." onKeyDown={keyboard}
        onPointerDown={event => { gesture.current = { x: event.clientX, y: event.clientY, moved: false }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { const last = gesture.current; if (!last) return;
          const dx = event.clientX - last.x, dy = event.clientY - last.y;
          if (Math.hypot(dx, dy) < 3 && !last.moved) return;
          gesture.current = { x: event.clientX, y: event.clientY, moved: true }; setViewport(v => ({ ...v, x: v.x + dx, y: v.y + dy })); }}
        onPointerUp={release} onPointerCancel={() => { gesture.current = null; }} />
      <div className={styles.mapTools} aria-label="Field navigation">
        <button onClick={() => zoom(1.32)} aria-label="Zoom in" disabled={!points.size}>+</button>
        <button onClick={() => zoom(0.76)} aria-label="Zoom out" disabled={!points.size}>−</button>
        <button onClick={fit} disabled={!points.size}>Fit view</button>
      </div>
      {(!graph.nodes.size || !positions || error) && <p className={styles.mapMessage} role="status">{error || (graph.nodes.size ? 'Calculating force layout…' : 'No questions match this view.')}</p>}
    </div>
    <div className={styles.fieldLegend} aria-label="Field legend and layers" role="group">
      <span><i className={styles.nodeKey} /> Question</span><span><i className={styles.edgeKey} /> Recorded relationship →</span>
      {Boolean(similarity?.length) && <label className={styles.layerToggle}>
        <input type="checkbox" checked={view.derived} onChange={e => onLayer('derived', e.target.checked)} /><i className={styles.derivedKey} /> Derived similarity
      </label>}
      {communities && <label className={styles.layerToggle}>
        <input type="checkbox" checked={view.communities} onChange={e => onLayer('communities', e.target.checked)} /><i className={styles.communityKey} /> Derived community ring
      </label>}
      <span>Positions are layout coordinates.</span>
    </div>
    {colorValues.size > 0 && <details className={styles.colorKey}><summary>{view.color} color key</summary><div className={styles.legend}>
      {[...colorValues].map(([label, color]) => <span key={label}><i className={styles.nodeKey} style={{ backgroundColor: color, border: '1px solid #28455a' }} />{label}</span>)}
    </div></details>}
    {(view.color === 'Degree' || view.color === 'Response count') && <p className={styles.help}>Color scale · 0 to {maxColorValue} {view.color.toLowerCase()} in the selection.</p>}
  </>;
}
