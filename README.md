# CSV-JSON Engine

A schema-driven bidirectional converter between CSV and JSON formats.

## Features

- **Data-driven design**: Define conversion logic declaratively in JSON schemas
- **Bidirectional conversion**: JSON → CSV and CSV → JSON
- **Excel compatible**: Outputs BOM-prefixed UTF-8 for direct Excel editing
- **Flexible nesting**: Supports arbitrary depth of nested JSON structures
- **Key ordering**: Control output order with optional `keyOrder` property

## Installation

```bash
git clone https://github.com/your-username/csv-json-engine.git
cd csv-json-engine
```

No dependencies required - uses only Node.js built-in modules.

## Quick Start

```bash
# JSON → CSV conversion
npm run example:to-csv

# CSV → JSON conversion
npm run example:to-json
```

## CLI Usage

```bash
node csv-json-engine.mjs <command> --schema=<schemaName> [options]
```

### Commands

| Command | Description |
|---------|-------------|
| `to-csv` | JSON → CSV conversion |
| `to-json` | CSV → JSON conversion |

### Options

| Option | Required | Description |
|--------|:--------:|-------------|
| `--schema=<name>` | Yes | Schema name (`examples/schemas/<name>.json`) |
| `--input=<path>` | No | Input file path (overrides schema value) |
| `--output=<path>` | No | Output file path (overrides schema value) |

### Examples

```bash
# Use default paths from schema
node csv-json-engine.mjs to-csv --schema=sample
node csv-json-engine.mjs to-json --schema=sample

# Specify custom input/output files
node csv-json-engine.mjs to-json --schema=sample --input=./custom.csv --output=./result.json
```

## Schema File Specification

Schema files are placed in the `examples/schemas/` directory.

### Basic Structure

```json
{
  "name": "schemaName",
  "csvPath": "path/to/file.csv",
  "jsonPath": "path/to/file.json",
  "keyColumns": ["key1", "key2"],
  "valueColumns": ["value1", "value2"]
}
```

### Properties

| Property | Required | Type | Description |
|----------|:--------:|------|-------------|
| `name` | Yes | string | Schema identifier |
| `csvPath` | Yes | string | Path to CSV file (relative to engine directory) |
| `jsonPath` | Yes | string | Path to JSON file (relative to engine directory) |
| `keyColumns` | Yes | string[] | Column names that form nested keys (array order = nesting depth) |
| `valueColumns` | Yes | string[] | Column names for value object properties |
| `keyOrder` | No | object | Output order for each key column (defaults to data order) |

### Minimal Example

```json
{
  "name": "sample",
  "csvPath": "examples/data/sample.csv",
  "jsonPath": "examples/data/sample.json",
  "keyColumns": ["category", "id"],
  "valueColumns": ["title", "description"]
}
```

### With Key Ordering

```json
{
  "name": "sample",
  "csvPath": "examples/data/sample.csv",
  "jsonPath": "examples/data/sample.json",
  "keyColumns": ["category", "id"],
  "valueColumns": ["title", "description"],
  "keyOrder": {
    "category": ["fruits", "vegetables"],
    "id": ["apple", "banana", "orange", "carrot", "broccoli"]
  }
}
```

## How Conversion Works

### JSON ↔ CSV Structure Mapping

The following JSON and CSV are interconvertible:

**JSON:**
```json
{
  "fruits": {
    "apple": {
      "title": "Apple",
      "description": "A red or green fruit"
    },
    "banana": {
      "title": "Banana",
      "description": "A yellow curved fruit"
    }
  },
  "vegetables": {
    "carrot": {
      "title": "Carrot",
      "description": "An orange root vegetable"
    }
  }
}
```

**CSV:**
```csv
category,id,title,description
"fruits","apple","Apple","A red or green fruit"
"fruits","banana","Banana","A yellow curved fruit"
"vegetables","carrot","Carrot","An orange root vegetable"
```

### Nesting Depth

The `keyColumns` array length determines nesting depth:

- `keyColumns: ["a"]` → 1 level: `{ a1: {...}, a2: {...} }`
- `keyColumns: ["a", "b"]` → 2 levels: `{ a1: { b1: {...}, b2: {...} } }`
- `keyColumns: ["a", "b", "c"]` → 3 levels: `{ a1: { b1: { c1: {...} } } }`

## Programmatic Usage

### Class-based API

```javascript
import { CsvJsonConverter, CsvUtils } from './csv-json-engine.mjs';

// Create from schema file
const converter = CsvJsonConverter.fromSchemaFile('sample');

// File-based conversion
converter.toCsv();   // JSON → CSV
converter.toJson();  // CSV → JSON

// In-memory conversion (no file I/O)
const csvText = converter.jsonDataToCsvText(jsonData);
const jsonData = converter.csvTextToJsonData(csvText);
```

### Constructor Options

```javascript
const converter = new CsvJsonConverter(schema, {
  basePath: '/custom/path',  // Base directory for path resolution
  silent: true               // Suppress log output
});
```

### Utility Class

```javascript
import { CsvUtils } from './csv-json-engine.mjs';

// Escape string for CSV
CsvUtils.escape('value, with "quotes"');  // → "value, with ""quotes"""

// Parse CSV line
CsvUtils.parseLine('"a","b,c","d""e"');   // → ['a', 'b,c', 'd"e']

// File operations (BOM-aware)
const lines = CsvUtils.readFile('file.csv');
CsvUtils.writeFile('output.csv', ['header', 'row1', 'row2']);
```

### Legacy Function API

For backward compatibility:

```javascript
import { loadSchema, jsonToCsv, csvToJson } from './csv-json-engine.mjs';

const schema = loadSchema('sample');
jsonToCsv(schema);  // JSON → CSV
csvToJson(schema);  // CSV → JSON
```

## Adding a New Schema

1. Create a new JSON file in `examples/schemas/`

```json
{
  "name": "mySchema",
  "csvPath": "examples/data/mydata.csv",
  "jsonPath": "examples/data/mydata.json",
  "keyColumns": ["key1", "key2"],
  "valueColumns": ["value1", "value2"]
}
```

2. Run via CLI

```bash
node csv-json-engine.mjs to-csv --schema=mySchema
```

3. (Optional) Add npm script

```json
{
  "scripts": {
    "mydata:to-csv": "node csv-json-engine.mjs to-csv --schema=mySchema",
    "mydata:to-json": "node csv-json-engine.mjs to-json --schema=mySchema"
  }
}
```

## File Structure

```
csv-json-engine/
├── csv-json-engine.mjs    # Main conversion engine
├── package.json           # Package metadata
├── LICENSE                # MIT License
├── README.md              # This document
└── examples/
    ├── schemas/
    │   └── sample.json    # Sample schema definition
    └── data/
        ├── sample.json    # Sample JSON data
        └── sample.csv     # Sample CSV data (generated)
```

## Notes

- CSV files are output with BOM-prefixed UTF-8, making them directly editable in Excel
- All CSV fields are enclosed in double quotes
- Double quotes within fields are escaped as `""`
- Without `keyOrder`, JSON key order follows data appearance order

## License

MIT
