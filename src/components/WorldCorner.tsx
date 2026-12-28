/** 社会のホームに置く入口 */
export function WorldCorner({ onPlay, onBook }: { onPlay: () => void; onBook: () => void }) {
  return (
    <section className="subject-section world-corner">
      <h3>世界の国（196か国）</h3>
      <div className="wc-row">
        <button className="wc-card play" onClick={onPlay}>
          <b>国名しりとり</b>
          <span>コンピューターと対戦。答えると国旗と場所が出るよ</span>
        </button>
        <button className="wc-card" onClick={onBook}>
          <b>国のずかん</b>
          <span>国名・州・文字でさがせる</span>
        </button>
      </div>
    </section>
  )
}
