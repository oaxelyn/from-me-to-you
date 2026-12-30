import type { PublicProfile } from '../types';
import { ScrapbookAquarium } from './ScrapbookAquarium';

export function ScrapbookArcade({ profiles }: { profiles: PublicProfile[] }) {
  return (
    <div
      aria-label="Akuarium interaktif From Gege to You"
      className="max-w-6xl mx-auto relative"
    >
      <div className="bg-[#FFFFFF] rounded-[24px] border-[1.5px] border-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)] overflow-hidden">
        <ScrapbookAquarium profiles={profiles} embedded />
      </div>
    </div>
  );
}
