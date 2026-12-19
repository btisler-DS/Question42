import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';

export const LAYOUT = { version: 'force@1', seed: 42, ticks: 120, linkDistance: 38, linkStrength: 0.7, charge: -35,
  theta: 0.9, chargeDistanceLimit: 420, gravity: 0.036, collisionRadius: 6, velocityDecay: 0.38, alphaDecay: 0.035 } as const;
export type LayoutInput = { ids: string[]; links: [string, string][]; seed: number };
type Point = SimulationNodeDatum & { id: string };

function randomGenerator(seed: number) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

export function forceLayout({ ids, links, seed }: LayoutInput) {
  const random = randomGenerator(seed);
  const radius = Math.sqrt(ids.length) * 12;
  const nodes: Point[] = ids.map(id => {
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * radius;
    return { id, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  });
  const edges: SimulationLinkDatum<Point>[] = links.map(([source, target]) => ({ source, target }));
  const simulation = forceSimulation(nodes).stop().randomSource(random).velocityDecay(LAYOUT.velocityDecay).alphaDecay(LAYOUT.alphaDecay)
    .force('links', forceLink<Point, SimulationLinkDatum<Point>>(edges).id(node => node.id).distance(LAYOUT.linkDistance).strength(LAYOUT.linkStrength))
    .force('charge', forceManyBody().strength(LAYOUT.charge).theta(LAYOUT.theta).distanceMax(LAYOUT.chargeDistanceLimit))
    .force('collision', forceCollide(LAYOUT.collisionRadius))
    .force('x', forceX().strength(LAYOUT.gravity)).force('y', forceY().strength(LAYOUT.gravity));
  simulation.tick(LAYOUT.ticks);
  const positions = new Float32Array(nodes.length * 2);
  nodes.forEach((node, i) => { positions[i * 2] = node.x!; positions[i * 2 + 1] = node.y!; });
  return positions;
}
