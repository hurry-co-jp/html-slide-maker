import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// slide-maker ルートディレクトリ
const rootDir = path.resolve(__dirname, '..');
const templateDir = path.join(rootDir, 'template');

export function getAvailableDecks() {
  const localDeckBase = path.join(rootDir, 'deck');
  if (!fs.existsSync(localDeckBase)) return [];
  return fs.readdirSync(localDeckBase)
    .filter(f => {
      const full = path.join(localDeckBase, f);
      return fs.statSync(full).isDirectory();
    });
}

export function resolveDeckDir(deckArg) {
  if (!deckArg) return null;

  // フルパスまたは相対パスが指定された場合
  const directPath = path.resolve(process.cwd(), deckArg);
  if (fs.existsSync(directPath) && fs.statSync(directPath).isDirectory()) {
    return directPath;
  }

  // deck/<name> の形式（ローカルデッキディレクトリが存在する場合）
  const localDeckBase = path.join(rootDir, 'deck');
  if (fs.existsSync(localDeckBase)) {
    const namedPath = path.join(localDeckBase, deckArg);
    if (fs.existsSync(namedPath) && fs.statSync(namedPath).isDirectory()) {
      return namedPath;
    }
  }

  return null;
}

/**
 * テンプレート側の最新ランタイム（CSS / JS）と対象ディレクトリを同期する
 */
export function syncRuntimeFiles(targetDeckDir) {
  if (!fs.existsSync(templateDir)) return;

  const filesToSync = [
    { src: 'css/base.css', dest: 'css/base.css' },
    { src: 'css/style.css', dest: 'css/style.css' },
    { src: 'js/slide.js', dest: 'js/slide.js' }
  ];

  for (const item of filesToSync) {
    const srcFile = path.join(templateDir, item.src);
    const destFile = path.join(targetDeckDir, item.dest);

    if (fs.existsSync(srcFile) && fs.existsSync(destFile)) {
      const srcContent = fs.readFileSync(srcFile, 'utf-8');
      const destContent = fs.readFileSync(destFile, 'utf-8');
      if (srcContent !== destContent) {
        fs.writeFileSync(destFile, srcContent, 'utf-8');
        console.log(`  [ランタイム自己修復] ${item.dest} を最新テンプレートに同期しました`);
      }
    }
  }
}

export async function runSync(deckArg) {
  if (!deckArg) {
    // 引数未指定の場合は、カレントディレクトリ自体がスライドディレクトリ（slides/ がある）かチェック
    const cwdSlides = path.join(process.cwd(), 'slides');
    if (fs.existsSync(cwdSlides) && fs.statSync(cwdSlides).isDirectory()) {
      await runSyncSingle(process.cwd());
      return;
    }
    console.error('エラー: 同期対象のスライドディレクトリが指定されていません。--dir または --deck を指定してください。');
    process.exit(1);
  }

  const targetDeckDir = resolveDeckDir(deckArg);
  if (!targetDeckDir) {
    console.error(`エラー: 指定されたディレクトリ "${deckArg}" が見つかりません。`);
    process.exit(1);
  }

  await runSyncSingle(targetDeckDir);
}

