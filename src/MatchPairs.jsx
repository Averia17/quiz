import { useState } from 'react';

export function MatchPairs({ pairs, options: suppliedOptions, links, onChange }) {
  const [active, setActive] = useState(null);
  const options = suppliedOptions ?? pairs.map(({ answer }) => answer);
  const positions = [...options.keys()];
  const displayed = suppliedOptions ? positions : positions.slice(1).concat(0);

  function link(index) {
    onChange(pairs.map((_, slot) => {
      if (slot === active) return index;
      return links[slot] === index ? undefined : links[slot];
    }));
    setActive(null);
  }

  return (
    <fieldset className="match-pairs" aria-describedby="match-instructions">
      <legend className="visually-hidden">Сопоставление карточек</legend>
      <p className="muted" id="match-instructions">Выбери карточку слева, затем пару справа. Чтобы исправить пару, выбери карточку ещё раз.</p>
      <div className="match-columns">
        <ul aria-label="Что нужно сопоставить">
          {pairs.map(({ clue, photo }, index) => (
            <li key={clue}>
              <button type="button" className="match-button" aria-pressed={active === index} onClick={() => setActive(active === index ? null : index)}>
                {photo ? <img src={photo.source} alt={photo.description} /> : <span>{clue}</span>}
                {options[links[index]] && <small>{options[links[index]]}</small>}
              </button>
            </li>
          ))}
        </ul>
        <ul aria-label="Варианты для пар">
          {displayed.map((index) => (
            <li key={index}>
              <button type="button" className="match-button" data-linked={links.includes(index)} disabled={active === null} onClick={() => link(index)}>
                {options[index]}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="visually-hidden" role="status">{`Составлено пар ${links.filter(Number.isInteger).length} из ${pairs.length}`}</p>
    </fieldset>
  );
}

export function MatchReveal({ pairs }) {
  return (
    <ol className="match-reveal" aria-label="Правильные пары">
      {pairs.map(({ clue, answer, photo, note }) => (
        <li key={clue}>
          {photo && <img src={photo.source} alt={photo.description} />}
          <div>
            {!photo && <p>{clue}</p>}
            <strong>{answer}</strong>
            {note && <p>{note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
