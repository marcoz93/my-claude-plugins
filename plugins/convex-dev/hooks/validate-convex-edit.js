#!/usr/bin/env node
/**
 * PostToolUse hook: Validates Convex code after Edit/Write
 * Matcher: Edit|Write
 * Fires when: Files in convex/ directory are modified
 */

const fs = require('fs');

// Read hook input from stdin
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  try {
    const data = JSON.parse(input);
    const filePath = data.tool_input?.file_path || '';

    // Only check convex/ files
    if (!filePath.includes('/convex/') || !filePath.endsWith('.ts')) {
      console.log(JSON.stringify({ result: 'pass' }));
      process.exit(0);
    }

    // Skip _generated files
    if (filePath.includes('/_generated/')) {
      console.log(JSON.stringify({ result: 'pass' }));
      process.exit(0);
    }

    // Read the file content
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch (e) {
      console.log(JSON.stringify({ result: 'pass' }));
      process.exit(0);
    }

    const issues = [];

    // Check for anti-patterns
    const checks = [
      {
        pattern: /\.filter\s*\(\s*\(q\)/g,
        message: 'Using .filter() - consider .withIndex() for better performance',
        severity: 'warn'
      },
      {
        pattern: /\.collect\s*\(\s*\)/g,
        notFollowedBy: /\.(take|paginate)\s*\(/,
        message: 'Unbounded .collect() - add .take(N) or use pagination',
        severity: 'warn'
      },
      {
        // Check for public functions without returns validator
        pattern: /export\s+const\s+\w+\s*=\s*(query|mutation)\s*\(\s*\{[^}]*args\s*:[^}]*(?!returns\s*:)/gs,
        message: 'Consider adding returns validator for type safety',
        severity: 'info'
      }
    ];

    for (const check of checks) {
      const matches = content.match(check.pattern);
      if (matches) {
        // If there's a "notFollowedBy" pattern, check if it's actually a problem
        if (check.notFollowedBy) {
          // Simple check - if .take or .paginate appears anywhere near .collect, it's probably fine
          if (check.notFollowedBy.test(content)) {
            continue;
          }
        }
        issues.push({ message: check.message, severity: check.severity });
      }
    }

    // Check for reserved word filenames
    const fileName = filePath.split('/').pop().replace('.ts', '');
    const reservedWords = ['import', 'export', 'class', 'function', 'const', 'let', 'var'];
    if (reservedWords.includes(fileName)) {
      issues.push({
        message: `File name "${fileName}.ts" is a reserved word - will cause import errors`,
        severity: 'error'
      });
    }

    if (issues.length > 0) {
      const hasErrors = issues.some(i => i.severity === 'error');
      const warnings = issues.filter(i => i.severity === 'warn' || i.severity === 'info');

      if (hasErrors) {
        console.log(JSON.stringify({
          result: 'block',
          message: `Convex validation failed:\n${issues.filter(i => i.severity === 'error').map(i => `  - ${i.message}`).join('\n')}`
        }));
      } else if (warnings.length > 0) {
        console.log(JSON.stringify({
          result: 'warn',
          message: `Convex code review:\n${warnings.map(i => `  - ${i.message}`).join('\n')}`
        }));
      } else {
        console.log(JSON.stringify({ result: 'pass' }));
      }
    } else {
      console.log(JSON.stringify({ result: 'pass' }));
    }
  } catch (e) {
    // Don't block on errors - just pass
    console.log(JSON.stringify({ result: 'pass' }));
  }
});