async function runSyncSingle(targetDeckDir) {
  const deckName = path.basename(targetDeckDir);

  console.log('========================================');
  console.log(`スライド設定・連番の自動同期を開始します: ${deckName}`);
  console.log(`対象ディレクトリ: ${targetDeckDir}`);
  console.log('========================================');

  // ランタイム（CSS/JS）の自動同期
  syncRuntimeFiles(targetDeckDir);

  const slidesDir = path.join(targetDeckDir, 'slides');
  const configJsPath = path.join(targetDeckDir, 'slide_config.js');
  const configCssPath = path.join(targetDeckDir, 'slide_config.css');

  if (!fs.existsSync(slidesDir)) {
    console.error(`エラー: slides ディレクトリが見つかりません: ${slidesDir}`);
    process.exit(1);
  }

  // 1. スライドHTMLの収集（番号順ソート）
  const files = fs.readdirSync(slidesDir)
    .filter(f => f.endsWith('.html') && /^\d+/.test(f))
    .sort((a, b) => {
      const numA = parseInt(a.match(/^(\d+)/)[1], 10);
      const numB = parseInt(b.match(/^(\d+)/)[1], 10);
      return numA - numB;
    });

  if (files.length === 0) {
    console.warn(`警告: ${slidesDir} にスライドHTMLが見つかりません。`);
    return;
  }

  console.log(`検出されたスライドHTML: ${files.length} 件`);

  // 連番の連続性チェック
  let prevNum = 0;
  for (const f of files) {
    const num = parseInt(f.match(/^(\d+)/)[1], 10);
    if (prevNum > 0 && num !== prevNum + 1) {
      console.warn(`  [連番飛び検知] ${prevNum} ➔ ${num} (${f})`);
    }
    prevNum = num;
  }

  // 2. 既存の slide_config.js からメタ情報（skipPdf, isDemo 等）を退避
  let existingSlidesMap = new Map();
  let deckTitle = deckName;

  if (fs.existsSync(configJsPath)) {
    try {
      const configModule = await import(`file://${configJsPath}?t=${Date.now()}`);
      if (configModule.slideDeckConfig) {
        deckTitle = configModule.slideDeckConfig.deckTitle || deckTitle;
        const exSlides = configModule.slideDeckConfig.slides || [];
        for (const s of exSlides) {
          if (typeof s === 'object' && s.url) {
            existingSlidesMap.set(s.url, s);
          }
        }
      }
    } catch (e) {
      console.warn(`既存 slide_config.js の読み込みスキップ: ${e.message}`);
    }
  }

  // 3. 各HTMLからタイトル・セクション名を抽出
  const updatedSlides = [];
  for (const file of files) {
    const filePath = path.join(slidesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const relUrl = `slides/${file}`;

    let section = '';
    const titleMatch = content.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch) {
      section = titleMatch[1].trim();
    } else {
      const h1Match = content.match(/<h1>([^<]+)<\/h1>/i);
      if (h1Match) {
        section = h1Match[1].trim();
      } else {
        section = file.replace(/^\d+_?/, '').replace(/\.html$/, '');
      }
    }

    const existing = existingSlidesMap.get(relUrl) || {};
    const slideItem = {
      url: relUrl,
      section: section || existing.section
    };
    if (existing.skipPdf) {
      slideItem.skipPdf = true;
    }
    if (existing.isDemo) {
      slideItem.isDemo = true;
    }

    updatedSlides.push(slideItem);
    console.log(`  [${String(updatedSlides.length).padStart(2, '0')}] ${relUrl} -> "${slideItem.section}"`);
  }

  // 4. slide_config.js を再生成
  const newConfigJsContent = `/**
 * スライド構成設定ファイル (slide_config.js)
 * ※ scripts/sync.js により自動同期・更新されます
 */
export const slideDeckConfig = {
  deckTitle: ${JSON.stringify(deckTitle)},
  slides: ${JSON.stringify(updatedSlides, null, 2)}
};
`;
  fs.writeFileSync(configJsPath, newConfigJsContent, 'utf-8');
  console.log(`\n設定ファイルを更新しました: ${configJsPath}`);

  // 5. slide_config.css の --total-slides を更新
  if (fs.existsSync(configCssPath)) {
    let cssContent = fs.readFileSync(configCssPath, 'utf-8');
    const totalCount = updatedSlides.length;
    if (/--total-slides:\s*"[^"]*";/.test(cssContent)) {
      cssContent = cssContent.replace(/--total-slides:\s*"[^"]*";/, `--total-slides: "${totalCount}";`);
    } else {
      cssContent += `\n:root {\n  --total-slides: "${totalCount}";\n}\n`;
    }
    fs.writeFileSync(configCssPath, cssContent, 'utf-8');
    console.log(`テーマ変数を更新しました: ${configCssPath} (--total-slides: "${totalCount}")`);
  }

  console.log('同期が完了しました。\n');
}

// 直接実行された場合
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let values;
  try {
    const { parseArgs } = await import('node:util');
    const parsed = parseArgs({
      options: {
        dir: { type: 'string' },
        deck: { type: 'string', short: 'd' },
        help: { type: 'boolean', short: 'h' }
      },
      allowPositionals: false
    });
    values = parsed.values;
  } catch (err) {
    console.error(`エラー: ${err.message}\n`);
    console.log('使用方法:');
    console.log('  node scripts/sync.js --dir <スライドディレクトリパス>');
    console.log('  node scripts/sync.js --deck <スライドディレクトリパス>');
    process.exit(1);
  }

  if (values.help) {
    console.log('使用方法:');
    console.log('  node scripts/sync.js --dir <スライドディレクトリパス>');
    console.log('  node scripts/sync.js --deck <スライドディレクトリパス>');
    process.exit(0);
  }

  const targetPath = values.dir || values.deck;
  runSync(targetPath).catch(err => {
    console.error('同期中にエラーが発生しました:', err);
    process.exit(1);
  });
}
