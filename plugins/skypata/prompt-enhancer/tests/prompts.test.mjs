import test from 'node:test';
import assert from 'node:assert/strict';

import { buildMcodeArgs, buildModelList, parseConfig, renderUserPrompt, resolveModelChoice, spawnTarget } from '../miniapp/node/server.mjs';

const TEMPLATE = 'USER REQUEST:\n{input}\nEND';
const TICK = String.fromCharCode(96);

test('user input is inserted verbatim', () => {
  const input = 'cost $5 & $1 $& $\' $$ ' + TICK + ' tail';
  assert.equal(renderUserPrompt(TEMPLATE, input), 'USER REQUEST:\n' + input + '\nEND');
});

test('replacement patterns in user input are not interpreted', () => {
  for (const pattern of ['$&', '$1', "$'", '$$', TICK]) {
    assert.ok(renderUserPrompt(TEMPLATE, pattern).includes(pattern), pattern);
  }
});

test('--permission off is not passed by default', () => {
  const args = buildMcodeArgs({
    modelId: 'minimax/MiniMax-M3.1-Flash',
    effort: '',
    unrestricted: false,
    systemPromptPath: '/tmp/system.md',
    workDir: '/tmp/work',
    outFile: '/tmp/out.txt',
  });
  assert.equal(args.includes('--permission'), false);
});

test('--permission off is passed only when explicitly requested', () => {
  const args = buildMcodeArgs({
    modelId: 'minimax/MiniMax-M3.1-Flash',
    effort: '',
    unrestricted: true,
    systemPromptPath: '/tmp/system.md',
    workDir: '/tmp/work',
    outFile: '/tmp/out.txt',
  });
  const at = args.indexOf('--permission');
  assert.deepEqual(args.slice(at, at + 2), ['--permission', 'off']);
});

test('the run is capped at two assistant steps', () => {
  const args = buildMcodeArgs({
    modelId: 'minimax/MiniMax-M3.1-Flash',
    effort: '',
    unrestricted: false,
    systemPromptPath: '/tmp/system.md',
    workDir: '/tmp/work',
    outFile: '/tmp/out.txt',
  });
  const at = args.indexOf('--max-steps');
  assert.deepEqual(args.slice(at, at + 2), ['--max-steps', '2']);
});

test('effort is only sent for a concrete level', () => {
  const base = {
    modelId: 'minimax/MiniMax-M3.1-Flash',
    unrestricted: false,
    systemPromptPath: '/tmp/system.md',
    workDir: '/tmp/work',
    outFile: '/tmp/out.txt',
  };
  assert.equal(buildMcodeArgs({ ...base, effort: 'default' }).includes('--effort'), false);
  const args = buildMcodeArgs({ ...base, effort: 'high' });
  const at = args.indexOf('--effort');
  assert.deepEqual(args.slice(at, at + 2), ['--effort', 'high']);
});

const CONFIG_FIXTURE = [
  'provider:',
  '  minimax:',
  '    models:',
  '      MiniMax-M3:',
  '        name: M3',
  '        thinking:',
  '          effortOptions:',
  '            - high',
  '            - max',
  'custom_provider:',
  '  ai:',
  '    models:',
  '      deepseek-flash:',
  '        name: deepseek-flash',
  '        thinking:',
  '          effortOptions:',
  '            - low',
  '            - high',
  '            - max',
].join('\n');

test('custom_provider models and their reasoning levels are parsed', () => {
  const parsed = parseConfig(CONFIG_FIXTURE);
  const custom = parsed.providers.get('ai');
  assert.deepEqual(custom.models, ['deepseek-flash']);
  assert.deepEqual(custom.info.get('deepseek-flash').efforts, ['low', 'high', 'max']);
  const list = buildModelList({ ...parsed, defaultModel: 'custom_provider:ai/deepseek-flash' });
  const ids = list.map((item) => item.id);
  assert.deepEqual(ids, ['minimax/MiniMax-M3', 'custom_provider:ai/deepseek-flash']);
  assert.deepEqual(list[1].efforts, ['low', 'high', 'max']);
});

test('a listed model wins over the fallback', () => {
  const available = [{ id: 'minimax/MiniMax-M3' }, { id: 'minimax/MiniMax-M3.1-Flash' }];
  assert.equal(resolveModelChoice(available, 'minimax/MiniMax-M3.1-Flash', 'minimax/MiniMax-M3'), 'minimax/MiniMax-M3.1-Flash');
});

test('a custom model id is passed through untouched', () => {
  const available = [{ id: 'minimax/MiniMax-M3' }];
  assert.equal(resolveModelChoice(available, 'openai/gpt-5', 'minimax/MiniMax-M3'), 'openai/gpt-5');
});

test('an empty request falls back to the default model', () => {
  assert.equal(resolveModelChoice([], '', 'minimax/MiniMax-M3'), 'minimax/MiniMax-M3');
  assert.equal(resolveModelChoice([], '   '.trim(), ''), '');
});

test('windows .cmd shim is launched through cmd with quoted arguments', () => {
  const [file, args, opts] = spawnTarget('C:\\Users\\a b\\.minimax-code\\mcode.cmd', ['exec', '--cwd', 'C:\\work dir'], 'win32');
  assert.equal(opts.windowsVerbatimArguments, true);
  assert.match(file, /cmd(\.exe)?$/i);
  const line = args[args.length - 1];
  assert.ok(line.includes('"C:\\work dir"'));
  assert.ok(line.startsWith('""') && line.endsWith('"'));
});

test('non-windows keeps the executable and argv untouched', () => {
  const [file, args, opts] = spawnTarget('mcode', ['--version'], 'darwin');
  assert.equal(file, 'mcode');
  assert.deepEqual(args, ['--version']);
  assert.deepEqual(opts, {});
});
