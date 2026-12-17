import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import type { ZodType } from 'zod';
import { convertDeep, createHansConverter, loadTerms, writeHansCases, writeHansStrings, type Convert } from './zh-hans';
import {
  DrillsFileSchema,
  LEVELS,
  ModelsFileSchema,
  ModuleMetaSchema,
  StageFileSchema,
  WalkthroughFileSchema,
  isDecision,
  type Drill,
  type ModuleMeta,
  type Session,
  type ModuleBundle,
  type StageIndex,
} from '../src/content/schema';

export type Locale = 'en' | 'zh-Hant' | 'zh-Hans';
export const LOCALES: readonly Locale[] = ['en', 'zh-Hant', 'zh-Hans'];

/**
 * zh-Hans is generated from the zh-Hant source files (OpenCC + content/zh-Hans-terms.yaml), never authored.
 * Its modules are registered in REVIEW.md under their own locale, like any other language.
 */
export const sourceLocale = (l: Locale): 'en' | 'zh-Hant' => (l === 'zh-Hans' ? 'zh-Hant' : l);
/** The converter for a locale: only zh-Hans converts. */
function converterFor(opts: BuildOptions): Convert | undefined {
  return opts.locale === 'zh-Hans' ? createHansConverter(loadTerms(join(opts.contentDir, 'zh-Hans-terms.yaml'))) : undefined;
}

export interface BuildOptions {
  contentDir: string;
  outDir: string;
  locale: Locale;
  /** Also emit module.json / models.json for modules not registered in REVIEW.md (authoring preview only). */
  includeUnreviewed?: boolean;
}

/** The original stage: always open, and the only one whose module slugs need no prefix. */
export const DEFAULT_STAGE = 'foundations';
const DRILLS_PER_LEVEL = 10;
const DRILLS_PER_SKILL_PER_LEVEL = 5;
const LEVEL_CODE: Record<string, string> = { easy: 'e', medium: 'm', hard: 'h' };

/** Reads and validates one YAML file; returns parsed data or records errors and returns undefined. */
function load<T>(file: string, label: string, schema: ZodType<T, any, any>, errors: string[], conv?: Convert): T | undefined {
  if (!existsSync(file)) {
    errors.push(`${label}: file not found`);
    return undefined;
  }
  let raw: unknown;
  try {
    raw = parse(readFileSync(file, 'utf8'));
    if (conv) raw = convertDeep(raw, conv);
  } catch (e) {
    errors.push(`${label}: invalid YAML (${(e as Error).message.split('\n')[0]})`);
    return undefined;
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    for (const i of r.error.issues) {
      errors.push(`${label}: ${i.path.length ? i.path.join('.') + ': ' : ''}${i.message}`);
    }
    return undefined;
  }
  return r.data;
}

/** REVIEW.md rows: | slug | locale | version | reviewed_on | → set of "slug|locale|version". */
function readReviewed(contentDir: string): Set<string> {
  const file = join(contentDir, 'REVIEW.md');
  const set = new Set<string>();
  if (!existsSync(file)) return set;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 3) continue;
    const [slug, locale, version] = cells;
    if (slug === 'slug' || /^-+$/.test(slug)) continue;
    set.add(`${slug}|${locale}|${version}`);
  }
  return set;
}

