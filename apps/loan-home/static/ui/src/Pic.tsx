import { drawingSvg, placeFromClick, type Mark, type Picture } from '@cg/engine-loan-home';

import { StoredImage } from './Photo';

export interface PicMark { id: string; x: number; y: number; label: string; tone: 'old' | 'changed' | 'new' | 'ghost' }

/** A picture with its marks. A mark sits at two numbers from 0 to 1, so it holds at any size of the window. */
export function Pic({ picture, marks, onPlace, style, caption, lay }: { picture: Picture; marks: PicMark[]; onPlace?: (x: number, y: number) => void; style?: React.CSSProperties; caption?: string; /** moves the picture over another one */ lay?: React.CSSProperties }) {
  if (!picture.rightsAllow) {
    return <div className="pic nopic" style={{ aspectRatio: `${picture.width} / ${picture.height}` }}>Rights do not allow this picture to show.</div>;
  }
  return (
    <figure className="figure" style={style}>
      <div
        className={`pic${onPlace ? ' click' : ''}${lay ? ' laid' : ''}`}
        style={{ aspectRatio: `${picture.width} / ${picture.height}`, ...lay }}
        onClick={(e) => {
          if (!onPlace) return;
          // a moved or turned picture: the browser gives the place inside the picture itself
          const r = e.currentTarget.getBoundingClientRect();
          const p = lay
            ? placeFromClick(e.nativeEvent.offsetX, e.nativeEvent.offsetY, e.currentTarget.clientWidth, e.currentTarget.clientHeight)
            : placeFromClick(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
          onPlace(p.x, p.y);
        }}
      >
        {picture.drawing && <div className="svg" dangerouslySetInnerHTML={{ __html: drawingSvg(picture.drawing) }} />}
        {picture.stored && <StoredImage id={picture.id} label={picture.label} />}
        {marks.map((m) => (
          <span key={m.id} className={`mk ${m.tone}`} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }} title={m.id}>{m.label}</span>
        ))}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export const markLabel = (m: Mark, i: number) => String(i + 1);
