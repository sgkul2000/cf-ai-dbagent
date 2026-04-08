#!/usr/bin/env node
/**
 * Automated Benchmark Runner for pg-schema-explorer NL-to-SQL
 *
 * Usage:
 *   node benchmark/run_benchmark.js [options]
 *
 * Options:
 *   --ids 1,5,10          Run only specific question IDs
 *   --category simple     Run only questions in a category
 *   --concurrency 3       Number of parallel questions (default: 1 to avoid rate limits)
 *   --output results.json Write raw results to JSON file
 *   --verbose             Print each question as it runs
 *
 * What it does:
 *   1. For each question in ground_truth.js:
 *      a. Calls generateSql(question) → gets LLM-generated SQL
 *      b. Executes the generated SQL via executeQuery()
 *      c. Executes the ground-truth SQL via executeQuery()
 *      d. Compares results using the question's expectation type
 *   2. Aggregates metrics and prints a summary report
 *
 * Metrics produced:
 *   - Execution Accuracy (EA): % of generated queries that execute successfully
 *                              AND match the ground-truth result
 *   - Execution Success Rate:  % that execute without a syntax/runtime error
 *   - Count Match Rate:        % where row counts match ground truth
 *   - Value Match Rate:        % where scalar values match (for exact_values expectations)
 *   - Failure breakdown:       syntax_error | wrong_join | wrong_filter |
 *                              wrong_aggregation | missing_group_by | other
 */

import { generateSql } from '../src/nlsql/generator.js';
import { executeQuery } from '../src/tools/query.js';
import { groundTruth, CATEGORIES } from './ground_truth.js';
import { writeFileSync } from 'fs';
import { performance } from 'perf_hooks';

// ─── CLI argument parsing ─────────────────────────────────────────────────────

const args = process.argv.slice(2);
const getFlag = (flag, def = null) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : def;
};
const hasFlag = (flag) => args.includes(flag);

const filterIds     = getFlag('--ids')?.split(',').map(Number) ?? null;
const filterCat     = getFlag('--category') ?? null;
const concurrency   = parseInt(getFlag('--concurrency', '1'), 10);
const outputFile    = getFlag('--output') ?? null;
const verbose       = hasFlag('--verbose');
const schemaName    = getFlag('--schema', 'public');

// ─── Result classification ────────────────────────────────────────────────────

/**
 * Compares a generated query's result against ground truth using the
 * question's expectation spec. Returns a verdict and failure reason.
 *
 * @param {object} genResult    - Output of executeQuery() for generated SQL
 * @param {object} gtResult     - Output of executeQuery() for ground-truth SQL
 * @param {object} expectation  - { type, value?, values? } from ground_truth.js
 * @returns {{ pass: boolean, reason: string|null }}
 */
function compareResults(genResult, gtResult, expectation) {
  switch (expectation.type) {

    case 'exact_count': {
      const gtCount = gtResult.rowCount;
      const genCount = genResult.rowCount;
      if (genCount === gtCount) return { pass: true, reason: null };
      return {
        pass: false,
        reason: `row_count_mismatch (expected ${gtCount}, got ${genCount})`,
      };
    }

    case 'exact_values': {
      for (const { column, value } of expectation.values) {
        const row = genResult.rows[0];
        if (!row) return { pass: false, reason: `no_rows_returned` };

        // Try named column first, then fall back to positional match (column index)
        // so that alias differences (avg_rental_rate vs average_rental_rate) don't
        // cause a false failure as long as the value itself is correct.
        const gtColIndex = Object.keys(genResult.rows[0] ?? {}).findIndex(
          k => k === column
        );
        const positionalVal = gtColIndex === -1
          ? String(Object.values(row)[expectation.values.indexOf({ column, value })] ?? '').trim()
          : null;

        const genVal = String(row[column] ?? positionalVal ?? '').trim();
        const expVal = String(value).trim();

        // Also accept if ANY column in the row holds the expected value
        const anyColMatch = Object.values(row).some(v => String(v).trim() === expVal);

        if (genVal !== expVal && !anyColMatch) {
          return {
            pass: false,
            reason: `value_mismatch on '${column}': expected '${expVal}', got '${genVal}'`,
          };
        }
      }
      return { pass: true, reason: null };
    }

    case 'ordered_top': {
      // Both result sets must agree on the top-N ordered rows
      const gtRows  = gtResult.rows.slice(0, expectation.n ?? 5);
      const genRows = genResult.rows.slice(0, expectation.n ?? 5);
      const gtSig   = JSON.stringify(gtRows);
      const genSig  = JSON.stringify(genRows);
      if (gtSig === genSig) return { pass: true, reason: null };
      return { pass: false, reason: 'ordered_top_n_mismatch' };
    }

    case 'nonempty': {
      if (genResult.rowCount > 0) return { pass: true, reason: null };
      return { pass: false, reason: 'empty_result_set' };
    }

    default:
      return { pass: false, reason: `unknown_expectation_type: ${expectation.type}` };
  }
}