function checkDrills(slug: string, skills: string[], drills: Drill[], errors: string[]) {
  const seen = new Set<string>();
  for (const d of drills) {
    if (seen.has(d.id)) errors.push(`${slug}: duplicate id "${d.id}"`);
    seen.add(d.id);
    if (!d.id.startsWith(`${slug}-`)) {
      errors.push(`${slug}: id "${d.id}" does not belong to module "${slug}"`);
    } else if (!new RegExp(`^${slug}-${LEVEL_CODE[d.level]}\\d{2}$`).test(d.id)) {
      errors.push(`${slug}: id "${d.id}" does not match level ${d.level} (expected ${slug}-${LEVEL_CODE[d.level]}NN)`);
    }
    if (!skills.includes(d.skill)) {
      errors.push(`${slug}: ${d.id}: skill "${d.skill}" is not one of the module skills (${skills.join(', ')})`);
    }
  }
  for (const level of LEVELS) {
    const atLevel = drills.filter((d) => d.level === level);
    if (atLevel.length !== DRILLS_PER_LEVEL) {
      errors.push(`${slug}: ${level}: expected ${DRILLS_PER_LEVEL} drills, got ${atLevel.length}`);
    }
    for (const skill of skills) {
      const n = atLevel.filter((d) => d.skill === skill).length;
      if (n !== DRILLS_PER_SKILL_PER_LEVEL) {
        errors.push(`${slug}: skill "${skill}" at level ${level}: expected ${DRILLS_PER_SKILL_PER_LEVEL}, got ${n}`);
      }
    }
  }
}

type ModuleFiles = {
  meta: ModuleMeta;
  wt: { sessions: Session[] };
  drills: Drill[];
  models: Record<string, unknown>;
};

/** Parts of a zh-Hant module that must be identical to the English module (spec: translate text only). */
function compareToEnglish(slug: string, en: ModuleFiles, zh: ModuleFiles, errors: string[], label = 'zh-Hant') {
  const at = (file: string, msg: string) => errors.push(`${label} ${slug}/${file}: ${msg}`);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

  if (!same(zh.meta.skills, en.meta.skills)) {
    at('module.yaml', `skills [${zh.meta.skills.join(', ')}] differ from English [${en.meta.skills.join(', ')}]`);
  }
  const zp = zh.meta.reflection_prompts.map((p) => p.id);
  const ep = en.meta.reflection_prompts.map((p) => p.id);
  if (!same(zp, ep)) at('module.yaml', `reflection prompt ids [${zp.join(', ')}] differ from English [${ep.join(', ')}]`);

  const enDrill = new Map(en.drills.map((d) => [d.id, d]));
  const zhDrill = new Map(zh.drills.map((d) => [d.id, d]));
  for (const id of enDrill.keys()) if (!zhDrill.has(id)) at('drills.yaml', `drill "${id}" exists in English but not in zh-Hant`);
  for (const [id, d] of zhDrill) {
    const e = enDrill.get(id);
    if (!e) { at('drills.yaml', `drill "${id}" does not exist in English`); continue; }
    if (d.level !== e.level) at('drills.yaml', `drill "${id}": level "${d.level}" differs from English "${e.level}"`);
    if (d.skill !== e.skill) at('drills.yaml', `drill "${id}": skill "${d.skill}" differs from English "${e.skill}"`);
  }

  const enSession = new Map(en.wt.sessions.map((x) => [x.id, x]));
  const zhSession = new Map(zh.wt.sessions.map((x) => [x.id, x]));
  for (const id of enSession.keys()) if (!zhSession.has(id)) at('walkthrough.yaml', `session "${id}" exists in English but not in zh-Hant`);
  for (const [sid, zs] of zhSession) {
    const es = enSession.get(sid);
    if (!es) { at('walkthrough.yaml', `session "${sid}" does not exist in English`); continue; }
    const zTurns = zs.turns.map((t) => t.id);
    const eTurns = es.turns.map((t) => t.id);
    if (!same(zTurns, eTurns)) {
      for (const id of eTurns) if (!zTurns.includes(id)) at('walkthrough.yaml', `session "${sid}": "${id}" exists in English but not in zh-Hant (or is out of order)`);
      for (const id of zTurns) if (!eTurns.includes(id)) at('walkthrough.yaml', `session "${sid}": "${id}" does not exist in English`);
      if (zTurns.length === eTurns.length && zTurns.every((id) => eTurns.includes(id))) {
        at('walkthrough.yaml', `session "${sid}": turn order [${zTurns.join(', ')}] differs from English [${eTurns.join(', ')}]`);
      }
      continue;
    }
    es.turns.forEach((et, i) => {
      const zt = zs.turns[i];
      if (isDecision(et) !== isDecision(zt)) {
        at('walkthrough.yaml', `session "${sid}": "${et.id}" is ${isDecision(zt) ? 'a decision point' : 'not a decision point'} but English is ${isDecision(et) ? 'a decision point' : 'not'}`);
        return;
      }
      if (!isDecision(et) || !isDecision(zt)) {
        if (!isDecision(et) && !isDecision(zt) && et.speaker !== zt.speaker) {
          at('walkthrough.yaml', `session "${sid}": turn "${et.id}" speaker "${zt.speaker}" differs from English "${et.speaker}"`);
        }
        return;
      }
      if (zt.type !== et.type) {
        at('walkthrough.yaml', `session "${sid}": decision "${et.id}" type "${zt.type}" differs from English "${et.type}"`);
        return;
      }
      const eo = et.options ?? [];
      const zo = zt.options ?? [];
      if (!same(zo.map((o) => o.id), eo.map((o) => o.id))) {
        at('walkthrough.yaml', `session "${sid}": decision "${et.id}": option ids [${zo.map((o) => o.id).join(', ')}] differ from English [${eo.map((o) => o.id).join(', ')}]`);
        return;
      }
      eo.forEach((o, k) => {
        if (zo[k].fit !== o.fit) {
          at('walkthrough.yaml', `session "${sid}": decision "${et.id}": option "${o.id}" fit "${zo[k].fit}" differs from English "${o.fit}"`);
        }
      });
    });
  }
}

