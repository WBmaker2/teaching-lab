import { useMemo } from 'react';
import rawLog from '../../../docs/UPDATELOG.md?raw';
import { Modal } from './Modal';

interface LogSection {
  date: string;
  items: string[];
}

export function parseUpdateLog(markdown: string): LogSection[] {
  const sections: LogSection[] = [];
  for (const line of markdown.split('\n')) {
    const date = line.match(/^##\s+(.+)/);
    if (date) {
      sections.push({ date: date[1].trim(), items: [] });
      continue;
    }
    const item = line.match(/^[-*]\s+(.+)/);
    if (item && sections.length > 0) {
      sections[sections.length - 1].items.push(item[1].trim());
    }
  }
  return sections;
}

export function UpdateLogModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sections = useMemo(() => parseUpdateLog(rawLog).reverse(), []);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="티칭 랩 업데이트 내역"
      footer={
        <button type="button" className="btn btn--sm" onClick={onClose}>
          닫기
        </button>
      }
    >
      <div className="update-log">
        {sections.length === 0 && <p className="muted">아직 기록이 없어요.</p>}
        {sections.map((section) => (
          <section key={section.date}>
            <div className="update-log__date">{section.date}</div>
            <ul>
              {section.items.map((item, index) => (
                <li key={`${section.date}-${index}`}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
