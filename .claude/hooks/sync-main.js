// 노트북(로컬) 대화를 열 때 본판(main)의 최신 내용을 받는다. 클라우드는 새로 받아 오므로 건너뜀.
const { execFileSync } = require('child_process');
if (process.env.CLAUDE_CODE_REMOTE === 'true') process.exit(0);
const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 }).trim();
try { git('fetch', '-q', 'origin', 'main'); } catch {
  console.log('본판(main)을 받지 못했다(인터넷·로그인 확인). 대표님께 알릴 것.');
  process.exit(0);
}
const before = git('rev-parse', 'HEAD');
try { git('merge', '-q', '--ff-only', 'origin/main'); } catch {
  // 이 컴퓨터에만 있는 작업은 건드리지 않는다.
  console.log('본판(main)을 자동으로 합치지 못했다. `git show origin/main:CLAUDE.md`로 최신 규칙을 읽고 따를 것.');
  process.exit(0);
}
if (git('diff', '--name-only', before, 'HEAD', '--', 'CLAUDE.md', 'DESIGN.md', '.claude/skills')) {
  console.log('본판(main)에서 규칙이 바뀌었다. 답하기 전에 CLAUDE.md를 다시 읽을 것.');
}