function loadModuleFiles(dir: string, slug: string, tag: string, errors: string[], conv?: Convert): ModuleFiles | undefined {
  const before = errors.length;
  const meta = load(join(dir, 'module.yaml'), `${tag}${slug}/module.yaml`, ModuleMetaSchema, errors, conv);
  const wt = load(join(dir, 'walkthrough.yaml'), `${tag}${slug}/walkthrough.yaml`, WalkthroughFileSchema, errors, conv);
  const drills = load(join(dir, 'drills.yaml'), `${tag}${slug}/drills.yaml`, DrillsFileSchema, errors, conv);
  const models = load(join(dir, 'models.yaml'), `${tag}${slug}/models.yaml`, ModelsFileSchema, errors, conv);
  if (errors.length > before || !meta || !wt || !drills || !models) return undefined;
  return { meta, wt, drills, models };
}

/** Cross-stage state: slugs, skill codes and ids must be unique across the whole course, not just one stage. */
interface Shared {
  slugStage: Map<string, string>;
  skillStage: Map<string, string>;
  sessionIds: Set<string>;
  drillIds: Set<string>;
}

interface StageResult {
  index: StageIndex;
  emit: { slug: string; bundle: ModuleBundle; models: unknown; reviewed: boolean }[];
}

/** Stage directories under content/<locale>/stages. */
function stageDirs(contentDir: string, locale: Locale): string[] {
  locale = sourceLocale(locale);
  const root = join(contentDir, locale, 'stages');
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
}

/** The course order of the stages that have one (design spec: stage 5 EFT, stage 6 DBT). */
export const COURSE_ORDER = ['eft', 'dbt'];

/** Foundations first (it is always open), then the course order, then any others by name. */
export function orderStages(stages: Iterable<string>): string[] {
  const rank = (s: string) => { const i = COURSE_ORDER.indexOf(s); return i === -1 ? COURSE_ORDER.length : i; };
  const rest = [...new Set(stages)].filter((s) => s !== DEFAULT_STAGE)
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return [DEFAULT_STAGE, ...rest];
}

/**
 * True when at least one module of the stage is registered as reviewed in English.
 * English decides, as it does for the stage list in the app, so both languages hide or show a stage together.
 */
function stageHasReviewedEnglish(contentDir: string, stage: string, reviewed: Set<string>): boolean {
  const dir = join(contentDir, 'en', 'stages', stage);
  const file = load(join(dir, 'stage.yaml'), 'stage.yaml', StageFileSchema, []);
  return (file?.modules ?? []).some((slug) => {
    const meta = load(join(dir, slug, 'module.yaml'), 'module.yaml', ModuleMetaSchema, []);
    return meta !== undefined && reviewed.has(`${slug}|en|${meta.version}`);
  });
}

