declare module '*.svg' { const url: string; export default url; }
declare module '*.webp' { const url: string; export default url; }
declare module '*.png' { const url: string; export default url; }
declare module '*.svg?raw' { const text: string; export default text; }

interface ImportMeta { glob(pattern: string, o: { eager: true; query: string; import: string }): Record<string, string> }
