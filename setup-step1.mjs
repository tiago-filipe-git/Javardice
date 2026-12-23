import fs from 'fs';
import path from 'path';

const files = {
  'package.json': JSON.stringify({
    name: "javardice",
    version: "2.0.0",
    private: true,
    packageManager: "pnpm@9.0.0",
    scripts: {
      dev: "pnpm -r --parallel dev",
      build: "pnpm -r build",
      typecheck: "pnpm -r typecheck"
    }
  }, null, 2),

  'pnpm-workspace.yaml': `packages:\n  - "packages/*"\n  - "apps/*"\n`,

  'tsconfig.json': JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      strict: false,
      noImplicitAny: false,
      esModuleInterop: true,
      skipLibCheck: true,
      resolveJsonModule: true,
      declaration: true,
      outDir: "dist",
      lib: ["ES2022", "DOM"]
    }
  }, null, 2),

  '.gitignore': `node_modules/\ndist/\n.vite/\n*.log\n.DS_Store\n.env\n.env.local\njavardice.zip\njavardice.tar.gz\n`,

  'packages/protocol/package.json': JSON.stringify({
    name: "@javardice/protocol",
    version: "2.0.0",
    type: "module",
    main: "./src/index.ts",
    types: "./src/index.ts",
    scripts: { build: "tsc", typecheck: "tsc --noEmit" },
    devDependencies: { typescript: "^5.4.0" }
  }, null, 2),

  'packages/protocol/tsconfig.json': JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: { outDir: "dist", rootDir: "src" },
    include: ["src"]
  }, null, 2),

  'packages/protocol/src/index.ts': `// TODO: passo 2 — tipos das mensagens WebSocket\n`,

  'packages/sim/package.json': JSON.stringify({
    name: "@javardice/sim",
    version: "2.0.0",
    type: "module",
    main: "./src/index.ts",
    types: "./src/index.ts",
    scripts: { build: "tsc", typecheck: "tsc --noEmit" },
    devDependencies: { typescript: "^5.4.0" }
  }, null, 2),

  'packages/sim/tsconfig.json': JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: { outDir: "dist", rootDir: "src" },
    include: ["src"]
  }, null, 2),

  'packages/sim/src/index.ts': `// TODO: passo 3 — motor de simulação\n`,

  'apps/server/package.json': JSON.stringify({
    name: "@javardice/server",
    version: "2.0.0",
    type: "module",
    main: "./dist/index.js",
    scripts: {
      build: "tsc -p tsconfig.json",
      dev: "tsx watch src/index.ts",
      typecheck: "tsc --noEmit"
    },
    dependencies: {
      "@javardice/protocol": "workspace:*",
      "@javardice/sim": "workspace:*",
      "ws": "^8.18.0"
    },
    devDependencies: {
      "tsx": "^4.7.0",
      "typescript": "^5.4.0",
      "@types/ws": "^8.5.10",
      "@types/node": "^20.11.0"
    }
  }, null, 2),

  'apps/server/tsconfig.json': JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: { outDir: "dist", rootDir: "src", types: ["node"] },
    include: ["src"]
  }, null, 2),

  'apps/server/src/index.ts': `// TODO: passo 7 — servidor WebSocket\n`,

  'apps/client/package.json': JSON.stringify({
    name: "@javardice/client",
    version: "2.0.0",
    type: "module",
    scripts: {
      dev: "vite",
      build: "vite build",
      typecheck: "tsc --noEmit"
    },
    dependencies: {
      "@javardice/protocol": "workspace:*",
      "@javardice/sim": "workspace:*",
      "qrcode": "^1.5.3",
      "three": "^0.160.0"
    },
    devDependencies: {
      "vite": "^5.0.0",
      "typescript": "^5.4.0",
      "@types/three": "^0.160.0",
      "@types/qrcode": "^1.5.5"
    }
  }, null, 2),

  'apps/client/tsconfig.json': JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: { noEmit: true, lib: ["ES2022", "DOM", "DOM.Iterable"] },
    include: ["src"]
  }, null, 2),

  'apps/client/src/main.ts': `// TODO: passo 8 — cliente Three.js\n`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('✔', rel);
}

console.log('\n✅ 16 ficheiros criados no Passo 1.');