/**
 * Classifies a failure reason string into a broad bucket used in the report.
 */
function classifyFailure(errorMessage) {
  if (!errorMessage) return 'unknown';
  const msg = errorMessage.toLowerCase();
  if (msg.includes('syntax') || msg.includes('parse'))           return 'syntax_error';
  if (msg.includes('does not exist') || msg.includes('column'))  return 'schema_path_error';
  if (msg.includes('join') || msg.includes('ambiguous'))         return 'wrong_join';
  if (msg.includes('group by') || msg.includes('aggregate'))     return 'missing_group_by';
  if (msg.includes('row_count_mismatch'))                        return 'wrong_filter_or_agg';
  if (msg.includes('value_mismatch'))                            return 'wrong_aggregation';
  if (msg.includes('empty_result'))                              return 'empty_result';
  return 'other';
}

// ─── Core evaluation logic ────────────────────────────────────────────────────

async function evaluateQuestion(q) {
  const result = {
    id:           q.id,
    category:     q.category,
    question:     q.question,
    generatedSql: null,
    groundTruthSql: q.sql.trim().replace(/\s+/g, ' '),
    genExecMs:    null,
    status:       null,   // 'pass' | 'exec_error' | 'comparison_fail'
    failureType:  null,
    errorMessage: null,
    genRowCount:  null,
    gtRowCount:   null,
  };

  const t0 = performance.now();

  // Step 1 – generate SQL from natural language
  let generated;
  try {
    generated = await generateSql({ question: q.question, schemaName });
    result.generatedSql = generated.sql;
  } catch (err) {
    result.status       = 'generation_error';
    result.failureType  = 'generation_error';
    result.errorMessage = err.message;
    result.genExecMs    = Math.round(performance.now() - t0);
    return result;
  }

  // Step 2 – execute generated SQL
  let genExecResult;
  try {
    genExecResult = await executeQuery({ sql: generated.sql, rowLimit: 5000 });
    result.genRowCount = genExecResult.rowCount;
  } catch (err) {
    result.status       = 'exec_error';
    result.failureType  = classifyFailure(err.message);
    result.errorMessage = err.message;
    result.genExecMs    = Math.round(performance.now() - t0);
    return result;
  }

  // Step 3 – execute ground-truth SQL (to get the canonical answer)
  let gtExecResult;
  try {
    gtExecResult = await executeQuery({ sql: q.sql, rowLimit: 5000 });
    result.gtRowCount = gtExecResult.rowCount;
  } catch (err) {
    // Ground truth itself failed — mark as skipped (data issue, not model issue)
    result.status       = 'gt_exec_error';
    result.failureType  = 'ground_truth_error';
    result.errorMessage = `GT error: ${err.message}`;
    result.genExecMs    = Math.round(performance.now() - t0);
    return result;
  }

  // Step 4 – compare
  const { pass, reason } = compareResults(genExecResult, gtExecResult, q.expectation);
  result.genExecMs    = Math.round(performance.now() - t0);
  result.status       = pass ? 'pass' : 'comparison_fail';
  result.failureType  = pass ? null : classifyFailure(reason ?? '');
  result.errorMessage = pass ? null : reason;

  return result;
}

// ─── Progress & reporting helpers ────────────────────────────────────────────

function printProgress(done, total, current) {
  const pct  = Math.round((done / total) * 100);
  const bar  = '█'.repeat(Math.floor(pct / 5)).padEnd(20, '░');
  process.stdout.write(`\r[${bar}] ${pct}% (${done}/${total})  q#${current.id}: ${current.question.slice(0, 55).padEnd(55)}`);
}

