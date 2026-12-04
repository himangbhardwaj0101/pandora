import { LiquidGlassOrb, type LiquidGlassOrbState } from './components/liquid-glass-orb';

// Liquid Glass Orb (ReactDrops) in Pandora's heat colours. Used by the widget star when the "Glass orb animations" option is on.
export function PandoraOrb({ state = 'listening', audioLevel = 0.55, size = 250, ...tune }: { state?: LiquidGlassOrbState; audioLevel?: number; size?: number } & Record<string, unknown>) {
  return (
    <LiquidGlassOrb
      baseColor='#241069' colorA='#F1CBFF' colorB='#D44DFF' colorC='#7735FF' // the heat logo's four stops
      seed={68} startTime={0} speed={1.5} distortion={0.8}
      clusterCount={3} clusterIntensity={3} clusterSize={22.5} scale={0.23} spotSize={1.15} rotation={0} softness={0.31}
      relief={2.94} refraction={0.65} roughness={0} reflection={1} caustics={0} dispersion={0} colorDistribution={1}
      grain={0.3} grainSize={1} paused={false} animateDistortion grainMode='fine' flowType='drift'
      state={state} thinkingAnimation='ripples' searchingAnimation='lens' intensity={0.95}
      preserveWhites={false} animateEntrance={false} size={size} audioLevel={audioLevel}
      {...tune}
    />
  );
}