function buildStage(
  opts: BuildOptions, stage: string, reviewed: Set<string>, shared: Shared, errors: string[], conv?: Convert,
): StageResult {
  const { contentDir, locale } = opts;
  const srcLocale = sourceLocale(locale);
  const isEn = locale === 'en';
  const tag = isEn ? '' : `${locale} `;
  const stageDir = join(contentDir, srcLocale, 'stages', stage);
  const enStageDir = join(contentDir, 'en', 'stages', stage);
  // Errors of the original stage keep their wording; other stages are named so the author knows where to look.
  const errs: string[] = [];

  // zh-Hant may be absent, partial or complete; English is the reference for structure.
  const stageFile = join(stageDir, 'stage.yaml');
  let enStage: { title: string; notice?: string; modules: string[]; standalone?: string[] } | undefined;
  if (!isEn && existsSync(join(enStageDir, 'stage.yaml'))) {
    enStage = load(join(enStageDir, 'stage.yaml'), 'stage.yaml', StageFileSchema, []);
  }

  const stageLabel = stage === DEFAULT_STAGE ? 'stage.yaml' : `${stage}/stage.yaml`;
  let stageTitle = stage === DEFAULT_STAGE ? 'Foundations' : stage;
  let stageNotice: string | undefined;
  let slugs: string[] = [];
  let standalone = new Set<string>();
  const checkStageName = (file: { stage: string } | undefined) => {
    if (file && file.stage !== stage) errs.push(`${tag}${stageLabel}: stage "${file.stage}" does not match directory "${stage}"`);
  };
  if (isEn) {
    // The original stage may be unauthored: valid, produces an empty module list. Any other stage needs its stage.yaml.
    if (!existsSync(stageFile) && stage === DEFAULT_STAGE) {
      return { index: { stage, title: stageTitle, modules: [] }, emit: [] };
    }
    const file = load(stageFile, stageLabel, StageFileSchema, errs);
    checkStageName(file);
    stageTitle = file?.title ?? stageTitle;
    stageNotice = file?.notice;
    slugs = file?.modules ?? [];
    if (new Set(slugs).size !== slugs.length) errs.push(`${stageLabel}: duplicate module slug`);
    for (const m of file?.standalone ?? []) {
      if (!slugs.includes(m)) errs.push(`${stageLabel}: standalone module "${m}" is not in modules`);
    }
    standalone = new Set(file?.standalone ?? []);
  } else {
    if (existsSync(stageFile)) {
      const file = load(stageFile, `${tag}${stageLabel}`, StageFileSchema, errs, conv);
      checkStageName(file);
      stageTitle = file?.title ?? stageTitle;
      stageNotice = file?.notice ?? enStage?.notice;
      for (const m of file?.modules ?? []) {
        if (enStage && !enStage.modules.includes(m)) errs.push(`${tag}${stageLabel}: module "${m}" does not exist in English`);
      }
    } else if (enStage) {
      stageTitle = enStage.title;
      stageNotice = enStage.notice;
    }
    // Course order is English's. A module counts as present when its directory has files.
    const present = (slug: string) => existsSync(join(stageDir, slug)) && readdirSync(join(stageDir, slug)).length > 0;
    slugs = (enStage?.modules ?? []).filter(present);
    standalone = new Set(enStage?.standalone ?? []);
    if (existsSync(stageDir)) {
      for (const e of readdirSync(stageDir, { withFileTypes: true })) {
        if (e.isDirectory() && !(enStage?.modules ?? []).includes(e.name)) {
          errs.push(`${tag}module "${e.name}" has no English counterpart in ${stageLabel}`);
        }
      }
    }
  }

  const index: StageIndex = { stage, title: stageTitle, ...(stageNotice ? { notice: stageNotice } : {}), modules: [] };
  const emit: StageResult['emit'] = [];

  for (const slug of slugs) {
    const dir = join(stageDir, slug);
    if (!existsSync(dir) || !readdirSync(dir).length) {
      errs.push(`${stageLabel}: module "${slug}" listed but directory not found`);
      continue;
    }
    // Slugs are global (they key progress and routes), so a new stage's slugs carry the stage name.
    if (stage !== DEFAULT_STAGE && !slug.startsWith(`${stage}-`)) {
      errs.push(`${tag}module "${slug}" in stage "${stage}" must start with "${stage}-"`);
    }
    if (isEn) {
      const other = shared.slugStage.get(slug);
      if (other !== undefined) errs.push(`module "${slug}" is used in more than one stage ("${other}" and "${stage}")`);
      else shared.slugStage.set(slug, stage);
    }
    const files = loadModuleFiles(dir, slug, tag, errs, conv);
    if (!files) continue;
    const { meta, wt, drills, models } = files;

    if (meta.slug !== slug) {
      errs.push(`${tag}${slug}/module.yaml: slug "${meta.slug}" does not match directory "${slug}"`);
      continue;
    }
    const promptIds = meta.reflection_prompts.map((p) => p.id);
    if (new Set(promptIds).size !== promptIds.length) errs.push(`${tag}${slug}: duplicate reflection prompt id`);

    if (isEn) {
      for (const skill of meta.skills) {
        const other = shared.skillStage.get(skill);
        if (other !== undefined && other !== stage) errs.push(`skill "${skill}" is used in stages "${stage}" and "${other}"; skill codes must be unique across stages`);
        else shared.skillStage.set(skill, stage);
      }
    }

    checkDrills(slug, meta.skills, drills, errs);
    for (const d of drills) {
      if (shared.drillIds.has(`${locale}|${d.id}`)) errs.push(`duplicate id "${d.id}" (also used in another module)`);
      shared.drillIds.add(`${locale}|${d.id}`);
    }
    // models.yaml must correspond 1:1 with drills.
    const ids = new Set(drills.map((d) => d.id));
    for (const id of ids) {
      if (!(id in models)) errs.push(`${tag}${slug}/models.yaml: no entry for "${id}"`);
    }
    for (const id of Object.keys(models)) {
      if (!ids.has(id)) errs.push(`${tag}${slug}/models.yaml: "${id}" has no drill`);
    }
    for (const s of wt.sessions) {
      if (!s.id.startsWith(`${slug}-`)) {
        errs.push(`${tag}${slug}: session id "${s.id}" does not belong to module "${slug}"`);
      }
      if (shared.sessionIds.has(`${locale}|${s.id}`)) errs.push(`duplicate id "${s.id}" (session)`);
      shared.sessionIds.add(`${locale}|${s.id}`);
      // schema already enforces decision shape; touch isDecision to keep the contract explicit
      void s.turns.filter(isDecision);
    }

    if (!isEn) {
      // Compare with the English module of the same slug; if English itself is broken, its own build reports that.
      const enFiles = loadModuleFiles(join(enStageDir, slug), slug, 'en ', []);
      if (enFiles) compareToEnglish(slug, enFiles, files, errs, locale);
    }

    const isReviewed = reviewed.has(`${slug}|${locale}|${meta.version}`);
    index.modules.push({ slug, title: meta.title, reviewed: isReviewed, ...(standalone.has(slug) ? { standalone: true as const } : {}) });
    emit.push({ slug, bundle: { meta, sessions: wt.sessions, drills }, models, reviewed: isReviewed });
  }

  for (const e of errs) errors.push(stage === DEFAULT_STAGE ? e : `[${stage}] ${e}`);
  return { index, emit };
}