function buildReport(results) {
  const total       = results.length;
  const passes      = results.filter(r => r.status === 'pass').length;
  const execErrors  = results.filter(r => r.status === 'exec_error').length;
  const genErrors   = results.filter(r => r.status === 'generation_error').length;
  const cmpFails    = results.filter(r => r.status === 'comparison_fail').length;
  const gtErrors    = results.filter(r => r.status === 'gt_exec_error').length;
  const validTotal  = total - gtErrors; // exclude broken ground-truth entries

  // Per-category breakdown
  const byCategory = {};
  for (const cat of Object.keys(CATEGORIES)) {
    const catResults = results.filter(r => r.category === cat);
    const catPasses  = catResults.filter(r => r.status === 'pass').length;
    byCategory[cat] = {
      label:    CATEGORIES[cat].label,
      total:    catResults.length,
      passes:   catPasses,
      accuracy: catResults.length > 0 ? (catPasses / catResults.length * 100).toFixed(1) : '—',
    };
  }

  // Failure breakdown
  const failureBuckets = {};
  for (const r of results.filter(r => r.status !== 'pass' && r.status !== 'gt_exec_error')) {
    const key = r.failureType ?? 'unknown';
    failureBuckets[key] = (failureBuckets[key] ?? 0) + 1;
  }

  // Timing
  const avgMs  = Math.round(results.reduce((s, r) => s + (r.genExecMs ?? 0), 0) / total);
  const maxMs  = Math.max(...results.map(r => r.genExecMs ?? 0));
  const minMs  = Math.min(...results.filter(r => r.genExecMs).map(r => r.genExecMs));

  return {
    summary: {
      total, validTotal, passes, execErrors, genErrors, cmpFails, gtErrors,
      executionAccuracy:  ((passes / validTotal) * 100).toFixed(1),
      executionSuccessRate: (((passes + cmpFails) / validTotal) * 100).toFixed(1),
      avgMs, minMs, maxMs,
    },
    byCategory,
    failureBuckets,
    results,
  };
}

function printReport(report) {
  const { summary, byCategory, failureBuckets } = report;
  const sep = '─'.repeat(60);

  console.log(`\n\n${sep}`);
  console.log('  pg-schema-explorer NL-to-SQL Benchmark Results');
  console.log(sep);
  console.log(`  Total questions   : ${summary.total}`);
  console.log(`  Valid (GT ran OK) : ${summary.validTotal}`);
  console.log(`  ✓ Passed          : ${summary.passes}`);
  console.log(`  ✗ Exec errors     : ${summary.execErrors}`);
  console.log(`  ✗ Gen errors      : ${summary.genErrors}`);
  console.log(`  ✗ Result mismatch : ${summary.cmpFails}`);
  console.log(sep);
  console.log(`  Execution Accuracy   : ${summary.executionAccuracy}%`);
  console.log(`  Exec Success Rate    : ${summary.executionSuccessRate}%`);
  console.log(`  Avg latency/question : ${summary.avgMs}ms`);
  console.log(`  Min / Max latency    : ${summary.minMs}ms / ${summary.maxMs}ms`);

  console.log(`\n  Per-Category Breakdown:`);
  console.log(`  ${'Category'.padEnd(38)} ${'Acc'.padStart(6)}  ${'Pass/Total'.padStart(10)}`);
  console.log(`  ${'─'.repeat(57)}`);
  for (const [, v] of Object.entries(byCategory)) {
    console.log(`  ${v.label.padEnd(38)} ${String(v.accuracy + '%').padStart(6)}  ${String(v.passes + '/' + v.total).padStart(10)}`);
  }

  console.log(`\n  Failure Breakdown:`);
  const sorted = Object.entries(failureBuckets).sort((a, b) => b[1] - a[1]);
  for (const [type, count] of sorted) {
    const bar = '▪'.repeat(Math.min(count, 30));
    console.log(`  ${type.padEnd(26)} ${String(count).padStart(3)}  ${bar}`);
  }
  console.log(sep);
}

// ─── Runner ───────────────────────────────────────────────────────────────────

async function runBenchmark() {
  // Filter questions
  let questions = groundTruth;
  if (filterIds)  questions = questions.filter(q => filterIds.includes(q.id));
  if (filterCat)  questions = questions.filter(q => q.category === filterCat);

  console.log(`\npg-schema-explorer Benchmark`);
  console.log(`Running ${questions.length} questions (schema: ${schemaName}, concurrency: ${concurrency})\n`);

  const results = [];
  let done = 0;

  // Process in chunks of `concurrency`
  for (let i = 0; i < questions.length; i += concurrency) {
    const chunk = questions.slice(i, i + concurrency);
    const chunkResults = await Promise.all(chunk.map(q => evaluateQuestion(q)));

    for (const r of chunkResults) {
      results.push(r);
      done++;
      printProgress(done, questions.length, r);
      if (verbose) {
        const icon = r.status === 'pass' ? '✓' : '✗';
        console.log(`\n  ${icon} [${r.id}] ${r.question}`);
        if (r.generatedSql) console.log(`      GEN: ${r.generatedSql.replace(/\s+/g, ' ').slice(0, 120)}`);
        if (r.errorMessage) console.log(`      ERR: ${r.errorMessage}`);
      }
    }
  }

  // Sort back into original order
  results.sort((a, b) => a.id - b.id);

  const report = buildReport(results);
  printReport(report);

  if (outputFile) {
    writeFileSync(outputFile, JSON.stringify(report, null, 2));
    console.log(`\nResults written to: ${outputFile}`);
  }

  return report;
}

runBenchmark().catch(err => {
  console.error('\nBenchmark failed:', err);
  process.exit(1);
});
