#!/usr/bin/env node
/**
 * 把开源雅名项目 yzh-7/naming-app 的精选数据整理成明玄起名模块使用的数据文件。
 *
 * 上游：https://github.com/yzh-7/naming-app
 * 许可：MIT（代码与整理数据）；上游语料与字表许可见生成的 licenses/ 目录。
 *
 * 默认从固定 commit 拉取；也可用 NAMING_APP_DATA 指向本地 src/data 目录离线生成。
 * 输出：src/lib/naming-data/curated/*.json 及 licenses/。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../src/lib/naming-data/curated");

const UPSTREAM_REPO = "yzh-7/naming-app";
const UPSTREAM_COMMIT = "ecc765348dbd09f522d3ba2c821f3f5253699bad";
const UPSTREAM_VERSION = "0.30.0";
const RAW_BASE = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/${UPSTREAM_COMMIT}`;

const LOCAL_DATA = process.env.NAMING_APP_DATA
  ? path.resolve(process.env.NAMING_APP_DATA)
  : null;
const LOCAL_RAW = process.env.NAMING_APP_RAW
  ? path.resolve(process.env.NAMING_APP_RAW)
  : LOCAL_DATA
    ? path.resolve(LOCAL_DATA, "../../data/raw")
    : null;

const BOOK_MAP = {
  shijing: "shijing",
  chuci: "chuci",
  lunyu: "lunyu",
  shuimo: "tangshi",
  song300: "songci",
  daofa: "daofa",
  yuefu: "yuefu",
};

const TONE_MARKS = {
  a: "āáǎà",
  e: "ēéěè",
  i: "īíǐì",
  o: "ōóǒò",
  u: "ūúǔù",
  ü: "ǖǘǚǜ",
};

const STANDALONE = {
  m: { 2: "ḿ", 3: "m̌", 4: "m̀" },
  n: { 2: "ń", 3: "ň", 4: "ǹ" },
  ng: { 1: "ṅg", 2: "ńg", 3: "ňg", 4: "ǹg" },
  ê: { 1: "ê̄", 2: "ế", 3: "ê̌", 4: "ề" },
};

function vowelIndex(syl) {
  for (const v of ["a", "o", "e"]) {
    const i = syl.indexOf(v);
    if (i >= 0) return i;
  }
  const ou = syl.indexOf("ou");
  if (ou >= 0) return ou;
  const iu = syl.indexOf("iu");
  if (iu >= 0) return iu + 1;
  const ui = syl.indexOf("ui");
  if (ui >= 0) return ui + 1;
  for (let i = 0; i < syl.length; i++) if (TONE_MARKS[syl[i] ?? ""]) return i;
  return -1;
}

function markSyllable(syl, tone) {
  if (!tone || tone === 5) return syl;
  const standalone = STANDALONE[syl];
  if (standalone && standalone[tone]) return standalone[tone];
  const i = vowelIndex(syl);
  const marks = i >= 0 ? TONE_MARKS[syl[i] ?? ""] : undefined;
  if (!marks || tone < 1 || tone > 4) return syl;
  return syl.slice(0, i) + marks[tone - 1] + syl.slice(i + 1);
}

async function readText(rel) {
  if (LOCAL_DATA && rel.startsWith("src/")) {
    return fs.readFileSync(path.join(LOCAL_DATA, rel.slice("src/data/".length)), "utf8");
  }
  if (LOCAL_RAW && rel.startsWith("data/raw/")) {
    return fs.readFileSync(path.join(LOCAL_RAW, rel.slice("data/raw/".length)), "utf8");
  }
  if (rel === "LICENSE" && LOCAL_DATA) {
    return fs.readFileSync(path.join(LOCAL_DATA, "../../LICENSE"), "utf8");
  }
  const url = `${RAW_BASE}/${rel}`;
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error(`拉取 ${rel} 失败：HTTP ${r.status}`);
  return r.text();
}

async function readJson(rel) {
  return JSON.parse(await readText(rel));
}

function normalizeTitles(raw) {
  return raw.map((x) =>
    Array.isArray(x)
      ? { bk: x[0], code: x[0], t: x[1], au: x[2], slug: "", st: x[3] }
      : x,
  );
}

function normalizeLines(raw) {
  return raw.map((x) => (typeof x === "string" ? { s: x, g: -1 } : x));
}

function genderOf(name, female, male, rs) {
  const cs = [...new Set([...name])];
  const fem = cs.filter((c) => female.has(c));
  const maleHits = cs.filter((c) => male.has(c));
  const none = cs.filter((c) => !female.has(c) && !male.has(c));
  if (fem.length && maleHits.length) {
    return { side: "n", strong: false, basis: "both-tables" };
  }
  const side = fem.length ? "f" : maleHits.length ? "m" : "n";
  if (side === "n") {
    if (rs === "m" || rs === "f") {
      return { side: rs, strong: false, basis: "corpus-side" };
    }
    if (rs === "n") return { side: "n", strong: false, basis: "corpus-neutral" };
    return { side: "n", strong: false, basis: "no-signal" };
  }
  return { side, strong: none.length === 0, basis: "unilateral" };
}

function segOf(line, it) {
  if (it.so === -1) return it.sg ?? "";
  return line.slice(it.so, it.so + it.sn);
}

function main() {
  return (async () => {
    const [
      candidatesRaw,
      realnames,
      chars,
      gloss,
      gender,
      homophone,
      risk,
      sources,
      lineGloss,
      upstreamMeta,
    ] = await Promise.all([
      readJson("src/data/candidates.json"),
      readJson("src/data/realnames.json"),
      readJson("src/data/chars.json"),
      readJson("src/data/gloss.json"),
      readJson("src/data/gender.json"),
      readJson("src/data/homophone.json"),
      readJson("src/data/risk.json"),
      readJson("src/data/sources.json"),
      readJson("src/data/line_gloss.json"),
      readJson("src/data/meta.json"),
    ]);

    const titles = normalizeTitles(sources.titles);
    const lines = normalizeLines(sources.lines);
    const female = new Set(gender.female.split(""));
    const male = new Set(gender.male.split(""));

    const charRead = (ch) => {
      const info = chars[ch];
      if (!info) throw new Error(`字表缺少字符「${ch}」的读音`);
      const syl = info.py[0] ?? "";
      const tone = info.t[0] ?? 0;
      return { syl, tone, mark: markSyllable(syl, tone) };
    };

    const pinyinOf = (name) => {
      const charsArr = [...name];
      const reads = charsArr.map(charRead);
      return {
        pinyin: reads.map((r) => r.mark).join(" "),
        pinyinPlain: reads.map((r) => r.syl).join(""),
        tones: reads.map((r) => r.tone),
      };
    };

    const glossPair = (name) => [...name].map((ch) => gloss[ch] ?? null);
    const gnPair = (name) => [...name].map((ch) => chars[ch]?.gn ?? 0);

    const expandAlts = (rawAlt, name) => {
      if (!Array.isArray(rawAlt) || rawAlt.length === 0) return [];
      const out = [];
      let prevLi = 0;
      for (let i = 0; i < rawAlt.length; i += 4) {
        const [ti, liDelta, pa, d] = rawAlt.slice(i, i + 4);
        const li = prevLi + liDelta;
        prevLi = li;
        const title = titles[ti];
        const line = lines[li];
        if (!title || !line) continue;
        const cs = [...line.s];
        if (cs[pa] !== name[0] || cs[pa + d] !== name[1]) continue;
        out.push({
          book: BOOK_MAP[title.bk] ?? title.bk,
          title: title.t,
          author: title.au ?? "",
          sentence: line.s,
          seg: cs.slice(pa, pa + d + 1).join(""),
          translation: line.g >= 0 ? (lineGloss[line.g] ?? "") : "",
        });
      }
      return out;
    };

    const poetic = candidatesRaw.map((it) => {
      const title = titles[it.ti];
      const line = lines[it.li];
      if (!title || !line) throw new Error(`候选「${it.name}」的出处下标越界`);
      const book = BOOK_MAP[title.bk];
      if (!book) throw new Error(`未知典籍代号：${title.bk}`);
      const gs = genderOf(it.name, female, male, it.rs);
      const alts = expandAlts(it.alt, it.name);
      return {
        id: `B${title.code}_${title.slug}_${it.ns}_${String(it.sq).padStart(3, "0")}`,
        name: it.name,
        book,
        title: title.t,
        author: title.au ?? "",
        sentence: line.s,
        translation: line.g >= 0 ? (lineGloss[line.g] ?? "") : "",
        seg: segOf(line.s, it),
        ...pinyinOf(it.name),
        genderSide: gs.side,
        genderStrong: gs.strong,
        genderBasis: gs.basis,
        gloss: glossPair(it.name),
        gn: gnPair(it.name),
        famous: !!it.famous,
        redup: !!it.redup,
        gap: it.gap ?? 1,
        foot: it.foot ?? 0,
        a: it.a ?? 0,
        w: it.w ?? 0,
        spl: it.spl ?? "",
        risk: it.risk ?? null,
        rn: it.rn ?? 0,
        rs: it.rs ?? null,
        altCount: alts.length,
        ...(alts.length ? { alts: alts.slice(0, 12) } : {}),
      };
    });

    const real = realnames.map((it) => {
      const gs = genderOf(it.name, female, male, it.rs);
      return {
        id: `RN_${it.name}`,
        name: it.name,
        book: "real",
        ...pinyinOf(it.name),
        genderSide: gs.side,
        genderStrong: gs.strong,
        genderBasis: gs.basis,
        gloss: glossPair(it.name),
        gn: gnPair(it.name),
        rn: it.rn,
        rs: it.rs ?? null,
      };
    });

    const outChars = {};
    for (const [ch, info] of Object.entries(chars)) {
      const o = { py: info.py, t: info.t };
      if (info.st !== undefined) o.st = info.st;
      if (info.sx !== undefined) o.sx = info.sx;
      o.cf = info.cf;
      if (info.gn !== undefined) o.gn = info.gn;
      outChars[ch] = o;
    }

    const bySource = {};
    for (const it of poetic) bySource[it.book] = (bySource[it.book] ?? 0) + 1;
    bySource.real = real.length;

    const meta = {
      upstream: {
        repo: UPSTREAM_REPO,
        url: `https://github.com/${UPSTREAM_REPO}`,
        commit: UPSTREAM_COMMIT,
        version: UPSTREAM_VERSION,
        license: "MIT",
      },
      poeticCount: poetic.length,
      realCount: real.length,
      bySource,
      wordLayerCount: poetic.filter((it) => it.a >= 2 || it.w > 0 || it.redup).length,
      famousCount: poetic.filter((it) => it.famous).length,
      upstreamCorpusSha: upstreamMeta.corpus_sha,
      upstreamLineGlossCount: upstreamMeta.line_gloss,
    };

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const write = (name, data, pretty = false) => {
      const file = path.join(OUT_DIR, name);
      fs.writeFileSync(file, `${JSON.stringify(data, null, pretty ? 2 : 0)}\n`);
      return file;
    };
    write("poetic-names.json", poetic);
    write("real-names.json", real);
    write("chars.json", outChars);
    write("gloss.json", gloss, true);
    write("homophone.json", homophone);
    write("risk.json", risk);
    write("meta.json", meta, true);

    const licenseDir = path.join(OUT_DIR, "licenses");
    fs.mkdirSync(path.join(licenseDir, "upstream"), { recursive: true });
    fs.writeFileSync(
      path.join(licenseDir, "naming-app-MIT.txt"),
      await readText("LICENSE"),
    );
    fs.writeFileSync(
      path.join(licenseDir, "UPSTREAM-DATA-LICENSES.md"),
      await readText("data/raw/LICENSES.md"),
    );
    for (const name of [
      "chinese-dictionary.txt",
      "Chinese-Names-Corpus.txt",
      "chinese-poetry.txt",
      "cnname.txt",
      "general_standard_chinese.txt",
      "jieba.txt",
      "pinyin-pro.txt",
      "unihan-unicode.txt",
      "wikisource-cc-by-sa-4.0.txt",
    ]) {
      fs.writeFileSync(
        path.join(licenseDir, "upstream", name),
        await readText(`data/raw/licenses/${name}`),
      );
    }

    fs.writeFileSync(
      path.join(OUT_DIR, "ATTRIBUTION.md"),
      `# 雅名数据来源与许可\n\n` +
        `本目录的雅名候选、今译、字义、读音与音律规则整理自开源项目 ` +
        `[${UPSTREAM_REPO}](https://github.com/${UPSTREAM_REPO})（v${UPSTREAM_VERSION}，commit \`${UPSTREAM_COMMIT.slice(0, 12)}\`，MIT）。\n\n` +
        `上游项目从《诗经》《楚辞》《论语》《水墨唐诗》《宋词三百首》《道法》《乐府诗集》与真实姓名语料中按固定口径取词，` +
        `候选自带可核对的原句、今译、逐字字义、笔画、读音、用字常见度与谐音避坑检查。\n\n` +
        `本目录为整理后的精简数据（合并出处于每条候选、裁去界面与构建期字段），` +
        `上游代码与语料许可全文见 \`licenses/\` 目录；古籍原文属公共领域，现代今译为上游项目原创并随其 MIT 许可发布。\n`,
    );

    const stats = Object.entries(bySource)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ");
    console.log(`[naming-data] 已生成 → ${path.relative(process.cwd(), OUT_DIR)}`);
    console.log(`  poetic=${poetic.length} real=${real.length} ${stats}`);
  })();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
