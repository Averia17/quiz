const coverImage = `${import.meta.env.BASE_URL}media/muhomory-cover.webp`;

export function QuizCover({ children }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-content">
        <p className="eyebrow hero-label"><span className="signal" /> Квиз про нашу компанию</p>
        <h1 id="hero-title" tabIndex={-1}>Дело о<br />пропавшем<br /><em>контексте.</em></h1>
        <p className="hero-description">Старые фотки, кружочки и истории, которые каждый Мухомор помнит по-своему.</p>
        {children}
      </div>
      <div className="hero-visual">
        <img src={coverImage} alt="Девять мухоморов с лицами друзей в берёзовом лесу" width="1402" height="1122" fetchPriority="high" />
      </div>
    </section>
  );
}
