/**
 * CSV-JSON 汎用変換エンジン
 * スキーマ定義に基づいてCSVとJSONを相互変換します
 *
 * 使用方法:
 *   node csv-json-engine.mjs to-csv --schema=sample
 *   node csv-json-engine.mjs to-json --schema=sample
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================
// CSV ユーティリティクラス
// ============================================

/**
 * CSV処理のユーティリティクラス
 */
export class CsvUtils {
  /**
   * CSV用に文字列をエスケープ
   */
  static escape(str) {
    if (str == null) return '""';
    const s = String(str);
    if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return `"${s}"`;
  }

  /**
   * CSV行をパース（ダブルクォート対応）
   */
  static parseLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    let i = 0;

    while (i < line.length) {
      const char = line[i];

      if (inQuotes) {
        if (char === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        current += char;
        i++;
      } else {
        if (char === '"') {
          inQuotes = true;
          i++;
          continue;
        }
        if (char === ',') {
          result.push(current);
          current = '';
          i++;
          continue;
        }
        current += char;
        i++;
      }
    }

    result.push(current);
    return result;
  }

  /**
   * CSVファイルを読み込み（BOM除去対応）
   */
  static readFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    if (content.charCodeAt(0) === 0xFEFF) {
      content = content.slice(1);
    }
    return content.split(/\r?\n/).filter(line => line.trim());
  }

  /**
   * CSVファイルに書き込み（BOM付きUTF-8）
   */
  static writeFile(filePath, rows) {
    const content = '\uFEFF' + rows.join('\n');
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

// ============================================
// メイン変換クラス
// ============================================

/**
 * CSV-JSON 変換エンジン
 */
export class CsvJsonConverter {
  /**
   * @param {object} schema - スキーマオブジェクト
   * @param {object} options - オプション
   * @param {string} options.basePath - スキーマのパス解決の基準ディレクトリ
   * @param {boolean} options.silent - ログ出力を抑制
   */
  constructor(schema, options = {}) {
    this.schema = schema;
    this.basePath = options.basePath || __dirname;
    this.silent = options.silent || false;
  }

  /**
   * スキーマファイルからインスタンスを作成
   */
  static fromSchemaFile(schemaName, options = {}) {
    const basePath = options.basePath || __dirname;
    const schemaPath = path.join(basePath, 'examples', 'schemas', `${schemaName}.json`);
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema not found: ${schemaPath}`);
    }
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
    return new CsvJsonConverter(schema, options);
  }

  /**
   * ログ出力
   */
  log(message) {
    if (!this.silent) {
      console.log(message);
    }
  }

  /**
   * ファイルパスを解決
   */
  resolvePaths(overrides = {}, direction = 'to-json') {
    let csvPath, jsonPath;

    if (direction === 'to-json') {
      csvPath = overrides.inputPath
        ? path.resolve(process.cwd(), overrides.inputPath)
        : path.join(this.basePath, this.schema.csvPath);
      jsonPath = overrides.outputPath
        ? path.resolve(process.cwd(), overrides.outputPath)
        : path.join(this.basePath, this.schema.jsonPath);
    } else {
      jsonPath = overrides.inputPath
        ? path.resolve(process.cwd(), overrides.inputPath)
        : path.join(this.basePath, this.schema.jsonPath);
      csvPath = overrides.outputPath
        ? path.resolve(process.cwd(), overrides.outputPath)
        : path.join(this.basePath, this.schema.csvPath);
    }

    return { csvPath, jsonPath };
  }

  /**
   * ネストしたJSONを再帰的に走査してCSV行を生成
   */
  *traverseJson(obj, keyValues = [], depth = 0) {
    const { keyColumns, valueColumns, keyOrder } = this.schema;

    if (depth >= keyColumns.length) {
      const values = valueColumns.map(col => obj[col] || '');
      yield [...keyValues, ...values];
      return;
    }

    const currentKeyColumn = keyColumns[depth];
    const order = keyOrder?.[currentKeyColumn];
    const keys = order || Object.keys(obj);

    for (const key of keys) {
      if (obj[key] !== undefined) {
        yield* this.traverseJson(obj[key], [...keyValues, key], depth + 1);
      }
    }
  }

  /**
   * keyOrderに従ってオブジェクトのキーを並び替え
   */
  orderKeys(obj, depth = 0) {
    const { keyColumns, keyOrder } = this.schema;

    if (depth >= keyColumns.length) {
      return obj;
    }

    const keyColumn = keyColumns[depth];
    const order = keyOrder?.[keyColumn];

    if (!order) {
      const result = {};
      for (const key of Object.keys(obj)) {
        result[key] = this.orderKeys(obj[key], depth + 1);
      }
      return result;
    }

    const result = {};
    for (const key of order) {
      if (obj[key] !== undefined) {
        result[key] = this.orderKeys(obj[key], depth + 1);
      }
    }
    return result;
  }

  /**
   * JSON → CSV 変換
   * @param {object} overrides - パス上書き { inputPath, outputPath }
   * @returns {number} 変換件数
   */
  toCsv(overrides = {}) {
    const { csvPath, jsonPath } = this.resolvePaths(overrides, 'to-csv');

    this.log('JSON → CSV conversion started...');
    this.log(`Input: ${jsonPath}`);
    this.log(`Output: ${csvPath}`);

    const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    const header = [...this.schema.keyColumns, ...this.schema.valueColumns];
    const rows = [header.join(',')];
    let count = 0;

    for (const rowValues of this.traverseJson(jsonData)) {
      const row = rowValues.map(v => CsvUtils.escape(v)).join(',');
      rows.push(row);
      count++;
    }

    CsvUtils.writeFile(csvPath, rows);

    this.log(`\nCompleted: ${count} records converted`);
    this.log(`Output file: ${csvPath}`);

    return count;
  }

  /**
   * CSV → JSON 変換
   * @param {object} overrides - パス上書き { inputPath, outputPath }
   * @returns {number} 変換件数
   */
  toJson(overrides = {}) {
    const { csvPath, jsonPath } = this.resolvePaths(overrides, 'to-json');

    this.log('CSV → JSON conversion started...');
    this.log(`Input: ${csvPath}`);
    this.log(`Output: ${jsonPath}`);

    if (!fs.existsSync(csvPath)) {
      throw new Error(`CSV file not found: ${csvPath}\nPlease run toCsv first`);
    }

    const lines = CsvUtils.readFile(csvPath);
    const { keyColumns, valueColumns } = this.schema;
    const expectedHeader = [...keyColumns, ...valueColumns];
    const actualHeader = CsvUtils.parseLine(lines[0]);

    for (let i = 0; i < expectedHeader.length; i++) {
      if (actualHeader[i] !== expectedHeader[i]) {
        throw new Error(
          `Invalid CSV header\nExpected: ${expectedHeader.join(',')}\nActual: ${lines[0]}`
        );
      }
    }

    const data = {};
    let count = 0;

    for (let i = 1; i < lines.length; i++) {
      const fields = CsvUtils.parseLine(lines[i]);
      if (fields.length < expectedHeader.length) {
        console.warn(`Warning: Row ${i + 1} has insufficient fields`);
        continue;
      }

      const keyValues = keyColumns.map((_, idx) => fields[idx]);
      const valueObj = {};
      valueColumns.forEach((col, idx) => {
        valueObj[col] = fields[keyColumns.length + idx];
      });

      let current = data;
      for (let k = 0; k < keyValues.length - 1; k++) {
        const key = keyValues[k];
        if (!current[key]) {
          current[key] = {};
        }
        current = current[key];
      }
      current[keyValues[keyValues.length - 1]] = valueObj;

      count++;
    }

    const orderedData = this.orderKeys(data);
    fs.writeFileSync(jsonPath, JSON.stringify(orderedData, null, 2), 'utf-8');

    this.log(`\nCompleted: ${count} records converted`);
    this.log(`Output file: ${jsonPath}`);

    return count;
  }

  /**
   * JSONデータを直接CSVテキストに変換（ファイル不使用）
   */
  jsonDataToCsvText(jsonData) {
    const header = [...this.schema.keyColumns, ...this.schema.valueColumns];
    const rows = [header.join(',')];

    for (const rowValues of this.traverseJson(jsonData)) {
      const row = rowValues.map(v => CsvUtils.escape(v)).join(',');
      rows.push(row);
    }

    return rows.join('\n');
  }

  /**
   * CSVテキストを直接JSONデータに変換（ファイル不使用）
   */
  csvTextToJsonData(csvText) {
    let content = csvText;
    if (content.charCodeAt(0) === 0xFEFF) {
      content = content.slice(1);
    }
    const lines = content.split(/\r?\n/).filter(line => line.trim());

    const { keyColumns, valueColumns } = this.schema;
    const data = {};

    for (let i = 1; i < lines.length; i++) {
      const fields = CsvUtils.parseLine(lines[i]);
      const keyValues = keyColumns.map((_, idx) => fields[idx]);
      const valueObj = {};
      valueColumns.forEach((col, idx) => {
        valueObj[col] = fields[keyColumns.length + idx];
      });

      let current = data;
      for (let k = 0; k < keyValues.length - 1; k++) {
        const key = keyValues[k];
        if (!current[key]) {
          current[key] = {};
        }
        current = current[key];
      }
      current[keyValues[keyValues.length - 1]] = valueObj;
    }

    return this.orderKeys(data);
  }
}

// ============================================
// 後方互換性のためのエクスポート
// ============================================

export function loadSchema(schemaName) {
  const schemaPath = path.join(__dirname, 'examples', 'schemas', `${schemaName}.json`);
  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Schema not found: ${schemaPath}`);
  }
  return JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
}

