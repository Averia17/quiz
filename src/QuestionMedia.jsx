import { useEffect, useState } from 'react';

export const mediaTitles = {
  image: 'Фото',
  video: 'Видео',
  audio: 'Голосовое',
  circle: 'Кружочек',
};

export function QuestionMedia({ media }) {
  const [fileUrl, setFileUrl] = useState(null);
  const [failedSource, setFailedSource] = useState(null);
  const file = media?.file;

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setFileUrl({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const source = file ? (fileUrl?.file === file ? fileUrl.url : null) : media?.source;
  if (!source) return null;

  return (
    <figure className={`question-media media-${media.kind}${media.layout === 'portrait' ? ' media-portrait' : ''}`}>
      {failedSource === source ? (
        <p role="status">Файл не открылся в этом браузере.</p>
      ) : media.kind === 'image' ? (
        <img src={source} alt={media.description} onError={() => setFailedSource(source)} />
      ) : media.kind === 'audio' ? (
        <audio
          key={source}
          src={source}
          aria-label={media.description}
          controls
          preload="metadata"
          onError={() => setFailedSource(source)}
        />
      ) : (
        <video
          key={source}
          src={source}
          poster={media.poster}
          aria-label={media.description}
          controls
          playsInline
          preload="metadata"
          onError={() => setFailedSource(source)}
        />
      )}
      {media.caption && <figcaption>{media.caption}</figcaption>}
      {media.transcript && (
        <details className="transcript">
          <summary>{media.kind === 'audio' ? 'Расшифровка голосового' : 'Расшифровка видео'}</summary>
          <p>{media.transcript}</p>
        </details>
      )}
    </figure>
  );
}
