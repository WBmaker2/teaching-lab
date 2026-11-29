import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

// pdfjs-dist가 PDF의 CJK 글꼴·기본 글꼴을 그릴 때 쓰는 보조 파일을 public으로 복사한다.
// 생성물은 저장소에 커밋하지 않고 npm install 때마다 새로 만든다.
const root = process.cwd();
const sourceRoot = path.join(root, 'node_modules', 'pdfjs-dist');
const targetRoot = path.join(root, 'public', 'pdfjs');

for (const name of ['cmaps', 'standard_fonts']) {
  const source = path.join(sourceRoot, name);
  if (!existsSync(source)) continue;
  const target = path.join(targetRoot, name);
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true, force: true });
}

console.log('pdfjs assets ready: public/pdfjs');