export function jsonToCsv(schema, overrides = {}) {
  const converter = new CsvJsonConverter(schema);
  return converter.toCsv(overrides);
}

export function csvToJson(schema, overrides = {}) {
  const converter = new CsvJsonConverter(schema);
  return converter.toJson(overrides);
}

// ============================================
// CLI エントリーポイント
// ============================================

function printUsage() {
  console.log(`
Usage:
  node csv-json-engine.mjs <command> --schema=<schemaName> [options]

Commands:
  to-csv    JSON → CSV conversion
  to-json   CSV → JSON conversion

Options:
  --schema=<name>    Schema name (required, examples/schemas/<name>.json)
  --input=<path>     Input file path (overrides schema value)
  --output=<path>    Output file path (overrides schema value)

Examples:
  # Use default paths from schema
  node csv-json-engine.mjs to-csv --schema=sample
  node csv-json-engine.mjs to-json --schema=sample

  # Specify input/output files
  node csv-json-engine.mjs to-json --schema=sample --input=./data.csv --output=./result.json
`);
}

function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    printUsage();
    process.exit(1);
  }

  const command = args[0];
  const schemaArg = args.find(a => a.startsWith('--schema='));
  const inputArg = args.find(a => a.startsWith('--input='));
  const outputArg = args.find(a => a.startsWith('--output='));

  if (!schemaArg) {
    console.error('Error: --schema option is required');
    printUsage();
    process.exit(1);
  }

  const schemaName = schemaArg.replace('--schema=', '');
  const overrides = {
    inputPath: inputArg ? inputArg.replace('--input=', '') : null,
    outputPath: outputArg ? outputArg.replace('--output=', '') : null,
  };

  try {
    const converter = CsvJsonConverter.fromSchemaFile(schemaName);

    switch (command) {
      case 'to-csv':
        converter.toCsv(overrides);
        break;
      case 'to-json':
        converter.toJson(overrides);
        break;
      default:
        console.error(`Error: Unknown command "${command}"`);
        printUsage();
        process.exit(1);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

// CLIとして実行された場合
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