export async function buildContent(opts: BuildOptions): Promise<void> {
  const { contentDir, outDir, locale } = opts;
  const errors: string[] = [];

  // Always start from a clean output so stale stages and modules never linger.
  rmSync(join(outDir, locale), { recursive: true, force: true });
  // zh-Hans only gets a directory once it has something to show (see the review gate below).
  if (locale !== 'zh-Hans') mkdirSync(join(outDir, locale), { recursive: true });

  // English decides which stages exist. A stage that only zh-Hant has is an error.
  const enStages = stageDirs(contentDir, 'en');
  if (locale !== 'en') {
    for (const s of stageDirs(contentDir, locale)) {
      if (!enStages.includes(s)) errors.push(`${locale} stage "${s}" has no English counterpart`);
    }
  }
  const stages = orderStages(enStages);

  const reviewed = readReviewed(contentDir);
  const conv = converterFor(opts);
  const shared: Shared = { slugStage: new Map(), skillStage: new Map(), sessionIds: new Set(), drillIds: new Set() };
  const results = new Map<string, StageResult>();
  for (const stage of stages) {
    results.set(stage, buildStage(opts, stage, reviewed, shared, errors, conv));
  }

  if (errors.length) {
    throw new Error(`Content validation failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  }

  // A stage with nothing reviewed does not exist for students yet. It is validated above (so mistakes still fail the
  // build) but left out of the output: no entry in stages.json, no files. That keeps a draft stage from changing the
  // live site (a second stage makes the app read cohort_stages). Foundations is always built. The authoring preview
  // (includeUnreviewed) builds every stage.
  const built = stages.filter((stage) =>
    opts.includeUnreviewed || stage === DEFAULT_STAGE || stageHasReviewedEnglish(contentDir, stage, reviewed));
  // Review gate for the generated Simplified Chinese: with no zh-Hans row in REVIEW.md nothing is written at all, so the
  // live site has no zh-Hans files and the app offers no 简体中文 option. The authoring preview writes everything.
  if (locale === 'zh-Hans' && !opts.includeUnreviewed) {
    const anyReviewed = built.some((stage) => results.get(stage)!.emit.some((m) => m.reviewed));
    if (!anyReviewed) return;
  }
  mkdirSync(join(outDir, locale), { recursive: true });
  const list = built.map((stage) => ({ stage, title: results.get(stage)!.index.title }));
  writeFileSync(join(outDir, locale, 'stages.json'), JSON.stringify(list, null, 2));
  for (const [stage, { index, emit }] of results) {
    if (!built.includes(stage)) continue;
    const outStage = join(outDir, locale, stage);
    mkdirSync(outStage, { recursive: true });
    writeFileSync(join(outStage, 'index.json'), JSON.stringify(index, null, 2));
    for (const m of emit) {
      if (!m.reviewed && !opts.includeUnreviewed) continue;
      const out = join(outStage, m.slug);
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, 'module.json'), JSON.stringify(m.bundle));
      writeFileSync(join(out, 'models.json'), JSON.stringify(m.models));
    }
  }
}

// CLI: `npm run content`. CONTENT_DIR / OUT_DIR / INCLUDE_UNREVIEWED=1 override defaults.
const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  // Printed in the deploy log so the project owner can see which mode a build produced.
  // The Supabase variables are read at build time: they must be build variables, and a new build must run after they change.
  const cloud = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY);
  console.log(cloud
    ? '[mode] CLOUD: Supabase build variables found. The site will ask users to sign in.'
    : '[mode] LOCAL: no Supabase build variables. The site will run without sign-in.');
  // The Simplified interface text is generated from zh-Hant.ts every time (src/i18n/zh-Hans.ts, not committed).
  writeHansStrings();
  writeHansCases(); // the studio's texts and cases, likewise (src/studio/content/zh-Hans.ts)
  (async () => {
    const base = {
      contentDir: resolve(process.env.CONTENT_DIR ?? 'content'),
      outDir: resolve(process.env.OUT_DIR ?? 'public/content'),
      includeUnreviewed: process.env.INCLUDE_UNREVIEWED === '1',
    };
    // Build every language; collect failures so one message names them all.
    const failures: string[] = [];
    for (const locale of LOCALES) {
      try {
        await buildContent({ ...base, locale });
      } catch (e) {
        failures.push(`[${locale}] ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exit(1);
    }
  })();
}
