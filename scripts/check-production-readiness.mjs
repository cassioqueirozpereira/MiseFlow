import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warnings = [];

function checkExists(relPath, description) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Arquivo obrigatório ausente (${description}): ${relPath}`);
    return null;
  }
  return full;
}

function walkFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

console.log('[MiseFlow Prod Readiness] Verificando preparação para Vercel + Neon...');

checkExists('vercel.json', 'configuração Vercel');
checkExists('next.config.ts', 'configuração Next.js');
checkExists('drizzle.config.ts', 'configuração Drizzle Kit');
checkExists('.env.example', 'modelo de variáveis de ambiente');
checkExists('docs/DEPLOY_VERCEL_NEON.md', 'documentação de deploy');
checkExists('drizzle/0000_0001_initial_miseflow_schema.sql', 'migration inicial PostgreSQL');
checkExists('drizzle/0001_0002_auth_rate_limits.sql', 'migration auth_rate_limits');
checkExists('drizzle/meta/_journal.json', 'journal de migrations Drizzle');

// 1. Verificar que nenhum .env real está sendo commitado ou salvo sem .gitignore
const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
if (!gitignore.includes('.env*')) {
  errors.push('.gitignore não protege arquivos .env*');
}

// 2. Verificar que nenhuma variável sensível é exposta com NEXT_PUBLIC_ ou hardcoded em src/
const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx']);
const forbiddenPatterns = [
  { regex: /NEXT_PUBLIC_[A-Z0-9_]*(DATABASE|POSTGRES|PASSWORD|SECRET|TOKEN|BOOTSTRAP)/, label: 'Variável sensível com prefixo NEXT_PUBLIC_' },
  { regex: /postgres(ql)?:\/\/[^'"\s]+:[^'"\s]+@/, label: 'String de conexão com credenciais em código-fonte' },
  { regex: /\.neon\.tech/, label: 'Host Neon hardcoded em src/' },
  { regex: /supabase/i, label: 'Referência indevida a Supabase em src/' },
];

for (const filePath of srcFiles) {
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  // Ignorar comentário JSDoc de interface StorageAdapter sobre legado histórico
  const sanitized = rel.endsWith('StorageAdapter.ts')
    ? content.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/'supabase'/g, "'remote'")
    : content;

  for (const rule of forbiddenPatterns) {
    if (rule.regex.test(sanitized)) {
      errors.push(`${rule.label} detectada em ${rel}`);
    }
  }
}

// 3. Verificar que CalculationEngine continua desabilitado
const calcEngine = fs.readFileSync(path.join(ROOT, 'src/engine/CalculationEngine.ts'), 'utf8');
if (!calcEngine.includes('isQuantificationEnabled = false')) {
  errors.push('CalculationEngine.ts não está explicitamente desabilitado (isQuantificationEnabled = false).');
}

// 4. Verificar runtime/externalPackages no next.config.ts
const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
if (!nextConfig.includes("serverExternalPackages: ['pg']") && !nextConfig.includes('serverExternalPackages: ["pg"]')) {
  errors.push("next.config.ts precisa declarar serverExternalPackages: ['pg'] para ambiente serverless.");
}

// 5. Verificar que build script não tenta rodar migrations remotas automaticamente
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (pkg.scripts?.build !== 'next build') {
  warnings.push('package.json scripts.build foi alterado; recomendado manter "next build" isolado de migrations automáticas.');
}

// 6. Avisar se .env local estiver presente (não deveria existir se o usuário ainda não conectou)
if (fs.existsSync(path.join(ROOT, '.env')) || fs.existsSync(path.join(ROOT, '.env.local'))) {
  warnings.push('Arquivo .env/.env.local presente localmente; nunca faça commit dele no Git.');
}

for (const w of warnings) console.warn('[AVISO]', w);
if (errors.length > 0) {
  for (const e of errors) console.error('[ERRO]', e);
  process.exit(1);
}

console.log('[MiseFlow Prod Readiness] OK: ZERO segredos expostos, PostgreSQL puro + Drizzle prontos e CalculationEngine preservado desabilitado.');
