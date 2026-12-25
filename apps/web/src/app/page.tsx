import Link from 'next/link'

export default function Home() {
  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="home-eyebrow">Kompetisi komunitas, satu arena</p>
          <h1>
            Turnamen Valorant.
            <span>Dikelola rapi.</span>
          </h1>
          <p>
            Daftar bersama tim atau temukan rekan main. Ikuti format, jadwal, dan
            hasil turnamen komunitasmu dari satu tempat.
          </p>
          <div className="home-actions">
            <Link className="app-button" href="/tournaments">
              Jelajahi turnamen <span aria-hidden="true">→</span>
            </Link>
            <Link className="app-button secondary" href="/register">
              Daftar pemain
            </Link>
            <Link className="app-button secondary" href="/login">
              Masuk ke akun
            </Link>
          </div>
        </div>

        <div className="hero-visual" aria-label="Ringkasan alur turnamen">
          <div className="hero-visual-head">
            <span>COMMUNITY CIRCUIT</span>
            <span className="hero-live"><i /> FORMAT KOMPETITIF</span>
          </div>
          <div className="hero-visual-count">
            <strong>5v5</strong>
            <span>MAIN BERSAMA<br />BERTANDING TERATUR</span>
            <em>BUAT TIM<br />BANGUN MOMEN</em>
          </div>
          <div className="hero-visual-rule" />
          <div className="hero-bracket" aria-hidden="true">
            <div className="hero-bracket-round">
              <div className="hero-team-row"><i className="team-dot a" /><span>DAFTAR</span><b>01</b></div>
              <div className="hero-team-row"><i className="team-dot b" /><span>BERTANDING</span><b>02</b></div>
            </div>
            <div className="hero-bracket-link"><i /></div>
            <div className="hero-bracket-next">
              <small>SELANJUTNYA</small>
              <strong>JADI JUARA</strong>
              <span>COMMUNITY FIRST</span>
            </div>
          </div>
          <div className="hero-visual-foot">
            <span>TOURNEY HQ</span>
            <span>VALORANT COMMUNITY</span>
          </div>
        </div>
      </section>

      <section className="home-section-head">
        <div>
          <p className="home-eyebrow">Mulai bertanding</p>
          <h2>Temukan turnamenmu</h2>
        </div>
        <Link href="/tournaments">Lihat semua turnamen <span aria-hidden="true">→</span></Link>
      </section>
      <p className="home-empty-note">
        Buka daftar turnamen untuk melihat kompetisi yang sedang menerima pendaftaran.
      </p>
      <p className="home-disclaimer">
        Platform komunitas · Peringkat berdasarkan input pemain · Bukan produk resmi Riot Games
      </p>
    </main>
  )
}