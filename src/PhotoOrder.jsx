import { Check, Grip, X } from 'lucide-react';

const dragType = 'application/x-quiz-photo';

function Frame({ frame, decorative = false }) {
  return frame.source
    ? <img src={frame.source} alt={decorative ? '' : frame.description} draggable={false} />
    : <span className="order-quote">{frame.text}</span>;
}

export function PhotoOrder({ frames, order, onChange }) {
  const shuffled = [...frames.keys()].slice(1).concat(0);
  const withPhotos = Boolean(frames[0].source);

  function toggle(index) {
    onChange(order.includes(index) ? order.filter((item) => item !== index) : [...order, index]);
  }

  function startDrag(event, index) {
    event.dataTransfer.setData(dragType, String(index));
    event.dataTransfer.effectAllowed = 'move';
  }

  function dropPhoto(event, position) {
    const data = event.dataTransfer.getData(dragType);
    if (!data) return;
    event.preventDefault();
    const index = Number(data);
    if (!frames[index]) return;
    const next = order.filter((item) => item !== index);
    next.splice(position, 0, index);
    onChange(next);
  }

  return (
    <fieldset className={`photo-order${withPhotos ? '' : ' text-order'}`} aria-describedby="photo-order-instructions">
      <legend className="visually-hidden">{withPhotos ? 'Порядок фотографий' : 'Порядок реплик'}</legend>
      <p id="photo-order-instructions" className="muted">Нажимай на карточки по порядку или перетаскивай их в ячейки. Нажми на поставленную карточку, чтобы убрать её.</p>
      <ol className="photo-order-grid photo-order-slots" aria-label="Твой порядок">
        {frames.map((_, position) => {
          const index = order[position];
          const frame = frames[index];
          return (
            <li
              className="photo-order-slot"
              key={position}
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes(dragType)) event.preventDefault();
              }}
              onDrop={(event) => dropPhoto(event, position)}
            >
              {frame ? (
                <button className="photo-order-frame" type="button" aria-label={`Убрать ${withPhotos ? 'кадр' : 'реплику'} ${position + 1}. ${frame.description ?? frame.text}`} draggable onDragStart={(event) => startDrag(event, index)} onClick={() => toggle(index)}>
                  <Frame frame={frame} decorative />
                  <span className="photo-order-remove" aria-hidden="true"><X size={15} /></span>
                </button>
              ) : null}
              <span className="photo-order-position" aria-hidden="true">{position + 1}</span>
            </li>
          );
        })}
      </ol>
      <ul className="photo-order-grid" aria-label={withPhotos ? 'Кадры из архива' : 'Реплики из чата'}>
        {shuffled.map((index) => {
          const frame = frames[index];
          const selected = order.includes(index);
          return (
            <li key={frame.source ?? frame.text}>
              <button
                className="photo-order-frame photo-order-choice"
                type="button"
                aria-pressed={selected}
                draggable
                onDragStart={(event) => startDrag(event, index)}
                onClick={() => toggle(index)}
              >
                <Frame frame={frame} />
                <span className="photo-order-handle" aria-hidden="true">{selected ? <Check size={16} /> : <Grip size={16} />}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="visually-hidden" role="status">{`Выбрано ${order.length} из ${frames.length}`}</p>
    </fieldset>
  );
}

export function PhotoTimeline({ frames }) {
  return (
    <ol className={`photo-order-grid photo-timeline${frames[0].source ? '' : ' text-timeline'}`} aria-label="Что за чем было">
      {frames.map((frame, index) => (
        <li key={frame.source ?? frame.text}>
          <figure>
            <Frame frame={frame} />
            <figcaption>
              <strong>{index + 1}. {frame.title}</strong>
              <span>{frame.caption}</span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ol>
  );
}
