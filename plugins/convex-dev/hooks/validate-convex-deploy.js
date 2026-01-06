#!/usr/bin/env node
/**
 * PreToolUse hook: Validates before Convex deploy
 * Matcher: Bash
 * Fires when: Command contains "convex deploy" or "convex dev --once"
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  try {
    const data = JSON.parse(input);
    const command = data.tool_input?.command || '';

    // Only check deploy commands
    if (!command.includes('convex deploy') && !command.includes('convex dev --once')) {
      console.log(JSON.stringify({ result: 'pass' }));
      process.exit(0);
    }

    // Find convex directory
    const cwd = process.cwd();
    const convexDir = path.join(cwd, 'convex');

    if (!fs.existsSync(convexDir)) {
      console.log(JSON.stringify({ result: 'pass' }));
      process.exit(0);
    }

    const issues = [];

    // Check 1: TypeScript compilation
    try {
      execSync('npx tsc --noEmit', { cwd, stdio: 'pipe', timeout: 30000 });
    } catch (e) {
      issues.push({
        severity: 'error',
        message: 'TypeScript errors found. Run `npx tsc --noEmit` to see details.'
      });
    }

    // Check 2: _generated directory exists
    const generatedDir = path.join(convexDir, '_generated');
    if (!fs.existsSync(generatedDir)) {
      issues.push({
        severity: 'warn',
        message: 'convex/_generated/ not found. Run `npx convex dev` first to generate types.'
      });
    }

    // Check 3: schema.ts exists
    const schemaFile = path.join(convexDir, 'schema.ts');
    if (!fs.existsSync(schemaFile)) {
      issues.push({
        severity: 'warn',
        message: 'convex/schema.ts not found. Consider adding a schema for type safety.'
      });
    }

    // Check 4: Look for reserved word filenames
    try {
      const files = fs.readdirSync(convexDir);
      const reservedWords = ['import', 'export', 'class', 'function', 'const', 'let', 'var'];
      for (const file of files) {
        const baseName = file.replace(/\.(ts|js)$/, '');
        if (reservedWords.includes(baseName)) {
          issues.push({
            severity: 'error',
            message: `File "convex/${file}" uses reserved word - will cause import errors`
          });
        }
      }
    } catch (e) {
      // Ignore directory read errors
    }

    // Determine result
    const hasErrors = issues.some(i => i.severity === 'error');
    const hasWarnings = issues.some(i => i.severity === 'warn');

    if (hasErrors) {
      console.log(JSON.stringify({
        result: 'block',
        message: `Pre-deploy validation failed:\n${issues.filter(i => i.severity === 'error').map(i => `  - ${i.message}`).join('\n')}`
      }));
    } else if (hasWarnings) {
      console.log(JSON.stringify({
        result: 'warn',
        message: `Pre-deploy warnings:\n${issues.filter(i => i.severity === 'warn').map(i => `  - ${i.message}`).join('\n')}`
      }));
    } else {
      console.log(JSON.stringify({
        result: 'pass',
        message: 'Pre-deploy checks passed'
      }));
    }
  } catch (e) {
    // Don't block on errors
    console.log(JSON.stringify({ result: 'pass' }));
  }
});
