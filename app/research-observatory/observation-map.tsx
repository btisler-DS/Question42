"use client";

import { useEffect, useRef, useState } from 'react';
import type { Relations } from './observatory';
import styles from './observatory.module.css';

export function ObservationMap({ data }: { data: Relations }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'layout' | 'measurement'>('layout');
  const [derived, setDerived] = useState(false);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    function draw() {
      if (!target) return;
      const { width, height } = target.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      target.width = Math.round(width * ratio);
      target.height = Math.round(height * ratio);
      const context = target.getContext('2d');
      if (!context) return;
      context.scale(ratio, ratio);
      const padding = 25;
      const times = data.nodes.map(node => Date.parse(node[1]));
      const first = times.length ? Math.min(...times) : 0;
      const last = times.length ? Math.max(...times) : 0;
      const maximum = Math.max(1, ...data.nodes.map(node => node[2]));
      const points = new Map<string, [number, number]>();
      for (const [index, [id, , replies]] of data.nodes.entries()) {
        const angle = index * Math.PI * (3 - Math.sqrt(5));
        const distance = Math.sqrt(index / Math.max(data.nodes.length - 1, 1));
        const x = mode === 'layout' ? width / 2 + (width / 2 - padding) * Math.cos(angle) * distance :
          padding + (width - 2 * padding) * (last === first ? .5 : (times[index] - first) / (last - first));
        const y = mode === 'layout' ? height / 2 + (height / 2 - padding) * Math.sin(angle) * distance :
          height - padding - (height - 2 * padding) * replies / maximum;
        points.set(id, [x, y]);
      }
      if (mode === 'measurement') {
        context.strokeStyle = '#7595ad';
        context.beginPath();
        context.moveTo(padding, padding);
        context.lineTo(padding, height - padding);
        context.lineTo(width - padding, height - padding);
        context.stroke();
        context.fillStyle = '#eef5fa';
        context.font = '12px sans-serif';
        context.fillText(String(maximum), 5, padding + 4);
        context.fillText('0', 12, height - padding + 4);
        if (times.length) {
          context.fillText(new Date(first).toISOString().slice(0, 10), padding, height - 7);
          context.textAlign = 'right';
          context.fillText(new Date(last).toISOString().slice(0, 10), width - padding, height - 7);
        }
      }
      if (mode === 'layout') {
        context.strokeStyle = '#f3bf72';
        context.globalAlpha = .65;
        context.beginPath();
        for (const [id, , replies] of data.nodes) {
          if (!replies) continue;
          const [x, y] = points.get(id)!;
          const width = Math.min(10, 2 + replies);
          context.moveTo(x, y);
          context.lineTo(x + width, y - width);
        }
        context.stroke();
        context.globalAlpha = 1;
      }
      if (derived) {
        context.strokeStyle = '#ffb1e3';
        context.setLineDash([3, 4]);
        context.beginPath();
        for (const { from, to } of data.analytical.edges) {
          const a = points.get(from), b = points.get(to);
          if (a && b) { context.moveTo(...a); context.lineTo(...b); }
        }
        context.stroke();
        context.setLineDash([]);
      }
      const radius = data.nodes.length > 1000 ? 1.15 : data.nodes.length > 250 ? 2 : 3.4;
      context.fillStyle = '#8be0f2';
      context.beginPath();
      for (const [x, y] of points.values()) {
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, Math.PI * 2);
      }
      context.fill();
    }
    const observer = new ResizeObserver(draw);
    observer.observe(target);
    draw();
    return () => observer.disconnect();
  }, [data, mode, derived]);

  const stats = data.analytical.stats;
  return <>
    <div className={styles.actions}>
      <label className={styles.shortLabel}>Coordinate system<select value={mode} onChange={event => setMode(event.target.value === 'measurement' ? 'measurement' : 'layout')}>
        <option value="layout">Ordinary layout</option><option value="measurement">Submission time and response count</option>
      </select></label>
      <label className={styles.toggle}><input type="checkbox" checked={derived} onChange={event => setDerived(event.target.checked)} /> Show derived category connections</label>
    </div>
    <p id="coordinate-meaning">{mode === 'layout' ?
      'Ordinary layout coordinates arrange questions for display. Position, distance and angle carry no measurement. A gold stem marks a question with recorded responses.' :
      'Analytical coordinates. The horizontal axis measures UTC question submission time. The vertical axis counts all recorded responses attached to that question in this release.'}</p>
    <p>{data.nodes.length.toLocaleString()} displayed question marks · {data.recordedAssociations.toLocaleString()} recorded question-to-response associations across the selection.</p>
    {data.nodes.length ? <canvas ref={canvas} className={styles.map} role="img" aria-label="Question Field" aria-describedby="coordinate-meaning" /> : <p>No questions match this selection.</p>}
    <p className={styles.meta}>Corpus provides the original questions. Conversation lists individual recorded source associations. Temporal presents counts in a table.</p>
    {derived && <details open>
      <summary>Derived overlay results</summary>
      <p>The dashed overlay connects each question to the next question in the same recorded category among the first {stats.nodes} selected questions in release order. It leaves unrecorded categories unlinked.</p>
      <p>{stats.links} derived connections · {stats.components.length} weak components · {stats.isolated} isolated questions in this overlay.</p>
      <ul className={styles.linkList}>{data.analytical.edges.map(edge => <li key={edge.from + ':' + edge.to}>{edge.from} · {edge.to}</li>)}</ul>
    </details>}
  </>;
}
